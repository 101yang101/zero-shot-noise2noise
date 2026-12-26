/* All independent scores and plots are computed from export.py output. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {prints,kodak,probe}=window.STUDY;
  const ink='#174f76', rust='#a04329', gray='#99a7ae', pale='#d7dedf', bg='#fcfbf8';
  const avg=xs=>xs.reduce((a,v)=>a+v,0)/xs.length;
  const sd=xs=>Math.sqrt(xs.reduce((s,v)=>s+(v-avg(xs))**2,0)/(xs.length-1));
  const stat=(rows,k)=>avg(rows.map(r=>r[k]));
  const f=(x,n=2)=>{
    const rounded=x.toFixed(n);
    return +rounded===0?(0).toFixed(n):rounded.replace('-','−');
  };
  const sign=(x,n=2)=>(+x.toFixed(n)>0?'+':'')+f(x,n);
  const values=Object.values;
  const nrow=(arr,cell='td')=>arr.map(el=>'<'+cell+'>'+el+'</'+cell+'>').join('');
  const line=(x1,y1,x2,y2,c=gray,extra='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" '+extra+'/>';
  const word=(x,y,s,anchor='middle',extra='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" '+extra+'>'+s+'</text>';
  const dot=(x,y,r,color=ink,style='')=>'<circle class="data-mark" cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" '+style+'/>';
  const square=(x,y,r)=>'<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+(r*2)+'" height="'+(r*2)+'" fill="'+bg+'" stroke="'+rust+'" stroke-width="1.8"/>';
  const trace=(coords,color,stroke=2,extra='')=>'<path class="line" d="M'+coords.map(p=>p.join(' ')).join(' L')+'" stroke="'+color+'" stroke-width="'+stroke+'" '+extra+'/>';
  const whisker=(x,top,btm,c=ink)=>line(x,top,x,btm,c,'stroke-width="1.4"')+line(x-4,top,x+4,top,c)+line(x-4,btm,x+4,btm,c);
  let capture=null;
  function asVector(fn){
    // Rerender at a fixed width even when the reader is on a phone.
    capture={};
    try{fn();return capture;}finally{capture=null;}
  }
  const chart=(el,w,h,title,contents)=>{
    if(capture){capture[el.id]={w,h,contents};return;}
    el.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+title+'" font-size="14" viewBox="0 0 '+w+' '+h+'"><title>'+title+'</title>'+contents+'</svg>';
  };
  const scale=(v,a,b,c,d)=>c+(v-a)*(d-c)/(b-a);
  const extent=(xs,count=4)=>{
    let a=Math.min(...xs), b=Math.max(...xs);
    const raw=(b-a)/count, unit=Math.pow(10,Math.floor(Math.log10(raw||.1)));
    const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=raw)||10)*unit;
    let lo=Math.floor((a+1e-8)/step)*step, hi=Math.ceil((b-1e-8)/step)*step;
    if(hi<=lo)hi=lo+step;
    const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>Number((lo+step*i).toPrecision(6)));
    return {lo,hi,ticks};
  };
  const axes=(left,right,y,ticks,label)=>{
    let s=word(0,15,label,'start','font-weight="600"');
    for(const t of ticks){
      s+=line(left,y(t),right,y(t),t===0?'#8e999e':pale,t===0?'stroke-width="1.3"':'stroke-width=".8"');
      s+=word(left-9,y(t)+4,String(t).replace('-','−'),'end');
    }
    return s;
  };
  const pointAt=(el,fn)=>{
    if(capture)return;
    el.querySelectorAll('[data-index]').forEach(point=>{
      point.onclick=()=>fn(+point.dataset.index);
    });
  };
  const wide=(id,min=295)=>capture?(id==='noise-plot'?750:506):Math.max(min,Math.round($(id).getBoundingClientRect().width));
  // Mansour & Heckel, Table 1 (Kodak24). Symbols follow the paper.
  const source=[['g10',33.69],['g25',29.07],['g50',24.81],['p50',29.45],['p25',27.52],['p10',24.92]];
  function renderBenchmark(){
    let html='';
    const diffs=[];
    for(const [i,[id,published]] of source.entries()){
      const runs=values(kodak[id]||{}), kind=id[0]==='g'?'Gaussian':'Poisson';
      const actual=runs.length===24 ? stat(runs,'output_psnr') : null;
      if(actual!==null)diffs.push({id,delta:actual-published,kind});
      const level=(kind==='Gaussian'?'σ':'λ')+' = '+id.slice(1);
      html+='<tr class="'+(i%3===0?'group-start':'')+'">'+(i%3===0?'<th scope="rowgroup" rowspan="3">'+kind+'</th>':'')+
        '<th scope="row">'+level+'</th><td>'+(actual===null?'—':f(stat(runs,'input_psnr')))+'</td><td>'+f(published)+'</td>'+
        '<td class="ours">'+(actual===null?'—':f(actual))+'</td><td>'+(actual===null?'—':sign(actual-published))+'</td>'+
        '<td class="ours">'+(actual===null?'—':f(stat(runs,'output_ssim'),3))+'</td></tr>';
    }
    $('bench-body').innerHTML=html;
    $('compact-rows').innerHTML=Array.from($('bench-body').rows).map((row,i)=>{
      const first=i%3===0;
      const rowTitle=first?'<tr class="noise-head"><th colspan="6" scope="rowgroup">'+row.cells[0].textContent+'</th></tr>':'';
      return rowTitle+'<tr>'+Array.from(row.cells).slice(first?1:0).map(td=>td.outerHTML).join('')+'</tr>';
    }).join('');
    const controls=window.STUDY.deviceCheck;
    if(controls?.length===12){
      const gaps=controls.map(([,cpu,gpu])=>Math.abs(cpu-gpu));
      const peak=Math.max(...gaps), name=controls[gaps.indexOf(peak)][0];
      $('device-note').textContent='At update 3,000 the mean absolute PSNR difference was '+f(avg(gaps),4)+
        ' dB. The largest difference was '+f(peak,4)+' dB on Kodak '+name.slice(-2)+
        '. This measures variation across two specific runs. It cannot isolate a hardware effect.';
      $('device-check').hidden=false;
    }
    if(diffs.length!==6)return;
    const choice=source.map(([key])=>{
      const group=Object.entries(kodak[key]);
      const options=group.map(([name,r])=>({name,value:r.best_saved[1],step:r.best_saved[0],end:r.output_psnr,b1:r.budgets[0],b2:r.budgets[1]}));
      const selected=stat(options,'value'), last=stat(options,'end');
      const level=(key[0]==='g'?'σ':'λ')+' = '+key.slice(1);
      return {selected,last,options,gain:selected-last,level,b1:stat(options,'b1'),b2:stat(options,'b2')};
    });
    $('oracle-table').innerHTML=choice.map(r=>'<tr><th scope="row">'+r.level+'</th>'+
       nrow([f(r.b1),f(r.b2),f(r.last),f(r.selected),sign(r.gain,3)])+'</tr>').join('');
    const late=choice.flatMap(r=>r.options.map(o=>o.end-o.b2));
    const up=late.filter(n=>n>.10).length, down=late.filter(n=>n<-.10).length;
    $('budget-note').textContent='All scores and gains are in dB. From 2,000 to 3,000 updates, '+up+
       ' of the 144 runs gained more than 0.10 dB and '+down+' lost more than 0.10 dB. The other '+
       (144-up-down)+' stayed within that band. The six conditions reuse the same 24 photographs.';
    const extreme=choice.flatMap(r=>r.options.map(o=>({...o,level:r.level})))
      .reduce((a,b)=>(a.value-a.end>b.value-b.end)?a:b);
    $('oracle-note').textContent='The largest gap between a selected and a final score occurred on Kodak '+
      extreme.name.slice(-2)+' at '+extreme.level+'. Its best recorded score was '+f(extreme.value)+' dB at update '+
      extreme.step.toLocaleString('en-US')+', compared with '+f(extreme.end)+' dB at update 3,000. This example is an extreme case.';
    const peak=diffs.reduce((a,b)=>Math.abs(a.delta)>Math.abs(b.delta)?a:b);
    const level=(peak.kind==='Gaussian'?'σ':'λ')+' = '+peak.id.slice(1);
    const meanError=rows=>avg(rows.map(d=>Math.abs(d.delta)));
    $('bench-summary').innerHTML='The mean absolute gap is <strong>'+f(meanError(diffs))+
       ' dB</strong> across all six settings. It averages '+f(meanError(diffs.slice(0,3)))+
       ' dB for Gaussian noise and '+f(meanError(diffs.slice(3)))+' dB for Poisson noise. '+
       'The largest gap occurs for '+peak.kind+' noise at '+level+' ('+sign(peak.delta)+' dB). '+
       'The paper reports aggregate scores. Its exact random draws are unavailable, so we cannot assign the gap to a single cause.';
  }
  renderBenchmark();

  const cases=Object.keys(kodak.g25||{}).filter(k=>kodak.abl?.[k]).sort();
  const full=cases.map(k=>kodak.g25[k]), pair=cases.map(k=>kodak.abl[k]);
  const budgets=[1000,2000,3000];
  const deltaAt=step=>full.map((r,i)=>{
    const p=pair[i];
    const score=m=>step===3000?m.output_psnr:m.trace.find(row=>row[0]===step)[1];
    return score(r)-score(p);
  });
  const effects=new Map(budgets.map(step=>[step,deltaAt(step)]));
  const deltas=effects.get(3000);
  const rangeFor=arr=>arr.length>1?arr.concat(avg(arr)-sd(arr),avg(arr)+sd(arr)):arr;
  const bounds=extent([0,...budgets.flatMap(k=>rangeFor(effects.get(k)))]);
  const stepButtons=Array.from($('ab-budget').querySelectorAll('button'));
  let budget=3000;
  const stepLabel=()=>budget.toLocaleString('en-US');
  const photo=$('photo-select');
  const rowName=i=>'Kodak '+cases[i].slice(-2);
  const traceMean=(rows)=>rows[0].trace.map(([t],j)=>[t,avg(rows.map(r=>r.trace[j][1]))]);
  function ablation(idx=-1){
    if(!cases.length)return;
    const shifts=effects.get(budget);
    const mean=avg(shifts),dev=sd(shifts);
    const data1=idx===-1?traceMean(full):full[idx].trace;
    const data2=idx===-1?traceMean(pair):pair[idx].trace;
    let w=wide('ab-dots'),h=Math.round(Math.max(241,w*.62));
    let a=38,b=w-12,t=36,d=h-42;
    let x=i=>scale(i,0,cases.length+2,a+4,b-9);
    let y=q=>scale(q,bounds.lo,bounds.hi,d,t);
    let s=axes(a,b,y,bounds.ticks,'Δ PSNR (dB)');
    const mx=x(cases.length+2), meanColor=mean>=0?ink:rust;
    s+=line(a,y(mean),b,y(mean),meanColor,'stroke-dasharray="4 4" stroke-opacity=".65"');
    s+=line(x(cases.length+.15),t,x(cases.length+.15),d,'#a9b4b7','stroke-dasharray="2 3"');
    s+=word((a+mx-30)/2,h-2,'Photograph ID');
    shifts.forEach((q,i)=>{
      const picked=i===idx;
      const shade=q>=0?ink:rust;
      if([0,3,7,11,15,19,23].includes(i))s+=word(x(i),d+19,cases[i].slice(-2));
      if(picked)s+=dot(x(i),y(q),8.4,bg,'stroke="'+shade+'" stroke-width="1.6"');
      s+=dot(x(i),y(q),picked?5.4:4.2,shade);
    });
    if(cases.length>1)s+=whisker(mx,y(mean+dev),y(mean-dev),meanColor);
    s+=dot(mx,y(mean),5.5,meanColor)+word(mx,d+19,'Avg.');
    shifts.forEach((q,i)=>{
      const width=x(1)-x(0);
      s+='<g class="select-dot" data-index="'+i+'"><title>'+rowName(i)+'  '+sign(q)+' dB</title>'+
        '<rect x="'+(x(i)-width*.49)+'" y="'+(t-7)+'" width="'+width*.98+'" height="'+(d-t+17)+'" fill="transparent"/></g>';
    });
    s+='<g class="select-dot" data-index="-1"><title>All photographs</title><rect x="'+(mx-13)+'" y="'+(t-8)+'" width="26" height="'+(d-t+28)+'" fill="transparent"/></g>';
    chart($('ab-dots'),w,h,'Per-image effect of consistency at '+stepLabel()+' updates. Average '+sign(mean)+' decibels.',s);
    pointAt($('ab-dots'),i=>{photo.value=i<0?'all':cases[i];ablation(i);});
    w=wide('ab-line');h=Math.round(Math.max(241,w*.62));
    a=36;b=w-18;t=36;d=h-42;
    const limits=extent([...data1,...data2].map(p=>p[1]),4);
    x=u=>scale(Math.log10(u),0,Math.log10(3000),a+3,b);
    y=q=>scale(q,limits.lo,limits.hi,d,t);
    s=axes(a,b,y,limits.ticks,'PSNR (dB)');
    s+=line(x(budget),t,x(budget),d,'#536674','stroke-dasharray="3 3" stroke-width="1.4"');
    for(const ix of [1,10,100,1000,3000]){
      s+=word(x(ix),d+19,ix,ix===3000?'end':ix===1000&&w<380?'end':'middle');
    }
    s+=word((a+b)/2,h-2,'Updates (log scale)');
    for(const [j,data] of [data2,data1].entries()){
      const coords=data.map(([m,v])=>[x(m),y(v)]);
      s+=trace(coords,j?ink:rust,j?2.4:2,j?'':'stroke-dasharray="5 4"');
      coords.forEach(([xx,yy],i)=>{
        const on=data[i][0]===budget;
        const mark=j?dot(xx,yy,on?3.7:2.6):square(xx,yy,on?4.8:2.3);
        s+='<g><title>'+data[i][0]+' updates, '+f(data[i][1])+' dB</title>'+mark+'</g>';
      });
    }
    chart($('ab-line'),w,h,'Full versus pair-only training at logarithmically spaced positions',s);
    if(capture)return;
    const pos=data1.findIndex(p=>p[0]===budget);
    const v1=data1[pos][1],v2=data2[pos][1];
    $('ab-at').textContent='at '+stepLabel()+' updates';
    $('ab-readout').innerHTML='<b>'+(idx<0?'Mean of '+cases.length:rowName(idx))+'</b> Full loss '+f(v1)+
      ' dB, pair only '+f(v2)+' dB. Change '+sign(v1-v2)+' dB. '+shifts.filter(v=>v>0).length+
      ' of '+cases.length+' photographs improved.';
  }
  if(cases.length){
    cases.forEach((k,i)=>photo.add(new Option(rowName(i),k)));
    photo.onchange=()=>ablation(cases.indexOf(photo.value));
    stepButtons.forEach(b=>b.onclick=()=>{
      budget=+b.dataset.budget;
      stepButtons.forEach(bt=>bt.setAttribute('aria-pressed',bt===b));
      ablation(cases.indexOf(photo.value));
    });
    $('pairs-body').innerHTML=cases.map((id,i)=>'<tr><th scope="row">'+id.slice(-2)+'</th>'+
      nrow([f(full[i].input_psnr),f(full[i].output_psnr),f(pair[i].output_psnr),sign(deltas[i])])+'</tr>').join('');
    const n=deltas.filter(v=>v>0).length;
    const weakest=deltas.indexOf(Math.min(...deltas)), strongest=deltas.indexOf(Math.max(...deltas));
    if(cases.length===24){
      $('ab-time').innerHTML='<strong>The ranking changes during training.</strong> The mean difference (full minus pair only) went from '+
        sign(avg(effects.get(1000)))+' dB at 1,000 updates to '+sign(avg(effects.get(2000)))+' dB at 2,000 and '+
        sign(avg(deltas))+' dB at 3,000. We match the number of updates. Each full-loss update also runs the network at the original resolution, so it costs more.';
      $('ab-summary').innerHTML='At the final update, consistency raised PSNR on <strong>'+n+' of 24</strong> photographs. '+
        'The effect ranged from '+sign(deltas[weakest])+' dB on '+rowName(weakest)+' to '+sign(deltas[strongest])+
        ' dB on '+rowName(strongest)+' (sample SD '+f(sd(deltas))+' dB). The mean gain of '+f(avg(deltas))+' dB is smaller than the 1.06 dB reported in the <a href="https://arxiv.org/pdf/2303.11253#page=14">paper’s ablation</a>.';
      $('ab-ref').textContent='The authors report 29.07 dB with both terms and 28.01 dB without consistency, a 1.06 dB gap (Appendix A, Table 5). Our paired gap is '+sign(avg(deltas))+' dB.';
    }
    ablation();
  }
  // Correlation between the noise at one A site and a 3 by 3 neighborhood in B.
  function lagMaps(data){
    const exact={aligned:[0,0,0,0,1,0,0,0,0],shifted:[0,.5,0,.5,0,.5,0,.5,0]};
    const names=['northwest','north','northeast','west','center','east','southwest','south','southeast'];
    const options=Array.from($('lag-mode').querySelectorAll('button'));
    const render=mode=>{
      const theory=mode==='theory';
      options.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lag===mode)));
      for(const key of ['aligned','shifted']){
        const map=$('lag-'+key);
        const arr=theory?exact[key]:data[key].correlations;
        const nums=arr.map(n=>theory?String(n):f(Math.abs(n)<.0005?0:n,3));
        map.setAttribute('aria-label',key+' correlations. '+nums.map((n,i)=>names[i]+' '+n).join(', '));
        map.innerHTML=nums.map((n,i)=>'<span class="'+(arr[i]>.9?'same':arr[i]>.25?'half':'')+
           '" title="'+names[i]+', '+n+'">'+n+'</span>').join('');
      }
      $('lag-note').textContent=theory?
        'Population correlations at ρ = 1. The center of each map is outlined. The shift moves the dependence to four neighbors.':
        'Mean Pearson correlation over the same 18 paired trials at ρ = 1, before clipping. We wrap at the image edges. Outlines mark the same location in both views.';
    };
    options.forEach(b=>b.onclick=()=>render(b.dataset.lag));
    const v=data.shifted.prediction;
    $('cross-result').innerHTML='In the shifted case, this rule reduces the expected squared error from <i>s</i>²/2 to <i>s</i>²/6, a reduction of two thirds relative to predicting zero. We measure <strong>'+f(100*v,1)+'%</strong> on average across the 18 shifted fields.';
    render('measured');
  }
  if(window.DEPENDENCE)lagMaps(window.DEPENDENCE);
  else $('neighbors').hidden=true;

  function sensitivities(data){
    const labels=['Independent','25% shared','50% shared','75% shared','100% aligned','100% shifted'];
    const near=m=>avg([m[7],m[11],m[13],m[17]]);
    const rows=$('slope-rows');
    const scales=Array.from($('slope-mode').querySelectorAll('button'));
    let index=5,scale='views';
    const color=v=>{
      const factor=Math.min(1,Math.abs(v)/.25);
      const a=[247,247,241],b=v>=0?[23,79,118]:[149,49,24];
      const rgb=a.map((channel,i)=>Math.round(channel+(b[i]-channel)*factor));
      const [r,g,b0]=rgb.map(c=>c<=10?c/3294.6:((c/255+.055)/1.055)**2.4);
      const bright=.2126*r+.7152*g+.0722*b0;
      return ['rgb('+rgb.join(',')+')',bright>.18?'#000':'white'];
    };
    rows.innerHTML=labels.map((name,i)=>'<tr><th scope="row"><button type="button" data-slope="'+i+
      '" aria-label="'+['0%','25%','50%','75%','100%','Shifted'][i]+', show '+name.toLowerCase()+' noise">'+['0%','25%','50%','75%','100%','Shifted'][i]+'</button></th><td></td><td></td></tr>').join('');
    function update(){
      scales.forEach(b=>b.setAttribute('aria-pressed',b.dataset.scale===scale));
      const kernels=data[scale],chosen=kernels[index];
      Array.from(rows.rows).forEach((row,i)=>{
        row.classList.toggle('current',i===index);
        row.querySelector('button').setAttribute('aria-pressed',i===index);
        row.cells[1].textContent=f(kernels[i][12],3);
        row.cells[2].textContent=f(near(kernels[i]),3);
      });
      const nums=chosen.map(v=>f(Math.abs(v)<.0005?0:v,3));
      $('slope-map').innerHTML=chosen.map((v,i)=>{
        const [fill,ink]=color(v);
        return '<span style="background:'+fill+';color:'+ink+'">'+nums[i]+'</span>';
      }).join('');
      $('slope-map').setAttribute('aria-label',labels[index]+', mean signed slopes in row order from top left. '+nums.join(', '));
      $('slope-setting').textContent=labels[index];
      $('slope-caption').textContent=labels[index]+' noise. The center slope is '+nums[12]+
        '. The four nearest neighbors average '+f(near(chosen),3)+'.';
      $('slope-result').innerHTML='With fully shared noise the center slope fell from <strong>'+
        f(kernels[4][12],3)+'</strong> to <strong>'+f(kernels[5][12],3)+
        '</strong> after the shift. Each of the four nearest neighbors then had a larger mean slope than the center. The four diagonal neighbors had negative slopes.';
    }
    if(window.PrintFigures){
      $('export-slopes').hidden=false;
      $('export-slopes').onclick=()=>window.PrintFigures.slopes({kernels:data[scale],labels,scale,color,near});
    }
    scales.forEach(b=>b.onclick=()=>{scale=b.dataset.scale;update();});
    Array.from(rows.rows).forEach((row,i)=>row.onclick=()=>{index=i;update();});
    update();
  }
  if(window.SENSITIVITY)sensitivities(window.SENSITIVITY);
  else $('sensitivity').hidden=true;

  const keyOf=idx=>idx===5?'Shifted':(idx*25)+'%';
  const runsAt=idx=>prints.flatMap(p=>probe[p.id][idx]);
  const series=Array.from({length:6},(_,idx)=>runsAt(idx));
  const meanAt=(idx,field)=>stat(series[idx],field);
  const detailsByPrint=prints.map(p=>probe[p.id].map(r=>r.length?stat(r,'output_psnr'):null));
  const complete=series.every(v=>v.length===18);
  const select=$('detail-select'), slider=$('strength'), offset=[...document.querySelectorAll('#grid-offset button')];
  let phase=0, prevAligned=2;
  prints.forEach(p=>select.add(new Option(p.name,p.id)));

  function noiseDiagram(shifted,rho){
    const col=['#deaa8c','#608aa4','#e7cfac','#9ab7c5'];
    const side=16;
    let scene='';
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const ci=(Math.floor(y/2)*2+Math.floor(x/2));
      const v=col[ci];
      scene+='<rect x="'+(x*side+4)+'" y="'+(y*side+4)+'" width="15" height="15" fill="'+v+'" opacity="'+(.28+.72*rho)+'"/>';
      if(rho<1)scene+=dot(x*side+11.5,y*side+11.5,1.5+(1-rho)*1.4,ink,'opacity="'+(1-rho)+'"');
    }
    const off=shifted?side:0;
    scene+='<rect x="'+(3+off)+'" y="'+(3+off)+'" width="33" height="33" stroke="#142e43" stroke-width="2.4" fill="none"/>';
    scene+=word(85,22,'Outlined region','start','font-weight="600"')+word(85,40,'2 × 2 sampling block','start')+word(85,58,shifted?'Four noise blocks':rho===0?'Independent pixels':'One noise block','start');
    chart($('noise-cells'),242,71,'The sampling window covers '+(shifted?'four noise blocks.':rho===0?'four independent pixels.':'one noise block.'),scene);
  }

  function stressChart(idx){
    const el=$('noise-plot'), w=wide('noise-plot'),h=Math.round(Math.max(236,w*.56));
    const scores=detailsByPrint.flatMap(v=>v.filter(x=>x!==null));
    if(!scores.length)return;
    const sets=series.map((rs,i)=>{
      const by=detailsByPrint.map(s=>s[i]).filter(x=>x!==null);
      return by.length?{mean:avg(by),dev:by.length>1?sd(by):0}:null;
    });
    const a=33,b=w-20,t=36,d=h-46;
    const rng=extent([...scores,...sets.filter(Boolean).flatMap(({mean,dev})=>[mean-dev,mean+dev])]);
    const x=i=>scale(i,0,5.36,a+9,b-8), y=v=>scale(v,rng.lo,rng.hi,d,t);
    let s=axes(a,b,y,rng.ticks,'Output PSNR (dB)');
    s+=line(x(4.64),t,x(4.64),d+3,gray,'stroke-dasharray="3 4"');
    const axis=i=>i===5?x(5.36):x(i);
    s+=word((x(0)+x(4))/2,h-3,'Shared variance (ρ)');
    detailsByPrint.forEach((results,k)=>{
      const xy=results.slice(0,5).map((v,i)=>v===null?null:[x(i),y(v)]).filter(Boolean);
      const color=select.value===prints[k].id?rust:'#98aeb9';
      if(xy.length)s+=trace(xy,color,color===rust?1.9:1,'opacity="'+(color===rust?1:.74)+'"');
      if(results[5]!==null)s+=dot(axis(5),y(results[5]),2.5,color);
    });
    const track=sets.slice(0,5).map((set,i)=>set?[axis(i),y(set.mean)]:null).filter(Boolean);
    if(track.length)s+=trace(track,ink,2.6);
    sets.forEach((set,i)=>{
      const xx=axis(i);
      s+=word(xx,d+21,keyOf(i),'middle',idx===i?'font-weight="700"':'');
      if(!set)return;
      if(i===idx)s+=dot(xx,y(set.mean),9,bg,'stroke="'+ink+'" stroke-width="1.5"');
      s+=whisker(xx,y(set.mean+set.dev),y(set.mean-set.dev));
      s+=i===5?square(xx,y(set.mean),4.2):dot(xx,y(set.mean),4.3);
      s+='<g class="select-dot" data-index="'+i+'"><title>'+keyOf(i)+', mean '+f(set.mean)+' dB</title>'+
        '<rect x="'+(xx-19)+'" y="'+(t-5)+'" width="38" height="'+(d-t+33)+'" fill="transparent"/></g>';
    });
    chart(el,w,h,'Mean output PSNR by shared variance and offset. The selected print is highlighted.',s);
    pointAt(el,i=>{if(i!==5)slider.value=String(i);setPhase(i===5?1:0, i);});
  }

  let token=0;
  async function renderStress(){
    const index=phase?5:Number(slider.value), id=select.value, shot=probe[id][index][0];
    const ticket=++token, rho=phase?1:index/4;
    $('rho-display').textContent=100*rho+'%';
    slider.setAttribute('aria-valuetext',100*rho+' percent of variance shared');
    offset.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===phase)));
    noiseDiagram(phase,rho);
    stressChart(index);
    $('phase-title').textContent=phase?'The same field, displaced':rho===0?'Independent draws':rho===1?'One offset, four pixels':'A shared component';
    const theory=2*rho/(1+rho);
    $('phase-note').textContent=phase?
      'A shift changes which pixels share noise. At the same block position, the two views now have zero theoretical noise correlation.':
      'The predicted correlation between the two noise averages is '+f(theory)+'.';
    if(series[index].length===18){
      $('phase-note').textContent+=' Across 18 fits we measure '+f(meanAt(index,'pair_corr'),3)+' and obtain a mean of '+f(meanAt(index,'output_psnr'))+' dB.';
      const trial=probe[id][index].map(r=>r.output_psnr);
      $('phase-note').textContent+=' For '+select.selectedOptions[0].text+', the three trials average '+f(avg(trial))+' dB (SD '+f(sd(trial))+').';
    }
    if(!shot)return;
    const errors=$('error-view').checked;
    const ending=errors?'-error.webp':'.webp';
    const pics=['media/details/'+id+'.png','media/probe/'+id+'-'+index+'-in'+ending,'media/probe/'+id+'-'+index+'-out'+ending];
    const box=document.querySelector('.stress-images');
    box.setAttribute('aria-busy','true');
    try{
      const decoded=await Promise.all(pics.map(async url=>{const im=new Image();im.src=url;await im.decode();return url;}));
      if(ticket!==token)return;
      const p=prints.find(s=>s.id===id);
      ['ref','in','out'].forEach((k,i)=>{
        $('stress-'+k).src=decoded[i];
        const label=errors?['digital reference','input error map','output error map']:['digital reference','noisy patch','reconstruction'];
        $('stress-'+k).alt=p.name+', '+label[i]+(i?', '+(phase?'shifted noise grid':keyOf(index)+' shared noise'):'');
      });
      $('stress-label-in').textContent=errors?'Input error':'Input';
      $('stress-label-out').textContent=errors?'Output error':'ZS-N2N';
      $('stress-in-val').textContent=errors?f(shot.in_mae_8bit,4):f(shot.input_psnr)+' dB';
      $('stress-out-val').textContent=errors?f(shot.out_mae_8bit,4):f(shot.output_psnr)+' dB';
      $('error-guide').hidden=!errors;
    }catch{
      if(ticket===token)$('phase-note').textContent='The images failed to load. Choose a different detail to retry.';
    }finally{
      if(ticket===token)box.removeAttribute('aria-busy');
    }
  }
  function setPhase(next,index){
    if(next===1&&phase===0)prevAligned=+slider.value;
    if(next===0)slider.value=index??(phase===1?prevAligned:slider.value);
    if(next===1)slider.value=4;
    phase=next;slider.disabled=phase===1;
    renderStress();
  }
  offset.forEach(b=>b.onclick=()=>setPhase(+b.dataset.phase));
  slider.oninput=()=>{phase=0;prevAligned=+slider.value;renderStress();};
  select.onchange=renderStress;
  $('error-view').onchange=renderStress;
  if(complete){
    const diff=meanAt(0,'output_psnr')-meanAt(4,'output_psnr');
    const raw=series.map((_,j)=>meanAt(j,'raw_input_psnr'));
    const offsetDiff=meanAt(5,'output_psnr')-meanAt(4,'output_psnr');
    const effectsByPrint=detailsByPrint.map((series,k)=>({title:prints[k].name,change:series[5]-series[4]}));
    effectsByPrint.sort((a,b)=>a.change-b.change);
    const lo=effectsByPrint[0],hi=effectsByPrint.at(-1);
    $('stress-summary').innerHTML='Across the six details, mean output PSNR went from <strong>'+f(meanAt(0,'output_psnr'))+
      ' dB</strong> with independent noise to <strong>'+f(meanAt(4,'output_psnr'))+
      ' dB</strong> with fully shared, aligned noise. The difference was '+f(diff)+' dB. Before clipping, mean input PSNR ranged from '+
      f(Math.min(...raw),3)+' to '+f(Math.max(...raw),3)+' dB across conditions.';
    $('offset-summary').innerHTML='With the shifted grid the mean reached <strong>'+f(meanAt(5,'output_psnr'))+
      ' dB</strong> ('+sign(offsetDiff)+' dB relative to the aligned grid). Averaged over three trials per print, the change ranged from '+
      sign(lo.change)+' dB for <i>'+lo.title+'</i> to '+sign(hi.change)+' dB for <i>'+hi.title+
      '</i>. A near-zero correlation at one location does not imply independence of the two entire views.';
    $('stress-data').innerHTML=series.map((rows,i)=>'<tr><th scope="row">'+(i===5?'100%, shifted':keyOf(i))+'</th>'+
      nrow([f(stat(rows,'pair_corr'),3),f(stat(rows,'input_psnr')),f(stat(rows,'output_psnr')),f(stat(rows,'output_ssim'),3)])+'</tr>').join('');
  }
  renderStress();
  if(window.PrintFigures){
    $('export-ab').hidden=cases.length!==24;
    $('export-ab').onclick=()=>{
      const idx=cases.indexOf(photo.value);
      const plots=asVector(()=>ablation(idx));
      window.PrintFigures.ablation({plots,key:photo.value,label:idx<0?'Mean of 24':rowName(idx),
        budget,step:stepLabel(),mean:sign(avg(effects.get(budget))),dev:f(sd(effects.get(budget)))});
    };
    $('export-noise').hidden=!complete;
    $('export-noise').onclick=()=>{
      const plots=asVector(()=>stressChart(phase?5:+slider.value));
      const scores=[0,4,5].map(k=>f(meanAt(k,'output_psnr')));
      window.PrintFigures.noise({plots,id:select.value,name:select.selectedOptions[0].text,
        first:scores[0],aligned:scores[1],shifted:scores[2]});
    };
  }
  let resize;
  addEventListener('resize',()=>{
    clearTimeout(resize);
    resize=setTimeout(()=>{if(cases.length)ablation(cases.indexOf(photo.value));stressChart(phase?5:+slider.value);},100);
  });
})();

/* The loss and reference score answer different questions. Every frame is a saved output. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const wave=window.STUDY.probe.wave;
  const data=[0,4,5].map(k=>wave[k][0]);
  if(data.some(r=>!r?.trace?.length)){$('replay').hidden=true;return;}
  const titles=['Independent','Shared','Shifted'];
  const long=['Independent pixel noise','Shared noise, aligned blocks','Shared noise, shifted blocks'];
  const range=$('replay-step'), trigger=$('replay-start'), n=data[0].trace.length;
  range.max=n-1;range.value=n-1;
  const xy=(i,v)=>[6+i*246/(n-1),9+(28-v)*5];
  const rows=data.map((row,j)=>{
    const group=document.createElement('div');
    const pts=row.trace.map(([_,v],i)=>xy(i,v));
    const picture='<div class="frame"><img src="media/training/probe-'+[0,4,5][j]+'.webp" alt="'+long[j]+'" width="768" height="384" loading="lazy"></div>';
    const baseline=xy(0,row.input_psnr)[1];
    const graph='<svg aria-hidden="true" viewBox="0 0 258 68">'+
      '<path fill="none" stroke="#a04329" stroke-dasharray="4 4" stroke-width="1.5" d="M6 '+baseline+'h246"/>'+
      '<polyline points="'+pts.join(' ')+'" stroke="#c0ced7" fill="none" stroke-width="2"/>'+
      '<polyline class="to-date" stroke="#174f76" fill="none" stroke-width="2.2"/>'+
      '<circle r="4.2" fill="#174f76" stroke="white" stroke-width="1.2"/></svg>';
    group.innerHTML='<h4>'+titles[j]+'</h4>'+picture+graph+
      '<div class="replay-value">PSNR <span></span></div><div class="replay-value">Loss <span></span></div>';
    $('frames').append(group);
    return {img:group.querySelector('img'),dot:group.querySelector('circle'),
      line:group.querySelector('.to-date'),values:group.querySelectorAll('.replay-value span'),pts};
  });
  let timer=null;
  const pause=()=>{
    clearInterval(timer);timer=null;
    trigger.setAttribute('aria-pressed','false');
    trigger.querySelector('span').textContent=+range.value===n-1?'Replay':+range.value?'Resume':'Play';
  };
  const display=i=>{
    const step=data[0].trace[i][0];
    $('replay-time').textContent=step.toLocaleString('en-US');
    range.value=i;range.setAttribute('aria-valuetext','Update '+step+' of 1500');
    for(const [j,r] of rows.entries()){
      const [_,v,pair,scale]=data[j].trace[i];
      r.img.style.transform='translate('+(-(i%6)*100/6)+'%,'+(-Math.floor(i/6)*100/3)+'%)';
      r.img.alt=long[j]+', reconstruction after '+step+(step===1?' update':' updates');
      r.values[0].textContent=v.toFixed(2)+' dB';
      r.values[1].textContent=(pair+scale).toFixed(5);
      r.line.setAttribute('points',r.pts.slice(0,i+1).join(' '));
      r.dot.setAttribute('cx',r.pts[i][0]);
      r.dot.setAttribute('cy',r.pts[i][1]);
    }
  };
  let loading=0;
  trigger.onclick=async ()=>{
    if(timer!==null){pause();return;}
    const batch=++loading;
    $('frame-warning').hidden=true;
    trigger.setAttribute('aria-busy','true');
    trigger.querySelector('span').textContent='Loading…';
    try{
      await Promise.all(rows.map(r=>{
        r.img.loading='eager';
        if(r.img.complete && !r.img.naturalWidth)r.img.src=r.img.getAttribute('src');
        return r.img.decode();
      }));
    }catch{
      if(batch!==loading)return;
      $('frame-warning').hidden=false;
      $('frame-warning').textContent='Some training frames did not load. Press Replay to try again.';
      trigger.querySelector('span').textContent='Replay';
      return;
    }finally{
      if(batch===loading)trigger.removeAttribute('aria-busy');
    }
    if(batch!==loading || document.hidden){pause();return;}
    let i=+range.value;
    if(i===n-1)i=0;
    display(i);
    trigger.setAttribute('aria-pressed','true');
    trigger.querySelector('span').textContent='Pause';
    timer=setInterval(()=>{display(++i);if(i===n-1)pause();},530);
  };
  range.oninput=()=>{loading++;trigger.removeAttribute('aria-busy');pause();display(+range.value);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  if(window.IntersectionObserver)new IntersectionObserver(entries=>{
    if(!entries[0].isIntersecting && (timer!==null || trigger.hasAttribute('aria-busy'))){
      loading++;trigger.removeAttribute('aria-busy');pause();
    }
  }).observe($('replay'));
  const last=data.map(r=>r.trace.at(-1));
  const loss=d=>d[2]+d[3];
  $('replay-message').innerHTML='At update 1,500 the aligned model has <strong>'+
    Math.round((1-loss(last[1])/loss(last[0]))*100)+'% less training loss</strong> than the independent model, yet its output scores <strong>'+
    (last[0][1]-last[1][1]).toFixed(2)+' dB lower</strong>. A shared noise pattern makes the prediction target easier to match. Comparing the two final losses would reward a model for keeping that pattern.';
  display(n-1);
})();
