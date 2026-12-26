/* Navigation, lossless image viewer, and the paired-sampling explanation. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const all = s => Array.from(document.querySelectorAll(s));
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#'+name+'"/></svg>';
  const pressed = (buttons, pick) => buttons.forEach(b => b.setAttribute('aria-pressed',String(b===pick)));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const display = (v,d=2) => Number(v).toFixed(d);
  const shots = window.STUDY.prints;
  const figures = window.STUDY.gallery;
  const menu = document.querySelector('.menu-toggle');
  const setMenu = open => {
    menu.setAttribute('aria-expanded',String(open));
    menu.querySelector('span').textContent = open ? '−' : '+';
    $('nav').classList.toggle('shown',open);
  };
  menu.addEventListener('click',()=>setMenu(menu.getAttribute('aria-expanded')!=='true'));
  document.addEventListener('click',e=>{if(!menu.contains(e.target)) setMenu(false);});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && $('nav').classList.contains('shown')) {setMenu(false); menu.focus();}
  });
  const nav = all('#nav a');
  const sections = nav.map(a=>$(a.hash.slice(1)));
  const progress=()=>{
    let idx=-1;
    sections.forEach((sec,i)=>{if(sec.getBoundingClientRect().top<=125) idx=i;});
    if(window.innerHeight+scrollY>=document.documentElement.scrollHeight-2) idx=sections.length-1;
    nav.forEach((a,i)=>{
      a.classList.toggle('current', i===idx);
      if(i===idx) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current');
    });
  };
  let queued=false;
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(()=>{progress();queued=false;});}},{passive:true});
  progress();
  const selection = new URLSearchParams(location.search);
  function openLinkedNote(){
    const target=$(location.hash.slice(1));
    if(target?.tagName==='DETAILS' && !target.hidden){
      target.open=true;
      requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
    }
  }
  all('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{
    const note=$(link.hash.slice(1));
    if(note?.tagName==='DETAILS'&&!note.hidden)note.open=true;
  }));
  addEventListener('hashchange',openLinkedNote);
  addEventListener('DOMContentLoaded',openLinkedNote);
  let active = 0, requested = 0, change = 0;
  const labels = {
    wave:'Follow the fine blue hooks along the breaking crest.',
    fuji:'Look for breaks in the snow line and grain in the sky.',
    wheel:'The spokes test how well fine, repeated lines survive.',
    wind:'Compare the grass behind the airborne sheets of paper.',
    bay:'The open sky makes residual noise easy to see.',
    fisher:'Trace the fishing lines from the figure to the water.'
  };

  function position(wipe,slider,cut){
    wipe.style.setProperty('--cut',cut+'%');
    const space=wipe.clientWidth;
    const a=wipe.querySelector('.tag-a'), b=wipe.querySelector('.tag-b');
    a.style.opacity=space*cut/100>a.offsetWidth+20 ? '1':'0';
    b.style.opacity=space*(100-cut)/100>b.offsetWidth+20 ? '1':'0';
    slider.setAttribute('aria-valuetext',Math.round(cut)+' percent '+($('versus').value==='ref'?'reference':'noisy input'));
  }
  function updateCut(value){
    const v=Math.max(0,Math.min(100,+value));
    $('split').value=$('large-split').value=v;
    position($('wipe'),$('split'),v);
    if($('full-image').open) position($('large-wipe'),$('large-split'),v);
  }
  for (const id of ['split','large-split']) {
    $(id).addEventListener('input',e=>updateCut(e.target.value));
    $(id).addEventListener('dblclick',()=>updateCut(50));
  }
  addEventListener('resize',()=>updateCut($('split').value));
  const linkFor = shot => '<a href="'+shot.object+'"><i>'+shot.title+'</i></a>';
  const srcFor=(id,kind)=>(kind==='ref'?'media/plates/'+id+'.png':'media/gallery/'+id+'-'+kind+'.webp');
  const preflight = async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return src;
  };

  async function showPrint(index,reset=true){
    if(!shots[index]) return;
    const ticket=++change, shot=shots[index], d=figures[shot.id], mode=$('versus').value;
    const left=srcFor(shot.id,mode),right=srcFor(shot.id,'out');
    requested=index;
    $('load-error').hidden=true;
    $('wipe').setAttribute('aria-busy','true');
    $('enlarge').disabled=true;
    if(ticket===1)$('wipe').classList.add('opening');
    try {
      if (!d) throw Error('Missing run');
      await Promise.all([preflight(left),preflight(right)]);
      if(ticket!==change) return;
      if(active!==index){
        active=index;pauseScan();renderPair();
      }
      $('before').src=left;
      $('after').src=right;
      $('before').alt=shot.title+(mode==='ref'?', digital reference':', Gaussian noise added');
      $('after').alt='ZS-N2N reconstruction of '+shot.title;
      $('before-tag').innerHTML=mode==='ref'?'Reference':'Noisy input <small>'+display(d.input_psnr)+' dB</small>';
      $('after-tag').innerHTML='ZS-N2N <small>'+display(d.output_psnr)+' dB</small>';
      $('print-caption').innerHTML='Hokusai, '+linkFor(shot)+'.';
      $('print-notes').textContent=labels[shot.id]+' Gaussian noise, σ = 25.';
      $('split').setAttribute('aria-label',mode==='ref'?'Compare reference and reconstruction':'Compare noisy input and reconstruction');
      const buttons=all('#thumbs button');
      pressed(buttons,buttons[active]);
      if(reset) updateCut(index===0?34:50); else updateCut($('split').value);
      if(location.protocol!=='file:' && (new URLSearchParams(location.search).has('print')||index)) {
        const target=new URL(location.href);
        target.searchParams.set('print',shot.id);
        history.replaceState(null,'',target);
      }
    } catch {
      if(ticket!==change) return;
      requested=active;
      $('load-error').hidden=false;
      $('load-error').textContent='This image could not load. Please select it again or try another print.';
      $('versus').value=$('before').src.endsWith('.png')?'ref':'in';
    } finally {
      if(ticket===change){
        $('wipe').removeAttribute('aria-busy');
        $('wipe').classList.remove('opening');
        $('enlarge').disabled=false;
      }
    }
  }
  $('source-list').replaceChildren();
  shots.forEach((s,i)=>{
    const btn=document.createElement('button');
    btn.setAttribute('aria-label','Compare '+s.name);
    btn.setAttribute('aria-pressed','false');
    btn.title=s.title;
    btn.innerHTML='<img src="media/thumbs/'+s.id+'.webp" width="208" height="116" alt="">';
    btn.onclick=()=>showPrint(i);
    btn.onkeydown=e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();
        const next=(i+(e.key==='ArrowLeft'?-1:1)+shots.length)%shots.length;
        $('thumbs').children[next].focus(); showPrint(next);
      }
    };
    $('thumbs').append(btn);
    const li=document.createElement('li');
    li.innerHTML=linkFor(s)+' ('+s.accession+'). '+s.credit+'.';
    $('source-list').append(li);
  });
  $('versus').onchange=()=>showPrint(requested,false);
  showPrint(Math.max(0,shots.findIndex(s=>s.id===selection.get('print'))));
  document.fonts.ready.then(()=>updateCut($('split').value));

  let zoom=1, panX=0, panY=0, drag=null;
  const big=$('large-wipe'), zoomWindow=$('zoom-window'), full=$('full-image');
  function pan(){
    const mw=big.clientWidth*(zoom-1)/2, mh=big.clientHeight*(zoom-1)/2;
    panX=Math.max(-mw, Math.min(panX,mw));
    panY=Math.max(-mh, Math.min(panY,mh));
    for(const img of [$('large-after'),$('large-before')]){
      img.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')';
      img.style.imageRendering=zoom>1?'pixelated':'auto';
    }
    big.style.setProperty('--pan-cut',((Number($('large-split').value)-50)/zoom+50-panX/Math.max(1,big.clientWidth)/zoom*100)+'%');
  }
  function setZoom(n){
    zoom=n;panX=0;panY=0;drag=null;
    zoomWindow.classList.toggle('zoomed',n>1);
    if(n>1) {
      const [x,y]=shots[active].detail_center;
      panX=(.5-x/1120)*big.clientWidth*zoom;
      panY=(.5-y/624)*big.clientHeight*zoom;
    }
    pan();updateCut($('split').value);
    $('zoom-note').textContent=n>1?'Drag the image to pan. Drag the handle to compare.':'Drag the divider. Select a magnification to inspect fine detail.';
    const buttons=all('.zoom button');
    pressed(buttons,buttons.find(b=>+b.dataset.zoom===n));
  }
  all('.zoom button').forEach(b=>b.onclick=()=>setZoom(+b.dataset.zoom));
  $('enlarge').onclick=()=>{
    $('large-after').src=$('after').src;
    $('large-before').src=$('before').src;
    $('large-left').textContent=$('versus').value==='ref'?'Reference':'Noisy input';
    $('big-title').textContent=shots[active].name;
    $('save-output').href=$('after').src;
    full.showModal();setZoom(1);
  };
  big.onpointerdown=e=>{
    if(zoom===1||!e.isPrimary) return;
    drag={x:e.clientX,y:e.clientY,panX,panY,cut:+$('split').value,
          slider:!!e.target.closest('.divider') || Math.abs(e.clientX-big.getBoundingClientRect().left-big.clientWidth*+$('split').value/100)<15};
    big.setPointerCapture(e.pointerId);big.classList.add('panning');
  };
  big.onpointermove=e=>{
    if(!drag||!big.hasPointerCapture(e.pointerId))return;
    if(drag.slider) updateCut(drag.cut+(e.clientX-drag.x)/big.clientWidth*100);
    else {panX=drag.panX+e.clientX-drag.x;panY=drag.panY+e.clientY-drag.y;}
    pan();
  };
  big.onlostpointercapture=()=>{drag=null;big.classList.remove('panning');};
  $('large-split').addEventListener('input',pan);
  $('large-split').addEventListener('dblclick',pan);
  full.onclose=()=>{zoom=1;drag=null;};
  addEventListener('resize',()=>{if(full.open)pan();});

  const video=document.querySelector('#cinema video');
  const playFilm=()=>{
    if(!video.dataset.loaded){
      video.querySelectorAll('[data-file]').forEach(s=>s.src=s.dataset.file);
      if(location.protocol==='file:' && window.CAPTIONS){
        $('captions').src=URL.createObjectURL(new Blob([window.CAPTIONS],{type:'text/vtt'}));
      }
      video.dataset.loaded='yes';video.load();
    }
    $('cinema').showModal();
    video.play().catch(()=>{ /* Native controls remain available. */ });
  };
  all('[data-film]').forEach(el=>el.onclick=e=>{e.preventDefault();playFilm();});
  $('cinema').onclose=()=>video.pause();
  all('dialog').forEach(el=>{
    el.querySelector('.close').onclick=()=>el.close();
    el.onclick=e=>{
      const r=el.getBoundingClientRect();
      if(e.target===el&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))el.close();
    };
  });

  const decode=s=>Uint8Array.from(atob(s), c=>c.charCodeAt(0));
  const crops={};
  for(const [name,values] of Object.entries(window.PATCHES.crop)){
    crops[name]={reference:decode(values.reference),noisy:decode(values.noisy)};
  }
  const views=[$('view-a'),$('view-b'),$('view-gap')];
  const sourceIndex=()=>shots[active].id;
  let lastPattern='', largest=0;
  const tile=$('patch'), ctx=tile.getContext('2d');
  let mode='noisy', px=9,py=8, scanning=0;
  const samples=(x,y)=>{
    if(mode==='ramp')return [24+4*x+2*y,24+4*x+2*y,24+4*x+2*y];
    if(mode==='checker')return ((x+y)&1)?[199,198,175]:[32,67,98];
    const k=3*(y*32+x);
    return crops[sourceIndex()][mode].subarray(k,k+3);
  };
  const descriptions={
    noisy:'The two means draw from disjoint pixels.',
    reference:'A clean edge can create a difference between the means.',
    ramp:'All blocks agree. The slope cancels exactly.',
    checker:'Both views are uniform, yet they disagree everywhere.'
  };
  function renderViews(){
    const grid=$('small-views');
    grid.style.setProperty('--cx',px*6.25+'%');
    grid.style.setProperty('--cy',py*6.25+'%');
    const key=sourceIndex()+mode;
    if(key===lastPattern)return;
    lastPattern=key;
    const images=views.map(()=>new ImageData(16,16));
    const gaps=[];
    for(let j=0;j<16;j++)for(let i=0;i<16;i++){
      const a=samples(i*2,j*2), b=samples(i*2+1,j*2);
      const c=samples(i*2,j*2+1), d=samples(i*2+1,j*2+1);
      const pos=(j*16+i)*4;
      for(let k=0;k<3;k++){
        images[0].data[pos+k]=(b[k]+c[k])/2;
        images[1].data[pos+k]=(a[k]+d[k])/2;
      }
      // Signed differences use the half-integers, before display rounding.
      const err=Math.abs((b[1]+c[1]-a[1]-d[1])/2);
      gaps.push(err);
      const t=Math.min(1,err/64);
      images[2].data.set([20+235*t,46+177*t,67+87*t],pos);
      for(const image of images)image.data[pos+3]=255;
    }
    views.forEach((v,i)=>v.getContext('2d').putImageData(images[i],0,0));
    const max=Math.max(...gaps);
    largest=gaps.indexOf(max);
    const real=mode==='noisy'||mode==='reference';
    $('choose-print').hidden=!real;
    $('region-label').textContent=(real?shots[active].name:mode==='ramp'?'Ramp':'Checkerboard')+' · 16 × 16 views';
    $('gap-report').textContent='Over 256 blocks, the mean absolute gap in the green channel is '+display(gaps.reduce((a,b)=>a+b)/256)+
       '. The brightest shade covers gaps of 64 or more.';
    $('gap-max').hidden=Math.min(...gaps)===max;
    $('gap-max').textContent='Find largest gap ('+max+')';
  }
  function renderPair(){
    renderViews();
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      ctx.fillStyle='rgb('+samples(x,y).join(',')+')';ctx.fillRect(x*12,y*12,12,12);
    }
    const x=px*2,y=py*2;
    ctx.lineWidth=6;ctx.strokeStyle='#142e43';ctx.strokeRect(x*12,y*12,24,24);
    ctx.lineWidth=3;ctx.strokeStyle='white';ctx.strokeRect(x*12,y*12,24,24);
    const vals=[samples(x,y),samples(x+1,y),samples(x,y+1),samples(x+1,y+1)].map(v=>v[1]);
    all('#cells .cell').forEach((el,i)=>el.textContent=vals[i]);
    const eq=(a,b)=>'('+a+' + '+b+') / 2 <b>= '+(a+b)/2+'</b>';
    $('eq-a').innerHTML=eq(vals[1],vals[2]);
    $('eq-b').innerHTML=eq(vals[0],vals[3]);
    $('coords').textContent='('+px+', '+py+')';
    const diff=Math.abs((vals[1]+vals[2]-vals[0]-vals[3])/2);
    $('pair-legend').textContent='Green channel, 8-bit values. |A − B| = '+diff+'.';
    $('pair-explain').textContent=descriptions[mode];
    const route=$('pair-lines');
    if(!reduced.matches){
      route.classList.remove('live'); void route.getBoundingClientRect(); route.classList.add('live');
    }
  }
  if(window.PrintFigures){
    $('export-pair').hidden=false;
    $('export-pair').onclick=()=>{
      pauseScan();
      const plate=mode==='ramp'||mode==='checker'?'':'Hokusai, '+shots[active].name+' (The Met)   ·   ';
      const label=plate+({noisy:'Noisy crop, σ = 25',reference:'Digital reference',ramp:'Linear ramp',checker:'Checkerboard'})[mode];
      window.PrintFigures.pair({id:(plate?sourceIndex()+'-':'')+mode,label,px,py,samples,views});
    };
  }
  function selectBlock(e){
    const r=e.currentTarget.getBoundingClientRect();
    const x=Math.max(0,Math.min(15,Math.floor(16*(e.clientX-r.left)/r.width)));
    const y=Math.max(0,Math.min(15,Math.floor(16*(e.clientY-r.top)/r.height)));
    if(x!==px || y!==py){px=x;py=y;renderPair();}
  }
  function pauseScan(){
    clearInterval(scanning);scanning=0;
    $('scan').setAttribute('aria-pressed','false');
    $('scan').querySelector('span').textContent='Scan blocks';
  }
  for(const el of [tile,...views]){
    el.onpointerdown=e=>{pauseScan();el.setPointerCapture(e.pointerId);selectBlock(e);};
    el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))selectBlock(e);};
  }
  $('gap-max').onclick=()=>{
    pauseScan();px=largest%16;py=Math.floor(largest/16);renderPair();
    tile.focus({preventScroll:true});
  };
  tile.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!delta)return;
    e.preventDefault();pauseScan();
    px=Math.max(0,Math.min(15,px+delta[0]));
    py=Math.max(0,Math.min(15,py+delta[1]));renderPair();
  };
  $('scan').onclick=()=>{
    if(scanning){pauseScan();return;}
    $('scan').setAttribute('aria-pressed','true');$('scan').querySelector('span').textContent='Pause scan';
    let ticks=0;
    const next=()=>{px=(px+1)%16;if(!px)py=(py+1)%16;renderPair();if(++ticks===16)pauseScan();};
    scanning=setInterval(next,900); next();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseScan();});
  const modes=all('#patterns button');
  modes.forEach(btn=>btn.onclick=()=>{
    pauseScan(); mode=btn.dataset.mode;pressed(modes,btn);renderPair();
  });
  renderPair();

  const paths=all('#loss-toggle button');
  const block=(s,style='')=>'<span class="block '+style+'">'+s+'</span>';
  const op='<span class="op" aria-hidden="true"></span>';
  const net=block('<span>g<sub>θ</sub></span>','net');
  function drawPath(btn){
    const isPair=btn.dataset.path==='pair';
    pressed(paths,btn);
    const path=$('route-diagram');
    if(isPair){
      const row=(u,v,first,last)=>'<div class="route-row">'+block(u,first)+op+net+op+block('g('+u+')',first)+
                '<small>vs.</small>'+block(v,last)+'</div>';
      path.innerHTML=row('A','B','a','b')+row('B','A','b','a')+
        '<span class="route-caption">One network, two prediction directions</span>';
      $('loss-eq').innerHTML='L<sub>pair</sub> = ½ [ MSE(g(A), B) <span class="term">+ MSE(g(B), A) ]</span>';
      $('loss-desc').textContent='After subtracting predicted noise from A, compare the result with B. Reverse the roles and average both errors. MSE denotes the mean squared error.';
    }else{
      const y=block('y','base'),D=block('D₁','net');
      path.innerHTML='<div class="route-row scale">'+y+op+D+op+net+op+block('g(A)','a')+'</div>'+
        '<div class="route-row scale">'+y+op+net+op+D+op+block('D₁(g(y))','a')+'</div>'+
        '<span class="route-caption">Compare the two endpoints, then repeat for D₂</span>';
      $('loss-eq').innerHTML='L<sub>scale</sub> = ½ [ MSE(g(A), D₁(g(y))) <span class="term">+ MSE(g(B), D₂(g(y))) ]</span>';
      $('loss-desc').textContent='A = D₁(y) and B = D₂(y). The first path downsamples before denoising. The second denoises the full image first. The loss penalizes their disagreement, with gradients through both paths.';
    }
  }
  paths.forEach(btn=>btn.onclick=()=>drawPath(btn));
  drawPath(paths[0]);

  let copyTimer;
  $('copy-btn').onclick=async()=>{
    clearTimeout(copyTimer);
    const value=$('bib').textContent;
    const label=$('copy-btn').querySelector('span');
    try{
      await navigator.clipboard.writeText(value);label.textContent='Copied';
    }catch{
      const range=document.createRange();range.selectNodeContents($('bib'));
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      let copied=false;
      try{copied=document.execCommand('copy');}catch{ /* Selection works without clipboard access. */ }
      label.textContent=copied?'Copied':'Text selected';
    }
    copyTimer=setTimeout(()=>{label.textContent='Copy BibTeX';},2400);
  };
})();
