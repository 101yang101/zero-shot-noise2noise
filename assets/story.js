/* Viewport clock for the article. A figure holds its conclusion when done.
   A deliberate selection always takes precedence over the timeline. */
(() => {
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
  const motion=$('#motion'), menu=$('#menu'), mast=$('.mast');
  const pref=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=pref.matches, reduced=pref.matches;
  const watched=new Map();
  const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(x,max));
  const ease=x=>(x=clamp(x),x*x*(3-2*x));
  let frame=0, last=0;
  function tick(now){
    frame=0;
    if(document.hidden||paused)return;
    const delta=Math.min(.09,(now-last)/1000);
    last=now;
    let again=false;
    for(const [el,job] of watched){
      if(!job.active||!job.tick)continue;
      if(job.tick(delta)!==false)again=true;
    }
    if(again)frame=requestAnimationFrame(tick);
  }
  function wake(){
    if(!frame&&!paused&&!document.hidden){
      last=performance.now();frame=requestAnimationFrame(tick);
    }
  }
  function update(job){
    const active=job.seen&&!document.hidden&&!paused;
    if(active!==job.active){
      job.active=active;
      job.el.dataset.playback=active?'in-view':'rest';
      if(active){job.enter?.();wake()}else job.leave?.();
    }
  }
  // Start once the reader has reached the illustration, even on short screens.
  // Once started, keep it running through small scroll adjustments.
  function inspect(job){
    const r=job.el.getBoundingClientRect(), top=mast.offsetHeight;
    const visible=Math.min(r.bottom,innerHeight)-Math.max(r.top,top);
    const available=Math.max(1,innerHeight-top);
    const ratio=visible/Math.max(1,Math.min(r.height,available));
    const centered=r.top+r.height*.5<=top+available*.66;
    // A direct link can frame the whole image strip while the caption
    // still sits below the fold on short screens.
    const target=job.anchor||job.el;
    const linked=target.id&&location.hash==='#'+target.id&&
      Math.abs(target.getBoundingClientRect().top-top)<48;
    const strip=linked&&job.content?.getBoundingClientRect();
    const framed=strip&&strip.top>=top&&strip.bottom<=innerHeight;
    job.seen=!!framed||(ratio>=(job.seen ? .13 : job.minimum)&&(job.seen||job.minimum<.8||centered||linked));
    update(job);
  }
  const layout=new ResizeObserver(()=>schedule());
  layout.observe(document.body);
  function watch(el,handlers){
    const job=Object.assign({el,seen:false,active:false,minimum:.86},handlers);
    watched.set(el,job);layout.observe(el);requestAnimationFrame(()=>inspect(job));
    if(reduced)job.rest?.();
    return job;
  }
  function animation(el,{duration,paint,minimum=.86,activate,suspend,done,still,first=0,ready,delay=.4}){
    let t=first,locked=false,ended=false,wait=delay,preview=false;
    const set=t1=>{
      t=clamp(t1,0,duration);
      el.dataset.time=t.toFixed(2);
      paint(t);
    };
    const hold=()=>{
      if(ended)return;
      ended=true;
      el.dataset.state='complete';
      done?.();
    };
    function run(){
      if(ended||locked)return;
      el.dataset.state='running';
      activate?.(t);
    }
    const job=watch(el,{
      minimum, enter:run,
      leave(){
        if(!ended&&!locked)el.dataset.state='paused';
        suspend?.(t);
      },
      tick(delta){
        if(ended||locked)return false;
        if(ready&&!ready())return false;
        if(wait>0){wait-=delta;return true}
        set(t+delta);
        if(t>=duration){hold();return false}
        return true;
      },
      preview(on){
        if(locked||ended)return;
        if(on&&!t){preview=true;set(still??duration)}
        else if(!on&&preview){preview=false;set(0)}
      },
      restart(){if(!locked){preview=false;ended=false;wait=delay;set(0)}},
      rest(){
        if(locked)return;
        set(still??duration);hold();
      }
    });
    if(!reduced)set(t);
    return {
      job,
      get active(){return job.active&&!ended&&!locked},
      get t(){return t},
      get locked(){return locked},
      paint(){set(t)},
      take(next=t){
        locked=true;
        suspend?.(t);el.dataset.state='selected';set(next);
      },
      finish(){
        if(locked)return;
        set(duration);hold();
      },
      replay(){
        if(paused)toggle(false);
        locked=false;ended=false;preview=false;wait=0;set(0);
        job.seen=true;inspect(job);
        if(job.active){run();wake()}
      }
    };
  }
  function toggle(next){
    const before=reduced;
    paused=next;
    reduced=paused&&pref.matches;
    document.documentElement.classList.toggle('still',paused);
    const label=(paused?'Resume':'Pause')+' motion';
    motion.setAttribute('aria-label',label);motion.title=label;
    motion.querySelector('span').textContent=label;
    motion.querySelector('use').setAttribute('href',paused?'#resume':'#pause');
    if(paused){cancelAnimationFrame(frame);frame=0}
    for(const job of watched.values()){
      if(reduced)job.rest?.();
      if(before&&!paused)job.restart?.();
      if(!before&&!reduced)job.preview?.(paused);
      update(job);
    }
    if(!paused)wake();
    document.dispatchEvent(new Event('motionchange'));
  }
  pref.addEventListener('change',e=>toggle(e.matches));
  document.addEventListener('visibilitychange',()=>{for(const job of watched.values())update(job)});
  motion.onclick=()=>toggle(!paused);
  toggle(paused);
  window.Story={animation,watch,wake,clamp,ease,get paused(){return paused},get reduced(){return reduced},
    resume(){if(paused)toggle(false)}};

  // Do not lock scrolling or hijack wheel events. The reader sets the pace.
  const links=$$('#nav a[href^="#"]'),chapters=links.map(a=>$(a.hash));
  const setMenu=show=>{
    menu.setAttribute('aria-expanded',String(show));
    $('#nav').classList.toggle('shown',show);
    menu.querySelector('use').setAttribute('href',show?'#close':'#contents');
  };
  menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true');
  document.addEventListener('click',e=>{if(!menu.contains(e.target))setMenu(false)});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){setMenu(false);menu.focus()}
  });
  document.addEventListener('focusin',e=>{if(!mast.contains(e.target))setMenu(false)});
  let scheduled=false, focused=-2;
  const line=$('.progress');
  function reading(){
    scheduled=false;
    for(const job of watched.values())inspect(job);
    const maxY=document.documentElement.scrollHeight-innerHeight;
    line.style.transform='scaleX('+clamp(scrollY/Math.max(maxY,1))+')';
    mast.classList.toggle('scrolled',scrollY>8);
    let k=-1;
    chapters.forEach((chapter,i)=>{if(chapter&&chapter.getBoundingClientRect().top<Math.min(220,innerHeight*.38))k=i});
    if($('#citation')?.getBoundingClientRect().top<200)k=-1;
    if(k!==focused){
      links.forEach((a,i)=>{if(k===i)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
      focused=k;
    }
  }
  const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(reading)}};
  addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);
  addEventListener('hashchange',schedule);reading();
  const enters=new IntersectionObserver(entries=>{
    for(const e of entries){
      if(!e.isIntersecting)continue;
      e.target.classList.add('arrived');
      enters.unobserve(e.target);
    }
  },{rootMargin:'0px 0px -2% 0px',threshold:0});
  $$('.section h2,.section h3,.benchmark,.data-figure,.correlations,.note-figure,.ending').forEach(node=>{
    if(node.getBoundingClientRect().top>innerHeight*.93){
      node.classList.add('incoming');enters.observe(node);
    }
  });
  const film=$('#study-film');
  if(film){
    if(location.protocol==='file:'&&window.CAPTIONS){
      $('#captions').src=URL.createObjectURL(new Blob([window.CAPTIONS],{type:'text/vtt'}));
    }
    else $('#captions').src='media/study.vtt';
    film.muted=true;
    if(matchMedia('(max-width: 680px) and (orientation: portrait)').matches){
      film.poster='media/poster-mobile.jpg';
    }
    let wrongShape=false;
    function videoShape(){
      if(!film.currentSrc)return;
      // Both encodings of a given edit use the same frame proportions.
      const portrait=/\/study-mobile\.(mp4|webm)(?:[?#]|$)/.test(film.currentSrc);
      film.style.aspectRatio=portrait?'9 / 16':'16 / 9';
      film.classList.toggle('upright',portrait);
      // A decoder that letterboxes the portrait film into a wide surface
      // makes the text unreadable. In that case draw the original frames.
      const ratio=film.videoWidth/film.videoHeight;
      wrongShape=film.videoHeight>0&&Math.abs(ratio/(portrait?9/16:16/9)-1)>.04;
      if(wrongShape){
        film.autoplay=false;
        if(!film.paused){program=true;film.pause()}
        if(job.active)drawInstead();
      }
    }
    // A browser with no working video decoder can still read the very same
    // film. Draw directly from the measured plates, with no external services.
    let manual=false,program=false,drawn=false,loading=false,timer=0;
    async function drawInstead(){
      if(drawn||loading||manual||!job.active||(!wrongShape&&film.currentTime>.02)||film.ended)return;
      loading=true;
      try{
        const reel=await prepareFilm();
        if(manual||!job.active||(!wrongShape&&film.currentTime>.02))return;
        drawn=true;
        film.autoplay=false;film.pause();film.hidden=true;
        const canvas=$('#film-canvas'),box=$('#film-drawing'),reprise=$('#film-replay');
        const upright=matchMedia('(max-width: 680px) and (orientation: portrait)');
        let lastFrame=-1;
        const paint=time=>{
          const t=Math.min(59.965,time);
          if(Math.abs(lastFrame-t)<1/31&&t<59.9)return;
          lastFrame=t;
          const img=upright.matches?reel.portrait(t):reel.landscape(t);
          if(canvas.width!==img.width||canvas.height!==img.height){
            canvas.width=img.width;canvas.height=img.height;
            box.classList.toggle('upright',upright.matches);
          }
          canvas.getContext('2d',{alpha:false}).drawImage(img,0,0);
        };
        box.hidden=false;
        const epoch=animation(box,{duration:60,minimum:.76,paint});
        reprise.onclick=()=>epoch.replay();
        upright.addEventListener('change',()=>{lastFrame=-1;epoch.paint()});
      }catch{
        film.hidden=false;drawn=false;
      }finally{loading=false}
    }
    const job=watch(film,{
      minimum:.76,
      enter(){
        if(manual||film.ended||drawn)return;
        clearTimeout(timer);
        if(wrongShape){drawInstead();return}
        timer=setTimeout(drawInstead,location.protocol==='file:'?3000:8000);
        film.play().catch(()=>{if(job.active&&!manual)drawInstead()});
      },
      leave(){
        clearTimeout(timer);
        if(!film.paused){program=true;film.pause()}
      },
      rest(){film.autoplay=false;film.pause()}
    });
    film.addEventListener('loadedmetadata',videoShape);videoShape();
    film.addEventListener('error',drawInstead);
    film.addEventListener('pause',()=>{
      if(program){program=false;return}
      if(job.active&&!film.ended)manual=true;
    });
    film.addEventListener('play',()=>{
      manual=false;
      if((drawn||!job.seen||paused||document.hidden)&&!film.matches(':focus')){
        program=true;film.pause();
      }
    });
  }
  if($('#viewer')){
    const old={oracle:'#oracle',proof:'#proof',sensitivity:'#sensitivity',
      'device-check':'#device-check','all-conditions':'#error-study','ab-data':'#measurements'};
    const move=()=>{
      const key=location.hash.slice(1);
      if(Object.hasOwn(old,key))location.replace('notes.html'+old[key]);
    };
    addEventListener('hashchange',move);move();
  }
})();
