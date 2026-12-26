/* Optional offline end-to-end check. Install Playwright and Chromium for this test. */
const playwright = require("playwright");
const engine = process.env.BROWSER_ENGINE || "chromium";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const root = path.resolve(__dirname, "../..");
const url = process.env.PROJECT_URL || pathToFileURL(path.join(root, "index.html")).href;
const partial = process.argv.includes("--preview");
const shots = process.env.REVIEW_DIR;

async function study(page){
  const errors=[], requests=[];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => {
    if(/^https?:/.test(req.url()) && new URL(url).origin !== new URL(req.url()).origin) requests.push(req.url());
  });
  page.setDefaultTimeout(process.env.PROJECT_URL ? 120000 : 30000);
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:100000});
  const el=s=>page.locator(s).first();
  const text=s=>el(s).textContent();
  const capture=async(s,id)=>{
    if(!shots)return;
    const node=el(s);
    await node.evaluate(e=>e.scrollIntoView({block:"center"}));
    await node.screenshot({path:path.join(shots,id+".png"),style:".mast{visibility:hidden}",animations:"disabled"});
  };
  await page.waitForFunction(()=>window.STUDY && document.querySelector("#stress-out-val")?.textContent);
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=>!document.querySelector('#wipe').hasAttribute('aria-busy'));
  assert(!await el('#load-error').isVisible());
  assert.equal(await el("html").getAttribute("lang"),"en");
  assert(!/[\u3400-\u9fff]/.test(await text("body")));
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll("a[href^='#']")]
    .map(a=>a.hash.slice(1)).filter(id=>!document.getElementById(id))),[]);
  const summary=await page.evaluate(()=>{
    const ids=Array.from(document.querySelectorAll("[id]"),n=>n.id);
    return [ids.length, new Set(ids).size, document.querySelectorAll("#thumbs button").length];
  });
  assert.equal(summary[0],summary[1]);assert.equal(summary[2],6);
  console.log("Unique targets and six prints.");
  const prints=await page.evaluate(()=>window.STUDY.prints.map(p=>p.id));
  for(let [i,id] of prints.entries()){
    await page.locator("#thumbs button").nth(i).click();
    await page.waitForFunction(k=>document.querySelector("#after").src.endsWith("/"+k+"-out.webp"),id);
    assert.equal(await text("#region-label"),await page.evaluate(i=>window.STUDY.prints[i].name+" · 16 × 16 views",i));
    await el("#versus").selectOption("ref");
    await page.waitForFunction(k=>document.querySelector("#before").src.endsWith("/"+k+".png"),id);
    await el("#versus").selectOption("in");
    await page.waitForFunction(k=>document.querySelector("#before").src.endsWith("/"+k+"-in.webp"),id);
    assert.deepEqual(await page.evaluate(()=>["before","after"].map(id=>document.getElementById(id).naturalWidth)),[1120,1120]);
  }
  await el("#thumbs button").click();
  await page.waitForFunction(()=>document.querySelector("#after").src.endsWith("wave-out.webp"));
  await el("#split").press("Home");assert.equal(await el("#split").inputValue(),"0");
  await el("#split").press("End");assert.equal(await el("#split").inputValue(),"100");
  await el("#split").dblclick({position:{x:122,y:90}});assert.equal(await el("#split").inputValue(),"50");
  const box=await el("#wipe").boundingBox();
  const px=q=>box.x+q*box.width, mid=box.y+box.height/2;
  await page.mouse.move(px(.5),mid);await page.mouse.down();
  await page.mouse.move(px(.3),mid,{steps:6});await page.mouse.up();
  assert(Math.abs(Number(await el("#split").inputValue())-30)<1);
  await el("#enlarge").click();
  await el('[data-zoom="4"]').click();
  const big=await el("#large-wipe").boundingBox();
  const move=async(a,b,d,e)=>{
    await page.mouse.move(a,b);await page.mouse.down();
    await page.mouse.move(a+d,b+e,{steps:5});await page.mouse.up();
  };
  const before=await el("#large-after").getAttribute("style");
  await move(big.x+big.width*.73,big.y+big.height*.48,50,40);
  const after=await el("#large-after").getAttribute("style");
  assert.notEqual(after,before);
  const divider=await el("#large-wipe .divider span").boundingBox();
  await move(divider.x+divider.width/2,divider.y+divider.height/2,95,0);
  assert(Number(await el("#large-split").inputValue())>35);
  await capture("#full-image","zoom");
  await page.keyboard.press("Escape");assert(!(await el("#full-image").isVisible()));
  console.log("All comparisons, slider, 4x zoom, pan and enlarged divider.");
  assert.match(await text("#gap-report"),/20\.87/);
  await el("#gap-max").click();assert.match(await text("#pair-legend"),/= 92\.5\./);
  const coords=await text("#coords");
  await el("#view-a").click({position:{x:3,y:3}});
  assert.equal(await text("#coords"),"(0, 0)");assert.notEqual(coords,"(0, 0)");
  await el('[data-mode="ramp"]').click();
  assert.match(await text("#gap-report"),/0\.00/);
  assert.match(await text("#pair-legend"),/ = 0\./);
  const coord=await text("#coords");await el("#patch").press("ArrowDown");
  assert.notEqual(coord,await text("#coords"));
  await el('[data-mode="checker"]').click();assert.match(await text("#pair-legend"),/ = 131\./);
  assert.match(await text("#gap-report"),/131\.00/);
  assert(!(await el("#gap-max").isVisible()));
  await el("#scan").click();assert.equal(await el("#scan").getAttribute("aria-pressed"),"true");
  await el("#scan").click();assert.equal(await el("#scan").getAttribute("aria-pressed"),"false");
  await el('[data-path="scale"]').click();assert.match(await text("#loss-desc"),/both paths/);
  await el('[data-path="pair"]').click();assert.match(await text("#loss-desc"),/MSE/);
  console.log("Sampling controls and two loss functions.");

  if(!partial){
    assert.equal(await page.locator("#bench-body tr").count(),6);
    assert.equal(await page.locator("#pairs-body tr").count(),24);
    assert.equal(await page.locator("#stress-data tr").count(),6);
    assert.equal(await page.locator("#oracle-table tr").count(),6);
    await el("#oracle summary").click();assert.match(await text("#oracle-note"),/3,000/);
    if(await page.evaluate(()=>!!window.STUDY.deviceCheck)){
      await el("#device-check summary").click();assert.match(await text("#device-note"),/dB on Kodak/);
      await el("#device-check summary").click();
    }
    await el("#oracle summary").click();
    assert(!/—|NaN|undefined/.test(await text("#bench-body")));
    const axes=[];
    for(const [budget,value,n] of [[1000,'−0.15',7],[2000,'+0.05',12],[3000,'+0.26',18]]){
      await el('[data-budget="'+budget+'"]').click();
      assert((await text('#ab-readout')).includes('Change '+value+' dB. '+n+' of 24'));
      assert((await text('#ab-at')).includes(budget.toLocaleString('en-US')));
      axes.push(await page.locator('#ab-dots text').allTextContents());
    }
    assert.deepEqual(axes[0],axes[1]);assert.deepEqual(axes[1],axes[2]);
    await el("#photo-select").selectOption("kodim07");assert.match(await text("#ab-readout"),/Kodak 07/);
    await el('#ab-dots [data-index="12"] rect').click();assert.equal(await el("#photo-select").inputValue(),"kodim13");
    await el('#ab-dots [data-index="-1"] rect').click();assert.equal(await el("#photo-select").inputValue(),"all");
    for(let sel of ["#bench-summary","#ab-summary","#stress-summary","#offset-summary"])console.log(await text(sel));
  }
  for(const id of prints){

    await el("#detail-select").selectOption(id);
    for(let i=0;i<6;i++){
      if(i===5)await el('[data-phase="1"]').click();
      else await el('#noise-plot [data-index="'+i+'"] rect').click();
      for(let errors of [false,true]){
        await el("#error-view").setChecked(errors);
        await page.waitForFunction(({id,i,errors})=>document.getElementById("stress-out").src.endsWith(
          id+"-"+i+"-out"+(errors?"-error":"")+".webp"),{id,i,errors});
        assert.equal(await el("#error-guide").isVisible(),errors);
        assert.equal(await el("#strength").isDisabled(),i===5);
        assert.equal(await text("#stress-out-val"),await page.evaluate(({id,i,errors})=>{
          let r=window.STUDY.probe[id][i][0];
          return errors?r.out_mae_8bit.toFixed(4):r.output_psnr.toFixed(2)+" dB";
        },{id,i,errors}));
        if(id==="wave" && i===4 && errors)await capture("#stress","error-map");
      }
    }
    await el('[data-phase="0"]').click();
  }
  await el("#error-view").uncheck();await el("#detail-select").selectOption("wave");
  await el("#neighbors summary").click();
  assert.equal(await page.locator("#lag-shifted span.half").count(),4);
  assert.match(await text("#cross-result"),/66.5%/);
  await el('[data-lag="theory"]').click();
  assert.equal(await page.locator("#lag-shifted span").nth(4).textContent(),"0");
  await el('[data-lag="measured"]').click();
  assert.equal(await page.locator("#lag-shifted span").nth(4).textContent(),"0.001");
  await capture("#neighbors","neighbors");
  await el("#neighbors summary").click();
  await el("#sensitivity summary").click();
  const cells=page.locator("#slope-map span");
  assert.equal(await cells.count(),25);
  assert.equal(await cells.nth(12).textContent(),"0.176");
  await capture("#sensitivity","sensitivity");
  for(const scale of ["full","views"]){
    await el('[data-scale="'+scale+'"]').click();
    for(let i=0;i<6;i++){
      await el('[data-slope="'+i+'"]').click();
      const expected=await page.evaluate(({scale,i})=>window.SENSITIVITY[scale][i].map(
        x=>(Math.abs(x)<.0005?0:x).toFixed(3).replace("-","−")),{scale,i});
      assert.deepEqual(await cells.allTextContents(),expected);
      assert.equal(await el('[data-slope="'+i+'"]').getAttribute("aria-pressed"),"true");
    }
  }
  await el("#sensitivity summary").click();
  await el("#replay-start").click();await page.waitForFunction(()=>document.querySelector("#replay-step").value!=="17");
  await el("#replay-start").click();await el("#replay-step").press("Home");
  assert.equal(await text("#replay-time"),"1");await el("#replay-step").press("End");
  assert.equal(await text("#replay-time"),"1,500");
  await el("#replay-step").press("ArrowLeft");assert.equal(await text("#replay-time"),"1,250");
  console.log("Noise conditions, MAE, aligned and displaced grids, recorded checkpoints.");
  const started=Date.now();
  await el("#lab-image").selectOption("wind");await el("#lab-noise").selectOption("shift");
  await el("#lab-sigma").press("End");assert.equal(await text("#sigma-val"),"50");
  await el("#lab-model").selectOption("pair");
  await el("#upload").setInputFiles(path.join(root,"media/details/fuji.png"));
  await page.waitForFunction(()=>document.querySelector("#lab-image").value==="local");
  await el("#fit-now").click();
  await page.waitForFunction(()=>!document.querySelector("#count").textContent.startsWith("0 / "));
  await el("#fit-now").click();assert.equal(await text("#fit-now"),"Resume");
  await el("#fit-now").click();
  await page.waitForFunction(()=>document.querySelector("#fit-now").textContent==="Train again",null,{timeout:210000});
  for(let id of ["#download-live","#download-result"]){
    const [download]=await Promise.all([page.waitForEvent("download"),el(id).click()]);
    const data=fs.readFileSync(await download.path());
    if(id==="#download-live"){
      const lines=data.toString().trim().split(/\r?\n/);
      assert(lines.length>100);
      const columns=lines.at(-1).split(",");
      assert.deepEqual(columns.slice(0,7),["local","shift","50","pair","67893","18701","1000"]);
      assert.equal(Number(columns.at(-1)),0);
      assert.equal(Number(columns[8]).toFixed(2)+" dB",await text("#lab-out-psnr"));
    }else assert.equal(data.readUInt32BE(16),96);
  }
  console.log("First fit and downloads in", (Date.now()-started)/1000, "s.");
  const countRows=()=>page.locator("#fit-body tr").count();
  assert.equal(await countRows(),1);
  await el("#lab-model").selectOption("full");
  assert.equal(await el("#baseline").inputValue(),"shift-pair");
  assert(await el(".baseline-line").isVisible());
  await el("#fit-now").click();
  await page.waitForFunction(()=>document.querySelector("#fit-now").textContent==="Train again",null,{timeout:210000});
  assert.equal(await countRows(),2);
  const [tableFile]=await Promise.all([page.waitForEvent("download"),el("#save-fits").click()]);
  const matrix=fs.readFileSync(await tableFile.path(),"utf8").trim().split(/\r?\n/).map(row=>row.split(","));
  assert.equal(matrix.length,3);
  assert.equal(matrix[1][7],matrix[2][7]);
  assert.equal(matrix[1][3],"pair");assert.equal(matrix[2][3],"full");
  assert.equal(+matrix[1].at(-1),0);assert(+matrix[2].at(-1)>0);
  for(const row of matrix.slice(1))assert(Math.abs(+row[9]-(+row[8]-row[7]))<1e-6);
  await capture("#lab-panel","lab-paired");
  await page.setViewportSize({width:320,height:796});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await capture("#fit-records","lab-paired-narrow");
  await page.setViewportSize({width:1280,height:900});
  await el("#baseline").selectOption("");
  assert.equal(await page.locator(".baseline-line").count(),0);
  await el("#restart").click();assert.equal(await text("#count"),"0 / 1,000");
  assert.equal(await countRows(),2);
  await el("#lab-image").selectOption("wave");
  assert.equal(await countRows(),0);
  console.log("Local image, two matched 1,000-step fits, pause, resume, reset, overlaid curves and PNG/CSV exports.");
  // Exercise both clipboard branches without changing the test machine's clipboard.
  await page.evaluate(()=>{
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
      writeText: async value=>{await new Promise(r=>setTimeout(r,50));window.testBib=value;}
    }});
  });
  await el("#copy-btn").click();
  await page.waitForFunction(()=>document.querySelector("#copy-btn span").textContent==="Copied");
  assert.equal(await page.evaluate(()=>window.testBib),await text("#bib"));
  await page.evaluate(()=>{
    navigator.clipboard.writeText=async()=>{throw Error("Unavailable");};
    document.execCommand=()=>false;
  });
  await el("#copy-btn").click();
  await page.waitForFunction(()=>document.querySelector("#copy-btn span").textContent==="Text selected");
  // Firefox on Windows exposes the selected text with CRLF line endings.
  const selectedText=await page.evaluate(()=>getSelection().toString());
  assert.equal(selectedText.replace(/\r\n/g,"\n"),await text("#bib"));
  for(const width of [320,360,390,430,580,768,930,1024,1440]){
    await page.setViewportSize({width,height:835});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert(overflow<=0,"Unexpected overflow at "+width+" px: "+overflow);
    if(width===360){
      await el(".menu-toggle").click();await el('#nav a[href="#lab"]').click();
      assert.equal(await el(".menu-toggle").getAttribute("aria-expanded"),"false");
      await capture("#lab-panel","mobile-lab");
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log("No unexpected requests, no JS errors. Tested viewports 320–1,440 px.");
}

(async()=>{
  const browser=await playwright[engine].launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  console.log(engine,browser.version());
  try{
    const page=await browser.newPage({locale:"en-US",viewport:{width:1280,height:900},reducedMotion:"reduce",acceptDownloads:true});
    await study(page);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
