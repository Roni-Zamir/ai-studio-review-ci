/* Presentation Studio PPTX import mapper: serialized renderer model (text DTO v1e + fill DTO v1) -> in-memory PS draft + per-object ledger.
   Pure function, writes nothing. The verdict is ALWAYS INCOMPLETE: unsupported content and unresolved styles stay in the ledger. Source: apps experiment map.mjs v1f. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioPptxMap = api;
})(typeof self !== 'undefined' ? self : this, function () {
// Experiment v1: serialized renderer model (text DTO v1 + fill DTO v1) -> in-memory PS draft + per-object ledger.
// Writes nothing to any project. Supported backgrounds, themes and plain notes are read.
// Unresolved style inheritance and unsupported objects prevent a complete-fidelity verdict.
const ALIGN={l:'left',r:'right',ctr:'center'};
// FALLBACK only: used when the file states no direction/alignment. First strong letter decides (digits, punctuation, empty text have none: ltr).
const effDir=p=>p.rtl!==undefined?(p.rtl?'rtl':'ltr'):scriptDir((p.runs||[]).map(r=>r.text||'').join(''));
// Resolve only the additive, source-labelled paragraph subset. Each property inherits independently.
const resolvedParagraphs=(tb,documentDefaults)=>tb.paragraphs.map(p=>{
  const level=Number.isInteger(p.level)&&p.level>=0&&p.level<=8?p.level+1:1;
  const c={...(tb.inheritCandidates||{}),documentDefaults};const chain=['own','layout','master','masterTxStyle','documentDefaults'].map(k=>{const v=(c[k]||[]).find(v=>v.level===level);return v?{...v,_source:k}:null}).filter(Boolean);
  const out={...p};const provenance=[];
  for(const k of ['algn','rtl'])if(out[k]===undefined){const v=chain.find(v=>v[k]!==undefined);if(v){out[k]=v[k];provenance.push(k+' from '+v._source+' level '+level)}}
  const sizeSource=chain.find(v=>v.sizeHundredthsPt!==undefined);
  const size=p.defaultSizeHundredthsPt!==undefined?p.defaultSizeHundredthsPt:(sizeSource||{}).sizeHundredthsPt;
  out.runs=p.runs.map(r=>{const merged={};const d=p.defaultRun||{};const ru=Array.isArray(r.unresolved)?r.unresolved:[];
    // Attribute families: an explicit run value (or an unrecognised run value) replaces the WHOLE family of the paragraph default, including its degraded flag and its unresolved marker; an unoverridden default family is kept, invalid ones included.
    const FAM=Object.assign(Object.create(null),{b:['bold'],i:['italic'],sz:['sizeHundredthsPt'],u:['underline','underlineDegraded'],strike:['strike','strikeDegraded']});
    const own=a=>typeof a==='string'&&FAM[a]!==undefined;const overridden=a=>own(a)&&(ru.includes(a)||FAM[a].some(k=>r[k]!==undefined));
    for(const k of ['bold','italic','latin','ea','cs','color','sizeHundredthsPt','underline','underlineDegraded','strike','strikeDegraded','hyperlinkPresent'])if(d[k]!==undefined){const a=Object.keys(FAM).find(x=>FAM[x].includes(k));if(!a||!overridden(a))merged[k]=d[k]}
    for(const k of Object.keys(r))if(r[k]!==undefined&&k!=='unresolved')merged[k]=r[k];
    const du=(Array.isArray(d.unresolved)?d.unresolved:[]).filter(a=>typeof a==='string'&&!overridden(a));const un=[...new Set([...du,...ru.filter(a=>typeof a==='string')])];if(un.length)merged.unresolved=un;
    if(merged.sizeHundredthsPt===undefined&&size!==undefined)merged.sizeHundredthsPt=size;return merged});
  if(p.defaultRun)provenance.push('paragraph default run subset (explicit run values win)');
  if(size!==undefined&&p.runs.some(r=>r.sizeHundredthsPt===undefined))provenance.push('font size from '+(p.defaultSizeHundredthsPt!==undefined?'paragraph default':sizeSource._source+' level '+level));
  out._resolved=provenance;return out;
});
const scriptDir=t=>{const m=String(t||'').match(/\p{L}/u);return m&&/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(m[0])?'rtl':'ltr'};
const FONTS=['Arial','Aptos','Calibri','David','Tahoma','Segoe UI'];  // copied from PS richtext.js FONTS at f82b98c
// OOXML lumMod/lumOff on an srgb colour via HSL (line bars only). Any other modifier: null (unmapped, disclosed).
const modHex=(base,c)=>{if(!c||!c.mods||!c.mods.length||typeof base!=='string')return null;const b6=base.replace(/^#/,'');if(!/^[0-9A-Fa-f]{6}$/.test(b6))return null;
  const ops=[];for(const m of c.mods){if(typeof m.val!=='string'||!/^-?\d{1,12}$/.test(m.val))return null;const v=Number(m.val);if(!Number.isSafeInteger(v)||v<-2147483648||v>2147483647)return null;if(m.name!=='lumMod'&&m.name!=='lumOff')return null;if(m.name==='lumMod'&&v<0)return null;ops.push([m.name,v/100000])}
  const r=parseInt(b6.slice(0,2),16)/255,g=parseInt(b6.slice(2,4),16)/255,b=parseInt(b6.slice(4,6),16)/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let l=(mx+mn)/2,h=0,sa=0;
  if(d){sa=d/(1-Math.abs(2*l-1));h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}
  for(const [k,v] of ops){l=Math.min(1,Math.max(0,k==='lumMod'?l*v:l+v))}
  const C=(1-Math.abs(2*l-1))*sa,X=C*(1-Math.abs((h/60)%2-1)),M=l-C/2;
  const [r1,g1,b1]=h<60?[C,X,0]:h<120?[X,C,0]:h<180?[0,C,X]:h<240?[0,X,C]:h<300?[X,0,C]:[C,0,X];
  return '#'+[r1,g1,b1].map(v=>Math.round((v+M)*255).toString(16).padStart(2,'0')).join('').toUpperCase()};
const hex=c=>c&&c.kind==='srgb'&&!(c.mods&&c.mods.length)&&/^[0-9A-Fa-f]{6}$/.test(c.val)?'#'+c.val.toUpperCase():null;
function allIds(n){return [n.id,...((n.children||[]).flatMap(allIds))]}
// Run the REAL PS richtext normalize over each mapped text object and ledger every semantic difference (no weakening, no silent clamp).
function checkWithRich(m,Rich){
  const diffs=[];
  m.draft.slides.forEach((sl,si)=>sl.objects.forEach(o=>{if(o.type!=='text')return;
    const w=[];const out=Rich.normalize(o.paragraphs,w);
    const plain=Rich.plainText(out);const src=o.paragraphs.map(p=>p.runs.map(r=>r.text).join('')).join('\n');
    const norm=t=>t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/\r\n|\r/g,'\n');
    if(plain!==norm(src))diffs.push({slide:si,id:o.id,kind:'text-changed',detail:'source '+src.length+' chars, PS '+plain.length});
    w.forEach(x=>diffs.push({slide:si,id:o.id,kind:'ps-warning',detail:x}));
    o.paragraphs.forEach((p,i)=>{const q=out[i];if(!q)return;p.runs.forEach(r=>{if(r.fontSize!==undefined){const c=Math.round(Math.min(120,Math.max(12,r.fontSize))*10)/10;if(c!==r.fontSize)diffs.push({slide:si,id:o.id,kind:'font-clamped',detail:r.fontSize+' -> '+c})}});
      if(p.align&&q.align!==p.align)diffs.push({slide:si,id:o.id,kind:'align-lost',detail:'paragraph '+i});if(p.dir&&q.dir!==p.dir)diffs.push({slide:si,id:o.id,kind:'dir-lost',detail:'paragraph '+i});
      if(q.runs.length<p.runs.length)diffs.push({slide:si,id:o.id,kind:'runs-merged',detail:'paragraph '+i+': '+p.runs.length+' -> '+q.runs.length+' (identical neighbouring styles)'})});
    if(out.length!==o.paragraphs.length)diffs.push({slide:si,id:o.id,kind:'paragraph-count',detail:o.paragraphs.length+' -> '+out.length});
  }));
  return diffs;
}
// media: { partPath: 'data:image/(png|jpeg|webp);base64,...' } for pictures the runner could read; mediaSkipped: { partPath: reason } for the ones it would not.
// K189: the PPTX carries no deck language the importer reads, so the draft said "unknown" and the app fell back to Hebrew:
// an imported English deck got right-to-left text added later. Count letters in the imported text instead. Hebrew letters at
// least as many as Latin letters means he-IL, more Latin than Hebrew means en-US, no Hebrew or Latin letters at all stays
// "unknown" (nothing to go on, same fallback as before). Only text the importer itself produced is read; nothing is guessed from names.
function inferLocale(slides){
  let he=0,la=0;
  const count=t=>{if(typeof t!=='string')return;for(const ch of t.slice(0,20000)){if(/[\u0590-\u05FF]/.test(ch))he++;else if(/\p{Script=Latin}/u.test(ch)&&/\p{L}/u.test(ch))la++}};
  for(const sl of Array.isArray(slides)?slides:[])for(const o of Array.isArray(sl&&sl.objects)?sl.objects:[]){
    if(!o||typeof o!=='object')continue;
    if(Array.isArray(o.paragraphs)){for(const pa of o.paragraphs)for(const r of Array.isArray(pa&&pa.runs)?pa.runs:[])count(r&&r.text)}
    else count(o.text);
  }
  return he===0&&la===0?null:he>=la?'he-IL':'en-US';
}
// PM-18c: same cleaning as the editor alt field (controls to spaces, bidi controls and lone surrogates removed, 300 code units), plus: a bare image file name is not alt text.
function cleanImportedAlt(v){
  if(typeof v!=='string')return '';
  let c=v.replace(/[\u0000-\u001f\u007f-\u009f]+/g,' ').replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g,'');
  c=c.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,'');
  if(c.length>300){c=c.slice(0,300);if(/[\uD800-\uDBFF]$/.test(c))c=c.slice(0,-1)}
  c=c.trim();
  if(!c||/^[^\s\\/]+\.(png|jpe?g|gif|webp|bmp|tiff?|svg|emf|wmf)$/i.test(c))return '';
  return c;
}
function mapDraft(ser,media,mediaSkipped,layoutOptions){
  media=media&&typeof media==='object'?media:{};mediaSkipped=mediaSkipped&&typeof mediaSkipped==='object'?mediaSkipped:{};
  const ledger=[];const slides=[];const docNotes=[];
  // Finite expansion bound: template nodes are cloned into every slide that uses them. Count the expansion before composing;
  // over the cap the templates of the over-budget slides are refused (ledgered), slide content still maps.
  const MAX_EXPANDED=20000;
  const countNodes=ns=>{let c=0;const rec=n=>{c+=n.nodeType==='table'?(n.rows||[]).reduce((a,r)=>a+2*(r.cells||[]).length,0):2;(n.children||[]).forEach(rec)};(ns||[]).forEach(rec);return c};
  const layouts0=new Map((ser.layouts||[]).map(l=>[l.path,l])),masters0=new Map((ser.masters||[]).map(m=>[m.path,m]));
  const expandedTotal=(ser.slides||[]).reduce((acc,sl)=>{
    const lay=sl.layoutPath?layouts0.get(sl.layoutPath):null,mas=sl.masterPath?masters0.get(sl.masterPath):null;
    let t=countNodes(sl.nodes);
    if(sl.showMasterSp!==false){if(lay)t+=countNodes(lay.nodes);if(mas&&(!lay||lay.showMasterSp!==false))t+=countNodes(mas.nodes)}
    return acc+t},0);
  const compositionCapped=expandedTotal>MAX_EXPANDED;
  if(compositionCapped)docNotes.push('template composition skipped: expanded object count '+expandedTotal+' exceeds the '+MAX_EXPANDED+' safety cap; slide content is still imported, master/layout shapes are refused');
  const sx=1280/ser.width,sy=720/ser.height;const s=Math.min(sx,sy);
  const offX=(1280-ser.width*s)/2,offY=(720-ser.height*s)/2;
  if(Math.abs(sx-sy)>1e-3)docNotes.push('source aspect '+ser.width+'x'+ser.height+' differs from 16:9: uniform scale '+s.toFixed(4)+', centred, canvas not filled');
  const r2=v=>Math.round(v*100)/100;
  // roundRect radius from the parser's per-slide shapeAdjusts (runner-src extractShapeAdjusts). Only a plain adj 0..50000 (explicit or spec default) is applied; anything else stays a disclosed loss.
  // Replace the text box o (rotated by rot degrees about its centre, clockwise, same convention as the group-rotation composition above)
  // by an inner box whose local offsets are (l,t,r,b) from the old edges. The new centre is the old centre plus R(rot)*(local centre shift), so the
  // text keeps the pivot and position it has in the rotated frame.
  const innerBox=(o,l,t,r,b,rot)=>{const w=o.w-l-r,h=o.h-t-b,dx=(l-r)/2,dy=(t-b)/2,a=(rot%360)*Math.PI/180,c=Math.cos(a),si=Math.sin(a);
    const cx=o.x+o.w/2+dx*c-dy*si,cy=o.y+o.h/2+dx*si+dy*c;o.x=r2(cx-w/2);o.y=r2(cy-h/2);o.w=r2(w);o.h=r2(h)};
  const roundRadius=(si,n,w,h)=>{const e=ser.shapeAdjusts&&ser.shapeAdjusts[si]&&ser.shapeAdjusts[si][n.id];if(!e||typeof e.adj!=='number'||!Number.isInteger(e.adj)||e.adj<0||e.adj>50000)return null;const r=r2(Math.min(250,e.adj/100000*Math.min(w,h)));return{radius:r,note:'corner radius from adj '+e.adj+' ('+e.source+') = '+r+'px'}};
  const L=(slide,n,result,dropped,why)=>ledger.push({slide,id:n.id,name:n.name,kind:n.nodeType,result,dropped:dropped||[],why:why||''});
  if(ser.fillDtoVersion===undefined)docNotes.push('fill DTO absent in this serialization: fills/lines unresolved');
  if(ser.runFormatDtoVersion===1)docNotes.push('run underline/strike/hyperlink are read as written on each run and its paragraph default only: values inherited from layout, master or theme text styles are not resolved');else docNotes.push('run underline/strike/hyperlink not provided by this serialization: unresolved');
  // Theme/background extras from the runner's bounded extraction (host-validated). OOXML default colour map; the master's own clrMap wins when read.
  const DEFAULT_CLRMAP={bg1:'lt1',tx1:'dk1',bg2:'lt2',tx2:'dk2',accent1:'accent1',accent2:'accent2',accent3:'accent3',accent4:'accent4',accent5:'accent5',accent6:'accent6',hlink:'hlink',folHlink:'folHlink'};
  const themeFor=sl=>ser.themes&&sl.masterPath?ser.themes[sl.masterPath]:null;
  const resolveScheme=(sl,name)=>{const t=themeFor(sl);if(!t||!t.theme||!t.theme.colors)return null;const slot=(t.clrMap||DEFAULT_CLRMAP)[name]||name;return t.theme.colors[slot]||null};
  // Solid shape colours: unmodified srgb/scheme, or srgb/scheme with lumMod/lumOff only (1..4 entries, source order via modHex).
  const resolveShapeColor=(sl,c)=>{const bare=hex(c);if(bare)return bare;if(c&&c.kind==='scheme'&&!(c.mods&&c.mods.length))return resolveScheme(sl,c.val);if(!c||!c.mods||!c.mods.length)return null;if(c.kind!=='srgb'&&c.kind!=='scheme')return null;if(c.mods.length>4)return null;for(const m of c.mods){if(!m||m.name!=='lumMod'&&m.name!=='lumOff')return null}const base=c.kind==='srgb'?c.val:resolveScheme(sl,c.val);if(!base)return null;const b6=String(base).replace(/^#/,'');if(!/^[0-9A-Fa-f]{6}$/.test(b6))return null;return modHex('#'+b6.toUpperCase(),c)};
  // Morph pairing names (P2): PowerPoint pairs morph objects across two slides by an identical "!!name"
  // on the shapes. A well-formed name becomes the object's continuity key, so a Studio export -> import
  // round trip keeps Present morphs working. Only the pairing is carried; the morph transition's own
  // settings (kind, duration) are not. A malformed key is dropped and counted, never guessed.
  const CONT_NAME=/^!!([A-Za-z0-9_-]{1,40})$/;
  let morphCarried=0,morphDropped=0;
  const contOf=(n)=>{const m=CONT_NAME.exec(n&&typeof n.name==='string'?n.name:'');if(!m){if(n&&typeof n.name==='string'&&n.name.startsWith('!!'))morphDropped++;return null}morphCarried++;return m[1]};
  const resolveThemeFont=(sl,f)=>{const t=themeFor(sl);if(!t||!t.theme)return null;const m=String(f);if(m.startsWith('+mj'))return t.theme.majorFont;if(m.startsWith('+mn'))return t.theme.minorFont;return null};
  ser.slides.forEach((sl,si)=>{const objects=[];
    // Group flattening: PS has no group type, so the CHILDREN are kept as ordinary objects and the grouping itself is recorded as lost.
    // A rotated group turns each child about the group's centre (innermost group first). A flipped group is refused whole (flipping children is not carried).
    const place=(n,anc)=>{
      let cx=n.position.x+n.size.w/2,cy=n.position.y+n.size.h/2,rot=n.rotation||0;
      for(let i=anc.length-1;i>=0;i--){const g=anc[i];const gr=(g.rotation||0)*Math.PI/180;
        if(gr){const gx=g.position.x+g.size.w/2,gy=g.position.y+g.size.h/2,dx=cx-gx,dy=cy-gy;cx=gx+dx*Math.cos(gr)-dy*Math.sin(gr);cy=gy+dx*Math.sin(gr)+dy*Math.cos(gr);rot+=g.rotation}}
      rot=((rot%360)+360)%360;
      return {...n,position:{x:cx-n.size.w/2,y:cy-n.size.h/2},rotation:Math.round(rot*1000)/1000};
    };
    const walk=(n0,anc=[])=>{
      const n=anc.length?place(n0,anc):n0;
      if(n.hidden){L(si,n,'refused',[],'hidden object'+(n.nodeType==='group'?'; children not imported; child ids: '+(allIds(n).slice(1).join(',')||'none'):''));return}
      if(n.nodeType==='group'){
        if(n.flipH||n.flipV){L(si,n,'refused',[],'flipped group: flipping children is not carried; child ids: '+(allIds(n).slice(1).join(',')||'none'));return}
        const ch=n.children||[],chn=ch.map(c=>String(c.name||c.id)),chs=chn.slice(0,4);
        L(si,n,'transformed',['grouping (PS has no group type; children are separate objects)'],ch.length+' child object(s) imported'+(chs.length?' ('+chs.join(', ')+(chn.length>chs.length?', +'+(chn.length-chs.length)+' more':'')+')':'')+(n.rotation?'; group rotation '+n.rotation+' applied to each child about the group centre':''));
        (n.children||[]).forEach(c=>walk(c,[...anc,n]));return}
      if(n.nodeType==='table'){
        if(n.rotation||n.flipH||n.flipV){L(si,n,'refused',[],'rotated or flipped table (including inherited group rotation): cell geometry is not lowered');return}
        const cols=(n.columns||[]).filter(v=>typeof v==='number'&&v>0),rowsAll=n.rows||[];
        // Rows stated as height 0 are auto-height in the file (PptxGenJS and similar writers). The frame height is the only size evidence: the unclaimed part is shared evenly among auto rows. No usable frame height -> the table is refused (table only), never guessed.
        const autoIdx=rowsAll.map((r,i)=>r&&r.height===0&&Array.isArray(r.cells)?i:-1).filter(i=>i>=0);let autoWhy=null;let rowsEff=rowsAll;
        if(autoIdx.length){const fh=n.size&&n.size.h,expl=rowsAll.reduce((a,r)=>a+(r&&typeof r.height==='number'&&r.height>0?r.height:0),0),share=typeof fh==='number'&&fh>expl?(fh-expl)/autoIdx.length:0;
          if(share>0){rowsEff=rowsAll.map((r,i)=>autoIdx.includes(i)?{...r,height:share}:r);autoWhy=autoIdx.length+' table row(s) have automatic height in the file: height set from the table frame ('+r2(share*s)+' px each on the canvas), not measured from the text'}
          else{L(si,n,'refused',[],'table rows have automatic height and the table frame gives no usable height');return}}
        const rowsT=rowsEff.filter(r=>r&&typeof r.height==='number'&&r.height>0&&Array.isArray(r.cells));
        if(!cols.length||!rowsT.length){L(si,n,'refused',[],'table without a usable grid');return}
        const grid=[],cells=[];
        // Explicit srgb cell fills from the runner's tableFills (runner-src extractTableFills). Used only when the parser grid and the XML grid agree exactly in row and cell counts.
        const tf=ser.tableFills&&ser.tableFills[si]&&ser.tableFills[si][n.id];
        let fillWhy=null;
        if(!tf)fillWhy='cell fills not read for this table';
        else if(tf.unsupported)fillWhy=tf.unsupported;
        else if(rowsT.length!==(n.rows||[]).length||tf.rows!==rowsT.length||rowsT.some((r,i)=>tf['n'+i]!==r.cells.length))fillWhy='XML table grid does not match the parser grid';
        else if(cols.length!==(n.columns||[]).length||cols.length!==(tf.colsW||[]).length)fillWhy='tblGrid column count does not match the parser columns';
        else{
          const sc=cols.reduce((x,y)=>x+y,0),sx=tf.colsW.reduce((x,y)=>x+y,0);
          if(cols.some((w,i)=>Math.abs(w/sc-tf.colsW[i]/sx)>0.005))fillWhy='tblGrid column widths do not match the parser columns';
          else rowsT.forEach((r,ri)=>r.cells.forEach((cell,ti)=>{if(fillWhy)return;const k=ri+','+ti;if(tf.cont[k])return;const sp=tf.span[k];if(!sp||sp[0]!==(cell.gridSpan>1?cell.gridSpan:1)||sp[1]!==(cell.rowSpan>1?cell.rowSpan:1))fillWhy='cell '+k+' span differs between the XML and the parser'}));
        }
        const fillStat={applied:0,none:0,unsupported:0,absent:0,scheme:0};let mergedCont=0;
        rowsT.forEach((row,ri)=>{let ci=0;grid[ri]=grid[ri]||[];
          row.cells.forEach((cell,ti)=>{
            if(!fillWhy&&tf.cont[ri+','+ti]){if(grid[ri][ci])ci++;mergedCont++;return} // continuation cell of a merge (hMerge/vMerge read from the XML by the runner): the origin cell's span already covers its slot, so it is not placed again
            while(grid[ri][ci])ci++;
            const gs=cell.gridSpan>1?cell.gridSpan:1,rs=cell.rowSpan>1?cell.rowSpan:1;
            if(ci+gs>cols.length||ri+rs>rowsT.length){cells.push(null);return} // declared span outside the grid: skip the cell, ledgered below
            const x=cols.slice(0,ci).reduce((a,b)=>a+b,0),w=cols.slice(ci,ci+gs).reduce((a,b)=>a+b,0);
            const y=rowsT.slice(0,ri).reduce((a,r)=>a+r.height,0),h=rowsT.slice(ri,ri+rs).reduce((a,r)=>a+r.height,0);
            for(let rr=ri;rr<ri+rs;rr++)for(let cc=ci;cc<ci+gs;cc++){grid[rr]=grid[rr]||[];grid[rr][cc]=true}
            const fe=fillWhy?null:tf.cells[ri+','+ti];let fc=null;
            if(fillWhy){}else if(!fe)fillStat.absent++;else if(fe.fill)fc=fe.fill;else if(fe.scheme){const rc=resolveScheme(sl,fe.scheme);if(typeof rc==='string'&&/^#[0-9A-Fa-f]{6}$/.test(rc)){fc=rc.toUpperCase();fillStat.scheme++}else fillStat.unsupported++}else if(fe.none)fillStat.none++;else fillStat.unsupported++;
            cells.push({x:n.position.x+x,y:n.position.y+y,w,h,fill:fc,r:ri,c:ci,text:typeof cell.text==='string'?cell.text:''});
            ci+=gs});
        });
        const dropped=['table lowered to separate cell objects (PS has no table type): grid structure, borders, table-style fills (table style '+(n.tableStyleId||'(none stated)')+'), modified or unresolvable theme-colour, gradient, picture and pattern cell fills, and cell text formatting not carried (an unmodified theme-colour cell fill is carried when it resolves; see the counts below)'];
        {const fe=ser.effects&&ser.effects[si]&&ser.effects[si][n.id];
          if(fe&&fe.state==='lost')dropped.push('shape effects not carried: '+fe.kinds.join(', ')+' from '+fe.src+' (drawn without)');
          else if(fe&&fe.state==='unknown')dropped.push('shape effects not determined: '+fe.why+' (not guessed; the original may or may not have a shadow or other effect)');}
        if(autoWhy)dropped.push(autoWhy);
        let skipped=0;
        // Each cell is named with the real-table marker (tbl1:<gid>:<r>:<c>:<b|t>, same contract as the editor's cell-grid tool):
        // an imported table whose cells stay in their grid positions exports back to PPTX as one real table (see pptx-export.js findTables).
        // Merged or otherwise non-lattice cells simply fail that check and export as the separate shapes they are.
        const tgid=('i'+si+'t'+String(n.id)).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,16);
        cells.forEach((c,k)=>{
          if(!c){skipped++;return}
          const bx=r2(offX+c.x*s),by=r2(offY+c.y*s),bw=r2(c.w*s),bh=r2(c.h*s);
          objects.push({id:'tbl1:'+tgid+':'+c.r+':'+c.c+':b',type:'shape',shape:'rect',color:c.fill||'#FFFFFF',x:bx,y:by,w:bw,h:bh});if(c.fill)fillStat.applied++;
          const eff=scriptDir(c.text);
          const to={id:'tbl1:'+tgid+':'+c.r+':'+c.c+':t',type:'text',text:c.text,x:bx,y:by,w:bw,h:bh,paragraphs:[{dir:eff,align:eff==='rtl'?'right':'left',runs:[{text:c.text}]}]};
          if(c.fill&&c.text.trim()){const v=parseInt(c.fill.slice(1),16),lin=q=>{q/=255;return q<=.03928?q/12.92:Math.pow((q+.055)/1.055,2.4)},lum=.2126*lin(v>>16)+.7152*lin((v>>8)&255)+.0722*lin(v&255);if(lum<.18){to.color='#FFFFFF';fillStat.darkText=(fillStat.darkText||0)+1}}
          objects.push(to);
        });
        L(si,n,'transformed',dropped,(cells.length-skipped)+' cell(s) lowered to rect+text objects; '+(fillWhy?'explicit cell fills not applied ('+fillWhy+'); all cells white placeholders':(fillStat.applied-fillStat.scheme)+' explicit srgb cell fill(s) applied'+(fillStat.scheme?'; '+fillStat.scheme+' theme-colour cell fill(s) resolved through the slide master theme/clrMap':'')+(fillStat.unsupported?'; '+fillStat.unsupported+' unsupported cell fill(s) left white':'')+(fillStat.none?'; '+fillStat.none+' noFill cell(s) shown as white placeholders, not transparent':'')+(mergedCont?'; '+mergedCont+' merge continuation cell(s) covered by their origin cell':'')+(fillStat.darkText?'; text set to white on '+fillStat.darkText+' dark cell(s) (source text colour not read)':''))+'; borders and styles not read'+(skipped?'; '+skipped+' cell(s) skipped (span outside the declared grid)':''));
        return}
      if(n.nodeType==='picture'){
        const b=n.blipRel,pp=b&&b.partPath;const src=pp&&typeof media[pp]==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(media[pp])?media[pp]:null;
        if(!src){L(si,n,'refused',[],'picture not imported: '+(pp?(mediaSkipped[pp]||'media bytes not provided by the runner'):'no resolvable image part ('+(b&&(b.unresolved||b.partPathUnresolved)||'external or missing relationship')+')'));return}
        const dropped=[],notes=[];
        const o={id:'i'+si+'_'+n.id,type:'image',src,x:r2(offX+n.position.x*s),y:r2(offY+n.position.y*s),w:r2(n.size.w*s),h:r2(n.size.h*s),...((c)=>c?{cont:c}:{})(contOf(n))};
        if(n.rotation)o.rotation=n.rotation;
        let altCarried=false;
        // PM-18c (flag carryAlt, default off): alt text from the file's p:cNvPr@descr, cleaned like the editor alt field. Missing, empty, whitespace-only or a bare file name leaves alt unset.
        if(layoutOptions&&layoutOptions.carryAlt===true){const alt=cleanImportedAlt(ser.pictureAlts&&ser.pictureAlts[si]&&ser.pictureAlts[si][n.id]);if(alt){o.alt=alt;altCarried=true}}
        if(n.flipH||n.flipV)dropped.push('flip (PS images cannot be mirrored)');
        if(n.shape3d&&Object.keys(n.shape3d).length)dropped.push('shape3d');
        {const fe=ser.effects&&ser.effects[si]&&ser.effects[si][n.id];
          if(fe&&fe.state==='lost')dropped.push('shape effects not carried: '+fe.kinds.join(', ')+' from '+fe.src+' (drawn without)');
          else if(fe&&fe.state==='unknown')dropped.push('shape effects not determined: '+fe.why+' (not guessed; the original may or may not have a shadow or other effect)');}
        if(n.cropUnresolved)notes.push('crop unresolved: picture shown uncropped');
        else if(n.crop){const c=n.crop,sides=['left','right','top','bottom'];
          if(sides.every(k=>typeof c[k]==='number'&&Number.isFinite(c[k])&&c[k]>=-9&&c[k]<=1)&&c.left+c.right>=-9&&c.left+c.right<=.99&&c.top+c.bottom>=-9&&c.top+c.bottom<=.99){if(sides.some(k=>c[k]!==0))o.crop=Object.fromEntries(sides.map(k=>[k,c[k]]))}
          else dropped.push('crop (outside what PS can represent: bleed beyond 900%, over 99% or not numeric)')}
        // Blip transparency/effects from the runner's extractPictureBlips (top-level pictures only). Absent (old runner): the generic unknown note below stands.
        const pb=ser.pictureBlips&&ser.pictureBlips[si]&&ser.pictureBlips[si][n.id];
        let effectNote='picture transparency, recolour and other picture effects are not read from the file (the original may or may not have them, not guessed): the picture is imported at full opacity without them';
        if(pb){
          if(typeof pb.alpha==='number'&&Number.isInteger(pb.alpha)&&pb.alpha>=0&&pb.alpha<=100000){
            o.opacity=pb.alpha/100000;
            if(pb.alpha===0)notes.push('the file makes this picture fully transparent (alpha 0): imported invisible at opacity 0');
            else if(pb.alpha<100000)notes.push('picture transparency '+(100-pb.alpha/1000)+'% read from the file: opacity set to '+o.opacity);
            else notes.push('picture is fully opaque per the file');
            effectNote='image effects stored as extensions (extLst) are not read (the original may or may not have them, not guessed)';
          } else if(pb.unsupported){dropped.push('picture transparency not determined: '+pb.unsupported+' (imported at full opacity, not guessed)');
            effectNote='image effects stored as extensions (extLst) are not read (the original may or may not have them, not guessed)';}
        }
        objects.push(o);
        L(si,n,'transformed',dropped,notes.concat([altCarried?'picture embedded as data URL; alt text carried from the file':'picture embedded as data URL (alt text not carried)',effectNote]).join('; '));return}
      if(n.nodeType==='chart'||n.nodeType==='diagram'){L(si,n,'refused',[],n.nodeType+' unsupported');return}
      if(n.nodeType!=='shape'){L(si,n,'refused',[],'unknown node type');return}
      const dropped=[],notes=[];
      const base={id:'i'+si+'_'+n.id,x:r2(offX+n.position.x*s),y:r2(offY+n.position.y*s),w:r2(n.size.w*s),h:r2(n.size.h*s)};
      if(n.rotation)base.rotation=n.rotation;
      if(n.flipH||n.flipV)dropped.push('flip');
      if(n.shape3d&&Object.keys(n.shape3d).length)dropped.push('shape3d');
      // Shape effects (shadow, glow, ...) are never drawn by Studio. Disclosed from the runner's per-slide effects (runner-src extractEffects); unknown is never turned into none.
      {const fe=ser.effects&&ser.effects[si]&&ser.effects[si][n.id];
        if(fe&&fe.state==='lost')dropped.push('shape effects not carried: '+fe.kinds.join(', ')+' from '+fe.src+' (drawn without)');
        else if(fe&&fe.state==='unknown')dropped.push('shape effects not determined: '+fe.why+' (not guessed; the original may or may not have a shadow or other effect)');}
      // charFmt is a runner-emitted field the host does not validate (same pattern as effects): guard its shape
      // here before use. Malformed content fails closed to an unknown-worded disclosure, never silent, never a crash.
      {const cf=ser.charFmt&&ser.charFmt[si]&&ser.charFmt[si][n.id];
        if(cf&&cf.state==='lost'&&Array.isArray(cf.kinds)&&cf.kinds.length&&cf.kinds.every(k=>typeof k==='string'))dropped.push('character formatting not carried: '+cf.kinds.join(', ')+' on text runs (the editor has no such setting; the text itself is kept without it)');
        else if(cf&&cf.state==='unknown'&&typeof cf.why==='string'&&cf.why)dropped.push('character formatting not determined: '+cf.why+' (not guessed; the original may or may not have superscript, spacing or other character formatting)');
        else if(cf)dropped.push('character formatting not determined: the runner-reported character-formatting field is malformed (not guessed; the original may or may not have superscript, spacing or other character formatting)');}
      const fill=n.fill,line=n.line;
      // ALPHA-ONLY (candidate): a solid fill whose colour transforms are exactly one a:alpha (integer 0..100000, thousandths of a percent) keeps its base colour and becomes the shape opacity (editor range 0..1, 0 preserved). The imported shape has no stroke and no text (text is a separate object), so whole-object opacity equals fill opacity. Any other or additional transform keeps the legacy not-mapped path.
      const alphaMods=c=>{if(!c||!Array.isArray(c.mods)||c.mods.length!==1)return null;const m=c.mods[0];if(!m||m.name!=='alpha'||typeof m.val!=='string'||!/^\d{1,6}$/.test(m.val))return null;const v=Number(m.val);return v<=100000?v:null};
      const fa=fill&&fill.kind==='solidFill'?alphaMods(fill.color):null;
      const fillColor=fill&&fill.kind==='solidFill'?resolveShapeColor(sl,fa!==null?{...fill.color,mods:[]}:fill.color):null;
      let fillOpacity;if(fillColor&&fa!==null){fillOpacity=fa/100000;notes.push('solid fill alpha '+(fa/1000)+'% mapped to shape opacity '+fillOpacity+', base colour unchanged')}
      if(fillColor&&fill.color){const mods=fill.color.mods;const lumOk=mods&&mods.length&&mods.length<=4&&mods.every(m=>m&&m.name&&(m.name==='lumMod'||m.name==='lumOff'));if(lumOk){const modDesc=mods.map(m=>m.name+' '+m.val).join(', ');if(fill.color.kind==='scheme')notes.push('solid fill scheme '+fill.color.val+' with '+modDesc+' resolved through the slide master theme/clrMap to '+fillColor);else notes.push('solid fill srgb '+fill.color.val+' with '+modDesc+' mapped to '+fillColor)}else if(fill.color.kind==='scheme')notes.push('solid fill scheme '+fill.color.val+' resolved through the slide master theme/clrMap to '+fillColor);}
      // OUTLINE helper (logic adopted as a4629dfd23cb), shared by plain shapes and the shape behind text. A solid, resolvable outline colour with a stated positive width becomes the editor's stroke/strokeWidth (drawn inside the box, width clamped 0..20). Stated dash/compound/cap are drawn solid/single and named as lost. Anything else keeps the disclosed drop. A fill alpha becomes whole-object opacity, which would also dim a stroke, so that combination keeps the drop.
      const outlineFor=(ln,hasFillAlpha)=>{
        const res={hex:undefined,px:undefined,notes:[],dropped:[]};
        if(!(ln&&ln.fill&&ln.fill.kind!=='noFill'))return res;
        const lc=ln.fill.kind==='solidFill'?resolveShapeColor(sl,ln.fill.color):null;
        const wpx=typeof ln.w==='number'&&Number.isFinite(ln.w)&&ln.w>0?r2(ln.w/9525*s):null;
        if(lc&&wpx&&!hasFillAlpha){res.hex=lc;res.px=Math.min(20,Math.max(0.1,wpx));
          if(ln.dash!==undefined&&ln.dash!=='solid')res.dropped.push('outline dash style '+JSON.stringify(ln.dash)+' not carried (drawn solid)');
          if(ln.cmpd!==undefined&&ln.cmpd!=='sng')res.dropped.push('outline compound style '+JSON.stringify(ln.cmpd)+' not carried (drawn single)');
          if(ln.cap!==undefined&&ln.cap!=='flat')res.dropped.push('outline cap '+JSON.stringify(ln.cap)+' not carried');
          res.notes.push('outline '+lc+' '+wpx+' px mapped to stroke'+(wpx>20?' (width clamped to 20)':'')+(wpx<0.1?' (width raised to 0.1)':'')+'; the editor draws it inside the box, PowerPoint centres it on the edge')}
        else res.dropped.push('outline');
        return res};
      if(n.textBody&&n.textBody.paragraphs&&n.textBody.paragraphs.length){
        const ps=resolvedParagraphs(n.textBody,ser.defaultTextStyles);const anchor=n.textBody.anchor!==undefined?n.textBody.anchor:n.textBody.layoutAnchor;const o={...base,type:'text',text:n.textBody.totalText,...((c)=>c?{cont:c}:{})(contOf(n))};
        if(anchor!==undefined){if(!['t','ctr','b'].includes(anchor)||!layoutOptions||typeof layoutOptions.measureText!=='function')dropped.push('vertical anchor '+anchor+' (not lowered without browser text measurement)');if(n.textBody.anchor===undefined)notes.push('vertical anchor inherited from matched layout/master bodyPr')}else notes.push('vertical anchor not stated (inherited, unresolved)');
        const zeroGap=sp=>{const k=Object.keys(sp);return k.length>0&&k.every(x=>/^(spcBef|spcAft)_(spcPts|spcPct)$/.test(x)&&sp[x]==='0')};// explicit zero space before/after equals the editor's gap (paragraphs are newline-joined, no gap): carried, not a loss. lnSpc is never treated as carried (editor line-height is fixed 1.2).
        ps.forEach((p,i)=>{if(p.spacing!==undefined&&!zeroGap(p.spacing))dropped.push('paragraph '+i+' spacing/line-height '+JSON.stringify(p.spacing)+' (not represented; kept as one editable text body)')});
        // Lists, read from the runner's per-slide lists (runner-src extractLists). Studio has bullet lists with levels 0..2, drawn with its own standard marker and indent.
        // A paragraph becomes a Studio bullet ONLY when its bullet is determinate (a buChar from the paragraph or the first readable source). Numbered lists stay plain: the runner does not read the start value, so a number could be wrong.
        // Picture bullets, ambiguous or unreadable inheritance stay plain and are disclosed. Glyph, levels beyond 2 and indent distances that Studio cannot show are disclosed, never silently changed.
        const listOf=new Array(ps.length).fill(null);
        {const le=ser.lists&&ser.lists[si]&&ser.lists[si][n.id];
          if(le&&le.paragraphs){
            if(le.paragraphs.length!==ps.length)dropped.push('list state not determined: the XML paragraph count ('+le.paragraphs.length+') differs from the parsed paragraph count ('+ps.length+'), so list state is not determined for this shape');
            else {
            // Carry the first representable series at each level. Deeper list items do not end a series.
            // A normal series has start 1 on every item, or explicit ordinals 1,2,3 (Studio exports the latter).
            const lp=le.paragraphs,numCarry=new Array(lp.length).fill(false),reason=[],inRun=new Set(),seenLevel=new Set(),runs=[];
            lp.forEach((q,a)=>{if(q.state!=='auto'||inRun.has(a)||!Number.isInteger(q.level))return;const run=[a];
              for(let b=a+1;b<lp.length;b++){const r=lp[b];if(r.state==='auto'&&r.level===q.level){run.push(b);continue}if((r.state==='auto'||r.state==='char')&&r.level>q.level)continue;break}
              run.forEach(b=>inRun.add(b));
              const setReason=why=>run.forEach(b=>{reason[b]=why});
              if(q.level<0||q.level>2){setReason('this list level is outside Studio’s supported levels 0 to 2');return}
              if(!run.every(b=>lp[b].type==='arabicPeriod')){setReason('the series uses a numbering scheme other than arabicPeriod');return}
              if(run.some(b=>!Number.isInteger(lp[b].start))){setReason('a start value in the series could not be read');return}
              if(lp[a].start!==1){setReason('the series starts at '+lp[a].start+', not 1');return}
              if(!(run.every(b=>lp[b].start===1)||run.every((b,k)=>lp[b].start===k+1))){setReason('the start values do not form a continuous series from 1');return}
              // Some viewers continue instead of restarting after an interruption. Keep the later series plain as before.
              if(seenLevel.has(q.level)){setReason('a second numbered series at this level is not carried: viewers differ on whether numbering restarts after an interruption');return}
              seenLevel.add(q.level);runs.push({a,run,lvl:q.level});run.forEach(b=>{numCarry[b]=true})});
            // A deeper item mapped to plain text, or a bullet clamped to this level, would silently restart the count.
            for(let ch=true;ch;){ch=false;for(const r of runs){if(!r.run.every(b=>numCarry[b]))continue;const last=r.run[r.run.length-1];for(let b=r.a;b<=last;b++){const t=lp[b];if((t.state==='auto'&&t.level>r.lvl&&!numCarry[b])||(t.state==='char'&&t.level>r.lvl&&Math.min(t.level,2)<=r.lvl)){r.run.forEach(c=>{numCarry[c]=false;reason[c]='a deeper list item in this series is not representable at its own level and would restart this series, so the whole series is kept plain'});ch=true;break}}}}
            lp.forEach(q=>{
              if(numCarry[q.i]){listOf[q.i]={list:'number',level:q.level};notes.push('paragraph '+q.i+' list carried: numbered '+q.type+' level '+q.level+' startAt '+q.start+' from '+q.src+' (Studio numbered list)');dropped.push('exact list indent distances (marL/indent) not carried: Studio\'s level indent is used');return}
              if(q.state==='char'&&Number.isInteger(q.level)&&q.level>=0){
                const lvl=Math.min(q.level,2);listOf[q.i]={list:'bullet',level:lvl};
                notes.push('paragraph '+q.i+' list carried: bullet '+JSON.stringify(q.char||'')+' level '+lvl+' from '+q.src+' (Studio bullet list)');
                if(q.char!=='\u2022')dropped.push('paragraph '+q.i+' bullet character '+JSON.stringify(q.char||'')+' from '+q.src+' not carried: shown as Studio\'s standard bullet');
                if(q.level>2)dropped.push('paragraph '+q.i+' list indent level '+q.level+' shown as level 2 (Studio has levels 0 to 2)');
                dropped.push('exact list indent distances (marL/indent) not carried: Studio\'s level indent is used');
              }
              else if(q.state==='auto')dropped.push('paragraph '+q.i+' list formatting not carried: numbered '+(q.type||'auto')+' level '+q.level+' from '+q.src+' (text kept as a plain paragraph; '+(reason[q.i]||'the list level could not be read')+')');
              else if(q.state==='blip')dropped.push('paragraph '+q.i+' list formatting not carried: picture bullet level '+q.level+' from '+q.src+' (text kept as a plain paragraph)');
              else if(q.state==='unresolved')dropped.push('paragraph '+q.i+' list state not determined: '+q.why+' (not guessed; the original may or may not have a bullet or number here)');
              else if(q.level>0)dropped.push('paragraph '+q.i+' list formatting not carried: indent level '+q.level+' (no bullet; level not represented)');
            });}
          }else if(le&&le.unsupported)dropped.push('list state not determined: '+le.unsupported);}
        ps.forEach((p,i)=>{if(p._resolved.length)notes.push('paragraph '+i+': '+p._resolved.join(', ')+' (supported inheritance subset)')});
        const first=ps.flatMap(p=>p.runs)[0]||{};
        const ptext=p=>p.runs.map(r=>r.text||'').join('');
        const rsEntry=ser.runStyles&&ser.runStyles[si]?ser.runStyles[si][n.id]:undefined;
        const rsList=(rsEntry&&Array.isArray(rsEntry.paragraphs)&&rsEntry.paragraphs.length===ps.length)?rsEntry.paragraphs:null;
        // Metadata that cannot be aligned with this shape is a loss of knowledge, never a silent default: inherited colour/typeface of this shape are not resolved.
        if(ser.runStyles!==undefined){
          if(rsEntry&&rsEntry.unsupported)dropped.push('inherited run colour/typeface not resolved: '+rsEntry.unsupported);
          else if(rsEntry&&Array.isArray(rsEntry.paragraphs)&&!rsList)dropped.push('inherited run colour/typeface not resolved: the XML paragraph count ('+rsEntry.paragraphs.length+') differs from the parsed paragraph count ('+ps.length+')');
          else if(!rsEntry)dropped.push('inherited run colour/typeface not resolved: no run style metadata for this shape')}
        o.paragraphs=ps.map((p,pi)=>{const eff=effDir(p);const rs=rsList&&rsList[pi]||null;return({...(ALIGN[p.algn]?{align:ALIGN[p.algn]}:(p.algn?{}:{align:eff==='rtl'?'right':'left'})),dir:eff,...(listOf[pi]?{list:listOf[pi].list,level:listOf[pi].level}:{}),runs:p.runs.map(r0=>{
          // Inherited run colour/typeface (master/layout/presentation text styles, runner-src extractRunStyles) fills ONLY what the run and its paragraph default do not state.
          let r=r0;if(rs){
            if(r.color===undefined&&rs.color){r={...r,color:rs.color};notes.push('run colour inherited from '+rs.colorSrc+' (level '+(rs.level+1)+')')}
            else if(r.color===undefined&&rs.colorWhy){const m='inherited run colour not resolved: '+rs.colorWhy;if(!dropped.includes(m))dropped.push(m)}
            if(r.fontFamily===undefined&&r.latin===undefined&&rs.latin){r={...r,latin:rs.latin};notes.push('run typeface inherited from '+rs.latinSrc+' (level '+(rs.level+1)+')')}
            else if(r.fontFamily===undefined&&r.latin===undefined&&rs.latinWhy){const m='inherited run typeface not resolved: '+rs.latinWhy;if(!dropped.includes(m))dropped.push(m)}}
          const out={text:r.text};
          if(r.bold)out.bold=true;if(r.italic)out.italic=true;if(r.underline===true)out.underline=true;
          if(r.underlineDegraded&&!notes.includes('underline style simplified to a single underline (style not carried)'))notes.push('underline style simplified to a single underline (style not carried)');
          if(r.strike===true){const m=r.strikeDegraded?'double strikethrough (editor has no strikethrough; shown without it)':'strikethrough (editor has no strikethrough; shown without it)';if(!dropped.includes(m))dropped.push(m)}
          if(r.hyperlinkPresent===true){const m='hyperlink (link target not imported; text kept as plain text)';if(!dropped.includes(m))dropped.push(m)}
          if(Array.isArray(r.unresolved)){if(r.unresolved.includes('u')){const m='run underline value not recognised: unresolved (not guessed)';if(!notes.includes(m))notes.push(m)}if(r.unresolved.includes('strike')){const m='run strikethrough value not recognised: unresolved (not guessed)';if(!notes.includes(m))notes.push(m)}}
          const c=hex(r.color);if(c)out.color=c;else if(r.color&&r.color.kind==='scheme'&&!(r.color.mods&&r.color.mods.length)){const rc=resolveScheme(sl,r.color.val);if(rc)out.color=rc;else notes.push('run scheme colour '+r.color.val+' unresolved (theme not read)')}else if(r.color)notes.push('run colour '+r.color.kind+(r.color.mods&&r.color.mods.length?'+mods':'')+' not mapped');
          if(r.sizeHundredthsPt){out.fontSize=Math.round(r.sizeHundredthsPt/100*96/72*s*10)/10;if(out.fontSize<12||out.fontSize>120)notes.push('font size '+out.fontSize+' outside PS 12-120: PS will clamp')}
          if(r.fontFamily||r.latin){const f=r.fontFamily||r.latin;if(FONTS.includes(f))out.fontFamily=f;else if(String(f).startsWith('+')){const tf=resolveThemeFont(sl,f);if(tf&&FONTS.includes(tf)){out.fontFamily=tf;notes.push('theme font reference '+f+' resolved to '+tf)}else if(tf)notes.push('theme font '+f+' = '+tf+': not in the PS font list, PS default Arial');else notes.push('font theme reference '+f+' unresolved: PS default Arial')}else notes.push('font '+f+' not in PS list')}if(r.ea||r.cs)dropped.push('ea/cs typeface'); else if(!(r.fontFamily||r.latin)&&!notes.includes('font family not stated on run (inherited, unresolved): PS default Arial'))notes.push('font family not stated on run (inherited, unresolved): PS default Arial');
          if(r.lang)dropped.push('lang');if(r.fieldType)notes.push('field kept as plain text');if(r.unresolved)notes.push('run attrs unresolved');
          return out})})});
        // Keep the text box's base size aligned with the first resolved run. Paragraph line boxes inherit the object size;
        // leaving the editor's unrelated 40px default would enlarge line spacing even when every visible run is smaller.
        const firstMapped=o.paragraphs[0]&&o.paragraphs[0].runs[0];
        if(firstMapped&&firstMapped.fontSize)o.fontSize=firstMapped.fontSize;
        if(ps.some((p,i)=>i>0&&(p.rtl===undefined||!p.algn)))notes.push('later paragraphs: direction/alignment not stated in file are also set by the same text-script fallback');
        if(!first.sizeHundredthsPt)notes.push('font size inherited/unresolved');
        const p0=ps[0];
        if(p0.algn){if(ALIGN[p0.algn])o.align=ALIGN[p0.algn];else notes.push('align '+p0.algn+' unmapped')}else{o.align=effDir(p0)==='rtl'?'right':'left';notes.push('alignment not stated in file: set to the start side ('+o.align+'), file value unknown')}
        if(p0.rtl!==undefined)o.dir=p0.rtl?'rtl':'ltr';else{o.dir=effDir(p0);notes.push('direction not stated in file: set from the text script ('+o.dir+'), not read from the file')}
        ps.forEach((p,i)=>{if(p.algn&&!ALIGN[p.algn])notes.push('paragraph '+i+' align '+p.algn+' unmapped')});
        if(n.presetGeometry&&n.presetGeometry!=='rect'&&n.presetGeometry!=='textBox')dropped.push('shape geometry '+n.presetGeometry+' (text box only)');
        if(ps.some(p=>p.unresolved))notes.push('paragraph unresolved');
        let textOutlineMapped=false;
        const g0=n.presetGeometry;const sh0=g0==='rect'||g0==='roundRect'?'rect':g0==='ellipse'?'ellipse':null;
        if(fillColor&&sh0){
          const sh={...base,id:base.id+'_shape',type:'shape',shape:sh0,color:fillColor,...(fillOpacity!==undefined?{opacity:fillOpacity}:{})};
          objects.push(sh);notes.push('split into shape (id *_shape) + text object; text frame is a separate object');
          {const ol=outlineFor(line,fillOpacity!==undefined);if(ol.hex){sh.stroke=ol.hex;sh.strokeWidth=ol.px;textOutlineMapped=true;notes.push(...ol.notes);dropped.push(...ol.dropped)}}
          if(g0==='roundRect'){const rr=roundRadius(si,n,sh.w,sh.h);if(rr){sh.radius=rr.radius;notes.push(rr.note)}else dropped.push('corner radius')}
          if(!sh0){dropped.push('shape geometry '+g0+' (drawn as rect behind text)')}
          const ix=dropped.findIndex(x=>x.startsWith('shape geometry '+g0+' (text box only)'));if(ix>=0)dropped.splice(ix,1);
        } else if(fill&&fill.kind!=='noFill')dropped.push('text-box fill ('+fill.kind+')');
        if(!textOutlineMapped&&line&&line.fill&&line.fill.kind!=='noFill')dropped.push('text-box outline');
        // An ellipse's DrawingML text rectangle is the inscribed rectangle (each side inset by w*(1-cos45)/2), not the bounding box.
        if(g0==='ellipse'){
          if(n.rotation%360||n.flipH||n.flipV||n.textBody.frameGeometryUnsupported)dropped.push('ellipse text rectangle not applied on a rotated/flipped/unsupported text frame');
          else{const k=0.14644660940672627,dx=o.w*k,dy=o.h*k;o.x=r2(o.x+dx);o.y=r2(o.y+dy);o.w=r2(o.w-2*dx);o.h=r2(o.h-2*dy);notes.push('ellipse text rectangle (inscribed) lowered into text-frame geometry')}
        }
        // Bake supported text insets into geometry, never the separate background shape. Flipped/unsupported frames are left
        // unlowered and disclosed; rotation-only frames lower through innerBox about the original pivot.
        if(n.textBody.insets!==undefined){
          if(!n.textBody.insets||typeof n.textBody.insets!=='object'||Array.isArray(n.textBody.insets)||n.textBody.layoutInsets!==undefined&&(!n.textBody.layoutInsets||typeof n.textBody.layoutInsets!=='object'||Array.isArray(n.textBody.layoutInsets)))dropped.push('text insets not lowered: malformed inset metadata');
          else if(n.flipH||n.flipV||n.textBody.frameGeometryUnsupported)dropped.push('text insets not lowered on a flipped/unsupported text frame');
          else {
            const vals={};let invalid=false;const provenance=[];
            for(const [side,def] of Object.entries({lIns:91440,tIns:45720,rIns:91440,bIns:45720})){
              const own=n.textBody.insets[side],inherited=(n.textBody.layoutInsets||{})[side];const raw=own!==undefined?own:inherited;
              const value=raw===undefined?def:Number(raw);if(raw!==undefined&&(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(value)||Math.abs(value)>2147483647))invalid=true;
              vals[side]=value/9525*s;if(value<0)invalid=true;provenance.push(own!==undefined?'own':inherited!==undefined?'layout/master':'DrawingML default');
            }
            if(invalid||vals.lIns+vals.rIns>=o.w||vals.tIns+vals.bIns>=o.h)dropped.push('text insets not lowered: malformed, negative or consume the text frame');
            else if((anchor===undefined||anchor==='t')&&provenance.some(p=>p!=='DrawingML default')&&Object.values(vals).every(v=>v<=600)){
              const carried={l:r2(vals.lIns),t:r2(vals.tIns),r:r2(vals.rIns),b:r2(vals.bIns)};
              if(Object.values(carried).some(v=>v!==0))o.insets=carried;
              notes.push('text insets carried as Studio padding ('+[...new Set(provenance)].join(', ')+')');
            }else {innerBox(o,vals.lIns,vals.tIns,vals.rIns,vals.bIns,n.rotation||0);notes.push('text insets lowered into editable geometry'+(n.rotation%360?' (rotated frame: box re-centred about the original pivot)':'')+' ('+[...new Set(provenance)].join(', ')+'); no live inset semantics retained');}
          }
        }
        if(['ctr','b'].includes(anchor)&&(n.flipH||n.flipV||n.textBody.frameGeometryUnsupported)){dropped.push('vertical anchor '+anchor+' not lowered on a flipped/unsupported text frame')}
        else if(['ctr','b'].includes(anchor)&&layoutOptions&&typeof layoutOptions.measureText==='function'){
          const measured=layoutOptions.measureText({...o,rotation:0});
          if(typeof measured==='number'&&Number.isFinite(measured)&&measured>0&&measured<=o.h){
            const free=o.h-measured;if(n.rotation%360)innerBox(o,0,anchor==='b'?free:free/2,0,anchor==='b'?0:free/2,n.rotation);else{o.y=r2(o.y+(anchor==='b'?free:free/2));o.h=r2(measured)}
            notes.push('vertical anchor '+anchor+' lowered to text-box geometry using the editable browser text measurement; no live anchor semantics retained');
          }else dropped.push('vertical anchor '+anchor+' (text measurement unavailable or exceeds original box)');
        }
        objects.push(o);
        L(si,n,dropped.length||notes.length?'transformed':'mapped-subset',[...new Set(dropped)],notes.join('; '));return}
      const g=n.presetGeometry;const PRESET_IN={triangle:'triangle',diamond:'diamond',rightArrow:'arrow'};const shape=g==='rect'||g==='roundRect'?'rect':g==='ellipse'?'ellipse':g==='line'?'line':g==='pie'||g==='blockArc'?'wedge':PRESET_IN[g]||null;
      if(!shape){L(si,n,'refused',[],'geometry '+g+' unsupported');return}
      let color='#808080';
      if(fill&&fill.kind==='solidFill'){const c=fillColor;if(c)color=c;else notes.push('fill colour '+fill.color.kind+(fill.color.mods&&fill.color.mods.length?'+mods':'')+' not mapped: grey placeholder')}
      else if(fill&&fill.kind==='noFill'){notes.push('noFill: PS has no empty shape, grey placeholder')}
      else if(fill){notes.push('fill '+fill.kind+' not mapped: grey placeholder')}
      else if(shape!=='line')notes.push('fill not stated (style/theme inheritance unresolved): grey placeholder');
      if(shape==='line'&&line&&line.fill&&line.fill.kind==='solidFill'){const c=resolveShapeColor(sl,line.fill.color)||modHex(line.fill.color.kind==='srgb'?line.fill.color.val:line.fill.color.kind==='scheme'?resolveScheme(sl,line.fill.color.val):null,line.fill.color);if(c){color=c;if(line.fill.color.mods&&line.fill.color.mods.length)notes.push('line colour '+line.fill.color.val+' with lumMod/lumOff (in source order) mapped to '+c);if(line.fill.color.kind==='scheme')notes.push('line scheme '+line.fill.color.val+' resolved through the slide master theme/clrMap to '+c)}else notes.push('line colour not mapped')}
      else if(shape==='line')notes.push('line colour unresolved');
      let strokeHex,strokePx;
      if(shape!=='line'){const ol=outlineFor(line,fillOpacity!==undefined);strokeHex=ol.hex;strokePx=ol.px;notes.push(...ol.notes);dropped.push(...ol.dropped)}
      if(PRESET_IN[g]){if(strokeHex)dropped.push('outline (PS preset shapes have no outline)');strokeHex=undefined;strokePx=undefined;if(n.flipH||n.flipV)dropped.push('flip (preset drawn unflipped)');if(g==='rightArrow')notes.push('arrow head proportions are approximate')}
      let rrNote='';let rrRadius;
      if(g==='roundRect'){const rr=roundRadius(si,n,base.w,base.h);if(rr){rrRadius=rr.radius;rrNote=rr.note}else dropped.push('corner radius')}
      // Wedge P4 (pie/donut import-back): prstGeom pie/blockArc angles are read by the runner into shapeAdjusts (60000ths of a degree,
      // clockwise from 3 o'clock; the PS wedge model runs clockwise from the top within one turn, start < end). Unreadable or
      // ambiguous adjustments, a degenerate span, a ring thinner than the model's innerRatio limit, or a span crossing the
      // 12 o'clock line are refused and disclosed, never clipped or guessed. A full turn is start-agnostic: 0..360.
      let wedgeExtra;
      if(g==='pie'||g==='blockArc'){
        if(strokeHex){dropped.push('outline (PS wedge shapes carry no outline in PPTX)');strokeHex=undefined;strokePx=undefined}
        if(n.flipH||n.flipV)dropped.push('flip (wedge drawn unflipped)');
        const e=ser.shapeAdjusts&&ser.shapeAdjusts[si]&&ser.shapeAdjusts[si][n.id];
        const ok=e&&!e.unsupported&&Number.isInteger(e.adj1)&&Number.isInteger(e.adj2)&&e.adj1>=-21599999&&e.adj1<=21599999&&e.adj2>=-21599999&&e.adj2<=21599999&&(g==='pie'||(Number.isInteger(e.adj3)&&e.adj3>=0&&e.adj3<=50000));
        if(!ok){L(si,n,'refused',[],e&&e.unsupported?'wedge adjustments unreadable ('+e.unsupported+'): refused rather than guessed':'wedge adjustments missing or malformed: refused rather than guessed');return}
        let span=((e.adj2-e.adj1)%21600000+21600000)%21600000;if(span===0)span=21600000;span/=60000;
        const s=((e.adj1/60000+90)%360+360)%360;
        const ir=g==='blockArc'?r2(1-e.adj3/50000):0;
        if(span<1){L(si,n,'refused',[],'wedge span under 1 degree: refused rather than guessed');return}
        if(ir>0.9){L(si,n,'refused',[],'blockArc ring thinner than the wedge model allows (innerRatio over 0.9): refused');return}
        if(span>=360)wedgeExtra={angleStart:0,angleEnd:360};
        else if(s+span>360){L(si,n,'refused',[],'wedge crosses the 12 o\'clock line, which the wedge model cannot represent: refused rather than clipped');return}
        else wedgeExtra={angleStart:r2(s),angleEnd:r2(s+span)};
        if(ir>0)wedgeExtra.innerRatio=ir;
        notes.push('wedge angles from prstGeom '+g+' adjustments ('+(e.source||'explicit')+')');
      }
      if(shape==='line'){const thick=r2(Math.max(2,((line&&line.w)||0)/9525*s));
        if(base.h<thick&&base.w>=thick){notes.push('line height set to '+thick+' (PS would otherwise turn 0 into 100)');
          // A horizontal line is a stroke centred on its y: the bar is centred on the line's vertical middle, not hung below it. A bar that would leave the slide is moved inside (the document normalizer clamps y to 0..710 and cuts the height to 720-y, so a thick bar must start at or above 720-thickness or it would be silently thinned) and that move is disclosed.
          if(thick>720){L(si,n,'refused',[],'line not imported: its stroke ('+thick+' px) is thicker than the slide height (720), so a bar could not be placed inside the slide');return}
          const rise=base.h,flat=rise===0&&!(n.rotation%360);const want=r2(base.y+rise/2-thick/2),y=Math.min(Math.max(want,0),Math.min(710,720-thick));
          if(Math.abs(y-want)>0.005){dropped.push('line bar moved '+r2(Math.abs(y-want))+' px to stay inside the slide');notes.push('line centred at y '+r2(base.y+rise/2)+' would leave the slide; bar placed at y '+r2(y))}
          else if(want!==base.y)notes.push('horizontal line drawn as a bar centred on its line (y '+want+')');
          base.y=r2(y);base.h=thick;dropped.push(flat?'line drawn as a horizontal bar: dash, arrowheads not carried':'line drawn as a horizontal bar: angle, flips, dash, arrowheads not carried')}
        else if(base.w>0||base.h>0){
          // Vertical or diagonal straight line: PS has no line object. An unrotated vertical line is a thin upright bar. Any other line is a thin bar of the line's length, centred on the line's centre and rotated to its angle (a filled box of the line's bounding size would be wrong).
          // The document normalizer clamps a box to x 0..W-10, y 0..H-10, width/height 1.. or 10..max, and cuts it to x+w<=W and y+h<=H, and would silently move a line that does not fit: such a line is refused and disclosed, never placed wrongly.
          const len=r2(Math.hypot(base.w,base.h)),cx=base.x+base.w/2,cy=base.y+base.h/2;
          let nb,rot=0,how;
          if(base.w<thick&&!(n.rotation%360)){nb={x:r2(cx-thick/2),y:base.y,w:thick,h:base.h};how='vertical line of length '+base.h+' drawn as an upright bar'}
          else{const ang=Math.atan2(base.h,base.w)*180/Math.PI*((n.flipH?1:0)!==(n.flipV?1:0)?-1:1);rot=Math.round((ang+(n.rotation||0))*1000)/1000;nb={x:r2(cx-len/2),y:r2(cy-thick/2),w:len,h:thick};how='line of length '+len+' drawn as a bar rotated '+rot+' degrees about its centre'}
          if(!(nb.x>=0&&nb.x<=1270&&nb.y>=0&&nb.y<=710&&nb.w>=1&&nb.h>=1&&nb.x+nb.w<=1280&&nb.y+nb.h<=720)){L(si,n,'refused',[],'line not imported: its bar box ('+nb.x+','+nb.y+' '+nb.w+'x'+nb.h+') would be moved by the document normalizer, so it could not be placed where the source has it');return}
          Object.assign(base,nb);if(rot)base.rotation=rot;else delete base.rotation;
          notes.push(how);dropped.push('line drawn as a bar: dash, arrowheads not carried');
        }else{L(si,n,'refused',[],'zero-size line: nothing to draw');return}}
      objects.push({...base,type:'shape',shape,color,...(shape!=='line'&&fillOpacity!==undefined&&fillColor&&color===fillColor?{opacity:fillOpacity}:{}),...(rrRadius!==undefined?{radius:rrRadius}:{}),...(wedgeExtra||{}),...(strokeHex?{stroke:strokeHex,strokeWidth:strokePx}:{}),...((c)=>c?{cont:c}:{})(contOf(n))});
      L(si,n,'transformed',[...new Set(dropped)],notes.join('; ')+(g==='roundRect'?(rrNote?'; '+rrNote:'; roundRect as rect'):''));
    };
    // Slide background (bounded extraction: only solid fills, slide-level; master/layout backgrounds are NOT read).
    let slideBg='#FFFFFF'; // Explicit white fallback, not the editor demo theme, when the source has no usable background.
    const bg=ser.backgrounds?ser.backgrounds[si]:undefined;
    const themeInfo=themeFor(sl);if(themeInfo&&themeInfo.theme&&themeInfo.theme.skipped)docNotes.push('slide '+(si+1)+': theme slots not read: '+themeInfo.theme.skipped.join(', '));
    if(bg===null||bg===undefined)docNotes.push('slide '+(si+1)+': no usable background in the DTO: white fallback, not a source colour');
    else if(bg.kind==='solid'){slideBg=bg.color;if(bg.from)docNotes.push('slide '+(si+1)+': solid background read from '+bg.from);if(bg.note)docNotes.push('slide '+(si+1)+': '+bg.note)}
    else if(bg.kind==='scheme'){const c=resolveScheme(sl,bg.scheme);if(c)slideBg=c;else docNotes.push('slide '+(si+1)+': background scheme colour '+bg.scheme+' unresolved (theme not read): white')}
    else docNotes.push('slide '+(si+1)+': '+bg.why+'; white fallback, not a source colour');
    // Template composition (renderer draw order: master, layout, slide). PS has no master/layout concept: the shapes are flattened into each slide,
    // honouring the file's own showMasterSp flags. Placeholders were already resolved/excluded by the vendored serializer.
    const prefixIds=(n,tag)=>{const c=JSON.parse(JSON.stringify(n));const rec=x=>{x.id=tag+x.id;(x.children||[]).forEach(rec)};rec(c);return c};
    const layouts=new Map((ser.layouts||[]).map(l=>[l.path,l])),masters=new Map((ser.masters||[]).map(m=>[m.path,m]));
    const lay=sl.layoutPath?layouts.get(sl.layoutPath):null,mas=sl.masterPath?masters.get(sl.masterPath):null;
    if(compositionCapped){if((lay&&lay.nodes.length)||(mas&&mas.nodes.length))L(si,{id:'template',name:'Slide template',nodeType:'template'},'refused',[],'template composition refused: deck exceeds the expanded-object safety cap')}
    else if(sl.showMasterSp===false){if((lay&&lay.nodes.length)||(mas&&mas.nodes.length))docNotes.push('slide '+(si+1)+' suppresses its template shapes (showMasterSp=false in the file): nothing composed, nothing lost')}
    else{
      if(mas&&mas.nodes.length&&(!lay||lay.showMasterSp!==false)){
        L(si,{id:'master:'+mas.path,name:'Slide master',nodeType:'template'},'transformed',['template grouping (PS has no master concept; shapes flattened into the slide)'],mas.nodes.length+' master shape(s) composed behind the slide content');
        mas.nodes.forEach(n=>walk(prefixIds(n,'m'+si+'_')))}
      if(lay&&lay.nodes.length){
        L(si,{id:'layout:'+lay.path,name:'Slide layout',nodeType:'template'},'transformed',['template grouping (PS has no layout concept; shapes flattened into the slide)'],lay.nodes.length+' layout shape(s) composed behind the slide content');
        lay.nodes.forEach(n=>walk(prefixIds(n,'l'+si+'_')))}
      if(lay&&lay.showMasterSp===false&&mas&&mas.nodes.length)docNotes.push('slide '+(si+1)+': layout suppresses the master shapes (showMasterSp=false in the file)')
    }
    sl.nodes.forEach(n=>walk(n));
    // OLE objects never reach the ser node list (the vendored parser drops unknown graphicFrame kinds):
    // refuse them from the droppedParts slide-part scan so the object count covers every object in the file.
    // droppedParts is runner-emitted and host-unvalidated: guard before use, fail closed to an unknown note.
    {
      const dp=ser.droppedParts, pp=dp&&typeof dp==='object'&&Array.isArray(dp.slides)?dp.slides[si]:undefined;
      if(pp!==undefined&&pp!==null&&typeof pp==='object'){
        if(pp.ole!==undefined&&!(typeof pp.ole==='number'&&Number.isInteger(pp.ole)&&pp.ole>0&&pp.ole<=1000))docNotes.push('slide '+(si+1)+': OLE object state not determined: the runner-reported field is malformed (not guessed)');
        else if(pp.ole)for(let k=1;k<=pp.ole;k++)L(si,{id:'ole'+k,name:'OLE object '+k,nodeType:'ole'},'refused',[],'OLE object unsupported (embedded object not imported)');
      }
    }
    const nt=ser.speakerNotes&&ser.speakerNotes[si];let speakerText=null;
    if(nt&&nt.status==='read'){speakerText=nt.text;docNotes.push('slide '+(si+1)+': speaker notes imported as plain text (formatting not carried)');for(const d of nt.dropped||[])docNotes.push('slide '+(si+1)+': notes object not imported: '+d)}
    else if(!nt||nt.status!=='none')docNotes.push('slide '+(si+1)+': speaker notes unresolved: '+(nt&&nt.why||'notes DTO absent'));
    slides.push({id:'s'+si,objects,notes:speakerText,...(slideBg?{background:slideBg}:{})});
  });
  // Slide-number field carry (convert-in-place). A slide-number field that is the WHOLE text body of its
  // top-level shape, whose cached number equals its 1-based slide position, in a deck where every slide after the
  // first has exactly one such field (the first slide may have one or none), is carried as a Studio slidenum:v1
  // stamp object at the position the file gave it. The stamp is a Studio slide-number box: like every Studio slide
  // number it is static text that updates when the user runs the slide numbers tool again (the 'slidenum:v1:' id
  // prefix is the slide-numbers model's ownership marker, by naming convention only). ANY deviation (a field
  // sharing its paragraph or shape with other runs, a wrong cached number, missing fields, a split or missing
  // mapped object, an id collision, an out-of-range font size, italic or underline the stamp cannot hold, a
  // malformed runner field count) vetoes the WHOLE deck: every field stays static text with the existing
  // disclosure. The veto is whole-deck because partial conversion would silently split one numbering system.
  let slideNumCarried=false;
  {
    const cands=[];
    let veto=false;const vetoWhy=new Set();let vetoAppear=null;
    (ser.slides||[]).forEach((sl,si)=>{
      (sl.nodes||[]).forEach(n=>{
        const tb=n&&n.textBody;if(!tb||!Array.isArray(tb.paragraphs))return;
        let fldRuns=0,totalRuns=0,sole=null;
        tb.paragraphs.forEach(p=>(p.runs||[]).forEach(r=>{
          if(!r||typeof r!=='object')return;
          totalRuns++;
          if(String(r.fieldType||'').toLowerCase()==='slidenum'){fldRuns++;sole=r}
        }));
        if(!fldRuns)return;
        if(fldRuns===1&&totalRuns===1&&tb.paragraphs.length===1&&sole&&typeof sole.text==='string'&&/^\d{1,3}$/.test(sole.text)&&parseInt(sole.text,10)===si+1&&n.id!==undefined&&n.id!==null)
          cands.push({si,nid:String(n.id),num:sole.text});
        else{veto=true;vetoWhy.add(totalRuns>1||tb.paragraphs.length!==1||fldRuns>1?'a slide-number field shares its text with other runs':'a slide-number field\'s cached number does not match its slide position')}
      });
    });
    const nSlides=(ser.slides||[]).length;
    const perSlide=new Map();cands.forEach(c=>{const a=perSlide.get(c.si)||[];a.push(c);perSlide.set(c.si,a)});
    let ok=nSlides>0&&cands.length>0;
    for(let si=1;ok&&si<nSlides;si++)if((perSlide.get(si)||[]).length!==1)ok=false;
    if(ok&&(perSlide.get(0)||[]).length>1)ok=false;
    if(ok&&veto)ok=false;
    // Missing metadata is the old-runner case. Present metadata is validated before conversion,
    // including its full slide domain, and counts are compared per slide rather than only in sum.
    if(ser.droppedParts!==undefined){
      const dp=ser.droppedParts;
      const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
      let well=plain(dp)&&Array.isArray(dp.slides)&&dp.slides.length===nSlides;
      if(well)for(let si=0;si<nSlides;si++){
        const pp=dp.slides[si];
        if(!plain(pp)){well=false;break}
        if(pp.slideNumFields!==undefined&&!(Number.isInteger(pp.slideNumFields)&&pp.slideNumFields>0&&pp.slideNumFields<=1000)){well=false;break}
      }
      if(!well){ok=false;docNotes.push('slide-number state not determined: the runner-reported count container or slide row is malformed (not guessed)')}
      else for(let si=0;si<nSlides;si++){
        const count=dp.slides[si].slideNumFields===undefined?0:dp.slides[si].slideNumFields;
        if(count!==(perSlide.get(si)||[]).length)ok=false;
      }
    }
    const conv=[];
    if(ok)for(const c of cands){
      const base='i'+c.si+'_'+c.nid;
      const idx=slides[c.si].objects.findIndex(o=>o.id===base||String(o.id).startsWith(base+'_'));
      const o=idx>=0?slides[c.si].objects[idx]:null;
      if(!o||o.id!==base||o.type!=='text'){ok=false;break}
      if(typeof o.text!=='string'||o.text!==c.num){ok=false;break}
      if(typeof o.x!=='number'||typeof o.y!=='number'||typeof o.w!=='number'||typeof o.h!=='number'||![o.x,o.y,o.w,o.h].every(Number.isFinite)){ok=false;break}
      if(o.fontSize!==undefined&&!(typeof o.fontSize==='number'&&o.fontSize>=12&&o.fontSize<=48)){ok=false;break}
      if(o.paragraphs!==undefined){
        const ps=o.paragraphs;
        if(!Array.isArray(ps)||ps.length!==1||!ps[0]||!Array.isArray(ps[0].runs)||ps[0].runs.length!==1){ok=false;break}
        const rs=ps[0].runs[0]||{};
        const unsupported=['italic','underline'].filter(k=>rs[k]);
        if(unsupported.length){ok=false;vetoAppear=unsupported;break}
        if(rs.bold===true)c.bold=true;
        if(typeof rs.fontFamily==='string'&&rs.fontFamily)c.fontFamily=rs.fontFamily;
        if(typeof rs.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(rs.color))c.color=rs.color;
      }
      const newId='slidenum:v1:i'+c.si+'_'+c.nid;
      if(slides.some(sl=>sl.objects.some(x=>x.id===newId))){ok=false;break}
      conv.push({c,idx,o,newId});
    }
    if(ok){
      conv.forEach(({c,idx,o,newId})=>{
        const st={id:newId,type:'text',text:c.num,x:o.x,y:o.y,w:o.w,h:o.h,
          fontSize:(typeof o.fontSize==='number'?Math.round(Math.min(48,Math.max(12,o.fontSize))*10)/10:18),
          ...(typeof (c.color||o.color)==='string'&&/^#[0-9a-fA-F]{6}$/.test(c.color||o.color)?{color:c.color||o.color}:{}),
          ...((c.bold||o.bold)?{bold:true}:{}),
          ...((c.fontFamily||o.fontFamily)?{fontFamily:c.fontFamily||o.fontFamily}:{}),
          ...(o.rotation!==undefined?{rotation:o.rotation}:{}),
          ...(o.insets?{insets:{...o.insets}}:{}),
          align:(o.align==='left'||o.align==='right'||o.align==='center'?o.align:'left'),
          dir:(o.dir==='rtl'?'rtl':'ltr')};
        slides[c.si].objects[idx]=st;
        const row=ledger.find(l=>l.slide===c.si&&String(l.id)===String(c.nid));
        if(row){
          const parts=String(row.why||'').split('; ').filter(w=>w&&w!=='field kept as plain text');
          parts.push('slide-number field carried as a Studio slide number: position kept from the file, the number updates when you run the slide numbers tool again');
          row.why=parts.join('; ');
        }
      });
      slideNumCarried=true;
    }
    if(!slideNumCarried&&cands.length&&veto)
      docNotes.push('slide-number fields kept as static text: '+[...vetoWhy].join(' and ')+' (whole-deck rule: every field must qualify, none are converted partially)');
    if(!slideNumCarried&&vetoAppear)
      docNotes.push('slide-number fields kept as static text: a field carries '+vetoAppear.join(' and ')+', which a Studio slide number cannot hold (whole-deck rule: no appearance is dropped silently)');
  }
  const tot={};ledger.forEach(l=>tot[l.result]=(tot[l.result]||0)+1);
  const refused=ledger.filter(l=>l.result==='refused').length;
  const notesIncomplete=!ser.speakerNotes||ser.speakerNotes.some(n=>n.status==='unresolved'||(n.dropped&&n.dropped.length));
  // slideFx is a runner-emitted field the host does not validate (same pattern as effects): guard before use.
  (ser.slides||[]).forEach((sl,si)=>{
    const bad='slide '+(si+1)+': transition/animation state not determined: the runner-reported field is malformed (not guessed)';
    const fx=ser.slideFx&&ser.slideFx[si];
    if(fx===undefined||fx===null)return;
    if(typeof fx!=='object'){docNotes.push(bad);return}
    const tr=fx.transition,tm=fx.timing;
    // K87: advanceMs is runner-emitted and host-unvalidated: only an integer 1000..600000 is applied (Studio's slide.advanceMs).
    if(fx.advanceMs!==undefined&&fx.advanceMs!==null){
      if(Number.isInteger(fx.advanceMs)&&fx.advanceMs>=1000&&fx.advanceMs<=600000&&slides[si]){
        slides[si].advanceMs=fx.advanceMs;
        docNotes.push('slide '+(si+1)+': automatic advance ('+fx.advanceMs/1000+' s, the PowerPoint "After" time) carried as Studio\'s automatic advance; "after previous" timing and the exact start moment are not read');
      }else docNotes.push(bad);
    }
    if(tr!==undefined&&tr!==null){
      if(typeof tr!=='object')docNotes.push(bad);
      else if(tr.state==='morph'){
        // Per-boundary truth (K39): a deck-wide "some names carried" says nothing about THIS slide. When the
        // previous and current slide share carried continuity keys, Present plays a morph between them
        // (present.js runs PresentEnter.morph on the pairs and skips the slide transition while it runs), so
        // nothing needs setting again; only the transition's own settings (kind, duration) are not carried.
        const prevObjs=si>0&&slides[si-1]?slides[si-1].objects:[];
        const keys=new Set(prevObjs.map(o=>o&&o.cont).filter(Boolean));
        const paired=keys.size>0&&(slides[si]?slides[si].objects:[]).some(o=>o&&o.cont&&keys.has(o.cont));
        docNotes.push(paired
          ?'slide '+(si+1)+': morph pairing carried as continuity keys: Present plays a morph between slides '+si+' and '+(si+1)+' on the shared pair(s); the morph transition settings (kind, duration) are not carried'
          :'slide '+(si+1)+': morph transition not carried: no pairing names on this slide boundary; set the transition again in Present');
      }
      else if(tr.state==='studio'){
        // Runner-emitted, host-unvalidated: only Studio's own fade and push (dir l|r) are applied.
        const okTr=(tr.kind==='fade'&&tr.dir===undefined)||(tr.kind==='push'&&(tr.dir==='l'||tr.dir==='r'));
        if(!okTr||!slides[si])docNotes.push(bad);
        else{
          slides[si].transition=tr.kind==='fade'?'fade':'slide';
          docNotes.push('slide '+(si+1)+': slide transition ('+tr.kind+') carried as Studio\'s '+slides[si].transition+' transition; the file\'s speed'+(tr.kind==='push'?' and push direction are':' is')+' not read, Present uses its own timing'+(tr.kind==='push'?' and reading direction':'')+', and PowerPoint playback was not run');
        }
      }
      else if(tr.state==='lost'&&typeof tr.kind==='string'&&tr.kind)docNotes.push('slide '+(si+1)+': slide transition ('+tr.kind+') not carried: the import is static; set the transition again in Present');
      else if(tr.state==='unknown'&&typeof tr.why==='string'&&tr.why)docNotes.push('slide '+(si+1)+': slide transition not determined: '+tr.why+' (not guessed)');
      else if(tr.state!=='none')docNotes.push(bad);
    }
    if(tm!==undefined&&tm!==null){
      if(typeof tm!=='object')docNotes.push(bad);
      else if(tm.state==='entrances'){
        // Runner-emitted, host-unvalidated: only the exact shape Studio writes (fade/rise/zoom/wipe, delay, duration) is applied.
        const list=tm.entrances,okEntry=(e)=>e&&typeof e==='object'&&/^[0-9]{1,9}$/.test(String(e.spid))&&(e.kind==='fade'||e.kind==='rise'||e.kind==='zoom'||e.kind==='wipe')&&Number.isInteger(e.delayMs)&&e.delayMs>=0&&e.delayMs<=5000&&Number.isInteger(e.durMs)&&e.durMs>=50&&e.durMs<=3000&&(e.start===undefined||e.start==='auto'||e.start==='click');
        if(!Array.isArray(list)||list.length===0||list.length>200||!list.every(okEntry))docNotes.push(bad);
        else{
          let applied=0;
          for(const e of list){
            const base='i'+si+'_'+e.spid;
            const hits=(slides[si]?slides[si].objects:[]).filter(o=>o&&(o.id===base||String(o.id).startsWith(base+'_'))&&!o.enter);
            hits.forEach(o=>{o.enter={kind:e.kind,delayMs:e.delayMs,durMs:e.durMs};if(e.start==='click')o.enter.start='click'});
            if(hits.length)applied++;
          }
          docNotes.push('slide '+(si+1)+': '+applied+' of '+list.length+' entrance animation(s) carried as Studio entrances (fade, rise, zoom or wipe with delay and duration; only the simple entrances, automatic or click-start, that Studio itself writes are read, and PowerPoint playback was not run)'+(applied<list.length?'; '+(list.length-applied)+' pointed at an object that was not imported and were dropped':''));
        }
      }
      else if(tm.state==='lost')docNotes.push('slide '+(si+1)+': animations or timed effects not carried: the import is static; set animations again in Present');
      else if(tm.state==='unknown'&&typeof tm.why==='string'&&tm.why)docNotes.push('slide '+(si+1)+': animations or timed effects not determined: '+tm.why+' (not guessed)');
      else if(tm.state!=='none')docNotes.push(bad);
    }
  });
  // droppedParts is a runner-emitted field the host does not validate (same pattern as effects): guard before use.
  {
    const bad='dropped package-part state not determined: the runner-reported field is malformed (not guessed)';
    const dp=ser.droppedParts;
    if(dp!==undefined&&dp!==null){
      if(typeof dp!=='object'||!Array.isArray(dp.slides))docNotes.push(bad);
      else{
        const num=(v)=>typeof v==='number'&&Number.isInteger(v)&&v>0&&v<=1000;
        dp.slides.forEach((pp,si)=>{
          if(pp===undefined||pp===null)return;
          if(typeof pp!=='object'){docNotes.push(bad);return}
          if(pp.unknown!==undefined){
            if(typeof pp.unknown==='string'&&pp.unknown)docNotes.push('slide '+(si+1)+': video, audio or comment state not determined: '+pp.unknown+' (not guessed)');
            else docNotes.push(bad);
          }
          if(pp.video!==undefined){if(num(pp.video))docNotes.push('slide '+(si+1)+': video not carried ('+pp.video+' found): the picture it is attached to imports as a static image');else docNotes.push(bad);}
          if(pp.audio!==undefined){if(num(pp.audio))docNotes.push('slide '+(si+1)+': audio not carried ('+pp.audio+' found): the picture it is attached to imports as a static image');else docNotes.push(bad);}
          if(pp.comments!==undefined){if(num(pp.comments))docNotes.push('slide '+(si+1)+': '+pp.comments+' comment(s) not carried (comments can be added again in Studio)');else docNotes.push(bad);}
          if(pp.threadedComments!==undefined){if(num(pp.threadedComments))docNotes.push('slide '+(si+1)+': '+pp.threadedComments+' threaded comment(s) not carried (comments can be added again in Studio)');else docNotes.push(bad);}
          if(pp.slideNumFields!==undefined){if(slideNumCarried){}else if(num(pp.slideNumFields))docNotes.push('slide '+(si+1)+': '+pp.slideNumFields+' slide-number field(s) imported as static text: they no longer update (set slide numbers again in Studio)');else docNotes.push(bad);}
        });
        if(dp.embeddedFonts!==undefined){
          if(!Array.isArray(dp.embeddedFonts))docNotes.push(bad);
          else{
            const names=dp.embeddedFonts.map((f)=>f&&typeof f==='object'&&typeof f.typeface==='string'&&f.typeface?f.typeface:null);
            if(names.some((n)=>n===null))docNotes.push(bad);
            else if(names.length)docNotes.push('embedded font(s) not carried: '+[...new Set(names)].join(', ')+' (text set in them uses a fallback font)');
          }
        }
        if(dp.fontsUnknown!==undefined){
          if(typeof dp.fontsUnknown==='string'&&dp.fontsUnknown)docNotes.push('embedded font state not determined: '+dp.fontsUnknown+' (not guessed)');
          else docNotes.push(bad);
        }
        if(dp.sections!==undefined){
          if(!Array.isArray(dp.sections))docNotes.push(bad);
          else{
            const names=dp.sections.map((f)=>f&&typeof f==='object'&&typeof f.name==='string'&&f.name?f.name:null);
            if(names.some((n)=>n===null))docNotes.push(bad);
            else if(names.length)docNotes.push('deck has '+names.length+' section(s) ('+names.join(', ')+'): sections are not carried');
          }
        }
        if(dp.customShows!==undefined){
          if(!Array.isArray(dp.customShows))docNotes.push(bad);
          else{
            const names=dp.customShows.map((f)=>f&&typeof f==='object'&&typeof f.name==='string'&&f.name?f.name:null);
            if(names.some((n)=>n===null))docNotes.push(bad);
            else if(names.length)docNotes.push('deck has '+names.length+' custom show(s) ('+names.join(', ')+'): custom shows are not carried; the full deck imports in file order');
          }
        }
      }
    }
  }
  if(morphCarried)docNotes.push(morphCarried+' morph pairing name(s) ("!!") carried as continuity keys: Present morphs matching pairs on adjacent slides; the morph transition settings themselves are not carried');
  if(morphDropped)docNotes.push(morphDropped+' morph pairing name(s) ("!!") dropped: the key is not a valid continuity key (not guessed)');
  docNotes.push('style inheritance beyond theme colours/fonts stays unresolved');
  const inferred=inferLocale(slides);
  if(inferred)docNotes.push('deck language set to '+inferred+' from the imported text (Hebrew letters '+(inferred==='he-IL'?'at least as many as':'fewer than')+' Latin letters); new text you add follows it and you can change it with the language button');
  return {draft:{schemaVersion:2,locale:inferred||'unknown',slides},ledger,totals:tot,docNotes,verdict:'INCOMPLETE: '+refused+' object(s) refused; '+(notesIncomplete?'speaker notes incomplete':'speaker notes plain-text subset read')+'; style inheritance partially resolved (always incomplete at this stage)'};
}

  return { mapDraft, checkWithRich, inferLocale };
});
