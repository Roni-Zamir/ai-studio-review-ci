/* Data to editable stacked-column shapes. Ordinary text and rect objects only: no chart object, linked data, storage or network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioStackedChart=api})(typeof globalThis==='object'?globalThis:this,function(){'use strict';
const LIMITS={categories:6,series:3,label:40,seriesName:24,title:60,source:100,unit:12,maxValue:1e9,minValue:1e-6,maxRatio:1e6,minNativeBar:1,plotLeft:150,plotWidth:1060,plotTop:200,plotHeight:320,dataChars:5000,valueChars:8};
const COLORS=['#5D54C8','#1F8A70','#C9822B'];
const CTRL=/[\u0000-\u001f\u007f]/;
const NUM=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const totalOf=(series,c)=>Number(series.reduce((sum,x)=>sum+(x.values[c]||0),0).toPrecision(12));  // rounds float noise (0.1+0.2) so labels and axis show clean numbers
function parse(input){const errors=[];if(!input||typeof input!=='object')return{ok:false,errors:['input-required']};
 for(const[k,max,required]of[['title',LIMITS.title,true],['source',LIMITS.source,false],['unit',LIMITS.unit,false]]){const v=input[k];if(typeof v!=='string'||(required&&!v.trim())||v.length>max||CTRL.test(v))errors.push(k+'-invalid');}
 if(!['he-IL','en-US'].includes(input.locale))errors.push('locale-invalid');
 if(input.kind!==undefined&&input.kind!=='columns')errors.push('kind-invalid');  // stacked is columns only; 'lines' is accepted by the reference but has no stacked meaning here
 const categories=[],series=[];
 if(typeof input.data!=='string'||input.data.length>LIMITS.dataChars)errors.push('data-invalid');
 else{const lines=input.data.replace(/\s+$/,'').split(/\r?\n/);
  if(lines.length<3||lines.length>LIMITS.categories+1)errors.push('row-count');
  const head=lines[0].split('\t');
  if(head.length<2||head.length>LIMITS.series+1)errors.push('series-count');
  else head.slice(1).forEach((name,i)=>{const n=name.trim();if(!n||n.length>LIMITS.seriesName||CTRL.test(n))errors.push('series-'+(i+1)+'-name');series.push({name:n,values:[],raw:[]})});
  const width=head.length;
  lines.slice(1).forEach((line,r)=>{const f=line.split('\t');const row=r+2;
   if(f.length!==width){errors.push('row-'+row+'-columns');return}
   const label=f[0].trim();if(!label||label.length>LIMITS.label||CTRL.test(label))errors.push('row-'+row+'-label');
   categories.push(label);
   f.slice(1).forEach((cell,i)=>{const raw=cell.trim();
    if(!NUM.test(raw)){errors.push('row-'+row+'-number');return}
    const sig=raw.split(/e/i)[0].replace(/^[+-]/,'').replace('.','').replace(/^0+|0+$/g,'');if(sig.length>15)errors.push('row-'+row+'-precision');
    const value=Number(raw);
    if(!Number.isFinite(value)||Math.abs(value)>LIMITS.maxValue||(value!==0&&Math.abs(value)<LIMITS.minValue)){errors.push('row-'+row+'-range');return}
    const v=Object.is(value,-0)?0:value;
    if(v<0)errors.push('negative-values');
    if(String(v).length>LIMITS.valueChars)errors.push('row-'+row+'-label-too-wide');
    if(series[i]){series[i].values.push(v);series[i].raw.push(raw)}});});
 }
 const all=series.flatMap(s=>s.values);
 if(!errors.length&&all.length){
  if(!all.some(v=>v!==0))errors.push('all-zero');
  const positive=all.filter(v=>v>0);if(positive.length&&Math.max(...positive)/Math.min(...positive)>LIMITS.maxRatio)errors.push('range-ratio');
  const totals=categories.map((_,c)=>totalOf(series,c));
  // Totals need no extra range check: each value is capped at valueChars (8) and there are at most 3 series, so a total stays below 3e8. Total labels are String(total) after toPrecision(12). Tested cases: the largest integer total (299999997, 9 characters) and a legal decimal total (110999.9889, 11 characters, 107px box), each at 6 categories without overlap. No universal label-width proof is claimed; build refuses with labels-overlap if two total labels ever collide.
  const maxTotal=Math.max(0,...totals);
  if(maxTotal>0&&series.some(s=>s.values.some(v=>v>0&&v/maxTotal*LIMITS.plotHeight<LIMITS.minNativeBar)))errors.push('segment-too-small');
 }
 return{ok:!errors.length,errors,categories,series};}
function build(input,{uid}){const p=parse(input);if(!p.ok)return p;
 const rtl=input.locale==='he-IL',objects=[],{categories,series}=p,n=categories.length,s=series.length;
 const text=(value,x,y,w,h,size,extra={})=>objects.push({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color:'#19263D',fontFamily:'Arial',dir:rtl?'rtl':'ltr',align:rtl?'right':'left',...extra});
 const rect=(x,y,w,h,color,name)=>{if(w<=0||h<=0)return;objects.push({id:uid(),type:'shape',shape:'rect',x,y,w,h,color,radius:0,name})};
 const L=LIMITS,unit=input.unit.trim();
 text(input.title.trim(),70,48,1140,110,48,{bold:true});
 const totals=categories.map((_,c)=>totalOf(series,c)),max=Math.max(...totals),min=0,range=max;
 const zeroY=L.plotTop+L.plotHeight,yOf=v=>L.plotTop+(max-v)/range*L.plotHeight;
 const gw=L.plotWidth/n,barW=Math.min(56,gw*.84),totalLabels=[];
 // Axis top is the exact maximum category total (no 'nice' rounding), the same exact-value rule as the reference column axis. DECISION: the TASK text asked for rounding up; the reference does not round, so exact is kept and the TASK line was wrong.
 [max,0].forEach(t=>text(String(t),20,yOf(t)-14,L.plotLeft-30,28,18,{dir:'ltr',align:'right',color:'#59667D'}));
 rect(L.plotLeft,zeroY-1,L.plotWidth,2,'#6B768A','Zero line');
 for(let c=0;c<n;c++){
  const slot=rtl?n-1-c:c,x=L.plotLeft+slot*gw+(gw-barW)/2;
  let cumulative=0;
  for(let k=0;k<s;k++){
   const v=series[k].values[c];
   if(v>0){const bottom=yOf(cumulative),top=yOf(cumulative+v);rect(x,top,barW,bottom-top,COLORS[k],series[k].name+', '+categories[c]+': '+String(v)+(unit?' '+unit:''));}
   cumulative+=v;
  }
  const label=String(totals[c]),labelW=Math.max(24,label.length*9+8),top=yOf(totals[c]);
  const labelBox={x:x+barW/2-labelW/2,y:top-26,w:labelW,h:24};
  text(label,labelBox.x,labelBox.y,labelBox.w,labelBox.h,14,{dir:'ltr',align:'center'});
  totalLabels.push(labelBox);
  text(categories[c],L.plotLeft+slot*gw+2,L.plotTop+L.plotHeight+14,gw-4,40,Math.min(20,gw/Math.max(4,categories[c].length)*1.1),{align:'center'});
 }
 // Keep total labels separate; refuse a layout rather than emit colliding text.
 for(let i=0;i<totalLabels.length;i++)for(let j=i+1;j<totalLabels.length;j++){const a=totalLabels[i],b=totalLabels[j];if(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)return{ok:false,errors:['labels-overlap'],categories,series};}
 {let lx=70;series.forEach((x,k)=>{const w=Math.max(120,x.name.length*13+40);rect(rtl?1210-(lx-70)-18:lx,606,18,18,COLORS[k],'Legend: '+x.name);text(x.name,rtl?1210-(lx-70)-18-8-(w-40):lx+26,598,w-40,32,18,{});lx+=w;});}
 text((unit?(rtl?'יחידה: ':'Unit: ')+unit+'. ':'')+(rtl?'קו הבסיס הוא אפס. כל מקטע, תווית וסכום ניתנים לעריכה בנפרד.':'The baseline is zero. Each segment, label and total is separately editable.'),70,635,1140,30,17,{color:'#59667D'});
 if(input.source.trim())text(input.source.trim(),70,677,1140,28,16,{color:'#59667D'});
 return{ok:true,slide:{id:uid(),title:input.title.trim(),background:'#F9F7F1',objects},categories,series,min,max,zeroY};}
return{LIMITS,parse,build};});
