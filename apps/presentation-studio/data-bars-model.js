/* Data to native bar shapes. No chart object, linked data, storage or network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioDataBars=api})(typeof globalThis==='object'?globalThis:this,function(){'use strict';
const LIMITS={rows:10,label:40,title:60,source:100,unit:12,maxValue:1e9,minValue:1e-6,maxRatio:1e6,minNativeBar:1,plotWidth:610};
function parse(input){const errors=[];if(!input||typeof input!=='object')return{ok:false,errors:['input-required']};
 for(const[k,max,required]of[['title',60,true],['source',100,false],['unit',12,false]]){const v=input[k];if(typeof v!=='string'||(required&&!v.trim())||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))errors.push(k+'-invalid');}
 if(!['he-IL','en-US'].includes(input.locale))errors.push('locale-invalid');const rows=[];
 if(typeof input.data!=='string'||input.data.length>5000)errors.push('data-invalid');else{const lines=input.data.trim().split(/\r?\n/);if(lines.length<2||lines.length>10)errors.push('row-count');lines.forEach((line,i)=>{const fields=line.split('\t');if(fields.length!==2){errors.push('row-'+(i+1)+'-tab-required');return}const label=fields[0].trim(),raw=fields[1].trim();if(!label||label.length>40||/[\u0000-\u001f]/.test(label))errors.push('row-'+(i+1)+'-label');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)){errors.push('row-'+(i+1)+'-number');return}const sig=raw.split(/e/i)[0].replace(/^[+-]/,'').replace('.','').replace(/^0+|0+$/g,'');if(sig.length>15)errors.push('row-'+(i+1)+'-precision');const value=Number(raw);if(!Number.isFinite(value)||Math.abs(value)>1e9||(value!==0&&Math.abs(value)<1e-6))errors.push('row-'+(i+1)+'-range');rows.push({label,value:Object.is(value,-0)?0:value,raw});});}
 if(rows.length&&!rows.some(r=>r.value!==0))errors.push('all-zero');const abs=rows.map(r=>Math.abs(r.value)).filter(v=>v>0);if(abs.length&&Math.max(...abs)/Math.min(...abs)>1e6)errors.push('range-ratio');if(rows.length&&rows.every(r=>Number.isFinite(r.value))){const span=Math.max(0,...rows.map(r=>r.value))-Math.min(0,...rows.map(r=>r.value));if(span>0&&rows.some(r=>r.value!==0&&Math.abs(r.value)/span*LIMITS.plotWidth<LIMITS.minNativeBar))errors.push('bar-below-native-minimum');}return{ok:!errors.length,errors,rows};}
function build(input,{uid}){const p=parse(input);if(!p.ok)return p;const rtl=input.locale==='he-IL',objects=[];
 const text=(value,x,y,w,h,size,extra={})=>objects.push({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color:'#19263D',fontFamily:'Arial',dir:rtl?'rtl':'ltr',align:rtl?'right':'left',...extra});
 const shape=(x,y,w,h,color)=>{if(w<=0||h<=0)return;objects.push({id:uid(),type:'shape',shape:'rect',x,y,w,h,color,radius:0})};
 text(input.title.trim(),70,48,1140,110,48,{bold:true});const rows=p.rows,min=Math.min(0,...rows.map(r=>r.value)),max=Math.max(0,...rows.map(r=>r.value)),range=max-min,left=310,width=610,zero=left-min/range*width,top=195,rowH=Math.min(64,390/rows.length),barH=Math.min(32,rowH*.62),bottom=top+rows.length*rowH;
 shape(zero,top-12,2,bottom-top+24,'#6B768A');rows.forEach((r,i)=>{const y=top+i*rowH,edge=zero+r.value/range*width;text(r.label,65,y-3,225,rowH-2,Math.min(24,rowH*.58));shape(Math.min(zero,edge),y,Math.abs(edge-zero),barH,r.value<0?'#9B4A61':'#5D54C8');text(String(r.value)+(input.unit?' '+input.unit.trim():''),975,y-3,230,rowH-2,Math.min(24,rowH*.58),{dir:'ltr',align:'left'});});
 text(String(min),left-5,bottom+20,220,35,19,{dir:'ltr',align:'left'});text(String(max),left+width-210,bottom+20,220,35,19,{dir:'ltr',align:'right'});text(rtl?'אפס מסומן בקו האנכי. כל פס וטקסט ניתנים לעריכה בנפרד.':'Zero is the vertical line. Each bar and label is separately editable.',70,635,1140,30,17,{color:'#59667D'});if(input.source.trim())text(input.source.trim(),70,677,1140,28,16,{color:'#59667D'});
 return{ok:true,slide:{id:uid(),title:input.title.trim(),background:'#F9F7F1',objects},rows,min,max,zero};}

/* Share of total: one 100% strip of rect segments plus a legend. Width is exactly value/total*stripWidth, never clamped. Plain rect and text only. */
const SHARE={stripLeft:70,stripWidth:1140,stripTop:190,stripHeight:90,minSegment:1,colors:['#5D54C8','#1F8A70','#C9822B','#B23A5A','#2F6FA8','#6F7F17','#8A4FB3','#C05A2B','#3F7F8C','#6B768A']};
function percents(values){const total=values.reduce((a,b)=>a+b,0);const raw=values.map(v=>v/total*1000);const fl=raw.map(Math.floor);let left=1000-fl.reduce((a,b)=>a+b,0);const order=raw.map((r,i)=>[r-fl[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);for(const[,i]of order){if(left<=0)break;if(values[i]>0){fl[i]++;left--}}return fl.map(v=>v/10)}
function parseShare(input){const base=parse({...input,data:typeof input?.data==='string'?input.data:''});const errors=base.errors.filter(e=>!['range-ratio','bar-below-native-minimum','all-zero'].includes(e));const rows=base.rows||[];
 if(rows.some(r=>r.value<0))errors.push('negative');
 if(!errors.length&&rows.length){const total=rows.reduce((a,r)=>a+r.value,0);if(!Number.isFinite(total)||total<=0)errors.push('all-zero');else if(rows.some(r=>r.value>0&&r.value/total*SHARE.stripWidth<SHARE.minSegment))errors.push('share-below-native-minimum')}
 return{ok:!errors.length,errors,rows}}
function buildShare(input,{uid}){const p=parseShare(input);if(!p.ok)return p;const rtl=input.locale==='he-IL',objects=[];
 const text=(value,x,y,w,h,size,extra={})=>objects.push({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color:'#19263D',fontFamily:'Arial',dir:rtl?'rtl':'ltr',align:rtl?'right':'left',...extra});
 const rect=(x,y,w,h,color)=>objects.push({id:uid(),type:'shape',shape:'rect',x,y,w,h,color,radius:0});
 const rows=p.rows,total=rows.reduce((a,r)=>a+r.value,0),pct=percents(rows.map(r=>r.value)),S=SHARE;
 text(input.title.trim(),70,48,1140,110,48,{bold:true});
 let cum=0;const segs=[];rows.forEach((r,i)=>{const w=r.value/total*S.stripWidth;if(r.value>0){const x=rtl?S.stripLeft+S.stripWidth-cum-w:S.stripLeft+cum;rect(x,S.stripTop,w,S.stripHeight,S.colors[i]);segs.push({i,x,w})}cum+=w});
 const edgeL=rtl?'100%':'0%',edgeR=rtl?'0%':'100%';text(edgeL,S.stripLeft-5,S.stripTop+S.stripHeight+8,160,32,19,{dir:'ltr',align:'left',color:'#59667D'});text(edgeR,S.stripLeft+S.stripWidth-155,S.stripTop+S.stripHeight+8,160,32,19,{dir:'ltr',align:'right',color:'#59667D'});
 const perCol=Math.ceil(rows.length/2),rowH=Math.min(60,Math.floor(270/perCol)),top=340,colW=560,fs=rows.length>6?18:20;
 const unit=input.unit.trim()?' '+input.unit.trim():'';
 rows.forEach((r,i)=>{const col=Math.floor(i/perCol),k=i%perCol,y=top+k*rowH;const cx2=rtl?S.stripLeft+S.stripWidth-(col+1)*colW-col*20:S.stripLeft+col*(colW+20);
  const sw=24,swX=rtl?cx2+colW-sw:cx2,labelW=290,valW=colW-sw-12-labelW-8;
  rect(swX,y+4,sw,sw,S.colors[i]);
  const labelX=rtl?cx2+colW-sw-12-labelW:cx2+sw+12;text(r.label,labelX,y-2,labelW,rowH-2,fs);
  const valX=rtl?cx2:cx2+sw+12+labelW+8;text(String(r.value)+unit+' · '+pct[i].toFixed(1)+'%',valX,y-2,valW,rowH-2,fs,{dir:'ltr',align:rtl?'left':'right'})});
 text(rtl?'רוחב כל קטע יחסי לערך שלו. האחוזים מעוגלים לספרה אחת וסכומם 100.0. כל קטע וטקסט ניתנים לעריכה.':'Widths are proportional to values. Percentages are rounded to one decimal and sum to 100.0. Every segment and label is editable.',70,625,1140,46,17,{color:'#59667D'});if(input.source.trim())text(input.source.trim(),70,677,1140,28,16,{color:'#59667D'});
 return{ok:true,slide:{id:uid(),title:input.title.trim(),background:'#F9F7F1',objects},rows,total,percents:pct,segments:segs};}

return{LIMITS,SHARE,parse,build,parseShare,buildShare,percents};});
