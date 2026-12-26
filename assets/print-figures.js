/* Self-contained vector figures for papers and talks. The same browser state
   drives the displayed controls and the downloaded diagrams. */
(() => {
  'use strict';
  const ink='#142e43', blue='#174f76', rust='#a04329', gray='#536674';
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const text=(x,y,s,pt=16,color=ink,weight=400,align='start',family='Arial, sans-serif')=>
    '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+pt+'" font-weight="'+weight+
    '" text-anchor="'+align+'" font-family="'+family+'">'+escape(s)+'</text>';
  const rule=(y,w)=>'<path d="M36 '+y+'H'+(w-36)+'" fill="none" stroke="#bbc8ce"/>';
  const legend=(x,y,col,s,dashed=false)=>
    '<path d="M'+x+' '+(y-5)+'h29" fill="none" stroke="'+col+'" stroke-width="2.6"'+
    (dashed?' stroke-dasharray="5 4"':'')+'/>'+text(x+38,y,s,15);
  const file=(name,title,sub,w,h,body,caption)=>{
    const content='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+
      '" role="img" aria-labelledby="fig-title fig-description"><title id="fig-title">'+escape(title)+
      '</title><desc id="fig-description">'+escape(sub+' '+caption)+'</desc>'+
      '<rect width="'+w+'" height="'+h+'" fill="#fff"/><g font-family="Arial, sans-serif" fill="'+ink+'">'+
      text(36,44,title,29,ink,400,'start','Georgia, serif')+text(36,73,sub,16,gray)+rule(93,w)+body+
      rule(h-80,w)+text(36,h-51,caption,15,ink)+
      text(36,h-22,'ZS-N2N    /    Independent study of Mansour & Heckel, CVPR 2023',13,gray)+
      text(w-36,h-22,'101yang101.github.io/zero-shot-noise2noise/',13,blue,400,'end')+'</g></svg>';
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([content],{type:'image/svg+xml;charset=utf-8'}));
    a.download='zs-n2n-'+name+'.svg';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  };
  const cells=(x,y,dim,size,read,px,py)=>{
    let s='<g shape-rendering="crispEdges" transform="translate('+x+' '+y+')">';
    for(let j=0;j<dim;j++){
      for(let i=0;i<dim;i++){
        const hex=Array.from(read(i,j),n=>Math.round(n).toString(16).padStart(2,'0')).join('');
        s+='<rect x="'+i*size+'" y="'+j*size+'" width="'+size+'" height="'+size+'" fill="#'+hex+'"/>';
      }
    }
    const step=size*dim/16;
    const outline='<rect x="'+px*step+'" y="'+py*step+'" width="'+step+'" height="'+step+'" fill="none"';
    return s+outline+' stroke="'+ink+'" stroke-width="4"/>'+outline+' stroke="white" stroke-width="1.6"/></g>';
  };
  const colors=canvas=>{
    const rgb=canvas.getContext('2d').getImageData(0,0,16,16).data;
    return (x,y)=>rgb.subarray((16*y+x)*4,(16*y+x)*4+3);
  };
  function pair({id,label,px,py,samples,views}){
    const x=2*px,y=2*py;
    const numbers=[samples(x,y),samples(x+1,y),samples(x,y+1),samples(x+1,y+1)].map(p=>p[1]);
    const [a,b,c,d]=numbers;
    const diff=Math.abs((a+d-b-c)/2);
    let total=0;
    for(let j=0;j<32;j+=2)for(let i=0;i<32;i+=2){
      total+=Math.abs(samples(i,j)[1]+samples(i+1,j+1)[1]-samples(i+1,j)[1]-samples(i,j+1)[1])/2;
    }
    let s=text(36,126,'Input crop',18,ink,600)+text(356,126,'32 × 32',15,gray,400,'end')+
      cells(36,147,32,10,samples,px,py)+text(424,126,'Selected block, green channel',18,ink,600);
    numbers.forEach((value,i)=>{
      const left=424+90*(i%2),top=147+90*Math.floor(i/2),first=i===1||i===2;
      s+='<rect x="'+left+'" y="'+top+'" width="86" height="86" fill="'+(first?'#dbe8ef':'#f6e3d9')+'"/>'+
       text(left+43,top+53,value,28,first?blue:rust,400,'middle','Georgia, serif');
    });
    s+='<path d="M600 190H679" stroke="'+blue+'" stroke-width="1.5"/>'+
       '<path d="M600 280H679" stroke="'+rust+'" stroke-width="1.5"/>'+
       text(701,180,'View A',16,blue,600)+text(701,211,'('+b+' + '+c+') / 2 = '+(b+c)/2,23,blue,400,'start','Georgia, serif')+
       text(701,270,'View B',16,rust,600)+text(701,301,'('+a+' + '+d+') / 2 = '+(a+d)/2,23,rust,400,'start','Georgia, serif');
    for(const [i,canvas] of views.entries()){
      const pos=424+189*i;
      s+=text(pos,358,['View A','View B','|A − B|'][i],16,[blue,rust,ink][i],600)+
        cells(pos,371,16,6,colors(canvas),px,py);
    }
    file('views-'+id+'-'+px+'-'+py,'Two diagonal means from one observation',
      label+'   ·   Block ('+px+', '+py+') from the top left, indexed from zero.',
      1000,578,s,'Green channel, 8-bit units. Selected gap '+diff+'   ·   Mean gap '+(total/256).toFixed(2)+
      ' over 256 blocks   ·   Gap map saturates at 64.');
  }
  const chart=(x,y,obj)=>{
    // Transparent hit regions belong only to the interactive version.
    const mark=obj.contents.replace(/<g class="select-dot"[^>]*>.*?<\/g>/g,'')
      .replaceAll('class="line"','fill="none" stroke-linejoin="round" stroke-linecap="round"');
    return '<g transform="translate('+x+' '+y+')" font-size="14" fill="'+gray+'">'+mark+'</g>';
  };
  function ablation({plots,label,key,mean,dev,budget,step}){
    const top=179;
    const s=text(36,129,'A    Full minus pair-only PSNR at '+step+' updates',18,ink,600)+
      text(36,156,'The dashed line marks the mean. Whiskers span ±1 sample SD.',15,gray)+
      text(598,129,'B    Learning curves   /   '+label,18,ink,600)+
      legend(598,156,blue,'Full loss')+legend(758,156,rust,'Pair only',true)+
      chart(36,top,plots['ab-dots'])+chart(598,top,plots['ab-line']);
    file('ablation-'+key+'-'+budget,'The effect of scale consistency on Kodak24',
      'Gaussian noise, σ = 25   ·   24 paired observations   ·   256 × 256 center crops   ·   Identical inputs and initial weights within pairs',
      1140,610,s,'At update '+step+' the mean paired change was '+mean+' dB (SD '+dev+' dB). The vertical line in B marks the same update.');
  }
  function noise({plots,id,name,first,aligned,shifted}){
    const s=legend(36,128,blue,'Mean ±1 SD')+legend(265,128,rust,name)+legend(542,128,'#91a8b3','Other prints')+
      chart(36,155,plots['noise-plot']);
    file('shared-noise-'+id,'Denoising with spatially correlated noise',
      'Six 128 × 128 details   ·   Three paired trials per detail   ·   σ = 25   ·   1,500 updates',
      822,675,s,'Mean PSNR (dB)     Independent  '+first+'  ·  Fully shared  '+aligned+'  ·  Shifted by (1, 1) pixel  '+shifted);
  }
  function slopes({kernels,labels,scale,color,near}){
    const format=v=>(Math.abs(v)<.0005?0:v).toFixed(3).replace('-','−');
    let body='';
    const source=scale==='views'?'Both training views (64 × 64)':'Full observation (128 × 128)';
    kernels.forEach((map,i)=>{
      const sx=36+350*(i%3),sy=127+315*Math.floor(i/3);
      body+=text(sx,sy,labels[i],19,ink,600);
      map.forEach((v,j)=>{
        const x=sx+(j%5)*60,y=sy+14+47*Math.floor(j/5);
        const [fill,col]=color(v);
        body+='<rect x="'+x+'" y="'+y+'" width="58" height="45" fill="'+fill+'"/>';
        if(j===12)body+='<rect x="'+(x+2)+'" y="'+(y+2)+'" width="54" height="41" fill="none" stroke="'+col+'" stroke-width="1.5"/>';
        body+=text(x+29,y+28,format(v),15,col,j===12?600:400,'middle');
      });
      body+=text(sx,sy+269,'Center  '+format(map[12])+'  ·  Four-neighbor mean  '+format(near(map)),15,gray);
    });
    file('slopes-'+scale,'Which inputs influence a restored pixel?',
      source+'   ·   36 frozen networks   ·   Six prints per condition, trial 1   ·   σ = 25',
      1070,825,body,'Mean same-channel derivatives before clipping. Positive slopes are blue, negative slopes are rust. Colors saturate at ±0.25.');
  }
  window.PrintFigures=Object.freeze({pair,ablation,noise,slopes});
})();
