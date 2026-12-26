/* Optional release step. Capture the default results for readers without JS.
   Run after export.py from a completed dataset, using Playwright and Chromium.
   The GitHub Pages site itself needs no runtime other than a browser. */
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const index=path.join(root,'index.html');
const pageURL=pathToFileURL(index).href;
const verify=process.argv.includes('--verify');
const methods=process.argv.includes('--methods-only');

async function freeze(browser){
  const page=await browser.newPage({viewport:{width:1440,height:920},acceptDownloads:true,
    locale:'en-US',reducedMotion:'reduce'});
  const problems=[];
  page.on('pageerror',e=>problems.push(e.message));
  await page.goto(pageURL);
  await page.waitForFunction(()=>document.querySelector('#print-caption a') &&
    !document.querySelector('#wipe').hasAttribute('aria-busy'));
  await page.evaluate(()=>document.fonts.ready);
  const ids=['before-tag','after-tag','print-caption','print-notes','lag-aligned','lag-shifted',
    'lag-note','cross-result','slope-result','replay-message','source-list'];
  if(!methods){
    const counts=await page.evaluate(()=>['bench-body','compact-rows','oracle-table','pairs-body','stress-data']
      .map(id=>document.getElementById(id).rows.length));
    assert.deepEqual(counts,[6,8,6,24,6],'Publish complete measurements before preparing the static tables.');
    assert.equal(await page.locator('#bench-body').textContent().then(s=>s.includes('—')),false);
    ids.push('bench-body','compact-rows','bench-summary','oracle-table','budget-note','oracle-note',
      'pairs-body','ab-time','ab-summary','ab-ref','stress-summary','offset-summary','stress-data');
  }
  const blocks=await page.evaluate(ids=>ids.map(id=>{
    const el=document.getElementById(id);
    return [id,el.localName,el.innerHTML,el.getAttribute('aria-label')];
  }),ids);
  const previous=fs.readFileSync(index,'utf8').replace(/\r\n/g,'\n');
  let next=previous;
  for(const [id,tag,contents,label] of blocks){
    assert(contents.trim()&&!/NaN|undefined|<script|file:\/\//.test(contents),id);
    assert(!contents.includes('</'+tag+'>'),'A nested tag needs a dedicated replacement: '+id);
    const re=new RegExp('(<'+tag+'\\b[^>]*\\bid="'+id+'"[^>]*>)[\\s\\S]*?(</'+tag+'>)','g');
    assert.equal([...next.matchAll(re)].length,1,id);
    next=next.replace(re,(_,opening,closing)=>{
      const head=id==='lag-aligned'||id==='lag-shifted' ?
        opening.replace(/aria-label="[^"]*"/,()=> 'aria-label="'+label+'"') : opening;
      const body=tag==='tbody'?'\n'+contents.replaceAll('</tr>','</tr>\n'):contents;
      return head+body+closing;
    });
  }
  const out=path.join(root,'media','figures');
  const figures={pair:'pair',sensitivity:'slopes'};
  if(!methods)Object.assign(figures,{ablation:'ab',noise:'noise'});
  const files=new Map();
  for(const [name,key] of Object.entries(figures)){
    if(key==='slopes')await page.locator('#sensitivity summary').click();
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.locator('#export-'+key).click()]);
    const svg=fs.readFileSync(await dl.path(),'utf8');
    assert(/^<svg /.test(svg)&&!/<image|<script|<foreignObject|NaN|undefined|file:\/\//.test(svg));
    if(key==='slopes')await page.locator('#sensitivity summary').click();
    files.set(path.join(out,name+'.svg'),svg+'\n');
  }
  assert.deepEqual(problems,[]);
  if(verify){
    assert.equal(previous===next,true,'Reading copy of the tables has changed.');
    for(const [f,s] of files)assert.equal(fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')===s,true,path.basename(f));
  }else{
    fs.mkdirSync(out,{recursive:true});
    for(const [f,s] of files)fs.writeFileSync(f,s);
    fs.writeFileSync(index,next);
  }
  console.log(verify?'Verified':'Updated',blocks.length,'static entries and',files.size,'diagrams.');
  await page.close();
}

async function check(browser){
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:1250,height:920}});
  await page.goto(pageURL);
  if(!methods){
    await page.evaluate(()=>document.querySelectorAll('details').forEach(item=>item.open=true));
    const pictures=await page.evaluate(async()=>{
      const all=Array.from(document.querySelectorAll('.fixed-plate img'));
      await Promise.all(all.map(el=>{el.loading='eager';return el.decode();}));
      return all.map(el=>el.naturalWidth);
    });
    assert.deepEqual(pictures,[1000,1140,822,1070,128,128,128]);
    assert.equal(await page.locator('#pairs-body tr').count(),24);
    assert.equal(await page.locator('#stress-data tr').count(),6);
  }
  for(const w of [1250,680,390,320]){
    await page.setViewportSize({width:w,height:920});
    assert(await page.locator('.fixed-plate').first().isVisible());
    assert(!(await page.locator('#split').isVisible()));
    assert(!(await page.locator('#lab-panel').isVisible()));
    if(!methods)assert(await page.locator('#bench-body tr:visible,#compact-rows tr:visible').count()>=6);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
  }
  await page.close();
  console.log('Tested reading mode from 320 to 1,250 px.');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  try{await freeze(browser);await check(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
