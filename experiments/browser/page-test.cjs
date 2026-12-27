/* Reader's path, measured graphics, local fitting and the optional appendix.
   npm install --no-save playwright && npx playwright install chromium
   node experiments/browser/page-test.cjs
   PROJECT_URL may also point to a served copy of the site. */
'use strict';
const pw=require('playwright'),path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..');
const url=process.env.PROJECT_URL||pathToFileURL(path.join(root,'index.html')).href;
const engine=process.env.BROWSER_ENGINE||'chromium';
const scope=new URL(url);
const timings=process.argv.includes('--timings');
const pages=process.argv.includes('--pages-only');
const timeout=process.env.PROJECT_URL?105000:120000;
const notes=new URL('notes.html',url).href;
const publication='https://ieeexplore.ieee.org/document/10203304/';
const widths=[320,360,390,430,600,680,681,768,820,980,1024,1220,1440,1920];
const errors=[];
const near=(a,b,eps)=>assert.ok(Math.abs(a-b)<=eps,String(a)+' differs from '+b);
async function open(browser,href,w=1440,opts={},noWorker=false){
  const page=await browser.newPage({viewport:{width:w,height:w<800?840:900},locale:'en-US',...opts});
  if(noWorker)await page.addInitScript(()=>{window.Worker=undefined});
  page.setDefaultTimeout(timeout);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{
    if(r.status()>=400)errors.push(r.status()+' '+r.url());
  });
  page.on('request',req=>{
    const r=new URL(req.url());
    if(/^https?:/.test(r.protocol)&&r.origin!==scope.origin)errors.push('External request to '+r.hostname);
    if(!['GET','HEAD'].includes(req.method()))errors.push('Unexpected '+req.method());
  });
  await page.goto(href,{waitUntil:'domcontentloaded',timeout});
  if(opts.javaScriptEnabled!==false)await page.evaluate(async()=>{await document.fonts.ready});
  else await page.waitForLoadState('load');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.equal(await page.locator('a[download],details,select').count(),0);
  const title=page.locator('a').filter({hasText:'Zero-Shot Noise2Noise: Efficient Image Denoising'});
  assert.equal(await title.getAttribute('href'),publication);
  if(new URL(href).pathname!==new URL(notes).pathname){
    assert.equal(await page.getByRole('link',{name:'Paper',exact:true}).getAttribute('href'),publication);
  }
  assert.doesNotMatch(await page.locator('body').innerText(),/[\u3400-\u9fff]|Download MP4|Experiment walkthrough|Save SVG/);
  assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('a[href^="#"]')).map(a=>a.hash).filter(h=>h&&!document.getElementById(h.slice(1)))),[]);
  return page;
}
async function center(p,id){
  await p.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
}
const until=(p,id,value,attr='state')=>p.waitForFunction(([id,attr,value])=>document.getElementById(id).dataset[attr]===value,[id,attr,value]);
const stamp=(p,id)=>p.locator('#'+id).evaluate(el=>Number(el.dataset.time||0));
async function position(p,id,visible){
  await p.locator('#'+id).evaluate((el,v)=>{
    const r=el.getBoundingClientRect();
    window.scrollTo({top:scrollY+r.y-innerHeight+r.height*v,behavior:'instant'});
  },visible);
}
async function layout(p,label){
  for(const width of widths){
    await p.setViewportSize({width,height:width<800?820:920});
    await p.waitForTimeout(75);
    const issues=await p.evaluate(()=>{
      const failures=[],doc=document.documentElement;
      if(doc.scrollWidth>innerWidth+1)failures.push('document '+doc.scrollWidth);
      for(const el of document.querySelectorAll('main table,.plot svg,.map-row,.stage,.data-figure,.live-line,.cor-row,.kernel,.contact,main h1,main h2,.movie video')){
        const r=el.getBoundingClientRect();
        if(r.width&&(r.left<-.6||r.right>innerWidth+1.2))failures.push(el.id||el.className||el.tagName);
      }
      for(const parent of document.querySelectorAll('.plot svg')){
        const texts=Array.from(parent.querySelectorAll('text')).map(el=>[el.textContent,el.getBoundingClientRect()]);
        for(const [i,[s,r]] of texts.entries()){
          if(r.width&& (r.left<0||r.right>innerWidth))failures.push('cut off: '+s);
          for(const [t,b] of texts.slice(0,i)){
            if(r.width&&b.width&&b.left<r.right&&r.left<b.right&&r.y<b.bottom-4&&b.y<r.bottom-4)failures.push('overlap: '+s+' '+t);
          }
        }
      }
      return failures;
    });
    assert.deepEqual(issues,[],label+' at '+width+' px: '+JSON.stringify(issues));
  }
  console.log(label,'fits all',widths.length,'widths');
}
async function article(b){
  const p=await open(b,url);
  const el=s=>p.locator(s);
  await p.waitForSelector('#wipe.ready');
  await p.waitForFunction(()=>Number(document.getElementById('wipe').dataset.time)>.92);
  const cut=Number(await el('#split').inputValue());assert.ok(cut>20&&cut<63);
  await el('#split').press('ArrowLeft');
  const lock=await el('#split').inputValue();
  await p.waitForTimeout(300);assert.equal(await el('#split').inputValue(),lock);
  const descriptions=new Set();
  for(const i of [1,2,3,4,5,0]){
    await el('#thumbs button').nth(i).click();
    await p.waitForFunction(i=>document.querySelector('#after').src.endsWith('/'+STUDY.prints[i].id+'-out.webp')&&!document.querySelector('#wipe').hasAttribute('aria-busy'),i);
    const detail=await el('#print-detail').innerText();
    assert.ok(detail.length>30);
    descriptions.add(detail);
  }
  assert.equal(descriptions.size,6);
  await el('#enlarge').click();
  for(const z of [2,4,1])await el('[data-zoom="'+z+'"]').click();
  await el('#reference').check();
  await p.waitForFunction(()=>document.querySelector('#large-before').src.endsWith('wave.png'));
  await p.keyboard.press('Escape');assert.ok(!await el('#full-image').isVisible());
  console.log('Six comparisons, manual override, enlargement and clean scan passed');
  await position(p,'pairing',.69);
  await p.waitForTimeout(timings?6200:600);
  assert.ok(await stamp(p,'pairing')<.2,'paired view started too early');
  await center(p,'pairing');
  await p.waitForFunction(()=>+document.querySelector('#pairing').dataset.time>1.3);
  await el('#motion').click();const mark=await stamp(p,'pairing');
  await p.waitForTimeout(400);assert.equal(await stamp(p,'pairing'),mark);
  await el('#motion').click();
  await p.waitForFunction(m=>+document.querySelector('#pairing').dataset.time>m+.35,mark);
  await until(p,'pairing','complete');
  assert.ok(await el('#pairing canvas.ready').isVisible());
  await el('.hit-block').press('ArrowRight');
  assert.match(await el('#where').textContent(),/Block 13, row 8/);
  await el('.hit-block').press('ArrowLeft');
  assert.match(await el('#where').textContent(),/A is 153. B is 161/);
  await el('#pairing .reprise').click();await until(p,'pairing','running');
  await position(p,'prediction',.69);
  await p.waitForTimeout(timings?6200:500);
  assert.ok(await stamp(p,'prediction')<.2,'prediction started early');
  await center(p,'prediction');await until(p,'prediction','running');
  await p.waitForFunction(()=>Number(document.querySelector('#prediction').dataset.time)>.7);
  await center(p,'consistency');await until(p,'consistency','complete');
  assert.equal(await stamp(p,'consistency'),10);
  const one=await stamp(p,'prediction');await p.waitForTimeout(280);
  assert.equal(await stamp(p,'prediction'),one);
  const staticScale=el('#consistency canvas');
  const finished=await staticScale.screenshot();
  await staticScale.evaluate(c=>WaveArt.draw(c,'scale',9.2,false,c.width/1080));
  assert.ok((await staticScale.screenshot()).equals(finished),'The scale comparison should end with both paths visible');
  console.log('Inline animation, pause, resume, end frames, block selection and replay passed');
  await position(p,'live-training',.73);
  await p.waitForTimeout(timings?6200:500);
  assert.ok(!await el('#live-training').getAttribute('data-result'));
  await p.waitForFunction(()=>document.getElementById('count').textContent==='0 steps');
  assert.notEqual(await el('#live-training').getAttribute('data-state'),'running');
  await center(p,'live-training');
  await until(p,'live-training','running');
  await p.waitForFunction(()=>document.getElementById('count').textContent.includes('steps'));
  await el('#motion').click();await p.waitForTimeout(350);
  const step=await el('#count').textContent();await p.waitForTimeout(340);
  assert.equal(await el('#count').textContent(),step);
  await el('#motion').click();
  await until(p,'live-training','complete');
  const result=async()=>el('#live-training').evaluate(el=>[+el.dataset.input,+el.dataset.result]);
  const wave=await result();near(wave[0],21.19605,.001);near(wave[1],25.92437,.07);
  assert.match(await el('#fit-status').textContent(),/clean scan/);
  await el('#upload').setInputFiles(path.join(root,'media','plates','fuji.png'));
  await p.waitForFunction(()=>document.getElementById('again').innerText==='Back to the wave');
  await until(p,'live-training','complete');
  const other=await result();assert.ok(other[0]!==wave[0]&&other[1]>other[0]);
  await el('#again').click();await until(p,'live-training','complete');
  assert.deepEqual(await result(),wave);
  console.log('Wave, local image, repeated wave: PSNR',wave,other,wave);
  assert.equal(await el('#benchmark tbody tr').count(),6);
  await center(p,'ablation');await until(p,'ablation','complete');
  assert.equal(await el('#pair-plot .pick').count(),24);
  for(const [count,n] of [[1000,7],[2000,12],[3000,18]]){
    await el('[data-step="'+count+'"]').click();
    assert.ok((await el('#pair-plot svg').getAttribute('aria-label')).includes(n+' of 24'));
  }
  for(const id of ['shift','replay','stress','locations']){
    await center(p,id);await until(p,id,'complete');
    if(id==='replay'){
      assert.equal(await el('#replay-step').inputValue(),'17');
      await el('#replay-step').press('Home');
      assert.equal(await el('#replay-step').inputValue(),'0');
      await el('#replay-step').press('End');assert.equal(await el('#replay-step').inputValue(),'17');
    }
  }
  assert.equal(await el('#stress circle').count(),6);
  assert.equal(await el('#lag-shifted .lag-map .mid').count(),4);
  assert.equal(await el('#lag-aligned .lag-map .deep').textContent(),'1.000');
  console.log('Matched ablation, shared-noise comparison, checkpoints, and spatial correlations passed');
  await layout(p,'Article');await p.close();
}
async function supplement(b){
  const p=await open(b,notes+'#film');
  const el=s=>p.locator(s);
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.36||Number(document.querySelector('#film-drawing').dataset.time)>.36);
  if(await el('#film-drawing').isVisible()){
    assert.equal(await el('#film-canvas').evaluate(c=>c.width),1920);
    await el('#motion').click();const at=await stamp(p,'film-drawing');
    await p.waitForTimeout(300);assert.equal(await stamp(p,'film-drawing'),at);
    await el('#motion').click();
    await p.waitForFunction(n=>Number(document.querySelector('#film-drawing').dataset.time)>n+.25,at);
    await center(p,'objective');await until(p,'film-drawing','paused');
    assert.equal((await p.evaluate(()=>CAPTIONS)).split('-->').length-1,15);
    console.log('Using synchronized drawing fallback for the film in this environment.');
  }else{
    await p.waitForFunction(()=>document.getElementById('study-film').currentTime>.36);
    const dims=await el('video').evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,v.muted,v.playsInline||v.hasAttribute("playsinline")]);
    assert.deepEqual(dims.slice(0,2),[1920,1080]);near(dims[2],60,.15);
    assert.ok(dims[3]&&dims[4]);
    await el('#motion').click();assert.ok(await el('video').evaluate(v=>v.paused));
    await el('#motion').click();
    await p.waitForFunction(()=>!document.querySelector('video').paused);
    await el('video').evaluate(v=>{v.textTracks[0].mode='showing';v.currentTime=37});
    await p.waitForFunction(()=>document.querySelector('video').textTracks[0].cues?.length===15);
    await center(p,'objective');await p.waitForFunction(()=>document.querySelector('video').paused);
  }
  assert.equal(await el('#measurements table.pairs tbody tr').count(),24);
  await center(p,'contact-sheet');
  for(let k=0;k<6;k++){
    await center(p,'prints');
    await el('#prints button').nth(k).click();
    await p.waitForFunction(i=>document.querySelector('#contact-sheet').getAttribute('aria-busy')==='false'&&document.querySelectorAll('#prints button')[i].getAttribute('aria-pressed')==='true',k);
    for(const mode of ['in','in-error','out-error','out']){
      await center(p,'contact-kind');
      await el('[data-kind="'+mode+'"]').click();
      await p.waitForFunction(m=>document.querySelector('#contact-sheet').getAttribute('aria-busy')==='false'&&document.querySelector('#contact-kind [aria-pressed=true]').dataset.kind===m,mode);
      const correct=await p.evaluate(([mode,k])=>{
        const id=STUDY.prints[k].id;
        return Array.from(document.querySelectorAll('#contact-sheet>div')).every((el,j)=>{
          const im=el.querySelector('img'),run=STUDY.probe[id][j][0];
          const v=({'in':run.input_psnr,'out':run.output_psnr,'in-error':run.in_mae_8bit,'out-error':run.out_mae_8bit})[mode];
          return im.naturalWidth===128&&im.src.endsWith(id+'-'+j+'-'+mode+'.webp')&&Number.parseFloat(el.querySelector('strong').textContent)===Number(v.toFixed(mode.includes('error')?4:2));
        });
      },[mode,k]);
      assert.ok(correct,'Inconsistent image or score '+k+' '+mode);
    }
  }
  for(const key of ['full','views']){
    await center(p,'sizes');
    await el('[data-key="'+key+'"]').click();
    assert.equal(await el('#derivatives .map-row:visible .kernel span').count(),75);
  }
  console.log('60 s video, visibility controls, captions, 144 score/image pairs, both scales of derivatives passed');
  await layout(p,'Appendix');
  await p.close();
}
async function mobile(b){
  const p=await open(b,url,390);
  await p.locator('#menu').click();
  await p.locator('#nav [href="#method"]').click();
  await p.waitForTimeout(1050);assert.equal(await p.locator('#menu').getAttribute('aria-expanded'),'false');
  await center(p,'pairing');
  await p.waitForFunction(()=>document.querySelector('#pairing canvas.ready')&&Number(document.querySelector('#pairing').dataset.time)>.55);
  assert.ok(await p.locator('#pairing canvas').evaluate(c=>c.height>c.width));
  await position(p,'live-training',.74);await p.waitForTimeout(timings?6200:500);
  assert.notEqual(await p.locator('#live-training').getAttribute('data-state'),'running');
  await center(p,'live-training');await until(p,'live-training','complete');
  near(Number(await p.locator('#live-training').getAttribute('data-result')),25.92437,.07);
  await p.goto(notes+'#film',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.38||Number(document.querySelector('#film-drawing').dataset.time)>.38);
  const meta=await p.evaluate(()=>{
    const v=document.querySelector('video'),c=document.querySelector('#film-canvas');
    return v.hidden?[c.width,c.height,'drawn']:[v.videoWidth,v.videoHeight,v.duration];
  });
  assert.ok(meta[1]>meta[0],'Expected portrait film, got '+meta.join(','));
  if(meta[2]!=='drawn')near(meta[2],60,.15);
  console.log('Mobile menu, reflowed diagrams, local example and portrait playback passed',meta);
  await p.close();
}
async function savedFit(b){
  // The Training link should start the figure even on a short phone.
  const p=await open(b,new URL('#lab',url).href,320,{viewport:{width:320,height:568}},true);
  await until(p,'live-training','recorded');
  await p.waitForFunction(()=>document.getElementById('count').textContent.includes('steps'));
  assert.ok(await p.locator('#live-out').isVisible());
  assert.equal(await p.locator('#own').isVisible(),false);
  await until(p,'live-training','complete');
  const meta=await p.locator('#live-training').evaluate(el=>({...el.dataset}));
  assert.equal(meta.mode,'replay');near(+meta.result,25.92437,.001);
  assert.match(await p.locator('#fit-status').innerText(),/recorded/);
  await p.locator('#again').click();await until(p,'live-training','recorded');
  await p.close();
  const landscape=await open(b,new URL('#lab',url).href,720,{viewport:{width:720,height:540}},true);
  await until(landscape,'live-training','recorded');
  await landscape.close();
  console.log('The measured replay works when local training is unavailable');
}
async function stills(b){
  for(const href of [url,notes]){
    console.log('Checking reduced motion',href===url?'in article':'in notes');
    const p=await open(b,href,390,{reducedMotion:'reduce'});
    if(href===url){
      await p.waitForSelector('#consistency canvas.ready');
      for(const id of ['pairing','prediction','consistency','shift','ablation','replay','stress','locations']){
        assert.equal(await p.locator('#'+id).getAttribute('data-state'),'complete',id);
      }
      await center(p,'live-training');
      assert.equal(await p.locator('#live-training').getAttribute('data-state'),'still');
    }else{
      await p.waitForTimeout(540);
      assert.ok(await p.locator('video').evaluate(v=>v.paused));
    }
    await p.close();
    console.log('Checking without JavaScript');
    const stat=await open(b,href,375,{javaScriptEnabled:false});
    if(href===url){
      assert.equal(await stat.locator('#locations .lag-map span:visible').count(),18);
      assert.equal(await stat.locator('.steps button:visible,.motion:visible,.actions button:visible,.reprise:visible').count(),0);
      for(const id of ['pairing','consistency','stress','ablation','live-training','prediction','shift','replay']){
        await center(stat,id);
        const imgs=stat.locator('#'+id+' img');
        await stat.waitForFunction(id=>document.querySelector('#'+id+' img').naturalWidth>0,id);
        assert.ok(await imgs.first().evaluate(im=>im.naturalWidth>0&&im.width>80));
        if(['stress','ablation'].includes(id))assert.match(await imgs.first().evaluate(im=>im.currentSrc),/-mobile\.svg/);
      }
    }else{
      assert.equal(await stat.locator('#contact-sheet img').count(),6);
      assert.equal(await stat.locator('.data.pairs tbody tr').count(),24);
    }
    assert.ok(await stat.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await stat.close();
  }
  console.log('Reduced motion and script-free reading passed on both pages');
}
(async()=>{
  const b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,headless:true});
  try{
    console.log(engine,b.version(),scope.protocol);
    if(!pages)await article(b);
    await supplement(b);
    await mobile(b);
    await savedFit(b);
    await stills(b);
    assert.deepEqual(errors,[]);
    console.log('All checks passed.');
  }finally{if(errors.length)console.error('Browser errors',errors.slice(0,6));await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
