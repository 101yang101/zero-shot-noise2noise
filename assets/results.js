/* All primary summaries are derived from the same published records as the appendix. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const sd=xs=>{const m=mean(xs);return Math.sqrt(xs.reduce((a,x)=>a+(x-m)**2,0)/(xs.length-1))};
  const number=(v,n=2)=>Object.is(Number(v.toFixed(n)),-0)?Math.abs(v).toFixed(n):v.toFixed(n).replace('-','−');
  const delta=v=>(v.toFixed(2)>0?'+':'')+number(v);
  const sea='#125683',rust='#a94220',ink='#132f44',gray='#45606a',grid='#d7dddc';
  const line=(x,y,xx,yy,c=grid,w=1,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+xx+'" y2="'+yy+'" stroke="'+c+'" stroke-width="'+w+'" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
  const label=(x,y,text,fill=gray,anchor='middle',weight=480,size=0)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fill+'" font-weight="'+weight+'" '+(size?'font-size="'+size+'"':'')+'>'+text+'</text>';
  const draw=(W,H,s,alt,body)=>'<svg viewBox="0 0 '+W+' '+H+'" font-size="'+s+'" role="img" aria-label="'+alt+'">'+body+'</svg>';

  const {prints,probe,kodak}=window.STUDY;
  const sets=prints.map(item=>probe[item.id].map(rows=>mean(rows.map(q=>q.output_psnr))));
  const conditions=sets[0].map((_,j)=>sets.map(row=>row[j]));
  const avg=conditions.map(mean),spread=conditions.map(sd);
  const keys=Object.keys(kodak.g25).sort(),ticks=[1000,2000,3000];
  const score=(set,k,t)=>kodak[set][k].trace.find(row=>row[0]===t)[1];
  const effects=ticks.map(t=>keys.map(k=>score('g25',k,t)-score('abl',k,t)));
  window.StudyMeans={avg,spread,sets,keys,ticks,effects,number,delta,sd,mean};
  if(!$('ablation'))return;

  const dots=$('pair-plot'),buttons=Array.from($('steps').children),explain=$('ab-summary');
  let current=-1,pick=-1,width=0,art;
  function summary(){
    const all=effects[current],budget=ticks[current].toLocaleString('en-US');
    if(pick<0){
      explain.textContent='At '+budget+' updates, PSNR increased for '+all.filter(v=>v>0).length+' of 24 photographs. Mean change '+delta(mean(all))+' dB.';
    }else{
      const k=keys[pick],t=ticks[current];
      explain.textContent='Kodak '+k.slice(-2)+' at '+budget+' updates. '+number(score('abl',k,t))+' dB with the residual loss alone, '+number(score('g25',k,t))+' dB with both losses ('+delta(all[pick])+' dB).';
    }
  }
  function pairing(index,instant=false){
    const W=Math.max(255,Math.round(dots.getBoundingClientRect().width));
    if(index===current&&W===width)return;
    const rebuild=width!==W;
    current=index;width=W;
    const vals=effects[index],m=mean(vals),thin=W<570;
    const H=thin?268:320,s=thin?15.5:18,x0=thin?42:62,x1=W-(thin?12:25),start=38,end=H-43;
    const x=k=>x0+(x1-x0)*k/23,y=q=>start+(1.08-q)/2.16*(end-start);
    const bar=y(0);
    const alt='PSNR with both losses minus PSNR with the residual loss alone at '+ticks[index]+' updates, in decibels. '+vals.filter(d=>d>0).length+' of 24 improved. Mean '+delta(m)+' dB.';
    if(rebuild){
      let parts=label(1,16,'dB',ink,'start',580)+label(x1,16,'Photograph number',gray,'end');
      for(const v of [1,.5,0,-.5,-1]){
        parts+=line(x0-4,y(v),x1+5,y(v),v===0?'#65808c':grid,v===0?1.7:1);
        parts+=label(x0-10,y(v)+5,(v>0?'+':'')+String(v).replace('-','−'),gray,'end',480,thin?14.5:s);
      }
      for(let i=0;i<24;i++){
        const gx=x(i);
        if(!thin||[0,3,7,11,15,19,23].includes(i))parts+=label(gx,H-11,String(i+1).padStart(2,'0'));
        parts+='<g class="pick" data-i="'+i+'"><title></title><line class="stem" x1="'+gx+'" y1="'+bar+'" x2="'+gx+'" y2="'+bar+'" stroke-width="'+(thin?1.8:2.6)+'"/><circle cx="'+gx+'" cy="'+bar+'" r="'+(thin?3.9:5.8)+'"/><rect x="'+(gx-(x(1)-x0)/2)+'" y="'+(start-8)+'" width="'+(x(1)-x0)+'" height="'+(end-start+16)+'" fill="transparent"/></g>';
      }
      dots.innerHTML=draw(W,H,s,alt,parts);
      art=dots.querySelector('svg');
    }
    art.setAttribute('aria-label',alt);
    for(const [i,g] of Array.from(art.querySelectorAll('.pick')).entries()){
      const d=vals[i],color=d>=0?sea:rust,cy=y(d);
      const stem=g.querySelector('line'),head=g.querySelector('circle');
      const style=instant||rebuild||Story.paused?'none':'.64s cubic-bezier(.2,.75,.22,1)';
      const old=Number(head.getAttribute('cy'));
      g.querySelector('title').textContent='Kodak '+keys[i].slice(-2)+', '+delta(d)+' dB';
      stem.setAttribute('y2',cy);stem.setAttribute('stroke',color);
      head.setAttribute('cy',cy);head.setAttribute('fill',color);
      if(style!=='none'&&head.animate){
        const ms={duration:640,easing:'cubic-bezier(.2,.75,.22,1)'};
        head.animate([{transform:'translateY('+(old-cy)+'px)'},{transform:'translateY(0)'}],ms);
        if(Math.abs(bar-cy)>.03){
          stem.style.transformOrigin='0px '+bar+'px';
          stem.animate([{transform:'scaleY('+((old-bar)/(cy-bar))+')'},{transform:'scaleY(1)'}],ms);
        }
      }
      g.classList.toggle('selected',pick===i);
    }
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    summary();
  }
  let autoStep=null;
  const budget=Story.animation($('ablation'),{duration:7.8,
    paint(t){
      const key=autoStep??(t<2.45?0:t<5?1:2);
      if(key!==current)pairing(key);
    }});
  const change=i=>{autoStep=i;budget.take();pairing(i)};
  buttons.forEach((b,i)=>b.onclick=()=>change(i));
  function select(i){
    pick=i;
    dots.querySelectorAll('.pick').forEach(el=>el.classList.toggle('selected',Number(el.dataset.i)===i));
    summary();
  }
  dots.onpointermove=e=>{
    if(e.pointerType==='touch'||budget.active)return;
    const point=e.target.closest('.pick');
    if(point&&Number(point.dataset.i)!==pick)select(Number(point.dataset.i));
  };
  dots.onpointerleave=e=>{if(e.pointerType!=='touch')select(-1)};
  dots.onclick=e=>{
    const g=e.target.closest('.pick');
    if(g){change(current);select(Number(g.dataset.i))}else select(-1);
  };

  const plot=$('noise-plot');
  let old=0,time=0;
  const pointAt=[0,.75,1.50,2.25,3,4.50];
  function reveal(t){
    time=t;
    for(const el of plot.querySelectorAll('[data-when]')){
      const a=Story.ease((t-Number(el.dataset.when))/.62);
      el.style.opacity=String(.27+.73*a);
    }
    const line=plot.querySelector('.trend');
    if(line){line.style.strokeDasharray='1';line.style.strokeDashoffset=String(1-Story.clamp((t-.22)/3))}
  }
  function noise(){
    const W=Math.max(255,Math.round(plot.getBoundingClientRect().width));
    if(W===old)return;old=W;
    const thin=W<540,H=thin?315:366,first=thin?44:65,last=W-(thin?31:58);
    const s=thin?15:18;
    const pos=k=>first+(last-first)*(k===5?1:k*.188), y=v=>40+(34-v)/16*(H-122);
    const lab=['0%','25%','50%','75%','100%','Shifted'];
    let art=label(1,17,'PSNR (dB)',ink,'start',570);
    for(let v=18;v<=34;v+=4){
      const sy=y(v);
      art+=line(first-8,sy,last+12,sy)+label(first-13,sy+5,v,gray,'end');
    }
    const curve=avg.slice(0,5).map((d,i)=>pos(i)+','+y(d)).join(' ');
    const path='<polyline class="trend" fill="none" stroke="'+sea+'" points="'+curve+'" stroke-width="3" stroke-linejoin="round" pathLength="1"/>';
    art+=path+'<g data-when="4.18">'+line(pos(4),y(avg[4]),pos(5),y(avg[5]),rust,2.6,'6 4')+'</g>';
    for(let i=0;i<6;i++){
      const x=pos(i),v=avg[i],d=spread[i],hi=y(v+d),lo=y(v-d),r=thin?5:7,c=i===5?rust:sea;
      art+='<g data-when="'+pointAt[i]+'">'+line(x,hi,x,lo,c,1.55)+line(x-r,hi,x+r,hi,c,1.55)+line(x-r,lo,x+r,lo,c,1.55);
      art+='<circle cx="'+x+'" cy="'+y(v)+'" r="'+(thin?5:6.7)+'" stroke="#fdfcf8" stroke-width="2" fill="'+c+'"/>';
      if(!thin||[0,4,5].includes(i))art+=label(i===0?x+6:x,i===4?lo+22:hi-10,number(v),c,i===0?'start':'middle',630,s+1);
      art+='</g>'+label(x,H-44,lab[i],i===5?rust:ink,'middle',i===5?560:480,thin?14.5:s);
    }
    art+=label((pos(0)+pos(4))/2,H-9,thin?'Shared variance':'Fraction of noise variance shared within a block',gray);
    art+=label(pos(5),H-9,'100%',rust,'middle',560);
    plot.innerHTML=draw(W,H,s,'Mean PSNR in dB and sample standard deviations across six print means. '+
      lab.map((l,i)=>l+' '+number(avg[i])+' ± '+number(spread[i])).join('. '),art);
    reveal(time);
  }
  noise();
  Story.animation($('stress'),{duration:5.5,paint:reveal});
  let redrawId=0;
  new ResizeObserver(()=>{
    if(redrawId)return;
    redrawId=requestAnimationFrame(()=>{redrawId=0;pairing(current,true);noise()});
  }).observe(dots);
  // Each square of four input samples corresponds to one entry in B.
  // Draws follow the lattice, while the nine correlations come from data.
  const locations=$('locations'),sequence=[],traces=[];
  for(const [shift,key] of ['aligned','shifted'].entries()){
    const dest=$('lag-'+key),values=window.DEPENDENCE[key].correlations;
    const origin=x=>2*Math.floor((x-shift)/2)+shift;
    const group=(x,y)=>origin(x)+','+origin(y);
    const draws=[...new Set([group(3,2),group(2,3)])];
    const hits=new Map(),start=shift?4.5:0;
    const tile=(t,body,fade=.12)=>'<g data-at="'+t+'" data-faint="'+fade+'">'+body+'</g>';
    let paper='<rect width="240" height="240" fill="#e9eeeb"/>';
    draws.forEach((key,j)=>{
      const [x,y]=key.split(',').map(v=>Number(v)*40);
      const color=shift?(j?'#b0d9d3':'#f3d596'):'#d5c5e1';
      paper+=tile(start+.12+j*2.62,'<rect x="'+x+'" y="'+y+'" width="80" height="80" fill="'+color+'"/>',.26);
    });
    for(let i=1;i<6;i++){
      const c=i%2?'white':'#788b92',w=i%2?1.7:2.2;
      paper+=line(i*40,0,i*40,240,c,w)+line(0,i*40,240,i*40,c,w);
    }
    let symbols='';
    for(let y=0;y<6;y++)for(let x=0;x<6;x++){
      const j=draws.indexOf(group(x,y)),isA=(x===3&&y===2)||(x===2&&y===3);
      const isB=x%2===y%2,xc=x*40+20,yc=y*40+20;
      if(!isA&&(!isB||j<0)){
        if(isB)paper+='<circle cx="'+xc+'" cy="'+yc+'" r="3.5" fill="#8e9fa4"/>';
        continue;
      }
      const index=Math.floor(y/2)*3+Math.floor(x/2);
      const when=isA?(shift?2.86:0):start+j*2.62+.80;
      symbols+=tile(when,label(xc,yc+9,isA?'A':'B',isA?'#083f64':'#8e2e14','middle',670,28));
      if(isB)hits.set(index,when+.33);
    }
    if(hits.size!==(shift?4:1))throw Error('Inconsistent sampling lattice');
    // Briefly outline the same location in the sampling grid and in
    // the measured map. No extra marks remain in the finished figure.
    const cells=new Map(hits);
    if(shift)cells.set(4,3.05);
    for(const [id] of cells){
      const x=2.2+id%3*80,y=2.2+Math.floor(id/3)*80;
      symbols+='<rect data-ring="'+id+'" x="'+x+'" y="'+y+'" width="75.6" height="75.6" fill="none" stroke="#132f44" stroke-width="4.4" opacity="0"/>';
    }
    const points=values.map((value,i)=>{
      const tone=value>.9?'deep':value>.4?'mid':'';
      return '<span class="'+tone+'">'+(hits.has(i)?'<i data-at="'+hits.get(i)+'" data-faint="0"></i>':'')+'<b>'+number(value,3)+'</b></span>';
    }).join('');
    const alt=shift?'Gold reaches two B pixels, one above and one to the right. Green reaches one below and one to the left.':'All four samples in the center block share one noise value.';
    dest.innerHTML=draw(240,240,26,alt,paper+symbols)+'<div class="lag-map">'+points+'</div>'+
      '<span class="map-key">Sampling grid</span><span class="map-key">Correlation with A</span>';
    for(const el of dest.querySelectorAll('[data-at]'))sequence.push({el,at:+el.dataset.at,min:+el.dataset.faint});
    for(const [id,at] of cells){
      const ring=dest.querySelector('[data-ring="'+id+'"]'),entry=dest.querySelectorAll('.lag-map span')[id];
      traces.push({ring,entry,at});
    }
  }
  const focus=Story.animation(locations,{duration:10.8,paint(t){
    for(const {el,at,min} of sequence){
      const v=min+(1-min)*Story.ease((t-at)/.58);
      el.style.opacity=v;
      if(el.tagName==='I'&&el.parentElement.className==='deep')el.nextElementSibling.style.color=v>.56?'white':ink;
    }
    for(const {ring,entry,at} of traces){
      const k=t-at;
      const fade=delay=>Story.ease((k+.32-delay)/.42)*(1-Story.ease((k-.72-delay)/.47));
      ring.style.opacity=fade(0);
      entry.style.setProperty('--mark',fade(.18));
    }
  }});
  locations.querySelector('.reprise').onclick=()=>focus.replay();
})();
