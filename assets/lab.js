/* A short real training run embedded directly in the explanation. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {side,steps,score,photograph,unpack,pixels,removed,trainer}=window.TinyNetwork;
  const figure=$('live-training'), frame=$('local-run'), caption=$('fit-status');
  const track=figure.querySelector('.live-progress i');
  let ref=unpack(PATCHES.sample.wave),y=photograph(ref),own=false;
  let worker=null,busy=false,index=0,paintId=0,phase='ready',frozen=false,origin=0;
  let job,workerURL='',replayOnly=false;
  // A browser can resolve a blob worker asynchronously. Keep its URL live
  // until initialization has answered or the worker has been stopped.
  function releaseWorkerURL(){
    if(workerURL){URL.revokeObjectURL(workerURL);workerURL=''}
  }
  const state=v=>{phase=v;figure.dataset.state=v};
  function draw(id,photo){
    $(id).getContext('2d').putImageData(new ImageData(pixels(photo),side,side),0,0);
  }
  function active(){return !!job?.active&&!frozen}
  function kill(){
    if(worker)worker.terminate();
    releaseWorkerURL();worker=null;busy=false;cancelAnimationFrame(paintId);
  }
  function still(){
    if(own){frozen=true;kill();state('held');return}
    kill();frame.classList.remove('started');
    track.style.transform='scaleX(1)';$('count').textContent='Denoised';
    caption.textContent='Denoised wave patch after 1,000 updates (saved result).';
    state('still');
  }
  async function prepare(){
    // Before the figure enters, use the same initialization as the worker.
    // Keep the completed still for reduced motion and script-free reading.
    if(own||requested||Story.paused)return;
    state('ready');
    try{
      const images=await Promise.all(['initial','initial-noise'].map(async name=>{
        const photo=new Image();
        photo.src='media/figures/live-'+name+'.png';
        await photo.decode();return photo;
      }));
      if(phase!=='ready'||own||requested||Story.paused)return;
      draw('live-in',y);
      $('live-out').getContext('2d').drawImage(images[0],0,0);
      $('live-residual').getContext('2d').drawImage(images[1],0,0);
      track.style.transform='scaleX(0)';
      frame.classList.add('started');$('count').textContent='0 steps';
      caption.textContent='A 96 × 96 crop with additive Gaussian noise (σ = 25).';
    }catch{ /* The worker produces the same images on its first pass. */ }
  }
  function staticResult(){
    own=false;ref=unpack(PATCHES.sample.wave);y=photograph(ref);
    still();state('fallback');
    caption.textContent='Live training is unavailable here. These are the saved wave results.';
    $('again').hidden=$('own').hidden=true;
  }
  function finish(after,saved=false){
    const before=score(y,ref);
    const change=100*(1-10**((before-after)/10));
    const direction=change<0?'rose':'fell';
    kill();state('complete');
    figure.dataset.result=after.toFixed(5);
    figure.dataset.input=before.toFixed(5);
    $('count').textContent='Denoised';
    caption.textContent=(saved?'In the recorded 1,000-step fit, ':'After 1,000 steps, ')+'mean squared error against the '+(own?'original image':'clean scan')+' '+direction+' by '+Math.abs(change).toFixed(1)+'% on this 96 × 96 crop.';
  }
  function fail(){
    if(own||requested){staticResult();return}
    kill();replayOnly=true;
    $('own').hidden=true;
    caption.textContent='Live training is unavailable here. Loading a recorded fit on the wave.';
    state('waiting');recorded(null);
  }
  // The default example can replay the identical seed on slow devices. A
  // request to train here and any imported image use the actual worker.
  let requested=false,dispatch=0,compute=0,elapsed=0,shown=-1;
  const atlas=new Image();
  async function recorded(instance){
    const ticket=origin;
    atlas.src='media/figures/live-frames.png';
    try{
      await atlas.decode();
      if(own||ticket!==origin||instance!==worker||Story.reduced)return;
      if(!window.LOCAL_FIT)throw Error('Unavailable');
      kill();state('recorded');figure.dataset.mode='replay';
      draw('live-in',y);frame.classList.add('started');
      elapsed=0;shown=-1;
      caption.textContent='Replaying 40 recorded checkpoints from 1,000 updates on the wave patch.';
      $('again').textContent=replayOnly?'Replay':'Train here';
      Story.wake();
    }catch{
      if(ticket!==origin||instance!==worker)return;
      if(replayOnly)staticResult();
      else if(active())step();
    }
  }
  function showRecorded(delta){
    if(phase!=='recorded'||!active())return false;
    elapsed+=delta;
    const i=Math.min(LOCAL_FIT.length-1,Math.floor(elapsed/.17));
    if(i===shown)return true;
    shown=i;index=LOCAL_FIT[i][0];
    for(const [k,name] of ['live-out','live-residual'].entries()){
      const c=$(name).getContext('2d');
      c.drawImage(atlas,(i%4*2+k)*side,Math.floor(i/4)*side,side,side,0,0,side,side);
    }
    $('count').textContent=index.toLocaleString('en-US')+' steps';
    track.style.transform='scaleX('+(index/steps)+')';
    if(index===steps){finish(LOCAL_FIT[i][1],true);return false}
    return true;
  }
  function step(){
    if(!active()||!worker||busy||phase!=='running')return;
    busy=true;
    const delta=Math.min(index<10?1:index<50?4:index<100?5:10,steps-index);
    dispatch=performance.now();worker.postMessage({kind:'step',delta});
  }
  function start(){
    if(worker||!active()||phase==='complete'||phase==='fallback')return;
    if(replayOnly){state('waiting');recorded(null);return}
    state('running');index=0;busy=true;compute=0;figure.dataset.mode='live';
    try{
      workerURL=URL.createObjectURL(new Blob(['('+trainer.toString()+')();'],{type:'text/javascript'}));
      const instance=worker=new Worker(workerURL);
      instance.onerror=()=>{if(instance===worker)fail()};
      instance.onmessage=({data})=>{
        if(instance!==worker)return;
        releaseWorkerURL();
        if(data.error||!Number.isFinite(data.loss)){fail();return}
        busy=false;index=data.at;
        if(index>0)compute+=performance.now()-dispatch;
        if(index===0){
          draw('live-in',y);
          frame.classList.add('started');
          caption.textContent=own?'Training on a noisy center crop of your image.':'Fitting the network to the noisy wave patch.';
        }
        draw('live-out',data.frame);draw('live-residual',removed(y,data.frame));
        $('count').textContent=index.toLocaleString('en-US')+(index===1?' step':' steps');
        track.style.transform='scaleX('+(index/steps)+')';
        if(index===steps)finish(score(data.frame,ref));
        else if(!own&&!requested&&index===10&&compute>290)recorded(instance);
        else if(active())paintId=requestAnimationFrame(step);
      };
      instance.postMessage({kind:'init',y,withScale:1,binaries:window.ZS_KERNEL});
    }catch{fail()}
  }
  function reset(){
    kill();index=0;frozen=false;requested=true;
    delete figure.dataset.result;
    y=photograph(ref);state('ready');$('again').textContent=own?'Back to the wave':'Repeat';
    if(Story.paused)Story.resume();
    job.seen=true;
    if(!active())figure.scrollIntoView({block:'center',behavior:'instant'});
    if(active())start();else window.dispatchEvent(new Event('scroll'));
  }
  job=Story.watch(figure,{
    anchor:$('lab'),content:frame,minimum:.86,tick:showRecorded,
    enter(){
      if(phase==='ready'||phase==='still')start();
      else if(phase==='running')step();
    },
    leave(){cancelAnimationFrame(paintId)},
    preview(paused){
      if(paused&&phase==='ready'&&!own)still();
      if(!paused&&phase==='still')prepare();
    },
    restart(){
      if(phase==='held'){frozen=false;state('ready')}
      else if(phase==='still')prepare();
    },
    rest:still
  });
  prepare();
  $('again').onclick=()=>{
    origin++;
    if(replayOnly){
      if(Story.paused)Story.resume();
      state('waiting');recorded(null);return;
    }
    if(own){ref=unpack(PATCHES.sample.wave);own=false}
    reset();
  };
  $('own').onclick=()=>$('upload').click();
  $('upload').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    const ticket=++origin;frozen=true;
    let photo;
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('format');
      photo=await createImageBitmap(file);
      if(ticket!==origin)return;
      const n=Math.min(photo.width,photo.height);
      const tmp=document.createElement('canvas');tmp.width=tmp.height=side;
      const ctx=tmp.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,side,side);
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(photo,(photo.width-n)/2,(photo.height-n)/2,n,n,0,0,side,side);
      const data=ctx.getImageData(0,0,side,side).data;
      ref=Float32Array.from({length:side*side*3},(_,i)=>data[Math.floor(i/3)*4+i%3]/255);
      own=true;reset();
    }catch{
      frozen=false;Story.wake();caption.textContent='Choose a PNG, JPEG or WebP image.';step();
    }finally{photo?.close()}
  };
  addEventListener('pagehide',()=>{if(worker){kill();state('ready')}});
  addEventListener('pageshow',e=>{if(e.persisted&&active()&&phase==='ready')start()});
})();