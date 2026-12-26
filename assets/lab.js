/* The scoring reference stays on the main thread. The worker sees only y. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const side=96, maxSteps=1000;
  const photo=$('lab-image'), noise=$('lab-noise'), sigma=$('lab-sigma'), loss=$('lab-model');
  const run=$('fit-now'), reset=$('restart'), save=$('download-result'), status=$('fit-status');
  const patches=window.PATCHES.sample;
  let drawing, reference, observed, own=null, history=[], worker, mode='idle', lastStep=0, tag=0;
  const clamp=v=>Math.min(1,Math.max(0,v));
  const unpack=s=>Float32Array.from(atob(s),ch=>ch.charCodeAt(0)/255);
  const fixed=(value,n=2)=>Number(value).toFixed(n);
  const drawImage=(canvas,frame)=>{
    const context=canvas.getContext('2d');
    const bitmap=context.createImageData(side,side);
    for(let i=0;i<side*side;i++){
      for(let k=0;k<3;k++) bitmap.data[4*i+k]=Math.round(255*clamp(frame[3*i+k]));
      bitmap.data[4*i+3]=255;
    }
    context.putImageData(bitmap,0,0);
  };
  const psnr=prediction=>{
    let error=0;
    for(let i=0;i<reference.length;i++) error+=(reference[i]-clamp(prediction[i]))**2;
    return -10*Math.log10(Math.max(1e-12,error/reference.length));
  };
  function makeNoise(){
    let seed=67893;
    const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)+.5)/4294967296;
    const gaussian=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
    const iid=Float32Array.from({length:reference.length},gaussian);
    const blocks=Float32Array.from({length:reference.length/4},gaussian);
    const kind=noise.value, shift=kind==='shift'?1:0;
    observed=reference.map((v,i)=>{
      const x=((Math.floor(i/3)%side)+side-shift)%side;
      const y=(Math.floor(i/(3*side))+side-shift)%side;
      const index=(Math.floor(y/2)*side/2+Math.floor(x/2))*3+i%3;
      return v+(+sigma.value/255)*(kind==='iid'?iid[i]:blocks[index]);
    });
  }
  // Keep only paired comparisons on the same source and noise level in this tab.
  const fits=new Map(), overlay=$('baseline');
  let fixedSource='', version=0, previous='';
  const sourceKey=()=>photo.value+':'+version+':'+sigma.value;
  const condition=()=>noise.value+'-'+loss.value;
  const baselineFit=()=>fits.get(overlay.value);
  const signed=n=>Math.abs(n)<.005?'0.00':(n>0?'+':'')+fixed(n).replace('-','−');
  const tableSave=(text,name)=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
    a.download=name;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  function reviewFits(){
    const group=sourceKey();
    if(fixedSource!==group){
      fixedSource=group;fits.clear();previous='';
    }
    $('fit-records').hidden=!fits.size;
    const current=condition();
    const other=Array.from(fits.keys()).filter(k=>k!==current);
    if(previous && !other.includes(previous))previous=other.at(-1)||'';
    if(!previous && other.length && !fits.has(current))previous=other.at(-1);
    overlay.replaceChildren(new Option('None',''));
    for(const k of other){
      const record=fits.get(k);
      overlay.add(new Option(record.pattern+' · '+record.objective,k));
    }
    overlay.value=previous;
    overlay.parentElement.hidden=!other.length;
    const body=$('fit-body');
    body.replaceChildren();
    if(!fits.size)return;
    $('records-label').textContent=photo.selectedOptions[0].text+' · σ = '+sigma.value+' · 1,000 updates';
    for(const [k,rec] of fits){
      const row=body.insertRow();
      const patch=document.createElement('canvas');
      patch.width=patch.height=side;patch.setAttribute('aria-hidden','true');
      row.insertCell().append(patch);drawImage(patch,rec.frame);
      const cell=document.createElement('th');
      cell.scope='row';cell.textContent=rec.pattern;
      const obj=document.createElement('small');obj.textContent=rec.objective;cell.append(obj);row.append(cell);
      for(const v of [fixed(rec.base),fixed(rec.score),signed(rec.score-rec.base)])row.insertCell().textContent=v;
      row.dataset.key=k;
    }
    markComparison();
  }
  function markComparison(){
    const key=condition(), other=baselineFit(), result=fits.get(key);
    for(const row of $('fit-body').rows){
      row.classList.toggle('previous',row.dataset.key===overlay.value);
      row.classList.toggle('current-fit',mode==='done'&&row.dataset.key===key);
    }
    let msg='PSNR in dB. Keep the patch and σ fixed to compare noise patterns or losses.';
    if(other){
      msg='The gray curve shows the selected fit.';
      if(result && mode==='done'){
        const diff=result.score-other.score;
        msg+=' The current output differs by '+signed(diff)+' dB from that fit.';
      }
    }
    $('records-note').textContent=msg;
  }
  function recordFit(frame,score){
    const key=condition();
    fits.set(key,{pattern:noise.selectedOptions[0].text,objective:loss.selectedOptions[0].text,
      kind:noise.value,terms:loss.value,frame,curve:history.slice(),base:psnr(observed),score});
    reviewFits();
  }
  overlay.onchange=()=>{previous=overlay.value;markComparison();plot();};
  $('clear-fits').onclick=()=>{fits.clear();previous='';reviewFits();plot();reset.focus();};
  $('save-fits').onclick=()=>{
    const rows=['source,noise,level,objective,noise_seed,init_seed,step,input_psnr,output_psnr,gain_db,pair_loss,consistency_loss'];
    for(const r of fits.values()){
      const [t,q,p,c]=r.curve.at(-1);
      rows.push([photo.value,r.kind,sigma.value,r.terms,67893,18701,t,r.base.toFixed(8),q.toFixed(8),
        (q-r.base).toFixed(8),p.toFixed(12),c.toFixed(12)].join(','));
    }
    tableSave([...rows,''].join('\r\n'),'zs-n2n-comparison-'+photo.value+'-'+sigma.value+'.csv');
  };

  function plot(){
    const el=$('lab-graph');
    const W=Math.max(290,Math.round(el.clientWidth||400)), H=Math.round(Math.max(168, W*.53));
    const left=33, right=W-11, top=28, bottom=H-24;
    const base=psnr(observed);
    const overlayTrace=baselineFit()?.curve||[];
    const values=history.concat(overlayTrace).map(r=>r[1]);
    const low=Math.min(15,Math.floor(Math.min(base,...values)/5)*5);
    const high=Math.max(35,Math.ceil((Math.max(base,...values)+.7)/5)*5);
    const x=t=>left+(right-left)*t/maxSteps;
    const y=v=>top+(high-v)/(high-low)*(bottom-top);
    let ticks='';
    for(let value=low;value<=high;value+=high-low>27?10:5){
      ticks+='<line x1="'+left+'" x2="'+right+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="#d5dcdc"/>'+
        '<text x="'+(left-8)+'" y="'+(y(value)+4)+'" text-anchor="end">'+value+'</text>';
    }
    for(const step of [0,250,500,750,1000]){
      ticks+='<text x="'+x(step)+'" y="'+(H-4)+'" text-anchor="'+(step===0?'start':step===1000?'end':'middle')+'">'+step+'</text>';
    }
    const coordinates=trace=>trace.map(([t,v])=>fixed(x(t))+','+fixed(y(v))).join(' ');
    const path=coordinates(history);
    const head=history.at(-1);
    el.innerHTML='<svg role="img" aria-label="Live PSNR, input '+fixed(base)+' decibels'+
      (head?', current estimate '+fixed(head[1])+' decibels':'')+'" viewBox="0 0 '+W+' '+H+'" font-size="13.5">'+
      '<text x="0" y="13" font-weight="600">PSNR (dB)</text><text x="'+right+'" y="13" text-anchor="end">Dashed line = input</text>'+ticks+
      '<line x1="'+left+'" y1="'+y(base)+'" x2="'+right+'" y2="'+y(base)+'" stroke="#a04329" stroke-dasharray="5 4" stroke-width="1.6"/>'+
      (overlayTrace.length?'<polyline class="baseline-line" points="'+coordinates(overlayTrace)+'" fill="none" stroke="#73848c" stroke-width="2" stroke-linejoin="round"/>':'')+
      '<polyline points="'+path+'" fill="none" stroke="#174f76" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3"/>'+
      (head?'<circle cx="'+x(head[0])+'" cy="'+y(head[1])+'" r="4" fill="#174f76"/>':'')+'</svg>';
  }

  /* This function is serialized so the demonstration also works from file://. */
  function trainer(){
    let instance, theta, output, losses, at=0, withScale;
    self.onmessage=async e=>{
      try {
        if(e.data.kind==='init'){
          let result;
          for (const bytes of e.data.binaries){
            try{result=await WebAssembly.instantiate(Uint8Array.from(atob(bytes),ch=>ch.charCodeAt(0)));break;}
            catch { /* A browser without SIMD can use the scalar version. */ }
          }
          if(!result) throw Error('WebAssembly is unavailable.');
          instance=result.instance.exports;
          const floats=(fn,n)=>new Float32Array(instance.memory.buffer,instance[fn](),n);
          const n=instance.side()**2*3;
          output=floats('output',n);losses=floats('losses',2);
          theta=floats('theta',instance.parameters());
          floats('input',n).set(e.data.y);
          withScale=e.data.withScale;
          let pos=0, seed=18701;
          const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
          for(const [size,fan] of [[448,27],[2320,144],[51,16]]){
            for(let j=0;j<size;j++)theta[pos++]=(2*random()-1)/Math.sqrt(fan);
          }
          if(pos!==theta.length)throw Error('Invalid model width.');
          instance.prepare();instance.measure(withScale);
        }else{
          instance.train(e.data.delta,withScale,.002);
          at+=e.data.delta;
        }
        const snap=output.slice();
        self.postMessage({at,frame:snap,pair:losses[0],scale:losses[1],loss:losses[0]+losses[1]},[snap.buffer]);
      } catch (error) {self.postMessage({error:String(error)});}
    };
  }

  function endWorker(){
    tag++;
    if(worker)worker.terminate();
    worker=null;cancelAnimationFrame(drawing);
  }
  function toIdle(){
    endWorker();history=[];lastStep=0;
    reference=photo.value==='local'?own:unpack(patches[photo.value]);
    $('sigma-val').textContent=sigma.value;
    makeNoise();drawImage($('live-in'),observed);drawImage($('live-out'),observed);
    $('lab-in-psnr').textContent=fixed(psnr(observed))+' dB';
    $('lab-out-psnr').textContent='Unfitted';
    $('count').textContent='0 / 1,000';
    save.disabled=$('download-live').disabled=true;run.disabled=false;
    status.textContent='Ready. Only the noisy patch enters the loss.';
    run.textContent='Train network';mode='idle';reviewFits();plot();
  }
  function failure(){
    endWorker();run.disabled=true;mode='error';
    status.textContent='This browser cannot run the local trainer. See the recorded experiments above.';
  }
  let inFlight=false;
  function iterate(){
    if(mode!=='running'||inFlight||!worker)return;
    inFlight=true;
    const delta=Math.min(lastStep<10?1:lastStep<50?4:lastStep<100?5:10,maxSteps-lastStep);
    worker.postMessage({kind:'step',delta});
  }
  function pause(){
    if(mode==='running'){
      mode='paused';run.textContent='Resume';status.textContent='Paused at update '+lastStep+'.';
      cancelAnimationFrame(drawing);
    }
  }
  function start(){
    if(mode==='paused'){
      mode='running';run.textContent='Pause';status.textContent='Training in this tab…';
      iterate();return;
    }
    if(mode==='running'){pause();return;}
    toIdle();
    mode='running';run.textContent='Pause';status.textContent='Initializing the network…';
    try{
      const blob=new Blob(['('+trainer.toString()+')();'],{type:'text/javascript'});
      const url=URL.createObjectURL(blob);
      worker=new Worker(url);URL.revokeObjectURL(url);
      const session=tag;
      worker.onerror=()=>{if(session===tag)failure();};
      worker.onmessage=({data})=>{
        if(session!==tag)return;
        inFlight=false;
        if(data.error||!Number.isFinite(data.loss)){failure();return;}
        lastStep=data.at;
        const score=psnr(data.frame);
        history.push([lastStep,score,data.pair,data.scale]);
        drawImage($('live-out'),data.frame);plot();
        $('lab-out-psnr').textContent=fixed(score)+' dB';
        $('count').textContent=lastStep.toLocaleString('en-US')+' / 1,000';
        save.disabled=$('download-live').disabled=false;
        if(lastStep===maxSteps){
          endWorker();mode='done';run.textContent='Train again';
          recordFit(data.frame,score);
          const gap=score-psnr(observed);
          status.textContent='Finished. PSNR changed by '+(gap>=0?'+':'')+fixed(gap)+' dB.';
        }else if(mode==='running'){
          status.textContent='Training in this tab. Loss '+data.loss.toFixed(5)+'.';
          drawing=requestAnimationFrame(iterate);
        }else{
          status.textContent='Paused at update '+lastStep+'.';
        }
      };
      inFlight=true;
      worker.postMessage({kind:'init',y:observed,withScale:Number(loss.value==='full'),binaries:window.ZS_KERNEL});
    }catch{failure();}
  }
  window.STUDY.prints.forEach(p=>photo.add(new Option(p.name,p.id)));
  [photo,noise,loss].forEach(el=>el.onchange=toIdle);
  sigma.oninput=toIdle;run.onclick=start;reset.onclick=toIdle;
  save.onclick=()=>{
    const a=document.createElement('a');
    a.href=$('live-out').toDataURL('image/png');a.download='zs-n2n-patch-'+lastStep+'.png';a.click();
  };
  $('download-live').onclick=()=>{
    if(!history.length)return;
    const header='source,noise,level,objective,noise_seed,init_seed,step,input_psnr,output_psnr,pair_loss,consistency_loss';
    const base=psnr(observed).toFixed(8);
    const readings=history.map(([t,q,p,c])=>[photo.value,noise.value,sigma.value,loss.value,67893,18701,t,base,q.toFixed(8),p.toFixed(12),c.toFixed(12)].join(','));
    const content=[header,...readings,''].join('\r\n');
    tableSave(content,'zs-n2n-live-'+photo.value+'-'+noise.value+'-'+sigma.value+'-'+loss.value+'.csv');
  };
  document.querySelector('.file-link').onclick=()=>$('upload').click();
  $('upload').onchange=async()=>{
    const file=$('upload').files[0];
    if(!file)return;
    $('upload').value='';pause();
    let bitmap;
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('format');
      bitmap=await createImageBitmap(file);
      const n=Math.min(bitmap.width,bitmap.height);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,side,side);
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(bitmap,(bitmap.width-n)/2,(bitmap.height-n)/2,n,n,0,0,side,side);
      const data=ctx.getImageData(0,0,side,side).data;
      own=Float32Array.from({length:3*side*side},(_,i)=>data[4*Math.floor(i/3)+i%3]/255);
      if(!photo.querySelector('[value=local]'))photo.add(new Option('Local image','local'));
      version++;photo.value='local';toIdle();
      status.textContent='Center crop loaded locally. Synthetic noise added.';
    }catch{status.textContent='Please choose a readable PNG, JPEG or WebP image.';}
    finally{bitmap?.close();}
  };
  toIdle();
  addEventListener('resize',plot,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  addEventListener('pagehide',endWorker);
  addEventListener('pageshow',e=>{if(e.persisted && (mode==='running'||mode==='paused'))toIdle();});
})();
