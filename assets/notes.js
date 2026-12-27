/* Optional contact sheets in the appendix. The main comparison is complete without these controls. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=s=>Array.from(document.querySelectorAll(s));
  const {prints,probe}=window.STUDY;
  const sheet=$('contact-sheet'), panels=Array.from(sheet.children);
  const choose=(list,target)=>list.forEach(b=>b.setAttribute('aria-pressed',String(b===target)));
  const modes=all('#contact-kind button');
  const info=$('map-note'),caption=$('contact-name'),original=info.textContent;
  const file=(id,i,kind)=>'media/probe/'+id+'-'+i+'-'+kind+'.webp';
  let current=prints[0],kind='out',serial=0;
  const decode=async src=>{
    const img=new Image(128,128);
    img.src=src;
    await img.decode();
    return img;
  };
  function replace(target,images){
    const err=kind.endsWith('-error'),side=kind.split('-')[0];
    const label=modes.find(b=>b.dataset.kind===kind);
    const stamp=err?side+'_mae_8bit':side==='in'?'input_psnr':'output_psnr';
    caption.textContent=target.name;
    choose(picks,picks[prints.indexOf(target)]);choose(modes,label);
    info.textContent=err?'Mean absolute error in RGB, on a scale from 0 to 1. Dark blue marks zero. Pale yellow marks 0.20 and above.':original;
    $('error-scale').hidden=!err;
    panels.forEach((el,i)=>{
      const value=probe[target.id][i][0][stamp];
      const img=images[i],cond=el.querySelector('span').textContent;
      img.alt=target.name+', '+cond.toLowerCase()+', '+label.textContent.toLowerCase();
      el.querySelector('img').replaceWith(img);
      el.querySelector('strong').textContent=value.toFixed(err?4:2)+(err?'':' dB');
    });
    if(!Story.paused)sheet.animate([{opacity:.62},{opacity:1}],{duration:300,easing:'ease-out'});
  }
  async function show(next,mode){
    const ticket=++serial;
    sheet.setAttribute('aria-busy','true');
    try{
      const images=await Promise.all(panels.map((_,i)=>decode(file(next.id,i,mode))));
      if(serial!==ticket)return;
      current=next;kind=mode;
      replace(next,images);
    }catch{
      if(serial===ticket)info.textContent='These images could not be loaded. The previous comparison remains visible.';
    }finally{if(serial===ticket)sheet.setAttribute('aria-busy','false')}
  }
  const picks=prints.map((item,i)=>{
    const b=document.createElement('button'),img=new Image(208,116);
    img.src='media/thumbs/'+item.id+'.webp';img.alt='';
    b.title=item.name;b.setAttribute('aria-label','Show '+item.name);
    b.setAttribute('aria-pressed',String(!i));b.append(img);
    b.onclick=()=>show(item,kind);
    $('prints').append(b);return b;
  });
  modes.forEach(b=>b.onclick=()=>show(current,b.dataset.kind));
  const sizes=all('#sizes button');
  sizes.forEach(b=>b.onclick=()=>{
    choose(sizes,b);
    for(const row of all('#derivatives .map-row')){
      row.hidden=row.dataset.scale!==b.dataset.key;
      if(!row.hidden&&!Story.paused)row.animate([{opacity:.55},{opacity:1}],{duration:300,easing:'ease-out'});
    }
  });
  for(const buttons of [picks,modes,sizes]){
    buttons.forEach((b,i)=>b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const next=buttons[(i+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length];
      next.focus();next.click();
    });
  }
})();