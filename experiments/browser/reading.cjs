/* Static figures for reading the article without JavaScript.
   Run from the site root with Playwright and a Chromium browser.
   With --verify the check makes no changes. */
'use strict';
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const index=path.join(root,'index.html');
const verify=process.argv.includes('--verify');
function put(file,text){
  text=text.trimEnd()+'\n';
  if(verify)assert.ok(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')===text,'Stale snapshot '+path.basename(file));
  else fs.writeFileSync(file,text);
}
async function freeze(browser){
  const p=await browser.newPage({viewport:{width:1440,height:920},locale:'en-US',reducedMotion:'reduce'});
  const problems=[];
  p.on('pageerror',e=>problems.push(e.message));
  await p.goto(pathToFileURL(index).href);
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForFunction(()=>document.querySelector('#locations').dataset.state==='complete');
  let text=fs.readFileSync(index,'utf8').replace(/\r\n/g,'\n');
  for(const key of ['aligned','shifted']){
    const data=await p.locator('#lag-'+key).evaluate(node=>{
      const row=node.cloneNode(true);
      row.querySelectorAll('[data-ring]').forEach(el=>el.remove());
      row.querySelectorAll('[style],[data-at]').forEach(el=>{
        for(const name of ['style','data-at','data-faint'])el.removeAttribute(name);
      });
      return row.innerHTML;
    });
    assert.ok(data.includes('lag-map')&&data.includes('A</text>'));
    const a='<!-- start '+key+' -->',b='<!-- end '+key+' -->';
    const i=text.indexOf(a),j=text.indexOf(b);
    assert.ok(i>=0&&j>i);
    text=text.slice(0,i+a.length)+data+text.slice(j);
  }
  put(index,text);
  for(const [size,suffix] of [[870,''],[340,'-mobile']]){
    await p.evaluate(n=>{
      for(const el of document.querySelectorAll('#ablation,#stress'))el.style.width=n+'px';
    },size);
    await p.waitForFunction(n=>Array.from(document.querySelectorAll('.plot svg')).every(el=>el.viewBox.baseVal.width===n),size);
    for(const [id,stem] of [['pair-plot','ablation'],['noise-plot','noise']]){
      const xml=await p.locator('#'+id+' svg').evaluate(source=>{
        const svg=source.cloneNode(true);
        svg.setAttribute('font-family','Arial, sans-serif');
        svg.setAttribute('width',svg.viewBox.baseVal.width);
        svg.setAttribute('height',svg.viewBox.baseVal.height);
        svg.querySelectorAll('[style], [data-when], [data-i]').forEach(n=>{
          n.removeAttribute('style');n.removeAttribute('data-when');n.removeAttribute('data-i');
        });
        svg.querySelectorAll('rect[fill="transparent"]').forEach(n=>n.remove());
        return new XMLSerializer().serializeToString(svg);
      });
      assert.ok(xml.includes('xmlns=')&&xml.includes(stem==='ablation'?'0.26 dB':'28.70'));
      put(path.join(root,'media/figures',stem+suffix+'.svg'),xml);
    }
  }
  assert.deepEqual(problems,[]);
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,headless:true});
  try{await freeze(browser);console.log((verify?'Verified':'Updated')+' four plot variants and two correlation diagrams.')}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});