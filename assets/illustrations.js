/* The online figures and the offline film share their geometry and timing.
   All CNN images are real forward passes (experiments/film/plates.py).
   Rounded RGB is used only in the illustrative four-pixel calculation. */
(() => {
  'use strict';
  const ink='#132f44', blue='#125683', clay='#a94220', rule='#acb9ba',
    textColor='#445c68', paper='#fdfcf8', white='#fff', gray='#d3dcd9';
  const files = {
    sample:['input'],
    predict:['a','b','clean-a','clean-b','noise-a','noise-b','layer1-a','layer2-a','layer1-b','layer2-b'],
    scale:['input','output','a','b','clean-a','clean-b','mean-a','mean-b'],
    offset:[],
    fit:['../training/gallery','../gallery/wave-in','../gallery/wave-out'],
    replay:['../training/probe-0','../training/probe-4','../training/probe-5'],
    title:['../gallery/wave-in','../gallery/wave-out']
  };
  const timing = {
    sample: [1080,438,500,652,13.0],
    predict:[1080,459,500,595,12.0],
    scale:  [1080,402,500,465,10.0],
    offset: [1080,366,500,461,9.0],
    fit:    [1080,416,500,602,9.0],
    replay: [1080,488,500,380,9.0],
    title:  [1080,478,500,390,5.0]
  };
  const atlas=Object.create(null), pending=Object.create(null);
  function load(key){
    const pics=files[key].map(id=>{
      if(!pending[id]){
        const img=new Image();
        img.src='media/lesson/'+id+'.webp';
        pending[id]=img.decode().then(()=>{atlas[id]=img});
      }
      return pending[id];
    });
    return Promise.all([...pics, document.fonts.load('560 26px SourceSans'),document.fonts.load('500 36px SourceSerif')]);
  }
  const clamp=(t,a=0,b=1)=>Math.max(a,Math.min(b,t));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=x=>(x=clamp(x),x*x*(3-2*x));
  const between=(s,a,b)=>ease((s-a)/(b-a));
  const pulse=(s,a,b,c,d)=>between(s,a,b)*(1-between(s,c,d));
  const nice=t=>t.toLocaleString('en-US');
  const fixed=v=>Number(v).toFixed(2);
  function pen(ctx,W,H) {
    function txt(x,y,label,size=24,color=ink,weight=520,family='SourceSans',align='center'){
      ctx.font=weight+' '+size+'px '+family+', Georgia, serif';
      ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
      ctx.fillText(label,x,y);
    }
    function rect(x,y,w,h,c,stroke,sw=1){
      if(c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.strokeRect(x,y,w,h)}
    }
    function ball(x,y,r,c){
      ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=c;ctx.fill();
    }
    function fade(opacity,draw){
      if(opacity<=.001)return;
      ctx.save();ctx.globalAlpha*=clamp(opacity);
      draw();ctx.restore();
    }
    function segment(x,y,u,v,color=rule,sw=1.6,dash=[]){
      ctx.beginPath();ctx.setLineDash(dash);ctx.lineWidth=sw;
      ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=color;ctx.stroke();
      ctx.setLineDash([]);
    }
    function bezier(p,t){
      const [x,y,a,b,c,d,u,v]=p,s=1-t;
      return [s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*u,s*s*s*y+3*s*s*t*b+3*s*t*t*d+t*t*t*v];
    }
    function flow(p,t,color=blue,tip=true){
      const [x,y,a,b,c,d,u,v]=p;
      ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(a,b,c,d,u,v);
      ctx.strokeStyle=rule;ctx.lineWidth=1.7;ctx.stroke();
      const z=clamp(t);
      if(z>0){
        ctx.beginPath();ctx.moveTo(x,y);
        for(let j=1;j<=32;j++)ctx.lineTo(...bezier(p,z*j/32));
        ctx.lineWidth=2.8;ctx.strokeStyle=color;ctx.stroke();
        if(z<1){
          const [i,h]=bezier(p,z);
          ball(i,h,6,paper);ball(i,h,4.5,color);
        }
      }
      if(tip){
        const a=Math.atan2(v-d,u-c);
        ctx.save();ctx.translate(u,v);ctx.rotate(a);
        segment(-9,-6,0,0,z>.975?color:textColor,2);segment(-9,6,0,0,z>.975?color:textColor,2);
        ctx.restore();
      }
    }
    function straight(x,y,u,v,t,color,tip=true){
      flow([x,y,mix(x,u,.333),mix(y,v,.333),mix(x,u,.667),mix(y,v,.667),u,v],t,color,tip);
    }
    function image(pic,x,y,w,h=w,crop=null,pixel=false){
      if(typeof pic==='string')pic=atlas[pic];
      ctx.imageSmoothingEnabled=!pixel;
      if(crop)ctx.drawImage(pic,...crop,x,y,w,h);
      else ctx.drawImage(pic,x,y,w,h);
      ctx.imageSmoothingEnabled=true;
    }
    function brackets(x,y,w,h,c=ink,stroke=2.4){
      const l=Math.min(w*.38,18);
      for(const i of [0,1])for(const j of [0,1]){
        const px=x+w*i,py=y+h*j;
        for(const [shade,sw] of [['white',stroke+3],[c,stroke]]){
          ctx.beginPath();ctx.moveTo(px+l*(1-i*2),py);ctx.lineTo(px,py);ctx.lineTo(px,py+l*(1-j*2));
          ctx.strokeStyle=shade;ctx.lineWidth=sw;ctx.stroke();
        }
      }
    }
    return {ctx,W,H,txt,rect,ball,fade,segment,flow,straight,image,brackets};
  }

  let wave;
  function fourPixels(){
    if(wave)return wave;
    const array=Uint8Array.from(atob(window.PATCHES.crop.wave.noisy),b=>b.charCodeAt(0));
    const data=(i,j,k)=>array[3*(j*32+i)+k];
    const pair=(a,b,k)=>[data(a*2,b*2,k),data(a*2+1,b*2,k),data(a*2,b*2+1,k),data(a*2+1,b*2+1,k)];
    const tiles=['a','b'].map((_,n)=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=16;
      const ctx=canvas.getContext('2d'),bits=ctx.createImageData(16,16);
      for(let y=0;y<16;y++)for(let x=0;x<16;x++){
        for(let k=0;k<3;k++){
          const [a,b,c,d]=pair(x,y,k);
          bits.data[(y*16+x)*4+k]=n?(a+d)/2:(b+c)/2;
        }
        bits.data[(y*16+x)*4+3]=255;
      }
      ctx.putImageData(bits,0,0);return canvas;
    });
    wave={pair,tiles};return wave;
  }
  const sampleBounds=mobile=>mobile?[12,56,224]:[24,69,300];
  function sample(p,s,m,options){
    const {ctx,txt,rect,fade,segment,flow,image,brackets,ball,straight}=p;
    const {pair,tiles}=fourPixels();
    const [px,py]=options.pick||[11,7];
    const vals=pair(px,py,1), [a,b,c,d]=vals;
    const [cx,cy,cs]=sampleBounds(m);
    const zoom=between(s,.65,2.65), boxSide=256/Math.pow(8,zoom);
    const chip=m?85:90, gap=5;
    const mid=m?[383,168]:[496,219];
    const titles=m?26:24;
    const x0=mid[0]-chip-gap/2, y0=mid[1]-chip-gap/2;
    const centerX=cx+cs*(.5+(px*2+1-16)/boxSide);
    const centerY=cy+cs*(.5+(py*2+1-16)/boxSide);
    const size=cs*2/boxSide;
    const initial=between(s,.22,.72), appear=between(s,2.18,3.34);
    const windowX=cx+.5*cs-16/boxSide*cs,windowW=32/boxSide*cs;
    image('input',cx,cy,cs,cs,[128-boxSide/2,128-boxSide/2,boxSide,boxSide],zoom>.92);
    fade(1-between(s,1.72,2.55),()=>brackets(windowX,cy+(cs-windowW)/2,windowW,windowW,ink,2));
    fade(.25+.75*initial,()=>{
      const w=Math.max(5,size+2);
      rect(centerX-w/2,centerY-w/2,w,w,null,'white',5);
      rect(centerX-w/2,centerY-w/2,w,w,null,ink,2.25);
    });
    txt(cx+cs/2,m?24:31,zoom<.52?'Noisy detail':'32 × 32 pixels',titles);
    txt(mid[0],m?24:31,'Green channel',titles);
    const launchX=centerX+size/2+3, launchY=centerY;
    for(let j=0;j<2;j++){
      const end=y0+(chip*2+gap)*j;
      fade(.72*appear,()=>{
        segment(launchX,launchY+(j-.5)*size,x0-6,end,white,4);
        segment(launchX,launchY+(j-.5)*size,x0-6,end,textColor,1.3,[5,4]);
      });
    }
    const positions=vals.map((v,j)=>[x0+(j%2)*(chip+gap)+chip/2,y0+(j>1?chip+gap:0)+chip/2]);
    for(let k=0;k<4;k++){
      const [xx,yy]=positions[k],A=(k===1||k===2),c=A?blue:clay;
      const highlight=A?pulse(s,3.2,3.8,5.8,6.75):pulse(s,6.65,7.32,9.4,10.3);
      const on=.72+.28*appear;
      fade(on,()=>{
        rect(xx-chip/2,yy-chip/2,chip,chip,A?'#d8e9f3':'#fae1d2');
        fade(highlight,()=>rect(xx-chip/2,yy-chip/2,chip,chip,c));
        txt(xx,yy+1,vals[k],m?34:36,highlight>.55?white:c,560,'SourceSerif');
      });
    }
    const paths=[{k:[1,2],v:[b,c],color:blue,name:'A',start:3.48},
                 {k:[0,3],v:[a,d],color:clay,name:'B',start:6.93}];
    paths.forEach(({k,v,color,name,start},j)=>{
      const time=s-start, trip=between(time,.15,1.35), sum=between(time,1.28,1.85);
      const send=between(time,1.84,2.7);
      const block=m?180:158;
      const [xx,yy]=m?[129+242*j,370]:[745,118+j*205];
      const [tx,ty]=m?[xx-block/2,439]:[901,yy-block/2];
      const term=m?31:28, mean=(v[0]+v[1])/2;
      const resultY=m?yy+31:yy+26;
      const wordY=m?yy-23:yy-21;
      const nameY=m?639:yy+block/2+21;
      txt(tx+block/2,nameY,'View '+name,titles,color,630);
      fade(.62+.38*sum,()=>{
        txt(xx,wordY,'('+v[0]+' + '+v[1]+') / 2',term,color,490,'SourceSerif');
        txt(xx,resultY,'= '+mean,term+4,color,620,'SourceSerif');
      });
      if(trip>.001 && trip<1){
        for(let h=0;h<2;h++){
          const [a,b]=positions[k[h]];
          const arch=Math.sin(Math.PI*trip);
          const x=mix(a,xx+(h?35:-37),trip);
          const y=mix(b,wordY,trip)+(h?1:-1)*arch*(m?42:40);
          ball(x,y,m?32:30,paper);ball(x,y,m?29:27,color);
          txt(x,y,v[h],m?27:25,white,590);
        }
      }
      if(m) straight(xx,416,xx,431,send,color);
      else straight(836,yy,882,yy,send,color);
      // A stable, faint context remains while pixels are filled in row order.
      fade(.30,()=>image(tiles[j],tx,ty,block,block,null,true));
      ctx.save();ctx.beginPath();
      const scan=between(s,9.45,11.52);
      ctx.rect(tx,ty,block,block*scan);ctx.clip();
      image(tiles[j],tx,ty,block,block,null,true);ctx.restore();
      const x=tx+px*block/16,y=ty+py*block/16,sz=block/16;
      fade(send,()=>{
        image(tiles[j],x,y,sz,sz,[px,py,1,1],true);
        rect(x-1,y-1,sz+2,sz+2,null,'white',5);
        rect(x-1,y-1,sz+2,sz+2,null,color,2.5);
      });
    });
    if(!m){
      txt(cx+cs/2,404,'One block of four',23,textColor);
      txt(mid[0],404,'Two diagonals',23,textColor);
    }
  }
// A real feature stack and signed residual from one direction of the fit.
  function stack(p,key,x,y,size,active){
    const {ctx,rect,fade,image}=p;
    ctx.save();
    ctx.translate(x-size*.55,y-size*.47);
    ctx.transform(.80,-.16,0,.94,0,0);
    const step=size*.15;
    for(let n=0;n<4;n++){
      const sx=n*step,sy=n*step*.45;
      rect(sx,sy,size,size,white,'#628498',1);
      image(key,sx+1,sy+1,size-2,size-2,[128*n,0,128,128]);
      fade(active*.7,()=>rect(sx,sy,size,size,null,blue,2));
    }
    ctx.restore();
  }
  function predict(p,s,m){
    const {W,H,fade,txt,flow,straight,image,segment,rect,ctx}=p;
    const phase=s>=6?1:0, z=s-phase*6;
    const v=phase?'b':'a', w=phase?'a':'b';
    const o=v.toUpperCase(),t=w.toUpperCase();
    const c=phase?clay:blue, other=phase?blue:clay;
    const size=m?165:196;
    const cs=m?26:25;
    const X=m?[108,392,108,392]:[118,393,670,959];
    const Y=m?[238,238,478,478]:[284,284,284,284];
    const [x1,x2,x3,x4]=X,[y1,y2,y3,y4]=Y;
    const imLeft=size/2;
    const fadeIn=1-pulse(s,5.65,5.98,6.02,6.43)*.84;
    const weight=between(z,.3,1.05), emit=between(z,1.4,2.18), minus=between(z,2.18,2.97), compare=between(z,3.24,4.35);
    const markA=m?164:187,markB=m?341:343,fy=m?61:94,extent=m?78:108;
    const lift=x1-imLeft*.58;
    flow([lift,y1-imLeft-9,lift,fy+16,lift+1,fy,markA-extent*.65,fy],weight,c);
    straight(markA+extent*.63,fy,markB-extent*.64,fy,between(z,1,1.52),c);
    const drop=x2+imLeft*.52;
    flow([markB+extent*.66,fy,drop-5,fy,drop,fy+4,drop,y2-imLeft-9],emit,c);
    fade(fadeIn,()=>{
      stack(p,'layer1-'+v,markA,fy,extent,pulse(z,.2,.8,1.5,2));
      stack(p,'layer2-'+v,markB,fy,extent,pulse(z,.9,1.45,1.96,2.5));
    });
    if(!m){
      txt(541,73,'The same network learns both ways',31,ink,520,'SourceSerif','left');
      txt(541,126,s>=10.75?'A → B and B → A':'Predict '+t+' from '+o+'.',26,c,600,'SourceSans','left');
    }
    const pics=[v,'noise-'+v,'clean-'+v,w];
    const names=['View '+o,'Estimated noise',m?'Restored '+o:'Restored '+o,'Target '+t];
    const colors=[c,ink,c,other];
    const visible=[1,.34+.66*emit,.25+.75*minus,1];
    for(let i=0;i<4;i++){
      const x=X[i],y=Y[i];
      fade(fadeIn*visible[i],()=>image(pics[i],x-imLeft,y-imLeft,size));
      txt(x,y+imLeft+(m?24:36),names[i],cs,colors[i],570);
      if(i>=2){
        const light=phase?between(z,3.2,3.82):pulse(z,3.2,3.82,5.2,5.83);
        fade(.9*light,()=>rect(x-imLeft-4,y-imLeft-4,size+8,size+8,null,colors[i],2.8));
      }
    }
    txt((x1+x2)/2,y1,'−',46,minus>.5?ink:textColor,460,'SourceSerif');
    if(!m)txt((x2+x3)/2,y2,'=',46,ink,460,'SourceSerif');
    else {
      flow([250,y1+31,250,386,250,402,x3+imLeft+8,444],minus,c);
      txt(272,377,'=',34,ink,520,'SourceSerif');
    }
    const mid=(x3+x4)/2;
    straight(x3+imLeft+11,y3,x4-imLeft-11,y3,compare,other);
    straight(x4-imLeft-11,y3,x3+imLeft+11,y3,compare,c);
    txt(mid,y3+32,m?'Error':'MSE',m?23:22,textColor,530);
  }

  function scale(p,s,m){
    const {txt,rect,flow,straight,image,fade}=p;
    const tag=s>=5?'b':'a', now=s>=5?Math.min(s-5,4.25):s, col=tag==='a'?blue:clay;
    const srcX=m?77:150, mid=m?254:570, end=m?424:941;
    const srcSize=m?129:225, rr=m?61:75;
    const y=m?230:201, dy=m?125:103;
    const cs=m?24:24;
    image('input',srcX-srcSize/2,y-srcSize/2,srcSize);
    txt(m?srcX-25:srcX,y+srcSize/2+29,m?'Input':'Noisy image',cs,ink,570);
    const first=between(now,.10,1.6),last=between(now,1.72,3.13);
    const flash=pulse(now,3.14,3.53,4.37,4.92);
    const label=tag.toUpperCase();
    for(let j=0;j<2;j++){
      const cy=y+dy*(2*j-1);
      const sz=j?(m?142:176):rr*2;
      const bent=srcX+(m?21:175), gap=m?5:13;
      const ay=m?y+(2*j-1)*(srcSize/2+7):y+(2*j-1)*26;
      const ax=m?srcX+48:srcX+srcSize/2+gap;
      const bx=mid-sz/2-gap;
      flow([ax,ay,m?ax:bent+70,m?cy:ay,m?ax+9:bent+15,cy,bx,cy],first,col);
      straight(mid+sz/2+gap,cy,end-rr-gap,cy,last,col);
      if(m){
        const side=j?1:-1, ty=cy+side*91;
        txt(121,ty,j?'Denoise':'Make view '+label,cs,ink,570);
        txt(360,ty,j?'Make view '+label:'Denoise',cs,ink,570);
      }else{
        txt(400,cy+(j?32:-32),j?'Denoise':'Make view '+label,cs,ink,550);
        txt(758,cy+(j?32:-32),j?'Make view '+label:'Denoise',cs,ink,550);
      }
      fade(.48+.52*first,()=>image(j?'output':tag,mid-sz/2,cy-sz/2,sz));
      fade(.38+.62*last,()=>image(j?'mean-'+tag:'clean-'+tag,end-rr,cy-rr,rr*2));
      fade(.25+.75*flash,()=>rect(end-rr-4,cy-rr-4,rr*2+8,rr*2+8,null,col,2.7));
    }
    if(m)txt(end,y,'Compare',cs,col,590);
    else {
      straight(end+rr+13,y-dy,end+rr+31,y-dy,flash,col,false);
      straight(end+rr+13,y+dy,end+rr+31,y+dy,flash,col,false);
      straight(end+rr+31,y-dy,end+rr+31,y+dy,flash,col,false);
      txt(end,y,'Compare',cs,col,590);
    }
  }

  // One-pixel translation of the *same* 6 by 6 field, with periodic boundaries.
  // These colors are a schematic of random draws, not new measurements.
  function offset(p,s,m){
    const {ctx,txt,rect,segment,brackets,straight,fade,ball}=p;
    const swatches=['#447499','#daa07a','#9bbcc6','#f2d998','#c17158','#30617d','#89ab9c','#dfbb9c','#608aab'];
    const layout=m?[[123,107],[377,107],[377,334]]:[[173,157],[540,157],[907,157]];
    const size=m?151:241, cell=size/6;
    const move=between(s,2.5,5.5);
    const tags=['Independent','Shared','Shifted'];
    const names=['Different draws','One shared draw','Four draws'];
    let random=177187;
    const r=()=>((random=Math.imul(1664525,random)+1013904223>>>0)+.5)/4294967296;
    for(let k=0;k<3;k++){
      const [cx,cy]=layout[k], x=cx-size/2,y=cy-size/2;
      const amount=k===2?move:0;
      ctx.save();
      ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
      for(let j=-2;j<6;j+=k?2:1)for(let i=-2;i<6;i+=k?2:1){
        const id=(i+6)%6/2+((j+6)%6/2)*3;
        const color=k?swatches[id]:swatches[Math.floor(r()*9)];
        const unit=k?2:1;
        const a=x+(i+amount)*cell,b=y+(j+amount)*cell;
        rect(a,b,cell*unit+.4,cell*unit+.4,color);
      }
      for(let j=1;j<6;j++){
        segment(x+j*cell,y,x+j*cell,y+size,'#ffffffb0',1.1);
        segment(x,y+j*cell,x+size,y+j*cell,'#ffffffb0',1.1);
      }
      // The sampling window is fixed even as the common field passes under it.
      ctx.restore();
      const r0=cx-cell,r1=cy-cell;
      rect(r0,r1,cell*2,cell*2,null,'#fff',6);
      rect(r0,r1,cell*2,cell*2,null,ink,3);
      const accent=k===1?clay:ink;
      txt(cx,cy+size/2+(m?27:34),k===2&&s<5.4?(s<2.4?'Same field':'Moving…'):tags[k],m?27:27,accent,610);
      if(!m)txt(cx,cy+size/2+69,k===2&&s<5.4?'Fixed sampling grid':names[k],22,textColor,470);
      if(k===2){
        fade(.9*pulse(s,1.5,2.5,5.5,6.4),()=>{
          const a=x+cell*1.03,b=y+cell*1.03;
          const q=cell*move;
          ball(a,b,4,ink);
          straight(a,b,a+cell,b+cell,move,ink);
          ball(a+q,b+q,4.5,white);
        });
      }
    }
    if(m){
      txt(135,288,'One pixel right',25,ink,530);
      txt(135,323,'and one down',25,ink,530);
      straight(94,351,165,398,move,clay);
    }else straight(670,113,765,208,move,clay);
  }
const sequence=s=>[0,4,5].map(j=>window.STUDY.probe.wave[j][0]);
  function storedFrame(p,src,index,side,x,y,w,n=side) {
    const left=(index%6)*side+(side-n)/2,top=Math.floor(index/6)*side+(side-n)/2;
    p.ctx.save();p.ctx.beginPath();p.ctx.rect(x,y,w,w);p.ctx.clip();
    p.image(src,x,y,w,w,[left,top,n,n],true);
    p.ctx.restore();
  }
  function replay(p,s,m,options){
    const {W,txt,segment,ball}=p;
    const series=sequence(),trace=series[0].trace;
    const pick=options.frame??Math.min(17,Math.floor(Math.max(0,s-.42)*18/6.20));
    const step=trace[pick][0],keys=['Independent','Shared','Shifted'];
    const w=m?154:286;
    const row=m?111:51;
    const left=m?18:78, right=W-left;
    const scrubY=m?362:431;
    const xs=m?[85,250,415]:[181,540,899];
    if(m)txt(250,28,'Update '+nice(step)+' of 1,500',29,ink,550,'SourceSerif');
    series.forEach((run,j)=>{
      const [t,q,pair,cons]=run.trace[pick],x=xs[j];
      const c=[blue,clay,ink][j];
      txt(x,row-28,keys[j],m?24:26,c,620);
      storedFrame(p,'../training/probe-'+[0,4,5][j],pick,128,x-w/2,row,w,m?66:100);
      txt(x,row+w+(m?31:30),fixed(q)+' dB',m?29:27,ink,590);
      if(m) {
        txt(x,330,'Loss '+(pair+cons).toFixed(5),23,textColor,500);
      }else txt(x,393,'Loss  '+(pair+cons).toFixed(5),22,textColor,500);
    });
    if(m){
      segment(left,scrubY,right,scrubY,gray,2);segment(left,scrubY,mix(left,right,pick/17),scrubY,blue,3);
      ball(mix(left,right,pick/17),scrubY,6,blue);

    }else{
      segment(left,scrubY,right,scrubY,gray,1.7);
      segment(left,scrubY,mix(left,right,pick/17),scrubY,blue,3);
      txt(540,467,'Update '+nice(step)+' of 1,500',23,textColor,560);
      for(let a=0;a<=17;a++)ball(mix(left,right,a/17),scrubY,a===pick?6.3:3,a<=pick?blue:rule);
    }
    return {step,frame:pick};
  }

  function fit(p,s,m){
    const {txt,image,segment,ball}=p;
    const {trace,input_psnr}=window.STUDY.gallery.wave;
    const index=Math.min(trace.length-1,Math.floor(Math.max(0,s-.3)*trace.length/6.3));
    const [step,score]=trace[index];
    const size=m?222:284,x1=m?16:14,x2=m?262:336,y=m?58:55;
    txt(x1+size/2,25,'Input detail',26,ink,560);
    txt(x2+size/2,25,'Update '+nice(step),26,ink,560);
    image('../gallery/wave-in',x1,y,size,size,[277,216,192,192]);
    storedFrame(p,'../training/gallery',index,192,x2,y,size);
    txt(x1+size/2,y+size+34,fixed(input_psnr)+' dB',27,textColor,560);
    txt(x2+size/2,y+size+34,fixed(score)+' dB',27,blue,610);
    const x=m?73:713,xx=m?464:1050,top=m?392:73,low=m?542:320;
    const ax=a=>mix(x,xx,Math.log10(a)/Math.log10(3000));
    const ay=a=>mix(low,top,(a-18)/12);
    for(let a=18;a<=30;a+=4){
      segment(x,ay(a),xx,ay(a),gray,1.1);
      txt(x-15,ay(a),a,22,textColor,470,'SourceSans','right');
    }
    txt((x+xx)/2,top-37,'Whole image PSNR (dB)',24,ink,540);
    segment(x,ay(input_psnr),xx,ay(input_psnr),clay,2,[5,5]);
    for(let t of [1,10,100,3000])txt(ax(t),low+24,nice(t),20,textColor,470);
    for(let i=1;i<=index;i++){
      const [j,a]=trace[i-1],[k,b]=trace[i];
      segment(ax(j),ay(a),ax(k),ay(b),blue,3);
    }
    ball(ax(step),ay(score),6,blue);
    txt((x+xx)/2,low+51,'Updates (log scale)',21,textColor,470);
  }
  function title(p,s,m){
    const {image,W,H,rect,txt}=p;
    const progress=between(s,.35,4.4),line=Math.round(mix(.79,.206,progress)*W);
    const sx=m?36:0,sy=m?0:19,span=m?800:1120;
    image('../gallery/wave-out',0,0,W,H,[sx,sy,span,H*span/W]);
    image('../gallery/wave-in',0,0,line,H,[sx,sy,span*line/W,H*span/W]);
    rect(line-1.5,0,3,H,white);
    rect(0,0,170,54,ink);rect(W-170,0,170,54,ink);
    txt(85,26,'Noisy input',27,white,540);txt(W-85,26,'Denoised',27,white,540);
  }

  const drawings={sample,predict,scale,offset,fit,replay,title};
  function draw(canvas,key,seconds,m=false,ratio=1,options={}){
    const [w,h,sw,sh,duration]=timing[key];
    const W=m?sw:w,H=m?sh:h;
    const x=Math.max(1,Math.round(W*ratio)),y=Math.max(1,Math.round(H*ratio));
    if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.setTransform(x/W,0,0,y/H,0,0);
    ctx.fillStyle=paper;ctx.fillRect(0,0,W,H);
    ctx.lineCap='round';ctx.lineJoin='round';
    const rec=drawings[key](pen(ctx,W,H),clamp(seconds,0,duration),m,options);
    return rec;
  }
  window.WaveArt={draw,load,timing,sampleBounds,pen};
})();
