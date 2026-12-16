/* Data to native column shapes (grouped columns, 1 to 3 series). Ordinary text and rect objects: no chart object, no linked data, no storage or network, no schema change. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioColumnChart=api})(typeof globalThis==='object'?globalThis:this,function(){'use strict';
const LIMITS={categories:6,series:3,label:40,seriesName:24,title:60,source:100,unit:12,maxValue:1e9,minValue:1e-6,maxRatio:1e6,minNativeBar:1,plotLeft:150,plotWidth:1060,plotTop:200,plotHeight:320,dataChars:5000,valueChars:8};
const COLORS=['#5D54C8','#1F8A70','#C9822B'];
const CTRL=/[\u0000-\u001f\u007f]/;
const NUM=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function parse(input){const errors=[];if(!input||typeof input!=='object')return{ok:false,errors:['input-required']};
 for(const[k,max,required]of[['title',LIMITS.title,true],['source',LIMITS.source,false],['unit',LIMITS.unit,false]]){const v=input[k];if(typeof v!=='string'||(required&&!v.trim())||v.length>max||CTRL.test(v))errors.push(k+'-invalid');}
 if(!['he-IL','en-US'].includes(input.locale))errors.push('locale-invalid');
 if(input.kind!==undefined&&input.kind!=='columns'&&input.kind!=='lines')errors.push('kind-invalid');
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
    if(String(v).length>LIMITS.valueChars)errors.push('row-'+row+'-label-too-wide');
    if(series[i]){series[i].values.push(v);series[i].raw.push(raw)}});});
 }
 const all=series.flatMap(s=>s.values);
 if(!errors.length&&all.length){
  if(!all.some(v=>v!==0))errors.push('all-zero');
  const abs=all.map(Math.abs).filter(v=>v>0);if(abs.length&&Math.max(...abs)/Math.min(...abs)>LIMITS.maxRatio)errors.push('range-ratio');
  const span=Math.max(0,...all)-Math.min(0,...all);
  if(span>0&&all.some(v=>v!==0&&Math.abs(v)/span*LIMITS.plotHeight<LIMITS.minNativeBar))errors.push('bar-below-native-minimum');
 }
 return{ok:!errors.length,errors,categories,series};}
function build(input,{uid}){const p=parse(input);if(!p.ok)return p;
 const rtl=input.locale==='he-IL',objects=[],{categories,series}=p,n=categories.length,s=series.length;
 const text=(value,x,y,w,h,size,extra={})=>objects.push({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color:'#19263D',fontFamily:'Arial',dir:rtl?'rtl':'ltr',align:rtl?'right':'left',...extra});
 const rect=(x,y,w,h,color,name)=>{if(w<=0||h<=0)return;objects.push({id:uid(),type:'shape',shape:'rect',x,y,w,h,color,radius:0,name})};
 const L=LIMITS,unit=input.unit.trim();
 text(input.title.trim(),70,48,1140,110,48,{bold:true});
 const all=series.flatMap(x=>x.values),min=Math.min(0,...all),max=Math.max(0,...all),range=max-min;
 const zeroY=L.plotTop+max/range*L.plotHeight;               // y of value 0
 const yOf=v=>L.plotTop+(max-v)/range*L.plotHeight;
 const gw=L.plotWidth/n,gap=4,barW=Math.min(56,(gw*.84-gap*(s-1))/s),groupW=barW*s+gap*(s-1);
 // value axis labels: max, zero, min (distinct only). Left of the plot, left-to-right numerals in both locales.
 const ticks=[...new Set([max,0,min])];
 ticks.forEach(t=>text(String(t),20,yOf(t)-14,L.plotLeft-30,28,18,{dir:'ltr',align:'right',color:'#59667D'}));
 rect(L.plotLeft,zeroY-1,L.plotWidth,2,'#6B768A','Zero line');
 if(input.kind==='lines'){
  const px=c=>L.plotLeft+(rtl?n-1-c:c)*gw+gw/2,SEG=4,MK=12;
  for(let k=0;k<s;k++){
   for(let c=0;c<n-1;c++){const x1=px(c),y1=yOf(series[k].values[c]),x2=px(c+1),y2=yOf(series[k].values[c+1]),dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy),mx=(x1+x2)/2,my=(y1+y2)/2;
    let ang=Math.atan2(dy,dx)*180/Math.PI;ang=Math.round((((ang%360)+360)%360)*1000)/1000%360;
    objects.push({id:uid(),type:'shape',shape:'rect',x:mx-len/2,y:my-SEG/2,w:len,h:SEG,color:COLORS[k],radius:0,rotation:ang,name:series[k].name+', '+categories[c]+' to '+categories[c+1]});}
   for(let c=0;c<n;c++){const v=series[k].values[c];rect(px(c)-MK/2,yOf(v)-MK/2,MK,MK,COLORS[k],series[k].name+', '+categories[c]+': '+String(v)+(unit?' '+unit:''));}
  }
  for(let c=0;c<n;c++){
   // Labels sit on their own marker. Within one category, try above, below, then two steps away; refuse if none is clear.
   const placed=[],hit=(p,q)=>p.x<q.x+q.w&&q.x<p.x+p.w&&p.y<q.y+q.h&&q.y<p.y+p.h;
   const markers=series.map(x=>({x:px(c)-MK/2,y:yOf(x.values[c])-MK/2,w:MK,h:MK}));
   const order=series.map((_,k)=>k).sort((p,q)=>series[q].values[c]-series[p].values[c]);
   for(const k of order){const v=series[k].values[c],my=yOf(v),w=Math.max(24,String(v).length*9+8);
    const tries=v>=0?[-34,10,-60,36,-86,62]:[10,-34,36,-60,62,-86];let box=null;
    for(const dy of tries){const t={x:px(c)-w/2,y:my+dy,w,h:24};if(t.y<L.plotTop-40||t.y+t.h>L.plotTop+L.plotHeight+34)continue;if(placed.some(q=>hit(t,q))||markers.some(q=>hit(t,q)))continue;box=t;break}
    if(!box)return{ok:false,errors:['labels-overlap'],categories,series};
    placed.push(box);text(String(v),box.x,box.y,box.w,24,14,{dir:'ltr',align:'center'});}
   text(categories[c],L.plotLeft+(rtl?n-1-c:c)*gw+2,L.plotTop+L.plotHeight+(min<0?34:14),gw-4,40,Math.min(20,gw/Math.max(4,categories[c].length)*1.1),{align:'center'});
  }
 } else
 for(let c=0;c<n;c++){
  const slot=rtl?n-1-c:c,gx=L.plotLeft+slot*gw+(gw-groupW)/2;
  for(let k=0;k<s;k++){const v=series[k].values[c],x=gx+k*(barW+gap),h=Math.abs(v)/range*L.plotHeight,top=v>=0?zeroY-h:zeroY;
   rect(x,top,barW,h,COLORS[k],series[k].name+', '+categories[c]+': '+String(v)+(unit?' '+unit:''));
   const ly=v>=0?top-26:top+h+2;
   text(String(v),x-6,ly,barW+12,24,14,{dir:'ltr',align:'center'});}
  text(categories[c],L.plotLeft+slot*gw+2,L.plotTop+L.plotHeight+(min<0?34:14),gw-4,40,Math.min(20,gw/Math.max(4,categories[c].length)*1.1),{align:'center'});
 }
 // legend: series names with a colour swatch
 {let lx=70;series.forEach((x,k)=>{const w=Math.max(120,x.name.length*13+40);rect(rtl?1210-(lx-70)-18:lx,606,18,18,COLORS[k],'Legend: '+x.name);text(x.name,rtl?1210-(lx-70)-18-8-(w-40):lx+26,598,w-40,32,18,{});lx+=w;});}
 text((unit?(rtl?'יחידה: ':'Unit: ')+unit+'. ':'')+(rtl?(input.kind==='lines'?'הקו האופקי הוא אפס. כל קטע, נקודה וטקסט ניתנים לעריכה בנפרד.':'הקו האופקי הוא אפס. כל עמודה וטקסט ניתנים לעריכה בנפרד.'):(input.kind==='lines'?'The horizontal line is zero. Each line segment, point and label is separately editable.':'The horizontal line is zero. Each column and label is separately editable.')),70,635,1140,30,17,{color:'#59667D'});
 if(input.source.trim())text(input.source.trim(),70,677,1140,28,16,{color:'#59667D'});
 return{ok:true,slide:{id:uid(),title:input.title.trim(),background:'#F9F7F1',objects},categories,series,min,max,zeroY};}
return{LIMITS,parse,build};});
