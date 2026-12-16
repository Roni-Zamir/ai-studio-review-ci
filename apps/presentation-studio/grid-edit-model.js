/* Grow a cell grid the user has selected. No identity is inferred: the caller passes exactly the selected objects, and the grid must be a complete, exact lattice of
   equal rectangles, each holding exactly one text box, with nothing else selected. Anything else is refused. Appends one row (below) or one column (at the reading end);
   never moves, resizes or edits an existing object. Ordinary rect and text objects only, no schema change. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioGridEdit=api})(typeof globalThis==='object'?globalThis:this,function(){'use strict';
const MAX={rows:6,cols:5},W=1280,H=720,GAP=4;
const near=(a,b)=>Math.abs(a-b)<0.01;
function analyze(objs){
 const rects=objs.filter(o=>o&&o.type==='shape'&&o.shape==='rect'),texts=objs.filter(o=>o&&o.type==='text');
 if(rects.length+texts.length!==objs.length)return{ok:false,error:'not-grid'};
 if(objs.some(o=>o.rotation))return{ok:false,error:'not-grid'};
 if(rects.length<2||rects.length!==texts.length)return{ok:false,error:'not-grid'};
 const w=rects[0].w,h=rects[0].h;
 if(!rects.every(r=>near(r.w,w)&&near(r.h,h)&&!r.rotation))return{ok:false,error:'not-grid'};
 const uniq=(vals)=>{const out=[];for(const v of [...vals].sort((a,b)=>a-b))if(!out.some(u=>near(u,v)))out.push(v);return out};
 const xs=uniq(rects.map(r=>r.x)),ys=uniq(rects.map(r=>r.y));
 if(xs.length*ys.length!==rects.length||xs.length<1||ys.length<1)return{ok:false,error:'not-grid'};
 const px=xs.length>1?xs[1]-xs[0]:w+GAP,py=ys.length>1?ys[1]-ys[0]:h+GAP;
 if(!xs.every((x,i)=>near(x,xs[0]+i*px))||!ys.every((y,i)=>near(y,ys[0]+i*py)))return{ok:false,error:'not-grid'};
 if(px<w||py<h)return{ok:false,error:'not-grid'};  // overlapping cells
 const cell=new Map();
 for(const r of rects){const k=xs.findIndex(x=>near(x,r.x))+','+ys.findIndex(y=>near(y,r.y));if(cell.has(k))return{ok:false,error:'not-grid'};cell.set(k,{rect:r,text:null})}
 for(const t of texts){const hit=rects.filter(r=>t.x>=r.x-0.01&&t.y>=r.y-0.01&&t.x+t.w<=r.x+r.w+0.01&&t.y+t.h<=r.y+r.h+0.01);if(hit.length!==1)return{ok:false,error:'not-grid'};const k=xs.findIndex(x=>near(x,hit[0].x))+','+ys.findIndex(y=>near(y,hit[0].y));const c=cell.get(k);if(c.text)return{ok:false,error:'not-grid'};c.text=t}
 return{ok:true,xs,ys,px,py,w,h,cell};
}
function grow(objs,kind,opts){
 if(kind!=='row'&&kind!=='col')return{ok:false,error:'bad-kind'};
 const g=analyze(objs);if(!g.ok)return g;
 const rows=g.ys.length,cols=g.xs.length,rtl=!!opts.rtl,uid=opts.uid,placeholder=opts.placeholder;
 if(kind==='row'&&rows>=MAX.rows)return{ok:false,error:'max-rows'};
 if(kind==='col'&&cols>=MAX.cols)return{ok:false,error:'max-cols'};
 const out=[];let bounds;
 const mid=(o,ov)=>{const m=/^tbl1:([a-z0-9]{1,16}):(\d+):(\d+):([bt])$/.exec(typeof o.id==='string'?o.id:'');return m?'tbl1:'+m[1]+':'+(ov.r!==undefined?ov.r:m[2])+':'+(ov.c!==undefined?ov.c:m[3])+':'+m[4]:uid()};
 const clone=(o,dx,dy,extra={},ov={})=>({...JSON.parse(JSON.stringify(o)),id:mid(o,ov),x:o.x+dx,y:o.y+dy,...extra});
 if(kind==='row'){
  const last=rows-1,alt=rows>=3?rows-2:last;
  for(let c=0;c<cols;c++){const src=g.cell.get(c+','+last),fillSrc=g.cell.get(c+','+alt);
   out.push(clone(src.rect,0,g.py,{color:fillSrc.rect.color},{r:rows}));
   out.push(clone(src.text,0,g.py,{text:placeholder,paragraphs:undefined,bold:false,fontWeight:undefined,color:fillSrc.text.color,rich:undefined},{r:rows}))}
  bounds={l:g.xs[0],r:g.xs[cols-1]+g.w,t:g.ys[rows-1]+g.py,b:g.ys[rows-1]+g.py+g.h};
 }else{
  const last=rtl?0:cols-1,dx=rtl?-g.px:g.px;
  for(let r=0;r<rows;r++){const src=g.cell.get(last+','+r);
   out.push(clone(src.rect,dx,0,{},{c:cols}));
   out.push(clone(src.text,dx,0,{text:r===0?opts.headerPlaceholder(cols+1):placeholder,paragraphs:undefined,rich:undefined},{c:cols}))}
  bounds={l:(rtl?g.xs[0]-g.px:g.xs[cols-1]+g.px),r:(rtl?g.xs[0]-g.px:g.xs[cols-1]+g.px)+g.w,t:g.ys[0],b:g.ys[rows-1]+g.h};
 }
 if(bounds.l<0||bounds.t<0||bounds.r>(Number.isInteger(opts.canvasW)&&opts.canvasW>=640&&opts.canvasW<=W?opts.canvasW:W)||bounds.b>H)return{ok:false,error:'off-canvas'};
 for(const o of opts.others||[]){let x=o.x,y=o.y,w=o.w,h=o.h;if(o.rotation){const d=Math.hypot(w,h);x=o.x+w/2-d/2;y=o.y+h/2-d/2;w=d;h=d}  // rotated: conservative enclosing square
  if(x<bounds.r&&x+w>bounds.l&&y<bounds.b&&y+h>bounds.t)return{ok:false,error:'collides'}}
 out.forEach(o=>{if(o.type==='text'&&o.paragraphs===undefined)delete o.paragraphs;if(o.type==='text'){delete o.rich}});
 return{ok:true,added:out,rows:kind==='row'?rows+1:rows,cols:kind==='col'?cols+1:cols};
}
// K159: merge the selected cells (a complete rectangular block of the grid, 2 or more cells) into one. The anchor is the top cell at the reading start (leftmost, or rightmost when rtl);
// its box and text box stretch over the block (the text keeps its inset) and the other boxes and text boxes are removed. Text of the removed cells is appended (plain text joined by a line break,
// or paragraphs appended when every text box has them); a mix of plain and paragraph text is refused so nothing is dropped silently. Ordinary rect and text objects only, no schema change.
function merge(objs,opts){
 const g=analyze(objs);if(!g.ok)return g;
 const cols=g.xs.length,rows=g.ys.length;if(cols*rows<2)return{ok:false,error:'single-cell'};
 const rtl=!!(opts&&opts.rtl),ax=rtl?cols-1:0,anchor=g.cell.get(ax+',0');
 const all=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)all.push(g.cell.get(c+','+r));
 if(all.some(k=>!k.text))return{ok:false,error:'not-grid'};
 const others=all.filter(k=>k!==anchor),hasP=k=>Array.isArray(k.text.paragraphs)&&k.text.paragraphs.length>0;
 const filled=others.filter(k=>String(k.text.text||'').trim()!=='');
 const anyP=all.some(hasP),allP=all.every(hasP);
 if(filled.length&&anyP&&!allP)return{ok:false,error:'mixed-text'};
 const left=g.xs[0],top=g.ys[0],w=g.xs[cols-1]+g.w-left,h=g.ys[rows-1]+g.h-top;
 const rect={...anchor.rect,x:left,y:top,w,h};
 const t=anchor.text,insX=t.x-anchor.rect.x,insY=t.y-anchor.rect.y,insR=anchor.rect.w-insX-t.w,insB=anchor.rect.h-insY-t.h;
 const text={...t,x:left+insX,y:top+insY,w:w-insX-insR,h:h-insY-insB};
 if(filled.length){
  const order=[anchor,...filled];
  if(allP){const ps=[];for(const k of order){if(String(k.text.text||'').trim()==='')continue;ps.push(...JSON.parse(JSON.stringify(k.text.paragraphs)))}text.paragraphs=ps}
  text.text=order.map(k=>String(k.text.text||'')).filter(s=>s.trim()!=='').join('\n');
  delete text.rich;
 }
 const removed=others.flatMap(k=>[k.rect.id,k.text.id]);
 return{ok:true,rect,text,removed,cells:cols*rows};
}
// K118: pick the text boxes of a selected grid to align. scope: all, header (top row), body (rows below the top), first (reading-start column: leftmost, or rightmost when rtl).
const SCOPES=['all','header','body','first'];
function cellTexts(objs,scope,opts){
 if(!SCOPES.includes(scope))return{ok:false,error:'bad-scope'};
 const g=analyze(objs);if(!g.ok)return g;
 const rtl=!!(opts&&opts.rtl),firstX=rtl?g.xs.length-1:0,ids=[],rectIds=[];
 g.ys.forEach((_,r)=>g.xs.forEach((_,c)=>{
  const hit=scope==='all'||(scope==='header'&&r===0)||(scope==='body'&&r>0)||(scope==='first'&&c===firstX);
  const cell=g.cell.get(c+','+r);if(hit&&cell&&cell.text){ids.push(cell.text.id);rectIds.push(cell.rect.id)}}));
 return{ok:true,ids,rectIds};
}
// Totals row: sums each numeric column over the body rows. A cell that matches the editor's numeric pattern is summed,
// except a trailing % (a percent cell is never summed). The label column gets the label and is never summed. Plain-text
// cells contribute nothing. Ordinary rect and text objects only, no schema change.
const TOT_NUM=/^[+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)%?$/; // same contract as the editor's TABLE_NUM
const parseNum=s=>{const v=String(s??'').trim();if(!TOT_NUM.test(v)||v.endsWith('%'))return null;const n=Number(v.replace(/,/g,''));return Number.isFinite(n)?n:null};
const fmtSum=n=>{const r=Math.round(n*1e10)/1e10;return r.toLocaleString('en-US',{maximumFractionDigits:10})};
// matrix rows include the header at row 0; labelIdx is the label column (0 for pasted data). Returns the new row's texts.
function totalsRow(matrix,label,labelIdx){
 labelIdx=labelIdx||0;
 const cols=(matrix||[]).reduce((m,r)=>Math.max(m,Array.isArray(r)?r.length:0),0),out=new Array(cols).fill('');
 if(!cols||labelIdx<0||labelIdx>=cols)return out;
 out[labelIdx]=String(label||'Total');
 for(let c=0;c<cols;c++){if(c===labelIdx)continue;let sum=0,any=false;
  for(let r=1;r<matrix.length;r++){const n=parseNum(matrix[r]&&matrix[r][c]);if(n!==null){sum+=n;any=true}}
  if(any)out[c]=fmtSum(sum)}
 return out;
}
// Append a totals row below a selected grid: the body rows are read, never moved; the new row is bold on the body-row fill.
// Refuses a grid that already ends in a totals row (label match), a full grid, or a header-only grid.
function totals(objs,opts){
 const g=analyze(objs);if(!g.ok)return g;
 const rows=g.ys.length,cols=g.xs.length,rtl=!!(opts&&opts.rtl),uid=opts.uid;
 if(rows>=MAX.rows)return{ok:false,error:'max-rows'};
 if(rows<2)return{ok:false,error:'no-data'};
 const lc=rtl?cols-1:0,label=String((opts&&opts.label)||'Total');
 const labels=((opts&&opts.labels)||[label]).map(s=>String(s).trim().toLowerCase());
 const lcLast=g.cell.get(lc+','+(rows-1));
 if(lcLast&&lcLast.text&&labels.includes(String(lcLast.text.text||'').trim().toLowerCase()))return{ok:false,error:'has-totals'};
 const matrix=[];for(let r=0;r<rows;r++){const row=[];for(let c=0;c<cols;c++){const k=g.cell.get(c+','+r);row.push(k&&k.text?String(k.text.text??''):'')}matrix.push(row)}
 const values=totalsRow(matrix,label,lc);
 const mid=(o,ov)=>{const m=/^tbl1:([a-z0-9]{1,16}):(\d+):(\d+):([bt])$/.exec(typeof o.id==='string'?o.id:'');return m?'tbl1:'+m[1]+':'+(ov.r!==undefined?ov.r:m[2])+':'+(ov.c!==undefined?ov.c:m[3])+':'+m[4]:uid()};
 const clone=(o,dx,dy,extra={},ov={})=>({...JSON.parse(JSON.stringify(o)),id:mid(o,ov),x:o.x+dx,y:o.y+dy,...extra});
 const out=[];
 for(let c=0;c<cols;c++){const src=g.cell.get(c+','+(rows-1));
  out.push(clone(src.rect,0,g.py,{},{r:rows}));
  out.push(clone(src.text,0,g.py,{text:values[c],paragraphs:undefined,bold:true,fontWeight:undefined,...(TOT_NUM.test(values[c])?{align:'right',dir:'ltr'}:{})},{r:rows}))}
 const bounds={l:g.xs[0],r:g.xs[cols-1]+g.w,t:g.ys[rows-1]+g.py,b:g.ys[rows-1]+g.py+g.h};
 if(bounds.l<0||bounds.t<0||bounds.r>(Number.isInteger(opts.canvasW)&&opts.canvasW>=640&&opts.canvasW<=W?opts.canvasW:W)||bounds.b>H)return{ok:false,error:'off-canvas'};
 for(const o of opts.others||[]){let x=o.x,y=o.y,w=o.w,h=o.h;if(o.rotation){const d=Math.hypot(w,h);x=o.x+w/2-d/2;y=o.y+h/2-d/2;w=d;h=d}
  if(x<bounds.r&&x+w>bounds.l&&y<bounds.b&&y+h>bounds.t)return{ok:false,error:'collides'}}
 out.forEach(o=>{if(o.type==='text'&&o.paragraphs===undefined)delete o.paragraphs;if(o.type==='text'){delete o.rich}});
 return{ok:true,added:out,rows:rows+1,cols};
}
return{analyze,grow,merge,cellTexts,totals,totalsRow,MAX};
});
