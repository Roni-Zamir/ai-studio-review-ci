/* Data to native pie/donut wedges. Ordinary wedge and text objects: no chart object, no linked data, no storage or network, no schema change beyond the wedge fields (schema 8). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioPieChart=api})(typeof globalThis==='object'?globalThis:this,function(){'use strict';
const LIMITS={categories:6,label:40,title:60,source:100,unit:12,maxValue:1e9,minValue:1e-6,dataChars:5000,valueChars:8,minSliceDeg:3.6,centerX:640,centerY:390,radius:180,donutRatio:0.55};
const COLORS=['#5D54C8','#1F8A70','#C9822B'];
const CTRL=/[\u0000-\u001f\u007f]/;
const NUM=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function parse(input){const errors=[];if(!input||typeof input!=='object')return{ok:false,errors:['input-required']};
 for(const[k,max,required]of[['title',LIMITS.title,true],['source',LIMITS.source,false],['unit',LIMITS.unit,false]]){const v=input[k];if(typeof v!=='string'||(required&&!v.trim())||v.length>max||CTRL.test(v))errors.push(k+'-invalid');}
 if(!['he-IL','en-US'].includes(input.locale))errors.push('locale-invalid');
 if(input.kind!==undefined&&input.kind!=='pie'&&input.kind!=='donut')errors.push('kind-invalid');
 const categories=[],values=[],raws=[];
 if(typeof input.data!=='string'||input.data.length>LIMITS.dataChars)errors.push('data-invalid');
 else{const lines=input.data.replace(/\s+$/,'').split(/\r?\n/);
  if(lines.length<2||lines.length>LIMITS.categories)errors.push('row-count');
  else lines.forEach((line,r)=>{const f=line.split('\t'),row=r+1;
   if(f.length!==2){errors.push('row-'+row+'-columns');return}
   const label=f[0].trim();if(!label||label.length>LIMITS.label||CTRL.test(label))errors.push('row-'+row+'-label');
   categories.push(label);
   const raw=f[1].trim();
   if(!NUM.test(raw)){errors.push('row-'+row+'-number');return}
   const sig=raw.split(/e/i)[0].replace(/^[+-]/,'').replace('.','').replace(/^0+|0+$/g,'');if(sig.length>15)errors.push('row-'+row+'-precision');
   const value=Number(raw);
   if(!Number.isFinite(value)||Math.abs(value)>LIMITS.maxValue||(value!==0&&Math.abs(value)<LIMITS.minValue)){errors.push('row-'+row+'-range');return}
   if(value<0){errors.push('negative-values');return}
   const v=Object.is(value,-0)?0:value;
   if(String(v).length>LIMITS.valueChars)errors.push('row-'+row+'-label-too-wide');
   values.push(v);raws.push(raw);});
 }
 const total=values.reduce((a,b)=>a+b,0);
 if(!errors.length){const seen=new Set();for(const c of categories){if(seen.has(c)){errors.push('duplicate-labels');break}seen.add(c)}}
 if(!errors.length&&values.length){
  if(!values.some(v=>v>0))errors.push('all-zero');
  else if(values.some(v=>v>0&&v/total*360<LIMITS.minSliceDeg))errors.push('slice-too-small');
 }
 return{ok:!errors.length,errors,categories,values,raws};}
function build(input,{uid}){const p=parse(input);if(!p.ok)return p;
 const rtl=input.locale==='he-IL',donut=input.kind==='donut',objects=[],{categories,values,raws}=p;
 const total=values.reduce((a,b)=>a+b,0),unit=input.unit.trim(),L=LIMITS;
 const text=(value,x,y,w,h,size,extra={})=>objects.push({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color:'#19263D',fontFamily:'Arial',dir:rtl?'rtl':'ltr',align:rtl?'right':'left',...extra});
 text(input.title.trim(),70,48,1140,110,48,{bold:true});
 // First slice starts at the top and slices run clockwise in data order in both locales.
 let acc=0,overlap=false;const placed=[],hit=(p,q)=>p.x<q.x+q.w&&q.x<p.x+p.w&&p.y<q.y+q.h&&q.y<p.y+p.h;
 values.forEach((v,i)=>{
  if(v<=0)return;
  const a0=acc/total*360;acc+=v;const a1=i===values.length-1||values.slice(i+1).every(x=>x<=0)?360:acc/total*360;
  const w={id:uid(),type:'shape',shape:'wedge',x:L.centerX-L.radius,y:L.centerY-L.radius,w:L.radius*2,h:L.radius*2,color:COLORS[i%3],angleStart:Math.round(a0*100)/100,angleEnd:Math.round(a1*100)/100,name:categories[i]+': '+raws[i]+(unit?' '+unit:'')};
  if(donut)w.innerRatio=L.donutRatio;
  objects.push(w);
  const m=(a0+a1)/2,rad=m*Math.PI/180,lr=L.radius+28,lw=Math.max(40,raws[i].length*9+16);
  const box={x:L.centerX+lr*Math.sin(rad)-lw/2,y:L.centerY-lr*Math.cos(rad)-12,w:lw,h:24};
  if(placed.some(q=>hit(box,q))){overlap=true;return}
  placed.push(box);text(raws[i],box.x,box.y,box.w,24,14,{dir:'ltr',align:'center'});
 });
 if(overlap)return{ok:false,errors:['labels-overlap'],categories,values};
 // legend: category names with a colour swatch, bottom row (right to left in Hebrew decks)
 {const items=categories.map((c,i)=>({c,w:Math.max(80,c.length*14+44)}));const tw=items.reduce((a,b)=>a+b.w,0);let lx=rtl?1210:70;
  items.forEach((it,i)=>{const x=rtl?lx-it.w+26:lx;
   objects.push({id:uid(),type:'shape',shape:'rect',x,y:636,w:18,h:18,color:COLORS[i%3],radius:0,name:'Legend: '+it.c});
   text(it.c,rtl?x-(it.w-44)-8:x+26,628,it.w-44,32,18,{});
   lx=rtl?lx-it.w:lx+it.w;if(rtl&&i===items.length-1&&tw>1140)return;});}
 text((unit?(rtl?'יחידה: ':'Unit: ')+unit+'. ':'')+(rtl?(donut?'כל פלח טבעת וטקסט ניתנים לעריכה בנפרד.':'כל פלח וטקסט ניתנים לעריכה בנפרד.'):(donut?'Each ring segment and label is separately editable.':'Each slice and label is separately editable.')),70,664,1140,26,17,{color:'#59667D'});
 if(input.source.trim())text(input.source.trim(),70,692,1140,24,16,{color:'#59667D'});
 return{ok:true,slide:{id:uid(),title:input.title.trim(),background:'#F9F7F1',objects},categories,values,total};}
return{LIMITS,parse,build};});
