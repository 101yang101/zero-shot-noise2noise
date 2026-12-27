/* The worker receives only the perturbed RGB values, even when using a local file. */
(() => {
  'use strict';
  const side=96, steps=1000;
  const clamp=v=>Math.min(1,Math.max(0,v));
  const unpack=s=>Float32Array.from(atob(s),ch=>ch.charCodeAt(0)/255);

  function photograph(reference){
    // A fixed seed makes a repeat fit exactly paired with the first one.
    let seed=67893;
    const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)+.5)/4294967296;
    const gaussian=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
    const field=Float32Array.from({length:reference.length},gaussian);
    return reference.map((v,i)=>v+25/255*field[i]);
  }
  function score(image,reference){
    let mse=0;
    for(let i=0;i<reference.length;i++)mse+=(reference[i]-clamp(image[i]))**2;
    return -10*Math.log10(Math.max(1e-12,mse/reference.length));
  }
  function pixels(frame){
    const bytes=new Uint8ClampedArray(side*side*4);
    for(let i=0;i<side*side;i++){
      for(let k=0;k<3;k++)bytes[4*i+k]=Math.round(255*clamp(frame[3*i+k]));
      bytes[4*i+3]=255;
    }
    return bytes;
  }
  const removed=(y,result)=>y.map((v,i)=>.5+2*(v-result[i]));
  /* This function is serialized so the demonstration also works from file://. */
  function trainer(){
    let instance, theta, output, losses, at=0, withScale;
    self.onmessage=async e=>{
      try {
        if(e.data.kind==='init'){
          let result;
          for (const bytes of e.data.binaries){
            try{result=await WebAssembly.instantiate(Uint8Array.from(atob(bytes),ch=>ch.charCodeAt(0)));break;}
            catch { /* A browser without SIMD can use the scalar version. */ }
          }
          if(!result) throw Error('WebAssembly is unavailable.');
          instance=result.instance.exports;
          const floats=(fn,n)=>new Float32Array(instance.memory.buffer,instance[fn](),n);
          const n=instance.side()**2*3;
          output=floats('output',n);losses=floats('losses',2);
          theta=floats('theta',instance.parameters());
          floats('input',n).set(e.data.y);
          withScale=e.data.withScale;
          let pos=0, seed=18701;
          const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
          for(const [size,fan] of [[448,27],[2320,144],[51,16]]){
            for(let j=0;j<size;j++)theta[pos++]=(2*random()-1)/Math.sqrt(fan);
          }
          if(pos!==theta.length)throw Error('Invalid model width.');
          instance.prepare();instance.measure(withScale);
        }else{
          instance.train(e.data.delta,withScale,.002);
          at+=e.data.delta;
        }
        const snap=output.slice();
        self.postMessage({at,frame:snap,pair:losses[0],scale:losses[1],loss:losses[0]+losses[1]},[snap.buffer]);
      } catch (error) {self.postMessage({error:String(error)});}
    };
  }

  window.TinyNetwork={side,steps,score,photograph,unpack,pixels,removed,trainer};
})();
