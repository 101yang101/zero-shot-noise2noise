/* Print comparison. One gentle pass crosses the crest, then yields to the reader. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=s=>Array.from(document.querySelectorAll(s));
  const {ease,clamp}=window.Story;
  const pressed=(buttons,current)=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===current)));
  const shots=window.STUDY.prints;
  const details={
    wave:$('print-detail')?.textContent,
    fuji:'The snow streaks on Mount Fuji provide a fine-scale contrast with the broad red slope.',
    wheel:'The narrow spokes of the waterwheel cross a region of nearly uniform color.',
    wind:'The diagonal trunks and fine lines in the grass show detail at different scales.',
    bay:'The snow line on Mount Fuji borders a broad area of nearly uniform sky.',
    fisher:'Thin fishing lines run across the horizontal bands of color in the water.'
  };
  let active=0,serial=0;
  const split=$('split'),wipe=$('wipe');
  function position(wipe,slider,cut){
    wipe.style.setProperty('--cut',cut+'%');
    const size=wipe.clientWidth;
    const a=wipe.querySelector('.tag-a'),b=wipe.querySelector('.tag-b');
    a.style.opacity=size*cut/100>a.offsetWidth+20?'1':'0';
    b.style.opacity=size*(100-cut)/100>b.offsetWidth+20?'1':'0';
    slider.setAttribute('aria-valuetext',Math.round(cut)+'% '+(a.textContent.toLowerCase()));
  }
  function updateCut(v){
    const cut=clamp(+v,0,100);
    split.value=$('large-split').value=cut;
    position(wipe,split,cut);
    if($('full-image').open)position($('large-wipe'),$('large-split'),cut);
  }
  const sweep=Story.animation(wipe,{
    minimum:.2,duration:8.8,
    // Keep the first pass intact when one of the large plates arrives late.
    ready:()=>wipe.classList.contains('ready'),
    paint(t){
      const v=63-42*ease((t-.54)/3.7)+20*ease((t-5.7)/2.8);
      updateCut(v);
    }
  });
  for(const input of [split,$('large-split')]){
    input.addEventListener('pointerdown',()=>{if(!sweep.locked)sweep.take()});
    input.addEventListener('input',e=>{
      const value=e.target.value;
      if(!sweep.locked)sweep.take();
      updateCut(value);
    });
    input.addEventListener('dblclick',()=>updateCut(50));
  }
  const srcFor=(key,kind)=>kind==='ref'?'media/plates/'+key+'.png':'media/gallery/'+key+'-'+kind+'.webp';
  const prepare=async src=>{const image=new Image();image.src=src;await image.decode();return src};
  async function showPrint(index,initial=false){
    if(!shots[index])return;
    const id=++serial,shot=shots[index];
    $('load-error').hidden=true;
    const old=wipe.classList.contains('ready');
    wipe.setAttribute('aria-busy','true');
    $('enlarge').disabled=true;
    try{
      const [left,right]=await Promise.all([prepare(srcFor(shot.id,'in')),prepare(srcFor(shot.id,'out'))]);
      if(id!==serial)return;
      const place=()=>{
        if(id!==serial)return;
        active=index;
        if($('print-detail'))$('print-detail').textContent=details[shot.id];
        $('before').src=left;$('after').src=right;
        $('before').alt=shot.title+', with added Gaussian noise';
        $('after').alt='Restoration of '+shot.title;
        $('print-caption').innerHTML='Hokusai, <a href="'+shot.object+'"><i>'+shot.title+'</i></a>';
        const pick=all('#thumbs button');pressed(pick,pick[index]);
        if(location.protocol!=='file:'&&!initial){
          const url=new URL(location.href);
          if(index)url.searchParams.set('print',shot.id);else url.searchParams.delete('print');
          history.replaceState(null,'',url);
        }
        wipe.classList.add('ready');
        Story.wake();
      };
      if(old&&!Story.paused&&!initial){
        const overlay=document.createElement('div');
        overlay.className='old-art';
        for(const el of [ $('after'),$('before') ]){
          const node=el.cloneNode();node.removeAttribute('id');node.alt='';overlay.append(node);
        }
        overlay.setAttribute('aria-hidden','true');
        wipe.prepend(overlay);
        place();
        overlay.animate([{opacity:1},{opacity:0}],{duration:480,easing:'ease-in-out'}).finished.then(()=>overlay.remove());
      }else place();
    }catch{
      if(serial!==id)return;
      $('load-error').hidden=false;$('load-error').textContent='This image did not load. Choose another print or try again.';
    }finally{
      if(serial===id){wipe.removeAttribute('aria-busy');$('enlarge').disabled=false}
    }
  }
  shots.forEach((shot,i)=>{
    const btn=document.createElement('button');
    btn.setAttribute('aria-label','Compare '+shot.name);
    btn.setAttribute('aria-pressed',String(i===0));
    btn.title=shot.name;
    const img=new Image(208,116);
    img.alt='';img.src='media/thumbs/'+shot.id+'.webp';btn.append(img);
    btn.onclick=()=>{
      const value=+split.value;
      if(!sweep.locked)sweep.take();
      updateCut(value<19||value>81?41:value);
      showPrint(i);
    };
    btn.onkeydown=e=>{
      if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
      e.preventDefault();
      const next=(i+(e.key==='ArrowLeft'?-1:1)+shots.length)%shots.length;
      const other=$('thumbs').children[next];other.focus();other.click();
    };
    $('thumbs').append(btn);
  });
  const pick=new URLSearchParams(location.search).get('print');
  showPrint(Math.max(0,shots.findIndex(s=>s.id===pick)),true);
  document.fonts.ready.then(()=>updateCut(split.value));
  window.addEventListener('resize',()=>updateCut(split.value));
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
    $('zoom-note').textContent=n>1?'Drag to pan. Move the line to compare.':'Move the line to compare.';
    const buttons=all('.zoom button');
    pressed(buttons,buttons.find(b=>+b.dataset.zoom===n));
  }
  all('.zoom button').forEach(b=>b.onclick=()=>setZoom(+b.dataset.zoom));
  $('enlarge').onclick=()=>{
    $('large-after').src=$('after').src;
    $('large-before').src=$('before').src;
    $('large-left').textContent='Noisy input';
    $('reference').checked=false;
    $('big-title').textContent=shots[active].name;
    if(!sweep.locked)sweep.take();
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


  full.querySelector('.close').onclick=()=>full.close();
  full.addEventListener('click',e=>{
    if(e.target!==full)return;
    const box=full.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)full.close();
  });
  $('reference').onchange=async()=>{
    const ref=$('reference'),use=ref.checked,src=srcFor(shots[active].id,use?'ref':'in');
    try{
      await prepare(src);
      if(!full.open||use!==ref.checked||src!==srcFor(shots[active].id,use?'ref':'in'))return;
      $('large-before').src=src;
      $('large-left').textContent=use?'Clean scan':'Noisy input';
      updateCut(split.value);
    }catch{ref.checked=!use}
  };
})();
/* The four-pixel film, wave diagrams and measured training states. */
(() => {
  'use strict';
  const {clamp}=Story;
  const phone=matchMedia('(max-width: 680px)');
  let chosen=WaveArt.initialPoint();
  const redraw=[];
  function follow(x,y){
    chosen=[x,y];
    const {values,green:[a,b],info}=WaveArt.example({pick:chosen});
    const v=n=>n.toFixed(2);
    const labels={a,b,rawA:v(info.a[0]),rawB:v(info.b[0]),restB:v(info.b[2]),scaleB:v(info.b[3]),
      corner1:v(info.denoised[0]),corner4:v(info.denoised[3])};
    const clipped=[...info.denoised,...info.a.slice(2),...info.b.slice(2)].some(t=>t<0||t>255);
    document.getElementById('clipping').hidden=!clipped;
    document.getElementById('detail-link').href='notes.html'+WaveArt.pointQuery(chosen)+'#one-pixel';
    for(const node of document.querySelectorAll('[data-pixel]'))node.textContent=labels[node.dataset.pixel];
    const at='row '+(y+1)+', column '+(x+1);
    document.getElementById('where').textContent='Block '+(x+1)+', row '+(y+1)+'. A is '+a+'. B is '+b+'. Green channel.';
    function describe(id,alt){
      const art=document.getElementById(id);
      art.setAttribute('aria-label',alt);
      // The offline stills depict the default block only. If images arrive
      // late, show a precise description of the selected block meanwhile.
      const other=x!==11||y!==7;
      art.classList.toggle('other-cell',other);
      art.querySelector('picture img').alt=alt;
      let note=art.querySelector('.cell-summary');
      if(other&&!note){
        note=document.createElement('p');note.className='cell-summary';
        note.setAttribute('aria-hidden','true');art.querySelector('.stage').append(note);
      }
      if(note)note.textContent=alt;
      if(other){
        const movie=art.querySelector('video.on');
        if(movie){movie.pause();movie.classList.remove('on')}
      }
    }
    describe('pairing','At '+at+', the green values '+values[1]+' and '+values[2]+' average to '+a+' in A. The other diagonal, '+values[0]+' and '+values[3]+', gives '+b+' at the same position in B.');
    describe('prediction','At '+at+', restored A is '+v(info.a[2])+' against noisy B at '+labels.rawB+'. Restored B is '+labels.restB+' against noisy A at '+labels.rawA+'.');
    describe('consistency','At '+at+', averaging first gives '+labels.restB+' in restored B. Denoising first gives '+labels.scaleB+' by averaging '+labels.corner1+' and '+labels.corner4+'.');
    for(const fn of redraw)fn();
  }
  for(const el of document.querySelectorAll('[data-art]')){
    const key=el.dataset.art,stage=el.querySelector('.stage');
    const canvas=stage.querySelector('canvas'),video=stage.querySelector('video');
    const btn=el.querySelector('.reprise'),scrub=el.querySelector('.scrub');
    const hit=el.querySelector('.hit-block');
    const [w,h,sw,sh,duration]=WaveArt.timing[key];
    stage.style.setProperty('--ratio',w+'/'+h);stage.style.setProperty('--mobile',sw+'/'+sh);
    let options={},loaded=false,seen=-1,saved=-1;
    let scene,failed=false;
    function fallback(){
      failed=true;el.classList.add('still-figure');
      if(!video||el.classList.contains('other-cell')||phone.matches||Story.paused||!scene.active)return;
      video.muted=true;
      if(!video.dataset.ready){
        for(const source of video.querySelectorAll('source'))source.src=source.dataset.src;
        video.dataset.ready='true';video.load();
      }
      video.play().then(()=>video.classList.add('on')).catch(()=>{});
    }
    function paint(t,force=false){
      if(!loaded)return;
      // Track a 60 Hz display during motion. A high refresh rate should not
      // require drawing the same training checkpoint hundreds of times.
      if(!force&&Math.abs(t-seen)<1/65&&t<duration)return;
      if(!force&&key==='replay'&&t<duration&&seen>=0){
        const frame=Math.min(17,Math.floor(Math.max(0,t-.42)*18/6.20));
        const changing=(t>2.4&&t<3.1)||(t>6&&t<7.55);
        if(!changing&&saved===frame&&Math.abs(t-seen)<.25)return;
      }
      seen=t;
      const m=phone.matches;
      const scale=clamp(Math.max(1,devicePixelRatio||1)*stage.clientWidth/(m?sw:w),1,2.5);
      const result=WaveArt.draw(canvas,key,t,m,scale,{...options,pick:chosen});
      canvas.classList.add('ready');
      if(scrub&&result&&result.frame!==saved){
        saved=result.frame;
        scrub.value=result.frame;
        scrub.setAttribute('aria-valuetext','Update '+result.step+' of 1,500');
      }
    }
    scene=Story.animation(el,{
      duration,paint,ready:()=>loaded,
      activate(){if(failed)fallback()},
      suspend(){if(video&&!video.paused)video.pause()},
      done(){paint(duration,true)}
    });
    if(key==='predict'||key==='scale')redraw.push(()=>paint(scene.t,true));
    WaveArt.load(key).then(()=>{loaded=true;paint(scene.t,true);Story.wake()}).catch(fallback);
    btn.onclick=()=>{
      options={};
      seen=-1;scene.replay();
    };
    let width=0,resize=0;
    new ResizeObserver(()=>{
      if(width===stage.clientWidth||resize)return;
      resize=requestAnimationFrame(()=>{
        resize=0;
        width=stage.clientWidth;
        if(video&&phone.matches){video.pause();video.classList.remove('on')}
        paint(scene.t,true);
      });
    }).observe(stage);
    if(hit){
      // Keep an explicit selection through reloads and the Back button.
      // Wait for a drag to settle instead of changing history for every cell.
      let pendingLink;
      function remember(){
        const url=new URL(location.href);
        if(WaveArt.pointQuery(chosen))url.searchParams.set('cell',chosen.map(v=>v+1).join(','));
        else url.searchParams.delete('cell');
        if(url.href!==location.href)history.replaceState(history.state,'',url);
      }
      const explain=(x,y)=>{
        if(!loaded)return;
        x=clamp(x,0,15);y=clamp(y,0,15);
        follow(x,y);
        if(location.protocol==='http:'||location.protocol==='https:'){
          clearTimeout(pendingLink);pendingLink=setTimeout(remember,180);
        }
        scene.take(duration);
        paint(duration,true);
      };
      function choose(e){
        const b=hit.getBoundingClientRect();
        explain(Math.floor(16*(e.clientX-b.x)/b.width),Math.floor(16*(e.clientY-b.y)/b.height));
      }
      // A vertical scroll on a phone must never select a block or skip the lesson.
      hit.addEventListener('pointerdown',e=>{
        if(!e.isPrimary||e.button!==0||e.pointerType!=='mouse')return;
        if(scene.t<2.65&&!scene.locked)return;
        hit.setPointerCapture(e.pointerId);choose(e);
      });
      hit.onpointermove=e=>{
        if(e.pointerType==='mouse'&&hit.hasPointerCapture(e.pointerId))choose(e);
      };
      function outputSite(e){
        if(!loaded||scene.t<13.54)return;
        const m=phone.matches,b=stage.getBoundingClientRect();
        const u=(e.clientX-b.x)*(m?sw:w)/b.width,v=(e.clientY-b.y)*(m?sh:h)/b.height;
        for(let j=0;j<2;j++){
          const [x,y,size]=WaveArt.tileBounds(m,j);
          if(u>=x&&u<x+size&&v>=y&&v<y+size)return [Math.floor(16*(u-x)/size),Math.floor(16*(v-y)/size)];
        }
      }
      stage.addEventListener('pointermove',e=>{stage.style.cursor=outputSite(e)?'crosshair':''});
      stage.addEventListener('click',e=>{
        const pick=outputSite(e);
        if(pick)explain(...pick);
      });
      hit.onkeydown=e=>{
        if(e.key==='Home'){e.preventDefault();explain(11,7);return}
        const mv={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
        if(!mv)return;
        e.preventDefault();
        const [x,y]=chosen;explain(x+mv[0],y+mv[1]);
      };
      hit.onclick=e=>{
        if(e.detail===0)explain(...chosen);
        else if(scene.t>=2.65||scene.locked)choose(e);
      };
    }
    if(scrub){
      scrub.oninput=()=>{
        options={frame:Number(scrub.value)};scene.take(duration);paint(duration,true);
      };
    }
  }
  if(window.PIXEL_TRACE)follow(...chosen);
})();
