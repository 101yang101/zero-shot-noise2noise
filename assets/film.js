/* One drawing function per aspect ratio. Both encoders and the optional
   in-browser playback use the same assets, timings and notation. */
(() => {
  'use strict';
  const scenes=[
    ['title',   0,5, 'Zero-Shot Noise2Noise', 'Mansour & Heckel, CVPR 2023. A single noisy image supplies the training data.'],
    ['sample',  5,17,'One block, two pixels', 'Every block contributes one pixel to each view. We follow the green channel.'],
    ['predict',17,27,'Predicting the other view', 'The network uses the unrounded values at the same location. Gray represents zero noise.'],
    ['scale',  27,35,'Reversing the order', 'View B uses the red diagonal. We repeat the same test on the blue diagonal for A.'],
    ['fit',    35,43,'Training on the wave', 'Both losses have equal weight. We use the clean scan only to score the result.'],
    ['offset', 43,51,'When the noise repeats', 'A single color represents one noise value. The letters mark the sampling positions.'],
    ['replay', 51,60,'Three fits to the same detail', 'Higher PSNR means less error against the clean scan. Lower loss means better agreement in training.']
  ];
  if(typeof window==='undefined'){module.exports=scenes;return}
  window.prepareFilm=async function(){
    const list=scenes;
    await Promise.all(list.map(([id])=>WaveArt.load(id)));
    await document.fonts.ready;
    const canvas=document.createElement('canvas'),figure=document.createElement('canvas');
    canvas.width=1920;canvas.height=1080;
    const cx=canvas.getContext('2d',{alpha:false});
    const landscape=(time,only=false)=>{
      if(only){
        WaveArt.draw(figure,'sample',time,false,1.50);
        return figure;
      }
      const index=list.findIndex(([key,a,b])=>time<b);
      const [key,a,b,h,second]=list[index];
      const progress=(time-a)/(b-a), w=WaveArt.timing[key][0], height=WaveArt.timing[key][1];
      const slot=WaveArt.timing[key][4];
      const t=Math.min(slot-.22,(slot-.20)*progress*1.04);
      const smooth=z=>(z=Math.min(1,Math.max(0,z)),z*z*(3-2*z));
      const frameIn=smooth((time-a)/.28),frameOut=smooth((b-time)/.28);
      const total=(index?frameIn:1)*(index+1===list.length?1:frameOut);
      const dy=index?10*(1-frameIn):0;
      cx.setTransform(1.5,0,0,1.5,0,0);
      const {txt,rect,segment}=WaveArt.pen(cx,1280,720);
      rect(0,0,1280,720,'#fdfcf8');
      cx.save();cx.globalAlpha=.28+.72*total;cx.translate(0,dy);
      txt(640,49,h,44,'#132f44',540,'SourceSerif');
      txt(640,105,second,25,'#344e5d',470);
      if(cx.measureText(second).width>1195)throw Error('Subheading too wide: '+second);
      WaveArt.draw(figure,key,t,false,1.68);
      const factor=Math.min(1192/w,488/height);
      const x=(1280-w*factor)/2,y=156+(488-height*factor)/2;
      cx.drawImage(figure,x,y,factor*w,factor*height);
      cx.restore();
      segment(65,673,1215,673,'#d5dcd8',1.2);
      segment(65,673,65+1150*time/60,673,'#aa4a29',2.6);
      return canvas;
    };
    // Reflow the same time series, labels and inputs for a 9:16 phone screen.
    const phone=document.createElement('canvas');
    phone.width=1080;phone.height=1920;
    const ctx=phone.getContext('2d',{alpha:false});
    const legend=[
      ['Zero-Shot Noise2Noise','Mansour and Heckel, CVPR 2023','A denoiser learns from a single image.'],
      ['One block, two pixels','Each view gets one pixel per block.','We follow the green channel.'],
      ['Predicting the other view','The network uses unrounded values.','Gray represents zero noise.'],
      ['Reversing the order','The red diagonal gives B.','Repeat the test on the blue pair for A.'],
      ['Training on the wave','Both losses have equal weight.','The clean scan is only for scoring.'],
      ['When the noise repeats','Each color stands for one noise value.','The letters mark the sampling sites.'],
      ['Three fits to one detail','Lower loss means better agreement','between predictions and training targets.']
    ];
    const portrait=time=>{
      const index=list.findIndex(([key,a,b])=>time<b);
      const [key,a,b]=list[index];
      const [head,line1,line2]=legend[index];
      const [,,w,h,slot]=WaveArt.timing[key];
      const t=Math.min(slot-.22,(slot-.20)*(time-a)/(b-a)*1.04);
      const smooth=z=>(z=Math.min(1,Math.max(0,z)),z*z*(3-2*z));
      const fade=(index?smooth((time-a)/.28):1)*(index===list.length-1?1:smooth((b-time)/.28));
      ctx.setTransform(2,0,0,2,0,0);
      const {txt,rect,segment}=WaveArt.pen(ctx,540,960);
      rect(0,0,540,960,'#fdfcf8');
      ctx.save();ctx.globalAlpha=.28+.72*fade;
      const place=(text,y,size,face='SourceSans',weight=530,color='#132f44')=>{
        ctx.font=weight+' '+size+'px '+face+', Georgia, serif';
        size*=Math.min(1,494/ctx.measureText(text).width);
        txt(270,y,text,size,color,weight,face);
      };
      place(head,52,38,'SourceSerif',565);
      place(line1,102,26);place(line2,134,26);
      WaveArt.draw(figure,key,t,true,2);
      const factor=Math.min(510/w,632/h);
      const y=(key==='title'||key==='replay'?434:526)-h*factor/2;
      ctx.drawImage(figure,(540-w*factor)/2,y,w*factor,h*factor);
      if(key==='title'){
        place('No clean target enters training.',713,28,'SourceSerif');
        place('Independent reproduction',771,23,'SourceSans',510,'#455e67');
      }
      if(key==='replay'){
        place('Higher PSNR means less error.',735,26,'SourceSerif',520);
        if(t>6.3){
          ctx.globalAlpha*=smooth((t-6.3)/.65);
          place('Shared noise costs 6.07 dB in this trial.',780,24,'SourceSans',580,'#a94220');
        }
      }
      ctx.restore();
      segment(22,895,518,895,'#d5dcd8',1.6);
      segment(22,895,22+496*time/60,895,'#aa4a29',3.0);
      return phone;
    };
    return {landscape,portrait};
  };
})();