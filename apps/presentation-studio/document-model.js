'use strict';
// Shared editable-document model: normalizeDocument (the loader/importer normaliser), schema stamping and the helpers they use.
// Moved verbatim out of app.js (frozen original: tests/fixtures/normalize-old-884313b.js; equivalence proven by tests/document-model-regression.test.cjs).
// Browser global AIStudioDocument; Node via require. The host injects the environment so nothing here touches the DOM, storage or the clock:
//   tx(he, en): UI-language text picker, uid(): id generator, W/H: canvas size, clamp, isHex, AIStudioRich, AIStudioComments.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioDocument = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function create(env) {
const {tx,uid,W,H,clamp,isHex,AIStudioRich,AIStudioComments}=env;
/* K178/K179: text hygiene lives in richtext.js (one shared cleaner for every user-data field). */
const safeString=(s,limit=5000)=>AIStudioRich.cutText(s,limit);
const NOTES_LIMIT=20000;
const CROP_SIDES=['left','right','top','bottom'];
const INSET_SIDES=['l','t','r','b'];
const INSET_MAX=600;
// A crop side is a real number: 0..1 trims the picture, down to -9 bleeds it (picture inset inside its frame). Each axis keeps at least 1% visible and at most 10x bleed.
function validCrop(c){
 if(!c||typeof c!=='object')return false;
 // Bleed (negative side, down to -9 = image at 10% of the frame on that axis) is representable: the renderers
 // inset the picture inside its overflow-hidden box. Sums keep at least 1% visible on each axis.
 if(!(CROP_SIDES.every(k=>typeof c[k]==='number'&&Number.isFinite(c[k])&&c[k]>=-9&&c[k]<=1)&&c.left+c.right>=-9&&c.left+c.right<=.99&&c.top+c.bottom>=-9&&c.top+c.bottom<=.99))return false;
 return true;
}

function validInsets(s){
 if(!s||typeof s!=='object'||Array.isArray(s))return false;
 return INSET_SIDES.every(k=>typeof s[k]==='number'&&Number.isFinite(s[k])&&s[k]>=0&&s[k]<=INSET_MAX);
}
const normRotation=n=>{const r=((n%360)+360)%360;return Math.round(r*1000)/1000%360};
const hasV2Fields=d=>d.slides.some(s=>!!s.notes||s.objects.some(o=>!!o.rotation||!!o.crop));
const hasV3Fields=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&!!o.paragraphs));
// Declarative motion data (never executed): object.enter and slide.transition. Allow-listed kinds, clamped numbers. Stamped
// schema 6, and ONLY when motion exists, so schema 5 readers (which would drop motion on save) refuse the file instead of silently erasing it.
const ENTER_KINDS=['none','fade','rise','zoom','wipe','blur'],TRANSITION_KINDS=['none','fade','slide'];
function normEnter(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||!ENTER_KINDS.includes(v.kind)||v.kind==='none')return null;
 const num=(x,lo,hi,d)=>typeof x==='number'&&Number.isFinite(x)?Math.min(hi,Math.max(lo,Math.round(x))):d;
 const out={kind:v.kind,delayMs:num(v.delayMs,0,5000,0),durMs:num(v.durMs,50,3000,400)};
 // start: 'click' (reveal on the presenter's click) or 'auto' (plays with the slide). Absent = auto, so stored decks keep their behavior. Anything else is dropped.
 if(v.start==='click'||v.start==='auto')out.start=v.start;
 return out;
}
// K88: object.exit (exit animation). Same planners as the entrance, reversed; wipe and blur are entrance-only. start is always explicit:
// 'click' (default, hides the object on the presenter's click) or 'auto' (plays with the slide, delay counted from slide start).
// Rides schema 8 (unreleased, lane only), so no new bump.
const EXIT_KINDS=['fade','rise','zoom'];
function normExit(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||!EXIT_KINDS.includes(v.kind))return null;
 const num=(x,lo,hi,d)=>typeof x==='number'&&Number.isFinite(x)?Math.min(hi,Math.max(lo,Math.round(x))):d;
 return {kind:v.kind,delayMs:num(v.delayMs,0,5000,0),durMs:num(v.durMs,50,3000,400),start:v.start==='auto'?'auto':'click'};
}
// Continuity key: an object with the same cont string on the next slide is one continuing object (morph pair).
const normCont=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(v)?v:null;
const hasMotion=d=>d.slides.some(s=>(s.transition&&s.transition!=='none')||s.objects.some(o=>!!o.enter||!!o.exit||!!o.cont));
const hasExit=d=>d.slides.some(s=>s.objects.some(o=>!!o.exit));
const hasV5Fields=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&o.paragraphs?.some(p=>p.list==='bullet'||p.list==='number')));
const hasClickStart=d=>d.slides.some(s=>s.objects.some(o=>o.enter&&o.enter.start==='click'));
const hasMaster=d=>!!(d.master&&typeof d.master==='object'&&Array.isArray(d.master.objects)&&d.master.objects.length>0);
const hasHideMaster=d=>d.slides.some(s=>s.hideMaster===true);
// Wedge shape ('wedge': a pie slice or donut ring segment) with angleStart/angleEnd/innerRatio. Rides schema 8 (unreleased).
const hasWedge=d=>d.slides.some(s=>s.objects.some(o=>o.type==='shape'&&o.shape==='wedge'));
// K82: slide.advanceMs (automatic advance, 1 s to 10 min). Absent = manual. Rides schema 8 (not yet released), so no new bump.
const ADVANCE_MIN=1000,ADVANCE_MAX=600000;
const hasAdvance=d=>d.slides.some(s=>typeof s.advanceMs==='number');
// K98: slide.hidden (true = skipped in Present, the presenter console, HTML export and the default PDF). Absent = shown. Rides schema 8 (unreleased).
const hasHidden=d=>d.slides.some(s=>s.hidden===true);
// K99: image.alt (alternative text, up to 300 characters). Absent = none. Rides schema 8 (unreleased).
const ALT_LIMIT=300;
// K101: image.frame ('ellipse' or 'rounded'; absent = rectangle). Rides schema 8 (unreleased).
const FRAMES=['ellipse','rounded'];
// K102: deck-level talk length in whole minutes (1 to 600). Absent = no target. Rides schema 8 (unreleased).
// K104: shape.strokeDash ('dashed' or 'dotted'; absent = solid). Rides schema 8 (unreleased).
const DASHES=['dashed','dotted'];
const hasDash=d=>d.slides.some(s=>s.objects.some(o=>o.type==='shape'&&DASHES.includes(o.strokeDash)));
// K115: text.bgColor, a '#RRGGBB' fill behind the text box (absent = transparent). Rides schema 8 (unreleased).
const bgOk=v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
// K117: shape label (rect and ellipse only): label text (1..120 chars, no newline), labelColor '#RRGGBB', labelSize 8..200. Rides schema 8 (unreleased).
const labelOk=v=>typeof v==='string'&&v.length>=1&&v.length<=120&&!/[\r\n]/.test(v);
// K127: labels extended to triangle and diamond (region-placed inside the visible part of the clip shape).
const labelable=o=>o.type==='shape'&&(o.shape===undefined||['rect','ellipse','triangle','diamond'].includes(o.shape));
const hasLabel=d=>d.slides.some(s=>s.objects.some(o=>labelable(o)&&labelOk(o.label)));
const hasBgColor=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&bgOk(o.bgColor)));
// K114: text.paraSpacing, whole px (1 to 48) of space after each paragraph but the last; absent = none. Rides schema 8 (unreleased).
// K119: text.letterSpacing, whole-box extra space between characters in px (integer -5..20, 0 = none). Rides schema 8 (unreleased).
const lspOk=v=>typeof v==="number"&&Number.isFinite(v)&&Math.round(v)!==0&&v>=-5&&v<=20;
const hasLetterSpacing=d=>d.slides.some(s=>s.objects.some(o=>o.type==="text"&&lspOk(o.letterSpacing)));
// K124: text.textShadow preset ('soft' or 'hard'; absent = none) on text. Separate from object shadow. Rides schema 8 (unreleased).
const TSHADOWS=['soft','hard'];
const hasTextShadow=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&TSHADOWS.includes(o.textShadow)));
// K125: text.textOutline preset ('dark' or 'light'; absent = none) on text. Rides schema 8 (unreleased).
const TOUTLINES=['dark','light'];
const hasTextOutline=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&TOUTLINES.includes(o.textOutline)));
// K126: run-level strike (strikethrough) inside rich text paragraphs. Rides schema 8 (unreleased).
const hasLink=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&(o.paragraphs||[]).some(p=>(p.runs||[]).some(r=>typeof r.link==='string'))));
const hasArrow=d=>d.slides.some(s=>s.objects.some(o=>o.type==='shape'&&o.shape==='line'&&(o.arrowStart===true||o.arrowEnd===true)));
const hasObjLink=d=>d.slides.some(s=>s.objects.some(o=>o.type!=='text'&&typeof o.link==='string'));
const hasGroup=d=>d.slides.some(s=>s.objects.some(o=>typeof o.groupId==='string'&&o.groupId!==''));
const hasStrike=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&(o.paragraphs||[]).some(p=>(p.runs||[]).some(r=>r.strike===true))));
// K128: run-level highlight color inside rich text paragraphs. Rides schema 8 (unreleased).
const hasHighlight=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&(o.paragraphs||[]).some(p=>(p.runs||[]).some(r=>typeof r.highlight==='string'))));
// K130: run-level superscript/subscript baseline inside rich text paragraphs. Rides schema 8 (unreleased).
const hasBaseline=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&(o.paragraphs||[]).some(p=>(p.runs||[]).some(r=>r.baseline==='super'||r.baseline==='sub'))));
const psOk=v=>typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=48;
const hasParaSpacing=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&psOk(o.paraSpacing)));
// K112: text.valign ('middle' or 'bottom'; absent = top) vertical alignment of the text inside its box. Rides schema 8 (unreleased).
const VALIGNS=['middle','bottom'];
// K133: text.autofit 'shrink' (shrink text on overflow; absent = off). Rides schema 8 (unreleased).
const hasListStart=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&o.paragraphs?.some(p=>p.listStart!==undefined)));
const hasListStyle=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&o.paragraphs?.some(p=>p.listStyle!==undefined)));
// K135: paragraph.listStyle (bullet: circle|square|dash, number: alpha|roman; absent = disc/decimal). Rides schema 8 (unreleased).
const hasAutofit=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&o.autofit==='shrink'));
// PM-18b: text.isTitle true marks the slide title (reading and accessibility checks). Absent = not a title. Rides schema 8 (unreleased).
const hasTitleFlag=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&o.isTitle===true));
const hasValign=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&VALIGNS.includes(o.valign)));
// K109: text.lineSpacing, a line-height multiplier 1 to 2.5 in steps of .05 (absent = the 1.2 default). Rides schema 8 (unreleased).
const LINE_SPACING_DEFAULT=1.2;
const lsOk=v=>typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=2.5&&Math.abs(Math.round(v*20)/20-LINE_SPACING_DEFAULT)>1e-9;
const hasLineSpacing=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&lsOk(o.lineSpacing)));
// K108: shape.gradient {to:'#RRGGBB', dir:'v'|'h'|'d'} is a two-colour linear fill from `color` to `to` (v top to bottom, h left to right, d top-left to bottom-right). Not on lines. Rides schema 8 (unreleased).
const GRAD_DIRS=['v','h','d'];
const gradOk=g=>!!g&&typeof g==='object'&&isHex(g.to)&&/^#[0-9a-fA-F]{6}$/.test(g.to)&&GRAD_DIRS.includes(g.dir);
const hasGradient=d=>d.slides.some(s=>s.objects.some(o=>o.type==='shape'&&o.shape!=='line'&&gradOk(o.gradient)));
// K107: object shadow preset ('soft', 'hard' or 'glow'; absent = none) on rect and ellipse shapes and on unframed images. Rides schema 8 (unreleased).
const SHADOWS=['soft','hard','glow'];
const shadowable=o=>(o.type==='shape'&&(o.shape===undefined||o.shape==='rect'||o.shape==='ellipse'))||(o.type==='image'&&o.frame===undefined);
const hasShadow=d=>d.slides.some(s=>s.objects.some(o=>SHADOWS.includes(o.shadow)&&shadowable(o)));
const TALK_MAX=600;
// K103: image.flipH / image.flipV (true only; absent = not flipped). Rides schema 8 (unreleased).
const hasFlip=d=>d.slides.some(s=>s.objects.some(o=>(o.type==='image'||(o.type==='shape'&&['triangle','arrow'].includes(o.shape)))&&(o.flipH===true||o.flipV===true)));
// K165: deck slide size. Optional top-level `slideSize`: "4:3" (960x720); absent means 16:9 (1280x720). Rides schema 8 (unreleased).
const SLIDE_SIZES=['4:3'];
const hasSlideSize=d=>d.slideSize==='4:3';
const slideDims=d=>d&&d.slideSize==='4:3'?{w:960,h:H,ratio:'4:3'}:{w:W,h:H,ratio:'16:9'};
const hasTalk=d=>Number.isInteger(d.talkMinutes)&&d.talkMinutes>=1&&d.talkMinutes<=TALK_MAX;
const hasFrame=d=>d.slides.some(s=>s.objects.some(o=>o.type==='image'&&FRAMES.includes(o.frame)));
const hasAlt=d=>d.slides.some(s=>s.objects.some(o=>o.type==='image'&&typeof o.alt==='string'&&o.alt!==''));
const hasInsets=d=>d.slides.some(s=>s.objects.some(o=>o.type==='text'&&validInsets(o.insets)&&INSET_SIDES.some(k=>o.insets[k]!==0)));
const SCHEMA8_FEATURES=[['wedge',hasWedge],['master',hasMaster],['hideMaster',hasHideMaster],['slideSize',hasSlideSize],['objLink',hasObjLink],['arrow',hasArrow],['group',hasGroup],['clickStart',hasClickStart],['advance',hasAdvance],['exit',hasExit],['hidden',hasHidden],['alt',hasAlt],['frame',hasFrame],['talk',hasTalk],['flip',hasFlip],['dash',hasDash],['shadow',hasShadow],['gradient',hasGradient],['lineSpacing',hasLineSpacing],['letterSpacing',hasLetterSpacing],['textShadow',hasTextShadow],['textOutline',hasTextOutline],['strike',hasStrike],['link',hasLink],['highlight',hasHighlight],['baseline',hasBaseline],['autofit',hasAutofit],['listStart',hasListStart],['listStyle',hasListStyle],['valign',hasValign],['paraSpacing',hasParaSpacing],['bgColor',hasBgColor],['label',hasLabel],['titleFlag',hasTitleFlag]];
const schema8Features=d=>SCHEMA8_FEATURES.filter(([,f])=>f(d)).map(([k])=>k);
const minSchema=d=>hasWedge(d)||hasMaster(d)||hasHideMaster(d)||hasSlideSize(d)||hasObjLink(d)||hasArrow(d)||hasGroup(d)||hasClickStart(d)||hasAdvance(d)||hasExit(d)||hasHidden(d)||hasAlt(d)||hasFrame(d)||hasTalk(d)||hasFlip(d)||hasDash(d)||hasShadow(d)||hasGradient(d)||hasLineSpacing(d)||hasLetterSpacing(d)||hasTextShadow(d)||hasTextOutline(d)||hasStrike(d)||hasLink(d)||hasHighlight(d)||hasBaseline(d)||hasAutofit(d)||hasListStart(d)||hasListStyle(d)||hasValign(d)||hasParaSpacing(d)||hasBgColor(d)||hasLabel(d)||hasTitleFlag(d)?8:hasInsets(d)?7:hasMotion(d)?6:hasV5Fields(d)?5:AIStudioComments.needsV4(d)?4:hasV3Fields(d)?3:hasV2Fields(d)?2:1;
const stampSchema=d=>{const {schemaVersion,...fields}=d;return {schemaVersion:minSchema(d),...fields}};
// Loading repairs the in-memory document. The existing save path persists that document and keeps upgrade snapshots.
function checkCommentAnchors(comments,slides){
 if(!Array.isArray(comments)||!comments.length)return;
 const counts=new Map();
 for(const slide of slides){
  for(const item of [slide,...(Array.isArray(slide?.objects)?slide.objects:[])]){
   if(typeof item?.id==='string')counts.set(item.id,(counts.get(item.id)||0)+1);
  }
 }
 for(const comment of comments){
  const anchor=comment?.anchor;
  if(anchor?.type!=='slide'&&anchor?.type!=='object')continue;
  if((counts.get(anchor.slideId)||0)>1||(anchor.type==='object'&&(counts.get(anchor.objectId)||0)>1))
   throw Error(tx('עוגן תגובה מפנה למזהה כפול. יש לתקן את מזהי המקור כך שיהיו ייחודיים.','A comment targets duplicate source IDs. Make the source IDs unique and try again.'));
 }
}
const IMPORT_KEYS=[
 new Set(['schemaVersion','title','locale','slides','comments','design','talkMinutes','slideSize','master']),
 new Set(['id','title','background','objects','notes','transition','advanceMs','hidden','hideMaster']),
 new Set(['id','type','x','y','w','h','box','name','color','opacity','radius','fontSize','bold','align','dir','fontFamily','shape','stroke','strokeWidth','text','src','paragraphs','rotation','crop','alt','frame','flipH','flipV','strokeDash','shadow','gradient','lineSpacing','valign','autofit','paraSpacing','letterSpacing','textShadow','textOutline','bgColor','label','labelColor','labelSize','enter','exit','cont','insets','groupId','arrowStart','arrowEnd','link','isTitle','angleStart','angleEnd','innerRatio'])
];
const NESTED_IMPORT_KEYS={
 design:new Set(['palette']),
 palette:new Set(['foreground','background']),
 box:new Set(['x','y','w','h']),
 master:new Set(['objects']),
 crop:new Set(CROP_SIDES),
 paragraph:new Set(['runs','align','dir','list','level','listStyle','listStart']),
 run:new Set(['text',...AIStudioRich.STYLE_KEYS]),
 insets:new Set(INSET_SIDES)
};
function normalizeDocument(input,warnings=null,losses=null,unknownLosses=null){
 if(!input||typeof input!=='object'||!Array.isArray(input.slides)||input.slides.length<1||input.slides.length>100)throw Error(tx('קובץ המצגת אינו תקין','Invalid presentation JSON'));
 if(input.schemaVersion!==undefined&&![1,2,3,4,5,6,7,8].includes(input.schemaVersion))throw Error(tx('גרסת הקובץ ('+String(input.schemaVersion).slice(0,12)+') חדשה מדי לגרסה הזו','File version '+String(input.schemaVersion).slice(0,12)+' is newer than this build understands'));
 checkCommentAnchors(input.comments,input.slides);
 const docLocale=input.locale==='en-US'?'en-US':'he-IL';
 const doc={title:safeString(input.title,90)||(docLocale==='en-US'?'Untitled':'ללא כותרת'),locale:docLocale,slides:[]};
 // A finite width or height from 1 up to (not including) 10 px is kept as is, so the thin accent bars the editor itself saves (4 to 9 px) survive a reload or import. Every other value keeps the old rule: default 100 when missing, zero or not a number, then clamped to 10..max. The inspector (10) and drag-resize (30 by 18) keep their own larger limits for edits.
 const dim=(v,max)=>Number.isFinite(v)&&v>=1&&v<10?v:clamp(v||100,10,max);
 const validId=v=>typeof v==='string'&&v.length>0&&v.length<=64&&/^[A-Za-z0-9_.:-]+$/.test(v);
 const seen=new Set();
 const keepId=v=>{if(validId(v)&&!seen.has(v)){seen.add(v);return v}let n;do{n=uid()}while(seen.has(n));seen.add(n);return n};
 const warn=m=>{if(warnings&&!warnings.includes(m))warnings.push(m)};
 if(input.slideSize!==undefined&&input.slideSize!==null){
  if(input.slideSize==='4:3')doc.slideSize='4:3';
  else if(input.slideSize!=='16:9')warn(tx('גודל שקופית לא תקין הוסר, נעשה שימוש ב-16:9','An invalid slide size was dropped, 16:9 is used'));
 }
 const DW=doc.slideSize==='4:3'?960:W;
 const lose=m=>{warn(m);if(losses)losses.push(m)};
 const adjusted={geometry:0,opacityOrSize:0,style:0,colors:0,ids:0,backgrounds:0};
 const present=(record,key,value)=>Object.prototype.hasOwnProperty.call(record,key)&&value!==undefined&&value!==null;
 const unknown=IMPORT_KEYS.map(()=>new Set());
 const nested=Object.fromEntries(Object.keys(NESTED_IMPORT_KEYS).map(kind=>[kind,new Set()]));
 const names=new Set();
 const countUnknown=(record,allowed,found)=>{
  for(const key of Object.keys(record)){
   if(allowed.has(key))continue;
   found.add(key);
   if(names.size<5)names.add(key);
  }
 };
 const collectUnknown=(record,level)=>{
  if(!record||typeof record!=='object'||Array.isArray(record))return;
  const proto=Object.getPrototypeOf(record);
  if(proto!==Object.prototype&&proto!==null)return;
  countUnknown(record,IMPORT_KEYS[level],unknown[level]);
 };
 const own=(record,key)=>record&&Object.hasOwn(record,key)?record[key]:undefined;
 const collectNested=(record,kind)=>{
  if(record&&typeof record==='object'&&!Array.isArray(record))countUnknown(record,NESTED_IMPORT_KEYS[kind],nested[kind]);
 };
 collectUnknown(input,0);
 const design=own(input,'design');
 collectNested(design,'design');
 collectNested(own(design,'palette'),'palette');
 const exceeds=(value,limit)=>typeof value==='string'&&value.length>limit;
 const deckTitleCuts=Number(exceeds(input.title,90));
 let slideTitleCuts=0,textCuts=0,imageCuts=0;
 // Deck master (edit-once-apply-all): doc.master = { objects: [...] }, rendered behind every slide's own
 // objects. The objects sanitize through the same pipeline as slide objects by appending one synthetic slide
 // and lifting its result back out; warnings raised during that pass are re-labeled 'Master' (never a slide
 // number). A master that is not a plain object, or whose objects all fail validation, is dropped with a note.
 const slidesIn=input.slides.slice();
 let masterPass=false,masterWarnStart=0,masterSlideNo=-1;
 if(input.master!==undefined&&input.master!==null){
  if(!Array.isArray(input.master)&&typeof input.master==='object'&&Array.isArray(input.master.objects)){
   collectNested(input.master,'master');
   masterSlideNo=slidesIn.length;
   slidesIn.push({id:uid(),title:'',background:'#FFFFFF',objects:input.master.objects});
  }else warn(tx('מאסטר לא תקין הוסר','An invalid master was dropped'));
 }
 for(const [slideNo,original] of slidesIn.entries()){
  if(slideNo===masterSlideNo){masterPass=true;masterWarnStart=warnings?warnings.length:0}
  if(!original||!Array.isArray(original.objects)||original.objects.length>400)throw Error('Invalid slide elements');
  collectUnknown(original,1);
  if(exceeds(original.title,120))slideTitleCuts++;
  const bg=isHex(original.background)?original.background:(isHex(input.design?.palette?.background)?input.design.palette.background:'#F9F7F1');
  const slideId=original.id;
  const slide={id:keepId(slideId),title:safeString(original.title,120)||(doc.locale==='en-US'?'Slide':'שקופית'),background:bg,objects:[]};
  if(warnings){
   if(present(original,'id',slideId)&&slide.id!==slideId)adjusted.ids++;
   const background=original.background;
   if(present(original,'background',background)&&background!==slide.background)adjusted.backgrounds++;
  }
  if(original.notes!==undefined&&original.notes!==null){
   if(typeof original.notes!=='string')warn(tx('הערות דובר בשקופית '+(slideNo+1)+' אינן טקסט והוסרו','Speaker notes on slide '+(slideNo+1)+' were not text and were dropped'));
   else{if(original.notes.length>NOTES_LIMIT)warn(tx('הערות הדובר בשקופית '+(slideNo+1)+' נחתכו ל־'+NOTES_LIMIT+' תווים','Speaker notes on slide '+(slideNo+1)+' were cut to '+NOTES_LIMIT+' characters'));if(original.notes)slide.notes=safeString(original.notes,NOTES_LIMIT)}
  }
  if(original.transition!==undefined&&original.transition!==null){
   if(TRANSITION_KINDS.includes(original.transition)){if(original.transition!=='none')slide.transition=original.transition}
   else warn(tx('מעבר שקופית לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid slide transition on slide '+(slideNo+1)+' was dropped'));
  }
  if(!masterPass&&original.hideMaster!==undefined&&original.hideMaster!==null){
   if(original.hideMaster===true)slide.hideMaster=true;
   else if(original.hideMaster!==false)warn(tx('ערך הסתרת מאסטר לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid hide-master value on slide '+(slideNo+1)+' was dropped'));
  }
  if(original.advanceMs!==undefined&&original.advanceMs!==null){
   if(typeof original.advanceMs!=='number'||!Number.isFinite(original.advanceMs))warn(tx('זמן מעבר אוטומטי לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid automatic advance time on slide '+(slideNo+1)+' was dropped'));
   else{const ms=Math.min(ADVANCE_MAX,Math.max(ADVANCE_MIN,Math.round(original.advanceMs)));if(ms!==original.advanceMs)warn(tx('זמן מעבר אוטומטי בשקופית '+(slideNo+1)+' הוגבל לטווח 1 עד 600 שניות','The automatic advance time on slide '+(slideNo+1)+' was limited to 1 to 600 seconds'));slide.advanceMs=ms}
  }
  if(original.hidden!==undefined&&original.hidden!==null){
   if(original.hidden===true)slide.hidden=true;
   else if(original.hidden!==false)warn(tx('סימון הסתרה לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid hidden flag on slide '+(slideNo+1)+' was dropped'));
  }
  const notImported=[];
  for(const source of original.objects){
   collectUnknown(source,2);
   if(!source||!['text','shape','image'].includes(source.type)){notImported.push(source&&typeof source==='object'&&typeof source.type==='string'?safeString(source.type,24)||'?':'?');continue}
   collectNested(own(source,'box'),'box');
   collectNested(own(source,'crop'),'crop');
   collectNested(own(source,'insets'),'insets');
   const paragraphs=own(source,'paragraphs');
   if(source.type==='text'&&Array.isArray(paragraphs))paragraphs.forEach((paragraph,i)=>{
    if(!Object.hasOwn(paragraphs,i))return;
    collectNested(paragraph,'paragraph');
    const runs=own(paragraph,'runs');
    if(Array.isArray(runs))runs.forEach((run,j)=>{if(Object.hasOwn(runs,j))collectNested(run,'run')});
   });
   if(exceeds(source.text,8000))textCuts++;
   if(source.type==='image'&&exceeds(source.src,6_000_000))imageCuts++;
   const isNormalized=source.box&&typeof source.box==='object';
   const sx=isNormalized?Number(source.box.x)*DW:Number(source.x);
   const sy=isNormalized?Number(source.box.y)*H:Number(source.y);
   const sw=isNormalized?Number(source.box.w)*DW:Number(source.w);
   const sh=isNormalized?Number(source.box.h)*H:Number(source.h);
   const themeColor=isHex(input.design?.palette?.foreground)?input.design.palette.foreground:'#1A2943';
   const sourceId=source.id;
   const item={id:keepId(sourceId),type:source.type,x:clamp(sx||0,0,DW-10),y:clamp(sy||0,0,H-10),w:dim(sw,DW),h:dim(sh,H),color:isHex(source.color)?source.color:themeColor,opacity:clamp(((typeof source.opacity==='number'||(typeof source.opacity==='string'&&source.opacity.trim()!==''))&&Number.isFinite(Number(source.opacity)))?Number(source.opacity):1,0,1),radius:clamp(Number(source.radius)||0,0,250),fontSize:clamp(Number(source.fontSize)||(source.name==='headline'?58:isNormalized?36:40),12,120),bold:!!source.bold,align:['left','center','right'].includes(source.align)?source.align:(doc.locale==='he-IL'?'right':'left'),dir:['rtl','ltr','auto'].includes(source.dir)?source.dir:(doc.locale==='he-IL'?'rtl':'ltr'),fontFamily:['Arial','Aptos','Calibri','David','Tahoma','Segoe UI'].includes(source.fontFamily)?source.fontFamily:'Arial',shape:['rect','ellipse','line','triangle','diamond','arrow','star','pentagon','hexagon','chevron','plus','wedge'].includes(source.shape)?source.shape:(source.shape==='circle'?'ellipse':'rect'),stroke:isHex(source.stroke)?source.stroke:null,strokeWidth:clamp(Number(source.strokeWidth)||0,0,20),text:safeString(source.text,8000),src:safeString(source.src,6_000_000)};
   item.w=Math.min(item.w,DW-item.x);item.h=Math.min(item.h,H-item.y);
   if(item.type==='text'&&source.paragraphs!==undefined&&source.paragraphs!==null){
    if(!Array.isArray(source.paragraphs))warn(tx('טקסט עשיר לא תקין בשקופית '+(slideNo+1)+' הוסר, נשמר הטקסט הפשוט','Invalid rich text on slide '+(slideNo+1)+' was dropped; the plain text was kept'));
    else{const rw=[];const ps=AIStudioRich.normalize(source.paragraphs,rw,adjusted);rw.forEach(m=>warn('Slide '+(slideNo+1)+': '+m));
     // The runs are the truth. The plain `text` field is only a mirror, so it is recomputed here and a stale or edited mirror never wins.
     if(ps.some(p=>p.runs.length||p.list)){item.paragraphs=ps;item.text=AIStudioRich.plainText(ps)}}
   }
   if(item.type==='image' && !(typeof item.src==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.src))){notImported.push(typeof item.src==='string'&&/^https?:\/\//i.test(item.src)?tx('image: קישור לתמונה במקום תמונה מוטמעת PNG/JPG/WEBP','image: a link, the picture must be embedded as PNG/JPG/WEBP'):'image');continue}
   if(source.rotation!==undefined&&source.rotation!==null){
    if(typeof source.rotation==='number'&&Number.isFinite(source.rotation)){const r=normRotation(source.rotation);if(r)item.rotation=r}
    else warn(tx('זווית סיבוב לא תקינה בשקופית '+(slideNo+1)+' הוסרה','An invalid rotation on slide '+(slideNo+1)+' was dropped'));
   }
   if(source.enter!==undefined&&source.enter!==null){
    const en=normEnter(source.enter);
    if(en)item.enter=en;
    else if(!(source.enter&&source.enter.kind==='none'))warn(tx('אנימציית כניסה לא תקינה בשקופית '+(slideNo+1)+' הוסרה','An invalid entrance animation on slide '+(slideNo+1)+' was dropped'));
   }
   if(source.exit!==undefined&&source.exit!==null){
    const ex=normExit(source.exit);
    if(ex)item.exit=ex;
    else warn(tx('אנימציית יציאה לא תקינה בשקופית '+(slideNo+1)+' הוסרה','An invalid exit animation on slide '+(slideNo+1)+' was dropped'));
   }
   if(source.cont!==undefined&&source.cont!==null){
    const ck=normCont(source.cont);
    if(ck)item.cont=ck;
    else warn(tx('מפתח המשכיות לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid continuity key on slide '+(slideNo+1)+' was dropped'));
   }
   if(source.alt!==undefined&&source.alt!==null){
    if(item.type!=='image')warn(tx('טקסט חלופי נתמך רק בתמונות ובשקופית '+(slideNo+1)+' הוסר','Alt text is only supported on images and was dropped on slide '+(slideNo+1)));
    else if(typeof source.alt!=='string')warn(tx('טקסט חלופי לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid alt text on slide '+(slideNo+1)+' was dropped'));
    else{const alt=AIStudioRich.cleanText(source.alt).replace(/[\t\n\r]+/g,' ').trim();if(alt.length>ALT_LIMIT)warn(tx('הטקסט החלופי בשקופית '+(slideNo+1)+' נחתך ל־'+ALT_LIMIT+' תווים','Alt text on slide '+(slideNo+1)+' was cut to '+ALT_LIMIT+' characters'));if(alt)item.alt=alt.slice(0,ALT_LIMIT)}
   }
   if(source.crop!==undefined&&source.crop!==null){
    if(item.type==='image'&&validCrop(source.crop)){if(CROP_SIDES.some(k=>source.crop[k]!==0))item.crop=Object.fromEntries(CROP_SIDES.map(k=>[k,source.crop[k]]))}
    else warn(tx('חיתוך תמונה לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid image crop on slide '+(slideNo+1)+' was dropped'));
   }
   if(source.frame!==undefined&&source.frame!==null){
    if(item.type!=='image')warn(tx('מסגרת תמונה נתמכת רק בתמונות ובשקופית '+(slideNo+1)+' הוסרה','Picture frame is only supported on images and was dropped on slide '+(slideNo+1)));
    else if(source.frame==='rect'){}
    else if(!FRAMES.includes(source.frame))warn(tx('מסגרת תמונה לא תקינה בשקופית '+(slideNo+1)+' הוסרה','Invalid picture frame on slide '+(slideNo+1)+' was dropped'));
    else item.frame=source.frame;
   }
   if(source.label!==undefined&&source.label!==null){
    if(!labelOk(source.label))warn(tx('תווית לא תקינה בשקופית '+(slideNo+1)+' הוסרה','Invalid shape label on slide '+(slideNo+1)+' was dropped'));
    else if(!labelable(item))warn(tx('תווית נתמכת רק במלבן, באליפסה, במשולש ובמעוין ובשקופית '+(slideNo+1)+' הוסרה','Shape label is only supported on rectangles, ellipses, triangles and diamonds and was dropped on slide '+(slideNo+1)));
    else{
     item.label=source.label;
     if(source.labelColor!==undefined&&bgOk(source.labelColor))item.labelColor=source.labelColor.toUpperCase();
     else if(source.labelColor!==undefined)warn(tx('צבע תווית לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid label color on slide '+(slideNo+1)+' was dropped'));
     if(source.labelSize!==undefined&&Number.isFinite(source.labelSize)&&source.labelSize>=8&&source.labelSize<=200)item.labelSize=Math.round(source.labelSize);
     else if(source.labelSize!==undefined)warn(tx('גודל תווית לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid label size on slide '+(slideNo+1)+' was dropped'));
    }
   }
   if(source.bgColor!==undefined&&source.bgColor!==null){
    if(!bgOk(source.bgColor))warn(tx('צבע רקע לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid text box fill on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('צבע רקע נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Text box fill is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.bgColor=source.bgColor.toUpperCase();
   }
   if(source.textShadow!==undefined&&source.textShadow!==null){
    if(source.textShadow==='none'){}
    else if(!TSHADOWS.includes(source.textShadow))warn(tx('צל טקסט לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid text shadow on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('צל טקסט נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Text shadow is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.textShadow=source.textShadow;
   }
   if(source.textOutline!==undefined&&source.textOutline!==null){
    if(source.textOutline==='none'){}
    else if(!TOUTLINES.includes(source.textOutline))warn(tx('קו מתאר לטקסט לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid text outline on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('קו מתאר לטקסט נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Text outline is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.textOutline=source.textOutline;
   }
   if(source.letterSpacing!==undefined&&source.letterSpacing!==null){
    if(source.letterSpacing===0){}
    else if(typeof source.letterSpacing!=='number'||!Number.isFinite(source.letterSpacing)||source.letterSpacing<-5||source.letterSpacing>20)warn(tx('ריווח אותיות לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid letter spacing on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('ריווח אותיות נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Letter spacing is only supported on text and was dropped on slide '+(slideNo+1)));
    else if(Math.round(source.letterSpacing)!==0)item.letterSpacing=Math.round(source.letterSpacing);
   }
   if(source.isTitle!==undefined&&source.isTitle!==null){
    if(source.isTitle===false){}
    else if(source.isTitle!==true)warn(tx('סימון כותרת לא תקין בשקופית '+(slideNo+1)+' הוסר','An invalid title flag on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('סימון כותרת נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','The title flag is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.isTitle=true;
   }
   if(source.paraSpacing!==undefined&&source.paraSpacing!==null){
    if(source.paraSpacing===0){}
    else if(typeof source.paraSpacing!=='number'||!Number.isFinite(source.paraSpacing)||source.paraSpacing<0||source.paraSpacing>48)warn(tx('מרווח פסקאות לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid paragraph spacing on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('מרווח פסקאות נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Paragraph spacing is only supported on text and was dropped on slide '+(slideNo+1)));
    else if(Math.round(source.paraSpacing)>=1)item.paraSpacing=Math.round(source.paraSpacing);
   }
   if(source.autofit!==undefined&&source.autofit!==null){
    if(source.autofit==='none'){}
    else if(source.autofit!=='shrink')warn(tx('התאמת טקסט אוטומטית לא תקינה בשקופית '+(slideNo+1)+' הוסרה','Invalid text autofit on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('התאמת טקסט אוטומטית נתמכת רק בטקסט ובשקופית '+(slideNo+1)+' הוסרה','Text autofit is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.autofit='shrink';
   }
   if(source.valign!==undefined&&source.valign!==null){
    if(source.valign==='top'){}
    else if(!VALIGNS.includes(source.valign))warn(tx('יישור אנכי לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid vertical alignment on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('יישור אנכי נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Vertical alignment is only supported on text and was dropped on slide '+(slideNo+1)));
    else item.valign=source.valign;
   }
   if(source.lineSpacing!==undefined&&source.lineSpacing!==null){
    if(typeof source.lineSpacing!=='number'||!Number.isFinite(source.lineSpacing)||source.lineSpacing<1||source.lineSpacing>2.5)warn(tx('מרווח שורות לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid line spacing on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='text')warn(tx('מרווח שורות נתמך רק בטקסט ובשקופית '+(slideNo+1)+' הוסר','Line spacing is only supported on text and was dropped on slide '+(slideNo+1)));
    else if(lsOk(source.lineSpacing))item.lineSpacing=Math.round(source.lineSpacing*20)/20;
   }
   if(source.gradient!==undefined&&source.gradient!==null){
    if(!gradOk(source.gradient))warn(tx('מילוי מעבר צבע לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid gradient fill on slide '+(slideNo+1)+' was dropped'));
    else if(item.type!=='shape'||item.shape==='line')warn(tx('מעבר צבע נתמך רק בצורות (לא בקו) ובשקופית '+(slideNo+1)+' הוסר','Gradient fill is only supported on shapes other than lines and was dropped on slide '+(slideNo+1)));
    else item.gradient={to:source.gradient.to.toUpperCase(),dir:source.gradient.dir};
   }
   if(source.shadow!==undefined&&source.shadow!==null){
    if(source.shadow==='none'){}
    else if(!SHADOWS.includes(source.shadow))warn(tx('צל לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid shadow on slide '+(slideNo+1)+' was dropped'));
    else if(!shadowable(item))warn(tx('צל נתמך רק במלבן, באליפסה ובתמונה ללא מסגרת ובשקופית '+(slideNo+1)+' הוסר','Shadow is only supported on rectangle and ellipse shapes and on unframed images and was dropped on slide '+(slideNo+1)));
    else item.shadow=source.shadow;
   }
   if(source.strokeDash!==undefined&&source.strokeDash!==null){
    if(item.type!=='shape')warn(tx('סגנון קו מסגרת נתמך רק בצורות ובשקופית '+(slideNo+1)+' הוסר','Border dash style is only supported on shapes and was dropped on slide '+(slideNo+1)));
    else if(source.strokeDash==='solid'){}
    else if(!DASHES.includes(source.strokeDash))warn(tx('סגנון קו מסגרת לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid border dash style on slide '+(slideNo+1)+' was dropped'));
    else item.strokeDash=source.strokeDash;
   }
   for(const fk of ['flipH','flipV']){
    if(source[fk]===undefined||source[fk]===null)continue;
    if(!(item.type==='image'||(item.type==='shape'&&['triangle','arrow'].includes(item.shape))))warn(tx('היפוך נתמך רק בתמונות ובצורות משולש וחץ ובשקופית '+(slideNo+1)+' הוסר','Flip is only supported on images and on triangle and arrow shapes and was dropped on slide '+(slideNo+1)));
    else if(typeof source[fk]!=='boolean')warn(tx('היפוך תמונה לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid picture flip on slide '+(slideNo+1)+' was dropped'));
    else if(source[fk])item[fk]=true;
   }
   if(source.insets!==undefined&&source.insets!==null){
    if(item.type==='text'&&validInsets(source.insets)){const nz=Object.fromEntries(INSET_SIDES.map(k=>[k,clamp(Number(source.insets[k])||0,0,INSET_MAX)]));if(INSET_SIDES.some(k=>nz[k]!==0))item.insets=nz}
    else warn(tx('הוזנו שולי טקסט לא תקינים בשקופית '+(slideNo+1)+'; נשמרו ברירות המחדל','Invalid text insets on slide '+(slideNo+1)+'; kept the defaults'))
   }
   if(warnings){
    if(present(source,'id',sourceId)&&item.id!==sourceId)adjusted.ids++;
    const geometry=isNormalized?source.box:source;
    for(const [key,converted] of [['x',sx],['y',sy],['w',sw],['h',sh]]){
     const raw=geometry[key];
     // Box coordinates are compared in canvas units, including numeric strings.
     if(present(geometry,key,raw)&&(isNormalized?!(Math.abs(converted-item[key])<=1e-6):raw!==item[key]))adjusted.geometry++;
    }
    for(const key of ['opacity','radius','fontSize','strokeWidth']){
     const raw=source[key];
     if(present(source,key,raw)&&raw!==item[key])adjusted.opacityOrSize++;
    }
    for(const key of ['align','dir','fontFamily','shape']){
     const raw=source[key];
     if(present(source,key,raw)&&raw!==item[key]&&!(key==='shape'&&raw==='circle'))adjusted.style++;
    }
    for(const key of ['color','stroke']){
     const raw=source[key];
     if(present(source,key,raw)&&raw!==''&&raw!==item[key])adjusted.colors++;
    }
   }
   if(source.link!==undefined&&source.link!==null){
    if(item.type==='text')warn(tx('קישור על תיבת טקסט נשמר ברמת הטקסט בלבד ובשקופית '+(slideNo+1)+' הוסר','A link on a text box is only kept on its text runs and was dropped on slide '+(slideNo+1)));
    else if(typeof source.link==='string'&&AIStudioRich.isLink(source.link))item.link=source.link.trim();
    else warn(tx('קישור לא תקין על אובייקט בשקופית '+(slideNo+1)+' הוסר','An invalid object link on slide '+(slideNo+1)+' was dropped (only https and #slide:N are kept)'));
   }
   for(const ak of ['arrowStart','arrowEnd']){
    if(source[ak]===undefined||source[ak]===null)continue;
    if(!(item.type==='shape'&&item.shape==='line'))warn(tx('ראש חץ נתמך רק בקו ובשקופית '+(slideNo+1)+' הוסר','Arrowheads are only supported on a line and were dropped on slide '+(slideNo+1)));
    else if(typeof source[ak]!=='boolean')warn(tx('ראש חץ לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid arrowhead on slide '+(slideNo+1)+' was dropped'));
    else if(source[ak])item[ak]=true;
   }
   // Wedge (pie/donut slice): angleStart/angleEnd in degrees (0 = top, clockwise, span 1..360) and
   // innerRatio (0 = pie, up to 0.9 = donut). Only on shape 'wedge'; invalid parameters fail safe to rect.
   if(item.type==='shape'&&item.shape==='wedge'){
    const a1=source.angleStart,a2=source.angleEnd,ir=source.innerRatio===undefined||source.innerRatio===null?0:source.innerRatio;
    if(typeof a1==='number'&&Number.isFinite(a1)&&typeof a2==='number'&&Number.isFinite(a2)&&a1>=0&&a1<360&&a2>0&&a2<=360&&a2-a1>=1&&typeof ir==='number'&&Number.isFinite(ir)&&ir>=0&&ir<=0.9){
     item.angleStart=a1;item.angleEnd=a2;if(ir>0)item.innerRatio=ir;
    }else{item.shape='rect';warn(tx('פרמטרי פלח לא תקינים בשקופית '+(slideNo+1)+'; הצורה נשמרה כמלבן','Invalid wedge parameters on slide '+(slideNo+1)+'; the shape was kept as a rectangle'))}
   }else if((source.angleStart!==undefined&&source.angleStart!==null)||(source.angleEnd!==undefined&&source.angleEnd!==null)||(source.innerRatio!==undefined&&source.innerRatio!==null)){
    warn(tx('זוויות פלח נתמכות רק בצורת פלח ובשקופית '+(slideNo+1)+' הוסרו','Wedge angles are only supported on a wedge shape and were dropped on slide '+(slideNo+1)));
   }
   if(source.groupId!==undefined&&source.groupId!==null){
    if(typeof source.groupId==='string'&&source.groupId!==''&&source.groupId.length<=64)item.groupId=source.groupId;
    else warn(tx('מזהה קבוצה לא תקין בשקופית '+(slideNo+1)+' הוסר','Invalid group id on slide '+(slideNo+1)+' was dropped'));
   }
   slide.objects.push(item);
  }
  {const gc={};for(const o of slide.objects)if(o.groupId)gc[o.groupId]=(gc[o.groupId]||0)+1;let lone=0;for(const o of slide.objects)if(o.groupId&&gc[o.groupId]<2){delete o.groupId;lone++}if(lone)warn(tx('קבוצה עם אובייקט יחיד בשקופית '+(slideNo+1)+' פורקה','A one-object group on slide '+(slideNo+1)+' was ungrouped'))}
  if(masterPass){
   if(slide.objects.length)doc.master={objects:slide.objects};
   else warn(tx('למאסטר לא נותרו אובייקטים תקינים והוא הוסר','The master had no valid objects and was dropped'));
   if(warnings)for(let wi=masterWarnStart;wi<warnings.length;wi++)warnings[wi]=String(warnings[wi]).split('Slide '+(masterSlideNo+1)).join('Master').split('שקופית '+(masterSlideNo+1)).join('מאסטר');
   continue;
  }
  if(notImported.length){const names=[...new Set(notImported)].slice(0,5).join(', ');lose(tx('בשקופית '+(slideNo+1)+' לא יובאו '+notImported.length+' אובייקטים לא נתמכים או לא תקינים ('+names+'). קובץ המקור לא שונה','On slide '+(slideNo+1)+', '+notImported.length+' unsupported or invalid objects were not imported ('+names+'). Your original file is unchanged'))}
  doc.slides.push(slide);
 }
 const comments=AIStudioComments.normalize(input.comments,doc.slides,{warn,lose});
 if(comments?.length)doc.comments=comments;
 if(input.talkMinutes!==undefined&&input.talkMinutes!==null){
  if(Number.isInteger(input.talkMinutes)&&input.talkMinutes>=1&&input.talkMinutes<=TALK_MAX)doc.talkMinutes=input.talkMinutes;
  else warn(tx('אורך ההרצאה אינו תקין והוסר','An invalid talk length was dropped'));
 }
 const stamped=stampSchema(doc);
 if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasWedge(doc)&&![hasMaster,hasHideMaster,hasSlideSize,hasObjLink,hasArrow,hasGroup,hasLink,hasListStart,hasListStyle,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit,hasTitleFlag].some(f=>f(doc)))warn(tx('צורת פלח (עוגה או טבעת) דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A wedge shape (pie or donut slice) needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasMaster(doc)&&![hasWedge,hasHideMaster,hasSlideSize,hasObjLink,hasArrow,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('מאסטר מצגת דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A deck master needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasHideMaster(doc)&&![hasWedge,hasMaster,hasSlideSize,hasObjLink,hasArrow,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('הסתרת אובייקטי מאסטר דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Hiding master objects needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasSlideSize(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('גודל שקופית 4:3 דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A 4:3 slide size needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasObjLink(doc)&&![hasWedge,hasMaster,hasHideMaster,hasArrow,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('קישור על אובייקט דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','An object link needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasArrow(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('ראש חץ בקו דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Line arrowheads need schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasGroup(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('קיבוץ אובייקטים דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Object groups need schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasLink(doc)&&![hasWedge,hasMaster,hasHideMaster,hasGroup,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('קישור בטקסט דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A text link needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasListStart(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('מספר התחלה לרשימה דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A list start number needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasListStyle(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('סגנון רשימה דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','List style needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasAutofit(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('התאמת טקסט אוטומטית דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Text autofit needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasBaseline(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('כתב עילי או תחתי דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Superscript or subscript needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasHighlight(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasBaseline,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('הדגשת טקסט דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Text highlight needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasStrike(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasBaseline,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('קו חוצה דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Strikethrough needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasTextOutline(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('קו מתאר לטקסט דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Text outline needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasTextShadow(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('צל טקסט דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Text shadow needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasLetterSpacing(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('ריווח אותיות דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Letter spacing needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasLabel(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('תווית לצורה דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Shape label needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasBgColor(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('צבע רקע לטקסט דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Text box fill needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasParaSpacing(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('מרווח פסקאות דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Paragraph spacing needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasValign(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('יישור אנכי דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Vertical alignment needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasLineSpacing(doc)&&![hasWedge,hasMaster,hasHideMaster,hasObjLink,hasArrow,hasLink,hasGroup,hasListStart,hasListStyle,hasAutofit,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('מרווח שורות דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Line spacing needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasGradient(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasShadow(doc)&&!hasDash(doc)&&!hasFlip(doc)&&!hasTalk(doc)&&!hasFrame(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('מעבר צבע דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Gradient fill needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasShadow(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasDash(doc)&&!hasFlip(doc)&&!hasTalk(doc)&&!hasFrame(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('צל דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Shadow needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasDash(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasFlip(doc)&&!hasTalk(doc)&&!hasFrame(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('סגנון קו מסגרת דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Border dash style needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasFlip(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasTalk(doc)&&!hasFrame(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('היפוך תמונה דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Picture flip needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasTalk(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasFrame(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('אורך הרצאה דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Talk length needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasFrame(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasAlt(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('מסגרת תמונה דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Picture frames need schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasAlt(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasHidden(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('טקסט חלופי דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Alt text needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasHidden(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasAdvance(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('הסתרת שקופית דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Hidden slides need schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasAdvance(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasClickStart(doc)&&!hasExit(doc))warn(tx('מעבר אוטומטי בין שקופיות דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Automatic slide advance needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasExit(doc)&&!hasLink(doc)&&!hasArrow(doc)&&!hasObjLink(doc)&&!hasGroup(doc)&&!hasClickStart(doc)&&!hasAdvance(doc))warn(tx('אנימציית יציאה דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Exit animations need schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8&&hasTitleFlag(doc)&&![hasWedge,hasMaster,hasHideMaster,hasSlideSize,hasObjLink,hasArrow,hasGroup,hasLink,hasListStart,hasAutofit,hasBaseline,hasHighlight,hasStrike,hasTextOutline,hasTextShadow,hasLetterSpacing,hasLabel,hasBgColor,hasParaSpacing,hasValign,hasLineSpacing,hasGradient,hasShadow,hasDash,hasFlip,hasTalk,hasFrame,hasAlt,hasHidden,hasAdvance,hasClickStart,hasExit].some(f=>f(doc)))warn(tx('סימון כותרת דורש גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','A title flag needs schema 8, so this deck will be saved as schema 8.'));
 else if(stamped.schemaVersion===8&&input.schemaVersion!==8)warn(tx('התחלה בלחיצה דורשת גרסת סכימה 8, ולכן המצגת תישמר בגרסה 8.','Click-start animations need schema 8, so this deck will be saved as schema 8.'));
 if(stamped.schemaVersion===7&&input.schemaVersion!==7)warn(tx('שולי טקסט דורשים גרסת סכימה 7, ולכן המצגת תישמר בגרסה 7.','Text insets need schema 7, so this deck will be saved as schema 7.'));
 if(stamped.schemaVersion===6&&input.schemaVersion!==6)warn(tx('אנימציות דורשות גרסת סכימה 6, ולכן המצגת תישמר בגרסה 6.','Animations need schema 6, so this deck will be saved as schema 6.'));
 if(stamped.schemaVersion===5&&input.schemaVersion!==5)warn(tx('רשימות דורשות גרסת סכימה 5, ולכן המצגת תישמר בגרסה 5.','Lists need schema 5, so this deck will be saved as schema 5.'));
 if(stamped.schemaVersion===4&&input.schemaVersion!==4&&input.schemaVersion!==5)warn(tx('תגובות דורשות גרסת סכימה 4, ולכן המצגת תישמר בגרסה 4.','Comments need schema 4, so this deck will be saved as schema 4.'));
 const [deckFields,slideFields,objectFields]=unknown.map(keys=>keys.size);
 const nestedSize=(kind)=>(nested[kind]||new Set()).size;
 const [designFields,paletteFields,boxFields,cropFields,paragraphFields,runFields,insetsFields,masterFields]=['design','palette','box','crop','paragraph','run','insets','master'].map(nestedSize);
 const nestedFields=designFields+paletteFields+boxFields+cropFields+paragraphFields+runFields+insetsFields+masterFields;
 const totalFields=deckFields+slideFields+objectFields+nestedFields;
 if(totalFields&&(warnings||losses||unknownLosses)){
  const examples=[...names].map(key=>'"'+key.slice(0,24).replace(/[\r\n\u2028\u2029]/g,' ')+'"').join(', ');
  const nestedBreakdown=nestedFields?tx(
   `, ${designFields} בעיצוב, ${paletteFields} בפלטה, ${boxFields} בתיבות, ${cropFields} בחיתוכים, ${paragraphFields} בפסקאות, ${runFields} בקטעי טקסט`+(insetsFields?`, ${insetsFields} בשולי טקסט`:'')+(masterFields?`, ${masterFields} במאסטר`:''),
   `, ${designFields} design, ${paletteFields} palette, ${boxFields} box, ${cropFields} crop, ${paragraphFields} paragraph, ${runFields} run`+(insetsFields?`, ${insetsFields} insets`:'')+(masterFields?`, ${masterFields} master`:'')
  ):'';
  const message=tx(
   `${totalFields} שדות לא מוכרים לא יובאו (${deckFields} במצגת, ${slideFields} בשקופיות, ${objectFields} באובייקטים${nestedBreakdown}). שדות אלה לא יישמרו. שמות: ${examples}`,
   `${totalFields} distinct unknown fields were not imported (${deckFields} deck, ${slideFields} slide, ${objectFields} object${nestedBreakdown}). These fields will not be saved. Names: ${examples}`
  );
  lose(message);
  if(unknownLosses)unknownLosses.push(message);
 }
 const totalCuts=deckTitleCuts+slideTitleCuts+textCuts+imageCuts;
 if(totalCuts&&warnings)warn(tx(
  `${totalCuts} ערכים קוצרו (${textCuts} טקסטים, ${deckTitleCuts} כותרות מצגת, ${slideTitleCuts} כותרות שקופית, ${imageCuts} תמונות).`,
  `${totalCuts} values were truncated (${textCuts} object text, ${deckTitleCuts} deck titles, ${slideTitleCuts} slide titles, ${imageCuts} images).`
 ));
 const {geometry,opacityOrSize,style,colors,ids,backgrounds}=adjusted;
 const totalAdjusted=geometry+opacityOrSize+style+colors+ids+backgrounds;
 if(totalAdjusted)warn(tx(
  `${totalAdjusted} ערכים הותאמו (${geometry} גאומטריה, ${opacityOrSize} אטימות או גודל, ${style} סגנון, ${colors} צבעים, ${ids} מזהים, ${backgrounds} רקעים).`,
  `${totalAdjusted} values were adjusted (${geometry} geometry, ${opacityOrSize} opacity or size, ${style} style, ${colors} colors, ${ids} IDs, ${backgrounds} backgrounds).`
 ));
 return stamped;
}
return {hasTitleFlag,hasWedge,schema8Features,SLIDE_SIZES,slideDims,hasSlideSize,VALIGNS,LINE_SPACING_DEFAULT,GRAD_DIRS,SHADOWS,DASHES,TALK_MAX,FRAMES,ALT_LIMIT,normalizeDocument,normExit,stampSchema,minSchema,validCrop,validInsets,normRotation,safeString,NOTES_LIMIT,CROP_SIDES,INSET_SIDES,INSET_MAX};
  }
  return { create };
});
