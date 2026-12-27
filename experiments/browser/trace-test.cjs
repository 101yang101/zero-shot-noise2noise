/* Check the complete worked example, from source RGB to the rendered values.
   Install Playwright as described in page-test.cjs. Supports PROJECT_URL. */
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const pw=require('playwright');
const engine=process.env.BROWSER_ENGINE||'chromium';
const url=process.env.PROJECT_URL||pathToFileURL(path.resolve(__dirname,'../../index.html')).href;
async function check(browser,width) {
  const page=await browser.newPage({viewport:{width,height:860},locale:'en-US',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:110000});
  await page.waitForFunction(()=>['pairing','prediction','consistency'].every(id=>document.querySelector('#'+id+' .ready')),{},{timeout:75000});
  const read=await page.evaluate(async()=>{
    const mobile=matchMedia('(max-width:680px)').matches;
    const [w,h,sw,sh]=WaveArt.timing.sample;
    const at=(x,y,key)=>key==='a'?(x+y)%2===1:(x+y)%2===0;
    const exactly=(yes,message)=>{if(!yes)throw Error(message)};
    const close=(x,y)=>exactly(Math.abs(x-y)<.0001,x+' vs '+y);
    const source=atob(PATCHES.crop.wave.noisy);
    const raw=(x,y)=>source.charCodeAt(3*(32*y+x)+1);
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    const fill=ctx.fillText.bind(ctx);
    let labels=[],moments=0;
    ctx.fillText=function(str,x,y){
      const text=String(str),s=ctx.measureText(text);
      const left=x-(ctx.textAlign==='right'?s.width:ctx.textAlign==='center'?s.width/2:0);
      exactly(left>=-1&&left+s.width<=canvas.width+1,'Label outside canvas '+text);
      labels.push(text);return fill(text,x,y);
    };
    function take(key,t,opts={}){
      labels=[];moments++;
      return WaveArt.draw(canvas,key,t,mobile,1,opts);
    }
    const node=document.querySelector('#pairing .stage');
    const values=key=>[...document.querySelectorAll('[data-pixel="'+key+'"]')].map(el=>el.textContent);
    const select=(x,y,j)=>{
      const [u,v,d]=WaveArt.tileBounds(mobile,j);
      const r=node.getBoundingClientRect();
      node.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:Math.round(r.left+(u+(x+.5)*d/16)*r.width/(mobile?sw:w)),clientY:Math.round(r.top+(v+(y+.5)*d/16)*r.height/(mobile?sh:h))}));
    };
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const pick=[x,y],o={pick},here=x+','+y,record=PIXEL_TRACE[y][x];
      const integers=[raw(2*x,2*y),raw(2*x+1,2*y),raw(2*x,2*y+1),raw(2*x+1,2*y+1)];
      const mean=(data,key)=>data.reduce((a,b,i)=>a+(at(i%2,i>>1,key)?b:0),0)/2;
      const {green}=take('sample',15,o);
      for(const [j,key] of ['a','b'].entries()){
        close(green[j],mean(integers,key));
        exactly(labels.includes('Green = '+green[j]),'Missing mean at '+here);
        const [input,residual,out,scaled]=record[key];
        close(mean(record.input,key),input);close(input-residual,out);close(mean(record.denoised,key),scaled);
      }
      for(const [t,key,other] of [[6.4,'a','b'],[14,'b','a']]){
        const got=take('predict',t,o);
        close(got.out,record[key][2]);close(got.target,record[other][0]);
        for(const v of [got.out,got.target])exactly(labels.includes(v.toFixed(2)),'Missing prediction label at '+here);
      }
      take('scale',6.58,o);
      for(const v of [record.denoised[0],record.denoised[3]])exactly(labels.includes(v.toFixed(2)),'Missing restored corner '+here);
      const order=take('scale',10,o);
      close(order.first,record.b[2]);close(order.second,record.b[3]);
      for(const v of [order.first,order.second])exactly(labels.includes(v.toFixed(2)),'Missing scale label at '+here);
      select(x,y,(x+y)%2);
      const out={a:String(green[0]),b:String(green[1]),rawA:record.a[0].toFixed(2),rawB:record.b[0].toFixed(2),
        restB:record.b[2].toFixed(2),scaleB:record.b[3].toFixed(2),
        corner1:record.denoised[0].toFixed(2),corner4:record.denoised[3].toFixed(2)};
      const link=document.getElementById('detail-link');
      exactly(link.search===WaveArt.pointQuery(pick),'Lost selection '+here);
      const clipped=[...record.denoised,...record.a.slice(2),...record.b.slice(2)].some(v=>v>255||v<0);
      exactly(document.getElementById('clipping').hidden===!clipped,'Range warning '+here);
      for(const [k,v] of Object.entries(out))exactly(values(k).length&&values(k).every(q=>q===v),'Wrong prose for '+k+' at '+here);
    }
    for(const key of ['sample','predict','scale','offset','fit','replay']){
      await WaveArt.load(key);
      for(let frame=0;frame<=WaveArt.timing[key][4]*10;frame++)take(key,frame/10);
    }
    const hit=document.querySelector('.hit-block');
    hit.dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}));
    exactly(values('a')[0]==='153'&&values('b')[0]==='161','Home did not restore the default sample');
    return {mobile,moments};
  });
  // Test an out-of-range prediction and preserve the same coordinate
  // while following a link from the main article to the appendix and back.
  const target=new URL(url);target.search='?cell=12,11';target.hash='prediction';
  await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:100000});
  await page.waitForSelector('#clipping:visible',{timeout:75000});
  assert.equal(await page.locator('#prediction .stage picture').isVisible(),false);
  assert.equal(await page.locator('[data-pixel="restB"]').first().textContent(),'257.79');
  await page.locator('#detail-link').click();
  // The static fallback contains the default coordinate. Never present that
  // value as the selected example, even while deferred scripts are in flight.
  await page.waitForSelector('#pixel-work:visible',{timeout:75000});
  assert.match(await page.locator('[data-k="cell"]').textContent(),/row 11, column 12/);
  assert.match(await page.locator('[data-k="eqB"]').textContent(),/257.79/);
  assert.match(await page.locator('[data-k="orderB"]').textContent(),/255.92/);
  await page.locator('#pixel-work a[href*="#consistency"]').click();
  await page.waitForSelector('#consistency canvas.ready');
  assert.match(await page.locator('#consistency').getAttribute('aria-label'),/row 11, column 12/);
  assert.equal(await page.locator('[data-pixel="scaleB"]').textContent(),'255.92');
  if(target.protocol!=='file:'){
    const hit=page.locator('.hit-block');
    await hit.press('ArrowUp');
    await page.waitForFunction(()=>new URLSearchParams(location.search).get('cell')==='12,10');
    await page.reload({waitUntil:'domcontentloaded',timeout:100000});
    await page.waitForSelector('#pairing canvas.ready',{timeout:75000});
    assert.match(await page.locator('#prediction').getAttribute('aria-label'),/row 10, column 12/);
    await hit.press('Home');
    await page.waitForFunction(()=>!new URLSearchParams(location.search).has('cell'));
    assert.equal(await page.locator('[data-pixel="scaleB"]').textContent(),'161.58');
  }
  assert.deepEqual(errors,[]);
  console.log(width+'px, '+read.moments+' frames. All 256 locations, both residuals, targets, scale paths and synchronized prose verified.');
  await page.close();
}
(async()=>{
  const browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,headless:true});
  try{for(const w of [1360,375])await check(browser,w)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
