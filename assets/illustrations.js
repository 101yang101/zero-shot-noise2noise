/* The online figures and the offline film share their geometry and timing.
   All CNN images are real forward passes (experiments/film/plates.py).
   Rounded RGB is used only in the illustrative four-pixel calculation. */
(() => {
  'use strict';
  const ink='#132f44', blue='#125683', clay='#a94220', rule='#acb9ba',
    textColor='#445c68', paper='#fdfcf8', white='#fff', gray='#d3dcd9';
  const files = {
    sample:['input','../gallery/wave-in'],
    predict:['a','b','clean-a','clean-b','noise-a','noise-b'],
    scale:['input','output','a','b','clean-a','clean-b','mean-a','mean-b'],
    offset:[],
    fit:['../training/gallery','../gallery/wave-in','../gallery/wave-out'],
    replay:['../training/probe-0','../training/probe-4','../training/probe-5'],
    title:['../gallery/wave-in','../gallery/wave-out']
  };
  const timing = {
    sample: [1080,468,500,724,15.0],
    predict:[1080,460,500,700,14.0],
    scale:  [1080,480,500,718,10.0],
    offset: [1080,416,500,570,10.0],
    fit:    [1080,416,500,602,9.0],
    replay: [1080,552,500,480,9.0],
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
    return {ctx,W,H,txt,rect,ball,fade,segment,image,brackets};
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

  // All three diagrams follow a position in the 16 x 16 views. Indices
  // are zero-based internally and one-based in the reader's coordinates.
  const sampleBounds=mobile=>mobile?[12,54,214]:[12,60,288];
  const tileBounds=(m,j)=>m?[37+240*j,388,186]:[626+240*j,124,192];
  const siteOf=o=>o.pick||[11,7];
  function initialPoint(){
    const raw=new URLSearchParams(location.search).get('cell')||'';
    const m=raw.match(/^([1-9]|1[0-6]),([1-9]|1[0-6])$/);
    return m?[+m[1]-1,+m[2]-1]:siteOf({});
  }
  const pointQuery=([x,y])=>x===11&&y===7?'':'?cell='+(x+1)+','+(y+1);
  function example(options={}){
    const [x,y]=siteOf(options);
    const values=fourPixels().pair(x,y,1);
    const [a,b,c,d]=values;
    return {x,y,values,green:[(b+c)/2,(a+d)/2],info:window.PIXEL_TRACE[y][x]};
  }
  const value=v=>Number(v).toFixed(2).replace(/^-0\.00$/,'0.00').replace('-','−');
  function marker(p,x,y,d,c=ink,sw=2.2){
    const {rect}=p;
    rect(x-d/2,y-d/2,d,d,null,white,sw+3.1);
    rect(x-d/2,y-d/2,d,d,null,c,sw);
  }
  // Sentences replace one another in the same line. In portrait, wrap
  // the sentence rather than reducing the size of the text.
  function cue(p,m,s,parts,low=p.H-(m?40:30)){
    const {W,ctx,txt,fade}=p;
    for(let i=0;i<parts.length;i++){
      const [start,line]=parts[i];
      const end=parts[i+1]?.[0]??Infinity;
      if(s<start-.16||s>end+.16)continue;
      const op=(i?between(s,start-.05,start+.23):1)*(Number.isFinite(end)?1-between(s,end-.2,end+.025):1);
      fade(op,()=>{
        const fs=26;
        ctx.font='500 '+fs+'px SourceSerif, Georgia, serif';
        const words=line.split(' '),limit=W-(m?18:24);
        let split=0,diff=1e5;
        if(ctx.measureText(line).width>limit){
          for(let k=1;k<words.length;k++){
            const a=ctx.measureText(words.slice(0,k).join(' ')).width;
            const b=ctx.measureText(words.slice(k).join(' ')).width;
            if(Math.max(a,b)<limit&&Math.abs(a-b)<diff){diff=Math.abs(a-b);split=k}
          }
        }
        const lines=split?[words.slice(0,split).join(' '),words.slice(split).join(' ')]:[line];
        lines.forEach((v,j)=>{
          ctx.font='500 '+fs+'px SourceSerif, Georgia, serif';
          const f=Math.min(fs,fs*limit/ctx.measureText(v).width);
          txt(W/2,low+32*(j-(lines.length-1)/2),v,f,ink,500,'SourceSerif');
        });
      });
    }
  }
  function lattice(p,x,y,w,n,shade,weight=1){
    for(let k=1;k<n;k++){
      const t=k*w/n;
      p.segment(x+t,y,x+t,y+w,shade,weight);
      p.segment(x,y+t,x+w,y+t,shade,weight);
    }
  }

  function sample(p,s,m,options){
    const {txt,rect,fade,segment,image,brackets,ctx}=p;
    const {tiles}=fourPixels();
    const {x:px,y:py,values,green}=example(options);
    const [cx,cy,cs]=sampleBounds(m);
    // Zoom directly from the published wave to the true 32 x 32 field.
    // Interpolate magnification logarithmically to keep the motion even.
    const zoom=between(s,.34,2.57), span=624/Math.pow(624/32,zoom);
    const aspect=between(s,.45,1.96);
    const vw=mix(m?450:548,cs,aspect),vh=mix((m?450:548)*624/1120,cs,aspect);
    const left=mix(m?25:12,cx,aspect),top=cy+(cs-vh)/2;
    const fullW=vw/vh*span,ux=mix(416/1120,.5,zoom),uy=mix(180/624,.5,zoom);
    const mag=vh/span;
    const lift=between(s,2.39,3.42), grid=between(s,2.20,2.76);
    const edge=mag*2;
    const centerX=left+vw*ux+(px*2+1-16)*mag;
    const centerY=top+vh*uy+(py*2+1-16)*mag;
    const [mx,my]=m?[382,161]:[456,204];
    const head=26,side=m?184:194;
    const ox=mx-side/2,oy=my-side/2;
    const fill=between(s,10.72,13.54);
    const dim=pulse(s,10.40,10.74,13.50,13.99);
    const land=[between(s,5.47,6.57),between(s,9.23,10.33)];
    if(zoom<1){
      image('../gallery/wave-in',left,top,vw,vh,[416-fullW*ux,180-span*uy,fullW,span],zoom>.92);
    }else image('input',cx,cy,cs,cs,[112,112,32,32],true);
    const windowW=32*mag;
    fade(1-between(s,2.06,2.48),()=>brackets(left+vw*ux-windowW/2,top+vh*uy-windowW/2,windowW,windowW,ink,2.3));
    fade((.21*grid+.61*dim),()=>lattice(p,cx,cy,cs,16,ink,1.2));
    // A row swept on the source exposes exactly that row in *both* views.
    if(dim>0){
      const k=cs*fill;
      fade(.72*dim,()=>{
        rect(cx,cy+k,cs,cs-k,paper);
        segment(cx,cy+k,cx+cs,cy+k,ink,2.4);
      });
    }
    const marked=between(s,2.11,2.54);
    fade(marked,()=>marker(p,centerX,centerY,edge+1,ink,2.3));
    const center=left+vw/2;
    txt(center,m?20:25,zoom<.48?'Noisy image':m?'32 × 32 pixels':'Noisy crop',head,ink,580);
    if(!m)fade(between(s,2.1,2.64),()=>txt(center,373,'32 × 32 pixels',24,textColor,490));

    // Expand the four cells from the selected block in place. They start
    // in the original RGB colors, then reveal one number per green channel.
    const aX=mix(centerX-edge/2,ox,lift),aY=mix(centerY-edge/2,oy,lift);
    const sides=mix(edge,side,lift),pad=lift*5,chip=(sides-pad)/2;
    const accent=[pulse(s,3.38,3.93,6.25,6.84),pulse(s,7.12,7.66,10.02,10.55)];
    fade(.55*lift,()=>{
      for(let i=0;i<2;i++){
        const y=centerY+(i-.5)*edge;
        segment(centerX+edge/2+2,y,aX-3,aY+sides*i,white,3.2);
        segment(centerX+edge/2+2,y,aX-3,aY+sides*i,textColor,1.15,[4,4]);
      }
    });
    fade(lift,()=>{
      txt(mx,m?23:25,m?'Green channel':'2 × 2 block',head,ink,580);
      if(!m)txt(mx,373,'Green channel',24,textColor,490);
    });
    const inkIn=between(s,2.83,3.49);
    fade(marked,()=>{
      image('input',aX,aY,sides,sides,[112+2*px,112+2*py,2,2],true);
      fade(inkIn,()=>rect(aX,aY,sides,sides,paper));
      values.forEach((v,i)=>{
        const j=i===1||i===2?0:1, color=j?clay:blue;
        const x=aX+(i%2)*(chip+pad),y=aY+(i>>1)*(chip+pad);
        fade(inkIn,()=>{
          rect(x,y,chip,chip,j?'#f9e3d6':'#dcebf2');
          fade(accent[j],()=>rect(x,y,chip,chip,color));
          txt(x+chip/2,y+chip/2+1,v,m?35:37,accent[j]>.52?white:color,590,'SourceSerif');
        });
      });
    });

    for(let j=0;j<2;j++){
      const c=j?clay:blue;
      const [tx,ty,w]=tileBounds(m,j),step=w/16;
      const mid=tx+w/2;
      const [u,v]=j?[values[0],values[3]]:[values[1],values[2]];
      const reveal=between(s,4.08+3.74*j,4.66+3.74*j);
      const num=between(s,4.76+3.76*j,5.06+3.76*j);
      const at=land[j],x=tx+(px+.5)*step,y=ty+(py+.5)*step;
      txt(mid,m?309:25,'View '+(j?'B':'A'),m?29:28,c,660);
      fade(reveal,()=>txt(mid,m?351:83,'('+u+' + '+v+') / 2',m?28:26,c,510,'SourceSerif'));
      rect(tx,ty,w,w,'#fbfbf8','#c5cfcd',1.3);
      // Enlarge the lattice around the destination, so the number never
      // represents a different pixel on its way to the selected position.
      const zoom=between(s,4.00+3.76*j,4.82+3.76*j)*(1-at);
      const cell=mix(step,m?82:84,zoom);
      const xx=mix(x,mid,zoom),yy=mix(y,ty+w/2,zoom);
      const gx=xx-(px+.5)*cell,gy=yy-(py+.5)*cell;
      const tone=j?'#f9e3d6':'#dcebf2';
      ctx.save();ctx.beginPath();ctx.rect(tx,ty,w,w);ctx.clip();
      rect(gx,gy,16*cell,16*cell,null,'#cbd5d4',1.2);
      lattice(p,gx,gy,cell*16,16,'#cbd5d4',1.1+zoom*.6);
      fade(.94*reveal*(1-fill),()=>{
        rect(gx,yy-cell/2,16*cell,cell,tone);
        rect(xx-cell/2,gy,cell,16*cell,tone);
      });
      ctx.restore();
      if(fill>0){
        ctx.save();ctx.beginPath();ctx.rect(tx,ty,w,w*fill);ctx.clip();
        image(tiles[j],tx,ty,w,w,null,true);ctx.restore();
        fade(.74*dim,()=>segment(tx,ty+fill*w,tx+w,ty+fill*w,c,2.3));
      }
      fade(num,()=>{
        const print=between(zoom,.49,.87);
        image(tiles[j],xx-cell/2,yy-cell/2,cell,cell,[px,py,1,1],true);
        fade(print,()=>{
          rect(xx-cell/2,yy-cell/2,cell,cell,tone);
          txt(xx,yy+1,green[j],Math.min(green[j]%1?24:32,cell*.47),c,620,'SourceSerif');
        });
        marker(p,xx,yy,cell+2,c,2.6);
        fade(between(at,.53,1),()=>{
          // Colored notches retain the selected row and column in the still.
          segment(x-step*.43,ty-6,x+step*.43,ty-6,c,3.4);
          segment(tx-6,y-step*.43,tx-6,y+step*.43,c,3.4);
        });
        fade(between(at,.2,.78),()=>txt(mid,m?615:373,'Green = '+green[j],m?29:27,c,640));
      });
    }
    cue(p,m,s,[
      [0,'Both views come from this patch of the noisy wave.'],
      [2.35,'Read the green value in each of the four pixels.'],
      [3.92,'Average the blue pair for one pixel in A.'],
      [7.33,'The red pair fills the same position in B.'],
      [10.55,'Repeat for all 256 blocks, in red, green and blue.'],
      [13.25,'This block fills row '+(py+1)+', column '+(px+1)+' in both views.']
    ],m?680:436);
    return {x:px,y:py,green};
  }

  // The values come from the model on the full tensors. The enlarged
  // window is a crop for display and never changes the CNN's padding.
  function predict(p,s,m,options){
    const {txt,fade,image,rect,brackets,segment}=p;
    const {x,y,info}=example(options);
    const flip=between(s,7.35,8.09), side=m?182:206;
    const columns=m?[121,379,121,379]:[115,397,679,961];
    const rows=m?[52,52,357,357]:[76,76,76,76];
    // Keep the framing from the first figure. Only edge selections need
    // a little context outside that window to show all 25 neighbors.
    const margin=Math.max(0,2-Math.min(x,15-x,y,15-y));
    const span=16+2*margin*between(s,.18,1.08);
    const pad=side/span;
    const context=pulse(s,.43,1.18,2.76,3.70)+pulse(s,7.94,8.55,9.18,9.84);
    const focus=pulse(s,5.2,5.66,7.32,7.77)+between(s,10.56,11.38);
    function direction(reverse){
      const i=reverse?'b':'a',j=reverse?'a':'b';
      const a=reverse?'B':'A',b=reverse?'A':'B';
      const c=reverse?clay:blue,d=reverse?blue:clay;
      const [raw,noise,restored]=info[i],target=info[j][0];
      const data=[value(raw),noise<-.005?'('+value(noise)+')':value(noise),value(restored),value(target)];
      const titles=['Noisy '+a,'Estimated noise','Restored '+a,'Noisy target '+b];
      const colors=[c,ink,c,d],keys=[i,'noise-'+i,'clean-'+i,j];
      const opacity=reverse?[1,between(s,8.48,9.16),between(s,9.38,10.05),between(s,10.38,11.07)]:
                            [1,between(s,1.9,2.67),between(s,3.61,4.4),between(s,5.04,5.76)];
      for(let k=0;k<4;k++){
        const cx=columns[k],top=rows[k],left=cx-side/2;
        const px=cx+(x+.5-8)*pad,py=top+side/2+(y+.5-8)*pad;
        const center=top+side/2,base=top+side+(m?34:48);
        const col=colors[k],op=opacity[k];
        fade(.54*(1-op),()=>rect(left,top,side,side,'#f3f4ef','#dae1dc',1));
        fade(.54+.46*op,()=>txt(cx,top-(m?28:42),titles[k],m?26:27,col,600));
        fade(op,()=>{
          image(keys[k],left,top,side,side,[64-span/2,64-span/2,span,span],true);
          if(k===0)fade(context,()=>{
            const edge=5*pad;
            brackets(px-edge/2,py-edge/2,edge,edge,c,2.8);
          });
          marker(p,px,py,pad+1,col,2.25);
          txt(cx,base,data[k],m?31:36,col,570,'SourceSerif');
          if(k>=2)fade(focus,()=>segment(cx-58,base+(m?21:27),cx+58,base+(m?21:27),col,2.2));
          if(k===1||k===2){
            if(!m||k===1)txt((cx+columns[k-1])/2,base,k===1?'−':'≈',m?38:41,ink,480,'SourceSerif');
          }
          if(k===3)txt((cx+columns[2])/2,base,'vs.',m?26:29,textColor,510,'SourceSerif');
        });
      }
      return {input:i,out:restored,target};
    }
    let result;
    fade(1-flip,()=>{result=direction(false)});
    fade(flip,()=>{result=direction(true)});
    const effect=d=>Math.abs(d)<.005?'Almost no change at this pixel.':
      d<0?'Subtracting a negative value brightens the pixel.':'Subtracting a positive value darkens the pixel.';
    cue(p,m,s,[
      [0,margin?'Show the same pixel with its full neighborhood.':'The network reads a 5 × 5 neighborhood in A.'],
      [2.05,'It estimates the noise at the marked pixel.'],
      [3.62,effect(info.a[1])],
      [5.38,'Compare it with the same position in noisy B.'],
      [7.67,'Swap the views and use the same network.'],
      [9.30,'Subtract the noise estimate from B.'],
      [10.98,'Now compare restored B with noisy A.']
    ],m?657:420);
    return {x,y,...result};
  }
  // Equal magnification along both paths. The full crop is 32 x 32
  // and the half-size crop is 16 x 16 on every device.
  function scale(p,s,m,options){
    const {txt,rect,fade,segment,image}=p;
    const {x,y,info}=example(options);
    const big=m?152:202,small=big/2;
    const sx=m?250:119,sy=m?86:216;
    const top=m?319:105,low=m?528:309;
    const d=m?7:13;
    const first=[between(s,.49,1.95),between(s,3.97,5.28)];
    const last=[between(s,2.04,3.45),between(s,5.47,6.91)];
    const focus=between(s,7.56,8.29);
    function crop(key,cx,cy,size,opacity,full=false){
      const a=cx-size/2,b=cy-size/2;
      fade(.5*(1-opacity),()=>rect(a,b,size,size,'#f3f4ef','#d1dcd8',1.1));
      fade(opacity,()=>{
        image(key,a,b,size,size,full?[112,112,32,32]:[56,56,16,16],true);
        const px=a+(x+.5)*size/16,py=b+(y+.5)*size/16;
        marker(p,px,py,size/16+2,clay,m?1.9:2.25);
      });
    }
    function operation(points,t,label,tx,ty){
      // A single continuous stroke, with the operation named on the path.
      const [x,y,a,b,c,d,u,v]=points;
      const {ctx}=p;
      ctx.save();ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(a,b,c,d,u,v);
      ctx.lineWidth=1.7;ctx.strokeStyle='#bdc9c7';ctx.stroke();
      let length=0,px=x,py=y;
      for(let i=1;i<=24;i++){
        const t=i/24,k=1-t;
        const nx=k*k*k*x+3*k*k*t*a+3*k*t*t*c+t*t*t*u;
        const ny=k*k*k*y+3*k*k*t*b+3*k*t*t*d+t*t*t*v;
        length+=Math.hypot(nx-px,ny-py);
        px=nx;py=ny;
      }
      if(t>0){
        ctx.setLineDash([(length+1)*t,length+2]);ctx.lineWidth=2.5;
        ctx.strokeStyle=clay;ctx.stroke();
      }
      ctx.restore();
      const col=t<.975?'#8c9da2':clay;
      ctx.save();ctx.translate(u,v);ctx.rotate(Math.atan2(v-d,u-c));
      segment(-9,-5.5,0,0,col,2);segment(-9,5.5,0,0,col,2);
      ctx.restore();
      if(m&&ty>404)rect(tx-95,ty-15,190,30,paper);
      fade(.62+.38*t,()=>txt(tx,ty,label,m?25:26,ink,550));
    }
    crop('input',sx,sy,big,1,true);
    if(m){
      txt(87,sy-14,'Noisy',26,ink,570);
      txt(87,sy+16,'crop',26,ink,570);
      txt(412,sy,'32 × 32',24,textColor,530);
    }else txt(sx,sy+big/2+36,'Noisy crop',26,ink,580);
    for(let j=0;j<2;j++){
      const size=j?big:small;
      const cx=m?(j?373:127):515,cy=m?top:(j?low:top);
      const ex=m?cx:834,ey=m?low:cy;
      const get='Average for B',clean='Denoise';
      const labels=j?[clean,get]:[get,clean];
      if(m){
        const a=sx+(j?1:-1)*(big*.33),b=sy+big/2+6;
        const end=cy-size/2-d;
        operation([a,b,a,b+28,cx,end-32,cx,end],first[j],labels[0],j?427:82,187);
        const y0=cy+size/2+d,y1=ey-small/2-d;
        operation([cx,y0,cx,y0+20,cx,y1-20,cx,y1],last[j],labels[1],cx,444);
      }else{
        const a=sx+big/2+d,b=sy+(j?33:-33),u=cx-size/2-d;
        operation([a,b,a+80,b,u-64,cy,u,cy],first[j],labels[0],324,j?338:75);
        const g=cx+size/2+d,h=ex-small/2-d;
        operation([g,cy,g+48,cy,h-48,cy,h,cy],last[j],labels[1],(g+h)/2,cy+(j?31:-31));
      }
      crop(j?'output':'b',cx,cy,size,between(first[j],.78,1),!!j);
      // Magnify the same block after denoising. Only the two corners
      // used for B carry numbers, so the arithmetic stays attached.
      const show=j?pulse(s,5.26,5.94,7.28,7.93):0;
      if(show>0){
        const q=big/16,side=mix(q,big,show);
        const left=mix(cx-big/2+x*q,cx-big/2,show);
        const top=mix(cy-big/2+y*q,cy-big/2,show);
        const tile=side/2;
        rect(left,top,side,side,paper);
        p.image('output',left,top,side,side,[112+x*2,112+y*2,2,2],true);
        fade(between(show,.42,.90),()=>{
          rect(left,top,side,side,'#fdfcf8c9');
          for(let k=0;k<2;k++){
            const ax=left+tile*k,ay=top+tile*k;
            rect(ax+1.5,ay+1.5,tile-3,tile-3,'#f9e3d6');
            txt(ax+tile/2,ay+tile/2,value(info.denoised[3*k]),tile*.264,clay,620);
          }
        });
        marker(p,left+side/2,top+side/2,side+1,clay,m?1.9:2.25);
      }
      const ready=between(last[j],.76,1);
      crop(j?'mean-b':'clean-b',ex,ey,small,ready);
      const number=value(info.b[2+j]);
      const nx=m?ex:978,ny=m?ey+small/2+40:ey;
      fade(ready,()=>txt(nx,ny,number,m?34:38,clay,590,'SourceSerif'));
      fade(focus,()=>segment(nx-59,ny+(m?23:29),nx+59,ny+(m?23:29),clay,2.35));
    }
    fade(focus,()=>txt(m?250:978,m?606:207,'vs.',m?26:30,textColor,520,'SourceSerif'));
    cue(p,m,s,[
      [0,'The red diagonal gives '+value(info.b[0])+' in noisy B.'],
      [2.10,'Denoise B, as in the first comparison.'],
      [3.87,'Now denoise the original image first.'],
      [5.52,'('+value(info.denoised[0])+' + '+value(info.denoised[3])+') / 2 ≈ '+value(info.b[3])],
      [7.77,'Compare these two estimates of the same pixel.']
    ],m?675:451);
    return {x,y,first:info.b[2],second:info.b[3]};
  }
  // Colors stand for noise draws. The letters stay at the very same
  // sampling sites when the block field wraps one pixel right and down.
  function offset(p,s,m){
    const {ctx,txt,rect,segment,fade}=p;
    const colors=['#d9cbaa','#f3d596','#b5ced9','#b0d9d3','#d5c5e1',
      '#e9aea1','#bfd0ab','#b4c4e1','#e1bbb1'];
    const center=['#a8c8db','#deb3d0','#bcd39b','#f0bf8c'];
    const layout=m?[[123,104],[377,104],[250,345]]:[[176,157],[540,157],[904,157]];
    const size=m?174:252, cell=size/6;
    const move=between(s,4.65,7.27);
    const tags=['Independent','Shared',move===1?'Shifted':'Shared'];
    const light=[1,.16+.84*between(s,1.62,2.44),.16+.84*between(s,3.60,4.46)];
    for(let k=0;k<3;k++){
      const [cx,cy]=layout[k], x=cx-size/2,y=cy-size/2;
      const amount=k===2?move:0;
      fade(light[k],()=>{
        ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
        const unit=k?2:1;
        for(let j=k?-2:0;j<6;j+=unit)for(let i=k?-2:0;i<6;i+=unit){
          const id=(i+6)%6/2+((j+6)%6/2)*3;
          const central=i>=2&&i<=3&&j>=2&&j<=3;
          const shade='hsl('+((i*149+j*83)%360)+' 38% '+(73+(i*4+j*7)%14)+'%)';
          const col=k?colors[id]:central?center[(i-2)+(j-2)*2]:shade;
          const a=x+(i+amount)*cell,b=y+(j+amount)*cell;
          rect(a,b,cell*unit+.4,cell*unit+.4,col);
        }
        // Keep the grid fixed. Only the colors move beneath it.
        for(let j=1;j<6;j++){
          segment(x+j*cell,y,x+j*cell,y+size,'#ffffffbb',1.2);
          segment(x,y+j*cell,x+size,y+j*cell,'#ffffffbb',1.2);
        }
        ctx.restore();
        const r0=cx-cell,r1=cy-cell;
        rect(r0,r1,cell*2,cell*2,null,white,6);
        rect(r0,r1,cell*2,cell*2,null,ink,2.8);
        for(let a=0;a<4;a++){
          const b=a===0||a===3;
          txt(r0+(a%2+.5)*cell,r1+((a>>1)+.5)*cell,b?'B':'A',m?22:28,b?'#8e2e14':'#083f64',710);
        }
        txt(cx,cy+size/2+(m?25:35),tags[k],m?26:28,ink,610);
      });
    }
    cue(p,m,s,[
      [0,'Four pixels receive four independent noise values.'],
      [1.87,'Sharing one value puts the same noise in A and B.'],
      [4.08,'Shift the noise one pixel right and one down.'],
      [7.24,'Now the four pixels belong to four different blocks.']
    ],m?525:382);
    return {shift:move};
  }
  const sequence=()=>[0,4,5].map(j=>window.STUDY.probe.wave[j][0]);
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
    const highlight=pick===17?between(s,6.54,7.36):0;
    const row=m?111:51;
    const left=m?18:78, right=W-left;
    const scrubY=m?362:431;
    const xs=m?[85,250,415]:[181,540,899];
    if(m)txt(250,28,'Update '+nice(step)+' of 1,500',29,ink,550,'SourceSerif');
    series.forEach((run,j)=>{
      const [t,q,pair,cons]=run.trace[pick],x=xs[j];
      const c=[blue,clay,ink][j];
      txt(x,row-28,keys[j],m?24:26,c,620);
      storedFrame(p,'../training/probe-'+[0,4,5][j],pick,128,x-w/2,row,w,88);
      const marked=j===1&&highlight>.46;
      txt(x,row+w+(m?31:30),fixed(q)+' dB',m?29:27,marked?clay:ink,590);
      if(m) {
        txt(x,330,'Loss '+(pair+cons).toFixed(5),23,marked?clay:textColor,marked?590:500);
      }else txt(x,396,'Loss  '+(pair+cons).toFixed(5),23,marked?clay:textColor,marked?615:500);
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
    cue(p,m,options.frame==null?s:pick/17*6.55,[
      [0,'Only the pattern of the noise changes between fits.'],
      [2.68,'The foam clears most quickly on the left.'],
      [6.30,'The middle fit has the lowest loss but the most error.']
    ],m?429:518);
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
    txt(xx-2,ay(input_psnr)+18,'Noisy input',20,clay,540,'SourceSans','right');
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
  window.WaveArt={draw,load,timing,sampleBounds,tileBounds,example,initialPoint,pointQuery,pen};
})();
