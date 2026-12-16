/* AI Studio Presentation Editor — local-only, no AI/API calls. */
(() => {
'use strict';
const {AIStudioComments,AIStudioDocument}=window;
let W=1280;const H=720;
// K166: the slide width follows the deck (4:3 = 960, default 1280). Called before anything is laid out.
// K167: in a narrower (4:3) deck, nothing a command adds or moves may stay past the right edge (templates and layouts are drawn for 1280).
function clampDeckToWidth(){for(const sl of doc.slides)for(const o of sl.objects){if(!(o.x+o.w>W))continue;o.x=Math.max(0,Math.min(o.x,W-10));o.w=Math.max(10,Math.min(o.w,W-o.x))}}
function applySlideSize(){W=(doc&&doc.slideSize==='4:3')?960:1280;document.documentElement.style.setProperty('--slide-w',W+'px');if(W===960)document.documentElement.setAttribute('data-slide-size','4:3');else document.documentElement.removeAttribute('data-slide-size')}
const $=id=>document.getElementById(id);
const uid=()=>Math.random().toString(36).slice(2,10);
const clone=x=>structuredClone(x);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const isHex=s=>/^#[0-9a-fA-F]{6}$/.test(s||'');
const he={layoutBtn:'פריסות שקופית',jumpProps:'מאפיינים ↓',jumpSlide:'↑ חזרה לשקופית',guide:'מדריך התחלה',projects:'ספריית מצגות',quality:'בדיקת איכות',present:'הצג',masterMode:'מאסטר',newDeck:'＋ מצגת חדשה',open:'פתיחת גיבוי',save:'שמירת גיבוי',export:'ייצוא PPTX',workspace:'WORKSPACE',slides:'שקופיות',newSlide:'הוסף שקופית',hintTitle:'רעיון → מצגת',hintText:'אפשר לייבא כאן JSON שנוצר באמצעות Presentation Director או GPT.',getPrompt:'העתק פרומפט ל־GPT ←',autosaved:'נשמר מקומית',text:'טקסט',shape:'צורה',image:'תמונה',duplicate:'שכפל',delete:'מחק',editing:'EDITOR CANVAS',tips:'Shift+לחיצה לבחירה מרובה · גרור ליישור חכם · לחיצה כפולה לעריכת טקסט',canvasGuide:'16:9 · 1280 × 720 · כל האלמנטים ניתנים לעריכה',fit:'התאם',localNote:'העריכה והשמירה מתבצעות בדפדפן שלך. אין קריאות AI או העלאות לענן.',design:'DESIGN',properties:'מאפיינים',element:'אלמנט',slide:'שקופית',freeEdits:'עריכה בלי מכסה',noToken:'כל עריכה, שמירה וייצוא פועלים מקומית — ללא טוקנים.'};
const en={layoutBtn:'Slide layouts',jumpProps:'Properties ↓',jumpSlide:'↑ Back to slide',guide:'Guided start',projects:'Project library',quality:'Quality review',present:'Present',masterMode:'Master',newDeck:'+ New deck',open:'Open backup',save:'Save backup',export:'Export PPTX',workspace:'WORKSPACE',slides:'Slides',newSlide:'Add slide',hintTitle:'Idea → slides',hintText:'Import a deck JSON made with Presentation Director or GPT.',getPrompt:'Copy prompt for GPT →',autosaved:'Saved locally',text:'Text',shape:'Shape',image:'Image',duplicate:'Duplicate',delete:'Delete',editing:'EDITOR CANVAS',tips:'Shift+click to multi-select · drag to snap · double click to edit text',canvasGuide:'16:9 · 1280 × 720 · Every element stays editable',fit:'Fit',localNote:'All editing and saving stays in your browser. No AI calls or cloud uploads.',design:'DESIGN',properties:'Properties',element:'Element',slide:'Slide',freeEdits:'Edit without quotas',noToken:'Every edit, save and export works locally — without AI tokens.'};
Object.assign(he,{gateLogout:'יציאה',slideScrollCue:'גללו לשקופיות נוספות'});
Object.assign(he,{importPowerPoint:'ייבוא PowerPoint (PPTX)'});
Object.assign(en,{importPowerPoint:'Import PowerPoint (PPTX)'});
Object.assign(en,{gateLogout:'Log out',slideScrollCue:'Scroll for more slides'});
const PPTX_ALT_ON=new URLSearchParams(location.search).get('pptx-alt')==='1';/* PM-18c: carry picture alt text on PPTX import, default off */
const CLOUD_ON=new URLSearchParams(location.search).get('cloud')==='1'&&!!window.AIStudioCloud;
if(CLOUD_ON){he.localNote='העריכה והשמירה האוטומטית מתבצעות בדפדפן שלך. ענן (ניסיוני) שולח מצגת לשרת רק כשאתה לוחץ על שמירה בענן. אין קריאות AI.';en.localNote='Editing and autosave stay in your browser. Cloud (experimental) sends a deck to the server only when you press save to cloud. No AI calls.'}
const tx=(h,e)=>uiLang==='he'?h:e;
const palettes=[{name:'Midnight Mint',bg:'#101C32',fg:'#FFFFFF',accent:'#4CE0BD'},{name:'Ivory Editorial',bg:'#F9F7F1',fg:'#19263D',accent:'#6259DF'},{name:'Lavender Calm',bg:'#EFEDFF',fg:'#252448',accent:'#7865E9'},{name:'Sage & Stone',bg:'#E8F3EE',fg:'#183E3A',accent:'#1E8A78'},{name:'Warm Sand',bg:'#FCF1E3',fg:'#2F3145',accent:'#D8875D'}];
// New text follows the deck language: Hebrew decks read right to left, English decks left to right. Existing objects, templates and imports are not touched.
const textDir=locale=>locale==='en-US'?{align:'left',dir:'ltr'}:{align:'right',dir:'rtl'};
const text=(value,x,y,w,h,size,color='#19263D',weight=500,extra={})=>({id:uid(),type:'text',text:value,x,y,w,h,fontSize:size,color,bold:weight>=700,align:'right',dir:'rtl',fontFamily:'Arial',...extra});
const shape=(x,y,w,h,color,radius=16,extra={})=>({id:uid(),type:'shape',shape:'rect',x,y,w,h,color,radius,opacity:1,...extra});
function makeDemo(){
 const slides=[];
 slides.push({id:uid(),title:'פתיחה',background:'#111D33',objects:[
  shape(0,0,1280,11,'#4CE0BD',0),shape(1040,80,95,95,'#4CE0BD',50,{opacity:.15}),shape(945,180,180,180,'#6059D8',110,{opacity:.25}),
  text('AI STUDIO / PRESENTATIONS',76,67,600,32,22,'#65E3C5',700,{align:'left',dir:'ltr'}),
  text('הענן משנה את הדרך\nשבה אנחנו חושבים.',105,212,1020,225,73,'#FFFFFF',700,{isTitle:true}),
  text('מבט חדש על אבטחה, אחריות ומה שביניהן',105,490,990,65,30,'#C9D3EA',400),
  shape(101,611,102,6,'#4CE0BD',3),text('01 / 05',104,634,260,30,20,'#8B9BB3',400,{align:'left',dir:'ltr'})]});
 slides.push({id:uid(),title:'האחריות משותפת',background:'#F9F7F1',objects:[
  text('העיקרון',88,66,400,42,24,'#6C61E2',700),
  text('האחריות לא נעלמת בענן.',88,140,1100,92,64,'#1A2943',700,{isTitle:true}),
  text('לכל צד יש תפקיד. האבטחה מתחילה בהבנת הגבולות.',90,246,1080,53,28,'#758197',400),
  shape(90,361,527,213,'#FFFFFF',24,{stroke:'#E6E5EB',strokeWidth:2}),shape(655,361,527,213,'#FFFFFF',24,{stroke:'#E6E5EB',strokeWidth:2}),
  shape(112,389,9,64,'#665BE4',4),shape(677,389,9,64,'#24B999',4),
  text('ספק הענן',146,398,440,54,37,'#182740',700),text('אבטחת התשתית שהוא מפעיל',146,479,434,54,25,'#707B91'),
  text('הלקוח',711,398,430,54,37,'#182740',700),text('זהויות, הגדרות ונתונים',711,479,430,54,25,'#707B91') ]});
 slides.push({id:uid(),title:'המספרים מספרים',background:'#EFEDFF',objects:[
  text('רגע של פרספקטיבה',87,66,950,44,25,'#6459D0',700),
  text('שיפור גדול מתחיל\nבשינוי אחד קטן.',88,143,995,175,65,'#252448',700,{isTitle:true}),
  shape(91,416,320,178,'#FFFFFF',21),shape(448,416,320,178,'#FFFFFF',21),shape(805,416,320,178,'#FFFFFF',21),
  text('01',117,446,240,75,67,'#6052D7',700,{align:'center',dir:'ltr'}),text('להגדיר מדיניות',109,539,268,37,23,'#42405C',700,{align:'center'}),
  text('02',473,446,240,75,67,'#6052D7',700,{align:'center',dir:'ltr'}),text('לאמת הרשאות',466,539,268,37,23,'#42405C',700,{align:'center'}),
  text('03',832,446,240,75,67,'#6052D7',700,{align:'center',dir:'ltr'}),text('לנטר ברציפות',820,539,277,37,23,'#42405C',700,{align:'center'})]});
 slides.push({id:uid(),title:'מסלול עבודה',background:'#F9F7F1',objects:[
  text('הדרך קדימה',88,67,1050,54,27,'#786BE3',700),text('שלושה צעדים. כיוון אחד.',86,156,1120,91,64,'#1A2943',700,{isTitle:true}),
  shape(140,395,1000,4,'#D7D2F3',2),
  shape(175,355,82,82,'#6860DA',41),shape(570,355,82,82,'#6860DA',41),shape(965,355,82,82,'#6860DA',41),
  text('1',183,373,67,49,33,'#FFFFFF',700,{align:'center',dir:'ltr'}),text('2',578,373,67,49,33,'#FFFFFF',700,{align:'center',dir:'ltr'}),text('3',973,373,67,49,33,'#FFFFFF',700,{align:'center',dir:'ltr'}),
  text('מבינים',126,480,190,50,32,'#1D2B47',700,{align:'center'}),text('מגדירים',517,480,190,50,32,'#1D2B47',700,{align:'center'}),text('משפרים',920,480,190,50,32,'#1D2B47',700,{align:'center'}),
  text('מזהים מה באחריותנו',84,549,290,42,22,'#7D8798',400,{align:'center'}),text('בונים תהליכים ברורים',478,549,288,42,22,'#7D8798',400,{align:'center'}),text('בודקים ולומדים',878,549,290,42,22,'#7D8798',400,{align:'center'})]});
 slides.push({id:uid(),title:'סיכום',background:'#142139',objects:[
  shape(0,0,16,720,'#51DFC1',0),text('THE TAKEAWAY',90,105,860,47,24,'#52E3C7',700,{dir:'ltr',align:'left'}),
  text('הטכנולוגיה משתנה.\nהאחריות נשארת.',95,213,1090,193,76,'#FFFFFF',700,{isTitle:true}),
  text('להתחיל להבין. להמשיך לבנות.',99,500,1050,65,31,'#C9D4E9',400),
  shape(99,608,87,8,'#51DFC1',4),text('AI STUDIO · 2026',101,640,440,28,18,'#8F9EB9',400,{align:'left',dir:'ltr'})]});
 return {schemaVersion:1,title:'אבטחת ענן · מסע קצר',locale:'he-IL',slides};
}
const {normalizeDocument,stampSchema,schema8Features,validCrop,normRotation,safeString,NOTES_LIMIT,CROP_SIDES}=AIStudioDocument.create({tx,uid,W,H,clamp,isHex,AIStudioRich,AIStudioComments});
const richDefaults=o=>({align:o.align||textDir(doc.locale).align,dir:o.dir||(doc.locale.startsWith('he')?'rtl':'ltr'),bold:!!o.bold,color:o.color,fontSize:o.fontSize,fontFamily:o.fontFamily||'Arial'});
const isPlainModel=ps=>ps.every(p=>!p.align&&!p.dir&&!p.list&&p.runs.every(r=>AIStudioRich.STYLE_KEYS.every(k=>r[k]===undefined)));
// Runs win over a stale plain mirror, on every write as well as every read.
const mirrorAll=d=>{for(const s of d.slides)for(const o of s.objects)if(o.type==='text'&&o.paragraphs)o.text=AIStudioRich.plainText(o.paragraphs)};
let doc=makeDemo();
// Repairs stay on screen until dismissed (a toast would be gone before it could be read, or replaced by the next one).
const showWarnings=w=>{if(!w.length){/* A load with nothing to report must not leave the previous deck's notice on screen */document.getElementById('repairNotice')?.remove();placeToast();return}let box=document.getElementById('repairNotice');if(!box){box=document.createElement('div');box.id='repairNotice';box.className='repair-notice';box.setAttribute('role','alert');(document.getElementById('app')||document.body).appendChild(box)}
 const list=document.createElement('ul');for(const m of w){const li=document.createElement('li');li.textContent=m;list.appendChild(li)}
 const head=document.createElement('strong');head.textContent=tx('הערות על שינויים שנעשו בעת טעינת המצגת. מצב השמירה מוצג בנפרד:','Notes on changes made while loading this deck. Save status is shown separately:');
 const close=document.createElement('button');close.type='button';close.textContent=tx('הבנתי','Dismiss');close.onclick=()=>{box.remove();placeToast()};
 box.replaceChildren(head,list,close);placeToast()};
/* A load notice belongs to the deck it describes: it is kept with that document and shown only when the deck becomes the active one, so a failed or refused load leaves the open deck's notice alone. */
const noticeFor=new WeakMap();
const publishNotice=d=>{lossyHold=lossyDocs.has(d);showWarnings(noticeFor.get(d)||[]);applyLossyView()};
// Read-only view for a deck whose stored images could not be loaded: editing surfaces are inert, the reason stays on screen (no dismiss), JSON export is the RAW stored original,
// and the only way forward is an explicit, confirmed cleaned copy as a NEW project. The stored record is never rewritten from the cleaned model.
function applyLossyView(){
 const ws=document.querySelector('#app>.workspace');if(ws&&!heldState)ws.inert=lossyHold;
 const t=$('deckTitle');if(t)t.readOnly=lossyHold;
 const box=document.getElementById('repairNotice');if(!box||!lossyHold)return;
 box.querySelectorAll('button').forEach(b=>b.remove());
 const b=document.createElement('button');b.type='button';b.id='lossyCopyBtn';b.textContent=tx('שמור עותק נקי כמצגת חדשה','Save a cleaned copy as a new deck');
 b.onclick=async()=>{
  if(!confirm(tx('העותק החדש יהיה בלי התמונות הפגומות. המצגת המקורית נשארת כפי שהיא. להמשיך?','The new deck will NOT contain the malformed images. The original deck stays exactly as it is. Continue?')))return;
  try{const copy=clone(stampSchema(doc));copy.title=(copy.title||'').slice(0,70)+tx(' (עותק נקי)',' (cleaned copy)');await projectStore.create(copy);await refreshProjectCounter();toast(tx('נוצר עותק נקי בספרייה. המקור לא שונה','Cleaned copy created in the library. The original is unchanged'))}
  catch{toast(tx('יצירת העותק נכשלה. המקור לא שונה','Could not create the copy. The original is unchanged'))}};
 box.append(b)}
// A stored deck whose images the strict model cannot hold (for example a malformed data URL from an older build) must not be re-saved without them.
// The library record stays byte for byte as stored; the deck opens for viewing, autosave is held for it, and the notice says so.
const lossyDocs=new WeakSet();let lossyHold=false;
const countImages=input=>{let n=0;if(input&&Array.isArray(input.slides))for(const sl of input.slides)if(sl&&Array.isArray(sl.objects))for(const o of sl.objects)if(o&&o.type==='image')n+=1;return n};
const loadDocument=input=>{const w=[];const d=normalizeDocument(input,w);
 const rawImages=countImages(input),keptImages=countImages(d);
 if(keptImages<rawImages){lossyDocs.add(d);w.push(tx((rawImages-keptImages)+' תמונות במצגת שמורה אינן תקינות ולא נטענו. הגרסה השמורה לא שונתה, והעריכה במצגת הזו מושהית כדי שלא יאבדו. ייצא או שכפל את המצגת כדי להמשיך.',(rawImages-keptImages)+' image(s) in this saved deck are malformed and were not loaded. The stored version is unchanged, and editing is paused for this deck so they are not lost. Export or duplicate the deck to continue.'))}
 noticeFor.set(d,w);return d};
// Import: content the editor cannot hold is listed first. Cancelling changes nothing (the open deck and the source file stay as they are).
const loadImport=(input,reviewLosses=null)=>{const w=[],lost=[],unknownLosses=[];const d=normalizeDocument(input,w,lost,unknownLosses);
 if(lost.length&&!window.confirm(lost.join('\n')+tx('\n\nאם תבטל, שום דבר לא ישתנה והקובץ המקורי נשאר כפי שהוא. לייבא בלי הפריטים האלה?','\n\nIf you cancel, nothing changes and your original file stays as it is. Import without these items?'))){toast(tx('הייבוא בוטל. לא בוצע שינוי','Import cancelled. Nothing was changed'));return null}
 if(reviewLosses)reviewLosses.push(...unknownLosses);
 noticeFor.set(d,w);return d};
let kbMode=false;/* true while the last input was the keyboard: only then is focus handed back to a canvas element that a re-render replaced */
// UI language is a preference, separate from deck content. Read and written defensively: denied or unreadable storage falls back to Hebrew and never blocks the app.
function loadUiLang(){try{const v=localStorage.getItem('ai-studio-ui-lang');return v==='en'||v==='he'?v:'he'}catch{return 'he'}}
function saveUiLang(){try{localStorage.setItem('ai-studio-ui-lang',uiLang)}catch{}}
let slideIndex=0,selectedId=null,uiLang=loadUiLang(),zoomFactor=1,stageScale=.75,inspectorMode='element';
let history=[],future=[],toastTimer,drag=null,inlineEdit=null,saveTimer;
 let slideMulti=new Set(),slideMultiProject=null;let projectId=null,projectStorageReady=false,saveQueue=Promise.resolve(),projectCount=0;
 const rgRawStore=window.AIStudioProjects;
// REVERSE GUARD (copied, synthetic names). Every ASYNC mutator is admitted through one serialized chain: a fresh read-only presence probe, then the write. Sync LS custody writes (keepPending/markInflight/clearPending/setActive) cannot await and are NOT guarded; the probe-to-write gap is not atomic.
let rgChain=Promise.resolve(),rgHeld=false,rgProbes=0,rgEpoch=0;
const importQueue=[];let importDraining=false,importSeq=0,initSeq=0,readyGen=-1,lastCreatedOrphan=null;
let createOutcome={id:null,installed:false}; // C4: what createNewProject durably committed: id set right after the store create, installed once the new project is the open one
let createInFlight=false; // #168: one createNewProject at a time; a second admission during the window is refused, never duplicated
// Fresh read-only probe immediately before a destructive sync cleanup/repoint (settlePending, clearPending, setActive). Not atomic: presence arriving after it is not prevented.
async function rgRecheck(){if(rgHeld)return false;const g=await rgProbe();if(g.status!=='clear'){rgHold(g);return false;}return true;}
const RG_SYNC_BLOCK=new Set(['clearPending','settlePending','setActive']);
rgRawStore.setWriteGate(async()=>{const ep=rgEpoch,blk=()=>Object.assign(new Error('grouped-present'),{code:'grouped-present'});if(rgHeld)throw blk(); /* latched hold: cleared presence alone never revives old operations; only an explicit init/Check again unholds */ const g=await rgProbe();if(g.status!=='clear'){rgHold(g);throw blk();}if(rgHeld||ep!==rgEpoch)throw blk(); /* a hold or explicit re-init happened during this probe */}); // while held these sync writes are no-ops: custody capture (keepPending/markInflight) is NOT authority to clear/settle/repoint
const RG_MUT=new Set(['create','save','remove','restoreLegacy','restorePrevious','restorePriorSchema3','restorePriorSchema4','restorePriorSchema5','migrateLegacy','restoreLegacyFallback','resolvePending','open','list','load','hideLegacyReminder']); // list/load included: their internal open can create the database
// Guarded storage handed to the store: while held, every write/removal throws EXCEPT raw custody additions (unsaved-edit slots). Latch check is synchronous (not a fresh probe).
const rgLS={get length(){return localStorage.length},key:i=>localStorage.key(i),getItem:k=>localStorage.getItem(k),
  setItem:(k,v)=>{if(rgHeld&&!String(k).startsWith('ai-studio:unsaved-edit:'))throw Object.assign(new Error('grouped-present'),{code:'grouped-present'});localStorage.setItem(k,v)},
  removeItem:k=>{if(rgHeld)throw Object.assign(new Error('grouped-present'),{code:'grouped-present'});localStorage.removeItem(k)},
  clear:()=>{throw Object.assign(new Error('grouped-present'),{code:'grouped-present'})}};
rgRawStore.setStorageGuard(ls=>ls===localStorage?rgLS:ls);
const rgMapArgs=a=>a.map(x=>x===localStorage?rgLS:x);
async function rgProbe(){rgProbes++;try{return await window.AIStudioArchive.discoverPresence({storage:localStorage})}catch{return{status:'unverifiable',reason:'probe-threw'}}}
function rgHold(g){if(rgHeld&&heldState&&heldState.code==='grouped-present')return;rgHeld=true;rgEpoch++;clearTimeout(saveTimer);saveTimer=null;setHeld('grouped-present',{g});}
const projectStore=new Proxy(rgRawStore,{get(t,k){const v=t[k];if(typeof k==='string'&&RG_SYNC_BLOCK.has(k)&&typeof v==='function')return(...a)=>rgHeld?false:v.apply(t,rgMapArgs(a));if(typeof k!=='string'||!RG_MUT.has(k)||typeof v!=='function')return typeof v==='function'?((...a)=>v.apply(t,rgMapArgs(a))):v;
  const blocked=()=>Object.assign(new Error('grouped-workspace-present'),{code:'grouped-present'});return (...args)=>{const ep=rgEpoch;const run=rgChain.catch(()=>{}).then(async()=>{if(rgHeld||ep!==rgEpoch)throw blocked(); /* operation context captured at call: held or stale-epoch work is refused before and after the probe */ const g=await rgProbe();if(g.status!=='clear'){rgHold(g);throw blocked();}if(rgHeld||ep!==rgEpoch)throw blocked();return v.apply(t,rgMapArgs(args));});rgChain=run.catch(()=>{});return run;};}});
const active=()=>doc.slides[slideIndex];
// Deck master slice 2b: master edit mode makes the deck-wide master layer the editing surface.
// Every EDITING lookup goes through editObjects()/setEditObjects(); rendering still uses active() (the slide) and masterObjects().
let masterMode=false;
const editObjects=()=>masterMode?(doc.master&&Array.isArray(doc.master.objects)?doc.master.objects:[]):(active()?active().objects:[]);
const setEditObjects=list=>{if(masterMode){if(doc.master)doc.master.objects=list}else active().objects=list};
const layout=window.AIStudioLayout;
let selectedIds=new Set();let selEpoch=0,replaceToken=0;
let cancelMarquee=null;
const selectionGeometry=window.AIStudioSelectionGeometry;
function clearSelection(){selEpoch++;selectedId=null;selectedIds.clear();}
// K156: arrowheads on a line (arrowStart = left end, arrowEnd = right end, before rotation). Head size and bar cut are shared by the editor, Present (it reuses stageObject) and the PNG export.
const lineArrows=o=>o.type==='shape'&&o.shape==='line'&&(o.arrowStart===true||o.arrowEnd===true);
const arrowSize=o=>{const t=Math.max(2,o.h),H=Math.max(12,4*t);return{t,H,L:Math.min(H,o.w/2)}};
function applyLineArrows(el,o){
 const a=arrowSize(o),cs=o.arrowStart===true?a.L/2:0,ce=o.arrowEnd===true?a.L/2:0;
 el.style.overflow='visible';
 el.style.background='linear-gradient(to right,transparent '+cs+'px,'+o.color+' '+cs+'px,'+o.color+' calc(100% - '+ce+'px),transparent calc(100% - '+ce+'px))';
 for(const [on,end] of [[o.arrowStart===true,false],[o.arrowEnd===true,true]]){
  if(!on)continue;
  const h=document.createElement('div');h.className='line-head';h.dataset.end=end?'end':'start';
  Object.assign(h.style,{position:'absolute',top:'50%',width:a.L+'px',height:a.H+'px',transform:'translateY(-50%)',background:o.color,pointerEvents:'none',left:end?'calc(100% - '+a.L+'px)':'0',clipPath:end?'polygon(0 0,100% 50%,0 100%)':'polygon(100% 0,0 50%,100% 100%)'});
  el.appendChild(h);
 }
}
// Groups are a flat groupId on objects of one slide: selecting one member selects them all.
function groupIdsOf(id){const o=editObjects().find(x=>x.id===id);return o&&o.groupId?editObjects().filter(x=>x.groupId===o.groupId).map(x=>x.id):[id]}
function chooseSelection(id){selEpoch++;selectedIds=new Set(id?groupIdsOf(id):[]);selectedId=id||null;}
function toggleSelection(id){
 selEpoch++;const members=groupIdsOf(id);if(selectedIds.has(id))for(const m of members)selectedIds.delete(m);else for(const m of members)selectedIds.add(m);
 selectedId=selectedIds.size?[...selectedIds].at(-1):null;
}
// Object lock: SESSION ONLY. It lives outside the document (never saved, exported or undone) until a persistence route is decided.
const sessionLocks=new Set();
const lockKey=id=>String(projectId)+'\u0000'+id;
const isLocked=o=>!!o&&sessionLocks.has(lockKey(o.id));
const lockedIn=list=>list.some(isLocked);
const refuseLocked=()=>{toast(tx('האלמנט נעול. בטלו את הנעילה כדי לערוך (Ctrl+Shift+L)','The element is locked. Unlock it to edit (Ctrl+Shift+L)'));return true};
function toggleLock(){const objs=selectedObjects();if(!objs.length)return;const lockAll=!objs.every(isLocked);for(const o of objs){if(lockAll)sessionLocks.add(lockKey(o.id));else sessionLocks.delete(lockKey(o.id))}renderAll();toast(lockAll?tx('נעול כל עוד הפרויקט פתוח. נעילה מתבטלת במעבר או בטעינה של פרויקט, ואינה נשמרת בקובץ','Locked while this project stays open. Switching or reloading a project clears it, and it is not saved in the file'):tx('הנעילה בוטלה','Unlocked'))}
const selectedObjects=()=>editObjects().filter(o=>selectedIds.has(o.id));
const current=()=>editObjects().find(x=>x.id===selectedId);
function alignSelected(direction){
 const objects=selectedObjects();
 if(objects.length<2)return;
 if(lockedIn(objects)){refuseLocked();return}
 const positions=layout.align(objects,direction);
 commit(()=>objects.forEach((object,i)=>{object.x=positions[i].x;object.y=positions[i].y;}),{label:tx('יישור אלמנטים','Align objects')});
}
function distributeSelected(axis){
 const objects=selectedObjects();
 if(objects.length<3)return;
 if(lockedIn(objects)){refuseLocked();return}
 const positions=layout.distribute(objects,axis);
 if(!positions.every(({x,y},i)=>x>=0&&y>=0&&x+objects[i].w<=W&&y+objects[i].h<=H)){
   toast(tx('אי אפשר לפזר בלי להזיז אובייקט אל מחוץ לשקופית','Cannot distribute without moving an object off the slide'));
   return;
 }
 if(!layout.distributionHolds(objects,positions,axis)){
   toast(tx('אי אפשר לפזר באופן שווה: אובייקטים חופפים היו מחליפים סדר','Cannot distribute evenly: overlapping objects would change order'));
   return;
 }
 if(positions.every(({x,y},i)=>x===objects[i].x&&y===objects[i].y)){
   toast(tx('האובייקטים כבר מרווחים באופן שווה','Already evenly spaced'));
   return;
 }
 commit(()=>objects.forEach((object,i)=>{object.x=positions[i].x;object.y=positions[i].y;}),{label:tx('פיזור אלמנטים','Distribute objects')});
}
// K176: turn the selected objects a quarter turn clockwise (+90) or counter-clockwise (-90) from their current angle. Same rotation field as the number input; no saved field.
const ROTATE_STEPS=[[-90,'סיבוב 90° שמאלה','Rotate 90° left','rotate_l90'],[90,'סיבוב 90° ימינה','Rotate 90° right','rotate_r90']];
function rotateSelected(delta){
 const objects=selectedObjects();
 if(!objects.length)return;
 if(lockedIn(objects)){refuseLocked();return}
 commit(()=>objects.forEach(o=>{const r=normRotation((o.rotation||0)+delta);if(r)o.rotation=r;else delete o.rotation}),{label:tx('סיבוב 90 מעלות','Rotate 90 degrees')});
}
// K174: align each selected object to the slide edges or centre (PowerPoint "align to slide"). Uses the visual bounds like the selection align. No saved field.
const ALIGN_SLIDE=[['left','יישור לשמאל השקופית','Align to slide left'],['center-x','מרכז אופקי בשקופית','Center on slide horizontally'],['right','יישור לימין השקופית','Align to slide right'],['top','יישור לראש השקופית','Align to slide top'],['center-y','מרכז אנכי בשקופית','Center on slide vertically'],['bottom','יישור לתחתית השקופית','Align to slide bottom']];
function alignToSlide(direction){
 const objects=selectedObjects();
 if(!objects.length)return;
 if(lockedIn(objects)){refuseLocked();return}
 const positions=objects.map(o=>{const v=layout.visualBounds(o);let dx=0,dy=0;
  switch(direction){case 'left':dx=-v.x;break;case 'center-x':dx=(W-v.w)/2-v.x;break;case 'right':dx=W-v.w-v.x;break;case 'top':dy=-v.y;break;case 'center-y':dy=(H-v.h)/2-v.y;break;case 'bottom':dy=H-v.h-v.y;break}
  return{x:Math.round(o.x+dx),y:Math.round(o.y+dy)}});
 if(objects.every((o,i)=>o.x===positions[i].x&&o.y===positions[i].y)){toast(tx('האובייקט כבר מיושר','Already aligned'));return}
 commit(()=>objects.forEach((o,i)=>{o.x=positions[i].x;o.y=positions[i].y}),{label:tx('יישור לשקופית','Align to slide')});
}
// K163: make the selected objects the same width and/or height as the primary (last selected) one. Session-only reference, no saved field.
function matchSizeSelected(dim){
 const objects=selectedObjects();
 if(objects.length<2)return;
 if(lockedIn(objects)){refuseLocked();return}
 const ref=current();
 if(!ref||!objects.includes(ref))return;
 const next=objects.map(o=>({w:dim==='h'?o.w:ref.w,h:dim==='w'?o.h:ref.h}));
 if(!objects.every((o,i)=>o.x+next[i].w<=W&&o.y+next[i].h<=H)){toast(tx('אי אפשר להתאים גודל בלי להוציא אובייקט מהשקופית','Cannot match size without moving an object off the slide'));return}
 if(objects.every((o,i)=>o.w===next[i].w&&o.h===next[i].h)){toast(tx('האובייקטים כבר באותו גודל','Already the same size'));return}
 commit(()=>objects.forEach((o,i)=>{o.w=next[i].w;o.h=next[i].h}),{label:tx('התאמת גודל','Match size')});
}
const PRESET_PTS={triangle:[[.5,0],[1,1],[0,1]],diamond:[[.5,0],[1,.5],[.5,1],[0,.5]],arrow:[[0,.25],[.6,.25],[.6,0],[1,.5],[.6,1],[.6,.75],[0,.75]],star:[[0.5,0],[0.61,0.35],[0.98,0.35],[0.68,0.57],[0.79,0.91],[0.5,0.7],[0.21,0.91],[0.32,0.57],[0.02,0.35],[0.39,0.35]],pentagon:[[0.5,0],[1,0.38],[0.81,1],[0.19,1],[0,0.38]],hexagon:[[0.25,0],[0.75,0],[1,0.5],[0.75,1],[0.25,1],[0,0.5]],chevron:[[0,0],[0.75,0],[1,0.5],[0.75,1],[0,1],[0.25,0.5]],plus:[[0.36,0],[0.64,0],[0.64,0.36],[1,0.36],[1,0.64],[0.64,0.64],[0.64,1],[0.36,1],[0.36,0.64],[0,0.64],[0,0.36],[0.36,0.36]]};
// K106: a flipped preset shape mirrors its polygon (percent pairs), no CSS transform.
const flipClip=(c,h,v)=>(h||v)?c.replace(/(-?[\d.]+)(%?) (-?[\d.]+)(%?)/g,(m,x,px,y,py)=>(h?(100-Number(x))+'%':x+px)+' '+(v?(100-Number(y))+'%':y+py)):c;
// K117: shape label (rect and ellipse).
// K127: labels extended to triangle and diamond. LABEL_REGION (fractions of the shape box) keeps the label inside the visible part of the clip shape; null means the whole box.
const labelable=o=>o.type==='shape'&&(o.shape===undefined||['rect','ellipse','triangle','diamond'].includes(o.shape));
const labelRegion=o=>o.shape==='diamond'?{l:.25,t:.27,w:.5,h:.46}:o.shape==='triangle'?(o.flipV===true?{l:.25,t:.03,w:.5,h:.42}:{l:.25,t:.55,w:.5,h:.42}):null;
const labelOf=o=>labelable(o)&&typeof o.label==='string'&&o.label.length>=1&&o.label.length<=120&&!/[\r\n]/.test(o.label)?o.label:null;
const labelColorOf=o=>/^#[0-9a-fA-F]{6}$/.test(o.labelColor||'')?o.labelColor:'#FFFFFF';
const labelSizeOf=o=>Number.isFinite(o.labelSize)&&o.labelSize>=8&&o.labelSize<=200?Math.round(o.labelSize):24;
// K119: letter spacing in px (0 = none).
const letterSp=o=>(o.type==='text'&&typeof o.letterSpacing==='number'&&Number.isFinite(o.letterSpacing)&&o.letterSpacing>=-5&&o.letterSpacing<=20?Math.round(o.letterSpacing):0);
// K124: text shadow presets (soft, hard): CSS text-shadow, canvas shadow.
const TEXT_SHADOW_CSS={soft:'0 2px 6px rgba(0,0,0,.35)',hard:'2px 2px 0 rgba(0,0,0,.4)'};
const TEXT_SHADOW_CANVAS={soft:{blur:6,x:0,y:2,a:.35},hard:{blur:0,x:2,y:2,a:.4}};
const tshOf=o=>o.type==='text'&&TEXT_SHADOW_CSS[o.textShadow]?o.textShadow:null;
// K125: text outline presets: CSS -webkit-text-stroke (width and color) and the canvas strokeText equivalent (lineWidth in px).
const TEXT_OUTLINE_CSS={dark:'2px #111111',light:'2px #FFFFFF'};
const TEXT_OUTLINE_CANVAS={dark:{w:3,c:'#111111'},light:{w:3,c:'#FFFFFF'}};
const toutOf=o=>o.type==='text'&&TEXT_OUTLINE_CSS[o.textOutline]?o.textOutline:null;
// K115: text box fill.
const bgOf=o=>o.type==='text'&&isHex(o.bgColor)&&/^#[0-9a-fA-F]{6}$/.test(o.bgColor)?o.bgColor:null;
// K114: paragraph spacing in px (0 = none).
const paraGap=o=>(o.type==='text'&&typeof o.paraSpacing==='number'&&o.paraSpacing>=1&&o.paraSpacing<=48?o.paraSpacing:0);
// K112: vertical text alignment. The inner box is a flex column only when set, so default text layout is unchanged.
const vAlignOf=o=>o.type==='text'&&(o.valign==='middle'||o.valign==='bottom')?o.valign:null;
const vAlignCss=v=>'display:flex;flex-direction:column;justify-content:'+(v==='middle'?'center':'flex-end');
// K109: text line spacing multiplier (default 1.2, the stage CSS value).
const lineSp=o=>(typeof o.lineSpacing==='number'&&o.lineSpacing>=1&&o.lineSpacing<=2.5?o.lineSpacing:1.2);
// K108: two-colour linear gradient fill. CSS angle per direction; canvas uses the CSS gradient-line length so the PNG matches.
const GRAD_ANGLE={v:180,h:90,d:135};
const gradOf=o=>o.type==='shape'&&o.shape!=='line'&&o.gradient&&isHex(o.gradient.to)&&GRAD_ANGLE[o.gradient.dir]!==undefined?o.gradient:null;
const gradCss=(o,g)=>`linear-gradient(${GRAD_ANGLE[g.dir]}deg,${o.color},${g.to})`;
function gradCanvas(ctx,o,g){const a=GRAD_ANGLE[g.dir]*Math.PI/180,sx=Math.sin(a),sy=-Math.cos(a),len=Math.abs(o.w*sx)+Math.abs(o.h*sy),cx=o.x+o.w/2,cy=o.y+o.h/2,gr=ctx.createLinearGradient(cx-sx*len/2,cy-sy*len/2,cx+sx*len/2,cy+sy*len/2);gr.addColorStop(0,o.color);gr.addColorStop(1,g.to);return gr}
// K107: object shadow presets (soft, hard): CSS box-shadow, canvas shadow, PPTX outerShdw (px to pt x0.75).
const SHADOW_CSS={soft:'0 4px 12px rgba(0,0,0,.3)',hard:'4px 4px 0 rgba(0,0,0,.35)',glow:'0 0 16px 2px rgba(113,105,237,.75)'};
const SHADOW_CANVAS={soft:{blur:12,x:0,y:4,a:.3},hard:{blur:0,x:4,y:4,a:.35},glow:{blur:18,x:0,y:0,a:.75,rgb:'113,105,237'}};
const canShadow=o=>(o.type==='shape'&&(o.shape===undefined||o.shape==='rect'||o.shape==='ellipse'))||(o.type==='image'&&!o.frame);
const PRESET_CLIP={triangle:'polygon(50% 0,100% 100%,0 100%)',diamond:'polygon(50% 0,100% 50%,50% 100%,0 50%)',arrow:'polygon(0 25%,60% 25%,60% 0,100% 50%,60% 100%,60% 75%,0 75%)',star:'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)',pentagon:'polygon(50% 0,100% 38%,81% 100%,19% 100%,0 38%)',hexagon:'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)',chevron:'polygon(0 0,75% 0,100% 50%,75% 100%,0 100%,25% 50%)',plus:'polygon(36% 0,64% 0,64% 36%,100% 36%,100% 64%,64% 64%,64% 100%,36% 100%,36% 64%,0 64%,0 36%,36% 36%)'};
const wedgePts=(a1,a2,ir)=>{const rad=d=>d*Math.PI/180,P=(a,r)=>[.5+.5*r*Math.sin(rad(a)),.5-.5*r*Math.cos(rad(a))];const span=a2-a1,n=Math.max(4,Math.ceil(span/7.5)),pts=[];if(ir>0){for(let k=0;k<=n;k++)pts.push(P(a1+span*k/n,1));for(let k=n;k>=0;k--)pts.push(P(a1+span*k/n,ir))}else{pts.push([.5,.5]);for(let k=0;k<=n;k++)pts.push(P(a1+span*k/n,1))}return pts};
// Wedge (pie/donut slice): angleStart/angleEnd degrees (0 = top, clockwise, span 1..360), innerRatio 0..0.9. One polygon: DOM clip-path, HTML export and the PNG canvas share these points.
const wedgeClip=o=>{const p=v=>Math.round(v*10000)/100;return 'polygon('+wedgePts(o.angleStart,o.angleEnd,o.innerRatio||0).map(([x,y])=>p(x)+'% '+p(y)+'%').join(',')+')'};
function layerModKey(){return/(Mac|iPhone|iPad|iPod)/i.test(navigator.platform||navigator.userAgent||'')?'Cmd':'Ctrl'}
function applyLayerOrder({up,toEdge}){
 const ids=selectedIds.size?selectedIds:new Set(selectedId?[selectedId]:[]);
 if(!ids.size)return;
 const beforeOrder=editObjects().map(o=>o.id).join('');
 commit(()=>{const list=editObjects(),pick=list.filter(o=>ids.has(o.id));if(!pick.length)return;
  if(toEdge){const rest=list.filter(o=>!ids.has(o.id));list.splice(0,list.length,...(up?[...rest,...pick]:[...pick,...rest]));return}
  if(up){for(let i=list.length-2;i>=0;i--)if(ids.has(list[i].id)&&!ids.has(list[i+1].id))[list[i],list[i+1]]=[list[i+1],list[i]]}
  else{for(let i=1;i<list.length;i++)if(ids.has(list[i].id)&&!ids.has(list[i-1].id))[list[i],list[i-1]]=[list[i-1],list[i]]}},{label:tx('שינוי סדר שכבות','Layer order change')});
 const after=editObjects();
 if(after.map(o=>o.id).join('')===beforeOrder)return;
 const top=after.findIndex(o=>ids.has(o.id));
 a11yAnnounce(tx('שכבה '+(top+1)+' מתוך '+after.length,'Layer '+(top+1)+' of '+after.length));
}
function shortcutHelpRows(){
 const m=layerModKey();
 const K=(s)=>s;
 return [
  {section:tx('בחירה ואובייקטים (מיקוד בקנבס)','Selection and objects (canvas focus)')},
  {action:tx('הזזה ב־1 פיקסל','Move 1 px'),keys:K('Arrow keys'),probe:'arrow-nudge'},
  {action:tx('הזזה ב־10 פיקסל','Move 10 px'),keys:K('Shift + Arrow keys'),probe:'arrow-nudge-shift'},
  {action:tx('שינוי גודל תוך שמירה על היחס','Resize keeping the aspect ratio'),keys:K('Shift + drag the resize handle'),probe:'resize-ratio-shift'},
  {action:tx('מחיקת הבחירה','Delete selection'),keys:K('Delete / Backspace'),probe:'delete-selection'},
  {action:tx('בחירת כל האובייקטים בשקופית','Select all objects on the slide'),keys:K(m+' + A'),probe:'select-all'},
  {action:tx('העתקה','Copy objects'),keys:K(m+' + C'),probe:'copy-objects'},
  {action:tx('גזירה','Cut objects'),keys:K(m+' + X'),probe:'cut-objects'},
  {action:tx('הדבקה','Paste objects'),keys:K(m+' + V'),probe:'paste-objects'},
  {action:tx('שכפול','Duplicate'),keys:K(m+' + D'),probe:'duplicate-objects'},
  {action:tx('ביטול','Undo'),keys:K(m+' + Z'),probe:'undo'},
  {action:tx('ביצוע חוזר','Redo'),keys:K(m+' + Y / '+m+' + Shift + Z'),probe:'redo'},
  {action:tx('קדימה בשכבות (שלב אחד)','Bring forward one step'),keys:K(m+' + ]'),probe:'layer-fwd'},
  {action:tx('אחורה בשכבות (שלב אחד)','Send backward one step'),keys:K(m+' + ['),probe:'layer-back'},
  {action:tx('הבא לחזית','Bring to front'),keys:K(m+' + Shift + ]'),probe:'layer-front'},
  {action:tx('שלח לרקע','Send to back'),keys:K(m+' + Shift + ['),probe:'layer-back-edge'},
  {action:tx('קיבוץ / פירוק קבוצה','Group / ungroup'),keys:K(m+' + G / '+m+' + Shift + G'),probe:'group-toggle'},
  {action:tx('נעילה / ביטול נעילה (סשן)','Lock / unlock (session)'),keys:K(m+' + Shift + L'),probe:'lock-toggle'},
  {action:tx('שקופית חדשה אחרי הנוכחית','New slide after the current one'),keys:K(m+' + M'),probe:'new-slide'},
  {action:tx('הגדלת / הקטנת גופן (תיבת טקסט נבחרת)','Increase / decrease font size (one selected text box)'),keys:K(m+' + Shift + > / '+m+' + Shift + <'),probe:'font-step'},
  {action:tx('מודגש (תיבת טקסט נבחרת)','Bold (one selected text box)'),keys:K(m+' + B'),probe:'bold'},
  {action:tx('נטוי (תיבת טקסט נבחרת)','Italic (one selected text box)'),keys:K(m+' + I'),probe:'italic'},
  {action:tx('קו תחתון (תיבת טקסט נבחרת)','Underline (one selected text box)'),keys:K(m+' + U'),probe:'underline'},
  {action:tx('העתקת סגנון','Copy style'),keys:K(m+' + Alt + C'),probe:'style-copy'},
  {action:tx('הדבקת סגנון','Paste style'),keys:K(m+' + Alt + V'),probe:'style-paste'},
  {action:tx('עריכת טקסט','Edit text'),keys:K('Enter / F2'),probe:'enter-edit'},
  {action:tx('בחירת אובייקט במיקוד','Select focused object'),keys:K('Space'),probe:'space-select'},
  {action:tx('הוספה/הסרה מהבחירה','Toggle object in selection'),keys:K('Shift + Space'),probe:'shift-space-select'},
  {action:tx('מעבר בין אובייקטים','Cycle objects'),keys:K('Tab'),probe:'tab-cycle'},
  {action:tx('ניקוי בחירה / סגירת דו־שיח','Clear selection / close dialog'),keys:K('Esc'),probe:'esc-clear'},
  {action:tx('חיפוש והחלפה','Find and replace'),keys:K(m+' + H / '+m+' + F'),probe:'find'},
  {action:tx('ייצוא קובץ JSON של הפרויקט (לא שמירה לענן)','Export the project JSON file (not a cloud save)'),keys:K(m+' + S'),probe:'export-json'},
  {action:tx('התקרבות','Zoom in'),keys:K(m+' + = / '+m+' + +'),probe:'zoom-in'},
  {action:tx('התרחקות','Zoom out'),keys:K(m+' + -'),probe:'zoom-out'},
  {action:tx('התאמת תצוגה לשקופית','Fit slide to view'),keys:K(m+' + 0'),probe:'zoom-fit'},
  {action:tx('שקופית קודמת / הבאה','Previous / next slide'),keys:K('PageUp / PageDown'),probe:'page-slide'},
  {action:tx('מצב הצגה','Start presentation'),keys:K('F5'),probe:'present-f5'},
  {section:tx('מסילת שקופיות (מיקוד בתמונה ממוזערת)','Slide rail (focused thumbnail)')},
  {action:tx('העתקה / גזירה / הדבקה / שכפול שקופית','Copy / cut / paste / duplicate slide'),keys:K(m+' + C / X / V / D'),probe:'slide-rail-clipboard'},
  {action:tx('מחיקת שקופית (אישור)','Delete slide (confirm)'),keys:K('Delete / Backspace'),probe:'slide-rail-delete'},
  {action:tx('העברת שקופית','Move slide'),keys:K(m+' + Shift + ↑ / ↓ / Home / End'),probe:'slide-rail-move'},
  {action:tx('הרחבת טווח בחירת שקופיות','Extend slide range selection'),keys:K('Shift + ↑ / ↓'),probe:'slide-rail-extend'},
 ];
}
function shortcutsInspectorGroup(){
 return group(tx('עזרה','Help'),`<button type="button" class="property-button" id="shortcutsBtn" aria-haspopup="dialog">${tx('קיצורי מקלדת','Keyboard shortcuts')}</button> <button type="button" class="property-button" id="faqBtn" aria-haspopup="dialog">${tx('שאלות ותשובות','Questions and answers')}</button>`);
}
function shortcutsInspectorGroupElement(){
 const box=document.createElement('div');box.className='property-group';
 const label=document.createElement('div');label.className='property-label';label.textContent=tx('עזרה','Help');
 const btn=document.createElement('button');btn.type='button';btn.className='property-button';btn.id='shortcutsBtn';btn.setAttribute('aria-haspopup','dialog');btn.textContent=tx('קיצורי מקלדת','Keyboard shortcuts');
 btn.onclick=()=>openShortcutHelpModal();
 const faq=document.createElement('button');faq.type='button';faq.className='property-button';faq.id='faqBtn';faq.setAttribute('aria-haspopup','dialog');faq.textContent=tx('שאלות ותשובות','Questions and answers');
 faq.onclick=()=>openFaqDialog();box.append(label,btn,faq);return box;
}
function openFaqDialog(){
 if(heldState||!window.AIStudioFaqHelp||!AIStudioFaqHelp.open)return;
 AIStudioFaqHelp.open({openModal,tx});
}
function openShortcutHelpModal(){
 if(heldState)return;
 const returnBtn=$('shortcutsBtn');
 const title=tx('קיצורי מקלדת','Keyboard shortcuts');
 openModal(title,tx('רשימת קיצורי מקלדת בעורך.','Editor keyboard shortcuts list.'),(slot,close)=>{
  const wrap=document.createElement('div');
  wrap.dir=uiLang==='he'?'rtl':'ltr';
  const table=document.createElement('table');
  table.className='property-label';
  table.style.width='100%';table.style.borderCollapse='collapse';
  const thead=document.createElement('thead');const hr=document.createElement('tr');
  const thA=document.createElement('th');thA.textContent=tx('פעולה','Action');thA.style.textAlign='start';thA.style.padding='4px 8px';
  const thK=document.createElement('th');thK.textContent=tx('מקשים','Keys');thK.style.textAlign='start';thK.style.padding='4px 8px';
  hr.append(thA,thK);thead.append(hr);table.append(thead);
  const tb=document.createElement('tbody');
  for(const row of shortcutHelpRows()){
   if(row.section){
    const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=2;td.className='property-label';td.style.fontWeight='700';td.style.paddingTop='12px';td.textContent=row.section;tr.append(td);tb.append(tr);continue;
   }
   const tr=document.createElement('tr');tr.dataset.shortcutProbe=row.probe||'';
   const tdA=document.createElement('td');tdA.style.padding='4px 8px';tdA.style.verticalAlign='top';tdA.textContent=row.action;
   const tdK=document.createElement('td');tdK.style.padding='4px 8px';tdK.style.verticalAlign='top';
   const keys=document.createElement('span');keys.dir='ltr';keys.textContent=row.keys;tdK.append(keys);
   tr.append(tdA,tdK);tb.append(tr);
  }
  table.append(tb);wrap.append(table);slot.append(wrap);
  const back2=()=>{const b=returnBtn?.isConnected?returnBtn:$('shortcutsBtn');if(b)b.focus()};const finish=()=>{close();back2()};
  const root=$('modalRoot');
  const obs=new MutationObserver(()=>{if(root.childElementCount)return;obs.disconnect();back2()});
  obs.observe(root,{childList:true});
  const note=document.createElement('p');note.className='property-note';
  note.textContent=tx('העתקה וגזירה שומרות את האלמנטים בתוך העורך בלבד, לא בלוח של המערכת. הדפדפן או מערכת ההפעלה עשויים לתפוס חלק מהמקשים. אם מקש לא פועל, אפשר להשתמש בכפתורים בלוח הצד.','Copy and cut keep elements inside this editor, not on the system clipboard. Your browser or operating system may reserve some keys. If a key does nothing, use the buttons in the side panel.');
  slot.append(note);
  queueMicrotask(()=>{const box=root.querySelector('.modal');if(!box)return;
   box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');{const h=box.querySelector('h2');if(h){h.id='shortcutsDialogTitle';box.setAttribute('aria-labelledby','shortcutsDialogTitle')}else box.setAttribute('aria-label',title)}box.tabIndex=-1;box.focus();box.scrollTop=0;
   box.addEventListener('keydown',ev=>{if(ev.key!=='Escape')ev.stopPropagation();if(ev.key!=='Tab')return;
    const f=[...box.querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent!==null);if(!f.length)return;
    const a=document.activeElement,first=f[0],last=f.at(-1);
    if(ev.shiftKey&&(a===first||a===box)){ev.preventDefault();last.focus()}
    else if(!ev.shiftKey&&a===last){ev.preventDefault();first.focus()}
    else if(!box.contains(a)){ev.preventDefault();first.focus()}})});
  const row=document.createElement('div');row.className='modal-actions';
  const ok=document.createElement('button');ok.className='modal-primary';ok.type='button';ok.textContent=tx('סגור','Close');ok.onclick=finish;row.append(ok);slot.append(row);
 });
}
// Geometry announcements for screen readers (K4): a hidden live region narrates the result of
// position/size/layer changes, the feedback PowerPoint gives after a nudge. The flip suffix keeps
// identical consecutive messages distinct so they are announced again.
function a11yAnnounce(msg){const r=$('a11yStatus');if(!r)return;r.dataset.flip=r.dataset.flip?'':'1';r.textContent=msg+(r.dataset.flip?'\u2060':'')}
function a11yPos(o){return tx('מיקום x '+Math.round(o.x)+', y '+Math.round(o.y),'Position x '+Math.round(o.x)+', y '+Math.round(o.y))}
function nudgeSelected(dx,dy){
 const objects=selectedObjects();
 if(!objects.length)return;
 if(lockedIn(objects)){refuseLocked();return}
 const actual=layout.boundedDelta(objects,dx,dy,{width:W,height:H});
 if(!actual.dx&&!actual.dy)return;
 commit(()=>objects.forEach(obj=>{obj.x+=actual.dx;obj.y+=actual.dy;}),{label:tx('הזזת אלמנטים','Move objects')});
 if(objects.length===1)a11yAnnounce(a11yPos(objects[0]));else a11yAnnounce(tx(objects.length+' אלמנטים הוזזו',objects.length+' objects moved'));
}
function updateGuides(vertical,horizontal){
 const layer=$('alignmentGuides');
 if(!layer)return;
 layer.replaceChildren();
 for(const [axis,value] of [['vertical',vertical],['horizontal',horizontal]]){
   if(value===null||value===undefined)continue;
   const guide=document.createElement('div');
   guide.className='alignment-guide '+axis;
   guide.style[axis==='vertical'?'left':'top']=value+'px';
   layer.appendChild(guide);
 }
}
const snap=()=>JSON.stringify(doc);
// K96: rehearsal times from the presenter console become slide.advanceMs (by slide id, so editor changes since the snapshot cannot misplace them). One undoable commit. Returns the number of slides changed.
function applyRehearsalAdvance(entries){if(!Array.isArray(entries)||heldState||lossyHold)return -1;let n=0;commit(()=>{for(const e of entries){const sl=doc.slides.find(x=>x.id===e.id);if(!sl||doc.slides[doc.slides.length-1]===sl)continue;const ms=Math.min(600000,Math.max(1000,Math.round(Number(e.ms)/500)*500));if(!Number.isFinite(ms))continue;if(sl.advanceMs!==ms){sl.advanceMs=ms;n++}}},{label:'rehearsal-advance'});return n}
// K146: undo names the action. Inspector handlers set handlerLabel for the synchronous part of the event, so every commit inside them is labelled.
let handlerLabel=null;
const propLabel=name=>{const n=PROP_NAMES[name];return n?tx(n[0],n[1]).replace(/\s*\([^)]*\)\s*$/,''):tx('עריכת אלמנט','Edit object')};
const labelFor=name=>{handlerLabel=propLabel(name);queueMicrotask(()=>{handlerLabel=null})};
function commit(mutator,{refresh=true,label=null}={}){if(heldState||lossyHold)return;label=label||handlerLabel;const old=snap();mutator();if(W<1280)clampDeckToWidth();mirrorAll(doc);doc=stampSchema(doc);if(snap()!==old){history.push({s:old,l:label});if(history.length>80)history.shift();future=[];scheduleSave();}if(refresh)renderAll()}
// Comments: every change goes through commit(), so undo and redo cover add, resolve, reply and delete.
let commentsShowResolved=false,commentCopyBase=null,guideCopyBase=null;let guideCopyPending=0,guideBurst=null,reviewTicket=null;   // the deck exactly as last copied for the user's AI, bound to its project
function setElementMode(){if(inspectorMode!=='comments')inspectorMode='element'}
// Deck master slice 2b: the toggle. Entering creates the master on first use (one undoable commit).
// Selection is mode-local, so it clears on every switch. Slide switches keep the mode: the master is
// deck-wide, the slide behind it is only the backdrop (PowerPoint keeps its master view open too).
function setMasterMode(on){
 if(heldState)return;
 on=!!on;
 if(on===masterMode)return;
 if(on)commit(()=>{if(!doc.master)doc.master={objects:[]}},{refresh:false,label:tx('הוספת מאסטר','Add master')});
 masterMode=on;
 clearSelection();
 setElementMode();
 renderAll();
}
function syncMasterBtn(){const b=$('masterBtn');if(!b)return;b.setAttribute('aria-pressed',masterMode?'true':'false');b.classList.toggle('active',masterMode)}
function setComments(list){if(list?.length)doc.comments=list;else delete doc.comments;doc=stampSchema(doc)}
function commentAction(fn){const r=fn(doc.comments||[]);if(r&&r.error)return r;commit(()=>setComments(r.comments||r),{label:tx('עריכת הערה','Edit comment')});return r}
function commentHandlers(){
 const O=window.AIStudioCommentOps,M=window.AIStudioComments;
 return{
  add:(type,text)=>{const slide=active();const anchor=type==='deck'?{type}:type==='slide'?{type,slideId:slide.id}:{type,slideId:slide.id,objectId:selectedId};
   if(type==='object'&&!selectedId)return{error:'empty'};
   const r=O.addComment(doc.comments||[],{anchor,text});if(r.error)return r;commit(()=>setComments(r.comments),{label:tx('הוספת הערה','Add comment')});return r},
  toggle:(id,v)=>commit(()=>setComments(O.setResolved(doc.comments,id,v)),{label:tx('פתרון הערה','Resolve comment')}),
  remove:id=>commit(()=>setComments(O.removeComment(doc.comments,id)),{label:tx('מחיקת הערה','Delete comment')}),
  reply:(id,text)=>{const r=O.addReply(doc.comments||[],id,text,'user');if(r.error)return r;commit(()=>setComments(r.comments),{label:tx('תגובה להערה','Reply to comment')});return r},
  jump:id=>{const c=(doc.comments||[]).find(x=>x.id===id);if(!c)return;const st=M.anchorState(c,doc.slides);if(st.orphaned||!st.slide)return;
   slideIndex=doc.slides.indexOf(st.slide);if(st.object)chooseSelection(st.object.id);else clearSelection();renderAll()},
  copy:()=>{const prompt=O.buildAiPrompt(doc,uiLang,stampSchema);const snap={projectId,before:clone(stampSchema(doc))};   // what was sent, bound to its project; kept only if the copy really happened
   navigator.clipboard.writeText(prompt).then(()=>{commentCopyBase=snap;toast(tx('הועתקו כל תוכן המצגת וכל ההערות. הדבק רק בשירות AI שבחרת. ייבוא התשובה עובד עד שתרענן או תסגור את הדף.','Copied the FULL deck content and ALL comments. Paste only into an AI service you chose. Importing the reply works until you reload or close this page.'))}).catch(()=>toast(tx('לא ניתן להעתיק אוטומטית.','Clipboard unavailable.')))},
  importReply:()=>{if(!commentCopyBase||commentCopyBase.projectId!==projectId){toast(tx('אין עותק שנשלח מהדף הזה (אולי רועננת או עברת מצגת). ההשוואה דורשת את מה שנשלח, ולכן העתק שוב ל־AI ובקש תשובה חדשה. שום דבר לא שונה.','No copy was sent from this page and deck (you may have reloaded or switched decks). The comparison needs exactly what was sent, so copy again for your AI and ask for a fresh reply. Nothing was changed.'));return}
   showJSONImport({before:JSON.parse(JSON.stringify(commentCopyBase.before)),issues:[],comments:true,projectId:commentCopyBase.projectId})},
  setShowResolved:v=>{commentsShowResolved=v;renderInspector()}};
}
function renderCommentsPanel(p){
 let host=[...p.children].find(c=>c.id==='commentsPanel');
 if(!host){p.replaceChildren();host=document.createElement('div');host.id='commentsPanel';p.append(host)}   // keep the live host so the panel can capture drafts and focus before it re-renders
 const slide=active();const sel=selectedId&&slide.objects.some(o=>o.id===selectedId)?selectedId:null;
 window.AIStudioCommentsPanel.render(host,{lang:uiLang,slides:doc.slides,slideIndex,selectedId:sel,comments:doc.comments||[],showResolved:commentsShowResolved,handlers:commentHandlers()});
}
const INITIAL_WORKSPACE_TEXT=($('workspaceLabel')?.textContent||'').trim();
const SAVE_OK=/Saved in this browser|נשמר בספריית/,SAVE_BUSY=/Saving to local|שומר בספרייה/;
function renderSaveChip(){
 const label=$('workspaceLabel'),chip=$('saveChip');if(!label||!chip)return;
 const t=(label.textContent||'').trim();
 let kind='bad',text=t;
 if(!t||t===INITIAL_WORKSPACE_TEXT||t===he.workspace||t===en.workspace){kind='idle';text=tx('בודק מצב שמירה…','Checking save status…')}
 else if(SAVE_OK.test(t)){kind='ok';text=tx('נשמר בספרייה בדפדפן זה','Saved in this browser')}
 else if(SAVE_BUSY.test(t)){kind='busy';text=tx('שומר…','Saving…')}
 $('saveChipText').textContent=text;chip.title=t;chip.classList.toggle('bad',kind==='bad');
 $('saveChipDot').className='green-dot'+(kind==='ok'?'':kind==='bad'?' bad':kind==='busy'?' busy':' idle');
}
function savedLabel(ok) {
  $('workspaceLabel').textContent=ok
    ? tx('נשמר בספריית המצגות בדפדפן זה בלבד. לגיבוי: שמירת גיבוי','Saved in this browser only. For a backup file: Save backup')
    : tx('השמירה נכשלה — יש לייצא גיבוי JSON','Save failed — export a JSON backup');
 }
 const PAGE_ID=Math.random().toString(36).slice(2,12).padEnd(6,'0');
 // Each tab holds a lock for its whole life; a backup slot whose tab still holds its lock is live and is never touched by another tab.
 if(navigator.locks?.request)navigator.locks.request('ai-studio:page:'+PAGE_ID,()=>new Promise(()=>{})).catch(()=>{});
 async function livePageIds(){
   try{const held=(await navigator.locks.query()).held||[];return held.map(l=>String(l.name||'')).filter(n=>n.startsWith('ai-studio:page:')).map(n=>n.slice(15));}catch{return [];}
 }
 let savedBaseline=null,editSeq=0;
 async function persistCurrentProject() {if(heldState||lossyHold)return false;
   if(!projectStorageReady||!projectId){savedLabel(false);return false;}
   const snapshot=clone(stampSchema(doc)), id=projectId, seq=editSeq, rgEp=rgEpoch;
   projectStore.markInflight(localStorage,id,PAGE_ID,snapshot);
   saveQueue=saveQueue.catch(()=>{}).then(()=>projectStore.save(snapshot,id));
   // Only the newest save of the open project may speak for the whole deck: an older completion must not turn a pending newer edit green or red.
   const current=()=>id===projectId&&seq===editSeq;
   try{const saved=await saveQueue;if(rgEp!==rgEpoch)return false; if(!await rgRecheck())return false; /* fresh probe BEFORE settlePending: presence that arrived during the save await holds here and leaves the backup slot */ if(rgEp!==rgEpoch)return false; /* a hold/retry happened since this save was admitted: a stale completion touches nothing in the new context */ if(id===projectId)savedBaseline=saved.updatedAt;projectStore.settlePending(localStorage,{id,page:PAGE_ID,seq,baseline:saved.updatedAt});if(current())savedLabel(true);return true;}
   catch(error){
     if(rgEp!==rgEpoch||(error&&error.code==='grouped-present'))return false; // the held panel states the reason; no generic save-failure toast and no pending clearing
     if(error&&error.code==='deleted'){deletedElsewhere(id);return false;}
     if(error&&(error.code==='schema7-downgrade-conflict'||error.code==='schema8-downgrade-conflict')&&typeof error.headHash==='string')return confirmSchema7Downgrade(snapshot,id,error.headHash,current,error.code==='schema8-downgrade-conflict'?{click:true,lower:typeof error.lowerHash==='string'?error.lowerHash:'',headDocument:error.headDocument}:null);
     if(current()){savedLabel(false);toast(tx('השמירה המקומית נכשלה. ייצא JSON מיד.','Local saving failed. Export JSON now.'))}return false;
   }
 }
 // A deck whose text insets were all removed would be saved in an older format over a newer saved copy. Never automatic: the user confirms, the matching head is named, cancel keeps the newer copy untouched.
 const downgradeDeclined=new Set();
 const SCHEMA8_NAMES={wedge:['צורת פלח (עוגה או טבעת)','a wedge shape (pie or donut slice)'],master:['מאסטר מצגת','a deck master'],hideMaster:['הסתרת אובייקטי מאסטר','hidden master objects'],slideSize:['גודל שקופית 4:3','a 4:3 slide size'],objLink:['קישור על אובייקט','an object link'],arrow:['ראש חץ בקו','line arrowheads'],group:['קיבוץ אובייקטים','object groups'],clickStart:['התחלה בלחיצה','click start'],advance:['מעבר אוטומטי בין שקופיות','automatic slide advance'],exit:['אנימציית יציאה','exit animations'],hidden:['הסתרת שקופית','hidden slides'],alt:['טקסט חלופי','alt text'],frame:['מסגרת תמונה','picture frames'],talk:['אורך הרצאה','talk length'],flip:['היפוך תמונה','picture flip'],dash:['סגנון קו מסגרת','border dash style'],shadow:['צל','shadow'],gradient:['מעבר צבע','gradient fill'],lineSpacing:['מרווח שורות','line spacing'],letterSpacing:['ריווח אותיות','letter spacing'],textShadow:['צל טקסט','text shadow'],textOutline:['קו מתאר לטקסט','text outline'],strike:['קו חוצה','strikethrough'],link:['קישור בטקסט','a text link'],highlight:['הדגשת טקסט','text highlight'],baseline:['כתב עילי או תחתי','superscript or subscript'],autofit:['התאמת טקסט אוטומטית','text autofit'],listStart:['מספר התחלה לרשימה','a list start number'],listStyle:['סגנון רשימה','list style'],valign:['יישור אנכי','vertical alignment'],paraSpacing:['מרווח פסקאות','paragraph spacing'],bgColor:['צבע רקע לטקסט','text box fill'],label:['תווית לצורה','a shape label'],titleFlag:['סימון כותרת','a title flag']};
 const schema8NamePair=headDoc=>{let ks=[];try{ks=headDoc?schema8Features(headDoc):[]}catch{ks=[]}
   if(ks.length>=1&&ks.length<=3&&ks.every(k=>SCHEMA8_NAMES[k]))return [ks.map(k=>SCHEMA8_NAMES[k][0]).join(', '),ks.map(k=>SCHEMA8_NAMES[k][1]).join(', ')];
   return ['תכונות חדשות יותר','newer features']};
 async function confirmSchema7Downgrade(snapshot,id,headHash,current,click){
   const s8names=click?schema8NamePair(click.headDocument):null;
   const unsaved=()=>{if(current()){savedLabel(false);$('workspaceLabel').textContent=(click?tx('לא נשמר: הגרסה השמורה החדשה (עם '+s8names[0]+') נשארת. טען מחדש את הפרויקט כדי לשמור אותה, או אשר שמירה בפורמט ישן.','Not saved: the newer saved copy (with '+s8names[1]+') is kept. Reload the project to keep it, or confirm saving in the older format.'):tx('לא נשמר: הגרסה השמורה החדשה (עם שולי טקסט) נשארת. טען מחדש את הפרויקט כדי לשמור אותה, או אשר שמירה בפורמט ישן.','Not saved: the newer saved copy (with text insets) is kept. Reload the project to keep it, or confirm saving in the older format.'))}return false};
   if(downgradeDeclined.has(id))return unsaved();
   if(!window.confirm((click?tx('המצגת כבר לא משתמשת ב'+s8names[0]+', והעותק השמור במחשב הזה נשמר בפורמט חדש יותר (גרסה 8). לשמור בפורמט הישן יותר יחליף את העותק החדש. שום דבר לא יוחלף בלי אישור. אישור: להחליף ולשמור בפורמט הישן. ביטול: להשאיר את העותק החדש ולא לשמור את השינוי הזה.','This deck no longer uses '+s8names[1]+', and the copy saved in this browser is in a newer format (schema 8). Saving in the older format will replace that newer copy. Nothing is replaced without your confirmation. OK: replace it and save in the older format. Cancel: keep the newer copy and do not save this change.'):tx('המצגת כבר לא משתמשת בשולי טקסט, והעותק השמור במחשב הזה נשמר בפורמט חדש יותר (גרסה 7). לשמור בפורמט הישן יותר יחליף את העותק החדש. שום דבר לא יוחלף בלי אישור. אישור: להחליף ולשמור בפורמט הישן. ביטול: להשאיר את העותק החדש ולא לשמור את השינוי הזה.','This deck no longer uses text insets, and the copy saved in this browser is in a newer format (schema 7). Saving in the older format will replace that newer copy. Nothing is replaced without your confirmation. OK: replace it and save in the older format. Cancel: keep the newer copy and do not save this change.'))+(click&&click.lower?tx(' עותקים ישנים יותר שנשמרו כאן (למשל על ידי גרסה ישנה של האפליקציה) יוחלפו גם הם.',' Older copies saved here (for example by an older build of the app) are replaced too.'):''))){downgradeDeclined.add(id);return unsaved()}
   try{saveQueue=saveQueue.catch(()=>{}).then(()=>projectStore.save(snapshot,id,undefined,click?{explicitDowngrade:true,expectedHead:headHash,expectedLower:click.lower}:{explicitDowngrade:true,expectedHead:headHash}));const saved=await saveQueue;if(id===projectId)savedBaseline=saved.updatedAt;projectStore.settlePending(localStorage,{id,page:PAGE_ID,seq:editSeq,baseline:saved.updatedAt});if(current())savedLabel(true);toast(tx('נשמר בפורמט הישן','Saved in the older format'));return true}
   catch(e){if(current()){savedLabel(false);toast(e&&(e.code==='schema7-downgrade-conflict'||e.code==='schema8-downgrade-conflict')?tx('העותק החדש השתנה בינתיים ולכן לא הוחלף. טען מחדש את הפרויקט.','The newer copy changed meanwhile, so it was not replaced. Reload the project.'):tx('השמירה המקומית נכשלה. ייצא JSON מיד.','Local saving failed. Export JSON now.'))}return false}
 }
 // The project was deleted in another tab on purpose: do not recreate it, drop its backup, and say so. The deck stays on screen so it can be exported or kept as a new project.
 function deletedElsewhere(id){
   void rgRecheck().then(clear=>{if(clear)projectStore.clearPending(localStorage,PAGE_ID);}); // slot dropped only after a fresh clear probe; held leaves it
   const message=tx('הפרויקט נמחק בלשונית אחרת ולכן לא נשמר. ייצא JSON או צור מצגת חדשה כדי לשמור את מה שמוצג.','This project was deleted in another tab, so it is not saved. Export JSON or start a new deck to keep what is on screen.');
   $('workspaceLabel').textContent=message;toast(message);
 }
 function scheduleSave(){if(heldState||lossyHold)return;
   clearTimeout(saveTimer);
   editSeq+=1;
   if(projectStorageReady&&projectId&&projectStore.isDeleted(projectId)){deletedElsewhere(projectId);return;}
   const kept=!projectStorageReady||!savedBaseline||projectStore.keepPending(localStorage,{id:projectId,baseline:savedBaseline,seq:editSeq,page:PAGE_ID,document:stampSchema(doc)});
   $('workspaceLabel').textContent=kept?tx('שומר בספרייה המקומית…','Saving to local project library…'):tx('שומר בספרייה המקומית… (גיבוי מיידי לא זמין בדפדפן הזה)','Saving to local project library… (instant backup unavailable in this browser)');
   saveTimer=setTimeout(()=>{void persistCurrentProject();},300);
 }
 async function flushCurrentProject(){
   clearTimeout(saveTimer);
   if(lossyHold)return true; // nothing is saved from a read-only lossy deck, so leaving it is safe
   return await persistCurrentProject();
 }
 async function refreshProjectCounter(){
   if(!projectStorageReady)return;
   const entries=await projectStore.list();
   projectCount=entries.length;
   $('projectsBtn').textContent=tx('ספריית מצגות','Project library')+' ('+projectCount+')';
 }
 // First run only. The strip appears when THIS start created the library's sample deck itself (no project existed, nothing was migrated or recovered),
// so an imported, restored or edited sample can never look fresh. The flag is supplemental, and when storage cannot be read or written the strip is skipped.
let welcomeHide=null;
const WELCOME_KEY='ai-studio-welcome-seen';
function showWelcomeStrip(){
 try{if(localStorage.getItem(WELCOME_KEY))return;localStorage.setItem(WELCOME_KEY,'1');if(localStorage.getItem(WELCOME_KEY)!=='1')return}catch{return}
 drawWelcomeStrip();
}
function drawWelcomeStrip(){
 const top=document.querySelector('.stage-topline');if(!top||$('welcomeStrip')||heldState)return;
 const strip=document.createElement('div');strip.id='welcomeStrip';strip.className='welcome-strip';strip.setAttribute('role','region');strip.dir=uiLang==='he'?'rtl':'ltr';strip.lang=uiLang==='he'?'he':'en';strip.setAttribute('aria-label',tx('התחלה','Start'));
 const label=document.createElement('strong');label.textContent=tx('חדש כאן? ','New here? ');strip.append(label);
 const add=(id,text,fn,primary)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.className=primary?'welcome-primary':'welcome-secondary';b.onclick=()=>{fn()};strip.append(b)};
 const title0=$('deckTitle')?.value;
 const onTitle=()=>{if($('deckTitle').value!==title0)hide()};
 // Opening or cancelling a dialog, or selecting on the canvas, is not a project action. The hint hides on Dismiss, on a successful project create, import or switch (explicit calls), or when the deck title really changes.
 const hide=()=>{if(!strip.isConnected)return;welcomeHide=null;$('deckTitle')?.removeEventListener('input',onTitle);strip.remove();top.classList.remove('has-welcome')};
 welcomeHide=hide;
 $('deckTitle')?.addEventListener('input',onTitle);
 add('welcomeCreate',tx('יצירת מצגת עם AI','Create a deck with AI'),()=>showGuide('create'),true);
 add('welcomeImprove',tx('שיפור מצגת קיימת','Improve a deck I have'),()=>showGuide('improve'));
 add('welcomePaste',tx('הדבקת תשובת AI','Paste an AI reply'),()=>showJSONImport());
 const x=document.createElement('button');x.type='button';x.id='welcomeDismiss';x.className='welcome-dismiss';x.textContent=tx('להתנסות במצגת הדוגמה','Explore the sample deck');x.onclick=hide;strip.append(x);
 top.classList.add('has-welcome');top.append(strip);
}
async function initProjectLibrary(){
   let rgEp0;{ const g=await rgProbe(); if(g.status!=='clear'){rgHold(g);return;} rgHeld=false;rgEpoch++;rgEp0=rgEpoch; }
   const rgStale=()=>rgHeld||rgEp0!==rgEpoch; // a hold (or a newer init) happened: this continuation must not unhold, settle, repoint or clean up // BEFORE any store startup, migration, open, pending resolution, cleanup or create
   $('projectsBtn').disabled=true;
   $('newDeckBtn').disabled=true;
   try{
     await refreshLegacyRecovery(true);if(rgStale())return;
     let recoveries=[];
     try{recoveries=await projectStore.resolvePending(localStorage,{ownPage:PAGE_ID,livePages:await livePageIds(),locksSupported:!!navigator.locks?.query});}catch(e){if(rgStale()||(e&&e.code==='grouped-present'))return;recoveries=[{status:'failed'}];}
     if(rgStale())return;
     const has=status=>recoveries.some(r=>r.status===status);
     const entries=await projectStore.list();if(rgStale())return;
     const preferred=projectStore.getActive(localStorage);
     const entry=entries.length
       ? await projectStore.load(entries.find(item=>item.id===preferred)?.id||entries[0].id)
       : null;
     if(rgStale())return;
     if(entry){
       projectId=entry.id;savedBaseline=entry.updatedAt;
       slideMulti.clear();sessionLocks.clear();doc=loadDocument(entry.document);publishNotice(doc);
     }else{
       projectId=await projectStore.create(stampSchema(doc));if(rgStale())return;savedBaseline=(await projectStore.load(projectId))?.updatedAt||null;if(rgStale())return;
     }
     const createdFresh=!entry&&!recoveries.length&&!legacyRecovery;
     if(rgStale()||!await rgRecheck()||rgStale())return; // final probe before the editor installs / unholds / repoints
     projectStorageReady=true;readyGen=rgEpoch;clearHeld();
     projectStore.setActive(localStorage,projectId);
     clearDeckPalettes();history=[];future=[];slideIndex=0;clearSelection();inspectorMode='element';
     renderAll();savedLabel(true);await refreshProjectCounter();
     if(has('unsupported'))toast(tx('נמצאו גיבויים שלא נשמרו מלשוניות אחרות, אבל הדפדפן הזה לא מאפשר לשחזר אותם אוטומטית. הם נשארו במקומם.','Unsaved backups from other tabs were found, but this browser cannot recover them automatically. They were left in place.'));
     if(has('unrecoverable-kept'))toast(tx('נמצא גיבוי שלא נשמר שהגרסה הזו לא מצליחה לקרוא (ייתכן שנכתב בגרסה חדשה יותר). הוא נשמר בלי שינוי בדפדפן. פתח את הגרסה החדשה יותר או ייצא JSON, ואל תנקה נתוני אתר.','An unsaved backup was found that this build cannot read (it may come from a newer version). It was kept unchanged in this browser. Open the newer version or export JSON, and do not clear site data.'));
     if(has('failed'))toast(tx('לא ניתן היה לשחזר עריכה שלא נשמרה. הגיבוי נשאר בדפדפן.','Could not restore an unsaved edit. The backup stays in this browser.'));
     if(has('restored'))toast(tx('שוחזרה העריכה האחרונה שלא הספיקה להישמר','Your last edit was restored'));
     if(has('kept-separate'))toast(tx('נמצאה גרסה שמורה חדשה יותר. העריכה שלא נשמרה נשמרה כפרויקט נפרד בספרייה.','A newer saved version exists. Your unsaved edit was kept as a separate project in the library.'));
     if(createdFresh)showWelcomeStrip();
     void drainImports(true);
   }catch(error){
     projectStorageReady=false;
     if(rgStale()||(error&&error.code==='grouped-present'))return; // held stays grouped-present; never replaced by a generic open-failed or an unhold
     savedLabel(false);
     const code=error&&error.code;
     if(code==='upgrade-required'||code==='upgrade-unverifiable'){void showUpgradeGuard(code);return;}
     setHeld(code==='blocked'||code==='newer-library'?code:'open-failed');
   }finally{
     $('projectsBtn').disabled=!projectStorageReady;
     $('newDeckBtn').disabled=!projectStorageReady;
   }
 }
 // Held library. An older-format library is never opened or upgraded by this build. The dialog only lets the user download per-project files and check them
// against the inventory captured when it opened; a successful check changes nothing and enables no upgrade.
async function showUpgradeGuard(code){
  if(code==='upgrade-unverifiable'){setHeld('upgrade-unverifiable');return;}
  const found=await projectStore.inspectLibrary(localStorage);
  if(found.status==='current'||found.status==='absent'){void initProjectLibrary();return;}
  if(found.status!=='older'){setHeld('open-failed');return;}
  setHeld('upgrade-required',{inv:found.inventory});
  openBackupCheck();
}
// Hold state. While the project library is not opened (still checking, older, newer, unreadable, blocked or unavailable) the editor is removed from view and
// inert, and every edit, save, import, export and shortcut path is refused in code too, because inert is not a programmatic barrier. Only a successful open clears it.
let heldState={code:'checking'};
const heldInert=on=>{for(const el of document.querySelectorAll('#app>.topbar,#app>.workspace'))el.inert=on};
function setHeld(code,detail){heldState={code,detail:detail||null};clearTimeout(saveTimer);heldInert(true);$('app').classList.add('is-held');renderHeld();renderImportQueue();}
function clearHeld(){heldState=null;heldInert(false);applyLossyView();$('app').classList.remove('is-held');const panel=$('heldPanel');panel.hidden=true;panel.replaceChildren();renderImportQueue();}
function heldText(code){
  const keep=tx('אפשר להמשיך להשתמש בגרסה הקודמת.','You can keep using the previous version.');
  if(code==='grouped-present')return[tx('נמצא סביבת עבודה מקובצת (ניסיונית)','A grouped workspace (experimental) is present'),tx('נמצאו נתוני סביבת עבודה מקובצת באותו דפדפן, או שאי אפשר לבדוק אותם, ולכן העורך הרגיל לא שומר שינויים חדשים בספרייה ולא מנקה גיבויים. פעולות שאושרו רגע לפני שזוהו הנתונים ייתכן שכבר הושלמו. גיבויי עריכה שלא נשמרו נשארים באחסון המקומי, ואפשר לייצא את העריכה הנוכחית כקובץ. ','Grouped-workspace data is present in this browser, or could not be checked, so the flat editor will not commit new changes to the library or clear its backups. Operations admitted just before this data was noticed may already have completed. Unsaved-edit backups stay in local storage, and you can export the current edit as a file. ')]
  if(code==='checking')return[tx('פותח את ספריית המצגות','Opening the project library'),tx('בודק את הספרייה השמורה בדפדפן. העורך יופיע ברגע שהיא נפתחת.','Checking the library saved in this browser. The editor appears once it opens.')];
  if(code==='upgrade-required')return[tx('הספרייה בפורמט ישן ולא נפתחה','The library is in an older format and was not opened'),tx('הגרסה הזו לא משדרגת ספרייה קיימת, ולכן היא לא נפתחה. ','This version does not upgrade an existing library, so it was not opened. ')+keep];
  if(code==='upgrade-unverifiable')return[tx('אי אפשר לבדוק את גרסת הספרייה','The library version cannot be checked'),tx('הדפדפן לא מאפשר לבדוק את גרסת הספרייה, ולכן היא לא נפתחה. ','This browser cannot report the library version, so it was not opened. ')+keep];
  if(code==='newer-library')return[tx('הספרייה נכתבה בגרסה חדשה יותר','The library was written by a newer version'),tx('הספרייה נכתבה בגרסה חדשה יותר של AI Studio ולכן הגרסה הזו לא פותחת אותה. פתחו את הגרסה החדשה יותר. ','The library was written by a newer AI Studio, so this version does not open it. Open the newer version. ')+keep];
  if(code==='blocked')return[tx('הספרייה פתוחה בלשונית אחרת','The library is open in another tab'),tx('ספריית המצגות עדיין פתוחה בלשונית אחרת של AI Studio. סגרו את הלשוניות האחרות ולחצו "בדיקה חוזרת". ','The library is still open in another AI Studio tab. Close the other tabs and press "Check again". ')+keep];
  return[tx('אחסון הפרויקטים לא זמין','Project storage is unavailable'),tx('לא ניתן לפתוח את אחסון הפרויקטים בדפדפן הזה, ולכן העורך לא נפתח ושום דבר לא יישמר. ','Project storage cannot be opened in this browser, so the editor stays closed and nothing would be saved. ')+keep];
}
function renderHeld(){
  const panel=$('heldPanel');if(!heldState){return;}
  const[title,message]=heldText(heldState.code);
  const h=document.createElement('h1');h.id='heldTitle';h.textContent=title;
  const p=document.createElement('p');p.id='heldMessage';p.textContent=message;
  const row=document.createElement('div');row.className='held-actions';
  const mk=(id,label,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='btn-ghost';b.textContent=label;b.onclick=fn;row.append(b);};
  if(heldState.code==='upgrade-required'&&heldState.detail?.inv)mk('heldReview',tx('בדיקת קובצי גיבוי','Check backup files'),openBackupCheck);
  if(heldState.code==='grouped-present')mk('heldExport',tx('ייצוא העריכה הנוכחית','Export the current edit'),()=>{try{download(new Blob([JSON.stringify(stampSchema(doc))],{type:'application/json'}),'current-edit.aistudio.json')}catch{toast(tx('הייצוא נכשל','Export failed'))}});
  if(heldState.code!=='checking')mk('heldRetry',tx('בדיקה חוזרת','Check again'),()=>{initSeq++;setHeld('checking');void initProjectLibrary();});
  mk('heldLang',uiLang==='he'?'EN':'עברית',()=>{uiLang=uiLang==='he'?'en':'he';document.documentElement.lang=uiLang;document.documentElement.dir=uiLang==='he'?'rtl':'ltr';$('modalRoot').replaceChildren();renderHeld();});
  panel.replaceChildren(h,p,row);panel.hidden=false;panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','heldTitle');renderImportQueue();
}
function openBackupCheck(){
  const inv=heldState?.detail?.inv;if(!inv)return;
  const prot=projectStore.protectedState(inv);
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
  const show=(target,state,label,text)=>{target.dataset.state=state;target.replaceChildren(el('strong','',label+' '),document.createTextNode(text))};
  const noteNonAtomic=tx('שני אזורי האחסון נקראים בזה אחר זה, ולכן שינוי תוך כדי קריאה עלול לא להיות מזוהה.','The two storage areas are read one after the other, so a change made during reading may go unnoticed.');
  const picker=(id,label,multiple,onPick)=>{
    const wrap=el('div','guard-pick');let gen=0;
    const lab=el('label','guard-btn secondary');lab.htmlFor=id;lab.append(el('span','',label));
    const input=document.createElement('input');input.type='file';input.id=id;input.className='sr-only';input.accept='.json,application/json';input.multiple=!!multiple;
    const name=el('span','guard-filename',tx('לא נבחר קובץ','No file chosen'));name.id=id+'Name';
    input.onchange=()=>{const n=input.files?input.files.length:0;name.textContent=n===0?tx('לא נבחר קובץ','No file chosen'):n===1?input.files[0].name:tx(n+' קבצים נבחרו',n+' files chosen');const mine=++gen;onPick(input,()=>mine===gen&&input.isConnected)};
    lab.append(input);wrap.append(lab,name);return wrap;
  };
  openModal(tx('גיבוי הספרייה','Back up your library'),
    tx('הגרסה הזו לא פותחת את הספרייה השמורה בדפדפן, והפרויקטים לא שונו. שמרו גיבוי לפני שממשיכים.','This version does not open the library saved in this browser, and your projects were not changed. Save a backup first.'),
    (slot,close)=>{
      const box=el('div','upgrade-guard');box.id='upgradeGuard';
      if(prot.blocked){
        const warn=el('div','guard-callout');warn.setAttribute('role','note');
        warn.append(el('strong','',tx('לא מכוסה בקובצי הפרויקטים: ','Not covered by per-project files: ')),document.createTextNode(tx(prot.history.length+' פרויקטים עם היסטוריית גרסאות, '+prot.pending.length+' עריכות שלא נשמרו, '+prot.unreadable.length+' בפורמט שלא נבדק. הארכיון המלא שומר אותם, אבל הגרסה הזו לא יכולה לשחזר אותו.',prot.history.length+' with version history, '+prot.pending.length+' unsaved edits, '+prot.unreadable.length+' in an unchecked format. The full archive keeps them, but this version cannot restore it.')));
        box.append(warn);
      }
      // 1. Full archive: the recommended action.
      const full=el('section','guard-card');
      const fh=el('h3','',tx('ארכיון מלא (מומלץ)','Full archive (recommended)'));fh.id='archiveHeading';full.setAttribute('aria-labelledby','archiveHeading');
      const disclose=el('p','guard-note',tx('כולל כל מה ששמור כאן: כל הפרויקטים, היסטוריית גרסאות, הטקסט של עריכות שלא נשמרו וסימוני מחיקה. שום דבר לא נשלח לשום מקום, והדפדפן קובע איפה הקובץ נשמר.','Includes everything stored here: all projects, version history, the text of unsaved edits and deletion markers. Nothing is sent anywhere; your browser decides where the file is saved.'));
      const aDown=el('button','guard-btn primary',tx('הורדת ארכיון מלא','Download full archive'));aDown.type='button';aDown.id='archiveDownload';
      const aRes=el('div','guard-result');aRes.id='archiveResult';aRes.setAttribute('role','status');
      aDown.onclick=async()=>{
        const aHad=document.activeElement===aDown;aDown.disabled=true;aDown.setAttribute('aria-busy','true');show(aRes,'busy',tx('קורא…','Reading…'),tx('הספרייה נקראת ונבדקת.','Reading and checking the library.'));
        try{
          const cap=await AIStudioArchive.captureObservation({storage:localStorage});
          if(cap.status!=='present'){show(aRes,'error',tx('לא נוצר ארכיון.','No archive was created.'),tx('הספרייה לא נקראה במלואה ('+cap.status+'). שום דבר לא הורד.','The library could not be read in full ('+cap.status+'). Nothing was downloaded.'));return;}
          const built=await AIStudioArchive.buildArchive(cap.observation);
          if(!built.ok){show(aRes,'error',tx('לא ניתן ליצור ארכיון נאמן.','A faithful archive cannot be created.'),built.problems.map(x=>x.code).join(', ')+tx('. שום דבר לא הורד.','. Nothing was downloaded.'));return;}
          const verified=await AIStudioArchive.validateArchiveText(built.text);
          if(!verified.ok||verified.fingerprint!==built.fingerprint){show(aRes,'error',tx('לא נוצר ארכיון.','No archive was created.'),tx('הקובץ שנוצר לא עבר בדיקה. שום דבר לא הורד.','The generated file did not pass its own check. Nothing was downloaded.'));return;}
          download(new Blob([built.text],{type:'application/json'}),'ai-studio-library-archive.json');
          show(aRes,'ok',tx('הורדה התבקשה.','Download requested.'),tx('הדפדפן בוחר איפה הקובץ נשמר, והאפליקציה לא יודעת אם נשמר. כדי לוודא, בחרו את הקובץ השמור למטה. טביעת אצבע: '+built.fingerprint.slice(0,12)+'. הקובץ משקף את מה שנקרא ברגע הזה.','Your browser chooses where the file goes, and this app cannot tell whether it was saved. To confirm, choose the saved file below. Fingerprint: '+built.fingerprint.slice(0,12)+'. It reflects what was read at this moment.'));
        }catch{show(aRes,'error',tx('יצירת הארכיון נכשלה.','Creating the archive failed.'),tx('שום דבר לא הורד.','Nothing was downloaded.'));}
        finally{aDown.disabled=false;aDown.removeAttribute('aria-busy');if(aHad&&aDown.isConnected)aDown.focus();}
      };
      full.append(fh,disclose,aDown,aRes);
      // 2. Check an archive file.
      const check=el('section','guard-card');
      const ch=el('h3','',tx('בדיקת קובץ ארכיון','Check an archive file'));ch.id='archiveCheckHeading';check.setAttribute('aria-labelledby','archiveCheckHeading');
      const cRes=el('div','guard-result');cRes.id='archiveCheckResult';cRes.setAttribute('role','status');
      const aPick=picker('archiveFile',tx('בחירת קובץ ארכיון','Choose archive file'),false,async (input,cur)=>{
        const f=input.files&&input.files[0];cRes.textContent='';delete cRes.dataset.state;if(!f)return;
        show(cRes,'busy',tx('בודק…','Checking…'),f.name);
        try{
          if(f.size>AIStudioArchive.LIMITS.totalBytes){show(cRes,'error',tx('הקובץ אינו ארכיון תקין.','Not a valid archive.'),tx('הוא גדול מדי. לא נעשה בו שימוש.','It is too large. It was not used.'));return;}
          const fileText=await f.text();if(!cur())return;
          const checked=await AIStudioArchive.validateArchiveText(fileText);if(!cur())return;
          if(!checked.ok){show(cRes,'error',tx('הקובץ אינו ארכיון תקין.','Not a valid archive.'),checked.problems.map(x=>x.code).join(', ')+tx('. לא נעשה בו שימוש.','. It was not used.'));return;}
          const cap=await AIStudioArchive.captureObservation({storage:localStorage});if(!cur())return;
          const now=cap.status==='present'?await AIStudioArchive.buildArchive(cap.observation):null;if(!cur())return;
          if(!now||!now.ok){show(cRes,'warn',tx('הקובץ שלם.','The file is intact.'),tx('הספרייה לא נקראה במלואה כדי להשוות.','The library could not be read in full to compare.'));return;}
          if(now.fingerprint===checked.fingerprint)show(cRes,'ok',tx('תואם.','Match.'),tx('הקובץ שלם ותואם למה שנקרא עכשיו מהספרייה. זה לא מוכיח ששחזור יעבוד. ','The file is intact and matches what was just read from the library. This does not prove a restore will work. ')+noteNonAtomic);
          else show(cRes,'warn',tx('שונה.','Differs.'),tx('הקובץ שלם, אבל הספרייה שונה ממנו: היא השתנתה מאז או תוך כדי הקריאה. הורידו ארכיון חדש. ','The file is intact, but the library differs from it: it changed since, or during reading. Download a new archive. ')+noteNonAtomic);
        }catch{if(!cur())return;show(cRes,'error',tx('הבדיקה נכשלה.','The check failed.'),tx('הקובץ לא שונה ולא נעשה בו שימוש.','The file was not changed or used.'));}
      });
      check.append(ch,aPick,cRes);
      const limits=el('p','guard-limits');limits.id='archiveLimits';
      limits.append(el('strong','',tx('מגבלות: ','Limits: ')),document.createTextNode(tx('גרסה זו לא יכולה לשחזר ארכיון, והוא לא מאפשר שדרוג. ','This version cannot restore an archive, and having one does not enable an upgrade. ')+noteNonAtomic));
      // 3. Per-project files, collapsed.
      const per=document.createElement('details');per.id='perProject';per.className='guard-details';
      const sum=el('summary','',tx('קובצי פרויקט בודדים (המסמך הנוכחי בלבד)','Per-project files (current document only)'));per.append(sum);
      per.append(el('p','guard-note',tx('הגרסה הזו לא משדרגת את הספרייה. אפשר להוריד קובץ לכל פרויקט ולבדוק שהוא תואם למה שנשמר בבדיקת הספרייה האחרונה. אם לשונית אחרת כותבת אחר כך, סגרו ולחצו "בדיקה חוזרת": הספרייה נקראת שוב והבדיקה נפתחת מחדש. הבדיקה לא משנה את הספרייה ולא מאשרת שדרוג. הדפדפן לא מאשר שקובץ נשמר בדיסק, ולכן בחרו אותם בחזרה.','This version does not upgrade the library. You can download a file per project and check that it matches what was stored at the last library check. If another tab writes later, close this and press Check again, which reads the library again and reopens this check. The check does not change the library and does not approve an upgrade. The browser does not confirm a file reached disk, so pick the files back.')));
      per.append(el('p','guard-note',tx('נכון לבדיקת הספרייה האחרונה, הכיסוי הוא המסמך הנוכחי של כל פרויקט ('+inv.records.length+'). אין בו היסטוריית גרסאות או עריכות שלא נשמרו.','Coverage as of the last library check: the current document of each project ('+inv.records.length+'). No version history or unsaved edits are included.')));
      inv.records.forEach((record,index)=>{
        const row=el('div','project-row');
        const name=el('span','',String(record.document&&record.document.title||''));
        const b=el('button','guard-btn secondary',tx('הורדת קובץ גיבוי','Download backup file'));b.type='button';b.dataset.backupIndex=String(index);
        b.onclick=()=>download(new Blob([projectStore.backupText(record)],{type:'application/json'}),'presentation-backup-'+(index+1)+'.aistudio.json');
        row.append(name,b);per.append(row);
      });
      const result=el('div','guard-result');result.id='upgradeResult';result.setAttribute('role','status');
      const pPick=picker('upgradeFiles',tx('בחירת כל הקבצים ששמרתם','Choose all the files you saved'),true,async (input,cur)=>{
        const files=[...input.files],bad=[],read=[];result.textContent='';delete result.dataset.state;
        for(const f of files){if(f.size>25*1024*1024){bad.push(f.name);continue}try{const t=await f.text();if(!cur())return;read.push({name:f.name,text:t})}catch{if(!cur())return;bad.push(f.name)}}
        if(!cur())return;
        const checked=projectStore.verifyBackups(inv,read);
        if(checked.ok&&!bad.length)show(result,'ok',tx('תואם.','Match.'),tx('כל '+inv.records.length+' הקבצים תואמים בדיוק לפרויקטים השמורים. זה מאשר שהעותקים קריאים עכשיו, לא שהם יישארו זמינים, ולא מאפשר שדרוג.','All '+inv.records.length+' files match the stored projects exactly. This confirms the copies are readable now, not that they will stay available, and it does not enable an upgrade.'));
        else show(result,'warn',tx('לא תואם.','No match.'),tx('הקבצים לא תואמים: '+(checked.problems.length+bad.length)+' בעיות (חסר, מיותר, שונה או לא קריא).','The files do not match: '+(checked.problems.length+bad.length)+' problems (missing, extra, changed or unreadable).'));
      });
      per.append(pPick,result);
      const keep=el('button','guard-btn secondary',tx('סגירה','Close'));keep.type='button';keep.id='upgradeNotNow';keep.onclick=()=>{close();$('heldReview')?.focus()};
      const foot=el('div','guard-foot');foot.append(keep);
      box.append(full,check,limits,per,foot);slot.append(box);
    },true);
  const dlg=$('modalRoot').querySelector('.modal');
  if(dlg){dlg.classList.add('held-dialog');dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');const h2=dlg.querySelector('h2');if(h2){h2.id='backupDialogTitle';dlg.setAttribute('aria-labelledby','backupDialogTitle');}}
  const panel=$('heldPanel');panel.inert=true;panel.setAttribute('aria-hidden','true');
  ($('archiveDownload')||$('modalRoot').querySelector('button,input'))?.focus();
}
// Every way of closing the backup dialog (Close, cross, backdrop, Escape) ends here: the panel is reachable again and focus returns to its button.
new MutationObserver(()=>{if(heldState&&!$('modalRoot').childElementCount){const panel=$('heldPanel');panel.inert=false;panel.removeAttribute('aria-hidden');setTimeout(()=>{if(heldState&&!$('modalRoot').childElementCount)($('heldReview')||$('heldRetry'))?.focus();},0);}}).observe($('modalRoot'),{childList:true});
async function activateProject(id){if(heldState)return false;
   const rgG=rgEpoch,pid0=projectId,doc0=doc,seq0=editSeq;const stale=()=>heldState||rgG!==rgEpoch||projectId!==pid0||doc!==doc0||editSeq!==seq0;
   if(!await flushCurrentProject())return false;
   if(stale())return false;
   const entry=await projectStore.load(id);
   if(stale())return false;
   if(!entry){toast(tx('הפרויקט לא נמצא','Project not found'));return false;}
   slideMulti.clear();sessionLocks.clear();doc=loadDocument(entry.document);publishNotice(doc);
   projectId=id;savedBaseline=entry.updatedAt;
   projectStore.setActive(localStorage,id);
   clearDeckPalettes();history=[];future=[];slideIndex=0;clearSelection();inspectorMode='slide';
   renderAll();savedLabel(true);await refreshProjectCounter();
   welcomeHide?.();return true;
 }
// STARTUP IMPORT CUSTODY (scratch candidate). A file accepted while the library is not ready (checking, held, unavailable) is kept as the exact File object in memory in one ordered list. It is imported only by ONE serialized drain, one complete operation at a time, and only while the library is ready for the same generation. Nothing is persisted, auto-deleted or dropped on hold/Check again: the user can Import or Discard.
const importAdmitted=()=>!heldState&&projectStorageReady&&readyGen===rgEpoch;
function enqueueImport(file){importQueue.push({id:++importSeq,file,name:file.name||'file',status:'pending',gen:initSeq,reason:'',createdId:null});renderImportQueue();if(importAdmitted())void drainImports(true);}
function discardImport(id){const i=importQueue.findIndex(x=>x.id===id&&x.status!=='running');if(i>=0)importQueue.splice(i,1);renderImportQueue();}
function discardAllImports(){for(let i=importQueue.length-1;i>=0;i--)if(importQueue[i].status!=='running')importQueue.splice(i,1);renderImportQueue();}
function importQueueText(){const n=importQueue.length;return tx((n===1?'קובץ אחד ממתין לייבוא ולא יובא עדיין':n+' קבצים ממתינים לייבוא ולא יובאו עדיין')+'. פעולות שאושרו לפני שהספרייה נחסמה ייתכן שכבר הושלמו.',n+' file(s) waiting to import, not imported yet. Operations admitted before the library was blocked may have completed.');}
function renderImportQueue(){
  let bar=document.getElementById('importQueueBar');const host=heldState?$('heldPanel'):document.body;if(bar&&bar.parentNode!==host){bar.remove();bar=null;}
  if(!importQueue.length){if(bar)bar.remove();return;}
  if(!bar){bar=document.createElement('div');bar.id='importQueueBar';bar.setAttribute('role','status');bar.style.cssText=heldState?'margin-top:14px;border-top:1px solid #c9ccdf;padding-top:10px;font:14px system-ui,sans-serif;color:inherit':'position:fixed;inset-inline:12px;bottom:12px;z-index:60;background:#fff;border:1px solid #c9ccdf;border-radius:10px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.12);font:14px system-ui,sans-serif;color:#1a2236';host.append(bar);}
  const msg=document.createElement('div');msg.textContent=importQueueText();
  const list=document.createElement('ul');list.style.cssText='margin:6px 0;padding:0;list-style:none';
  for(const it of importQueue){const li=document.createElement('li');li.style.cssText='display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #e3e5f0';const nm=document.createElement('span');nm.style.cssText='flex:1 1 auto;min-width:0;overflow-wrap:anywhere;unicode-bidi:isolate';nm.dir='auto';nm.style.textAlign=document.documentElement.dir==='rtl'?'right':'left';nm.title=it.name;nm.textContent=it.name+(it.status==='running'?' ('+tx('מייבא','importing')+')':it.status==='failed'?' ('+it.reason+')':'');li.append(nm);if(it.status!=='running'){const d=document.createElement('button');d.type='button';d.className='btn-ghost';d.dataset.discardImport=String(it.id);d.textContent=tx('הסר','Discard');d.style.flex='none';d.onclick=()=>discardImport(it.id);li.append(d);}list.append(li);}
  const row=document.createElement('div');
  const go=document.createElement('button');go.type='button';go.className='btn-ghost';go.id='importQueueGo';go.textContent=tx('ייבוא עכשיו','Import now');go.disabled=!importAdmitted()||importDraining;go.onclick=()=>{for(const it of importQueue)if(it.status==='failed')it.status='pending';void drainImports(false);};
  const all=document.createElement('button');all.type='button';all.className='btn-ghost';all.id='importQueueDiscardAll';all.textContent=tx('הסר הכל','Discard all');all.onclick=discardAllImports;
  row.append(go,all);bar.replaceChildren(msg,list,row);for(const bt of bar.querySelectorAll('button')){bt.style.color='#1a2236';bt.style.opacity=bt.disabled?'.55':'1';}
}
async function importOne(it){
  // reconcile a project already created by an interrupted earlier attempt instead of creating a duplicate
  if(it.createdId){let e,loadErr=false;try{e=await projectStore.load(it.createdId);}catch(x){loadErr=true;}if(loadErr)return 'refused';if(e){const ok=await activateProject(it.createdId);if(ok){it.createdId=null;toast(tx('הפרויקט שנוצר קודם נפתח, בלי עותק נוסף','Opened the project created earlier, no duplicate'));return 'done';}return 'refused';}it.createdId=null;}
  lastCreatedOrphan=null;
  const r=await openJSON(it.file);
  if(lastCreatedOrphan){it.createdId=lastCreatedOrphan;lastCreatedOrphan=null;}
  return r;
}
async function drainImports(auto){
  if(importDraining||!importAdmitted())return;
  importDraining=true;
  try{
    for(;;){
      const it=importQueue.find(x=>x.status!=='running'); // strict FIFO: the oldest retained item decides; nothing leaps it
      if(!it||it.status!=='pending'||(auto&&it.gen!==initSeq)||!importAdmitted())break;
      it.status='running';renderImportQueue();
      let r;try{r=await importOne(it);}catch(error){r='failed:'+(error&&error.message||'error');}
      if(r==='done'||r==='cancelled'){const i=importQueue.indexOf(it);if(i>=0)importQueue.splice(i,1);}
      else if(typeof r==='string'&&r.startsWith('failed')){it.status='failed';it.reason=r.slice(7)||tx('נכשל','failed');}
      else{it.status='pending';it.reason='';break;} // refused (held/stale): keep it, stop; Import now retries
    }
  }finally{importDraining=false;renderImportQueue();}
}
 async function createNewProject(document,{preserveUnchangedSource=false,onCounterRefresh=null}={}){
   const refuse=()=>{toast(tx('הקובץ עדיין לא יובא. הוא ממתין לספרייה.','File not imported yet, waiting for library.'));return false};
   if(heldState)return refuse();
   // #168 defense in depth: never let two creates overlap. A second admission while one is in flight
   // (a double change event on the file input, a New deck or restore click racing an import, a retried
   // drain racing a fresh admission) used to reach projectStore.create as well, leaving duplicate
   // projects and orphan/stale fallout. Refuse it; the queue keeps its item pending for a later retry
   // and the button caller can simply click again once the first create settles.
   if(createInFlight){toast(tx('יצירת פרויקט אחרת עדיין מתבצעת. נסו שוב בעוד רגע.','Another project is still being created. Try again in a moment.'));return false;}
   createInFlight=true;
   try{
   const rgG=rgEpoch,pid0=projectId,doc0=doc,seq0=editSeq;
   const stale=()=>heldState||rgG!==rgEpoch||!projectStorageReady;
   let mustFlush=true;
   if(preserveUnchangedSource){
     try{await saveQueue;const source=await projectStore.load(projectId);mustFlush=!source||JSON.stringify(source.document)!==JSON.stringify(stampSchema(doc));}
     catch{toast(tx('לא ניתן לבדוק את שמירת המקור. נסה שוב אחרי שמירתו.','Cannot verify the original save. Retry after it saves.'));return false;}
     if(stale())return refuse();
   }
   if(mustFlush){if(!await flushCurrentProject())return stale()?refuse():false;}
   else{clearTimeout(saveTimer);saveTimer=null;}
   if(stale()||projectId!==pid0||doc!==doc0||editSeq!==seq0)return refuse(); // late hold, Retry, project change or edit during flush: nothing created, incoming stays with the caller
   let newId;
   createOutcome={id:null,installed:false};
   try{newId=await projectStore.create(stampSchema(document));createOutcome.id=newId;}
   catch(error){if(error&&error.code==='grouped-present'||stale())return refuse();toast(tx('יצירת הפרויקט נכשלה. הקובץ הנוכחי לא הוחלף.','New project storage failed; current deck was not replaced.'));return false;}
   let baseline=null,baseErr=false;
   try{baseline=(await projectStore.load(newId))?.updatedAt||null;}catch(e){baseErr=true;}
   if(baseErr||stale()||projectId!==pid0||doc!==doc0||editSeq!==seq0){lastCreatedOrphan=newId;toast(tx('הפרויקט החדש נוצר אך לא נפתח: הספרייה נחסמה או שהמצב השתנה. הוא נשמר ויפתח בניסיון הבא, בלי ליצור עותק נוסף.','The new project was created but not opened: the library was blocked or state changed. It is kept and will be opened on retry without making a duplicate.'));return false;}
   slideMulti.clear();sessionLocks.clear();doc=normalizeDocument(document);publishNotice(document);projectId=newId;savedBaseline=baseline;createOutcome.installed=true;
   projectStore.setActive(localStorage,projectId);
   clearDeckPalettes();history=[];future=[];slideIndex=0;clearSelection();inspectorMode='slide';
   renderAll();savedLabel(true);
   // The library counter is cosmetic (the delete flow already treats its failure as non-fatal). Awaiting it here let a
   // stalled or failed library read keep a COMPLETED import 'running' forever: the queue bar stuck on '(importing)'
   // with Import now disabled until a reload. A fast counter failure marked the installed import 'failed',
   // inviting a retry that duplicated the project. The import settles as soon as the deck is installed; the counter
   // catches up on its own, and the next save or library action refreshes it anyway.
   const counterRefresh=refreshProjectCounter();
   void counterRefresh.catch(()=>{});
   onCounterRefresh?.(counterRefresh);
   welcomeHide?.();return true;
   }finally{createInFlight=false;}
 }
 let legacyRecovery=null,recoveryRead=0;
 const recoveryLabel=()=>legacyRecovery?.state==='needs-review'
   ? tx('גיבוי ישן לבדיקה','Legacy backup needs review')
   : tx('שחזור','Recovery');
 // Dialog actions: a hold that arrives mid-action is refused quietly (the held panel is the signal); any other failure is reported, never swallowed.
 function guardedAction(fn){return async()=>{try{await fn()}catch(error){if(error&&(error.code==='grouped-present'||error.code==='grouped-workspace-present'))return;toast(error&&typeof error.code==='string'&&/^(legacy|delete)-/.test(error.code)?recoveryFailure(error):tx('הפעולה נכשלה. נסו שוב או טענו מחדש את הדף.','The action failed. Try again or reload the page.'))}}}
 function recoveryFailure(error,deleting=false){
   switch(error.code){
     case 'legacy-lock-unavailable':
       return tx('הדפדפן אינו תומך בנעילת לשוניות. אפשר לייצא את הגיבוי.','This browser lacks Web Locks. You can still export the backup.');
     case 'legacy-fallback-changed':
       return tx('הגיבוי או מצב השחזור השתנו. בדקו את הפרטים המעודכנים.','The backup or its recovery state changed. Review the updated details.');
     case 'legacy-decision-write-failed':
     case 'delete-guard-failed':
       return tx('הדפדפן סירב לשמור את ההחלטה. הפרויקט והגיבוי נשמרו.','Browser storage refused the change. Existing projects and the backup were kept.');
     case 'legacy-id-conflict':
       return tx('מזהה השחזור תפוס. הפרויקט הקיים והגיבוי נשמרו.','The recovery ID is occupied. The existing project and backup were kept.');
     default:
       return deleting ? tx('המחיקה נכשלה','Delete failed')
         : tx('הפעולה נכשלה. הגיבוי נשאר זמין לייצוא.','The operation failed. The backup remains available for export.');
   }
 }
 function renderRecovery(){
   const button=$('recoveryBtn');
   if(button){button.hidden=!legacyRecovery||legacyRecovery.state==='recognized';button.textContent=recoveryLabel();}
   const libraryButton=$('libraryRecoveryBtn');
   if(libraryButton){libraryButton.hidden=!legacyRecovery||legacyRecovery.state==='recognized';libraryButton.textContent=recoveryLabel();}
   const slot=$('legacyRecoveryDetails');
   if(!slot)return;
   slot.closest('.modal').dir=uiLang==='he'?'rtl':'ltr';
   slot.replaceChildren();
   const recovery=legacyRecovery;
   if(!recovery||recovery.state==='recognized'){
     slot.textContent=recovery
       ? tx('העותק זמין בספריית המצגות.','The copy is available in the project library.')
       : tx('אין גיבוי ישן זמין.','No legacy backup is available.');
     return;
   }
   const title=document.createElement('p');title.dir='auto';title.textContent=recovery.title??tx('גיבוי ישן','Legacy backup');
   const detail=document.createElement('p');
   const details={
     'unknown-history':tx('בדקו את הגיבוי לפני הוספת עותק לספרייה.','Review the backup before adding a copy to the library.'),
     'unprovenanced-deletion':tx('לא ניתן לקבוע אם הגיבוי שייך לפרויקט שנמחק.','The deleted project could not be linked to this backup.'),
     'deleted-project':tx('הפרויקט ששויך לגיבוי נמחק.','The project linked to the backup was deleted.'),
     'missing-project':tx('הפרויקט ששויך לגיבוי חסר בספרייה.','The project linked to the backup is missing from the library.'),
     'invalid-fallback':tx('אפשר לייצא את הגיבוי. פורמט המצגת אינו נתמך.','You can export this backup. The deck format is unsupported.')
   };
   detail.textContent=recovery.writable
     ? details[recovery.reason]||details['unknown-history']
     : tx('הדפדפן אינו תומך בנעילת לשוניות. אפשר לייצא את הגיבוי.','This browser lacks Web Locks. You can still export the backup.');
   const actions=document.createElement('div');actions.className='modal-actions';
   function action(id,label,run,enabled=true){
     const button=document.createElement('button');button.type='button';button.id=id;
     button.className='modal-secondary';button.textContent=label;button.disabled=!enabled;
     button.onclick=async()=>{
       const buttons=[...actions.children].filter(control=>!control.disabled);
       buttons.forEach(control=>{control.disabled=true;});
       try{await run();}catch(error){toast(recoveryFailure(error));}
       finally{await refreshLegacyRecovery();buttons.forEach(control=>{control.disabled=false;});}
     };
     actions.append(button);
   }
   action('exportLegacyBtn',tx('ייצוא הגיבוי המקורי','Export exact backup'),async()=>{
     const raw=await projectStore.exportLegacyFallback(localStorage,recovery.fingerprint);
     download(new Blob([raw],{type:'application/json'}),'legacy-backup.aistudio.json');
   });
   action('restoreLegacyBtn',tx('שחזור כפרויקט חדש','Restore as new'),async()=>{
     const result=await projectStore.restoreLegacyFallback(localStorage,recovery);
     await refreshProjectCounter();
     toast(result.receiptSaved===false
       ? tx('הפרויקט שוחזר. לא ניתן היה לשמור אישור שחזור.','Project restored. Browser storage refused the recovery receipt.')
       : tx('העותק זמין בספריית המצגות.','The copy is available in the project library.'));
   },recovery.writable&&recovery.schemaVersion!==null);
   if(recovery.state==='needs-review'){
     action('hideLegacyBtn',tx('הסתרת תזכורת','Hide reminder'),async()=>{
       await projectStore.hideLegacyReminder(localStorage,recovery);
       if(slot.isConnected)slot.closest('.modal-backdrop').remove();
     },recovery.writable);
   }
   slot.append(title,detail,actions);
 }
 // Startup passes propagate=true so a failed library probe reaches the held-state gate instead of continuing into an open that would create the library.
 async function refreshLegacyRecovery(propagate=false){
   const request=++recoveryRead;
   try{
     const {recovery}=await projectStore.migrateLegacy(localStorage);
     if(request!==recoveryRead)return;
     if(JSON.stringify(legacyRecovery)===JSON.stringify(recovery))return;
     legacyRecovery=recovery;renderRecovery();
   }catch(error){
     if(propagate&&error.code!=='legacy-fallback-changed')throw error;
     if(request===recoveryRead&&error.code!=='legacy-fallback-changed')toast(recoveryFailure(error));
   }
 }
 function showLegacyRecovery(){
   openModal(tx('שחזור גיבוי ישן','Legacy recovery'),'',
     slot=>{
       slot.previousElementSibling.remove();
       slot.id='legacyRecoveryDetails';slot.setAttribute('aria-live','polite');
     });
   renderRecovery();void refreshLegacyRecovery();
 }
 function wireLegacyRecovery(){
   const button=document.createElement('button');button.type='button';button.id='recoveryBtn';button.className='btn-ghost';
   button.setAttribute('aria-haspopup','dialog');button.hidden=true;button.onclick=showLegacyRecovery;
   $('projectsBtn').after(button);
   window.addEventListener('storage',event=>{
     const {LEGACY_KEY,LEGACY_DECISION_PREFIX,DELETED_PREFIX}=projectStore.constants;
     if(event.storageArea===localStorage&&(event.key===null||event.key===LEGACY_KEY||
         event.key.startsWith(LEGACY_DECISION_PREFIX)||event.key.startsWith(DELETED_PREFIX))){
       void refreshLegacyRecovery();
     }
   });
 }
 async function showProjects(){
   if(!projectStorageReady){toast(tx('ספריית המצגות אינה זמינה','Project library unavailable'));return;}
   if(!await flushCurrentProject())return;
   const entries=await projectStore.list();
   openModal(tx('ספריית המצגות המקומית','Local project library'),
     tx('כל פרויקט נשמר בדפדפן זה בלבד. מעבר מחשב דורש ייצוא JSON.','Projects remain on this device. Export JSON to move between computers.'),
     (slot,close)=>{
       const recovery=document.createElement('button');recovery.type='button';recovery.id='libraryRecoveryBtn';
       recovery.className='modal-secondary';recovery.onclick=showLegacyRecovery;slot.append(recovery);
       const list=document.createElement('div');list.className='project-list';
       for(const entry of entries){
         const row=document.createElement('div');row.className='project-row';
         if(entry.id===projectId)row.classList.add('active');
         const meta=document.createElement('div');meta.className='project-meta';
         const title=document.createElement('strong');title.textContent=entry.title;
         const date=document.createElement('small');date.textContent=new Date(entry.updatedAt).toLocaleString(uiLang==='he'?'he-IL':'en-US');
         meta.append(title,date);
         const actions=document.createElement('div');actions.className='project-actions';
         const open=document.createElement('button');open.className='modal-primary';open.textContent=tx('פתח','Open');
         open.disabled=entry.id===projectId;
         open.onclick=async()=>{if(await activateProject(entry.id))close();};
         const dupe=document.createElement('button');dupe.className='modal-secondary';dupe.textContent=tx('שכפל','Duplicate');
         dupe.onclick=guardedAction(async()=>{
           const found=await projectStore.load(entry.id);
           if(!found)return;
           const duplicate=loadDocument(found.document);
           duplicate.title+=tx(' (עותק)',' (copy)');
           if(await createNewProject(duplicate))close();
         });
         const restore=document.createElement('button');restore.className='modal-secondary';restore.dataset.restoreLegacy='1';restore.textContent=tx('שחזר גרסה מקורית','Restore original');
         restore.title=tx('יוצר פרויקט חדש מהמצגת כפי שהייתה לפני השמירה הראשונה בגרסה 2','Creates a new project from the deck as it was before its first schema 2 save');
         const restorePrev=document.createElement('button');restorePrev.className='modal-secondary';restorePrev.dataset.restorePrevious='1';restorePrev.textContent=tx('שחזר גרסה 2 (לפני טקסט עשיר)','Restore version 2 (before rich text)');
         restorePrev.onclick=guardedAction(async()=>{const original=await projectStore.restorePrevious(entry.id);if(!original){toast(tx('אין גרסה קודמת שמורה','No earlier version stored'));return}const copy=loadDocument(original);copy.title=(copy.title+tx(' (גרסה 2)',' (version 2)')).slice(0,90);if(await createNewProject(copy))close();});
         const restoreS3=document.createElement('button');restoreS3.className='modal-secondary';restoreS3.dataset.restoreSchema3='1';restoreS3.textContent=tx('שחזר גרסה 3 (לפני הערות)','Restore version 3 (before comments)');
         restoreS3.onclick=guardedAction(async()=>{const original=await projectStore.restorePriorSchema3(entry.id);if(!original){toast(tx('אין גרסה קודמת שמורה','No earlier version stored'));return}const copy=loadDocument(original);copy.title=(copy.title+tx(' (גרסה 3)',' (version 3)')).slice(0,90);if(await createNewProject(copy))close();});
         const restoreS4=document.createElement('button');restoreS4.className='modal-secondary';restoreS4.dataset.restoreSchema4='1';restoreS4.textContent=tx('שחזר גרסה 4 (לפני רשימות)','Restore version 4 (before lists)');
         restoreS4.onclick=guardedAction(async()=>{const original=await projectStore.restorePriorSchema4(entry.id);if(!original){toast(tx('אין גרסה קודמת שמורה','No earlier version stored'));return}const copy=loadDocument(original);copy.title=(copy.title+tx(' (גרסה 4)',' (version 4)')).slice(0,90);if(await createNewProject(copy))close();});
         const restoreS5=document.createElement('button');restoreS5.className='modal-secondary';restoreS5.dataset.restoreSchema5='1';restoreS5.textContent=tx('שחזר גרסה 5 (לפני אנימציות)','Restore version 5 (before animations)');
         restoreS5.onclick=guardedAction(async()=>{const original=await projectStore.restorePriorSchema5(entry.id);if(!original){toast(tx('אין גרסה קודמת שמורה','No earlier version stored'));return}const copy=loadDocument(original);copy.title=(copy.title+tx(' (גרסה 5)',' (version 5)')).slice(0,90);if(await createNewProject(copy))close();});
         restore.onclick=guardedAction(async()=>{const original=await projectStore.restoreLegacy(entry.id);if(!original){toast(tx('אין גרסה מקורית שמורה','No original version stored'));return}const copy=loadDocument(original);copy.title=(copy.title+tx(' (מקור)',' (original)')).slice(0,90);if(await createNewProject(copy))close();});
         const del=document.createElement('button');del.className='modal-secondary';del.textContent=tx('מחק','Delete');
         del.disabled=entries.length<=1;
         del.onclick=async()=>{
           if(!confirm(tx('להסיר את "'+entry.title+'" מספריית המצגות? אם קיימים עותקי גיבוי, אפשר לשחזר אותם דרך ״שחזור״.','Remove "'+entry.title+'" from the library? If backup copies exist, they remain restorable through Recovery.')))return;
           if(!await flushCurrentProject())return;
           let committed=false,removed=false,stage='remove',outcome=null;
           try{
             outcome=await projectStore.remove(entry.id);removed=true;
             if(entry.id===projectId){
               stage='opening';
               const next=(await projectStore.list())[0];
               const loaded=next&&await projectStore.load(next.id);
               if(loaded){
                 slideMulti.clear();sessionLocks.clear();doc=loadDocument(loaded.document);publishNotice(doc);
                 projectId=loaded.id;savedBaseline=loaded.updatedAt;
                 projectStore.setActive(localStorage,projectId);
                 clearDeckPalettes();history=[];future=[];slideIndex=0;clearSelection();inspectorMode='slide';
                 renderAll();
               }
             }
             stage='counter';
             await refreshProjectCounter();close();toast(tx('הפרויקט נמחק','Project deleted'));
           }catch(error){
             // Typed outcome: removal is a fact only if remove() resolved or the store tagged what it really removed for THIS id. The open-edit warning uses the id that is ACTUALLY open now, not the one open at admission. Hold, motion-cleanup, failure to open the next deck and failure to refresh the counter stay distinct.
             const tagged=!!(error&&error.committed&&error.removedId===entry.id);
             if(removed||tagged){
               committed=true;close();
               const held=!!(error&&error.code==='grouped-present'),motion=!!(error&&error.stage==='motion-cleanup'),pend=(error&&error.pendingPayloads)>0;
               const he=uiLang==='he',openIsDeleted=projectId===entry.id;
               const facts=tagged?error:(outcome&&outcome.removedId===entry.id?outcome:null),motionOnly=!!(facts&&facts.libraryRemoved===false&&facts.motionRemoved);
               let m=motionOnly?(he?'עותק האנימציה נמחק (לא הייתה רשומה בספרייה).':'Its animation copy was deleted (it had no library entry).'):(he?'הפרויקט נמחק מהספרייה.':'Deleted from the library.');
               if(motion)m+=he?' עותק האנימציה שלו עדיין לא הוסר; מחקו שוב כדי להשלים.':' Its animation copy was not removed yet; delete again to finish.';
               if(held)m+=he?' סביבת העבודה נעצרה.':' The workspace is now held.';
               else if(!tagged&&stage==='opening')m+=he?' פתיחת הפרויקט הבא נכשלה; טענו מחדש כדי להמשיך.':' Opening the next project failed; reload to continue.';
               else if(!tagged&&stage==='counter')m+=he?' ספירת הספרייה לא התעדכנה.':' The library count could not be refreshed.';
               if(openIsDeleted)m+=pend?(he?' בלשונית הזו נשאר גיבוי של עריכה שלא נשמרה. ייצאו גם את העריכה הפתוחה לפני טעינה מחדש.':' This tab kept an unsaved-edit backup. Also export the open edit before reloading.'):(he?' העריכה הפתוחה אינה בספרייה. ייצאו אותה לפני טעינה מחדש.':' The open edit is not in the library. Export it before reloading.');
               toast(m);
               projectCount=null;$('projectsBtn').textContent=tx('ספריית מצגות','Project library')+' (?)';
               void refreshProjectCounter().catch(()=>{});
             }else toast(recoveryFailure(error,true));
           }
           finally{if(!committed)await refreshLegacyRecovery();}
         };
         actions.append(open,dupe);if(entry.hasLegacy)actions.append(restore);if(entry.hasPrevious)actions.append(restorePrev);if(entry.hasPriorSchema3)actions.append(restoreS3);if(entry.hasPriorSchema4)actions.append(restoreS4);if(entry.hasPriorSchema5)actions.append(restoreS5);actions.append(del);row.append(meta,actions);list.append(row);
       }
       slot.append(list);
     });
   renderRecovery();
 }
 // The toast never covers the load notice (it stays until dismissed and lists what was adjusted). Position is recomputed whenever either can have moved: new toast, notice shown or dismissed, resize, scroll.
 function placeToast(){const el=$('toast');if(!el)return;const notice=document.getElementById('repairNotice');
  el.style.top='';el.style.bottom='';if(!notice)return;
  const n=notice.getBoundingClientRect();if(n.top>=innerHeight||n.bottom<=0)return;
  const h=el.getBoundingClientRect().height,bottom=Math.max(35,Math.round(innerHeight-n.top+10));
  if(innerHeight-bottom-h<8){el.style.top='8px';el.style.bottom='auto'}else el.style.bottom=bottom+'px'}
 function exportErrorMessage(e){if(e&&e.code==='IMAGE_EXPORT_TOO_LARGE'&&Number.isInteger(e.slide))return tx('הייצוא נעצר: תמונה בשקופית '+e.slide+' גדולה מדי לאחר העיבוד. הקטינו או החליפו אותה ונסו שוב.','Export stopped: a picture on slide '+e.slide+' is too large after processing. Use a smaller picture or replace it and try again.');return e?e.message:''}
 function dismissToast(){clearTimeout(toastTimer);const t=$('toast');if(!t)return;t.classList.remove('visible','error');t.setAttribute('role','status');t.replaceChildren()}
 function showExportError(e){clearTimeout(toastTimer);const t=$('toast');if(!t)return;t.replaceChildren();t.classList.add('visible','error');t.setAttribute('role','alert');const span=document.createElement('span');span.className='toast-text';span.textContent=tx('שגיאת ייצוא: ','Export error: ')+exportErrorMessage(e);const btn=document.createElement('button');btn.type='button';btn.className='toast-close';btn.setAttribute('aria-label',tx('סגירה','Dismiss'));btn.textContent='×';btn.onclick=()=>dismissToast();t.append(span,btn);placeToast()}
 function toast(message){const el=$('toast');el.classList.remove('error');const closeBtn=el.querySelector('.toast-close');if(closeBtn)closeBtn.remove();el.setAttribute('role','status');el.textContent=message;el.classList.add('visible');placeToast();clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3500)}
 addEventListener('resize',()=>{if($('toast')&&$('toast').classList.contains('visible'))placeToast()});
 addEventListener('scroll',()=>{if($('toast')&&$('toast').classList.contains('visible'))placeToast()},true);
/* After undo or redo, show the slide the change touched, found by slide identity and not by position. A change to the open slide keeps it open. Otherwise: an edited or added slide, the slide before a removed one, or the one slide that moved in a reorder. Anything more complex keeps the open slide where it now is. */
function slideAfterRestore(before,after){
  const last=after.slides.length-1,idxOf=(d,id)=>d.slides.findIndex(x=>x.id===id);
  const curId=before.slides[slideIndex]?.id;
  // Landing compares slides without the morph continuity key (o.cont): duplicating a slide stamps the SOURCE
  // slide's objects with pairing keys (stampContinuity), an invisible internal attribute. Counting that as "the
  // open slide changed" made redo of a duplicate stay on the source instead of landing on the duplicated slide.
  const normS=x=>JSON.stringify({...x,objects:(x.objects||[]).map(o=>{const{cont,...rest}=o;return rest})});
  const sb=new Map(before.slides.map(x=>[x.id,normS(x)])),sa=new Map(after.slides.map(x=>[x.id,normS(x)]));
  if(curId&&sa.has(curId)&&sb.get(curId)!==sa.get(curId))return idxOf(after,curId);
  const changed=after.slides.filter(x=>!sb.has(x.id)||sb.get(x.id)!==sa.get(x.id));
  if(changed.length)return idxOf(after,changed[0].id);
  const removed=before.slides.filter(x=>!sa.has(x.id));
  if(removed.length){
    for(let k=idxOf(before,removed[0].id)-1;k>=0;k--){const j=idxOf(after,before.slides[k].id);if(j>=0)return j}
    return 0;
  }
  const ob=before.slides.map(x=>x.id),oa=after.slides.map(x=>x.id);
  if(ob.length===oa.length&&ob.some((x,i)=>x!==oa[i])){
    const moved=oa.filter(id=>{const p=ob.filter(x=>x!==id),q=oa.filter(x=>x!==id);return p.every((x,i)=>x===q[i])});
    if(moved.length)return idxOf(after,moved.includes(curId)?curId:moved[0]);
  }
  const k=curId?idxOf(after,curId):-1;
  return k>=0?k:clamp(slideIndex,0,last);
}
function undo(){if(!history.length)return;clearDeckPalettes();const e=history.pop();future.push({s:snap(),l:e.l});const before=doc;doc=stampSchema(JSON.parse(e.s));slideIndex=slideAfterRestore(before,doc);clearSelection();renderAll();scheduleSave();a11yAnnounce(e.l?tx('בוטל: ','Undone: ')+e.l:tx('השינוי בוטל','Change undone'))}
function redo(){if(!future.length)return;clearDeckPalettes();const e=future.pop();history.push({s:snap(),l:e.l});const before=doc;doc=stampSchema(JSON.parse(e.s));slideIndex=slideAfterRestore(before,doc);clearSelection();renderAll();scheduleSave();a11yAnnounce(e.l?tx('בוצע מחדש: ','Redone: ')+e.l:tx('השינוי בוצע מחדש','Change redone'))}
const download=(blob,name)=>{const href=URL.createObjectURL(blob);const link=document.createElement('a');link.href=href;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),2000)};
// Download names are ASCII: a headless or POSIX-locale Chromium turns any non-ASCII name into just "download" (no extension). The Hebrew title stays in the deck, the JSON and the PPTX properties.
const filename=()=>{const base=doc.title.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g,'').normalize('NFKD').replace(/[^A-Za-z0-9 ._-]+/g,' ').replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,' ').trim().replace(/^[.\s-]+|[.\s-]+$/g,'').slice(0,60);return /[A-Za-z0-9]/.test(base)?base:'presentation'};
// One shared guard for every rendered export (PPTX, PNG, PDF print, and the HTML lane's export when composed): a lossy-held deck exports ONLY
// the raw stored original JSON or an explicit cleaned copy. Rendered formats would silently drop the malformed images, so they are refused with direction.
function exportsBlockedForLossy(){if(!lossyHold)return false;toast(tx('המצגת מושהית: ייצאו את קובץ המקור (JSON) או שמירו עותק נקי קודם. ייצוא מעובד (PPTX, PDF, PNG, HTML, Canva) ישמיט את התמונות הפגומות.','This deck is paused: export the original file (JSON) or save a cleaned copy first. A rendered export (PPTX, PDF, PNG, HTML, Canva) would omit the malformed images.'));return true}
async function exportRawOriginal(){const entry=projectId?await projectStore.load(projectId):null;if(!entry||!entry.document){toast(tx('המקור לא זמין לייצוא','The stored original is not available'));return}
 download(new Blob([JSON.stringify(entry.document,null,2)],{type:'application/json'}),filename()+'.original.aistudio.json');toast(tx('יוצא הקובץ המקורי השמור, בלי שינוי','Exported the stored original, unchanged'))}
function exportJSON(){if(heldState)return;if(lossyHold){void exportRawOriginal();return}const out=stampSchema(doc);const v=out.schemaVersion;download(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}),filename()+'.aistudio.json');
 if(v===8)openModal(tx('הקובץ נשמר בגרסה 8','Saved as schema version 8'),tx('הקובץ כולל אנימציות כניסה שמתחילות בלחיצה או שקופיות שמתקדמות אוטומטית. גרסאות ישנות של העורך מסרבות לפתוח אותו או מאבדות את הנתונים האלה. פתחו אותו רק בגרסה שתומכת בסכימה 8. ייצוא PPTX שומר את ההתחלה בלחיצה כשלב לחיצה (לא נבדק בהפעלה ב-PowerPoint), וייבוא של קובץ שנכתב כך חוזר עם ההתחלה בלחיצה.','This file contains entrance animations that start on a click or slides that advance automatically. Older builds of this editor refuse it or lose that data. Open it only in a build that supports schema 8. PPTX export writes click start as a click step (not checked by playing it in PowerPoint), and importing a file written this way restores it.'),(slot,close)=>{const b=document.createElement('button');b.className='modal-primary';b.textContent=tx('הבנתי','Understood');b.onclick=close;slot.append(b)});
 else if(v===6)openModal(tx('הקובץ נשמר בגרסה 6','Saved as schema version 6'),tx('הקובץ כולל אנימציות כניסה, מעברי שקופיות או צמדי המשכיות. גרסאות ישנות של העורך מסרבות לפתוח אותו. בייצוא PPTX נשמרים דהייה (מעבר), החלקה (כדחיפה של PowerPoint), צמדי המשכיות (כמורף) וכל אנימציות הכניסה (דהייה, עלייה, התקרבות, חשיפה מלמעלה); שאר המעברים לא נשמרים. אומתו מול ייבוא LibreOffice, לא מול הפעלה ב-PowerPoint, ולכן ייתכן שיהיה צורך לבדוק את הקובץ ב-PowerPoint. פתחו אותו רק בגרסה שתומכת בסכימה 6.','This file contains entrance animations, slide transitions or continuity pairs. Older builds of this editor refuse it. PPTX export carries the Fade transition, Slide (as a PowerPoint push), continuity pairs (as a PowerPoint morph) and every entrance animation (Fade, Rise, Zoom, Wipe down); other transitions are not carried. These are verified by LibreOffice import, not PowerPoint playback, so the file may need checking in PowerPoint. Open it only in a build that supports schema 6.'),(slot,close)=>{const b=document.createElement('button');b.className='modal-primary';b.textContent=tx('הבנתי','Understood');b.onclick=close;slot.append(b)});
 else if(v===5)openModal(tx('הקובץ נשמר בגרסה 5','Saved as schema version 5'),tx('הקובץ כולל רשימות מובנות. יש לפתוח אותו בגרסה שתומכת בסכימה 5.','This file contains structured lists. Open it in a build that supports schema 5.'),(slot,close)=>{const b=document.createElement('button');b.className='modal-primary';b.textContent=tx('הבנתי','Understood');b.onclick=close;slot.append(b)});
 else if(v===3)openModal(tx('הקובץ נשמר בגרסה 3','Saved as schema version 3'),tx('הקובץ כולל טקסט עשיר (הדגשה, נטוי, צבע וגודל לכל קטע). גרסאות ישנות של העורך מסרבות לפתוח אותו או מאבדות את העיצוב. פתחו אותו רק בגרסה הנוכחית.','This file contains rich text (per-run bold, italic, color and size). Older builds of this editor refuse it or drop the formatting. Open it only in the current build.'),(slot,close)=>{const b=document.createElement('button');b.className='modal-primary';b.textContent=tx('הבנתי','Understood');b.onclick=close;slot.append(b)});
 else if(v===2)openModal(tx('הקובץ נשמר בגרסה 2','Saved as schema version 2'),tx('הקובץ כולל הערות דובר, סיבוב או חיתוך תמונה. גרסאות ישנות של העורך (כולל גרסה שנשמרה בדפדפן במטמון) יתעלמו מהשדות האלה בשקט ועלולות לאבד אותם. פתחו אותו רק בגרסה הנוכחית.','This file contains speaker notes, rotation or image crop. Older builds of this editor (including a copy cached in a browser) silently drop those fields and can lose them. Open it only in the current build.'),(slot,close)=>{const b=document.createElement('button');b.className='modal-primary';b.textContent=tx('הבנתי','Understood');b.onclick=close;slot.append(b)});
 else toast(tx('הפרויקט נשמר כקובץ JSON','Project saved as JSON'))}
async function newDeck(){if(heldState)return;
   if(!projectStorageReady){toast(tx('ספריית המצגות אינה זמינה — גבה את הקובץ הנוכחי','Project library unavailable — back up the current deck'));return;}
   const fresh={title:tx('מצגת חדשה','New presentation'),locale:uiLang==='he'?'he-IL':'en-US',
     slides:[{id:uid(),title:tx('שקופית פתיחה','Opening'),background:'#F9F7F1',
       objects:[text(tx('המצגת החדשה שלי','My new presentation'),110,190,1040,120,72,'#19263D',700,{...textDir(uiLang==='he'?'he-IL':'en-US'),isTitle:true})]}]};
   if(await createNewProject(fresh))toast(tx('נוצר פרויקט נפרד. המצגת הקודמת נשמרה.','New project created; previous deck preserved.'));
 }
 function addSlide(){commit(()=>{const slide={id:uid(),title:doc.locale==='en-US'?'New slide':'שקופית חדשה',background:'#F9F7F1',objects:[text(doc.locale==='en-US'?'Your title here':'הכותרת שלך כאן',105,170,1030,100,68,'#1A2943',700,{...textDir(doc.locale),isTitle:true}),text(doc.locale==='en-US'?'Double-click to edit':'לחץ פעמיים כדי לערוך',105,305,900,68,32,'#3B4660',400,textDir(doc.locale))]};inheritPalette(slide);doc.slides.splice(slideIndex+1,0,slide);slideIndex++;chooseSelection(slide.objects[0].id)},{label:tx('הוספת שקופית','Add slide')})}
// Palette apply: sets the background and replaces colors that equal the app's standard ink, muted ink, accent or panel values (matched by value only, no record of who set them, so a user-picked identical color is replaced too). Any other color stays. Pure function over slides, so it is testable and undoable through commit().
const PAL_INK=new Set(['#1A2943','#19263D','#252448','#183E3A','#2F3145','#1D2B47','#182740','#42405C','#111D33','#101C32','#FFFFFF']);
const PAL_MUTED=new Set(['#3B4660','#788398','#7D8798','#707B91']);
const PAL_ACCENT=new Set(['#6259DF','#6052D7','#6860DA','#7865E9','#4CE0BD','#1E8A78','#D8875D','#51DFC1']);
const PAL_PANEL=new Set(['#ECEAFB','#FFFFFF']);
const palMix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('').toUpperCase();
// Colors this feature itself writes are recognised too, so switching palettes repeatedly always works from any earlier palette.
const palDerived=(p,mt)=>{const bg=p.bg.toUpperCase(),fg=p.fg.toUpperCase(),ac=p.accent.toUpperCase();return{bg,fg,ac,muted:palMix(fg,bg,mt||.25),panel:palMix(bg,ac,.1),line:palMix(bg,fg,.14)}};
for(const p of palettes){const d=palDerived(p);PAL_INK.add(d.fg);PAL_MUTED.add(d.muted);PAL_MUTED.add(palDerived(p,.3).muted);PAL_ACCENT.add(d.ac);PAL_PANEL.add(d.panel)}
const PAL_LINE=new Set(['#E6E5EB',...palettes.map(p=>palDerived(p).line)]);
function applyPaletteTo(slides,pal,extra,rec){
 // extra = {X:[derived colors], W:Set of "slideId|objectId|part|color"}: ONLY colors this session's custom Apply actually wrote into those exact objects are recognised again (provenance, not background or value coincidence). rec collects what this Apply writes.
 const X=(extra&&extra.X)||[],W=(extra&&extra.W)||new Set();let sk='',ok='';
 const wr=(u,part,f)=>X.some(d=>d[f]===u)&&W.has(sk+'|'+ok+'|'+part+'|'+u);
 const isInk=(u,p)=>PAL_INK.has(u)||wr(u,p,'fg'),isMuted=(u,p)=>PAL_MUTED.has(u)||wr(u,p,'muted'),isAcc=(u,p)=>PAL_ACCENT.has(u)||wr(u,p,'ac'),isPanel=(u,p)=>PAL_PANEL.has(u)||wr(u,p,'panel'),isLine=(u,p)=>PAL_LINE.has(u)||wr(u,p,'line');
 const note=(part,u)=>{if(rec)rec.push(sk+'|'+ok+'|'+part+'|'+U(u))};
 const {bg,fg,ac,muted,panel,line}=palDerived(pal);
 const U=v=>String(v||'').toUpperCase();
 const res={slides:slides.length,texts:0,runs:0,shapes:0,unresolved:0};
 const overlap=(a,b)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y);
 const contains=(b,a)=>b.x<=a.x&&b.y<=a.y&&b.x+b.w>=a.x+a.w&&b.y+b.h>=a.y+a.h;
 for(const sl of slides){
  sk=String(sl.id);
  sl.background=bg;
  // White text depends on what is under it. Resolved: fully covered by an opaque, unrotated shape BELOW it (keep white). Unresolved: any other overlap with a non-panel shape or picture (keep, report). Otherwise it sits on the slide background and follows the palette.
  const whiteContext=(o,idx)=>{let fb=-1;const cands=[];sl.objects.forEach((k,j)=>{if(j===idx||(k.type!=='shape'&&k.type!=='image'))return;if(k.type==='shape'&&isPanel(U(k.color)))return;if(!overlap(k,o))return;cands.push(j);if(k.type==='shape'&&j<idx&&(k.opacity??1)>=.95&&!k.rotation&&contains(k,o))fb=Math.max(fb,j)});if(fb>=0)return cands.some(j=>j>fb)?'unresolved':'keep';return cands.length?'unresolved':'bg'};
  const mapText=(c,o,idx,flag,part)=>{const u=U(c);if(u==='#FFFFFF'){const w=whiteContext(o,idx);if(w==='keep')return null;if(w==='unresolved'){flag.v=true;return null}}if(isInk(u,part))return fg;if(isMuted(u,part))return muted;if(isAcc(u,part))return ac;return null};
  sl.objects.forEach((o,idx)=>{
   ok=String(o.id);
   if(isLocked(o)){res.locked=(res.locked||0)+1;return}   // a locked element keeps its colors
   if(o.type==='text'){
    const flag={v:false};const m=mapText(o.color,o,idx,flag,'c');if(m){o.color=m;note('c',m);res.texts++}
    (o.paragraphs||[]).forEach((p,pi)=>(p.runs||[]).forEach((r,ri)=>{if(r.color){const pt='r'+pi+'.'+ri,rm=mapText(r.color,o,idx,flag,pt);if(rm){r.color=rm;note(pt,rm);res.runs++}}}));
    if(flag.v)res.unresolved++;
   }else if(o.type==='shape'){
    const u=U(o.color);
    if(isAcc(u,'c')){o.color=ac;note('c',ac);res.shapes++}else if(isPanel(u,'c')){o.color=panel;note('c',panel);if(o.stroke&&isLine(U(o.stroke),'s')){o.stroke=line;note('s',line)}res.shapes++}
   }
  });
 }
 return res;
}
// A new slide follows the palette of the slide it is added after (found by its background), so a deck keeps one look. The default ivory look is left as is.
function inheritPalette(slide){const bg=String(active().background||'').toUpperCase();if(bg==='#F9F7F1')return;const p=palettes.find(x=>x.bg.toUpperCase()===bg);if(p)applyPaletteTo([slide],p)}
// Custom palette (session-only name/availability; the COLORS it writes are ordinary deck content and save/reload with the deck).
// Recognition of a custom palette's own derived colors (so a later switch recolors them) is kept per project and per session, never global, and only after Apply.
const customPaletteRegistry=new Map();
const deckPaletteExtra=()=>projectId==null?null:(customPaletteRegistry.get(String(projectId))||null);
// Invalidated on actual Undo/Redo and on any whole-deck replacement/load (conservative: those colors are then plain user colors).
const clearDeckPalettes=()=>customPaletteRegistry.clear();
function registerDeckPalette(p,rec){if(projectId==null)return;const k=String(projectId),e=customPaletteRegistry.get(k)||{X:[],W:new Set()},d=palDerived(p);if(!e.X.some(x=>x.bg===d.bg&&x.fg===d.fg&&x.ac===d.ac))e.X.push(d);for(const r of rec||[])e.W.add(r);customPaletteRegistry.set(k,e)}
const HEX6=/^#[0-9a-fA-F]{6}$/;

// C7: arrange the CURRENT slide's existing text boxes into one of the gallery's layouts. Geometry only: x, y, w, h change; text, ids, runs, links, notes, fonts, colors and order are untouched. Anything not text, locked or rotated is refused before any change.
function arrangePlan(slide,kind){
 const objs=slide.objects||[],rtl=doc.locale!=='en-US';
 if(!objs.length)return{refuse:tx('בשקופית אין אלמנטים.','The slide has no elements.')};
 const bad=objs.filter(o=>o.type!=='text');
 if(bad.length)return{refuse:tx('בשקופית יש '+bad.length+' אלמנטים שאינם טקסט (תמונה, צורה או אחר). הסידור הזה מזיז רק תיבות טקסט, ולכן לא שיניתי דבר.','The slide has '+bad.length+' element(s) that are not text (picture, shape or other). This arrangement only moves text boxes, so nothing was changed.')};
 if(objs.some(isLocked))return{refuse:tx('בשקופית יש אלמנט נעול. לא שיניתי דבר.','The slide has a locked element. Nothing was changed.')};
 if(objs.some(o=>o.rotation))return{refuse:tx('בשקופית יש טקסט מסובב. לא שיניתי דבר.','The slide has rotated text. Nothing was changed.')};
 const need=kind==='two'?3:2;
 if(objs.length<need)return{refuse:kind==='two'?tx('שני טורים דורש כותרת ולפחות שני טקסטים נוספים.','Two columns needs a title and at least two more text boxes.'):tx('כותרת וטקסט דורש לפחות שתי תיבות טקסט.','Title and text needs at least two text boxes.')};
 const byTitle=[...objs].sort((a,b)=>(b.fontSize||0)-(a.fontSize||0)||a.y-b.y);
 const t=byTitle[0],n=byTitle[1];
 if((t.fontSize||0)===(n.fontSize||0)&&t.y===n.y)return{refuse:tx('לא ברור מי הכותרת (אותו גודל ואותו גובה). לא שיניתי דבר.','Cannot tell which box is the title (same size and same height). Nothing was changed.')};
 const bodies=objs.filter(o=>o!==t).sort((a,b)=>a.y-b.y||(rtl?b.x-a.x:a.x-b.x));
 const X=(x,w)=>rtl?1280-x-w:x,geo=new Map();
 geo.set(t.id,{x:X(105,1030),y:70,w:1030,h:100});
 let tooMany=false;const stack=(list,x,w)=>{const k=list.length,gap=16,h=Math.floor((380-gap*(k-1))/k);if(k&&h<40){tooMany=true;return}list.forEach((o,i)=>geo.set(o.id,{x,y:216+i*(h+gap),w,h}))};
 if(kind==='two'){const c=Math.ceil(bodies.length/2);stack(bodies.slice(0,c),X(105,520),520);stack(bodies.slice(c),X(655,520),520)}
 else stack(bodies,X(105,1030),1030);
 if(tooMany)return{refuse:tx('יש יותר מדי תיבות טקסט לפריסה הזו (כל תיבה חייבת להישאר בגובה 40 פיקסלים לפחות, עד 7 בטור). לא שיניתי דבר.','Too many text boxes for this layout (each box must stay at least 40 px tall, at most 7 per column). Nothing was changed.')};
 return{geo,title:t.id,bodies:bodies.map(o=>o.id)};
}
function arrangeApply(slide,plan){for(const o of slide.objects){const g=plan.geo.get(o.id);if(g){o.x=g.x;o.y=g.y;o.w=g.w;o.h=g.h}}}
function reviewArrange(kind){
 const sl=active(),plan=arrangePlan(sl,kind);
 const name=kind==='two'?tx('שני טורים','Two columns'):tx('כותרת וטקסט','Title and text');
 if(plan.refuse){openModal(tx('סידור לפי פריסה','Arrange into a layout'),plan.refuse,(slot,close)=>{const r=document.createElement('div');r.className='modal-actions';const b=document.createElement('button');b.id='arrCancel';b.className='modal-primary';b.textContent=tx('סגור','Close');b.onclick=close;r.append(b);slot.append(r)});return}
 const frozen=JSON.stringify(sl),frozenIdx=slideIndex;
 const after=clone(sl);arrangeApply(after,plan);
 const msg=tx('הפריסה "'+name+'" תסדר את '+sl.objects.length+' תיבות הטקסט בשקופית הזו. משתנים רק מיקום וגודל התיבות. הטקסט, הגופנים, הצבעים, ההערות והקישורים לא משתנים, ושום דבר לא נוסף או נמחק.','The "'+name+'" layout will arrange the '+sl.objects.length+' text boxes on this slide. Only box position and size change. Text, fonts, colors, notes and links stay as they are, and nothing is added or removed.');
 openModal(tx('סידור לפי פריסה','Arrange into a layout'),msg,(slot,close)=>{
  const grid=document.createElement('div');grid.id='arrPreview';grid.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0';
  const mk=(slide,label)=>{const w=document.createElement('div');const cap=document.createElement('div');cap.textContent=label;cap.style.cssText='font-size:12px;opacity:.7;margin-bottom:3px';const fr=document.createElement('div');fr.className='pal-preview-frame';fr.style.cssText='position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border:1px solid #C9CDD8;pointer-events:none';const mini=document.createElement('div');mini.className='slide-canvas';mini.style.background=slide.background;mini.style.transformOrigin='top left';mini.dir=doc.locale==='he-IL'?'rtl':'ltr';for(const o of slide.objects)mini.append(stageObject(o,false));fr.append(mini);w.append(cap,fr);requestAnimationFrame(()=>{mini.style.transform='scale('+fr.clientWidth/1280+')'});return w};
  grid.append(mk(sl,tx('לפני','Before')),mk(after,tx('אחרי','After')));
  const notes=document.createElement('ul');notes.id='arrNotes';notes.style.cssText='font-size:13px;line-height:1.5;margin:8px 0';
  const add=t=>{const li=document.createElement('li');li.textContent=t;notes.append(li)};
  const Q=window.AIStudioQuality;if(Q&&Q.auditDeck){try{const cnt=d=>Q.auditDeck({...doc,slides:[d]}).issues.length;add(tx('בדיקת איכות לשקופית: ממצאים לפני '+cnt(clone(sl))+', אחרי '+cnt(after)+'. זו לא הבטחה לעיצוב טוב, וגודל הגופן לא משתנה, לכן טקסט ארוך עלול לחרוג מהתיבה.','Quality check for this slide: findings before '+cnt(clone(sl))+', after '+cnt(after)+'. Not a promise of good design. Font size does not change, so long text can overflow its box.'))}catch{add(tx('בדיקת האיכות לא הצליחה.','The quality check could not run.'))}}
  add(tx('הכותרת היא התיבה עם הגופן הגדול ביותר. אם זה לא נכון, בטל והתאם ידנית.','The title is the box with the largest font. If that is wrong, cancel and adjust by hand.'));
  const row=document.createElement('div');row.className='modal-actions';const ok=document.createElement('button');ok.id='arrApply';ok.className='primary';ok.textContent=tx('החל','Apply');const no=document.createElement('button');no.id='arrCancel';no.textContent=tx('ביטול','Cancel');no.onclick=close;
  ok.onclick=()=>{close();const cur=active();const p2=arrangePlan(cur,kind);if(p2.refuse||cur!==sl||slideIndex!==frozenIdx||JSON.stringify(cur)!==frozen){toast(tx('השקופית השתנתה אחרי הסקירה, לא הוחל דבר. פתח סקירה מחדש.','The slide changed after the review, nothing was applied. Open the review again.'));return}commit(()=>{arrangeApply(cur,p2)},{label:tx('סידור אלמנטים','Arrange objects')});toast(tx('הסידור הוחל. ביטול (Undo) מחזיר.','Arrangement applied. Undo restores it.'))};
  row.append(ok,no);slot.append(grid,notes,row)})
}
function reviewArrangeAll(kind){
 const name=kind==='two'?tx('שני טורים','Two columns'):tx('כותרת וטקסט','Title and text');
 const items=doc.slides.map((sl,i)=>({sl,i,plan:arrangePlan(sl,kind)}));
 const preSel=slideMulti.size>=2?new Set(slideMulti):null;const frozenAll=JSON.stringify(doc.slides),frozenProject=projectId,okCount=items.filter(x=>!x.plan.refuse).length;
 openModal(tx('סידור לפי פריסה: כל המצגת','Arrange into a layout: whole deck'),tx('הפריסה "'+name+'" תסדר רק את השקופיות שסומנו. משתנים רק מיקום וגודל תיבות הטקסט. סדר השקופיות, המזהים, הטקסט, הסגנונות וההערות לא משתנים. שקופית שלא נתמכת מוצגת עם הסיבה ולא תשתנה.','The "'+name+'" layout will arrange only the slides you leave checked. Only text box position and size change. Slide order, IDs, text, styles and notes stay as they are. A slide that is not supported shows its reason and is not changed.'),(slot,close)=>{
  const list=document.createElement('div');list.id='arrAllList';list.style.cssText='max-height:52vh;overflow:auto;margin:8px 0';
  const mini=(slide,label)=>{const w=document.createElement('div');const cap=document.createElement('div');cap.textContent=label;cap.style.cssText='font-size:12px;opacity:.7;margin-bottom:3px';const fr=document.createElement('div');fr.className='pal-preview-frame';fr.style.cssText='position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border:1px solid #C9CDD8;pointer-events:none';const m=document.createElement('div');m.className='slide-canvas';m.style.background=slide.background;m.style.transformOrigin='top left';m.dir=doc.locale==='he-IL'?'rtl':'ltr';for(const o of slide.objects)m.append(stageObject(o,false));fr.append(m);w.append(cap,fr);requestAnimationFrame(()=>{m.style.transform='scale('+fr.clientWidth/1280+')'});return w};
  const row=document.createElement('div');row.className='modal-actions';
  const ok=document.createElement('button');ok.id='arrAllApply';ok.className='primary';
  const no=document.createElement('button');no.id='arrAllCancel';no.textContent=tx('ביטול','Cancel');no.onclick=()=>{live=false;close()};
  const summary=document.createElement('p');summary.id='arrAllSummary';summary.setAttribute('role','status');summary.style.cssText='font-size:13px;margin:6px 0';
  const boxes=[];let live=true;
  for(const it of items){
   const wrap=document.createElement('div');wrap.className='arr-all-row';wrap.dataset.slide=it.sl.id;wrap.style.cssText='border:1px solid #D8DBE6;border-radius:8px;padding:8px;margin:6px 0';
   const lab=document.createElement('label');lab.style.cssText='display:flex;gap:8px;align-items:center;font-weight:600';
   const cb=document.createElement('input');cb.type='checkbox';cb.dataset.arrSlide=it.sl.id;
   const ttl=document.createElement('span');ttl.textContent=tx('שקופית ','Slide ')+(it.i+1)+' · '+(it.sl.title||'');
   lab.append(cb,ttl);wrap.append(lab);
   if(it.plan.refuse){cb.disabled=true;cb.checked=false;const r=document.createElement('p');r.className='arr-all-reason';r.style.cssText='font-size:13px;margin:4px 0 0';r.textContent=tx('לא תשתנה: ','Not changed: ')+it.plan.refuse;wrap.append(r)}
   else{cb.checked=!preSel||preSel.has(it.sl.id);boxes.push(cb);const after=clone(it.sl);arrangeApply(after,it.plan);const g=document.createElement('div');g.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0';g.append(mini(it.sl,tx('לפני','Before')),mini(after,tx('אחרי','After')));wrap.append(g)}
   list.append(wrap)}
  const refresh=()=>{const n=boxes.filter(b=>b.checked).length;summary.textContent=tx('נבחרו '+n+' מתוך '+okCount+(okCount===1?' שקופית נתמכת. ':' שקופיות נתמכות. ')+(items.length-okCount===1?'שקופית אחת לא נתמכת ולא תשתנה.':(items.length-okCount)+' שקופיות לא נתמכות ולא ישתנו.'),n+' of '+okCount+' supported slides selected. '+(items.length-okCount)+' unsupported slide(s) will not change.');ok.disabled=n===0;ok.textContent=tx(n===1?'החל על שקופית אחת':'החל על '+n+' שקופיות','Apply to '+n+' slide(s)')};
  boxes.forEach(b=>b.onchange=refresh);refresh();
  ok.onclick=()=>{if(!live||!list.isConnected)return;live=false;const chosen=boxes.filter(b=>b.checked).map(b=>b.dataset.arrSlide);close();
   const stale=()=>toast(tx('המצגת השתנתה אחרי הסקירה, לא הוחל דבר. פתח סקירה מחדש.','The deck changed after the review, nothing was applied. Open the review again.'));
   if(!chosen.length||projectId!==frozenProject||JSON.stringify(doc.slides)!==frozenAll){stale();return}
   const plans=chosen.map(id=>{const sl=doc.slides.find(x=>x.id===id);return{sl,plan:sl?arrangePlan(sl,kind):{refuse:'missing'}}});
   if(plans.some(p=>p.plan.refuse)){stale();return}
   commit(()=>{for(const p of plans)arrangeApply(p.sl,p.plan)},{label:tx('סידור שקופיות','Arrange slides')});
   toast(tx(plans.length===1?'הסידור הוחל על שקופית אחת. ביטול (Undo) אחד מחזיר הכול.':'הסידור הוחל על '+plans.length+' שקופיות. ביטול (Undo) אחד מחזיר הכול.','Arrangement applied to '+plans.length+' slide(s). One Undo restores all.'))};
  row.append(ok,no);slot.append(summary,list,row)})
}
function palPreviewBlock(target,pal,X){
 const box=document.createElement('div');box.id='palPreview';
 const after=clone(target);applyPaletteTo(after,pal,X);
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0';
 const mk=(slide,label)=>{const w=document.createElement('div');const cap=document.createElement('div');cap.textContent=label;cap.style.cssText='font-size:12px;opacity:.7;margin-bottom:3px';const fr=document.createElement('div');fr.className='pal-preview-frame';fr.style.cssText='position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border:1px solid #C9CDD8;pointer-events:none';const mini=document.createElement('div');mini.className='slide-canvas';mini.style.background=slide.background;mini.style.transformOrigin='top left';mini.dir=doc.locale==='he-IL'?'rtl':'ltr';for(const o of slide.objects)mini.append(stageObject(o,false));fr.append(mini);w.append(cap,fr);requestAnimationFrame(()=>{const s=fr.clientWidth/1280;mini.style.transform='scale('+s+')'});return w};
 const shown=Math.min(3,target.length);
 for(let i=0;i<shown;i++){grid.append(mk(target[i],tx('לפני · שקופית '+(i+1),'Before · slide '+(i+1))),mk(after[i],tx('אחרי · שקופית '+(i+1),'After · slide '+(i+1))))}
 box.append(grid);
 const Q=window.AIStudioQuality,notes=[];
 const cr=Q&&Q.contrast?Q.contrast(pal.fg,pal.bg):null;
 if(cr!==null&&cr<4.5)notes.push(tx('צבע הטקסט שבחרת מול הרקע: יחס ניגודיות '+cr.toFixed(2)+':1, נמוך מ־4.5:1.','The text color you chose on this background has contrast '+cr.toFixed(2)+':1, below 4.5:1.'));
 const ca=Q&&Q.contrast?Q.contrast(pal.accent,pal.bg):null;
 if(ca!==null&&ca<3)notes.push(tx('צבע ההדגשה מול הרקע: '+ca.toFixed(2)+':1, נמוך מ־3:1.','The accent on this background is '+ca.toFixed(2)+':1, below 3:1.'));
 if(Q&&Q.auditDeck){try{const cnt=d=>Q.auditDeck({...doc,slides:d}).issues.filter(x=>x.code==='low-contrast').length;const b=cnt(clone(target)),a=cnt(after);notes.push(tx('בדיקת ניגודיות (רקעים מוכרים בלבד): טקסטים בניגודיות נמוכה לפני '+b+', אחרי '+a+'.','Contrast check (known backgrounds only): low-contrast texts before '+b+', after '+a+'.'))}catch{notes.push(tx('בדיקת הניגודיות לא הצליחה.','The contrast check could not run.'))}}
 notes.push(tx('הבדיקה לא מכסה טקסט על תמונה, על צורה שקופה או חלקית, וגם לא טקסט לבן שלא הוכרע. ניגודיות טובה בין שני צבעים לא מבטיחה שכל התוכן קריא. התצוגה מראה עד 3 שקופיות ראשונות.','The check does not cover text over pictures, translucent or partial shapes, or unresolved white text. Good contrast between two colors does not make all slide content readable. The preview shows up to the first 3 slides.'));
 notes.push(tx('שם הפלטה וזמינותה נשמרים רק בהפעלה הזו. הצבעים שיוחלו נשמרים במצגת כתוכן רגיל. אחרי רענון, מעבר לפלטה אחרת לא יחליף את צבעי הפלטה המותאמת. עד אז, במצגת הזו בלבד, בשקופית שעדיין עם רקע הפלטה הזו, מעבר לפלטה אחרת יתייחס גם לצבע שבחרת בעצמך ושווה לצבעי הפלטה כאל צבע סטנדרטי.','The palette name and availability last only for this session. The applied colors are saved in the deck as ordinary content. After a reload, switching to another palette will not recolor this custom palette\'s colors. Until then, in this deck only, on a slide that still has this palette\'s background, switching to another palette also treats a color you chose yourself that equals this palette\'s colors as standard.'));
 const ul=document.createElement('ul');ul.id='palPreviewNotes';ul.style.cssText='font-size:13px;line-height:1.5;margin:8px 0';for(const n of notes){const li=document.createElement('li');li.textContent=n;ul.append(li)}box.append(ul);return box}
function reviewPalette(idx,all,customPal){
 const pal=customPal||palettes[idx],target=all?doc.slides:[active()],X=deckPaletteExtra(),r=applyPaletteTo(clone(target),pal,X);
 const scope=all?tx('כל '+target.length+' השקופיות','all '+target.length+' slides'):tx('השקופית הנוכחית','this slide');
 const msg=tx('הפלטה "'+pal.name+'" תחול על '+scope+'. יוחלפו הרקע, '+r.texts+' צבעי טקסט'+(r.runs?', '+r.runs+' צבעי קטעי טקסט':'')+' ו־'+r.shapes+' צורות שצבעם סטנדרטי (דיו, הדגשה או לוח). הצבעים מוחלפים לפי ערכם בלבד, גם אם בחרת בעצמך בדיוק את הצבע הסטנדרטי. צבעים אחרים, תמונות, גדלים ומיקומים לא משתנים. '+(r.unresolved?r.unresolved+' טקסטים לבנים על צורות או תמונות לא הוכרעו ולא שונו, כדאי לבדוק אותם. ':'')+'טקסט לבן שנשאר על צורה לא נבדק מחדש מבחינת ניגודיות מול הצבעים החדשים. אפשר לבטל בפעולה אחת.','Palette "'+pal.name+'" will apply to '+scope+'. It replaces the background, '+r.texts+' text colors'+(r.runs?', '+r.runs+' text-run colors':'')+' and '+r.shapes+' shapes whose color is a standard one (ink, accent or panel). Colors are matched by value only, so a standard color you picked yourself is replaced too. Other colors, pictures, sizes and positions stay. '+(r.unresolved?r.unresolved+' white texts over shapes or pictures could not be resolved and were left unchanged, please check them. ':'')+'White text kept over a shape is not re-checked for contrast against the new colors. One undo reverts it.');
 openModal(tx('החלפת צבעים לפי פלטה','Recolor with a palette'),msg+(r.locked?tx(' '+r.locked+' אלמנטים נעולים לא ישתנו.',' '+r.locked+' locked element(s) will not change.'):''),(slot,close)=>{const row=document.createElement('div');row.className='modal-actions';const ok=document.createElement('button');ok.id='palApply';ok.className='primary';ok.textContent=tx('החל','Apply');const no=document.createElement('button');no.id='palCancel';no.textContent=tx('ביטול','Cancel');no.onclick=close;ok.onclick=()=>{close();const rec=[];commit(()=>{applyPaletteTo(all?doc.slides:[active()],pal,X,rec)},{label:tx('החלפת צבעים לפי פלטה','Recolor with palette')});if(customPal)registerDeckPalette(customPal,rec);toast(tx('הפלטה "'+pal.name+'" הוחלה על '+scope+'.','Palette "'+pal.name+'" applied to '+scope+'.'))};if(customPal)slot.appendChild(palPreviewBlock(target,pal,X));row.append(ok,no);slot.appendChild(row)});
}
// Multi-slide selection in the rail (UI state only, never saved): Ctrl/Cmd-click toggles, Shift-click selects a range from the current slide. Bulk duplicate/delete are one undo step each.
const multiList=()=>doc.slides.filter(x=>slideMulti.has(x.id));
function slideClick(i,ev){const id=doc.slides[i].id;
 if(ev.shiftKey){const a=Math.min(slideIndex,i),b=Math.max(slideIndex,i);slideMulti=new Set(doc.slides.slice(a,b+1).map(x=>x.id));if(slideMulti.size<2)slideMulti.clear();renderThumb();return true}
 if(ev.ctrlKey||ev.metaKey){if(!slideMulti.size)slideMulti.add(doc.slides[slideIndex].id);if(slideMulti.has(id)&&slideMulti.size>1)slideMulti.delete(id);else slideMulti.add(id);if(slideMulti.size<2)slideMulti.clear();renderThumb();return true}
 slideMulti.clear();return false}
function duplicateSlides(){const sel=multiList();if(sel.length<2)return;const last=doc.slides.indexOf(sel.at(-1));let created;
 commit(()=>{created=sel.map(src=>{const c=clone(src);c.id=uid();c.title+=' · '+(doc.locale==='en-US'?'Copy':'עותק');c.objects.forEach(o=>o.id=uid());stampContinuity(src,c);return c});doc.slides.splice(last+1,0,...created);slideIndex=last+1;slideMulti=new Set(created.map(x=>x.id));clearSelection()},{label:tx('שכפול שקופיות','Duplicate slides')});
 toast(tx(sel.length+' שקופיות שוכפלו',sel.length+' slides duplicated'))}
function removeSlides(){const sel=multiList();if(sel.length<2)return;if(sel.length>=doc.slides.length){toast(tx('לא ניתן למחוק את כל השקופיות','Cannot delete every slide'));return}
 const ids=new Set(sel.map(x=>x.id)),first=doc.slides.findIndex(x=>ids.has(x.id));
 commit(()=>{doc.slides=doc.slides.filter(x=>!ids.has(x.id));slideMulti.clear();slideIndex=Math.min(first,doc.slides.length-1);clearSelection()},{label:tx('מחיקת שקופיות','Delete slides')});
 toast(tx(sel.length+' שקופיות נמחקו. אפשר לבטל',sel.length+' slides deleted. You can undo'))}
// Continuity keys for morph playback: duplicating a slide stamps a stable key on each object pair (source and copy
// share it), so objects the user then moves, resizes or rotates on the copy animate continuously in Present.
// Objects that already carry a key keep it; identical poses animate nothing.
function stampContinuity(src,copy){src.objects.forEach((o,i)=>{const key=o.cont||('c'+uid());if(!o.cont)o.cont=key;copy.objects[i].cont=key})}
function duplicateSlide(){commit(()=>{const src=active();const s=clone(src);s.id=uid();s.title+=' · '+(doc.locale==='en-US'?'Copy':'עותק');s.objects.forEach(o=>o.id=uid());stampContinuity(src,s);doc.slides.splice(slideIndex+1,0,s);slideIndex++;clearSelection()},{label:tx('שכפול שקופית','Duplicate slide')})}
function removeSlide(){if(doc.slides.length===1){toast(tx('לא ניתן למחוק את השקופית האחרונה','Cannot delete the only slide'));return}commit(()=>{doc.slides.splice(slideIndex,1);slideIndex=Math.max(0,slideIndex-1);clearSelection()},{label:tx('מחיקת שקופית','Delete slide')})}
function moveSlideTo(sourceIndex,targetFinalIndex,focus=false){
 const count=doc.slides.length;
 if(!Number.isInteger(sourceIndex)||!Number.isInteger(targetFinalIndex)||
    sourceIndex<0||sourceIndex>=count||targetFinalIndex<0||targetFinalIndex>=count||
    sourceIndex===targetFinalIndex)return;
 commit(()=>{
   const wasActive=sourceIndex===slideIndex;
   const [slide]=doc.slides.splice(sourceIndex,1);
   doc.slides.splice(targetFinalIndex,0,slide);
   slideIndex=targetFinalIndex;
   if(!wasActive){
     clearSelection();
     setElementMode();
   }
 },{label:tx('הזזת שקופית','Move slide')});
 if(focus)$('slideList').children[targetFinalIndex]?.focus();
 toast(tx(`השקופית הועברה למקום ${targetFinalIndex+1} מתוך ${count}`,`Slide moved to position ${targetFinalIndex+1} of ${count}`));
}
function moveSlide(direction){moveSlideTo(slideIndex,slideIndex+direction)}
// A new text box goes where nothing is: the usual spot if it is free, else the first free spot, else a cascade step. Existing objects never move.
function freeSpotFor(w,h,objects){
  const gap=16,hit=(x,y,o)=>x<o.x+o.w+gap&&x+w+gap>o.x&&y<o.y+o.h+gap&&y+h+gap>o.y;
  const free=(x,y)=>!objects.some(o=>hit(x,y,o));
  const maxX=W-w-20,maxY=H-h-20,xs=[270,60,Math.max(20,maxX)].filter(x=>x>=0&&x<=maxX);
  if(free(270,245))return{x:270,y:245};
  for(let y=40;y<=maxY;y+=20)for(const x of xs)if(free(x,y))return{x,y};
  return null;
}
// Full size first, then smaller boxes, then a cascade step from the last object (clamped inside the slide).
function placeNewText(item,objects){
  const full={w:item.w,h:item.h,fontSize:item.fontSize};
  for(const k of [1,.72,.5]){
    const w=Math.round(full.w*k),h=Math.round(full.h*k),spot=freeSpotFor(w,h,objects);
    if(spot){Object.assign(item,{x:spot.x,y:spot.y,w,h,fontSize:Math.max(18,Math.round(full.fontSize*k))});return}
  }
  const last=objects[objects.length-1];
  if(last){item.x=Math.min(Math.max(20,last.x+40),W-item.w-20);item.y=Math.min(Math.max(20,last.y+40),H-item.h-20)}
}
// A new image keeps its proportions and goes to the free spot nearest the middle; smaller sizes are tried before giving up and centering over content. Existing objects never move.
function placeNewImage(box,objects){
  const gap=16,hit=(x,y,w,h,o)=>x<o.x+o.w+gap&&x+w+gap>o.x&&y<o.y+o.h+gap&&y+h+gap>o.y;
  for(const k of [1,.75,.55,.4]){
    const sized=scaleImageBox(box,k),w=sized.w,h=sized.h;if(w<1||h<1)continue;
    const cx=Math.round((W-w)/2),cy=Math.round((H-h)/2);let best=null,bestD=Infinity;
    for(let y=20;y<=H-h-20;y+=20)for(let x=20;x<=W-w-20;x+=20){
      if(objects.some(o=>hit(x,y,w,h,o)))continue;
      const d=(x-cx)**2+(y-cy)**2;if(d<bestD){best={x,y};bestD=d}
    }
    if(best)return{...best,w,h};
  }
  return{x:Math.round((W-box.w)/2),y:Math.round((H-box.h)/2),w:box.w,h:box.h};
}
// One scalar scales both sides, so the proportions stay exactly those of the picture. Sizes stay fractional: no rounding and no minimum clamp.
function scaleImageBox(box,k){return{w:box.w*k,h:box.h*k}}
// Fractional sizes are kept on purpose: rounding either side would distort an extreme picture. A box under 1px on a side is refused (null) rather than distorted.
function fitImageBox(nw,nh){if(!(nw>0&&nh>0))return{w:560,h:350};const k=Math.min(760/nw,440/nh,1.5);const b=scaleImageBox({w:nw,h:nh},k);return b.w>=1&&b.h>=1?b:null}
function addItem(type,asset=null,natural=null){commit(()=>{let item; if(type==='text')item=text(tx('כתוב כאן...', 'Write here...'),270,245,680,140,56,active().background==='#111D33'?'#FFFFFF':'#263450',700,textDir(doc.locale));if(type==='text')placeNewText(item,editObjects());else if(type==='shape')item=shape(400,235,350,240,'#6E63DA',24);else{const box=natural?fitImageBox(natural.w,natural.h):{w:560,h:350};const spot=placeNewImage(box,editObjects());item={id:uid(),type:'image',src:asset,x:spot.x,y:spot.y,w:spot.w,h:spot.h,color:'#FFFFFF',opacity:1}}editObjects().push(item);chooseSelection(item.id);setElementMode()},{label:type==='text'?tx('הוספת טקסט','Add text'):type==='shape'?tx('הוספת צורה','Add shape'):tx('הוספת תמונה','Add image')})}
let slideClipboard=null;
let objectClipboard=null,pasteStep=0;
function copyObjects(verb='copied'){
 const originals=selectedObjects();
 if(!originals.length)return false;
 objectClipboard=originals.map(o=>clone(o));slideClipboard=null;pasteStep=0;
 toast(verb==='cut'?tx(originals.length+' אלמנטים נגזרו',originals.length+' element(s) cut'):tx(originals.length+' אלמנטים הועתקו',originals.length+' element(s) copied'));
 return true;
}
function cutObjects(){
 if(lockedIn(selectedObjects())){refuseLocked();return false}
 if(!copyObjects('cut'))return false;
 const ids=new Set(selectedObjects().map(o=>o.id));
 commit(()=>{setEditObjects(editObjects().filter(o=>!ids.has(o.id)));clearSelection();},{label:tx('גזירת אלמנטים','Cut objects')});
 return true;
}
function setObjectLink(){
 const o=current();if(!o||o.type==='text'||selectedIds.size!==1)return;
 if(isLocked(o)){refuseLocked();return}
 const v=window.prompt(tx('כתובת https או #slide:מספר. ריק מסיר את הקישור.','An https address or #slide:N. Empty removes the link.'),typeof o.link==='string'?o.link:'');
 if(v===null)return;
 const t=v.trim(),id=o.id;
 if(t===''){if(typeof o.link==='string')commit(()=>{const it=editObjects().find(x=>x.id===id);if(it)delete it.link},{label:tx('הסרת קישור','Remove link')});return}
 if(!AIStudioRich.isLink(t)){toast(tx('קישור לא תקין. רק כתובת https או #slide:מספר.','Invalid link. Only an https address or #slide:N.'));return}
 commit(()=>{const it=editObjects().find(x=>x.id===id);if(it)it.link=t},{label:tx('הוספת קישור','Add link')});
}
function remapGroups(copies){const map={};for(const c of copies)if(c.groupId){map[c.groupId]=map[c.groupId]||uid();c.groupId=map[c.groupId]}for(const c of copies)if(c.groupId&&copies.filter(x=>x.groupId===c.groupId).length<2)delete c.groupId}
function groupSelected(){
 const objs=selectedObjects();
 if(objs.length<2){toast(tx('יש לבחור שני אובייקטים או יותר','Select 2 or more objects'));return false}
 const ids=new Set(objs.map(o=>o.id));
 commit(()=>{const g=uid();for(const o of editObjects())if(ids.has(o.id))o.groupId=g;},{label:tx('קיבוץ אובייקטים','Group objects')});
 a11yAnnounce(tx(objs.length+' אובייקטים קובצו',objs.length+' object(s) grouped'));
 return true;
}
function ungroupSelected(){
 const objs=selectedObjects().filter(o=>o.groupId);
 if(!objs.length){toast(tx('אין קבוצה לפירוק','No group to ungroup'));return false}
 const ids=new Set(objs.map(o=>o.id));
 commit(()=>{for(const o of editObjects())if(ids.has(o.id))delete o.groupId;},{label:tx('פירוק קבוצה','Ungroup objects')});
 a11yAnnounce(tx('הקבוצה פורקה','Group ungrouped'));
 return true;
}
function pasteObjects(){
 if(!objectClipboard||!objectClipboard.length)return false;
 pasteStep+=1;
 commit(()=>{
   const copies=objectClipboard.map(o=>{
     const c=clone(o);c.id=uid();delete c.cont;
     c.x=clamp(o.x+24*pasteStep,0,Math.max(0,W-o.w));
     c.y=clamp(o.y+24*pasteStep,0,Math.max(0,H-o.h));
     return c;
   });
   remapGroups(copies);
   editObjects().push(...copies);
   selEpoch++;selectedIds=new Set(copies.map(o=>o.id));
   selectedId=copies.at(-1).id;
   setElementMode();
 },{label:tx('הדבקת אלמנטים','Paste objects')});
 a11yAnnounce(tx(objectClipboard.length+' אלמנטים הודבקו',objectClipboard.length+' element(s) pasted'));
 return true;
}
function duplicateItem(){
 const originals=selectedObjects();
 if(!originals.length){duplicateSlide();return;}
 commit(()=>{
   const copies=originals.map(o=>{
     const duplicate=clone(o);
     duplicate.id=uid();delete duplicate.cont;
     duplicate.x=clamp(o.x+24,0,W-o.w);
     duplicate.y=clamp(o.y+24,0,H-o.h);
     return duplicate;
   });
   remapGroups(copies);
   editObjects().push(...copies);
   selEpoch++;selectedIds=new Set(copies.map(o=>o.id));
   selectedId=copies.at(-1).id;
   setElementMode();
 },{label:tx('שכפול אלמנטים','Duplicate objects')});
 a11yAnnounce(tx(originals.length+' אלמנטים שוכפלו',originals.length+' element(s) duplicated'));
}
// Cell grid: loose editable cells made only of existing rectangle and text objects (no table type, no grouping). One undo step inserts the whole grid.
const GRID_MAX={rows:6,cols:5};
const TABLE_NUM=/^[+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)%?$/;
// Pasted spreadsheet data (Tab-separated, first row is the header) for the cell grid. Returns {ok,rows} or {ok:false,error}; nothing is truncated or fixed silently.
function parseGridData(raw){
 const lines=String(raw).replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n');
 if(lines.length===1&&lines[0].trim()==='')return{ok:false,error:'empty'};
 const data=lines.map(l=>l.split('\t').map(x=>x.trim()));
 if(data.length>GRID_MAX.rows)return{ok:false,error:'rows'};
 const cols=data[0].length;
 if(cols>GRID_MAX.cols)return{ok:false,error:'cols'};
 if(data.some(r=>r.length!==cols))return{ok:false,error:'ragged'};
 const cw=Math.min(260,Math.floor(1080/cols)),fs=cols>=5||data.length>=6?18:22,maxChars=Math.floor((cw-4-20)/(fs*0.62));
 if(data.some(r=>r.some(x=>/[\u0000-\u001f\u007f]/.test(x)||x.length>maxChars)))return{ok:false,error:'long',maxChars};
 if(data.some(r=>r.some(x=>x==='')))return{ok:false,error:'blank'};
 return{ok:true,rows:data};
}
function buildCellGrid(rows,cols,o){
 rows=Math.min(GRID_MAX.rows,Math.max(1,Math.round(Number(rows))||0));cols=Math.min(GRID_MAX.cols,Math.max(1,Math.round(Number(cols))||0));
 const cw=Math.min(260,Math.floor((W-200)/cols)),ch=Math.min(72,Math.max(44,Math.floor(440/rows))),fs=cols>=5||rows>=6?18:22,x0=Math.round((W-cw*cols)/2),y0=200,gap=4;
 const dirx=o.rtl?{align:'right',dir:'rtl'}:{align:'left',dir:'ltr'},out=[];
 const gid=uid();
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const head=r===0,tot=!!o.totals&&r===rows-1&&rows>1,col=o.rtl?cols-1-c:c,x=x0+col*cw,y=y0+r*ch;
  const fill=head?'#6E63DA':(o.dark?(r%2?'#1D2B47':'#24365A'):(r%2?'#ECEAFB':'#F6F5FD'));
  const ink=head||o.dark?'#FFFFFF':'#263450';
  out.push(shape(x,y,cw-gap,ch-gap,fill,0,{id:'tbl1:'+gid+':'+r+':'+c+':b'}));
  const lh=Math.round(fs*1.35)+8;
  const v=o.data?o.data[r][c]:(head?o.head(c+1):o.cell),num=o.data&&!head&&TABLE_NUM.test(v);
  out.push(text(v,x+10,y+Math.round((ch-gap-lh)/2),cw-gap-20,lh,fs,ink,(head||tot)?700:500,num?{align:'right',dir:'ltr',id:'tbl1:'+gid+':'+r+':'+c+':t'}:{...dirx,id:'tbl1:'+gid+':'+r+':'+c+':t'}));
 }
 return out;
}
function insertCellGrid(rows,cols,data,totals){
 commit(()=>{
  const cells=buildCellGrid(rows,cols,{rtl:doc.locale!=='en-US',dark:active().background==='#111D33',head:n=>tx('עמודה '+n,'Column '+n),cell:tx('טקסט','Text'),data,totals:!!(totals&&data)});
  editObjects().push(...cells);
  selEpoch++;selectedIds=new Set(cells.map(x=>x.id));selectedId=cells.at(-1).id;setElementMode();
 },{label:tx('הוספת רשת תאים','Add cell grid')});
}
// K161: icon library (Lucide subset, vendor/lucide). The chosen icon is drawn on a canvas and inserted as an ordinary PNG image object: no new object type, no schema change, exports treat it as any picture.
let iconPrefs={color:null,stroke:2};
function rasterIcon(id,color,stroke){return new Promise((res,rej)=>{const s=AIStudioIcons.svg(id,{color,stroke,size:512});if(!s)return rej(new Error('icon'));const img=new Image();img.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=512;c.getContext('2d').drawImage(img,0,0,512,512);res(c.toDataURL('image/png'))}catch(e){rej(e)}};img.onerror=()=>rej(new Error('icon-load'));img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)})}
function insertIcon(id,color,stroke,dismiss){rasterIcon(id,color,stroke).then(src=>{dismiss();const ic=AIStudioIcons.ICONS.find(i=>i.id===id);commit(()=>{const spot=placeNewImage({w:180,h:180},editObjects());const item={id:uid(),type:'image',src,x:spot.x,y:spot.y,w:180,h:180,color:'#FFFFFF',opacity:1};editObjects().push(item);chooseSelection(item.id);setElementMode()},{label:tx('הוספת סמל','Add icon')+(ic?': '+ic.he:'')})}).catch(()=>toast(tx('לא ניתן היה להוסיף את הסמל.','Could not add the icon.'),true))}
function showIconDialog(){
 if(heldState||inlineEdit||!window.AIStudioIcons)return;
 const dark=active().background==='#111D33';if(!iconPrefs.color)iconPrefs.color=dark?'#FFFFFF':'#263450';
 openModal(tx('ספריית סמלים','Icon library'),tx('בחרו סמל. הוא נוסף כתמונה רגילה בשקופית (לא ניתן לשנות את צבעו אחר כך; אפשר למחוק ולהוסיף מחדש).','Pick an icon. It is added as a normal picture on the slide (its colour cannot be changed afterwards; delete and add again).'),(slot,dismiss)=>{
  const row=document.createElement('div');row.className='property-row';
  const q=document.createElement('input');q.type='search';q.id='iconSearch';q.className='property-input';q.placeholder=tx('חיפוש סמל (עברית או אנגלית)','Search icons (Hebrew or English)');q.setAttribute('aria-label',q.placeholder);
  const col=document.createElement('input');col.type='color';col.id='iconColor';col.className='color-input';col.value=iconPrefs.color;col.setAttribute('aria-label',tx('צבע הסמל','Icon colour'));col.oninput=()=>{iconPrefs.color=col.value};
  const sw=document.createElement('select');sw.id='iconStroke';sw.className='property-select';sw.setAttribute('aria-label',tx('עובי קו','Line weight'));for(const [v,l] of [[1,tx('דק','Thin')],[2,tx('רגיל','Regular')],[3,tx('עבה','Bold')]]){const o=document.createElement('option');o.value=v;o.textContent=l;sw.append(o)}sw.value=String(iconPrefs.stroke);sw.onchange=()=>{iconPrefs.stroke=Number(sw.value)};
  row.append(q,col,sw);
  const list=document.createElement('div');list.id='iconGrid';list.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px;max-height:320px;overflow:auto;margin-top:12px';
  const status=document.createElement('p');status.id='iconStatus';status.className='property-note';status.setAttribute('role','status');
  const draw=()=>{const hits=AIStudioIcons.search(q.value);list.replaceChildren();for(const ic of hits){const b=document.createElement('button');b.type='button';b.className='property-button';b.dataset.icon=ic.id;b.title=ic.he;b.setAttribute('aria-label',ic.he);b.style.cssText='display:grid;place-items:center;padding:8px;height:64px';b.innerHTML=AIStudioIcons.svg(ic.id,{color:'#263450',stroke:2,size:28});b.onclick=()=>insertIcon(ic.id,iconPrefs.color,iconPrefs.stroke,dismiss);list.append(b)}status.textContent=hits.length?(hits.length===1?tx('סמל אחד','1 icon'):tx(hits.length+' סמלים',hits.length+' icons')):tx('לא נמצאו סמלים.','No icons found.')};
  q.oninput=draw;draw();
  const credit=document.createElement('p');credit.className='property-note';credit.textContent=tx('סמלים: Lucide (רישיון ISC, ו-MIT לחלק מהסמלים). טקסט הרישיון נמצא ב-vendor/lucide/LICENSE.','Icons: Lucide (ISC licence, MIT for some icons). Licence text: vendor/lucide/LICENSE.');
  slot.append(row,list,status,credit);q.focus()})
}
function showGridDialog(){
 if(heldState||inlineEdit)return;
 openModal(tx('הוספת רשת תאים','Insert a cell grid'),tx('מוסיף תאים נפרדים הניתנים לעריכה (מלבן ותיבת טקסט לכל תא). בעורך הם אינם מקובצים: כדי להזיז או למחוק את הרשת כולה, גרור מסגרת בחירה סביבה. בייצוא PPTX היא נכתבת כטבלה אמיתית כל עוד התאים נשארו בדיוק במקומם בסידור הרשת.','Adds separate editable cells (a rectangle and a text box each). In the editor they are not grouped: to move or delete the whole grid, drag a selection box around it. PPTX export writes a real table as long as the cells stay exactly in their grid positions.'),(slot,close)=>{
  const row=document.createElement('div');row.className='property-row';
  const mk=(id,label,max,val)=>{const l=document.createElement('label');l.className='property-label';l.textContent=label+' (1-'+max+')';const i=document.createElement('input');i.type='number';i.min=1;i.max=max;i.step=1;i.value=val;i.id=id;i.className='property-input';l.append(i);return l};
  row.append(mk('gridRows',tx('שורות','Rows'),GRID_MAX.rows,3),mk('gridCols',tx('עמודות','Columns'),GRID_MAX.cols,3));
  const acts=document.createElement('div');acts.className='modal-actions';
  const ok=document.createElement('button');ok.id='gridInsert';ok.className='modal-primary';ok.type='button';ok.textContent=tx('הוסף','Insert');
  ok.onclick=()=>{const r=Number($('gridRows').value),c=Number($('gridCols').value);if(!Number.isInteger(r)||!Number.isInteger(c)||r<1||c<1||r>GRID_MAX.rows||c>GRID_MAX.cols){toast(tx('שורות 1-'+GRID_MAX.rows+', עמודות 1-'+GRID_MAX.cols,'Rows 1-'+GRID_MAX.rows+', columns 1-'+GRID_MAX.cols));return}close();insertCellGrid(r,c)};
  const dl=document.createElement('label');dl.className='property-label';dl.textContent=tx('או הדבק נתונים מגיליון (מופרדים ב-Tab, שורה ראשונה היא הכותרת; מחליף את מספר השורות והעמודות)','Or paste spreadsheet data (Tab-separated, first row is the header; replaces rows and columns)');
  const ta=document.createElement('textarea');ta.id='gridData';ta.rows=5;ta.className='property-input';ta.style.width='100%';ta.style.marginTop='8px';ta.style.boxSizing='border-box';dl.style.display='block';ta.style.fontFamily='monospace';ta.setAttribute('aria-describedby','gridDataErr');dl.append(ta);
  const err=document.createElement('p');err.id='gridDataErr';err.setAttribute('role','alert');err.style.cssText='color:#9C2237;margin:6px 0;font-size:14px';
  const msgs={empty:tx('אין נתונים.','No data.'),rows:tx('עד '+GRID_MAX.rows+' שורות כולל כותרת. הנתונים לא נחתכו.','At most '+GRID_MAX.rows+' rows including the header. Nothing was cut.'),cols:tx('עד '+GRID_MAX.cols+' עמודות. הנתונים לא נחתכו.','At most '+GRID_MAX.cols+' columns. Nothing was cut.'),ragged:tx('מספר העמודות בשורות אינו זהה. הפרד תאים באמצעות Tab.','Rows have different numbers of Tab-separated columns.'),blank:tx('יש תא ריק. מלא אותו או הסר אותו.','A cell is empty. Fill it or remove the column.'),long:n=>tx('תא ארוך מדי (עד '+n+' תווים בגודל זה).','A cell is too long (up to '+n+' characters at this size).'),totalsRows:tx('עד '+(GRID_MAX.rows-1)+' שורות כולל כותרת עם שורת סיכום. הנתונים לא נחתכו.','At most '+(GRID_MAX.rows-1)+' rows including the header with a totals row. Nothing was cut.')};
  const tl=document.createElement('label');tl.className='property-label';tl.style.display='block';tl.style.marginTop='8px';
  const tcb=document.createElement('input');tcb.type='checkbox';tcb.id='gridTotals';tcb.disabled=true;
  tl.append(tcb,' '+tx('שורת סיכום','Totals row'));
  const tn=document.createElement('p');tn.className='property-note';tn.style.margin='4px 0 0';tn.textContent=tx('שורת הסיכום מסכמת את העמודות המספריות. תאי אחוזים אינם נסכמים.','The totals row sums the numeric columns. Percent cells are not summed.');
  ta.addEventListener('input',()=>{tcb.disabled=ta.value.trim()==='';if(tcb.disabled)tcb.checked=false});
  const ok2=ok.onclick;ok.onclick=()=>{if(ta.value.trim()===''){err.textContent='';ok2();return}const p=parseGridData(ta.value);if(!p.ok){err.textContent=p.error==='long'?msgs.long(p.maxChars):msgs[p.error];return}
   const withTotals=tcb.checked&&!tcb.disabled;
   if(withTotals&&p.rows.length+1>GRID_MAX.rows){err.textContent=msgs.totalsRows;return}
   const data=withTotals?[...p.rows,AIStudioGridEdit.totalsRow(p.rows,tx('סה״כ','Total'),0)]:p.rows;
   close();insertCellGrid(data.length,data[0].length,data,withTotals)};
  acts.append(ok);slot.append(row,tl,tn,dl,err,acts);
 });
}
// Append a totals row to the selected cell grid: sums each numeric column over the body rows (percent cells are not summed). One undo step; existing cells never move.
function totalsGridSelection(probeOnly){
 const sel=selectedObjects();if(!window.AIStudioGridEdit||!sel.length)return{ok:false,error:'not-grid'};
 if(lockedIn(sel)){if(!probeOnly)refuseLocked();return{ok:false,error:'locked'}}
 const ids=new Set(sel.map(o=>o.id));
 const r=AIStudioGridEdit.totals(sel,{canvasW:W,rtl:doc.locale!=='en-US',uid:probeOnly?(()=>'probe'):uid,label:tx('סה״כ','Total'),labels:['סה״כ','Total'],others:editObjects().filter(o=>!ids.has(o.id))});
 if(probeOnly||!r.ok)return r;
 commit(()=>{editObjects().push(...r.added);selEpoch++;selectedIds=new Set([...ids,...r.added.map(o=>o.id)]);selectedId=r.added.at(-1).id;setElementMode();},{label:tx('הוספת שורת סיכום','Add totals row')});
 return r;
}
// Grow the selected cell grid by one row or column. Only the selected objects are examined (no inference from the rest of the slide); anything else is refused.
function growGridSelection(kind,probeOnly){
 const sel=selectedObjects();if(!window.AIStudioGridEdit||!sel.length)return{ok:false,error:'not-grid'};
 if(lockedIn(sel)){if(!probeOnly)refuseLocked();return{ok:false,error:'locked'}}
 const ids=new Set(sel.map(o=>o.id));
 const r=AIStudioGridEdit.grow(sel,kind,{canvasW:W,rtl:doc.locale!=='en-US',uid:probeOnly?(()=>'probe'):uid,placeholder:tx('טקסט','Text'),headerPlaceholder:n=>tx('עמודה '+n,'Column '+n),others:editObjects().filter(o=>!ids.has(o.id))});
 if(probeOnly||!r.ok)return r;
 commit(()=>{editObjects().push(...r.added);selEpoch++;selectedIds=new Set([...ids,...r.added.map(o=>o.id)]);selectedId=r.added.at(-1).id;setElementMode();},{label:tx('הרחבת רשת תאים','Grow cell grid')});
 return r;
}
// K159: merge the selected cells into one (undoable). Only the selected objects are examined; the model refuses anything that is not a complete rectangular block of cells.
function mergeGridSelection(probeOnly){
 const sel=selectedObjects();if(!window.AIStudioGridEdit||!sel.length)return{ok:false,error:'not-grid'};
 if(lockedIn(sel)){if(!probeOnly)refuseLocked();return{ok:false,error:'locked'}}
 const r=AIStudioGridEdit.merge(sel,{rtl:doc.locale!=='en-US'});
 if(probeOnly||!r.ok)return r;
 commit(()=>{const objs=editObjects(),rm=new Set(r.removed);
  const rect=objs.find(o=>o.id===r.rect.id),txt=objs.find(o=>o.id===r.text.id);
  Object.assign(rect,{x:r.rect.x,y:r.rect.y,w:r.rect.w,h:r.rect.h});
  for(const k of ['x','y','w','h','text','paragraphs'])if(r.text[k]===undefined)delete txt[k];else txt[k]=r.text[k];
  setEditObjects(objs.filter(o=>!rm.has(o.id)));
  selEpoch++;selectedIds=new Set([r.rect.id,r.text.id]);selectedId=r.text.id;setElementMode();},{label:tx('מיזוג תאים','Merge cells')});
 return r;
}
// K118: align the text of the selected grid cells (all, header row, body rows or first column) in one undo step. Uses the existing align and valign fields.
function alignGridSelection(scope,axis,value,probeOnly){
 const sel=selectedObjects();if(!window.AIStudioGridEdit||!sel.length)return{ok:false,error:'not-grid'};
 if(lockedIn(sel)){if(!probeOnly)refuseLocked();return{ok:false,error:'locked'}}
 const r=AIStudioGridEdit.cellTexts(sel,scope,{rtl:doc.locale!=='en-US'});
 if(!r.ok||probeOnly)return r.ok&&!r.ids.length?{ok:false,error:'empty'}:r;
 if(!r.ids.length)return{ok:false,error:'empty'};
 const ids=new Set(r.ids);
 commit(()=>{for(const o of editObjects()){if(!ids.has(o.id)||o.type!=='text')continue;if(axis==='h'){o.align=value;for(const para of o.paragraphs||[])delete para.align}else if(value==='top')delete o.valign;else o.valign=value}},{label:tx('יישור תאים','Align cells')});
 return r;
}
// K141: bold, font size step and text color for the selected grid cells by the same scope as alignment, one undo step. Uses the existing bold, fontSize and color fields; run-level styles in those boxes are cleared so the choice shows.
const GRID_FONTS=['Arial','Aptos','Calibri','David','Tahoma','Segoe UI'];
const GRID_FILLS=['#6E63DA','#ECEAFB','#F6F5FD','#FFFFFF','#1A2943','#D32F2F','#FFF3CD','#D9F2E3'];
const gridFormatLabel=k=>({bold:tx('הדגשת תאים','Bold cells'),italic:tx('נטוי בתאים','Italic cells'),underline:tx('קו תחתון בתאים','Underline cells'),size:tx('גודל גופן בתאים','Cell font size'),color:tx('צבע טקסט בתאים','Cell text color'),fill:tx('מילוי תאים','Cell fill'),font:tx('גופן בתאים','Cell font')})[k];
let gridScopeMemo='all'; // K141: the cell scope survives the inspector redraw after each click
function formatGridSelection(scope,kind,value,probeOnly){
 const sel=selectedObjects();if(!window.AIStudioGridEdit||!sel.length)return{ok:false,error:'not-grid'};
 if(lockedIn(sel)){if(!probeOnly)refuseLocked();return{ok:false,error:'locked'}}
 const r=AIStudioGridEdit.cellTexts(sel,scope,{rtl:doc.locale!=='en-US'});
 if(!r.ok)return r;
 if(!r.ids.length)return{ok:false,error:'empty'};
 if(probeOnly)return r;
 const ids=new Set(r.ids);const cells=editObjects().filter(o=>ids.has(o.id)&&o.type==='text');if(kind==='fill'&&!isHex(value))return{ok:false,error:'bad-color'};if(kind==='font'&&!GRID_FONTS.includes(value))return{ok:false,error:'bad-font'};
 const allBold=cells.every(o=>o.bold===true);
 const runsOf=o=>(o.paragraphs||AIStudioRich.fromPlain(o.text)).flatMap(pp=>pp.runs||[]);
 const allRun=k=>{const rs=cells.flatMap(runsOf);return rs.length>0&&rs.every(r=>r[k]===true)};
 const allItalic=kind==='italic'&&allRun('italic'),allUnder=kind==='underline'&&allRun('underline');
 commit(()=>{for(const o of editObjects()){if(!ids.has(o.id)||o.type!=='text')continue;
  if(kind==='bold'){o.bold=!allBold;clearRunStyle(o,'bold')}
  else if(kind==='italic'||kind==='underline'){const on=kind==='italic'?!allItalic:!allUnder;const paras=o.paragraphs||AIStudioRich.fromPlain(o.text);for(const r of paras.flatMap(pp=>pp.runs||[])){if(on)r[kind]=true;else delete r[kind]}o.paragraphs=paras}
  else if(kind==='font'&&GRID_FONTS.includes(value)){o.fontFamily=value;clearRunStyle(o,'fontFamily')}
  else if(kind==='size'){o.fontSize=clamp(Math.round((Number(o.fontSize)||24)+value),12,120);clearRunStyle(o,'fontSize')}
  else if(kind==='color'&&isHex(value)){o.color=value;clearRunStyle(o,'color')}}
  if(kind==='fill'&&isHex(value)){const rids=new Set(r.rectIds);for(const o of editObjects())if(rids.has(o.id)&&o.type==='shape')o.color=value}},{label:gridFormatLabel(kind)||tx('עיצוב תאים','Format cells')});
 return r;
}
function deleteItem(){
 const originals=selectedObjects();
 if(!originals.length){if(confirm(tx('למחוק את השקופית?','Delete slide?')))removeSlide();return;}
 if(lockedIn(originals)){refuseLocked();return}
 const ids=new Set(originals.map(o=>o.id));
 commit(()=>{setEditObjects(editObjects().filter(o=>!ids.has(o.id)));clearSelection();},{label:tx('מחיקת אלמנטים','Delete objects')});
 a11yAnnounce(tx(originals.length+' אלמנטים נמחקו',originals.length+' element(s) deleted'));
}
// The Properties panel works on the whole text box: its weight, size and colour choices replace the same style set on single runs
// (a word that was bold, large or red on its own would otherwise ignore the panel). Font family and paragraph alignment/direction follow the
// same rule. Italic and underline stay per run (the panel has no control for them).
function clearRunStyle(item,key){for(const para of item.paragraphs||[])for(const run of para.runs||[])delete run[key]}
// PM-18b: one alt-text cleaner for the inspector field and the quality review field (controls to spaces, shared text cleaner strips bidi overrides and lone surrogates, 300 characters).
function cleanAltText(val){const c=String(val==null?'':val).replace(/[\u0000-\u001f\u007f]+/g,' ');const R=window.AIStudioRich;return (R&&R.cutText?R.cutText(c,300):c.slice(0,300)).trim()}
function changeItem(callback,refresh=true,label=null){const obj=current();if(!obj)return;if(isLocked(obj)){refuseLocked();renderInspector();return}commit(()=>callback(obj),{refresh,label})}
let presentResume=null;
// K98: hidden slides are left out of Present and the presenter console. start is the first visible slide at or after `from` (else the last visible one); `toEditor` maps a show index back to the editor index.
function showSlides(from){const vis=doc.slides.filter(s=>s.hidden!==true);if(!vis.length)return null;let start=vis.findIndex(s=>doc.slides.indexOf(s)>=from);if(start<0)start=vis.length-1;return{slides:vis,start,toEditor:i=>Math.max(0,doc.slides.indexOf(vis[i]))}}
function allHiddenToast(){toast(tx('כל השקופיות מוסתרות. בטלו הסתרה של שקופית אחת לפחות.','Every slide is hidden. Show at least one slide first.'))}
function openPresentation(){if(heldState)return;if(inlineEdit||$('modalRoot').childElementCount)return;const back=presentResume&&presentResume.project===projectId&&presentResume.editorIndex===slideIndex&&doc.slides[presentResume.index]&&doc.slides[presentResume.index].id===presentResume.slideId?presentResume.index:slideIndex;const editorIndex=slideIndex;const show=showSlides(back);if(!show){allHiddenToast();return}AIStudioPresent.open({slideWidth:W,slides:show.slides,startIndex:show.start,masterObjects:masterObjects(),linkTarget:n=>{const t=doc.slides[n-1];return t?show.slides.indexOf(t):-1},onExit:({index})=>{const ei=show.toEditor(index);presentResume={project:projectId,editorIndex,index:ei,slideId:doc.slides[ei]?.id}},renderObject:stageObject,tx,returnFocus:$('presentBtn'),locale:doc.locale})}
function stageObject(o,interactive=true){const el=document.createElement('div');el.className='slide-element '+o.type+(selectedIds.has(o.id)&&interactive?' selected':'')+(interactive&&isLocked(o)?' locked':'');el.dataset.itemId=o.id;if(o.type!=='text'&&typeof o.link==='string')el.dataset.link=o.link;Object.assign(el.style,{left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',opacity:o.opacity??1});if(o.rotation)el.style.transform='rotate('+o.rotation+'deg)';
 if(o.type==='text'){if(bgOf(o))el.style.background=bgOf(o);if(letterSp(o))el.style.letterSpacing=letterSp(o)+'px';if(tshOf(o))el.style.textShadow=TEXT_SHADOW_CSS[o.textShadow];if(toutOf(o)){el.style.webkitTextStroke=TEXT_OUTLINE_CSS[o.textOutline];el.style.paintOrder='stroke fill'}if(o.lineSpacing!==undefined)el.style.lineHeight=String(lineSp(o));el.style.color=o.color;el.style.fontSize=o.fontSize+'px';el.style.fontWeight=o.bold?'750':'450';el.style.fontFamily=o.fontFamily||'Arial';el.style.textAlign=o.align||textDir(doc.locale).align;el.dir=o.dir||(doc.locale.startsWith('he')?'rtl':'ltr');const child=document.createElement('div');child.className='inner-text';if(paraGap(o))child.style.setProperty('--para-gap',paraGap(o)+'px');if(vAlignOf(o))child.style.cssText+=vAlignCss(vAlignOf(o));if(o.insets)child.style.padding=o.insets.t+'px '+o.insets.r+'px '+o.insets.b+'px '+o.insets.l+'px';if(o.paragraphs)AIStudioRich.render(child,o.paragraphs,richDefaults(o));else child.textContent=o.text;el.appendChild(child)}
 else if(o.type==='shape'){el.style.background=gradOf(o)?gradCss(o,gradOf(o)):o.color;el.style.borderRadius=o.shape==='ellipse'?'50%':(o.radius||0)+'px';if(o.shape==='line'){el.style.borderRadius='0';el.style.height=Math.max(2,o.h)+'px';if(lineArrows(o))applyLineArrows(el,o)}if(o.stroke&&!PRESET_CLIP[o.shape]&&o.shape!=='wedge'&&!lineArrows(o)){el.style.border=`${o.strokeWidth||2}px ${o.strokeDash==='dashed'?'dashed':o.strokeDash==='dotted'?'dotted':'solid'} ${o.stroke}`}if(PRESET_CLIP[o.shape]){el.style.borderRadius='0';el.style.clipPath=flipClip(PRESET_CLIP[o.shape],o.flipH===true&&o.shape!=='diamond',o.flipV===true&&o.shape!=='diamond')}if(o.shape==='wedge'){el.style.borderRadius='0';el.style.clipPath=wedgeClip(o)}if(labelOf(o)){const lb=document.createElement('div');lb.className='shape-label';lb.textContent=labelOf(o);lb.style.color=labelColorOf(o);lb.style.fontSize=labelSizeOf(o)+'px';const lr=labelRegion(o);if(lr){const pct=v=>Math.round(v*10000)/100;Object.assign(lb.style,{position:'absolute',left:pct(lr.l)+'%',top:pct(lr.t)+'%',width:pct(lr.w)+'%',height:pct(lr.h)+'%'})}el.append(lb)}}
 else if(o.type==='image'){const img=document.createElement('img');img.src=o.src;img.alt=typeof o.alt==='string'?o.alt:'';Object.assign(img.style,{width:'100%',height:'100%',objectFit:'cover',pointerEvents:'none'});const flipT=(o.flipH?'scaleX(-1)':'')+(o.flipH&&o.flipV?' ':'')+(o.flipV?'scaleY(-1)':'');
  if(o.crop){const c=o.crop,kx=1-c.left-c.right,ky=1-c.top-c.bottom;el.style.overflow='hidden';Object.assign(img.style,{position:'absolute',objectFit:'fill',width:(100/kx)+'%',height:(100/ky)+'%',left:(-c.left/kx*100)+'%',top:(-c.top/ky*100)+'%'})}
  if(o.frame||o.flipH||o.flipV){const wrap=document.createElement('div');Object.assign(wrap.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'});if(o.frame==='ellipse')wrap.style.borderRadius='50%';else if(o.frame==='rounded')wrap.style.borderRadius=(Math.min(o.w,o.h)/6)+'px';if(flipT)wrap.style.transform=flipT;wrap.appendChild(img);el.appendChild(wrap)}else el.appendChild(img)}
 if(SHADOW_CSS[o.shadow]&&canShadow(o))el.style.boxShadow=SHADOW_CSS[o.shadow];
 if(interactive){el.tabIndex=-1;el.setAttribute('role','option');el.setAttribute('aria-selected',selectedIds.has(o.id)?'true':'false');const plainText=o.type==='text'?(((o.paragraphs||[]).flatMap(p=>p.runs||[]).map(r=>r.text||'').join('')||o.text||'').replace(/\s+/g,' ').trim().slice(0,40)):'';el.setAttribute('aria-label',tx('אלמנט '+o.type,'Element '+o.type)+(plainText?': '+plainText:'')+(isLocked(o)?tx(' (נעול)',' (locked)'):''));el.addEventListener('pointerdown',ev=>startDrag(ev,o.id,'move'));el.addEventListener('keydown',ev=>{if(ev.target!==el||inlineEdit||ev.ctrlKey||ev.metaKey||ev.altKey)return;if(ev.key==='Enter'||ev.key==='F2'){if(o.type==='text'){ev.preventDefault();editInline(o.id)}else if(ev.key==='Enter'){ev.preventDefault();chooseSelection(o.id);setElementMode();renderAll()}}else if(ev.key===' '){ev.preventDefault();if(ev.shiftKey)toggleSelection(o.id);else chooseSelection(o.id);setElementMode();renderAll()}});el.addEventListener('dblclick',ev=>{ev.preventDefault();if(o.type==='text')editInline(o.id)});if(selectedIds.has(o.id)&&selectedIds.size===1&&!isLocked(o)){const handle=document.createElement('div');handle.className='resize-handle';handle.setAttribute('aria-label',tx('שינוי גודל','Resize'));handle.addEventListener('pointerdown',ev=>startDrag(ev,o.id,'resize'));el.appendChild(handle);const label=document.createElement('div');label.className='move-label';label.textContent=o.type.toUpperCase();el.appendChild(label)}}return el}
function renderCanvas(){
 cancelMarquee?.();
 const fa=document.activeElement;const keepId=kbMode&&fa&&fa!==document.body?fa.closest?.('#slideCanvas [data-item-id]')?.dataset.itemId:null;
 renderCanvasBody();
 if(keepId){const n=$('slideCanvas').querySelector(`[data-item-id="${CSS.escape(keepId)}"]`);if(n)n.focus({preventScroll:true})}
}
// K133: shrink-on-overflow for text boxes with autofit 'shrink'. Editor only: measures the laid-out text and scales the text area with CSS zoom (percent sizes resolve in the zoomed space, so the area keeps filling the box). Floor 40%; a box still over-full at the floor gets a data-autofit-overflow marker. HTML export runs the same shrink (K134); PNG export and Present do not carry it.
function fitStageText(root,objects,prefix){
 for(const o of objects||active().objects){
  if(o.type!=='text'||o.autofit!=='shrink')continue;
  const el=root.querySelector('[data-item-id="'+(prefix||'')+o.id+'"]');const n=el&&el.querySelector('.inner-text');if(!n)continue;
  const over=()=>n.scrollHeight>n.clientHeight+1;
  n.style.zoom='';el.removeAttribute('data-autofit-scale');el.removeAttribute('data-autofit-overflow');el.removeAttribute('title');
  // K133-BOTTOM: measure with vertical alignment neutralized. With justify-content:flex-end (bottom) the overflow grows above the scroll origin, so scrollHeight never reports it and no shrink was applied; center had the same blind spot for its top half.
  const jc=n.style.justifyContent;n.style.justifyContent='flex-start';
  try{
   if(!over())continue;
   let lo=0.4,hi=1;
   for(let i=0;i<8;i++){const z=(lo+hi)/2;n.style.zoom=String(z);if(over())hi=z;else lo=z}
   // Round DOWN to the hundredth: rounding up can land above the largest zoom the search proved and re-clip the text.
   const z=Math.floor(lo*100)/100;n.style.zoom=String(z);el.setAttribute('data-autofit-scale',String(z));
   if(over()){el.setAttribute('data-autofit-overflow','1');el.title=tx('הטקסט גולש מהתיבה גם אחרי כיווץ ל־40% מהגודל','Text still overflows after shrinking to 40% of its size')}
  }finally{n.style.justifyContent=jc}
 }
}
// K120: a shape label never clips. After layout, a label that overflows its box shrinks toward a 10px floor; past the floor the label scrolls inside the box instead of growing it, so the authored geometry stays. Editor only: HTML, PNG and PPTX exports keep the authored labelSize.
function fitShapeLabels(root,objects,prefix){
 for(const o of objects||active().objects){
  if(o.type!=='shape'||!labelOf(o))continue;
  const el=root.querySelector('[data-item-id="'+(prefix||'')+o.id+'"]');const lb=el&&el.querySelector('.shape-label');if(!lb)continue;
  const base=labelSizeOf(o);
  lb.style.overflowY='';lb.style.alignItems='';lb.style.fontSize=base+'px';el.removeAttribute('data-label-fit');
  const over=()=>lb.scrollHeight>lb.clientHeight+1||lb.scrollWidth>lb.clientWidth+1;
  // Measure with centering neutralized: a centered flex item overflows both directions and scrollHeight only sees the bottom half.
  lb.style.alignItems='flex-start';
  try{
   if(!over())continue;
   let size=base;
   while(size>10&&over()){size=Math.max(10,Math.floor(size*0.9));lb.style.fontSize=size+'px'}
   if(over()){lb.style.overflowY='auto'}else lb.style.alignItems='';
   el.setAttribute('data-label-fit',String(size));
  }finally{if(!el.hasAttribute('data-label-fit'))lb.style.alignItems=''}
 }
}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{try{const r=$('slideCanvas');if(r&&doc){fitStageText(r);fitShapeLabels(r);fitStageText(r,masterObjects(),'m:');fitShapeLabels(r,masterObjects(),'m:')}}catch{}});
// Deck master: the layer paints behind slide objects. Master elements carry data-master and an m:-prefixed
// DOM id so they never collide with slide object ids in stage queries; they are static (not selectable) in
// normal mode. hideMaster slides skip the layer.
const masterObjects=()=>(doc.master&&Array.isArray(doc.master.objects)?doc.master.objects:[]);
function masterEl(mo,interactive=false){const el=stageObject(mo,interactive);el.dataset.master='1';el.dataset.itemId='m:'+mo.id;return el}
// In master mode the slide's own objects sit behind the master layer as a static dimmed backdrop.
function backdropEl(o){const el=stageObject(o,false);el.classList.add('master-backdrop');el.setAttribute('aria-hidden','true');el.addEventListener('pointerdown',ev=>{if(ev.button!==0||inlineEdit)return;selectNothing()});return el}
function renderCanvasBody(){
 const root=$('slideCanvas');
 root.replaceChildren();
 root.style.background=active().background;
 root.dir=doc.locale==='he-IL'?'rtl':'ltr';
 root.classList.toggle('master-editing',masterMode);
 if(masterMode){
  for(const o of active().objects)root.appendChild(backdropEl(o));
  for(const mo of masterObjects())root.appendChild(masterEl(mo,true));
 }else{
  if(active().hideMaster!==true)for(const mo of masterObjects())root.appendChild(masterEl(mo));
  for(const o of active().objects)root.appendChild(stageObject(o));
 }
 fitStageText(root);
 fitShapeLabels(root);
 if(masterMode||active().hideMaster!==true){fitStageText(root,masterObjects(),'m:');fitShapeLabels(root,masterObjects(),'m:')}
 const guides=document.createElement('div');
 guides.id='alignmentGuides';
 guides.className='alignment-guides';
 guides.setAttribute('aria-hidden','true');
 root.appendChild(guides);
 fitStage(false);
}
let thumbnailGesture=null;
let thumbnailClickPointer=null;

function endThumbnailGesture(){
 const gesture=thumbnailGesture;
 if(!gesture)return;
 thumbnailGesture=null;
 if(gesture.indicator){
   thumbnailClickPointer=gesture.pointerId;
   cancelAnimationFrame(gesture.frame);
   gesture.indicator.remove();
   gesture.button.classList.remove('slide-item-dragging');
 }
 if(gesture.list.hasPointerCapture(gesture.pointerId))gesture.list.releasePointerCapture(gesture.pointerId);
}

function thumbnailPanelBounds(panel){
 const rect=panel.getBoundingClientRect();
 const left=rect.left+panel.clientLeft;
 const top=rect.top+panel.clientTop;
 return {left,top,right:left+panel.clientWidth,bottom:top+panel.clientHeight};
}

function thumbnailDropSlot(gesture){
 const {list,panel,buttons,x,y,indicator}=gesture;
 const listRect=list.getBoundingClientRect();
 const viewport=thumbnailPanelBounds(panel);
 const inside=x>=Math.max(listRect.left,viewport.left)&&x<Math.min(listRect.right,viewport.right)&&
              y>=Math.max(listRect.top,viewport.top)&&y<Math.min(listRect.bottom,viewport.bottom);
 indicator.hidden=!inside;
 if(!inside)return null;

 const rects=buttons.map(button=>button.getBoundingClientRect());
 let slot=rects.findIndex(rect=>y<(rect.top+rect.bottom)/2);
 if(slot<0)slot=rects.length;
 const before=rects[slot-1];
 const after=rects[slot];
 const line=((before?.bottom??after.top)+(after?.top??before.bottom))/2;
 indicator.style.top=`${Math.max(1,Math.min(listRect.height-1,line-listRect.top))}px`;
 return slot;
}

function scrollThumbnailGesture(gesture){
 const {panel,list,x,y}=gesture;
 const viewport=thumbnailPanelBounds(panel);
 const listRect=list.getBoundingClientRect();
 if(x>=Math.max(listRect.left,viewport.left)&&x<Math.min(listRect.right,viewport.right)&&
    y>=viewport.top&&y<viewport.bottom){
   const fromTop=y-viewport.top;
   const fromBottom=viewport.bottom-y;
   const distance=Math.min(fromTop,fromBottom);
   if(distance<32){
     const step=Math.ceil(12*(32-distance)/32);
     panel.scrollTop=clamp(panel.scrollTop+(fromTop<fromBottom?-step:step),0,panel.scrollHeight-panel.clientHeight);
   }
 }
 thumbnailDropSlot(gesture);
 gesture.frame=requestAnimationFrame(()=>scrollThumbnailGesture(gesture));
}

function wireThumbnailReorder(){
 const list=$('slideList');
 const panel=list.closest('.slides-panel');
 window.addEventListener('pointerdown',()=>{thumbnailClickPointer=null},true);
 list.addEventListener('pointerdown',e=>{
   const button=e.target.closest('.slide-item');
   if(thumbnailGesture||!e.isPrimary||e.button!==0||button?.parentElement!==list)return;
   const buttons=Array.from(list.children);
   thumbnailGesture={list,panel,button,buttons,sourceIndex:buttons.indexOf(button),
     pointerId:e.pointerId,startY:e.clientY,x:e.clientX,y:e.clientY,indicator:null,frame:0};
 });
 window.addEventListener('pointermove',e=>{
   const gesture=thumbnailGesture;
   if(!gesture||e.pointerId!==gesture.pointerId)return;
   gesture.x=e.clientX;
   gesture.y=e.clientY;
   if(!gesture.indicator){
     if(Math.abs(gesture.y-gesture.startY)<6)return;
     list.setPointerCapture(e.pointerId);
     gesture.indicator=document.createElement('div');
     gesture.indicator.className='slide-insertion-indicator';
     gesture.indicator.setAttribute('aria-hidden','true');
     list.appendChild(gesture.indicator);
     gesture.button.classList.add('slide-item-dragging');
     gesture.frame=requestAnimationFrame(()=>scrollThumbnailGesture(gesture));
   }
   if(e.cancelable)e.preventDefault();
   thumbnailDropSlot(gesture);
 },true);
 window.addEventListener('pointerup',e=>{
   const gesture=thumbnailGesture;
   if(!gesture||e.pointerId!==gesture.pointerId)return;
   gesture.x=e.clientX;
   gesture.y=e.clientY;
   const slot=gesture.indicator?thumbnailDropSlot(gesture):null;
   const focus=document.activeElement===gesture.button;
   endThumbnailGesture();
   if(slot!==null){
     const source=gesture.sourceIndex;
     moveSlideTo(source,slot>source?slot-1:slot,focus);
   }
 },true);
 window.addEventListener('pointercancel',e=>{
   if(e.pointerId===thumbnailGesture?.pointerId)endThumbnailGesture();
 },true);
 list.addEventListener('lostpointercapture',e=>{
   if(e.target===list&&e.pointerId===thumbnailGesture?.pointerId)endThumbnailGesture();
 });
 window.addEventListener('blur',endThumbnailGesture);
 window.addEventListener('keydown',e=>{if(heldState)return;
   if(e.key!=='Escape'||!thumbnailGesture)return;
   e.preventDefault();
   e.stopPropagation();
   endThumbnailGesture();
 },true);
 list.addEventListener('click',e=>{
   if(thumbnailClickPointer===null||e.detail===0||
      (e.pointerId!==undefined&&e.pointerId!==thumbnailClickPointer))return;
   thumbnailClickPointer=null;
   e.preventDefault();
   e.stopImmediatePropagation();
 },true);
}

function renderSlideBulk(){const bar=$('slideBulk');if(!bar)return;const n=slideMulti.size;bar.hidden=n<2;if(n<2)return;bar.querySelector('#slideBulkCount').textContent=tx(n+' שקופיות נבחרו',n+' slides selected');$('slideBulkDup').textContent=tx('שכפל','Duplicate');$('slideBulkDel').textContent=tx('מחק','Delete');$('slideBulkClear').textContent=tx('נקה בחירה','Clear');$('slideBulkDel').disabled=n>=doc.slides.length}
function buildThumb(i,slide){const button=document.createElement('button');button.className='slide-item';button.type='button';button.title=slide.title;button.setAttribute('aria-label',(i+1)+'. '+slide.title);const idx=document.createElement('span');idx.className='slide-index';idx.textContent=i+1;const wrapper=document.createElement('div');wrapper.className='slide-thumb';const inner=document.createElement('div');inner.className='mini-slide';inner.style.background=slide.background;inner.dir=doc.locale==='he-IL'?'rtl':'ltr';if(slide.hideMaster!==true)for(const mo of masterObjects())inner.appendChild(masterEl(mo));for(const o of slide.objects){inner.appendChild(stageObject(o,false))}wrapper.appendChild(inner);button.append(idx,wrapper);button.addEventListener('click',ev=>{if(slideClick(i,ev))return;slideIndex=i;clearSelection();setElementMode();renderAll()});return button}
// Diff-based rail: the full teardown/rebuild ran on every renderAll (each click, nudge, keystroke-level op),
// which dominated interaction cost on large decks. Selection changes now update classes only; a slide's
// thumbnail is rebuilt only when its content (position, title, background, objects) changed; count changes
// (add/remove/paste/project switch) still rebuild the whole rail. Node identity survives, so rail focus does too.
let railSigs=[];
function renderThumb(){endThumbnailGesture();const list=$('slideList');{if(slideMultiProject!==projectId){slideMulti.clear();slideMultiProject=projectId}const live=new Set(doc.slides.map(x=>x.id));for(const id of [...slideMulti])if(!live.has(id))slideMulti.delete(id);if(slideMulti.size<2)slideMulti.clear()}const sigs=doc.slides.map((s,i)=>i+'|'+s.title+'|'+s.background+'|'+JSON.stringify(s.objects)+'|'+JSON.stringify(doc.master&&doc.master.objects||null)+(s.hideMaster===true?'|hm':''));
 if(list.childElementCount!==doc.slides.length||sigs.length!==railSigs.length){list.replaceChildren(...doc.slides.map((s,i)=>buildThumb(i,s)))}
 else for(const [i,slide] of doc.slides.entries()){if(sigs[i]!==railSigs[i])list.replaceChild(buildThumb(i,slide),list.children[i])}
 railSigs=sigs;
 for(const [i,slide] of doc.slides.entries()){const b=list.children[i];b.className='slide-item'+(slideIndex===i?' selected':'')+(slideMulti.has(slide.id)?' multi':'')+(slide.hidden===true?' slide-hidden':'');if(slide.hidden===true)b.setAttribute('aria-label',(i+1)+'. '+slide.title+' ('+tx('מוסתרת','hidden')+')');if(slideMulti.size)b.setAttribute('aria-pressed',String(slideMulti.has(slide.id)));else b.removeAttribute('aria-pressed')}
 for(const [i,b] of [...list.children].entries()){if(slideIndex===i)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')}
 renderSlideBulk();$('slideCount').textContent=doc.slides.length;$('slidePosition').textContent=`${slideIndex+1} / ${doc.slides.length}`}
// K190: arrow keys move focus along the slide rail (Up/Down one slide, Home/End first/last). Focus only: the open slide changes with Enter or Space,
// exactly as before, so nothing is opened, edited or moved by browsing. Modified keys are left to the existing shortcuts.
$('slideList').addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const items=[...$('slideList').children],at=items.indexOf(e.target.closest?.('.slide-item'));if(at<0)return;
  const to=e.key==='Home'?0:e.key==='End'?items.length-1:Math.min(items.length-1,Math.max(0,at+(e.key==='ArrowDown'?1:-1)));
  e.preventDefault();e.stopPropagation();items[to].focus();items[to].scrollIntoView?.({block:'nearest'});
});
function esc(s){return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')}
function group(label,child){return `<div class="property-group"><label class="property-label">${label}</label>${child}</div>`}
const PROP_NAMES={
 x:['מיקום X (px)','X position (px)'],
 y:['מיקום Y (px)','Y position (px)'],
 w:['רוחב (px)','Width (px)'],
 h:['גובה (px)','Height (px)'],
 fontSize:['גודל גופן','Font size'],
 bold:['משקל גופן','Font weight'],
 align:['יישור טקסט','Text alignment'],
 dir:['כיוון הטקסט','Text direction'],
 fontFamily:['משפחת גופנים','Font family'],
 shape:['סוג הצורה','Shape type'],
 radius:['רדיוס פינות (px)','Corner radius (px)'],
 color:['צבע מילוי','Fill color','קוד הקסדצימלי של צבע המילוי','Fill color hex'],
 stroke:['צבע מסגרת','Border color','קוד הקסדצימלי של צבע המסגרת','Border color hex'],
 strokeWidth:['עובי מסגרת (px)','Border width (px)'],
 opacity:['שקיפות (0 עד 1)','Opacity (0 to 1)'],
 enterKind:['אנימציית כניסה','Entrance animation'],
 enterDelay:['השהיית כניסה (אלפיות שנייה)','Entrance delay (ms)'],
 enterDur:['משך האנימציה (אלפיות שנייה)','Entrance duration (ms)'],
 enterStart:['התחלת הכניסה','Entrance start'],
 exitKind:['אנימציית יציאה','Exit animation'],
 exitStart:['התחלת היציאה','Exit start'],
 exitDelay:['השהיית יציאה (אלפיות שנייה)','Exit delay (ms)'],
 exitDur:['משך היציאה (אלפיות שנייה)','Exit duration (ms)'],
 slideTitle:['שם השקופית','Slide name'],
 slideBackground:['צבע רקע','Background color','קוד הקסדצימלי של צבע הרקע','Background color hex'],
 slideTransition:['מעבר שקופית','Slide transition'],
 slideAdvance:['מעבר אוטומטי אחרי (שניות, ריק = ידני)','Automatic advance after (seconds, empty = manual)'],
 slideHidden:['שקופית מוסתרת בהצגה','Slide hidden in the show'],
 deckTalk:['אורך ההרצאה בדקות (ריק = ללא יעד)','Talk length in minutes (empty = no target)'],
 imageAlt:['טקסט חלופי לתמונה','Picture alt text'],
 imageFrame:['מסגרת תמונה','Picture frame'],
 imageFlip:['היפוך תמונה','Picture flip'],
 strokeDash:['סגנון קו המסגרת','Border line style'],
 lineEnds:['ראשי חץ בקו','Line arrowheads'],
 shapeFlip:['היפוך צורה','Shape flip'],
 objectShadow:['צל','Shadow'],deckSlideSize:['יחס מסך','Slide size'],
 lineSpacing:['מרווח שורות','Line spacing'],
 textVAlign:['יישור אנכי','Vertical alignment'],
 textAutofit:['התאמת טקסט אוטומטית','Text autofit'],textTitle:['כותרת','Title'],
 paraSpacing:['מרווח פסקאות (px)','Paragraph spacing (px)'],
 letterSpacing:['ריווח אותיות (px)','Letter spacing (px)'],
 textShadow:['צל לטקסט','Text shadow'],
 textOutline:['קו מתאר לטקסט','Text outline'],
 insetT:['שוליים פנימיים למעלה (px)','Padding top (px)'],
 insetR:['שוליים פנימיים ימין (px)','Padding right (px)'],
 insetB:['שוליים פנימיים למטה (px)','Padding bottom (px)'],
 insetL:['שוליים פנימיים שמאל (px)','Padding left (px)'],
 bgColor:['צבע רקע לתיבה','Text box fill','קוד הקסדצימלי של צבע הרקע','Text box fill hex'],
 label:['תווית הצורה','Shape label'],
 labelColor:['צבע התווית','Label color','קוד הקסדצימלי של צבע התווית','Label color hex'],
 labelSize:['גודל התווית (px)','Label size (px)'],
 gradientDir:['מעבר צבע','Gradient fill'],gradientTo:['צבע סיום של מעבר צבע','Gradient end color','קוד הקסדצימלי של צבע סיום המעבר','Gradient end color hex'],
 text:['תוכן הטקסט','Text content']
};
function propAria(name,variant='control'){
 const names=PROP_NAMES[name];
 if(!names)return '';
 const offset=variant==='hex'&&names.length===4?2:0;
 return ` aria-label="${esc(tx(names[offset],names[offset+1]))}"`;
}
function propInput(name,value,type='number',step='1'){return `<input class="property-input" data-prop="${name}"${propAria(name)} type="${type}" step="${step}" value="${esc(value)}" />`}
// Inspector display only: the Color field shows the colour the text actually has. Runs without their own colour use the object colour; several different run colours are shown as Mixed (the field then keeps the object colour, and a change replaces all of them as before).
function textColorState(o){const base=o.color||'#19263D';if(o.type!=='text')return{value:base,mixed:false,n:1};const set=new Set();for(const para of o.paragraphs||[])for(const run of para.runs||[])if(run&&typeof run.text==='string'&&run.text!=='')set.add(isHex(run.color)?run.color.toUpperCase():base.toUpperCase());if(set.size===1){const v=[...set][0];return{value:v,mixed:false,n:1}}return{value:base,mixed:set.size>1,n:set.size}}
// K164: colour eyedropper beside each colour field. Feature-detected (EyeDropper API, Chromium only); hidden where missing. Fills the hex field and reuses its change path.
function addEyedroppers(p){
 if(typeof window==='undefined'||typeof window.EyeDropper!=='function')return;
 p.querySelectorAll('.property-color-row').forEach(row=>{
  const txt=row.querySelector('[data-color-text]');if(!txt||row.querySelector('[data-eyedropper]'))return;
  const b=document.createElement('button');b.type='button';b.className='property-button';b.dataset.eyedropper=txt.dataset.colorText;b.textContent=tx('טפטפת','Pick');b.title=tx('בחירת צבע ממסך','Pick a colour from the screen');b.setAttribute('aria-label',tx('טפטפת צבע','Colour eyedropper'));b.style.flex='0 0 auto';b.disabled=txt.disabled;
  b.onclick=async()=>{try{const r=await new window.EyeDropper().open();const hex=String(r&&r.sRGBHex||'').toUpperCase();if(!/^#[0-9A-F]{6}$/.test(hex))return;txt.value=hex;txt.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){/* cancelled with Escape */}};
  row.appendChild(b);
 });
}
function propColor(name,value){return `<div class="property-color-row"><input${propAria(name)} type="color" data-prop="${name}" class="color-input" value="${esc(value)}"/><input class="property-input color-code" data-color-text="${name}"${propAria(name,'hex')} value="${esc(value)}" maxlength="7" /></div>`}
function propSelect(name,items,value){return `<select class="property-select" data-prop="${name}"${propAria(name)}>${items.map(([v,label])=>`<option value="${v}" ${v===value?'selected':''}>${label}</option>`).join('')}</select>`}
let slideNumbersOpener=null;
function renderInspector(){
 const p=$('properties');
 const tabs=document.querySelectorAll('.inspector-tabs button');const cb=$('commentsTabBtn');if(cb)cb.textContent=tx('הערות','Comments')+' ('+(doc.comments||[]).filter(c=>!c.resolved).length+')';
 if(inspectorMode==='comments'){tabs.forEach(b=>b.classList.toggle('active',b===cb));renderCommentsPanel(p);return}
 const selectionCount=selectedObjects().length;
 const many=inspectorMode!=='slide'&&selectionCount>1;
 if(many){
   document.querySelectorAll('.inspector-tabs button').forEach((b,i)=>b.classList.toggle('active',i===0));
   const actions=[
     ['left',tx('יישור שמאלה','Align left')],
     ['center-x',tx('מרכז אופקי','Center horizontally')],
     ['right',tx('יישור ימינה','Align right')],
     ['top',tx('יישור למעלה','Align top')],
     ['center-y',tx('מרכז אנכי','Center vertically')],
     ['bottom',tx('יישור למטה','Align bottom')],
   ];
   const heading=document.createElement('div');
   heading.className='properties-header';
   heading.textContent=tx('אלמנטים נבחרים: ','Selected objects: ')+selectionCount;
   const label=document.createElement('div');
   label.className='property-label';
   label.textContent=tx('יישור לפי גבולות הבחירה','Align within selection bounds');
   const buttons=document.createElement('div');
   buttons.className='property-grid';
   for(const [direction,title] of actions){
     const button=document.createElement('button');
     button.className='property-button';
     button.type='button';
     button.textContent=title;
     button.dataset.align=direction;
     button.onclick=()=>alignSelected(direction);
     buttons.appendChild(button);
   }
   for(const [d,he,en,id] of ROTATE_STEPS){const button=document.createElement('button');button.className='property-button';button.type='button';button.dataset.rotateSelected=String(d);button.textContent=tx(he,en);button.onclick=()=>rotateSelected(d);buttons.appendChild(button)}
   for(const [d,he,en] of ALIGN_SLIDE){const button=document.createElement('button');button.className='property-button';button.type='button';button.dataset.alignSlide=d;button.textContent=tx(he,en);button.onclick=()=>alignToSlide(d);buttons.appendChild(button)}
   {const button=document.createElement('button');button.className='property-button';button.type='button';button.id='pasteStyleMulti';button.textContent=tx('הדבקת עיצוב','Paste style');button.title='Ctrl+Alt+V';button.disabled=!paintStyle;button.onclick=()=>paintShortcut(false);buttons.appendChild(button)}
   for(const [kind,title,fn] of [['group',tx('קיבוץ (Ctrl+G)','Group (Ctrl+G)'),groupSelected],['ungroup',tx('פירוק קבוצה (Ctrl+Shift+G)','Ungroup (Ctrl+Shift+G)'),ungroupSelected]]){
     const button=document.createElement('button');
     button.className='property-button';
     button.type='button';
     button.textContent=title;
     button.dataset.groupAct=kind;
     button.disabled=kind==='group'?selectionCount<2:!selectedObjects().some(o=>o.groupId);
     button.onclick=fn;
     buttons.appendChild(button);
   }
   for(const [axis,title] of [['h',tx('פיזור אופקי','Distribute horizontally')],['v',tx('פיזור אנכי','Distribute vertically')]]){
     const button=document.createElement('button');
     button.className='property-button';
     button.type='button';
     button.textContent=title;
     button.dataset.distribute=axis;
     button.disabled=selectionCount<3;
     if(button.disabled)button.title=tx('יש לבחור 3 אובייקטים או יותר','Select 3 or more objects');
     button.onclick=()=>distributeSelected(axis);
     buttons.appendChild(button);
   }
   for(const [dim,title] of [['w',tx('אותו רוחב','Same width')],['h',tx('אותו גובה','Same height')],['wh',tx('אותו גודל','Same size')]]){
     const button=document.createElement('button');
     button.className='property-button';
     button.type='button';
     button.textContent=title;
     button.dataset.matchSize=dim;
     button.disabled=selectionCount<2;
     if(button.disabled)button.title=tx('יש לבחור 2 אובייקטים או יותר. האחרון שנבחר הוא המקור','Select 2 or more objects. The last selected is the reference');
     button.onclick=()=>matchSizeSelected(dim);
     buttons.appendChild(button);
   }
   const layerLabel=document.createElement('div');
   layerLabel.className='property-label';
   layerLabel.style.marginTop='16px';
   layerLabel.textContent=tx('סדר שכבות','Layer order');
   const layerButtons=document.createElement('div');
   layerButtons.className='property-grid';
   const lk=layerModKey();
   for(const [id,label,titleSuffix,order] of [
    ['layerFwdProp',tx('קדימה','Bring forward'),'+]',{up:true,toEdge:false}],
    ['layerBackProp',tx('אחורה','Send backward'),'+[',{up:false,toEdge:false}],
    ['layerFrontProp',tx('הבא לחזית','Bring to front'),'+Shift+]',{up:true,toEdge:true}],
    ['layerBackEdgeProp',tx('שלח לרקע','Send to back'),'+Shift+[',{up:false,toEdge:true}],
   ]){
    const button=document.createElement('button');
    button.className='property-button';
    button.type='button';
    button.id=id;
    button.textContent=label;
    button.title=lk+titleSuffix;
    button.onclick=()=>applyLayerOrder(order);
    layerButtons.appendChild(button);
   }
   const help=document.createElement('p');
   help.className='property-note';
   help.textContent=tx('Shift+לחיצה להוספה או הסרה מהבחירה · גרור להזזה משותפת · חצים להזזה מדויקת','Shift+click to toggle selection · drag together · use arrow keys for precise movement');
   const gridBox=document.createElement('div');
   const ga=window.AIStudioGridEdit&&AIStudioGridEdit.analyze(selectedObjects());
   if(ga&&ga.ok){
    gridBox.className='property-group';gridBox.id='gridEditBox';gridBox.style.marginTop='16px';
    const gl=document.createElement('div');gl.className='property-label';gl.textContent=tx('תאים נבחרים בסידור רשת: '+ga.ys.length+' שורות, '+ga.xs.length+' עמודות','Selected cells in a grid layout: '+ga.ys.length+' rows, '+ga.xs.length+' columns');
    const gb=document.createElement('div');gb.className='property-grid';
    const msgs={'max-rows':tx('הרשת כבר בת 6 שורות.','The grid already has 6 rows.'),'max-cols':tx('הרשת כבר בת 5 עמודות.','The grid already has 5 columns.'),'off-canvas':tx('אין מקום בשקופית. התאים הקיימים לא משתנים בגודלם.','No room on the slide. Existing cells are never resized.'),collides:tx('אובייקט אחר נמצא במקום ההוספה.','Another object is where the new cells would go.'),'not-grid':tx('הבחירה אינה רשת תאים שלמה.','The selection is not a complete cell grid.'),rotated:tx('אובייקט מסובב בבחירה. אין הרחבה של רשת מסובבת.','A rotated object is selected. Rotated grids are not extended.'),locked:tx('אלמנט נעול. בטלו נעילה כדי להרחיב.','An element is locked. Unlock it to add cells.'),'bad-kind':''};
    for(const [kind,id,title] of [['row','gridAddRow',tx('הוסף שורה מתחת','Add row below')],['col','gridAddCol',tx('הוסף עמודה','Add column')]]){
     const b=document.createElement('button');b.className='property-button';b.type='button';b.id=id;b.textContent=title;
     const probe=growGridSelection(kind,true);if(!probe.ok){b.disabled=true;b.title=msgs[probe.error]||'';b.setAttribute('aria-describedby','gridEditWhy');}
     b.onclick=()=>growGridSelection(kind,false);gb.append(b);
    }
    {const mb=document.createElement('button');mb.className='property-button';mb.type='button';mb.id='gridMerge';mb.textContent=tx('מיזוג תאים','Merge cells');
     const mp=mergeGridSelection(true);if(!mp.ok){mb.disabled=true;mb.title=({'mixed-text':tx('בחלק מהתאים יש טקסט מעוצב ובאחרים טקסט רגיל. אפשר לנקות טקסט בתאים שיימחקו.','Some cells have formatted text and others plain text. Clear the text in the cells that will be removed.'),'single-cell':tx('בחרו שני תאים או יותר.','Select two or more cells.'),locked:tx('אובייקט נעול בבחירה.','A locked object is selected.')})[mp.error]||tx('הבחירה אינה בלוק תאים שלם.','The selection is not a complete block of cells.')}
     mb.onclick=()=>mergeGridSelection(false);gb.append(mb)}
    {const tb=document.createElement('button');tb.className='property-button';tb.type='button';tb.id='gridTotalsRow';tb.textContent=tx('שורת סיכום','Totals row');tb.title=tx('מסכמת עמודות מספריות. תאי אחוזים אינם נסכמים.','Sums the numeric columns. Percent cells are not summed.');
     const tp=totalsGridSelection(true);if(!tp.ok){tb.disabled=true;tb.title=({'no-data':tx('אין שורות נתונים לסכם.','No data rows to sum.'),'has-totals':tx('כבר יש שורת סיכום.','The grid already has a totals row.'),'max-rows':msgs['max-rows'],'off-canvas':msgs['off-canvas'],collides:msgs.collides,locked:msgs.locked,'not-grid':msgs['not-grid']})[tp.error]||'';tb.setAttribute('aria-describedby','gridEditWhy');}
     tb.onclick=()=>totalsGridSelection(false);gb.append(tb)}
    const why=document.createElement('p');why.id='gridEditWhy';why.className='property-note';
    const pr=[growGridSelection('row',true),growGridSelection('col',true)].filter(x=>!x.ok).map(x=>msgs[x.error]).filter(Boolean);why.textContent=pr.join(' ');
    const al=document.createElement('div');al.className='property-label';al.textContent=tx('יישור טקסט בתאים','Align cell text');
    const sc=document.createElement('select');sc.className='property-select';sc.id='gridAlignScope';sc.setAttribute('aria-label',tx('אילו תאים ליישר','Which cells to align'));
    for(const [v,l] of [['all',tx('כל התאים','All cells')],['header',tx('שורת כותרת','Header row')],['body',tx('שורות הגוף','Body rows')],['first',tx('עמודה ראשונה','First column')]]){const op=document.createElement('option');op.value=v;op.textContent=l;sc.append(op)}
    sc.value=gridScopeMemo;sc.addEventListener('change',()=>{gridScopeMemo=sc.value});
    const ab=document.createElement('div');ab.className='property-grid';
    for(const [axis,value,id,lbl] of [['h','right','gridAlignRight',tx('ימין','Right')],['h','center','gridAlignCenter',tx('מרכז','Center')],['h','left','gridAlignLeft',tx('שמאל','Left')],['v','top','gridValignTop',tx('למעלה','Top')],['v','middle','gridValignMiddle',tx('באמצע','Middle')],['v','bottom','gridValignBottom',tx('למטה','Bottom')]]){
     const b=document.createElement('button');b.className='property-button';b.type='button';b.id=id;b.textContent=lbl;
     const upd=()=>{b.disabled=!alignGridSelection(sc.value,axis,value,true).ok};upd();sc.addEventListener('change',upd);
     b.onclick=()=>alignGridSelection(sc.value,axis,value,false);ab.append(b)}
    const fl=document.createElement('div');fl.className='property-label';fl.textContent=tx('עיצוב טקסט בתאים','Format cell text');
    const fb=document.createElement('div');fb.className='property-grid';
    for(const [kind,value,id,lbl,aria] of [['bold',0,'gridBold','B',tx('מודגש בתאים','Bold in cells')],['italic',0,'gridItalic','I',tx('נטוי בתאים','Italic in cells')],['underline',0,'gridUnderline','U',tx('קו תחתון בתאים','Underline in cells')],['size',-2,'gridSizeDown','A−',tx('הקטן גופן בתאים','Smaller font in cells')],['size',2,'gridSizeUp','A+',tx('הגדל גופן בתאים','Larger font in cells')]]){
     const b=document.createElement('button');b.className='property-button';b.type='button';b.id=id;b.textContent=lbl;b.setAttribute('aria-label',aria);
     const upd=()=>{b.disabled=!formatGridSelection(sc.value,kind,value,true).ok};upd();sc.addEventListener('change',upd);
     b.onclick=()=>formatGridSelection(sc.value,kind,value,false);fb.append(b)}
    const ff=document.createElement('select');ff.className='property-select';ff.id='gridFont';ff.setAttribute('aria-label',tx('גופן בתאים','Cell font'));
    {const o0=document.createElement('option');o0.value='';o0.textContent=tx('גופן…','Font…');ff.append(o0);for(const f of GRID_FONTS){const op=document.createElement('option');op.value=f;op.textContent=f;ff.append(op)}}
    {const upd=()=>{ff.disabled=!formatGridSelection(sc.value,'font','Arial',true).ok};upd();sc.addEventListener('change',upd)}
    ff.addEventListener('change',()=>{if(ff.value)formatGridSelection(sc.value,'font',ff.value,false)});
    const cb=document.createElement('div');cb.className='swatches-row';
    for(const c of RICH_SWATCHES){const b=document.createElement('button');b.type='button';b.className='rich-swatch';b.style.background=c;b.setAttribute('aria-label',tx('צבע טקסט בתאים ','Cell text color ')+c);
     const upd=()=>{b.disabled=!formatGridSelection(sc.value,'color',c,true).ok};upd();sc.addEventListener('change',upd);
     b.onclick=()=>formatGridSelection(sc.value,'color',c,false);cb.append(b)}
    const fillL=document.createElement('div');fillL.className='property-label';fillL.textContent=tx('מילוי תאים','Cell fill');
    const fillRow=document.createElement('div');fillRow.className='swatches-row';
    for(const c of GRID_FILLS){const b=document.createElement('button');b.type='button';b.className='rich-swatch';b.style.background=c;b.setAttribute('aria-label',tx('מילוי תאים ','Cell fill ')+c);
     const upd=()=>{b.disabled=!formatGridSelection(sc.value,'fill',c,true).ok};upd();sc.addEventListener('change',upd);
     b.onclick=()=>formatGridSelection(sc.value,'fill',c,false);fillRow.append(b)}
    gridBox.append(gl,gb,why,al,sc,ab,fl,fb,ff,cb,fillL,fillRow);
   }
   p.replaceChildren(heading,label,buttons,layerLabel,layerButtons,...(gridBox.id?[gridBox]:[]),help,shortcutsInspectorGroupElement());
   return;
 }
 const o=current();const isSlide=inspectorMode==='slide'||!o;document.querySelectorAll('.inspector-tabs button').forEach((b,i)=>b.classList.toggle('active',i===(isSlide?1:i===2?-1:0)));
 if(isSlide){p.innerHTML=`<div class="properties-header">${tx('מראה השקופית','SLIDE APPEARANCE')}</div>`+
 group(tx('שם השקופית','Slide name'),propInput('slideTitle',active().title,'text'))+
 group(tx('צבע רקע','Background color'),propColor('slideBackground',active().background))+
 group(tx('רקע בלבד','Background only'),'<div class="swatches-row">'+palettes.map((x,k)=>'<button type="button" class="theme-pick" data-palette="'+k+'" title="'+esc(x.name)+'"><span data-bg="'+x.bg+'"></span>'+esc(x.name)+'</button>').join('')+'</div><p class="property-note">'+tx('מחליף רק את רקע השקופית הנוכחית. טקסטים וצורות לא משתנים.','Changes only this slide background. Text and shapes do not change.')+'</p>')+
 group(tx('החלפת צבעים לפי פלטה','Recolor with a palette'),'<select id="palRecolorPick" class="property-select" aria-label="'+esc(tx('פלטה לצביעה מחדש','Palette to recolor with'))+'">'+palettes.map((x,k)=>'<option value="'+k+'">'+esc(x.name)+'</option>').join('')+'</select><div class="property-grid"><button type="button" class="property-button" id="palReviewThis">'+tx('סקירה: השקופית הזו','Review: this slide')+'</button><button type="button" class="property-button" id="palReviewAll">'+tx('סקירה: כל השקופיות','Review: all slides')+'</button></div><p class="property-note">'+tx('מציג מה ישתנה ומחכה לאישורך. מחליף גם רקע, גם צבעי טקסט וצורות סטנדרטיים. שקופית חדשה אחרי שקופית עם אחד הרקעים האלה מקבלת את אותה פלטה.','Shows what will change and waits for your OK. Replaces the background and the standard text and shape colors. New slides added after a slide with one of these exact backgrounds get the same palette.')+'</p>')+
 group(tx('סידור השקופית לפי פריסה','Arrange this slide into a layout'),'<select id="arrKind" class="property-select" aria-label="'+esc(tx('סידור לפי פריסה','Arrange layout'))+'"><option value="body">'+tx('כותרת וטקסט','Title and text')+'</option><option value="two">'+tx('שני טורים','Two columns')+'</option></select><button type="button" class="property-button" id="arrReview">'+tx('סקירה: השקופית הזו','Review: this slide')+'</button><button type="button" class="property-button" id="arrReviewAll">'+tx('סקירה: כל המצגת','Review: whole deck')+'</button><p class="property-note">'+tx('מזיז רק תיבות טקסט (מיקום וגודל). שקופית עם תמונה, צורה, אלמנט נעול או טקסט מסובב לא תשתנה.','Moves text boxes only (position and size). A slide with a picture, shape, locked element or rotated text is not changed.')+'</p>')+
 group(tx('פלטה מותאמת (בהפעלה הזו)','Custom palette (this session)'),'<input id="palCustName" class="property-input" aria-label="'+esc(tx('שם הפלטה המותאמת','Custom palette name'))+'" maxlength="40" placeholder="'+tx('שם הפלטה','Palette name')+'" value="'+tx('המותג שלי','My brand')+'"><div class="property-grid pal-cust-grid"><label class="property-label pal-cust-col">'+tx('רקע','Background')+'<input type="color" class="pal-cust-color" id="palCustBg" aria-label="'+esc(tx('צבע הרקע של הפלטה המותאמת','Custom palette background color'))+'" value="#F9F7F1"></label><label class="property-label pal-cust-col">'+tx('טקסט','Text')+'<input type="color" class="pal-cust-color" id="palCustFg" aria-label="'+esc(tx('צבע הטקסט של הפלטה המותאמת','Custom palette text color'))+'" value="#19263D"></label><label class="property-label pal-cust-col">'+tx('הדגשה','Accent')+'<input type="color" class="pal-cust-color" id="palCustAcc" aria-label="'+esc(tx('צבע ההדגשה של הפלטה המותאמת','Custom palette accent color'))+'" value="#6259DF"></label></div><div class="property-grid"><button type="button" class="property-button" id="palCustThis">'+tx('תצוגה מקדימה: השקופית הזו','Preview: this slide')+'</button><button type="button" class="property-button" id="palCustAll">'+tx('תצוגה מקדימה: כל השקופיות','Preview: all slides')+'</button></div><p class="property-note">'+tx('מציג לפני ואחרי ומחכה לאישורך. הצבעים נשמרים במצגת כתוכן רגיל; שם הפלטה לא נשמר.','Shows before and after and waits for your OK. The colors are saved in the deck as ordinary content; the palette name is not saved.')+'</p>')+
 group(tx('הערות דובר','Speaker notes'),`<textarea class="property-textarea" dir="auto" id="slideNotes" aria-label="${esc(tx('הערות דובר','Speaker notes'))}" data-notes="1" maxlength="${NOTES_LIMIT}" spellcheck="true"></textarea><p class="property-note">${tx('טקסט פשוט, עד '+NOTES_LIMIT+' תווים. מיוצא ל־PPTX.','Plain text, up to '+NOTES_LIMIT+' characters. Exported to PPTX.')}</p>`)+
 group(tx('מעבר שקופית','Slide transition'),propSelect('slideTransition',[['none',tx('ללא','None')],['fade',tx('דהייה','Fade')],['slide',tx('החלקה','Slide')]],active().transition||'none')+`<p class="property-note">${tx('המעבר פועל במצגת (מצב הצגה) ובמצגת המיוצאת כ-HTML. ייצוא PPTX כולל דהייה, החלקה (כדחיפה מצד הסוף של כיוון הקריאה; העיתוי נקבע על ידי PowerPoint; הכיוון אומת מול LibreOffice, לא מול PowerPoint) וצמדי המשכיות (כמורף).','The transition plays in Present and in the exported HTML deck. PPTX export includes Fade and Slide (as a push from the reading-end side; PowerPoint sets its own timing; the direction is verified by LibreOffice import, not PowerPoint playback) and continuity pairs (as a PowerPoint morph).')}</p>`)+
 group(tx('יחס מסך','Slide size'),propSelect('deckSlideSize',[['16:9','16:9'],['4:3','4:3']],doc.slideSize==='4:3'?'4:3':'16:9')+`<p class="property-note">${tx('4:3 הוא 960 על 720. בשלב זה רק העורך מכבד את היחס. הצגה והייצוא עדיין לא מותאמים ל-4:3.','4:3 is 960 by 720. For now only the editor follows the size. Present and the exports are not adapted to 4:3 yet.')}</p>`)+group(tx('אורך ההרצאה','Talk length'),propInput('deckTalk',doc.talkMinutes||'','number','1')+`<p class="property-note">${tx('יעד זמן למצגת כולה, 1 עד 600 דקות. בתצוגת המגיש מוצג הזמן שנותר ואחריו סימון חריגה, ללא צליל. נשמר במצגת.','A time target for the whole deck, 1 to 600 minutes. The presenter console shows time remaining, then a quiet over-time marker, with no sound. Kept in the deck.')}</p>`)+
 group(tx('הסתרת שקופית','Hide slide'),propSelect('slideHidden',[['shown',tx('מוצגת','Shown')],['hidden',tx('מוסתרת','Hidden')]],active().hidden===true?'hidden':'shown')+`<p class="property-note">${tx('שקופית מוסתרת מדולגת במצב הצגה, בתצוגת המגיש, ב-HTML המיוצא וב-PDF של כל המצגת. היא נשארת בעורך, וב-PPTX היא מסומנת כמוסתרת (לא נבדק ב-PowerPoint). ייצוא PDF או PNG של שקופיות שנבחרו כולל אותה.','A hidden slide is skipped in Present, the presenter view, the exported HTML and the all-slides PDF. It stays in the editor and is marked hidden in PPTX (not checked in PowerPoint). A PDF or PNG of selected slides includes it.')}</p>`)+
 group(tx('מעבר אוטומטי','Automatic advance'),propInput('slideAdvance',active().advanceMs?String(active().advanceMs/1000):'','number','0.5')+`<p class="property-note">${tx('1 עד 600 שניות. ריק: המעבר ידני. הזמן נשמר במצגת. במצב הצגה השקופית מתקדמת לבד (מחכה לאנימציות ולשלבי לחיצה, ונעצרת כשההערות או העזרה פתוחות). גם ב-HTML המיוצא. ב-PPTX נכתב זמן "אחרי" (PowerPoint מתחיל לספור כשהאנימציות מסתיימות, הניגון לא נבדק).','1 to 600 seconds. Empty: advance by hand. The time is saved in the deck. In Present the slide advances by itself (it waits for animations and click steps, and pauses while notes or help are open). The exported HTML does too. PPTX gets an "After" time (PowerPoint counts it from when the slide animations end; PowerPoint playback was not run).')}</p>`)+
 group(tx('פעולות על שקופית','Slide actions'),`<div class="property-grid"><button class="property-button" id="dupeSlideProp">${tx('שכפל שקופית','Duplicate slide')}</button><button class="property-button" id="deleteSlideProp">${tx('מחק שקופית','Delete slide')}</button><button class="property-button" id="slideUpProp">${tx('העבר למעלה','Move up')}</button><button class="property-button" id="slideDownProp">${tx('העבר למטה','Move down')}</button></div>`)+
 group(tx('מספרי שקופיות','Slide numbers'),`<button type="button" class="property-button" id="slideNumbersBtn" aria-haspopup="dialog">${tx('הוספה או ריענון מספרי שקופיות','Add or refresh slide numbers')}</button><p class="property-note">${tx('תיבות טקסט סטטיות לכל המצגת, לא שדות מספר שקופית של PowerPoint.','Static text boxes for the whole deck, not PowerPoint slide-number fields.')}</p>`)+
 shortcutsInspectorGroup();
 } else {const lk=layerModKey();let body=`<div class="properties-header">${tx('אלמנט נבחר','SELECTED ELEMENT')} · ${esc(o.type.toUpperCase())}</div>`;
 if(o.type==='text')body+=group(tx('צבע רקע לתיבה','Text box fill'),propColor('bgColor',bgOf(o)||'#FFFFFF')+`<button type="button" class="property-button" id="noBgProp" ${bgOf(o)?'':'disabled'}>${tx('ללא רקע','No fill')}</button>`)
 if(o.type==='text')body+=group(tx('מרווח פסקאות (px)','Paragraph spacing (px)'),propInput('paraSpacing',paraGap(o)))+group(tx('ריווח אותיות (px)','Letter spacing (px)'),propInput('letterSpacing',letterSp(o)))+group(tx('צל לטקסט','Text shadow'),propSelect('textShadow',[['none',tx('ללא','None')],['soft',tx('רך','Soft')],['hard',tx('קשיח','Hard')]],tshOf(o)||'none'))+group(tx('קו מתאר לטקסט','Text outline'),propSelect('textOutline',[['none',tx('ללא','None')],['dark',tx('כהה','Dark')],['light',tx('בהיר','Light')]],toutOf(o)||'none'))+group(tx('שוליים פנימיים (px)','Text padding (px)'),`<div class="property-grid">${['T','R','B','L'].map(k=>propInput('inset'+k,(o.insets&&o.insets[k.toLowerCase()])||0)).join('')}</div>`)
 if(o.type==='text')body+=group(tx('יישור אנכי','Vertical alignment'),propSelect('textVAlign',[['top',tx('למעלה','Top')],['middle',tx('באמצע','Middle')],['bottom',tx('למטה','Bottom')]],vAlignOf(o)||'top'))+group(tx('התאמת טקסט אוטומטית','Text autofit'),propSelect('textAutofit',[['none',tx('ללא','Off')],['shrink',tx('כיווץ טקסט בגלישה','Shrink text on overflow')]],o.autofit==='shrink'?'shrink':'none')+'<p class="property-note">'+tx('מכווץ את הטקסט בתצוגת העריכה, בייצוא HTML ובייצוא PPTX (PowerPoint מחשב את קנה המידה בעריכה). לא נשמר בייצוא PNG ובמצב הצגה. טקסט שלא נכנס גם ב־40% מהגודל נשאר חתוך, והעורך מסמן אותו.','Shrinks the text in the editor, in HTML export and in PPTX export (PowerPoint applies the scale when the text is edited). Not carried in PNG export or Present. Text that does not fit even at 40% of its size stays clipped, and the editor marks it.')+'</p>')
 if(o.type==='text')body+=group(tx('כותרת','Title'),propSelect('textTitle',[['no',tx('לא','No')],['yes',tx('כותרת השקופית','Slide title')]],o.isTitle===true?'yes':'no')+'<p class="property-note">'+tx('מסמן את תיבת הטקסט ככותרת השקופית לבדיקת האיכות. לא משנה את מראה השקופית.','Marks this text box as the slide title for the quality review. It does not change how the slide looks.')+'</p>')
 if(o.type==='text')body+=group(tx('מרווח שורות','Line spacing'),propSelect('lineSpacing',[['1',tx('צפוף (1)','Tight (1)')],['1.2',tx('רגיל (1.2)','Normal (1.2)')],['1.5','1.5'],['2','2']],String(lineSp(o))))
 if(o.type==='text')body+=group(tx('תוכן','Content'),`<textarea class="property-textarea" data-prop="text"${propAria('text')} spellcheck="true"></textarea>`)+group(tx('גופן','Font'),propSelect('fontFamily',[['Arial','Arial'],['Aptos','Aptos'],['Calibri','Calibri'],['David','David'],['Tahoma','Tahoma'],['Segoe UI','Segoe UI']],o.fontFamily||'Arial'))+
 group(tx('גודל ומשקל','Size & weight'),`<div class="property-row">${propInput('fontSize',o.fontSize)}${propSelect('bold',[['true',tx('מודגש','Bold')],['false',tx('רגיל','Regular')]],String(!!o.bold))}</div>`)+
 group(tx('יישור וכיווניות','Alignment & direction'),`<div class="property-row">${propSelect('align',[['right',tx('ימין','Right')],['center',tx('מרכז','Center')],['left',tx('שמאל','Left')]],o.align)}${propSelect('dir',[['rtl','RTL'],['ltr','LTR'],['auto','Auto']],o.dir||'rtl')}</div><p class="property-note" id="wholeBoxNote">${tx('כל בחירה מחליפה רק את הסגנון התואם (משקל, גודל, צבע, גופן, יישור או כיוון) של מילים או פסקאות בודדות בתיבה זו. שאר הסגנונות נשארים. ביטול פעולה משחזר.','Each choice replaces only the matching style (weight, size, colour, font, alignment or direction) on single words or paragraphs in this box. Other styles stay. Undo restores the change.')}</p>`);
 if(o.type==='shape'&&o.shape!=='line')body+=group(tx('מעבר צבע','Gradient fill'),propSelect('gradientDir',[['none',tx('ללא','None')],['v',tx('אנכי','Vertical')],['h',tx('אופקי','Horizontal')],['d',tx('אלכסוני','Diagonal')]],gradOf(o)?o.gradient.dir:'none')+(gradOf(o)?propColor('gradientTo',o.gradient.to):''))
 if(labelable(o))body+=group(tx('תווית הצורה','Shape label'),propInput('label',labelOf(o)||'','text'))+(labelOf(o)?group(tx('צבע התווית','Label color'),propColor('labelColor',labelColorOf(o)))+group(tx('גודל התווית (px)','Label size (px)'),propInput('labelSize',labelSizeOf(o))):'')
 if(o.type==='shape')body+=group(tx('סוג הצורה','Shape type'),propSelect('shape',[['rect',tx('מלבן','Rectangle')],['ellipse',tx('אליפסה','Ellipse')],['line',tx('קו','Line')],['triangle',tx('משולש','Triangle')],['diamond',tx('מעוין','Diamond')],['arrow',tx('חץ ימינה','Right arrow')],['star',tx('כוכב','Star')],['pentagon',tx('מחומש','Pentagon')],['hexagon',tx('משושה','Hexagon')],['chevron',tx('שברון','Chevron')],['plus',tx('פלוס','Plus')]],o.shape||'rect'))+
 (o.type==='shape'&&o.shape==='line'?group(tx('ראשי חץ','Arrowheads'),propSelect('lineEnds',[['none',tx('ללא','None')],['end',tx('בצד ימין','Right end')],['start',tx('בצד שמאל','Left end')],['both',tx('בשני הצדדים','Both ends')]],o.arrowStart&&o.arrowEnd?'both':o.arrowEnd?'end':o.arrowStart?'start':'none')):'')+
 group(tx('פינות מעוגלות','Corner radius'),propInput('radius',o.radius||0));
 if(o.type!=='image'){const cs=textColorState(o);body+=group(tx('צבע','Color'),propColor('color',cs.value)+(cs.mixed?`<p id="colorMixedNote" class="muted color-mixed-note">${tx('בטקסט יש '+cs.n+' צבעים שונים. שינוי הצבע כאן מחליף את כולם.','This text has '+cs.n+' different colors. Changing the color here replaces all of them.')}</p>`:''))}
 if(canShadow(o))body+=group(tx('צל','Shadow'),propSelect('objectShadow',[['none',tx('ללא','None')],['soft',tx('רך','Soft')],['hard',tx('קשיח','Hard')],['glow',tx('זוהר','Glow')]],o.shadow||'none'))
 if(o.type==='shape'&&(o.shape==='triangle'||o.shape==='arrow'))body+=group(tx('היפוך','Flip'),propSelect('shapeFlip',[['none',tx('ללא','None')],['h',tx('אופקי','Horizontal')],['v',tx('אנכי','Vertical')],['hv',tx('אופקי ואנכי','Both')]],(o.flipH?'h':'')+(o.flipV?'v':'')||'none'))
 if(o.type==='shape'){const hasBorder=isHex(o.stroke)&&Number(o.strokeWidth??2)>0;body+=group(tx('צבע מסגרת','Border color'),propColor('stroke',isHex(o.stroke)?o.stroke:'#E6E5EB'))+group(tx('עובי מסגרת (px)','Border width (px)'),propInput('strokeWidth',o.strokeWidth??2)+propSelect('strokeDash',[['solid',tx('רציף','Solid')],['dashed',tx('מקווקו','Dashed')],['dotted',tx('מנוקד','Dotted')]],o.strokeDash||'solid')+`<button type="button" class="property-button" id="noStrokeProp" ${hasBorder?'':'disabled'}>${tx('ללא מסגרת','No border')}</button>`)}
 if(o.type==='image')body+=group(tx('היפוך','Flip'),propSelect('imageFlip',[['none',tx('ללא','None')],['h',tx('אופקי','Horizontal')],['v',tx('אנכי','Vertical')],['hv',tx('אופקי ואנכי','Both')]],(o.flipH?'h':'')+(o.flipV?'v':'')||'none'))+`<p class="property-note">${tx('הופך את התמונה אחרי החיתוך. נשמר במצגת, ב-HTML, ב-PNG וב-PPTX (נבדק רק בייבוא ל-LibreOffice).','Mirrors the picture after cropping. Kept in the deck, HTML, PNG and PPTX (checked only by LibreOffice import).')}</p>`
 if(o.type==='image')body+=group(tx('מסגרת','Frame'),propSelect('imageFrame',[['rect',tx('מלבן','Rectangle')],['rounded',tx('פינות מעוגלות','Rounded corners')],['ellipse',tx('אליפסה','Ellipse')]],o.frame||'rect'))+`<p class="property-note">${tx('מסכה בצורת מלבן, פינות מעוגלות או אליפסה. נשמר במצגת, ב-HTML, ב-PNG וב-PPTX (נבדק רק בייבוא ל-LibreOffice).','Crops the picture to a rectangle, rounded corners or an ellipse. Kept in the deck, HTML, PNG and PPTX (checked only by LibreOffice import).')}</p>`
 if(o.type==='image')body+=group(tx('טקסט חלופי','Alt text'),propInput('imageAlt',o.alt||'','text')+`<p class="property-note">${tx('תיאור קצר של התמונה לקוראי מסך, עד 300 תווים. ריק: התמונה נחשבת דקורטיבית. נשמר במצגת, ב-HTML המיוצא וב-PPTX (לא נבדק בקורא מסך או ב-PowerPoint).','A short description of the picture for screen readers, up to 300 characters. Empty: the picture counts as decorative. Saved in the deck, the exported HTML and PPTX (not checked with a screen reader or in PowerPoint).')}</p>`);
 if(o.type==='image')body+=`<div class="property-group"><button type="button" class="property-button" id="replaceImageBtn"${isLocked(o)||selectedIds.size!==1?' disabled':''}>${tx('החלפת תמונה','Replace picture')}</button></div>`+group(tx('חיתוך (% מכל צד)','Crop (% per side)'),`<div class="crop-grid">${CROP_SIDES.map(k=>`<label class="crop-cell"><span>${{left:tx('שמאל','Left'),right:tx('ימין','Right'),top:tx('למעלה','Top'),bottom:tx('למטה','Bottom')}[k]}</span><input class="property-input" data-crop="${k}" aria-label="${esc(tx({left:'חיתוך משמאל',right:'חיתוך מימין',top:'חיתוך מלמעלה',bottom:'חיתוך מלמטה'}[k],{left:'Crop left',right:'Crop right',top:'Crop top',bottom:'Crop bottom'}[k]))}" type="number" min="-900" max="99" step="1" value="${Math.round((o.crop?.[k]||0)*1000)/10}" /></label>`).join('')}</div><p class="property-note">${tx('כל צד ‎-900 עד 99 (שלילי = התמונה קטנה מהמסגרת). סכום שמאל+ימין וסכום למעלה+למטה בין ‎-900 ל-99.','Each side -900 to 99 (negative = picture smaller than its frame). Left+right and top+bottom totals between -900 and 99.')}</p><button type="button" class="secondary" id="imageProportionsBtn">${tx('התאם ליחס התמונה','Match the picture proportions')}</button><p class="property-note">${tx('משנה רק את הגובה, סביב אותו מרכז. החיתוך נשמר. אם אין מקום על השקופית, לא משתנה דבר.','Changes only the height, around the same center. The crop is kept. If it does not fit on the slide, nothing changes.')}</p>`);
 body+=group(tx('סיבוב (מעלות)','Rotation (degrees)'),`<input class="property-input" data-rotation="1" aria-label="${esc(tx('סיבוב (מעלות)','Rotation (degrees)'))}" type="number" step="1" value="${o.rotation||0}" />`+'<div class="property-grid">'+ROTATE_STEPS.map(([d,he,en,id])=>'<button class="property-button" id="'+id+'" type="button">'+tx(he,en)+'</button>').join('')+'</div>');
 body+=group(tx('אנימציית כניסה','Entrance animation'),propSelect('enterKind',[['none',tx('ללא','None')],['fade',tx('דהייה','Fade')],['rise',tx('עלייה','Rise')],['zoom',tx('התקרבות','Zoom')],['wipe',tx('חשיפה מלמעלה','Wipe down')],['blur',tx('טשטוש','Blur')]],(o.enter&&o.enter.kind)||'none')+(o.enter?propSelect('enterStart',[['click',tx('בלחיצה (במצב הצגה)','On click (in Present)')],['auto',tx('אוטומטית עם השקופית','Automatically with the slide')]],o.enter.start==='click'?'click':'auto'):'')+(o.enter?`<div class="property-row">${propInput('enterDelay',o.enter.delayMs??0)}${propInput('enterDur',o.enter.durMs??600)}</div>`:'')+`<p class="property-note">${tx('השהיה 0–5000 אלפיות שנייה, משך 50–3000. האנימציה פועלת במצגת (מצב הצגה) ובמצגת המיוצאת כ-HTML. בייצוא PPTX נשמרות דהייה, עלייה, התקרבות וחשיפה מלמעלה (כאפקט החשיפה של PowerPoint; אומתו מול ייבוא LibreOffice, לא מול הפעלה ב-PowerPoint, ולכן ייתכן שיהיה צורך לבדוק את הקובץ ב-PowerPoint). טשטוש פועלת במצגת ובמצגת ה-HTML בלבד, ובייצוא PPTX היא מדווחת כלא נשמרה.','Delay 0-5000 ms, duration 50-3000 ms. The animation plays in Present and in the exported HTML deck. PPTX export carries Fade, Rise, Zoom and Wipe down (as PowerPoint\'s Wipe effect; verified by LibreOffice import, not PowerPoint playback, so the file may need checking in PowerPoint). Blur plays in Present and the HTML deck only; PPTX export reports it as not carried.')}</p>`);
 body+=group(tx('אנימציית יציאה','Exit animation'),propSelect('exitKind',[['none',tx('ללא','None')],['fade',tx('דהייה','Fade')],['rise',tx('עלייה','Rise')],['zoom',tx('התקרבות','Zoom')]],(o.exit&&o.exit.kind)||'none')+(o.exit?propSelect('exitStart',[['click',tx('בלחיצה (במצב הצגה)','On click (in Present)')],['auto',tx('אוטומטית עם השקופית','Automatically with the slide')]],o.exit.start==='auto'?'auto':'click'):'')+(o.exit?`<div class="property-row">${propInput('exitDelay',o.exit.delayMs??0)}${propInput('exitDur',o.exit.durMs??400)}</div>`:'')+`<p class="property-note">${tx('היציאה פועלת במצב הצגה ובמצגת שמיוצאת כ-HTML: לחיצות יציאה באות אחרי כל לחיצות הכניסה. היציאות נשמרות גם ב-PPTX (לא נבדק ב-PowerPoint).','Exits play in Present and in the exported HTML deck: click exits come after all click entrances. PPTX export carries them too (checked in LibreOffice import only, not in PowerPoint).')}</p>`);

 body+=group(tx('מיקום (px)','Position (px)'),`<div class="property-row">${propInput('x',Math.round(o.x))}${propInput('y',Math.round(o.y))}</div>`)+
 group(tx('גודל (px)','Dimensions (px)'),`<div class="property-row">${propInput('w',Math.round(o.w))}${propInput('h',Math.round(o.h))}</div>`)+
 group(tx('שקיפות','Opacity'),propInput('opacity',o.opacity??1,'number','0.05'))+
 group(tx('יישור לשקופית','Align to slide'),'<div class="property-grid">'+ALIGN_SLIDE.map(([d,he,en])=>'<button class="property-button" id="alignSlide_'+d+'" data-align-slide="'+d+'">'+tx(he,en)+'</button>').join('')+'</div>')+
 group(tx('שכבות','Layers'),`<div class="property-grid"><button class="property-button" id="lockProp" aria-pressed="${isLocked(o)}">${isLocked(o)?tx('בטל נעילה','Unlock'):tx('נעילה','Lock')}</button><span class="property-note" id="lockNote">${tx('הנעילה חלה על הסשן בלבד ולא נשמרת בקובץ','Lock applies to this session only and is not saved in the file')}</span>${o.type==='text'?'<button class="property-button" id="fitProp">'+tx('התאם גובה תיבה לטקסט','Fit box height to text')+'</button>':''}${paintLook(o)?'<button class="property-button" id="copyStyleProp" title="Ctrl+Alt+C">'+tx('העתקת עיצוב','Copy style')+'</button><button class="property-button" id="pasteStyleProp" title="Ctrl+Alt+V"'+(paintStyle&&paintStyle.type===o.type?'':' disabled')+'>'+tx('הדבקת עיצוב','Paste style')+'</button>':''}<button class="property-button" id="frontProp" title="${esc(lk+']')}">${tx('קדימה','Bring forward')}</button><button class="property-button" id="backProp" title="${esc(lk+'[')}">${tx('אחורה','Send backward')}</button><button class="property-button" id="frontEdgeProp" title="${esc(lk+'+Shift+]')}">${tx('הבא לחזית','Bring to front')}</button><button class="property-button" id="backEdgeProp" title="${esc(lk+'+Shift+[')}">${tx('שלח לרקע','Send to back')}</button></div>`)+
 shortcutsInspectorGroup();
 if(o.type!=='text'&&selectedIds.size===1)body+=group(tx('קישור','Link'),`<button type="button" class="property-button" id="objLinkBtn" title="${esc(tx('קישור (Ctrl+K)','Link (Ctrl+K)'))}">${typeof o.link==='string'?esc(tx('קישור: ','Link: ')+o.link.slice(0,40)):esc(tx('הוספת קישור','Add link'))}</button>`);
 p.innerHTML=body; if(isLocked(o))p.querySelectorAll('[data-prop],[data-rotation],[data-crop],[data-color-text],[data-palette],#noStrokeProp,#objLinkBtn,textarea').forEach(i=>{if(!i.closest('#slideNotes'))i.disabled=true}); if(o.type==='text'){const ta=p.querySelector('[data-prop="text"]');ta.value=o.text;if(o.paragraphs){ta.readOnly=true;ta.title=tx('טקסט עשיר: לעריכה לחצו פעמיים על הטקסט בשקופית','Rich text: double-click the text on the slide to edit it')}}
 }
 const notesBox=p.querySelector('#slideNotes');
 if(notesBox){notesBox.value=active().notes||'';notesBox.addEventListener('change',()=>{const v=notesBox.value;commit(()=>{if(v)active().notes=v;else delete active().notes},{label:tx('הערות דובר','Speaker notes')})})}
 const rejectEdit=()=>{toast(tx('ערך לא תקין, לא בוצע שינוי','Invalid value, nothing changed'));renderInspector()};
 p.querySelectorAll('[data-rotation]').forEach(input=>input.addEventListener('change',()=>{handlerLabel=tx('סיבוב','Rotation');queueMicrotask(()=>{handlerLabel=null});const t=input.value.trim();const n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}changeItem(item=>{const r=normRotation(n);if(r)item.rotation=r;else delete item.rotation})}));
 const objLinkBtn=p.querySelector('#objLinkBtn');if(objLinkBtn)objLinkBtn.onclick=setObjectLink;
 const replaceBtn=p.querySelector('#replaceImageBtn');if(replaceBtn)replaceBtn.onclick=()=>{const obj=current();if(!obj||obj.type!=='image'||selectedIds.size!==1)return;if(isLocked(obj)){refuseLocked();renderInspector();return}const captured={epoch:selEpoch,token:++replaceToken,projectId,slideId:active().id,id:obj.id,src:obj.src,x:obj.x,y:obj.y,w:obj.w,h:obj.h,rotation:obj.rotation,crop:JSON.stringify(obj.crop||null)};const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;input.onchange=()=>{const file=input.files?.[0];input.remove();replaceImageFile(file,captured)};input.oncancel=()=>input.remove();document.body.append(input);input.click()};
 const propBtn=p.querySelector('#imageProportionsBtn');if(propBtn)propBtn.onclick=()=>{const obj=current();if(!obj||obj.type!=='image')return;const pid=projectId,sid=active().id,src0=obj.src,probe=new Image();probe.onload=()=>{const cur=current();if(projectId!==pid||active().id!==sid||!cur||cur.id!==obj.id||cur.src!==src0){toast(tx('התמונה או השקופית השתנו בזמן הטעינה. לא בוצע שינוי, נסו שוב.','The picture or slide changed while it loaded. Nothing was changed, try again.'));return}const c={left:0,right:0,top:0,bottom:0,...(cur.crop||{})};const ratio=(probe.naturalWidth*(1-c.left-c.right))/(probe.naturalHeight*(1-c.top-c.bottom));if(!(ratio>0)||!Number.isFinite(ratio))return;const w=cur.w,h=w/ratio,cx=cur.x+cur.w/2,cy=cur.y+cur.h/2;const rad=((cur.rotation||0)%360)*Math.PI/180,ca=Math.abs(Math.cos(rad)),sa=Math.abs(Math.sin(rad));const hx=(w*ca+h*sa)/2,hy=(w*sa+h*ca)/2;const EPS=1e-6;if(h<1||cx-hx<-EPS||cx+hx>W+EPS||cy-hy<-EPS||cy+hy>H+EPS){toast(tx('אין מקום להתאים ליחס התמונה בלי לשנות רוחב או מיקום. הקטינו את הרוחב או הזיזו את התמונה ונסו שוב.','Not enough room to match the picture proportions without changing the width or position. Reduce the width or move the picture, then try again.'));return}changeItem(it=>{it.y=cy-h/2;it.h=h})};probe.onerror=()=>toast(tx('שגיאה בקריאת תמונה','Unable to read image'));probe.src=obj.src};
 p.querySelectorAll('[data-crop]').forEach(input=>input.addEventListener('change',()=>{const obj=current();if(!obj||obj.type!=='image')return;const next={left:0,right:0,top:0,bottom:0,...(obj.crop||{})};
  const t=input.value.trim();const n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}next[input.dataset.crop]=n/100;
  if(!validCrop(next)){rejectEdit();return}
  changeItem(item=>{if(CROP_SIDES.some(k=>next[k]>0))item.crop=next;else delete item.crop})}));
 p.querySelectorAll('[data-prop]').forEach(input=>{const eventName=input.type==='color'?'input':'change';input.addEventListener(eventName,()=>{const name=input.dataset.prop;const val=input.value;labelFor(name);if(name==='slideTitle'){commit(()=>active().title=safeString(val,120));return}if(name==='slideBackground'){if(isHex(val))commit(()=>active().background=val);return}if(name==='deckSlideSize'){if(val!=='16:9'&&val!=='4:3'){rejectEdit();return}if((val==='4:3')===(doc.slideSize==='4:3'))return;commit(()=>{if(val==='4:3')doc.slideSize='4:3';else delete doc.slideSize;const nw=val==='4:3'?960:1280;for(const sl of doc.slides)for(const o of sl.objects){if(o.x>nw-10)o.x=nw-10;if(o.x+o.w>nw)o.w=Math.max(10,nw-o.x)}applySlideSize()},{label:tx('שינוי יחס מסך','Change slide size')});return}if(name==='deckTalk'){const t=val.trim();if(t===''){commit(()=>{delete doc.talkMinutes});return}const n=Number(t);if(!Number.isInteger(n)||n<1||n>600){rejectEdit();return}commit(()=>{doc.talkMinutes=n});return}if(name==='slideHidden'){if(val!=='shown'&&val!=='hidden'){rejectEdit();return}commit(()=>{if(val==='hidden')active().hidden=true;else delete active().hidden});return}if(name==='slideAdvance'){if(val.trim()===''){commit(()=>{delete active().advanceMs});return}const sec=Number(val);if(!Number.isFinite(sec)){rejectEdit();return}commit(()=>{active().advanceMs=clamp(Math.round(sec*1000),1000,600000)});return}if(name==='slideTransition'){commit(()=>{if(val==='none')delete active().transition;else active().transition=val});return}
if(name==='enterKind'){changeItem(item=>{if(val==='none')delete item.enter;else{const had=!!item.enter,prev=item.enter||{};item.enter={kind:val,delayMs:clamp(Math.round(Number(prev.delayMs)||0),0,5000),durMs:clamp(Math.round(Number(prev.durMs)||600),50,3000)};if(prev.start==='click'||prev.start==='auto')item.enter.start=prev.start;else if(!had)item.enter.start='click'}});return}
if(name==='label'){const t=val.replace(/[\r\n]+/g,' ').slice(0,120);changeItem(item=>{if(!labelable(item))return;if(t.trim()==='')delete item.label;else item.label=t});return}if(name==='labelSize'){const n=Number(val.trim());if(val.trim()===''||!Number.isFinite(n)){rejectEdit();return}const v=clamp(Math.round(n),8,200);changeItem(item=>{if(labelable(item))item.labelSize=v});return}if(name==='bgColor'){if(isHex(val)&&/^#[0-9a-fA-F]{6}$/.test(val))changeItem(item=>{if(item.type==='text')item.bgColor=val.toUpperCase()});return}if(/^inset[TRBL]$/.test(name)){const t=val.trim(),n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}const side=name.slice(5).toLowerCase(),v=clamp(Math.round(n),0,600);changeItem(item=>{if(item.type!=='text')return;const ins=Object.assign({l:0,t:0,r:0,b:0},item.insets||{});ins[side]=v;if(['l','t','r','b'].every(k=>ins[k]===0))delete item.insets;else item.insets=ins});return}if(name==='textShadow'){if(!['none','soft','hard'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(val==='none')delete item.textShadow;else item.textShadow=val});return}if(name==='textOutline'){if(!['none','dark','light'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(val==='none')delete item.textOutline;else item.textOutline=val});return}if(name==='letterSpacing'){const t=val.trim(),n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}const v=clamp(Math.round(n),-5,20);changeItem(item=>{if(item.type!=='text')return;if(v===0)delete item.letterSpacing;else item.letterSpacing=v});return}if(name==='paraSpacing'){const t=val.trim(),n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}const v=clamp(Math.round(n),0,48);changeItem(item=>{if(item.type!=='text')return;if(v===0)delete item.paraSpacing;else{item.paraSpacing=v;if(!item.paragraphs)item.paragraphs=AIStudioRich.fromPlain(item.text||'')}});return}if(name==='textAutofit'){if(!['none','shrink'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(val==='none')delete item.autofit;else item.autofit='shrink'});return}if(name==='textTitle'){if(!['no','yes'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(val==='no')delete item.isTitle;else item.isTitle=true});return}if(name==='textVAlign'){if(!['top','middle','bottom'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(val==='top')delete item.valign;else item.valign=val});return}if(name==='lineSpacing'){const n=Number(val);if(!['1','1.2','1.5','2'].includes(val)||!Number.isFinite(n)){rejectEdit();return}changeItem(item=>{if(item.type!=='text')return;if(n===1.2)delete item.lineSpacing;else item.lineSpacing=n});return}if(name==='gradientDir'){if(!['none','v','h','d'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='shape'||item.shape==='line')return;if(val==='none')delete item.gradient;else item.gradient={to:isHex(item.gradient?.to)?item.gradient.to:'#FFFFFF',dir:val}});return}if(name==='gradientTo'){if(!isHex(val)){rejectEdit();return}changeItem(item=>{if(gradOf(item))item.gradient={to:val,dir:item.gradient.dir}});return}if(name==='objectShadow'){if(!['none','soft','hard','glow'].includes(val)){rejectEdit();return}changeItem(item=>{if(!canShadow(item))return;if(val==='none')delete item.shadow;else item.shadow=val});return}if(name==='shapeFlip'){if(!['none','h','v','hv'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='shape'||!['triangle','arrow'].includes(item.shape))return;if(val.includes('h'))item.flipH=true;else delete item.flipH;if(val.includes('v'))item.flipV=true;else delete item.flipV});return}if(name==='imageFlip'){if(!['none','h','v','hv'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='image')return;if(val.includes('h'))item.flipH=true;else delete item.flipH;if(val.includes('v'))item.flipV=true;else delete item.flipV});return}if(name==='imageFrame'){changeItem(item=>{if(item.type!=='image')return;if(val==='rounded'||val==='ellipse'){item.frame=val;delete item.shadow}else delete item.frame});return}if(name==='imageAlt'){changeItem(item=>{if(item.type!=='image')return;const v=cleanAltText(val);if(v)item.alt=v;else delete item.alt});return}if(name==='exitKind'){changeItem(item=>{if(val==='none')delete item.exit;else{const prev=item.exit||{};item.exit={kind:val,delayMs:clamp(Math.round(Number(prev.delayMs)||0),0,5000),durMs:clamp(Math.round(Number(prev.durMs)||400),50,3000),start:prev.start==='auto'?'auto':'click'}}});return}
if(name==='exitStart'){if(val!=='click'&&val!=='auto'){rejectEdit();return}changeItem(item=>{if(item.exit)item.exit.start=val});return}
if(name==='exitDelay'||name==='exitDur'){const n=Number(val);if(!Number.isFinite(n)){rejectEdit();return}changeItem(item=>{if(!item.exit)return;if(name==='exitDelay')item.exit.delayMs=clamp(Math.round(n),0,5000);else item.exit.durMs=clamp(Math.round(n),50,3000)});return}
if(name==='enterStart'){if(val!=='click'&&val!=='auto'){rejectEdit();return}changeItem(item=>{if(item.enter)item.enter.start=val});return}
if(name==='enterDelay'||name==='enterDur'){const n=Number(val);if(!Number.isFinite(n)){rejectEdit();return}changeItem(item=>{if(!item.enter)return;if(name==='enterDelay')item.enter.delayMs=clamp(Math.round(n),0,5000);else item.enter.durMs=clamp(Math.round(n),50,3000)});return}
if(name==='lineEnds'){if(!['none','start','end','both'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='shape'||item.shape!=='line')return;delete item.arrowStart;delete item.arrowEnd;if(val==='start'||val==='both')item.arrowStart=true;if(val==='end'||val==='both')item.arrowEnd=true});return}if(name==='strokeDash'){if(!['solid','dashed','dotted'].includes(val)){rejectEdit();return}changeItem(item=>{if(item.type!=='shape')return;if(val==='solid')delete item.strokeDash;else item.strokeDash=val});return}if(name==='stroke'){if(isHex(val))changeItem(item=>{item.stroke=val;if(!item.strokeWidth)item.strokeWidth=2});return}
if(name==='strokeWidth'){const t=val.trim(),n=Number(t);if(t===''||!Number.isFinite(n)){rejectEdit();return}const width=clamp(Math.round(n),0,20);changeItem(item=>{if(width===0){delete item.strokeDash;delete item.stroke;delete item.strokeWidth}else{if(!isHex(item.stroke))item.stroke='#E6E5EB';item.strokeWidth=width}});return}
changeItem(item=>{if(['x','y','w','h','fontSize','radius','opacity'].includes(name)){let n=Number(val);if(!Number.isFinite(n))return;const ranges={x:[0,W-10],y:[0,H-10],w:[10,W],h:[10,H],fontSize:[12,120],radius:[0,250],opacity:[0,1]};n=clamp(n,...ranges[name]);item[name]=n;if(name==='fontSize')clearRunStyle(item,'fontSize');if(name==='x')item.w=Math.min(item.w,W-n);if(name==='y')item.h=Math.min(item.h,H-n);if(name==='w')item.w=Math.min(n,W-item.x);if(name==='h')item.h=Math.min(n,H-item.y)}else if(name==='bold'){item.bold=val==='true';clearRunStyle(item,'bold')}else if(name==='text')item.text=safeString(val,8000);else if(name==='color'){if(isHex(val)){item.color=val;clearRunStyle(item,'color')}}else if(['align','dir','shape','fontFamily'].includes(name)){item[name]=val;if(name==='fontFamily')clearRunStyle(item,'fontFamily');if(name==='shape'&&val!=='rect'&&val!=='ellipse')delete item.shadow;if(name==='shape'&&val==='line')delete item.gradient;if(name==='shape'&&val!=='line'){delete item.arrowStart;delete item.arrowEnd}if(name==='align'||name==='dir')for(const para of item.paragraphs||[])delete para[name]}});})});
addEyedroppers(p);p.querySelectorAll('[data-color-text]').forEach(input=>input.addEventListener('change',()=>{const name=input.dataset.colorText;labelFor(name);if(!isHex(input.value))return;if(name==='slideBackground')commit(()=>active().background=input.value);else if(name==='labelColor'){if(/^#[0-9a-fA-F]{6}$/.test(input.value))changeItem(o=>{if(labelable(o))o.labelColor=input.value.toUpperCase()})}else if(name==='bgColor'){if(/^#[0-9a-fA-F]{6}$/.test(input.value))changeItem(o=>{if(o.type==='text')o.bgColor=input.value.toUpperCase()})}else if(name==='gradientTo')changeItem(o=>{if(gradOf(o))o.gradient={to:input.value,dir:o.gradient.dir}});else if(name==='stroke')changeItem(o=>{o.stroke=input.value;if(!o.strokeWidth)o.strokeWidth=2});else changeItem(o=>{o.color=input.value;clearRunStyle(o,'color')})}));
const noBgBtn=p.querySelector('#noBgProp');if(noBgBtn)noBgBtn.addEventListener('click',()=>changeItem(item=>{delete item.bgColor},true,tx('הסרת רקע לתיבה','Remove text box fill')));const noStrokeBtn=p.querySelector('#noStrokeProp');if(noStrokeBtn)noStrokeBtn.addEventListener('click',()=>changeItem(item=>{delete item.stroke;delete item.strokeWidth;delete item.strokeDash},true,tx('הסרת מסגרת','Remove border')));
 p.querySelectorAll('[data-palette]').forEach(btn=>btn.addEventListener('click',()=>commit(()=>active().background=palettes[Number(btn.dataset.palette)].bg,{label:tx('רקע השקופית','Slide background')})));
 {
  const objs=editObjects(),box=document.createElement('div');box.className='property-group layer-list-group';
  const h=document.createElement('div');h.className='property-label';h.textContent=masterMode?tx('אובייקטי מאסטר (מלמעלה למטה)','Master objects (front to back)'):tx('אובייקטים בשקופית (מלמעלה למטה)','Objects on this slide (front to back)');box.append(h);
  const ul=document.createElement('ul');ul.id='layerList';ul.className='layer-list';ul.setAttribute('aria-label',h.textContent);
  const kind={text:tx('טקסט','Text'),shape:tx('צורה','Shape'),image:tx('תמונה','Image')};
  for(let i=objs.length-1;i>=0;i--){const ob=objs[i],li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='layer-row'+(selectedIds.has(ob.id)?' selected':'');b.dataset.layerId=ob.id;
   const nm=ob.type==='text'?String(ob.text||'').replace(/\s+/g,' ').trim().slice(0,28):'';
   const ord=objs.slice(0,i+1).filter(k=>k.type===ob.type).length,same=objs.filter(k=>k.type===ob.type).length;
   const label=(kind[ob.type]||ob.type)+(nm?': '+nm:(same>1?' '+ord:''));
   b.replaceChildren();
   if(ob.type==='shape'&&/^#[0-9a-f]{3,8}$/i.test(String(ob.color||''))){const sw=document.createElement('span');sw.className='layer-swatch';sw.setAttribute('aria-hidden','true');sw.style.background=ob.color;b.append(sw)}
   const t=document.createElement('span');t.className='layer-name';t.dir='auto';t.textContent=label;b.append(t);
   if(isLocked(ob)){const lk=document.createElement('span');lk.className='layer-lock';lk.setAttribute('aria-hidden','true');lk.textContent='\u{1F512} '+tx('נעול','Locked');b.append(lk)}
   b.setAttribute('aria-pressed',String(selectedIds.has(ob.id)));
   b.setAttribute('aria-label',label+', '+tx('מיקום ','position ')+(objs.length-i)+tx(' מתוך ',' of ')+objs.length+(isLocked(ob)?tx(', נעול',', locked'):''));
   b.onclick=()=>{chooseSelection(ob.id);setElementMode();renderCanvas();renderInspector();const nb=[...document.querySelectorAll('#layerList .layer-row')].find(x=>x.dataset.layerId===ob.id);if(nb)nb.focus()};
   li.append(b);ul.append(li)}
  if(!objs.length){const e=document.createElement('p');e.className='property-note';e.textContent=tx('אין אובייקטים בשקופית','No objects on this slide');box.append(e)}else box.append(ul);
  p.append(box);
 }
 p.querySelectorAll('[data-bg]').forEach(el=>{el.style.background=el.dataset.bg});
 for(const [id,all] of [['palCustThis',false],['palCustAll',true]]){const b=p.querySelector('#'+id);if(b)b.onclick=()=>{const bg=p.querySelector('#palCustBg').value,fg=p.querySelector('#palCustFg').value,ac=p.querySelector('#palCustAcc').value,nm=String(p.querySelector('#palCustName').value||'').trim().slice(0,40);if(![bg,fg,ac].every(v=>HEX6.test(v))||!nm){toast(tx('שם וצבעים תקינים נדרשים','A name and valid colors are required'));return}reviewPalette(0,all,{name:nm,bg:bg.toUpperCase(),fg:fg.toUpperCase(),accent:ac.toUpperCase()})}}
 {const b=p.querySelector('#arrReview');if(b)b.onclick=()=>reviewArrange(p.querySelector('#arrKind').value)} {const b=p.querySelector('#arrReviewAll');if(b)b.onclick=()=>reviewArrangeAll(p.querySelector('#arrKind').value)}
 for(const [id,all] of [['palReviewThis',false],['palReviewAll',true]]){const b=p.querySelector('#'+id);if(b)b.onclick=()=>reviewPalette(Number(p.querySelector('#palRecolorPick').value),all)}
 const actions={slideNumbersBtn:()=>{if(slideNumbersOpener)slideNumbersOpener()},shortcutsBtn:()=>openShortcutHelpModal(),faqBtn:()=>openFaqDialog(),fitProp:fitTextBoxHeight,lockProp:toggleLock,copyStyleProp:()=>{paintShortcut(true);renderInspector()},...Object.fromEntries(ROTATE_STEPS.map(([d,,,id])=>[id,()=>rotateSelected(d)])),...Object.fromEntries(ALIGN_SLIDE.map(([d])=>['alignSlide_'+d,()=>alignToSlide(d)])),pasteStyleProp:()=>paintShortcut(false),dupeSlideProp:duplicateSlide,deleteSlideProp:()=>{if(confirm(tx('למחוק את השקופית?','Delete slide?')))removeSlide()},slideUpProp:()=>moveSlide(-1),slideDownProp:()=>moveSlide(1),frontProp:()=>applyLayerOrder({up:true,toEdge:false}),backProp:()=>applyLayerOrder({up:false,toEdge:false}),frontEdgeProp:()=>applyLayerOrder({up:true,toEdge:true}),backEdgeProp:()=>applyLayerOrder({up:false,toEdge:true})};
 for(const [id,fn] of Object.entries(actions)){const btn=p.querySelector('#'+id);if(btn)btn.addEventListener('click',fn)}
}
/* Optional, on-demand visual checks. Nothing is uploaded or silently changed. */
function measuredAudit(engine){
 const measureStage=document.createElement('div');
 measureStage.className='slide-canvas';
 Object.assign(measureStage.style,{
   position:'fixed',left:'-10000px',top:'-10000px',
   width:W+'px',height:H+'px',
   visibility:'hidden',pointerEvents:'none',overflow:'hidden',
   transform:'none',
 });
 measureStage.setAttribute('aria-hidden','true');
 document.body.appendChild(measureStage);
 try {
   return engine.auditDeck(doc,{
     width:W,height:H,
     measureText(object){
       measureStage.replaceChildren();
       const node=stageObject(object,false);
       measureStage.appendChild(node);
       const inner=node.querySelector('.inner-text');
       return inner&&(inner.scrollHeight>inner.clientHeight+2||inner.scrollWidth>inner.clientWidth+2);
     },
   });
 }finally{
   measureStage.remove();
 }
}
function clippedRepairs(engine,repairEngine,report){
 if(!repairEngine||!repairEngine.suggestClipped)return{suggestions:[],refusals:[]};
 const st=document.createElement('div');st.className='slide-canvas';
 Object.assign(st.style,{position:'fixed',left:'-10000px',top:'-10000px',width:W+'px',height:H+'px',visibility:'hidden',pointerEvents:'none',overflow:'hidden',transform:'none'});
 st.setAttribute('aria-hidden','true');document.body.appendChild(st);
 try{
  return repairEngine.suggestClipped(doc,report,engine,o=>{
   st.replaceChildren();const node=stageObject(o,false);st.appendChild(node);const inner=node.querySelector('.inner-text');
   if(!inner)return{clipped:false,wide:false,extra:0};
   const wide=inner.scrollWidth>inner.clientWidth+2,extra=inner.scrollHeight-inner.clientHeight;
   return{clipped:wide||extra>2,wide,extra};
  },{width:W,height:H});
 }finally{st.remove()}
}
let readingOrderFocus=null;
function showQualityReview(){
 const engine=window.AIStudioQuality;
 const repairEngine=window.AIStudioRepair;
 if(!engine){toast(tx('מנוע בדיקת האיכות אינו זמין','Quality audit engine unavailable'));return;}
 const report=measuredAudit(engine);
 const clippedFix=clippedRepairs(engine,repairEngine,report);
 const repairProposals=(repairEngine?repairEngine.suggest(doc,report,engine,{width:W,height:H}):[]).concat(clippedFix.suggestions);
 const clippedRefusals=new Map(clippedFix.refusals.map(r=>[r.slideIndex+'-'+r.objectIndex,r]));
 const repairsById=new Map(repairProposals.map(p=>[p.id,p]));
 const labels={
   'empty-slide':['השקופית ריקה','Slide is empty'],
   'invalid-geometry':['מידות האלמנט אינן תקינות','Invalid object geometry'],
   'outside-slide':['האלמנט מחוץ לגבולות השקופית','Object lies outside the slide'],
   'empty-text':['תיבת טקסט ריקה','Empty text box'],
   'small-text':['טקסט קטן במיוחד','Text may be too small'],
   'clipped-text':['הטקסט נחתך בתיבה','Text is clipped by its box'],
   'measurement-unavailable':['בדיקת מידות הטקסט לא הושלמה','Text measurement unavailable'],
   'low-contrast':['ניגודיות טקסט נמוכה','Low text contrast'],
   'text-overlap':['חפיפה אפשרית בין תיבות טקסט','Potential text-box overlap'],
   'slide-without-text':['השקופית ללא טקסט','Slide contains no text'],
   'image-without-alt':['לתמונה אין טקסט חלופי','Image has no alt text'],
   'slide-without-title':['בשקופית אין תיבת טקסט המסומנת ככותרת','Slide has no text box marked as its title'],
   'dense-copy':['השקופית עמוסה בטקסט','Slide has dense copy'],
   'contrast-unchecked-rotated':['ניגודיות לא נבדקה: הרקע מסובב או חופף באופן לא חד־משמעי. אין תיקון אוטומטי','Contrast not checked: the background behind this text is rotated or overlapping, so it is ambiguous. No automatic repair'],
   'invisible-object':['אובייקט עם שקיפות 0 (לא נראה, ייתכן שמכוון)','Object has opacity 0 (not visible; may be intentional)'],
 };
 const issueName=issue=>{
   const base=labels[issue.code]||[issue.code,issue.code];
   const name=uiLang==='he'?base[0]:base[1];
   if(issue.code==='low-contrast')return name+' ('+issue.detail.ratio+':1)';
   if(issue.code==='small-text')return name+' ('+issue.detail.fontSize+'px)';
   return name;
 };
 const detail=tx(
   'נבדקים טקסט חתוך, ניגודיות על רקע ידוע, צפיפות, חפיפות וחריגה מהשקופית. זו בדיקת עזר בלבד: יש לבדוק גם עובדות, סיפור, זכויות יוצרים, תרשימים ואת התוצאה ב־PowerPoint.',
   'Checks clipped text, contrast on known backgrounds, density, overlaps and off-slide objects. Advisory only: verify facts, story, copyright, charts and actual PowerPoint rendering separately.'
 );
 openModal(tx('בדיקת איכות המצגת','Presentation quality review'),detail,(slot,close)=>{
   const summary=document.createElement('p');
   summary.className='quality-summary';
   summary.setAttribute('role','status');
   summary.textContent=tx('נבדקו ','Checked ')+report.slidesChecked+tx(' שקופיות | ',' slides | ')+
     report.counts.error+tx(' שגיאות | ',' errors | ')+report.counts.warning+
     tx(' אזהרות | ',' warnings | ')+report.counts.advisory+
     tx(' הערות',' advisories');
   slot.appendChild(summary);
   const contrastAll=repairProposals.filter(p=>p.issueCode==='low-contrast'&&p.after&&p.before);
   if(contrastAll.length>=2&&repairEngine.applyBatch){
     const bulk=document.createElement('section');bulk.className='quality-repair quality-bulk';bulk.setAttribute('aria-label',tx('תיקון ניגודיות מרוכז','Bulk contrast repair'));
     const bulkPreview=document.createElement('button');bulkPreview.type='button';bulkPreview.className='modal-secondary bulk-preview';
     bulkPreview.textContent=tx('הצג את כל תיקוני הניגודיות ('+contrastAll.length+')','Preview all contrast repairs ('+contrastAll.length+')');
     bulkPreview.setAttribute('aria-expanded','false');
     const bulkDetail=document.createElement('div');bulkDetail.className='repair-detail bulk-detail';bulkDetail.hidden=true;
     const ul=document.createElement('ul');ul.className='bulk-list';
     for(const p of contrastAll){
       const sl=doc.slides[p.slideIndex],ob=sl?.objects[p.objectIndex],bg=p.previewBackground||sl?.background;
       const li=document.createElement('li');li.className='bulk-row';
       const snip=String(ob?.text||'').replace(/\s+/g,' ').trim();
       const r0=engine.contrast(p.before.color,bg),r1=engine.contrast(p.after.color,bg);
       li.append(document.createTextNode(tx('שקופית ','Slide ')+(p.slideIndex+1)+' · "'+(snip.length>32?snip.slice(0,32)+'…':snip)+'" · '));
       const nums=document.createElement('bdi');nums.dir='ltr';nums.textContent=p.before.color+' → '+p.after.color+' · '+(Math.round(r0*100)/100)+':1 → '+(Math.round(r1*100)/100)+':1';li.append(nums);
       ul.append(li);
     }
     const bulkNote=document.createElement('p');
     bulkNote.textContent=tx('רק צבע הטקסט משתנה באובייקטים שמוצגים. הטקסט, הגדלים, המיקומים וההערות נשארים. פעולה אחת, ואפשר לבטל אותה בבת אחת באמצעות Undo.','Only the text color changes on the objects listed. Text, sizes, positions and notes stay. One action; a single Undo reverts all of it.');
     const bulkApply=document.createElement('button');bulkApply.type='button';bulkApply.className='modal-primary bulk-apply';
     bulkApply.textContent=tx('אשר והחל את כל '+contrastAll.length+' התיקונים','Approve and apply all '+contrastAll.length+' repairs');
     bulkApply.onclick=()=>{
       const locked=contrastAll.some(p=>{const o=doc.slides[p.slideIndex]?.objects[p.objectIndex];return o&&isLocked(o)});
       if(locked){refuseLocked();return}
       if(!contrastAll.every(p=>repairEngine.isCurrent(doc,p))){
         toast(tx('המצגת השתנתה. יש לבדוק שוב לפני תיקון.','Deck changed. Run the review again before applying.'));
         showQualityReview();return;
       }
       let res=null;commit(()=>{res=repairEngine.applyBatch(doc,contrastAll)},{label:tx('תיקון ניגודיות','Fix contrast')});
       showQualityReview();
       toast(res&&res.ok?tx('התיקונים הוחלו ('+res.applied+'). אפשר לבטל באמצעות Undo.','Repairs applied ('+res.applied+'). You can undo them.'):tx('לא הוחל תיקון.','No repair was applied.'));
     };
     bulkDetail.append(ul,bulkNote,bulkApply);
     bulkPreview.onclick=()=>{bulkDetail.hidden=!bulkDetail.hidden;bulkPreview.setAttribute('aria-expanded',String(!bulkDetail.hidden))};
     bulk.append(bulkPreview,bulkDetail);slot.appendChild(bulk);
   }
   const list=document.createElement('div');
   list.className='quality-list';
   if(!report.issues.length){
     const empty=document.createElement('p');
     empty.className='quality-empty';
     empty.textContent=tx('לא נמצאו בעיות לפי הבדיקות האוטומטיות. זו אינה הבטחה לאיכות עיצובית או עובדתית.','No issues detected by automated checks. This does not certify factual or design quality.');
     list.appendChild(empty);
   }
   for(const issue of report.issues){
     const line=document.createElement('button');
     line.className='quality-issue severity-'+issue.severity;
     line.type='button';
     const index=issue.slideIndex;
     const slide=doc.slides[index];
     const prefix=document.createElement('strong');
     prefix.textContent=tx('שקופית ','Slide ')+(index+1)+' · '+(slide?.title||'');
     const label=document.createElement('span');
     label.textContent=issueName(issue);
     const severity=document.createElement('small');
     severity.textContent=issue.severity==='error'?tx('שגיאה','Error'):issue.severity==='warning'?tx('אזהרה','Warning'):tx('לבדיקה','Review');
     const target=issue.objectIndex!==null?slide?.objects[issue.objectIndex]:null;
     const snippet=target&&target.type==='text'?String(target.text||'').replace(/\s+/g,' ').trim():'';
     if(snippet){
       const who=document.createElement('em');
       who.className='quality-object';
       who.textContent='"'+(snippet.length>32?snippet.slice(0,32)+'…':snippet)+'"';
       line.append(prefix,who,label,severity);
     }else line.append(prefix,label,severity);
     line.onclick=()=>{
       slideIndex=index;
       clearSelection();
       if(issue.objectIndex!==null&&slide?.objects[issue.objectIndex]){
         chooseSelection(slide.objects[issue.objectIndex].id);
         setElementMode();
       }else inspectorMode='slide';
       renderAll();
       close();
     };
     list.appendChild(line);
     if(issue.code==='image-without-alt'&&target&&target.type==='image'){
       const altBox=document.createElement('div');altBox.className='quality-alt';
       const altInput=document.createElement('input');altInput.type='text';altInput.maxLength=300;altInput.dir='auto';altInput.className='quality-alt-input';altInput.dataset.qualityAlt=target.id;
       altInput.setAttribute('aria-label',tx('טקסט חלופי לתמונה בשקופית ','Alt text for the picture on slide ')+(index+1));
       altInput.placeholder=tx('תיאור קצר של התמונה','Short description of the picture');
       const altSave=document.createElement('button');altSave.type='button';altSave.className='quality-alt-save';altSave.textContent=tx('שמירת טקסט חלופי','Save alt text');
       const saveAlt=()=>{
         const v=cleanAltText(altInput.value);
         if(!v){toast(tx('יש להזין תיאור לתמונה.','Enter a description for the picture first.'));altInput.focus();return}
         const t=doc.slides[index]?.objects.find(o=>o.id===target.id);
         if(!t||t.type!=='image'){showQualityReview();return}
         if(isLocked(t)){refuseLocked();return}
         commit(()=>{t.alt=v},{label:tx('טקסט חלופי','Alt text')});
         showQualityReview();
         toast(tx('הטקסט החלופי נשמר. אפשר לבטל באמצעות Undo.','Alt text saved. You can undo it.'));
       };
       altSave.onclick=saveAlt;
       altInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveAlt()}});
       altBox.append(altInput,altSave);list.appendChild(altBox);
     }
     const proposal=repairsById.get('repair-'+index+'-'+issue.objectIndex+'-'+issue.code);
     const refusal=issue.code==='clipped-text'&&!proposal?clippedRefusals.get(index+'-'+issue.objectIndex):null;
     const mixedRefusal=issue.code==='low-contrast'&&!proposal&&target&&repairEngine.hasRunColors&&repairEngine.hasRunColors(target);
     if(mixedRefusal){const note=document.createElement('p');note.className='repair-refusal';note.setAttribute('role','note');
       note.textContent=tx('אין תיקון אוטומטי: בטקסט יש צבעים שונים בתוך התיבה. יש לשנות את הצבעים ידנית.','No automatic repair: the text has its own run colors. Change the colors by hand.');list.append(note)}
     if(refusal){
       const why={'rotated':tx('הטקסט מסובב','The text box is rotated'),'outside-slide':tx('התיבה חורגת מהשקופית. יש לתקן קודם את המיקום','The box lies outside the slide. Fix its position first'),'run-font-sizes':tx('בטקסט יש גדלי גופן שונים בתוך התיבה','The text uses its own font sizes inside the box'),'stale-text-mirror':tx('הטקסט הרגיל אינו תואם את העיצוב בתיבה; יש לערוך את התיבה לפני תיקון','The plain text does not match the formatting in the box; edit the box before repair'),'numbered-list-restart':tx('פיצול היה מאפס את מספור הרשימה; יש לפצל ידנית אם זה רצוי','Splitting would restart the list numbering; split by hand if that is wanted'),'no-safe-fit':tx('אין תיקון בטוח שמחזיר את כל הטקסט בלי חפיפה, בלי לצאת מהשקופית ובלי גופן קטן מ־','No safe fix fits all text without new overlap, leaving the slide, or going below ')+(repairEngine.FONT_FLOOR||18)+' px'}[refusal.why]||tx('לא ניתן למדוד בבטחה','Cannot be measured safely');
       const note=document.createElement('p');note.className='repair-refusal';note.setAttribute('role','note');
       note.textContent=tx('אין תיקון אוטומטי: ','No automatic repair: ')+why+tx('. אפשר לקצר את הטקסט או לשנות את התיבה ידנית.','. Shorten the text or resize the box by hand.');
       list.append(note);
     }
     if(proposal){
       const control=document.createElement('div');control.className='quality-repair';
       const preview=document.createElement('button');preview.type='button';
       preview.className='modal-secondary repair-preview';
       preview.textContent=tx('הצג הצעת תיקון','Preview suggested repair');
       const detail=document.createElement('div');detail.className='repair-detail';detail.hidden=true;
       const before=document.createElement('span');
       const isClip=proposal.issueCode==='clipped-text',isGrow=proposal.reason==='grow-box-height',isSplit=proposal.reason==='split-overflow-to-next-slide';
       before.textContent=isClip?(isGrow?tx('גובה התיבה כיום: ','Current box height: ')+proposal.before.h+' px':isSplit?tx('התיבה לא מכילה את כל הטקסט; החלק הנסתר מוצג למטה','The box does not fit all text; the hidden part is shown below'):tx('גודל גופן כיום: ','Current font size: ')+proposal.before.fontSize+' px')
         :proposal.issueCode==='low-contrast'
         ?tx('צבע קודם: ','Previous color: ')+proposal.before.color
         :tx('מיקום קודם: ','Previous position: ')+proposal.before.x+', '+proposal.before.y;
       const after=document.createElement('span');
       after.textContent=isClip?(isGrow?tx('גובה מוצע: ','Suggested box height: ')+proposal.after.h+tx(' px. הטקסט נכנס במלואו. השטח שנוסף פנוי מכל אלמנט אחר ובתוך השקופית.',' px. All text fits. The added area is clear of every other object and inside the slide.'):isSplit?((proposal.newBoxes&&proposal.newBoxes.length>1?tx('הטקסט העודף עובר לתיבות חדשות באותו מקום ב־'+proposal.newBoxes.length+' השקופיות הבאות, שהן פנויות. אף מילה לא נמחקת וכל התיבות נשארות ניתנות לעריכה: ','The overflowing text moves to new boxes at the same spot on the next '+proposal.newBoxes.length+' slides, which are clear. No word is deleted and every box stays editable: '):tx('הטקסט העודף עובר לתיבה חדשה באותו מקום בשקופית הבאה, שהיא פנויה. אף מילה לא נמחקת ושתי התיבות נשארות ניתנות לעריכה: ','The overflowing text moves to a new box at the same spot on the next slide, which is clear. No word is deleted and both boxes stay editable: '))+proposal.newBoxes[0].box.text.slice(0,80)+(proposal.newBoxes[0].box.text.length>80?'…':'')):tx('גודל מוצע: ','Suggested font size: ')+proposal.after.fontSize+tx(' px (לא פחות מ־',' px (never below ')+proposal.floor+tx(' px). הטקסט נכנס במלואו.',' px). All text fits.'))
         :proposal.issueCode==='low-contrast'
         ?tx('צבע מוצע: ','Suggested color: ')+proposal.after.color
         :tx('מיקום מוצע: ','Suggested position: ')+proposal.after.x+', '+proposal.after.y;
       if(proposal.issueCode==='low-contrast'){
         before.style.color=proposal.before.color;
         before.style.background=proposal.previewBackground||slide.background;
         after.style.color=proposal.after.color;
         after.style.background=proposal.previewBackground||slide.background;
         before.className='repair-color-chip';after.className='repair-color-chip';
       }
       const note=document.createElement('p');
       note.textContent=tx('תיקון ידני מבוקר: הטקסט והצורות נשארים ניתנים לעריכה. אפשר לבטל באמצעות Undo.',
         'Explicit, reversible adjustment: editable content is preserved. Undo remains available.');
       const apply=document.createElement('button');apply.type='button';
       apply.className='modal-primary repair-apply';
       apply.textContent=tx('אשר והחל תיקון','Approve and apply repair');
       apply.onclick=()=>{
         if(!repairEngine.isCurrent(doc,proposal)){
           toast(tx('המצגת השתנתה. יש לבדוק שוב לפני תיקון.','Deck changed. Run the review again before applying.'));
           showQualityReview();return;
         }
         const lockedTarget=doc.slides.flatMap(sl=>sl.objects).find(o=>o.id===proposal.objectId);
         if(lockedTarget&&isLocked(lockedTarget)){refuseLocked();return}
         commit(()=>repairEngine.apply(doc,proposal),{label:tx('תיקון איכות','Quality fix')});
         showQualityReview();
         toast(tx('התיקון הוחל. אפשר לבטל באמצעות Undo.','Repair applied. You can undo it.'));
       };
       detail.append(before,after,note,apply);
       preview.onclick=()=>{detail.hidden=!detail.hidden;preview.setAttribute('aria-expanded',String(!detail.hidden));};
       preview.setAttribute('aria-expanded','false');
       control.append(preview,detail);
       list.append(control);
     }
   }
   slot.appendChild(list);
   {
     const roBox=document.createElement('section');roBox.className='quality-reading-order';roBox.setAttribute('aria-label',tx('סדר קריאה','Reading order'));
     const roHead=document.createElement('h3');roHead.textContent=tx('סדר קריאה','Reading order');
     const roNote=document.createElement('p');roNote.className='property-note';
     roNote.textContent=tx('קוראי מסך קוראים אובייקטים לפי סדר השכבות, מהתחתון לעליון. האובייקט הראשון ברשימה נקרא ראשון. הזזה למעלה מקדימה את הקריאה ומשנה את סדר השכבות בפועל.','Screen readers read objects in layer order, bottom first. The first object in the list is read first. Move up reads it earlier and really changes the layer order.');
     roBox.append(roHead,roNote);
     const kindName={text:tx('טקסט','Text'),shape:tx('צורה','Shape'),image:tx('תמונה','Picture')};
     doc.slides.forEach((sl,si)=>{
       if(!sl.objects.length)return;
       const det=document.createElement('details');det.className='reading-order-slide';det.dataset.slide=String(si);
       if(si===slideIndex||(readingOrderFocus&&readingOrderFocus.slide===si))det.open=true;
       const sum=document.createElement('summary');sum.textContent=tx('שקופית ','Slide ')+(si+1)+' · '+(sl.title||'')+' ('+sl.objects.length+')';
       const ol=document.createElement('ol');ol.className='reading-order-list';
       sl.objects.forEach((ob,oi)=>{
         const li=document.createElement('li');li.dataset.objectId=ob.id;
         const txtv=ob.type==='text'?String(ob.text||'').replace(/\s+/g,' ').trim():ob.type==='image'?String(ob.alt||'').trim():'';
         const name=(kindName[ob.type]||ob.type)+(ob.isTitle===true?' ('+tx('כותרת','Title')+')':'')+(txtv?': '+(txtv.length>32?txtv.slice(0,32)+'…':txtv):'');
         const nm=document.createElement('span');nm.className='reading-order-name';nm.dir='auto';nm.textContent=name;
         li.append(nm);
         for(const [dir,glyph,word] of [[-1,'\u25B2',tx('הזז למעלה (נקרא מוקדם יותר)','Move up (read earlier)')],[1,'\u25BC',tx('הזז למטה (נקרא מאוחר יותר)','Move down (read later)')]]){
           const b=document.createElement('button');b.type='button';b.className='reading-order-move';b.dataset.dir=dir<0?'up':'down';b.dataset.objectId=ob.id;
           b.textContent=glyph;b.setAttribute('aria-label',word+': '+name+', '+tx('מיקום ','position ')+(oi+1)+tx(' מתוך ',' of ')+sl.objects.length);
           const t2=oi+dir;
           if(t2<0||t2>=sl.objects.length)b.disabled=true;
           b.onclick=()=>{
             const list2=doc.slides[si]?doc.slides[si].objects:null;const at=list2?list2.findIndex(o=>o.id===ob.id):-1;const to=at+dir;
             if(at<0||to<0||to>=list2.length)return;
             if(isLocked(list2[at])||isLocked(list2[to])){refuseLocked();return}
             commit(()=>{const l=doc.slides[si].objects;[l[at],l[to]]=[l[to],l[at]]},{label:tx('שינוי סדר קריאה','Reading order change')});
             readingOrderFocus={slide:si,id:ob.id,dir:dir<0?'up':'down'};
             showQualityReview();
             a11yAnnounce(tx('מיקום '+(to+1)+' מתוך '+list2.length,'Position '+(to+1)+' of '+list2.length));
           };
           li.append(b);
         }
         ol.append(li);
       });
       det.append(sum,ol);roBox.append(det);
     });
     slot.appendChild(roBox);
     if(readingOrderFocus){
       const f=readingOrderFocus;readingOrderFocus=null;
       const row=roBox.querySelector('details[data-slide="'+f.slide+'"] li[data-object-id="'+CSS.escape(f.id)+'"]');
       const btn=row&&(row.querySelector('button[data-dir="'+f.dir+'"]:not(:disabled)')||row.querySelector('button:not(:disabled)'));
       if(btn)queueMicrotask(()=>{btn.focus()});
     }
   }
   if(report.truncated){
     const warning=document.createElement('p');
     warning.textContent=tx('הדוח הגיע למגבלת פריטים. יש לפצל את המצגת או לבדוק חלקים ממנה.','Report truncated at the issue limit. Audit smaller decks or portions.');
     slot.appendChild(warning);
   }
   const actions=document.createElement('div');
   actions.className='modal-actions';
   const saveReport=document.createElement('button');
   saveReport.className='modal-secondary';
   saveReport.type='button';
   saveReport.textContent=tx('הורד דוח JSON','Download JSON report');
   saveReport.onclick=()=>download(new Blob([JSON.stringify({
     schemaVersion:1,deckTitle:doc.title,generatedAt:new Date().toISOString(),...report,
     suggestedRepairs:repairProposals.map(({expectedSlide,expectedNextSlides,...summary})=>summary)
   },null,2)],{type:'application/json'}),filename()+'-quality-report.json');
   actions.append(saveReport);
   slot.append(actions);
 });
}
let lastRenderedSlide;
function revealSelectedThumb(){
  const direction=document.documentElement.dir;
  if(lastRenderedSlide?.projectId===projectId &&
     lastRenderedSlide.index===slideIndex && lastRenderedSlide.direction===direction) return;
  lastRenderedSlide={projectId,index:slideIndex,direction};

  if(!matchMedia('(max-width: 720px)').matches) return;
  requestAnimationFrame(()=>{
    const selected=$('slideList').querySelector('.slide-item.selected');
    if(!selected || !matchMedia('(max-width: 720px)').matches) return;
    const panel=selected.closest('.slides-panel');
    if(panel.scrollWidth<=panel.clientWidth) return;

    const panelRect=panel.getBoundingClientRect();
    const thumbRect=selected.getBoundingClientRect();
    const left=panelRect.left+panel.clientLeft;
    const right=left+panel.clientWidth;
    if(thumbRect.left<left) panel.scrollLeft+=Math.floor(thumbRect.left-left);
    else if(thumbRect.right>right) panel.scrollLeft+=Math.ceil(thumbRect.right-right);
  });
}
function renderAll(){applySlideSize();if(masterMode&&!(doc.master&&Array.isArray(doc.master.objects)))masterMode=false;if(slideIndex>=doc.slides.length)slideIndex=doc.slides.length-1;$('deckTitle').value=doc.title;renderThumb();renderCanvas();renderInspector();$('undoBtn').disabled=!history.length;$('redoBtn').disabled=!future.length;setLabels();{const g=document.querySelector('[data-i18n="canvasGuide"]');if(g&&W===960)g.textContent=g.textContent.replace('16:9 · 1280 × 720','4:3 · 960 × 720')};syncMasterBtn();revealSelectedThumb()}
function setLabels(){const words=uiLang==='he'?he:en;document.documentElement.lang=uiLang;document.documentElement.dir=uiLang==='he'?'rtl':'ltr';document.querySelectorAll('[data-i18n]').forEach(el=>{const key=el.dataset.i18n;if(words[key])el.textContent=words[key]});$('langBtn').textContent=uiLang==='he'?'EN':'עברית';for(const[id,he_,en_]of[['addTextBtn','הוסף טקסט','Add text'],['addShapeBtn','הוסף צורה','Add shape'],['addImageBtn','הוסף תמונה','Add image'],['duplicateBtn','שכפל אלמנט','Duplicate element'],['deleteBtn','מחק אלמנט','Delete element']]){const b=$(id);b.setAttribute('aria-label',tx(he_,en_));b.title=tx(he_,en_)}for(const[id,he_,en_,both]of[['undoBtn','ביטול פעולה','Undo',1],['redoBtn','ביצוע מחדש','Redo',1],['addSlideMini','הוסף שקופית','Add slide',1],['slideList','רשימת שקופיות','Slide list',2],['deckTitle','שם המצגת','Deck title',2],['slideFrame','שקופית לעריכה','Slide being edited',2],['slideCanvas','אלמנטים בשקופית','Objects on the slide',2]]){const b=$(id);b.setAttribute('aria-label',tx(he_,en_));if(both===1)b.title=tx(he_,en_)}{const ib=$('addIconBtn');if(ib){ib.setAttribute('aria-label',tx('סמלים','Icons'));ib.title=tx('הוספת סמל מספריית הסמלים','Add an icon from the icon library')}}$('importBtn').title=tx('פתיחת קובץ גיבוי (JSON) או ייבוא PDF מהמחשב. נפתח כפרויקט נפרד','Open a backup file (JSON) or import a PDF from this computer. Opens as a separate project');$('saveBtn').title=tx('הורדת קובץ גיבוי (JSON) למחשב. השמירה האוטומטית היא בדפדפן זה בלבד','Download a backup file (JSON) to this computer. Autosave is in this browser only');{const g=$('addGridBtn');g.setAttribute('aria-label',tx('רשת תאים','Cell grid'));g.title=tx('הוסף רשת תאים (תאים נפרדים, לא טבלה אמיתית)','Add a cell grid (separate cells, not a real table)')}$('projectsBtn').textContent=tx('ספריית מצגות','Project library')+(projectCount===null?' (?)':projectCount?' ('+projectCount+')':'');renderSaveChip();{const mb=$('masterBtn');if(mb){mb.setAttribute('aria-label',tx('עריכת אובייקטי מאסטר משותפים לכל השקופיות','Edit master objects shared by all slides'));mb.title=tx('מצב מאסטר: עריכת האובייקטים המשותפים שמופיעים בכל השקופיות','Master mode: edit the shared objects that appear on every slide')}}{const rb=$('rulerBtn');if(rb){rb.textContent=tx('סרגלים','Rulers');rb.title=tx('הצגה או הסתרה של סרגלים (פיקסלים של השקופית)','Show or hide rulers (slide pixels)')}}}
function setZoom(f){zoomFactor=Math.round(clamp(f,.4,1.6)*100)/100;fitStage(false)}
let rulersOn=(()=>{try{return localStorage.getItem('ai-studio-rulers')==='1'}catch{return false}})();
// K158: rulers in slide px (W x H of the deck, 1280 x 720 by default), drawn around the editor stage. Editor-only view preference; nothing is written to the deck, Present or the exports.
function renderRulers(){
 const sc=$('slideScale'),fr=$('slideFrame');if(!sc||!fr)return;
 fr.classList.toggle('rulers-on',rulersOn);
 const btn=$('rulerBtn');if(btn){btn.setAttribute('aria-pressed',rulersOn?'true':'false');btn.textContent=tx('סרגלים','Rulers');btn.title=tx('הצגה או הסתרה של סרגלים (פיקסלים של השקופית)','Show or hide rulers (slide pixels)')}
 let top=$('rulerTop'),left=$('rulerLeft');
 if(!top){top=document.createElement('div');top.id='rulerTop';top.className='ruler ruler-top';top.setAttribute('aria-hidden','true');left=document.createElement('div');left.id='rulerLeft';left.className='ruler ruler-left';left.setAttribute('aria-hidden','true');sc.append(top,left)}
 top.hidden=left.hidden=!rulersOn;if(!rulersOn)return;
 const step=stageScale*20>=6?20:stageScale*50>=6?50:100;
 const build=(el,len,vertical)=>{el.style[vertical?'height':'width']=(len*stageScale)+'px';let h='';for(let v=0;v<=len;v+=step){const major=v%100===0,pos=(v*stageScale).toFixed(1);h+='<i'+(major?' class="major"':'')+' style="'+(vertical?'top':'left')+':'+pos+'px"></i>';if(major&&(!vertical||v>0)&&v<len)h+='<b style="'+(vertical?'top':'left')+':'+pos+'px">'+v+'</b>'}h+='<em style="'+(vertical?'top':'left')+':-9px"></em>';el.innerHTML=h};
 build(top,W,false);build(left,H,true);
}
function setRulers(on){rulersOn=!!on;try{localStorage.setItem('ai-studio-rulers',rulersOn?'1':'0')}catch{}fitStage(false)}
function moveRulerMark(e){if(!rulersOn)return;const t=$('rulerTop'),l=$('rulerLeft');if(!t||!l)return;const r=$('slideScale').getBoundingClientRect();const x=(e.clientX-r.left),y=(e.clientY-r.top);const mt=t.querySelector('em'),ml=l.querySelector('em');if(mt)mt.style.left=Math.max(0,Math.min(W*stageScale,x))+'px';if(ml)ml.style.top=Math.max(0,Math.min(H*stageScale,y))+'px'}
function fitStage(resetUser=false){applySlideSize();if(resetUser)zoomFactor=1;const frame=$('slideFrame');const rect=frame.getBoundingClientRect();if(!rect.width||!rect.height)return;const optimal=Math.min((rect.width-12)/W,(rect.height-12)/H);stageScale=optimal*zoomFactor;const scaleEl=$('slideScale');scaleEl.style.width=(W*stageScale)+'px';scaleEl.style.height=(H*stageScale)+'px';$('slideCanvas').style.transform=`scale(${stageScale})`;$('zoomLabel').textContent=Math.round(zoomFactor*100)+'%';renderRulers()}
function startMarquee(ev){
 const canvas=ev.currentTarget;
 if(ev.target!==canvas||ev.button!==0||inlineEdit||drag||cancelMarquee||$('modalRoot').childElementCount)return;
 const {pointerId,clientX,clientY}=ev;
 const canvasRect=canvas.getBoundingClientRect();
 const scale=stageScale;
 const oldIds=new Set(selectedIds),oldId=selectedId;
 const {normalizeRect,intersectsRotated,toStagePoint}=selectionGeometry;
 const start=toStagePoint(clientX,clientY,canvasRect,scale);
 const rectangle=document.createElement('div');
 rectangle.className='marquee';
 rectangle.setAttribute('aria-hidden','true');
 const pastThreshold=event=>Math.hypot(event.clientX-clientX,event.clientY-clientY)>=4;
 const bounds=event=>normalizeRect(start,toStagePoint(event.clientX,event.clientY,canvasRect,scale));

 function move(event){
   if(event.pointerId!==pointerId)return;
   if(!pastThreshold(event)){rectangle.remove();return;}
   const {x,y,w,h}=bounds(event);
   Object.assign(rectangle.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
   if(!rectangle.parentNode)canvas.appendChild(rectangle);
 }
 function cleanup(){
   cancelMarquee=null;
   rectangle.remove();
   window.removeEventListener('pointermove',move,true);
   window.removeEventListener('pointerup',finish,true);
   window.removeEventListener('pointercancel',cancelPointer,true);
   window.removeEventListener('blur',cleanup);
   window.removeEventListener('keydown',escape,true);
   canvas.removeEventListener('lostpointercapture',cancelPointer);
   if(canvas.hasPointerCapture?.(pointerId))canvas.releasePointerCapture(pointerId);
 }
 function cancelPointer(event){
   if(event.pointerId===pointerId)cleanup();
 }
 function escape(event){
   if(event.key!=='Escape')return;
   event.preventDefault();
   event.stopPropagation();
   cleanup();
 }
 function finish(event){
   if(event.pointerId!==pointerId)return;
   cleanup();
   if(!pastThreshold(event)){selectNothing();return;}
   const box=bounds(event);
   selEpoch++;selectedIds=event.shiftKey?oldIds:new Set();
   selectedId=event.shiftKey?oldId:null;
   for(const object of editObjects()){
     if(intersectsRotated(box,object,object.rotation)&&!selectedIds.has(object.id)){
       selEpoch++;selectedIds.add(object.id);
       selectedId=object.id;
     }
   }
   for(const id of [...selectedIds])for(const m of groupIdsOf(id))selectedIds.add(m);
   setElementMode();
   renderAll();
 }

 cancelMarquee=cleanup;
 window.addEventListener('pointermove',move,true);
 window.addEventListener('pointerup',finish,true);
 window.addEventListener('pointercancel',cancelPointer,true);
 window.addEventListener('blur',cleanup);
 window.addEventListener('keydown',escape,true);
 canvas.addEventListener('lostpointercapture',cancelPointer);
 try{canvas.setPointerCapture?.(pointerId);}catch{}
}
function cycleCanvasSelection(event){
 if(event.ctrlKey||event.metaKey||event.altKey||$('modalRoot').childElementCount)return;
 const canvas=$('slideCanvas'),focus=document.activeElement;
 const element=focus?.closest('.slide-element');
 if(focus!==canvas&&element?.parentElement!==canvas)return;
 const objects=editObjects();
 const index=focus===canvas?(event.shiftKey?objects.length:-1):objects.findIndex(object=>(masterMode?'m:':'')+object.id===element.dataset.itemId);
 const next=objects[index+(event.shiftKey?-1:1)];
 if(!next){
   if(element&&event.shiftKey){
     // Let native Shift+Tab skip the canvas entry stop before restoring it.
     canvas.tabIndex=-1;
     setTimeout(()=>{canvas.tabIndex=0;},0);
   }
   return;
 }
 event.preventDefault();
 chooseSelection(next.id);
 setElementMode();
 renderAll();
 canvas.querySelector(`[data-item-id="${CSS.escape(next.id)}"]`)?.focus({preventScroll:true});
}
let lastClick=null;
function startDrag(ev,id,kind){
 if(ev.button!==0||inlineEdit||cancelMarquee)return;
 const object=editObjects().find(o=>o.id===id);
 if(!object)return;
 ev.preventDefault();
 ev.stopPropagation();
 if(kind==='move'&&(ev.shiftKey||ev.ctrlKey||ev.metaKey)){
   lastClick=null;
   toggleSelection(id);
   setElementMode();
   renderAll();
   // The click re-renders the canvas; focus the new node so the keys that follow act on the object, not the rail.
   // preventScroll: a canvas press must not scroll the stage (PowerPoint parity; the user aims at what they see).
   $('slideCanvas')?.querySelector('[data-item-id="'+(masterMode?'m:':'')+id+'"]')?.focus({preventScroll:true});
   return;
 }
 // The first press selects and re-renders the canvas, so the browser never reports a dblclick on the replaced element: treat a second plain press within 500 ms (the Windows default double-click time; the OS setting is not read) of a stationary release on the same text element as the double-click.
 if(kind==='move'){
   if(lastClick&&lastClick.id===id&&performance.now()-lastClick.t<500&&object.type==='text'){lastClick=null;editInline(id);return}
   lastClick=null;
   const x0=ev.clientX,y0=ev.clientY;
   const release=up=>{window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);lastClick=up.type==='pointerup'&&Math.hypot(up.clientX-x0,up.clientY-y0)<4?{id,t:performance.now()}:null};
   window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
 }
 if(!selectedIds.has(id))chooseSelection(id);
 setElementMode();
 if(kind==='resize'&&selectedIds.size!==1)return;
 // Update the selection surface before observing geometry.
 renderCanvas();
 renderInspector();
 // The press re-renders the canvas: move keyboard focus to the newly created element. Otherwise focus stays
 // on the slide rail and the next keystrokes (arrows, Shift+arrows, Delete) hit slide commands instead of the
 // selected object. PowerPoint behaves the same way: clicking an object focuses it.
 // preventScroll: a canvas press must not scroll the stage.
 $('slideCanvas')?.querySelector('[data-item-id="'+(masterMode?'m:':'')+id+'"]')?.focus({preventScroll:true});
 const chosen=selectedObjects();
 if(lockedIn(chosen)){if(kind==='move'&&!window.__lockToastShown){}return}   // locked: the press still selects, but nothing can start moving or resizing
 const originals=chosen.map(o=>({id:o.id,x:o.x,y:o.y,w:o.w,h:o.h}));
 const groupBox=layout.bounds(originals);
 drag={
   kind,id,startX:ev.clientX,startY:ev.clientY,
   originals,groupBox,before:snap(),
 };
 window.addEventListener('pointermove',dragMove);
 window.addEventListener('pointerup',dragEnd,{once:true});
 window.addEventListener('pointercancel',dragEnd,{once:true});
}
function dragMove(ev){
 if(!drag)return;
 const dx=Math.round((ev.clientX-drag.startX)/stageScale);
 const dy=Math.round((ev.clientY-drag.startY)/stageScale);
 const movingIds=new Set(drag.originals.map(o=>o.id));
 const others=editObjects().filter(o=>!movingIds.has(o.id));
 let vertical=null,horizontal=null;
 if(drag.kind==='move'){
   const proposed={
     ...drag.groupBox,
     x:drag.groupBox.x+dx,
     y:drag.groupBox.y+dy,
   };
   const snapped=ev.altKey
     ? layout.snapMove(proposed,[],{width:W,height:H},-1)
     : layout.snapMove(proposed,others,{width:W,height:H});
   const shiftX=snapped.x-drag.groupBox.x,shiftY=snapped.y-drag.groupBox.y;
   for(const item of drag.originals){
     const object=editObjects().find(o=>o.id===item.id);
     if(!object)continue;
     object.x=item.x+shiftX;
     object.y=item.y+shiftY;
   }
   vertical=snapped.vertical;horizontal=snapped.horizontal;
 }else{
   const first=drag.originals[0];
   const object=editObjects().find(o=>o.id===first.id);
   if(!object)return;
   const proposed={...first,w:first.w+dx,h:first.h+dy};
   if(ev.shiftKey&&first.w>0&&first.h>0){
     // Shift keeps the width to height ratio from the press (like PowerPoint's corner handle); the larger of the two pulls wins, the canvas edge and the 10 px minimum bound it, and edge snapping is skipped.
     const sMax=Math.min((W-first.x)/first.w,(H-first.y)/first.h),sMin=Math.min(sMax,Math.max(10/first.w,10/first.h));
     const s=clamp(Math.max(proposed.w/first.w,proposed.h/first.h),sMin,sMax);
     object.w=Math.round(first.w*s);object.h=Math.round(first.h*s);
     vertical=null;horizontal=null;
   }else{
   const snapped=ev.altKey
     ? layout.snapResize(proposed,[],{width:W,height:H},-1)
     : layout.snapResize(proposed,others,{width:W,height:H});
   object.w=snapped.w;object.h=snapped.h;
   vertical=snapped.vertical;horizontal=snapped.horizontal;
   }
 }
 for(const id of movingIds){
   const object=editObjects().find(o=>o.id===id);
   const element=[...$('slideCanvas').children].find(el=>el.dataset.itemId===(masterMode?'m:':'')+id);
   if(object&&element){
     Object.assign(element.style,{
       left:object.x+'px',top:object.y+'px',
       width:object.w+'px',height:object.h+'px',
     });
   }
 }
 updateGuides(vertical,horizontal);
}
function dragEnd(){
 window.removeEventListener('pointermove',dragMove);
 window.removeEventListener('pointerup',dragEnd);
 window.removeEventListener('pointercancel',dragEnd);
 if(!drag)return;
 updateGuides(null,null);
 if(snap()!==drag.before){
   history.push({s:drag.before,l:drag.kind==='resize'?tx('שינוי גודל אלמנט','Resize object'):tx('הזזת אלמנט','Move object')});
   if(history.length>80)history.shift();
   future=[];
   scheduleSave();
   const o=editObjects().find(x=>x.id===drag.id);
   if(o){
     if(drag.kind==='move'&&drag.originals.length>1)a11yAnnounce(tx(drag.originals.length+' אלמנטים הוזזו',drag.originals.length+' objects moved'));
     else if(drag.kind==='resize')a11yAnnounce(tx('גודל '+Math.round(o.w)+' על '+Math.round(o.h),'Size '+Math.round(o.w)+' by '+Math.round(o.h)));
     else a11yAnnounce(a11yPos(o));
   }
 }
 const pressedId=drag.id;
 drag=null;
 renderAll();
 // renderAll replaces the canvas nodes: put focus back on the pressed object so the keys that follow
 // (arrows, Shift+arrows, Delete) still act on it. PowerPoint behaves the same way after a click.
 if(pressedId&&selectedIds.has(pressedId))$('slideCanvas')?.querySelector('[data-item-id="'+(masterMode?'m:':'')+pressedId+'"]')?.focus({preventScroll:true});
}
// ---- Rich text: model-driven editing. The paragraphs/runs model is the only source of truth. The contenteditable surface is
// a view: every input is intercepted in `beforeinput`, applied to the model, and the surface is repainted from it. Text
// composition (IME) is the one exception, because the browser must own the DOM while a composition is open; it is
// reconciled into the model once, atomically, at its end (one undo step). Unknown input types are cancelled, never guessed.
const RICH_SIZES=[14,18,24,32,40,48,60,72,96];
const RICH_SWATCHES=['#1A2943','#FFFFFF','#D32F2F','#F57C00','#2E7D32','#1565C0','#6A1B9A','#000000'];
function editInline(id){const o=editObjects().find(x=>x.id===id);if(!o||o.type!=='text')return;if(isLocked(o)){chooseSelection(id);renderAll();refuseLocked();return}chooseSelection(id);renderCanvas();const el=$('slideCanvas').querySelector(`[data-item-id="${masterMode?'m:':''}${id}"]`);if(!el)return;
 const R=AIStudioRich,defs=richDefaults(o);el.classList.add('editing');el.querySelector('.inner-text')?.remove();
 const area=document.createElement('div');area.className='inline-editor rich-editor';area.contentEditable='true';area.spellcheck=true;area.setAttribute('role','textbox');area.setAttribute('aria-multiline','true');area.dir=defs.dir;
 Object.assign(area.style,{color:o.color,fontSize:o.fontSize+'px',fontWeight:o.bold?'750':'450',fontFamily:defs.fontFamily,lineHeight:String(lineSp(o))});if(vAlignOf(o))area.style.cssText+=';'+vAlignCss(vAlignOf(o));if(paraGap(o))area.style.setProperty('--para-gap',paraGap(o)+'px');if(o.insets)area.style.padding=o.insets.t+'px '+o.insets.r+'px '+o.insets.b+'px '+o.insets.l+'px';
 let paras=R.clone(o.paragraphs||R.fromPlain(o.text));const startJSON=JSON.stringify(paras);const hadRich=!!o.paragraphs;
 let undo=[],redo=[],composing=false,compStart=null,pending=null,pendingAt=null,done=false,bar=null;
 const total=()=>R.length(paras);
 const getSel=()=>{const s=getSelection();if(!s||!s.rangeCount||!s.anchorNode||!area.contains(s.anchorNode)||!area.contains(s.focusNode))return null;const a=R.domToOffset(area,paras,s.anchorNode,s.anchorOffset),f=R.domToOffset(area,paras,s.focusNode,s.focusOffset);return{start:Math.min(a,f),end:Math.max(a,f)}};
 const setSel=(a,b=a)=>{const s=getSelection(),p1=R.offsetToDom(area,paras,a),p2=R.offsetToDom(area,paras,b);s.setBaseAndExtent(p1.node,p1.offset,p2.node,p2.offset)};
 const paint=sel=>{R.render(area,paras,defs);if(sel)setSel(sel.start,sel.end);syncBar()};
 const current=()=>getSel()||{start:total(),end:total()};
 const insertStyle=()=>{const sel=getSel();if(!sel||sel.start!==sel.end)return pending||undefined;if(pendingAt!==null&&sel.start!==pendingAt)return undefined;return pending||undefined};
 const guardPendingAt=()=>{if(pendingAt===null)return;const sel=getSel();if(!sel||sel.start!==pendingAt||sel.end!==pendingAt){pendingAt=null;pending=null}};
 const change=(next,caret,before)=>{const sel=before||current();if(JSON.stringify(next)===JSON.stringify(paras)){paint(caret!==undefined?{start:caret,end:caret}:sel);return}undo.push({paras,sel});if(undo.length>200)undo.shift();redo=[];paras=next;pending=null;pendingAt=null;paint(caret!==undefined?{start:caret,end:caret}:sel)};
 const travel=(from,to)=>{if(!from.length)return;const step=from.pop();to.push({paras,sel:current()});paras=step.paras;pending=null;pendingAt=null;paint(step.sel)};
 const word=(text,i,dir)=>{if(dir<0){while(i>0&&/\s/.test(text[i-1]))i--;while(i>0&&!/\s/.test(text[i-1]))i--}else{while(i<text.length&&/\s/.test(text[i]))i++;while(i<text.length&&!/\s/.test(text[i]))i++}return i};
 const del=(start,end,text,kind)=>{if(start!==end)return[start,end];const back=kind.includes('Backward');if(kind.startsWith('deleteWord'))return back?[word(text,start,-1),start]:[start,word(text,start,1)];if(kind.startsWith('deleteSoftLine')||kind.startsWith('deleteHardLine'))return back?[text.lastIndexOf('\n',start-1)+1,start]:[start,(()=>{const n=text.indexOf('\n',start);return n<0?text.length:n})()];
  if(back){const n=start>1&&/[\uDC00-\uDFFF]/.test(text[start-1])&&/[\uD800-\uDBFF]/.test(text[start-2])?2:1;return[Math.max(0,start-n),start]}const n=/[\uD800-\uDBFF]/.test(text[start]||'')?2:1;return[start,Math.min(text.length,start+n)]};
 const format=patch=>{const sel=current();if(sel.start===sel.end){pending={...(pending||{}),...patch};syncBar();return}change(R.applyStyle(paras,sel.start,sel.end,patch),undefined,sel);area.focus()};
 const toggle=key=>{const sel=current();const cur=sel.start===sel.end?{...R.styleAcross(paras,sel.start,sel.end,defs),...(pending||{})}:R.styleAcross(paras,sel.start,sel.end,defs);format({[key]:cur[key]!==true})};
 const stepSize=dir=>{const sel=current();const cur=Number(R.styleAcross(paras,sel.start,sel.end,defs).fontSize)||defs.fontSize;const list=RICH_SIZES;const next=dir>0?list.find(n=>n>cur)||list[list.length-1]:[...list].reverse().find(n=>n<cur)||list[0];format({fontSize:next})};
 const para=patch=>{const sel=current();change(R.applyPara(paras,sel.start,sel.end,patch),undefined,sel);area.focus()};
 const touched=sel=>paras.slice(R.locate(paras,sel.start).p,R.locate(paras,sel.end).p+1);
 const toggleList=list=>para({list:touched(current()).every(p=>p.list===list)?null:list});
 const indent=(delta,sel=current())=>{change(R.indentList(paras,sel.start,sel.end,delta),undefined,sel);area.focus()};
 area.addEventListener('beforeinput',e=>{if(composing||e.isComposing)return;e.preventDefault();const sel=getSel();if(!sel)return;const t=e.inputType,text=R.docText(paras);let {start,end}=sel;
  const put=(s,en,str,style)=>change(R.replaceRange(paras,s,en,str,style),s+String(str).length,sel);
  if(t==='insertText'||t==='insertReplacementText'){const d=e.data??e.dataTransfer?.getData('text/plain')??'';if(d)put(start,end,d,insertStyle())}
  else if(t==='insertParagraph'){const next=R.enter(paras,start,end);change(next.paras,next.caret,sel)}
  else if(t==='insertLineBreak')put(start,end,R.SOFT);
  else if(t==='insertFromPaste'||t==='insertFromPasteAsQuotation'){const html=e.dataTransfer?.getData('text/html');const plain=e.dataTransfer?.getData('text/plain')??'';let pasted=null;if(html)pasted=R.fromHtml(html,document);
   if(pasted&&pasted.some(p=>p.runs.length||p.list)){const next=R.insertRich(paras,start,end,pasted);change(next,Math.min(start+R.length(pasted),R.length(next)),sel)}else if(plain)put(start,end,plain)}
  else if(t.startsWith('delete')){
   const unlisted=t==='deleteContentBackward'&&R.backspaceList(paras,start,end);
   if(unlisted){change(unlisted,start,sel);return}
   const [a,b]=del(start,end,text,t);
   if(a!==b){const keep=R.caretStyle(paras,a);const tb=pending;change(R.replaceRange(paras,a,b,''),a,sel);if(keep&&Object.keys(keep).length){const loc=R.locate(paras,a);if(paras[loc.p]&&!paras[loc.p].runs.length){pending={...keep,...(tb||{})};pendingAt=a}}}
  }
  else if(t==='historyUndo')travel(undo,redo);else if(t==='historyRedo')travel(redo,undo)});
 area.addEventListener('compositionstart',()=>{composing=true;const sel=current();compStart={paras:R.clone(paras),sel,style:R.compCaptureStyle(paras,sel.start,sel.end,pending,pendingAt)}});
 area.addEventListener('compositionend',()=>{if(!composing)return;composing=false;const s=getSelection();const caret=s&&s.anchorNode&&area.contains(s.anchorNode)?R.domTextOffset(area,s.anchorNode,s.anchorOffset):null;const before=compStart;compStart=null;let next=R.syncText(before.paras,R.readDomText(area));
  if(before.sel.start===before.sel.end&&before.style)next=R.compInsertStyleAfterSync(before.paras,next,before.sel.start,before.style);
  if(JSON.stringify(next)!==JSON.stringify(before.paras)){undo.push({paras:before.paras,sel:before.sel});if(undo.length>200)undo.shift();redo=[]}paras=next;pending=null;pendingAt=null;paint(caret===null?null:{start:Math.min(caret,total()),end:Math.min(caret,total())})});
 area.addEventListener('drop',e=>e.preventDefault());
 area.addEventListener('pointerdown',e=>e.stopPropagation());
 area.addEventListener('keyup',()=>{guardPendingAt();syncBar()});area.addEventListener('mouseup',()=>{guardPendingAt();syncBar()});
 const finalize=save=>{if(done)return;done=true;bar?.remove();const changed=save&&JSON.stringify(paras)!==startJSON;
  if(changed)commit(()=>{if(!hadRich&&isPlainModel(paras)){o.text=R.plainText(paras)}else{o.paragraphs=paras}},{label:tx('עריכת טקסט','Edit text')});/* the text mirror is rebuilt from the runs by commit() */else renderCanvas();inlineEdit=null};
 area.addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
  if(e.key==='Escape'){e.stopPropagation();finalize(false);return}
  if(mod&&e.key==='Enter'){e.preventDefault();finalize(true);return}
  if(composing||e.isComposing)return;
  if(e.key==='Backspace'&&!mod&&!e.altKey&&!e.shiftKey){
   const sel=getSel(),unlisted=sel&&R.backspaceList(paras,sel.start,sel.end);
   if(unlisted){e.preventDefault();change(unlisted,sel.start,sel);return}
  }
  if(e.key==='Tab'&&!mod&&!e.altKey){
   const sel=getSel();
   if(sel&&sel.start===sel.end&&touched(sel)[0].list){e.preventDefault();indent(e.shiftKey?-1:1,sel);return}
  }
  if(mod&&!e.altKey&&['b','i','u'].includes(k)){e.preventDefault();toggle({b:'bold',i:'italic',u:'underline'}[k]);return}
  if(mod&&!e.altKey&&!e.shiftKey&&k==='k'){e.preventDefault();bLink.click();return}   // K154: Ctrl+K opens the link prompt, same as the toolbar button
  if(mod&&k==='z'){e.preventDefault();e.shiftKey?travel(redo,undo):travel(undo,redo);return}
  if(mod&&k==='y'){e.preventDefault();travel(redo,undo)}});
 area.addEventListener('blur',()=>{if(!composing)finalize(true)});
 // Formatting bar: buttons never take focus, so the selection and the editor stay put.
 bar=document.createElement('div');bar.className='rich-bar';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label',tx('עיצוב טקסט','Text formatting'));
 const btn=(label,title,fn,cls='')=>{const b=document.createElement('button');b.type='button';b.className='rich-btn '+cls;b.innerHTML=label;b.title=title;b.setAttribute('aria-label',title);b.addEventListener('mousedown',ev=>ev.preventDefault());b.addEventListener('pointerdown',ev=>ev.stopPropagation());b.addEventListener('click',fn);bar.appendChild(b);return b};
 const bB=btn('<b>B</b>',tx('מודגש','Bold'),()=>toggle('bold'));const bI=btn('<i>I</i>',tx('נטוי','Italic'),()=>toggle('italic'));const bU=btn('<u>U</u>',tx('קו תחתון','Underline'),()=>toggle('underline'));const bS=btn('<s>S</s>',tx('קו חוצה','Strikethrough'),()=>toggle('strike'));
 // K153: run link on the selected text (prompt; empty clears). https or #slide:N only; the text itself is unchanged.
 const bLink=btn('🔗',tx('קישור (Ctrl+K)','Link (Ctrl+K)'),()=>{const sel=current();if(sel.start===sel.end){toast(tx('בחרו טקסט כדי להוסיף קישור','Select text to add a link'));area.focus();return}const st=R.styleAcross(paras,sel.start,sel.end,defs);const cur=typeof st.link==='string'&&st.link!=='mixed'?st.link:'';const v=window.prompt(tx('כתובת https או #slide:מספר (ריק מנקה)','https address or #slide:number (empty clears)'),cur);if(v===null){area.focus();return}const t=String(v).trim();if(t===''){format({link:null});return}if(!R.isLink(t)){toast(tx('הקישור לא נשמר: רק כתובות https או #slide:מספר','Link not saved: only https addresses or #slide:number'));area.focus();return}format({link:t})});bLink.dir='ltr';
 // K128: run highlight, one preset yellow; a second click removes it.
 const HL='#FFEB3B';
 const bH=btn('<span style="background:'+HL+';padding:0 2px">A</span>',tx('הדגשת טקסט','Text highlight'),()=>{const sel=current();const cur=sel.start===sel.end?{...R.styleAcross(paras,sel.start,sel.end,defs),...(pending||{})}:R.styleAcross(paras,sel.start,sel.end,defs);format({highlight:cur.highlight?null:HL})});
 // K130: run superscript/subscript, one baseline value per run; a second click on the active one removes it.
 const setBaseline=(v)=>{const sel=current();const cur=sel.start===sel.end?{...R.styleAcross(paras,sel.start,sel.end,defs),...(pending||{})}:R.styleAcross(paras,sel.start,sel.end,defs);format({baseline:cur.baseline===v?null:v})};
 const bSup=btn('x²',tx('כתב עילי','Superscript'),()=>setBaseline('super'));
 const bSub=btn('x₂',tx('כתב תחתי','Subscript'),()=>setBaseline('sub'));
 // K131: Change Case, a one-shot rewrite of the selected characters (UPPER, lower, Title cycle). Needs a selection; Hebrew has no case and is unchanged.
 const bCase=btn('Aa',tx('שינוי רישיות','Change case'),()=>{const sel=current();if(sel.start===sel.end)return;change(R.changeCase(paras,sel.start,sel.end),undefined,sel);area.focus()});bCase.dir='ltr';
 const bBullet=btn('•☰',tx('רשימת תבליטים','Bullet list'),()=>toggleList('bullet'));
 const bNumber=btn('1.☰',tx('רשימה ממוספרת','Numbered list'),()=>toggleList('number'));
 bBullet.dir=bNumber.dir='ltr';
 // K135: marker style cycle for the touched list paragraphs (disc/circle/square/dash, 1./a./i.). Needs a list paragraph; no change otherwise.
 const bListStyle=btn('◦a.',tx('סגנון רשימה','List style'),()=>{const sel=current();const r=R.cycleListStyle(paras,sel.start,sel.end);if(r)change(r,undefined,sel);area.focus()});bListStyle.dir='ltr';
 // K140: start number for the first numbered paragraph the selection touches (prompt; empty or 1 clears it).
 const bListStart=btn('N.☰',tx('מספר התחלה','Start number'),()=>{const sel=current();const hit=touched(sel).find(p=>p.list==='number');const cur=hit&&hit.listStart?String(hit.listStart):'1';const v=window.prompt(tx('מספר התחלה (2 עד 999, 1 לניקוי)','Start number (2 to 999, 1 clears)'),cur);if(v===null){area.focus();return}const n=Number(String(v).trim());const r=R.setListStart(paras,sel.start,sel.end,Number.isInteger(n)?n:1);if(r)change(r,undefined,sel);area.focus()});bListStart.dir='ltr';
 const bDecrease=btn(tx('⇥','⇤'),tx('הקטנת הזחה','Decrease indent'),()=>indent(-1),'rich-indent');
 const bIncrease=btn(tx('⇤','⇥'),tx('הגדלת הזחה','Increase indent'),()=>indent(1),'rich-indent');
 btn('A−',tx('הקטן גופן','Smaller'),()=>stepSize(-1));btn('A+',tx('הגדל גופן','Larger'),()=>stepSize(1));
 RICH_SWATCHES.forEach(c=>{const b=btn('',tx('צבע ','Color ')+c,()=>format({color:c}),'rich-swatch');b.style.background=c});
 btn('⇤',tx('יישור לשמאל','Align left'),()=>para({align:'left'}));btn('↔',tx('מרכז','Center'),()=>para({align:'center'}));btn('⇥',tx('יישור לימין','Align right'),()=>para({align:'right'}));
 btn('RTL',tx('כיוון מימין לשמאל','Right to left'),()=>para({dir:'rtl'}));btn('LTR',tx('כיוון משמאל לימין','Left to right'),()=>para({dir:'ltr'}));
 const syncBar=()=>{
  if(!bar)return;
  const sel=current(),st={...R.styleAcross(paras,sel.start,sel.end,defs),...(sel.start===sel.end?(pending||{}):{})};
  const selected=touched(sel);
  [[bB,st.bold],[bI,st.italic],[bU,st.underline],[bS,st.strike],[bBullet,selected.every(p=>p.list==='bullet')],[bNumber,selected.every(p=>p.list==='number')]]
   .forEach(([b,v])=>b.setAttribute('aria-pressed',String(v===true)));
  bH.setAttribute('aria-pressed',String(!!st.highlight&&st.highlight!=='mixed'));
  bLink.setAttribute('aria-pressed',String(typeof st.link==='string'&&st.link!=='mixed'));
  bSup.setAttribute('aria-pressed',String(st.baseline==='super'));
  bSub.setAttribute('aria-pressed',String(st.baseline==='sub'));
  bListStyle.disabled=!selected.some(p=>p.list);
  bListStart.disabled=!selected.some(p=>p.list==='number');
  bDecrease.disabled=!selected.some(p=>p.list&&R.levelOf(p)>0);
  bIncrease.disabled=!selected.some(p=>p.list&&R.levelOf(p)<R.MAX_LEVEL);
 };
 const place=()=>{const r=el.getBoundingClientRect(),height=bar.offsetHeight+8;bar.style.left=Math.max(8,Math.min(innerWidth-bar.offsetWidth-8,r.left))+'px';bar.style.top=(r.top>height+8?r.top-height:r.bottom+8)+'px'};
 document.body.appendChild(bar);place();
 el.appendChild(area);inlineEdit={area,id,old:o.text};paint();area.focus();setSel(total());syncBar()}
function selectNothing(){if(inlineEdit)return;clearSelection();if(inspectorMode!=='comments')inspectorMode='slide';renderAll()}
// Contain scaling has no natural-size cap. Require one fresh selection and block crop, inline editing and dialogs.
function replaceImageFile(file,captured){if(!file)return;if(file.size>4*1024*1024){toast(tx('בחר תמונה עד 4MB','Select an image under 4MB'));return}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){toast(tx('נדרש PNG, JPG או WEBP','Image must be PNG, JPG or WEBP'));return}const stale=()=>{toast(tx('התמונה לא הוחלפה: האובייקט או הפרויקט השתנו בזמן הטעינה','The picture was not replaced: the selection or project changed while it loaded.'))};const reader=new FileReader();reader.onload=()=>{if(typeof reader.result!=='string'){toast(tx('שגיאה בקריאת תמונה','Unable to read image'));return}const src=reader.result,probe=new Image();probe.onload=()=>{const slide=active(),cur=slide?.objects.find(item=>item.id===captured.id);if(captured.token!==replaceToken||captured.epoch!==selEpoch||heldState||inlineEdit||$('modalRoot').childElementCount||projectId!==captured.projectId||slide?.id!==captured.slideId||selectedIds.size!==1||selectedId!==captured.id||!cur||cur.src!==captured.src||cur.x!==captured.x||cur.y!==captured.y||cur.w!==captured.w||cur.h!==captured.h||cur.rotation!==captured.rotation||JSON.stringify(cur.crop||null)!==captured.crop){stale();return}if(isLocked(cur)){refuseLocked();return}if(!fitImageBox(probe.naturalWidth,probe.naturalHeight)){toast(tx('התמונה צרה מדי להוספה בלי עיוות','This picture is too narrow to add without distorting it'));return}const k=Math.min(captured.w/probe.naturalWidth,captured.h/probe.naturalHeight),box=scaleImageBox({w:probe.naturalWidth,h:probe.naturalHeight},k);if(box.w<1||box.h<1){toast(tx('התמונה צרה מדי להוספה בלי עיוות','This picture is too narrow to add without distorting it'));return}const cx=captured.x+captured.w/2,cy=captured.y+captured.h/2;changeItem(item=>{item.src=src;item.w=box.w;item.h=box.h;item.x=cx-box.w/2;item.y=cy-box.h/2;delete item.crop})};probe.onerror=()=>toast(tx('שגיאה בקריאת תמונה','Unable to read image'));probe.src=src};reader.onerror=()=>toast(tx('שגיאה בקריאת תמונה','Unable to read image'));reader.readAsDataURL(file)}
function saveImageFile(file){if(!file)return;if(file.size>4*1024*1024){toast(tx('בחר תמונה עד 4MB','Select an image under 4MB'));return}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){toast(tx('נדרש PNG, JPG או WEBP','Image must be PNG, JPG or WEBP'));return}const pid=projectId,sid=active().id;const reader=new FileReader();reader.onload=()=>{const src=reader.result;const probe=new Image();probe.onload=()=>{if(projectId!==pid||active().id!==sid){toast(tx('התמונה לא נוספה: הפרויקט או השקופית השתנו בזמן הטעינה. נסו שוב.','The picture was not added: the project or slide changed while it loaded. Try again.'));return}if(!fitImageBox(probe.naturalWidth,probe.naturalHeight)){toast(tx('התמונה צרה מדי להוספה בלי עיוות','This picture is too narrow to add without distorting it'));return}addItem('image',src,{w:probe.naturalWidth,h:probe.naturalHeight})};probe.onerror=()=>toast(tx('שגיאה בקריאת תמונה','Unable to read image'));probe.src=src};reader.onerror=()=>toast(tx('שגיאה בקריאת תמונה','Unable to read image'));reader.readAsDataURL(file)}
function openJSON(file){ // returns a promise: 'done' | 'refused' (kept, retry later) | 'failed:<why>' | 'paused-pdf' handled by the drain
  return new Promise(resolve=>{
  if(!file){resolve('done');return}
  if(/\.pdf$/i.test(file.name||'')||file.type==='application/pdf'){openPdfImport(file,(r,orphan)=>{if(orphan)lastCreatedOrphan=orphan;resolve(r)});return}
  if(file.size>12*1024*1024){toast(tx('קובץ הפרויקט גדול מדי','Project file too large'));resolve('failed:'+tx('גדול מדי','too large'));return;}
  const reader=new FileReader();
  reader.onload=async()=>{
    let parsed;
    try{parsed=JSON.parse(reader.result)}catch(error){toast(tx('שגיאה בקובץ: זה לא קובץ JSON תקין. לא בוצע שינוי','File error: this is not a valid JSON file. Nothing was changed'));resolve('failed:'+tx('JSON לא תקין','invalid JSON'));return}
    try{
      const incoming=loadImport(parsed);
      if(!incoming){resolve('failed:'+tx('בוטל על ידי המשתמש','cancelled by you'));return}
      if(await createNewProject(incoming)){toast(tx('המצגת יובאה כפרויקט נפרד','Deck imported as a separate project'));resolve('done')}
      else resolve('refused');
    }catch(error){toast(tx('שגיאה בקובץ: ','File error: ')+error.message);resolve('failed:'+error.message);}
  };
  reader.onerror=()=>{toast(tx('קריאת הקובץ נכשלה','File read failed'));resolve('failed:'+tx('קריאה נכשלה','read failed'))};
  reader.readAsText(file);
  });
 }

// PDF import (D4). Staged: nothing changes until the user applies; apply opens a NEW project. Parsing is in a real worker (pdf-import.js).
function openPdfImport(file,onSettle){
 let settled=false;const settle=(r,o)=>{if(settled)return;settled=true;if(onSettle)onSettle(r,o)};
 if(heldState||inlineEdit){settle('refused');return}
 if(!window.AIStudioPdfImport){toast(tx('ייבוא PDF לא זמין בגרסה הזו','PDF import is not available in this version'));settle('failed:'+tx('לא זמין','unavailable'));return}
 const errText=code=>({badpages:tx('בחירת העמודים לא תקינה או חורגת ממספר העמודים בקובץ. לא בוצע שינוי','The page selection is invalid or beyond the number of pages in the file. Nothing was changed'),toobig:tx('הקובץ גדול מ־20MB. לא בוצע שינוי','The file is larger than 20 MB. Nothing was changed'),empty:tx('אין בקובץ עמודים לייבוא. לא בוצע שינוי','The file has no pages to import. Nothing was changed'),notpdf:tx('זה לא קובץ PDF תקין. לא בוצע שינוי','This is not a valid PDF file. Nothing was changed'),encrypted:tx('ה־PDF מוגן בסיסמה ולא נפתח. הסירו את ההגנה ונסו שוב. לא בוצע שינוי','The PDF is password protected and was not opened. Remove the protection and try again. Nothing was changed'),timeout:tx('הקריאה ארכה יותר מ־30 שניות ונעצרה. לא בוצע שינוי','Reading took longer than 30 seconds and was stopped. Nothing was changed'),noworker:tx('הדפדפן לא מאפשר הרצה מבודדת לקריאת PDF, לכן הייבוא נעצר. לא בוצע שינוי','This browser cannot run the isolated reader for PDFs, so the import was stopped. Nothing was changed'),invalid:tx('לא ניתן לקרוא את ה־PDF (קובץ פגום או לא נתמך). לא בוצע שינוי','The PDF could not be read (damaged or unsupported). Nothing was changed')}[code]||tx('הייבוא נכשל. לא בוצע שינוי','Import failed. Nothing was changed'));
 let job=null,staged=null,applying=false,closedWhileApplying=false;
 openModal(tx('ייבוא PDF','Import PDF'),tx('הקובץ נקרא רק במחשב הזה ולא נשלח לשום מקום. המצגת הנוכחית לא משתנה: התוצאה נפתחת כפרויקט חדש רק אחרי אישור.','The file is read only on this computer and sent nowhere. Your current deck does not change: the result opens as a new project only after you confirm.'),(slot,close)=>{
  const info=document.createElement('p');info.textContent=file.name+' ('+Math.max(1,Math.round(file.size/1024))+' KB)';info.style.unicodeBidi='plaintext';
  const modes=document.createElement('fieldset');
  const lg=document.createElement('legend');lg.textContent=tx('איך לייבא','How to import');modes.append(lg);
  const mk=(v,label,desc,checked)=>{const l=document.createElement('label');l.style.display='block';const r=document.createElement('input');r.type='radio';r.name='pdfMode';r.value=v;r.checked=checked;l.append(r,' ',label);const d=document.createElement('div');d.textContent=desc;d.style.cssText='font-size:13px;opacity:.8;margin:0 24px 8px';modes.append(l,d);return r};
  const rText=mk('text',tx('טקסט ניתן לעריכה','Editable text'),tx('כל שורת טקסט הופכת לתיבת טקסט. תמונות וציורים בקובץ לא מיובאים. גופנים וצבעים לא נקראים: Arial ושחור.','Each line of text becomes a text box. Images and drawings in the file are not imported. Fonts and colors are not read: Arial and black are used.'),true);
  const rPic=mk('picture',tx('תמונת עמוד','Page pictures'),tx('כל עמוד הופך לתמונה שנראית כמו ה־PDF. אי אפשר לערוך את הטקסט והוא לא ניתן לחיפוש.','Each page becomes a picture that looks like the PDF. The text cannot be edited or searched.'),false);
  const pl=document.createElement('label');pl.style.display='block';pl.textContent=tx('עמודים לייבוא (לא חובה, למשל 2-5,8). ריק = העמודים הראשונים, עד '+AIStudioPdfImport.limits.pages+' עמודים. מעבר לכך העמודים לא יובאו ויוצג דוח.','Pages to import (optional, for example 2-5,8). Empty = the first pages, up to '+AIStudioPdfImport.limits.pages+'. Anything beyond that is not imported and is listed in the report.')+' ';
  const pin=document.createElement('input');pin.id='pdfImportPages';pin.type='text';pin.dir='ltr';pin.placeholder='2-5,8';pin.style.cssText='display:block;width:100%;padding:8px;margin-top:4px;box-sizing:border-box';pl.append(pin);
  const status=document.createElement('div');status.id='pdfImportStatus';status.setAttribute('role','status');status.style.margin='8px 0';
  const list=document.createElement('ul');list.id='pdfImportReport';
  const acts=document.createElement('div');acts.className='modal-actions';
  const go=document.createElement('button');go.id='pdfImportStart';go.type='button';go.className='modal-primary';go.textContent=tx('קרא את הקובץ','Read the file');
  const stop=document.createElement('button');stop.id='pdfImportCancel';stop.type='button';stop.textContent=tx('ביטול','Cancel');
  const apply=document.createElement('button');apply.id='pdfImportApply';apply.type='button';apply.className='modal-primary';apply.textContent=tx('צור פרויקט חדש','Create new project');apply.hidden=true;
  acts.append(go,apply,stop);slot.append(info,modes,pl,status,list,acts);
  const watch=new MutationObserver(()=>{if(!slot.isConnected){watch.disconnect();if(applying){closedWhileApplying=true;return} /* X, backdrop, Escape or replacement while Apply is in flight: custody stays with the running create until it completes */ if(job){job.cancel('closed');job=null}staged=null;settle('refused')}});watch.observe($('modalRoot'),{childList:true,subtree:true});
  const busy=on=>{go.disabled=on;rText.disabled=on;rPic.disabled=on;pin.disabled=on};
  stop.onclick=()=>{if(applying)return;if(job){job.cancel('cancel');job=null}settle('cancelled');close()};
  go.onclick=()=>{
   list.replaceChildren();apply.hidden=true;staged=null;busy(true);status.textContent=tx('קורא…','Reading…');
   const mode=rPic.checked?'picture':'text';
   job=AIStudioPdfImport.start(file,{mode,pagesSpec:pin.value,pageWord:tx('עמוד','Page'),onProgress:p=>{status.textContent=tx('קורא עמוד '+p.page+' מתוך '+p.total+'…','Reading page '+p.page+' of '+p.total+'…')}});
   const mine=job;
   mine.promise.then(res=>{
    if(job!==mine||!slot.isConnected)return;job=null;staged=res;busy(false);
    const r=res.report;const add=t=>{const li=document.createElement('li');li.textContent=t;list.append(li)};
    status.textContent=tx('הקריאה הסתיימה. עדיין לא נוצר פרויקט.','Reading finished. No project has been created yet.');
    add(tx('עמודים שיובאו: '+r.pagesImported+' מתוך '+r.pagesTotal+(r.pagesSelected?' (נבחרו '+r.pagesSelected+')':''),'Pages imported: '+r.pagesImported+' of '+r.pagesTotal+(r.pagesSelected?' (you selected '+r.pagesSelected+')':'')));
    if(r.pagesTruncated&&r.omittedPages&&r.omittedPages.length)add(tx('העמודים שלא יובאו: '+r.omittedPages.join(', ')+(r.pagesTruncated>r.omittedPages.length?' ועוד':''),'Pages not imported: '+r.omittedPages.join(', ')+(r.pagesTruncated>r.omittedPages.length?' and more':'')));
    if(r.pagesTruncated)add(tx(r.pagesTruncated+' עמודים לא יובאו (המגבלה: '+AIStudioPdfImport.limits.pages+' עמודים או גודל התמונות).',r.pagesTruncated+' pages were not imported (limit: '+AIStudioPdfImport.limits.pages+' pages or picture size).'));
    if(r.mode==='text'){
     add(tx(r.textLines+' שורות טקסט הפכו לתיבות טקסט ניתנות לעריכה. גופנים, צבעים והדגשות לא נקראו: Arial ושחור.',r.textLines+' text lines became editable text boxes. Fonts, colors and bold were not read: Arial and black are used.'));
     if(r.pagesWithImages)add(tx('תמונות ב־'+r.pagesWithImages+' עמודים לא יובאו.','Images on '+r.pagesWithImages+' pages were not imported.'));
     if(r.pagesWithDrawings)add(tx('ציורים וקווים ב־'+r.pagesWithDrawings+' עמודים לא יובאו.','Drawings and lines on '+r.pagesWithDrawings+' pages were not imported.'));
     if(r.emptyPages)add(tx(r.emptyPages+' עמודים בלי טקסט ניתן לקריאה יצרו שקופיות ריקות. ייבוא כתמונת עמוד ישמור אותם.',r.emptyPages+' pages with no readable text became blank slides. Importing as page pictures keeps them.'));
     if(r.rtlLines)add(tx(r.rtlLines+' שורות בעברית או ערבית נבנו לפי מיקום. בדקו את סדר המילים והמספרים.',r.rtlLines+' Hebrew or Arabic lines were rebuilt from position. Check word and number order.'));
     if(r.truncatedLines||r.truncatedItems)add(tx('חלק מהטקסט בעמודים צפופים נחתך כדי לעמוד במגבלות.','Some text on very dense pages was cut to stay within limits.'));
    }else{
     add(tx('העמודים הם תמונות: אי אפשר לערוך את הטקסט והוא לא ניתן לחיפוש.','Pages are pictures: the text cannot be edited or searched.'));
     if(r.imagesTooLarge)add(tx('לפחות '+r.imagesTooLarge+' תמונות גדולות מ־4 מגה־פיקסל לא מוצגות בעמודים (מגבלת פענוח).','At least '+r.imagesTooLarge+' images larger than 4 megapixels are NOT shown in the page pictures (decode limit).'));
     if(r.fontsSubstituted)add(tx(r.fontsSubstituted+' גופנים לא מוטמעים ב־PDF הוחלפו בגופן אחר, ולכן המראה עשוי להיות שונה.',r.fontsSubstituted+' fonts not embedded in the PDF were replaced by another font, so the look may differ.'));
     add(tx('התמונה עלולה להיות חלקית: תמונות סרוקות בקודקים מסוימים (JBIG2, JPEG 2000) וגופנים חסרים לא תמיד מוצגים. השוו למקור.','A page picture can be incomplete: scanned-image codecs (JBIG2, JPEG 2000) and missing fonts are not always drawn. Compare with the original.'));
    }
    add(tx('קישורים, טפסים, סקריפטים והערות בתוך ה־PDF לא מיובאים ולא מופעלים.','Links, forms, scripts and annotations inside the PDF are not imported and are never run.'));
    apply.hidden=false;apply.focus();
   },err=>{
    if(job!==mine)return;job=null;busy(false);
    if(err&&err.code==='cancelled')return;
    status.textContent=errText(err&&err.code);
   });
  };
  apply.onclick=async()=>{
   if(!staged||applying||heldState)return;applying=true;
   try{const incoming=loadImport(staged.deck);if(incoming&&await createNewProject(incoming)){const r=staged.report;staged=null;settle('done');close();toast(tx('ה־PDF יובא כפרויקט חדש ('+r.pagesImported+' שקופיות). בדקו את התוצאה מול הקובץ המקורי.','The PDF was imported as a new project ('+r.pagesImported+' slides). Check it against the original file.'))}}
   catch(e){toast(tx('שגיאה בייבוא: ','Import error: ')+e.message)}
   finally{applying=false;if(!settled&&(lastCreatedOrphan||closedWhileApplying)){const o=lastCreatedOrphan;lastCreatedOrphan=null;staged=null;settle('refused',o||undefined);close()}}
  };
  go.focus();
 });
}
 async function exportPPTX(){if(heldState||exportsBlockedForLossy())return;const button=$('exportBtn');if(!await exportPreflight(doc.slides.map((_,i)=>i),'pptx'))return;if(heldState||exportsBlockedForLossy())return;dismissToast();
  // Skipped content is never silent: tell the user first and let them stop the export.
  const skipped=PSPptxExport.skippedItems(doc);
  if(skipped.length&&!window.confirm(tx('חלק מהאובייקטים לא נתמכים ב-PPTX ולא ייכללו בקובץ ('+skipped.length+'): '+skipped.slice(0,5).map(x=>'שקף '+x.slide+' ('+x.type+')').join(', ')+'. המצגת שלך נשארת ללא שינוי. לייצא בכל זאת?','Some objects cannot be exported to PPTX and would be left out ('+skipped.length+'): '+skipped.slice(0,5).map(x=>'slide '+x.slide+' ('+x.type+')').join(', ')+'. Your presentation stays unchanged. Export anyway?')))return;
  const numbering=PSPptxExport.interruptedNumbering(doc);
  if(numbering.restarts&&!window.confirm(tx('סיכון למספור ב-PPTX: '+numbering.restarts+' התחלות מחדש של מספור באותה רמה אחרי פסקה רגילה בתוך '+numbering.textBoxes+' תיבות טקסט. בבדיקה ב-LibreOffice המספור המשיך במקום להתחיל מחדש. מציגים אחרים לא נבדקו. המצגת שלך נשארת ללא שינוי. אישור: לייצא בכל זאת. ביטול: לעצור.','PPTX numbering risk after plain paragraphs. Same-level numbered restarts: '+numbering.restarts+'. Text boxes: '+numbering.textBoxes+'. In a LibreOffice test, numbering continued instead of restarting. Other viewers have not been verified. Your presentation stays unchanged. OK: export anyway. Cancel: stop.')))return;
  // Motion disclosure, separate from skipped objects above: the objects and slides DO export,
  // but declarative motion never reaches PPTX. Say so before exporting. Canva-specific warnings live
  // in the dedicated Canva export entry, which always shows the full assessment.
  const motionLosses=PSPptxExport.motionLosses?PSPptxExport.motionLosses(doc):[];
  if(motionLosses.length){
   if(!window.confirm(tx('הקובץ ייצא בלי '+motionLosses.length+' אפקטי תנועה (כניסות/מעברים): '+motionLosses.slice(0,5).map(x=>'שקף '+x.slide+' ('+x.type+')').join(', ')+'. האובייקטים עצמם נכללים; רק התנועה לא נשמרת ב-PPTX. האנימציות פועלות בייצוא HTML. המצגת שלך נשארת ללא שינוי. לייצא בכל זאת?','The file will export without '+motionLosses.length+' motion effects (entrances/transitions): '+motionLosses.slice(0,5).map(x=>'slide '+x.slide+' ('+x.type+')').join(', ')+'. The objects themselves are included; only the motion is left out of PPTX. Animations play in the HTML export. Your presentation stays unchanged. Export anyway?')))return;
  }
  button.disabled=true;const old=button.innerHTML;button.textContent=tx('מייצא…','Exporting…');
  try{const bytes=await PSPptxExport.exportDeck(doc);download(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),filename()+'.pptx');toast(tx('המצגת יוצאה ל־PPTX. אפשר לערוך טקסט וצורות.','PPTX exported with editable text and shapes.')+(skipped.length?tx(' פריטים שלא נכללו: '+skipped.length,' Items left out: '+skipped.length):''))}catch(e){showExportError(e)}finally{button.disabled=false;button.innerHTML=old}}
// Self-contained offline HTML export (AIStudioHtmlExport): the browser "code" output with declarative motion.
// Motion disclosure travels with the success toast so nobody mistakes a static PPTX for the animated file.
// The HTML page holds only the visible slides, so a '#slide:N' link (document numbering) is rewritten to the page numbering; a link to a hidden slide is dropped from the copy that is exported.
function renumberLinks(shownIdx){
 const slides=JSON.parse(JSON.stringify(shownIdx.map(i=>doc.slides[i])));
 const fix=v=>{const m=/^#slide:([1-9][0-9]{0,3})$/.exec(v);if(!m)return v;const pos=shownIdx.indexOf(Number(m[1])-1);return pos<0?null:'#slide:'+(pos+1)};
 for(const sl of slides)for(const o of sl.objects||[]){
  if(typeof o.link==='string'){const v=fix(o.link);if(v===null)delete o.link;else o.link=v}
  for(const para of o.paragraphs||[])for(const run of para.runs||[])if(typeof run.link==='string'){const v=fix(run.link);if(v===null)delete run.link;else run.link=v}
 }
 return slides;
}
async function exportHTML(){if(heldState||exportsBlockedForLossy())return;const shownIdx=doc.slides.map((_,i)=>i).filter(i=>doc.slides[i].hidden!==true);if(!shownIdx.length){allHiddenToast();return}if(!await exportPreflight(shownIdx,'html'))return;if(heldState||exportsBlockedForLossy())return;dismissToast();
 try{
  const out=AIStudioHtmlExport.build(shownIdx.length===doc.slides.length?doc:{...doc,slides:renumberLinks(shownIdx)},{lang:uiLang});
  download(new Blob([out.html],{type:'text/html'}),filename()+'.html');
  const motion=out.report.animatedObjects+out.report.transitions;
  toast(tx('המצגת יוצאה לקובץ HTML עצמאי שרץ בדפדפן בלי אינטרנט.','The deck was exported to a self-contained HTML file that runs offline in the browser.')+(motion?tx(' האנימציות פועלות בקובץ ה-HTML בלבד; ייצוא PPTX לא כולל אנימציות.',' Animations play in the HTML file only; PPTX export does not include them.'):''));
 }catch(e){showExportError(e)}}

// Canva-target export: opts into PSPptxExport's 'canva' target and ALWAYS shows the full assessment
// (motion, unverified features, fonts, skipped items) before exporting, independent of motion presence.
// Canva imports PPTX as a static edit target: these facts are the user's to weigh every time.
async function exportCanva(){if(heldState||exportsBlockedForLossy())return;const button=$('canvaBtn');if(!await exportPreflight(doc.slides.map((_,i)=>i),'canva'))return;if(heldState||exportsBlockedForLossy())return;dismissToast();
 const a=PSPptxExport.canvaAssessment(doc);
 const lines=[tx('ייצוא ל-Canva: הקובץ נפתח ב-Canva כמצגת סטטית לעריכה.','Export to Canva: the file opens in Canva as a static, editable deck.')];
 if(a.motion.length)lines.push(tx(a.motion.length+' אפקטי תנועה לא יעברו: Canva אינה מייבאת אנימציות או מעברים מ-PPTX כלל.',a.motion.length+' motion effects will not carry over: Canva does not import PPTX animations or transitions at all.'));
 if(a.unverified.length)lines.push(tx('המאפיינים הבאים נכתבים לקובץ אך עדיין לא אומתו בייבוא Canva בפועל: ','These features are written to the file but not yet verified through the actual Canva import: ')+a.unverified.slice(0,6).map(f=>f.feature+' ('+tx('שקף','slide')+' '+f.slides.slice(0,4).join(', ')+')').join('; ')+'.');
 if(a.fonts.length)lines.push(tx('גופנים בקובץ: '+a.fonts.join(', ')+'. Canva מתאימה גופנים במיטב היכולת ועשויה להחליף אותם.','Fonts in the file: '+a.fonts.join(', ')+'. Canva matches fonts best-effort and may substitute them.'));
 if(a.skipped.length)lines.push(tx('פריטים שלא נכללים בקובץ בכלל: '+a.skipped.length+'. המקור העריך נשאר כאן.','Items not included in the file at all: '+a.skipped.length+'. The editable source stays here.'));
 if(!window.confirm(lines.join('\n')+'\n'+tx('המצגת שלך נשארת ללא שינוי. לייצא ל-Canva?','Your presentation stays unchanged. Export for Canva?')))return;
 button.disabled=true;const old=button.innerHTML;button.textContent=tx('מייצא…','Exporting…');
 try{const bytes=await PSPptxExport.exportDeck(doc,{target:'canva'});download(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),filename()+'-canva.pptx');toast(tx('המצגת יוצאה לקובץ PPTX להעלאה ל-Canva.','The deck was exported to a PPTX file for upload to Canva.'))}catch(e){showExportError(e)}finally{button.disabled=false;button.innerHTML=old}}

// Plain-text wrap for PNG, approximating the editor's CSS (pre-wrap, break-word): breaks at spaces, after a hyphen, and inside a word wider than the box, never inside a grapheme cluster (needs Intl.Segmenter; without it an oversize segment is kept whole and clipped by the box). Leading and repeated spaces are kept; one space is dropped where a line wraps. Not a full CSS whitespace implementation.
let segCache=null,segCtor=null;const graphemes=t=>{const C=typeof Intl!=='undefined'?Intl.Segmenter:undefined;if(!C)return null;/* no Segmenter: callers keep the segment whole rather than guess */if(C!==segCtor){segCtor=C;segCache=new C(undefined,{granularity:'grapheme'})}return Array.from(segCache.segment(t),x=>x.segment)};
function wrapText(ctx,s,maxWidth){const lines=[];const w=t=>ctx.measureText(t).width;for(const paragraph of String(s).split('\n')){let buf='';const pieces=[];paragraph.split(' ').forEach((word,wi)=>{const segs=word.match(/[^-]*-+|[^-]+/g)||[''];segs.forEach((seg,si)=>pieces.push({t:seg,sp:wi>0&&si===0}))});
 for(const pc of pieces){let seg=pc.t;const join=pc.sp?' ':'';if(w(buf+join+seg)<=maxWidth||(!buf&&!join&&!seg)){buf+=join+seg;continue}if(buf){lines.push(buf);buf=''}
  while(w(seg)>maxWidth){const g=graphemes(seg);if(!g||g.length<2)break;/* without Intl.Segmenter an oversize segment stays whole and the box clip applies; never split inside a cluster */let k=g.length-1;while(k>1&&w(g.slice(0,k).join(''))>maxWidth)k--;lines.push(g.slice(0,k).join(''));seg=g.slice(k).join('')}buf=seg}
 lines.push(buf)}return lines}
// Rich text for PNG: the same runs the editor shows, laid out by the browser inside an SVG foreignObject and drawn onto the canvas.
// Returns false when the browser cannot do that (the caller then draws the plain mirror text and says so).
async function drawRichText(ctx,o){try{
 const host=document.createElement('div');host.setAttribute('xmlns','http://www.w3.org/1999/xhtml');
 Object.assign(host.style,{width:o.w+'px',height:o.h+'px',overflow:'hidden',color:o.color,fontSize:o.fontSize+'px',fontWeight:o.bold?'750':'450',fontFamily:o.fontFamily||'Arial',lineHeight:String(lineSp(o)),letterSpacing:letterSp(o)?letterSp(o)+'px':'',textShadow:tshOf(o)?TEXT_SHADOW_CSS[o.textShadow]:'',webkitTextStroke:toutOf(o)?TEXT_OUTLINE_CSS[o.textOutline]:'',paintOrder:toutOf(o)?'stroke fill':'',whiteSpace:'pre-wrap',wordBreak:'break-word',direction:(o.dir&&o.dir!=='auto'?o.dir:doc.locale.startsWith('he')?'rtl':'ltr')});
 AIStudioRich.render(host,o.paragraphs,richDefaults(o));host.querySelectorAll('.rt-p').forEach(p=>{p.style.whiteSpace='pre-wrap';p.style.minHeight='1.2em'});
 if(host.querySelector('[data-marker]')){const style=document.createElement('style');style.textContent=AIStudioRich.MARKER_CSS;host.append(style)}
 const xml=new XMLSerializer().serializeToString(host);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${o.w}" height="${o.h}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
 const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();
 ctx.drawImage(img,o.x,o.y,o.w,o.h);return true}catch{richPngFallback=true;return false}}
let richPngFallback=false;
// Read-only measure of text boxes that hold more text than their fixed box shows (editor/PDF layout). Nothing is resized.
function clippedTextRecords(indices,fmt){const m=document.createElement('div');m.className='slide-canvas';m.style.cssText='position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none';document.body.append(m);const out=[];try{for(const i of indices){const sl=doc.slides[i];if(!sl)continue;m.replaceChildren(...sl.objects.map(o=>stageObject(o,false)));for(const el of m.querySelectorAll('.slide-element.text')){const n=el.querySelector('.inner-text');const o=sl.objects.find(x=>x.id===el.dataset.itemId);let overfull=false;/* K134: the HTML file shrinks autofit boxes itself down to the 0.4 floor, so for it only a box still over-full AT the floor is reported. Measured with vertical alignment neutralized (same blind spot as K133-BOTTOM). */if(fmt==='html'&&o&&o.autofit==='shrink'){if(n){const jc=n.style.justifyContent;n.style.justifyContent='flex-start';n.style.zoom='0.4';overfull=n.scrollHeight>n.clientHeight+1;n.style.zoom='';n.style.justifyContent=jc}}else{const tol=Math.max(1,0.15*((o&&o.fontSize)||16));/* heuristic: ignore overflow under 15% of the box font size (stock line-box leading). This can miss a partly clipped last line or descenders under that size, and rich runs with a larger size than the box size; a whole lost wrapped line is reported in the demonstrated case only */overfull=!!n&&(n.scrollHeight>n.clientHeight+tol||n.scrollWidth>n.clientWidth+1)}if(overfull){const t=String((o&&o.text)||n.textContent||'').replace(/\s+/g,' ').trim();out.push({slide:i+1,id:el.dataset.itemId,snippet:t.length>40?t.slice(0,40)+'…':t})}}}}finally{m.remove()}return out}
// Central preflight for every PNG/PDF route. Resolves true to continue. Warning only: text, boxes and layout stay untouched.
async function exportPreflight(indices,fmt){const startDoc=doc,startProject=projectId,startEdit=editSeq;const stale=()=>doc!==startDoc||projectId!==startProject||editSeq!==startEdit;
 try{if(document.fonts&&document.fonts.status==='loading')await document.fonts.ready}catch(e){}   // measure after pending fonts settle; touch nothing when already loaded
 if(stale()){toast(tx('הייצוא בוטל כי המצגת השתנתה. נסו שוב.','Export cancelled because the deck changed. Try again.'));return false}
 const recs=clippedTextRecords(indices,fmt);if(!recs.length)return true;
 const iso=x=>'\u2066'+x+'\u2069';/* LTR isolate keeps ids and Latin snippets in order inside Hebrew text */const list=recs.map(r=>tx('שקופית '+r.slide+', תיבה '+iso(r.id)+': "'+iso(r.snippet)+'"','slide '+r.slide+', box '+r.id+': "'+r.snippet+'"')).join('; ');
 const msg=(fmt==='html'||fmt==='pptx'||fmt==='canva')?(fmt==='html'?tx('בעורך הטקסט הבא עלול להיחתך בתיבה שלו: '+list+'. קובץ ה-HTML משתמש בחיתוך דומה (גלישה מוסתרת), אך מצויר בנפרד ולא נבדק מול העורך. הטקסט השמור שלם. הזיהוי משוער, וחיתוך קטן עשוי לא להיות מדווח.','In the editor this text may be cut off in its box: '+list+'. The HTML file uses similar clipping (overflow hidden) but is rendered separately and was not compared with the editor. The saved text is complete. Detection is approximate: small cuts may not be reported.'):tx('בעורך הטקסט הבא עלול להיחתך בתיבה שלו: '+list+'. בקובץ ה-PPTX הטקסט נשמר שלם, אך התצוגה בתיבה תלויה בתוכנה שפותחת אותו (גלישה או חיתוך) ולא נבדקה. הזיהוי משוער, וחיתוך קטן עשוי לא להיות מדווח.','In the editor this text may be cut off in its box: '+list+'. The PPTX keeps the full text, but how it looks in the box depends on the app that opens it (overflow or cut-off) and was not verified'+(fmt==='canva'?' in Canva':'')+'. Detection is approximate: small cuts may not be reported.')):fmt==='pdf'?tx('בעורך וב-PDF הטקסט הבא עלול להיחתך בתיבה שלו ולהיראות חלקית: '+list+'. הטקסט השמור שלם. הזיהוי משוער, וחיתוך קטן עשוי לא להיות מדווח. הגדילו את התיבה או קצרו אותו, או המשיכו וייצאו כך.','In the editor and in the PDF this text may be cut off in its box and show only partly: '+list+'. The saved text is complete. Detection is approximate: small cuts may not be reported. Enlarge the box or shorten it, or continue and export as is.'):tx('בעורך הטקסט הבא עלול להיחתך בתיבה שלו: '+list+'. ה-PNG מצויר בנפרד וייתכן שיראה אחרת מהעורך, כולל טקסט מלא. בדקו את התמונה שהורדה. הטקסט השמור שלם. הזיהוי משוער, וחיתוך קטן עשוי לא להיות מדווח.','In the editor this text may be cut off in its box: '+list+'. The PNG is drawn separately and can differ from the editor, including showing the full text. Check the downloaded image. The saved text is complete. Detection is approximate: small cuts may not be reported.');
 const ok=await new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;mo.disconnect();res(v)}};const root=$('modalRoot');const mo=new MutationObserver(()=>{if(!root.childElementCount)fin(false)});
  openModal(tx('טקסט עלול להיחתך לפני הייצוא','Text may be cut off before export'),msg,(slot,close)=>{const go=document.createElement('button');go.id='clipContinue';go.type='button';go.className='modal-primary';go.textContent=tx('המשך וייצא','Continue and export');const cn=document.createElement('button');cn.id='clipCancel';cn.type='button';cn.textContent=tx('ביטול','Cancel');go.onclick=()=>{close();fin(true)};cn.onclick=()=>{close();fin(false)};const row=document.createElement('div');row.className='modal-actions';row.append(go,cn);slot.append(row);setTimeout(()=>cn.focus(),0)});
  mo.observe(root,{childList:true});if(!root.childElementCount)fin(false)});
 if(!ok)return false;
 if(stale()){toast(tx('הייצוא בוטל כי המצגת השתנתה. נסו שוב.','Export cancelled because the deck changed. Try again.'));return false}
 return true}
// User-triggered only: grow ONE text box's height to hold its text (same width, same top). Never runs on its own; undo restores the old height. Discloses overlap.
function fitTextBoxHeight(){const o=current();if(!o||o.type!=='text')return;if(isLocked(o)){refuseLocked();return}
 if(o.rotation){toast(tx('התאמת גובה אינה זמינה לתיבה מסובבת. לא בוצע שינוי.','Fit is not available for a rotated box. Nothing was changed.'));return}
 if(document.fonts&&document.fonts.status==='loading'){toast(tx('הגופנים עדיין נטענים. נסו שוב בעוד רגע. לא בוצע שינוי.','Fonts are still loading. Try again in a moment. Nothing was changed.'));return}
 const m=document.createElement('div');m.className='slide-canvas';m.style.cssText='position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none';document.body.append(m);let need=0;
 try{const el=stageObject(o,false);m.append(el);el.style.height='auto';const n=el.querySelector('.inner-text');if(n){n.style.height='auto';need=Math.ceil(n.scrollHeight)}}finally{m.remove()}
 if(!(need>0)){toast(tx('לא ניתן למדוד את הטקסט. לא בוצע שינוי.','Could not measure the text. Nothing was changed.'));return}
 if(need<=o.h+1){toast(tx('הטקסט כבר נכנס בתיבה. לא בוצע שינוי.','The text already fits the box. Nothing was changed.'));return}
 const maxH=H-o.y;if(need>maxH){toast(tx('הטקסט גבוה יותר ממה שנשאר בשקופית ('+maxH+' פיקסלים). לא בוצע שינוי. קצרו את הטקסט או הקטינו את הגופן.','The text is taller than the space left on the slide ('+maxH+' px). Nothing was changed. Shorten the text or reduce the font size.'));return}
 const oldH=o.h,bot=o.y+need,hit=editObjects().filter(x=>x!==o&&!x.rotation&&x.x<o.x+o.w&&x.x+x.w>o.x&&x.y<bot&&x.y+x.h>o.y).length,hitRot=editObjects().some(x=>x!==o&&x.rotation);/* final box vs every other unrotated object (including overlaps that existed before); rotated neighbours are not measured */
 changeItem(item=>{item.h=need});
 toast(tx('גובה התיבה הוגדל מ-'+oldH+' ל-'+need+' פיקסלים.'+(hit?' התיבה אחרי השינוי חופפת ל-'+hit+' אובייקטים אחרים (כולל חפיפות שהיו קודם).':'')+(hitRot?' אובייקטים מסובבים לא נבדקו.':'')+' אפשר לבטל.','Box height grew from '+oldH+' to '+need+' px.'+(hit?' After the change the box overlaps '+hit+' other object(s) (including overlaps that existed before).':'')+(hitRot?' Rotated objects were not checked.':'')+' You can undo.'))}
function openExportSelection(){
 if(heldState||exportsBlockedForLossy())return;const count=doc.slides.length,cur=slideIndex;
 openModal(tx('ייצוא שקופיות נבחרות','Export selected slides'),tx('בחרו אילו שקופיות לייצא. אפשר לכתוב "הכל", "נוכחית", או מספרים כמו 1,3-4. PNG נשמר כקובץ נפרד לכל שקופית לפי הסדר. PDF נשמר דרך חלון ההדפסה של הדפדפן. "PDF עם הערות" מדפיס כל שקופית קטנה עם הערות הדובר מתחתיה, בדף A4 לאורך. "PDF דפי חלוקה" מדפיס 2, 3, 4 או 6 שקופיות בדף A4 לאורך.','Choose which slides to export. Write "all", "current", or numbers like 1,3-4. PNG saves one file per slide in order. PDF is saved through the browser print dialog. "PDF with notes" prints each slide small with its speaker notes below, on portrait A4. "PDF handouts" prints 2, 3, 4 or 6 slides per portrait A4 page.'),(slot,close)=>{
  const lab=document.createElement('label');lab.textContent=tx('שקופיות (מתוך '+count+')','Slides (of '+count+')')+' ';
  const input=document.createElement('input');input.id='exportSlides';input.type='text';input.value='all';input.setAttribute('aria-describedby','exportSlidesInfo');input.style.cssText='display:block;width:100%;padding:8px;margin-top:4px;box-sizing:border-box';input.dir='ltr';lab.append(input);
  const fmt=document.createElement('div');fmt.dir='ltr';fmt.style.margin='8px 0';fmt.setAttribute('role','radiogroup');fmt.setAttribute('aria-label',tx('פורמט','Format'));const mk=(v,l,c)=>{const w=document.createElement('label');w.style.marginInlineEnd='12px';const r=document.createElement('input');r.type='radio';r.name='exportFmt';r.value=v;r.checked=c;w.append(r,' '+l);return w};fmt.append(mk('png','PNG',true),mk('pdf','PDF',false),mk('pdfnotes',tx('PDF עם הערות','PDF with notes'),false),mk('pdfhandout',tx('PDF דפי חלוקה','PDF handouts'),false));const per=document.createElement('select');per.id='handoutPer';per.setAttribute('aria-label',tx('שקופיות בדף','Slides per page'));for(const n of [2,3,4,6]){const op=document.createElement('option');op.value=String(n);op.textContent=tx(n+' בדף',n+' per page');per.append(op)}per.value='4';fmt.append(per);
  const info=document.createElement('div');info.id='exportSlidesInfo';info.setAttribute('role','status');info.style.margin='8px 0';
  const go=document.createElement('button');go.id='exportSlidesGo';go.type='button';go.className='modal-primary';go.textContent=tx('ייצוא','Export');
  const cancel=document.createElement('button');cancel.id='exportSlidesCancel';cancel.type='button';cancel.textContent=tx('ביטול','Cancel');cancel.onclick=close;
  const check=()=>{const r=parseSlideSelection(input.value,count,cur);go.disabled=!r.ok;input.setAttribute('aria-invalid',String(!r.ok));info.textContent=r.ok?(tx('יוצאו '+r.indices.length+' שקופיות: '+r.indices.map(i=>i+1).join(', '),r.indices.length+' slide(s) will be exported: '+r.indices.map(i=>i+1).join(', '))+''):tx('בחירה לא תקינה. השתמשו במספרים בין 1 ל־'+count+', למשל 1,3-4. לא יוצא דבר.','Invalid selection. Use numbers from 1 to '+count+', for example 1,3-4. Nothing will be exported.');};
  input.addEventListener('input',check);check();
  go.onclick=()=>{const r=parseSlideSelection(input.value,count,cur);if(!r.ok){check();return}const f=slot.querySelector('input[name=exportFmt]:checked').value;close();if(f==='png')void exportPNG(r.indices);else void printAllSlides(r.indices,f==='pdfnotes',f==='pdfhandout'?Number(slot.querySelector('#handoutPer').value):0)};
  const row=document.createElement('div');row.className='modal-actions';row.append(go,cancel);slot.append(lab,fmt,info,row);setTimeout(()=>input.focus(),0)})}

// Use the presentation renderer for the browser's Save as PDF destination.
let printInFlight=false;
// K95 handout layouts (slides per A4 page): box width in CSS px, columns, row height, and whether the 3-up page has ruled note lines.
const HANDOUT_LAYOUTS={2:{cols:1,w:480,row:500,lines:0},3:{cols:1,w:320,row:330,lines:1},4:{cols:2,w:330,row:500,lines:0},6:{cols:2,w:330,row:330,lines:0}};
function buildPrintRoot(indices,withNotes,handoutPer){
 const root=document.createElement('div');
 root.id='printRoot';
 if(W!==1280)root.classList.add('print-43');
 if(withNotes===true)root.classList.add('print-notes');
 if(HANDOUT_LAYOUTS[handoutPer]&&withNotes!==true){
  const lay=HANDOUT_LAYOUTS[handoutPer],list=(Array.isArray(indices)?indices:doc.slides.map((_,i)=>i)).filter(i=>doc.slides[i]);
  root.classList.add('print-handout');
  for(let at=0;at<list.length;at+=handoutPer){
   const sheet=document.createElement('div');sheet.className='print-handout-page';sheet.dir=doc.locale==='he-IL'?'rtl':'ltr';
   sheet.style.gridTemplateColumns='repeat('+lay.cols+',1fr)';sheet.style.gridAutoRows=lay.row+'px';
   for(const i of list.slice(at,at+handoutPer)){
    const slide=doc.slides[i],cell=document.createElement('div');cell.className='ph-cell';
    const cap=document.createElement('div');cap.className='ph-cap';cap.textContent=String(i+1);
    const box=document.createElement('div');box.className='ph-box';box.dir='ltr';
    box.style.width=lay.w+'px';box.style.height=(lay.w*H/W)+'px';
    const page=document.createElement('div');page.className='print-slide';page.dir=sheet.dir;page.style.background=slide.background||'#fff';page.style.transform='scale('+(lay.w/W)+')';page.style.transformOrigin='top left';
    page.append(...slide.objects.map(o=>stageObject(o,false)));box.append(page);
    cell.append(cap,box);
    if(lay.lines){const ruled=document.createElement('div');ruled.className='ph-lines';for(let l=0;l<5;l++)ruled.append(document.createElement('i'));cell.append(ruled);cell.classList.add('ph-wide')}
    sheet.append(cell);
   }
   root.append(sheet);
  }
  return root;
 }
 root.setAttribute('aria-hidden','true');
 for(const slide of (Array.isArray(indices)?indices.map(i=>doc.slides[i]).filter(Boolean):doc.slides)){
  const page=document.createElement('div');
  page.className='print-slide';
  page.dir=doc.locale==='he-IL'?'rtl':'ltr';
  page.style.background=slide.background||'#fff';
  page.append(...slide.objects.map(o=>stageObject(o,false)));
  if(withNotes===true){
   // K94 notes page: the slide scaled into a box, its speaker notes below as plain text (textContent, never markup). Long notes flow onto the next page.
   const sheet=document.createElement('div');sheet.className='print-notes-page';sheet.dir=page.dir;
   const box=document.createElement('div');box.className='pn-box';box.dir='ltr';box.append(page);
   const heading=document.createElement('div');heading.className='pn-title';{const n=document.createElement('bdi');n.textContent=String(doc.slides.indexOf(slide)+1);const t=document.createElement('bdi');t.textContent=safeString(slide.title,120);heading.append(n,' · ',t)}
   const body=document.createElement('div');body.className='pn-notes';
   const text=typeof slide.notes==='string'?slide.notes:'';
   if(text.trim())body.textContent=text;else{body.classList.add('pn-empty');body.textContent=tx('אין הערות דובר לשקופית הזו.','No speaker notes on this slide.')}
   sheet.append(heading,box,body);root.append(sheet);continue;
  }
  root.append(page);
 }
 return root;
}
async function printAllSlides(indices,withNotes,handoutPer){if(heldState||exportsBlockedForLossy())return;if(!Array.isArray(indices)){indices=doc.slides.map((_,i)=>i).filter(i=>doc.slides[i].hidden!==true);if(!indices.length){allHiddenToast();return}}withNotes=withNotes===true;handoutPer=[2,3,4,6].includes(handoutPer)?handoutPer:0;
 if(printInFlight||heldState||inlineEdit)return;
 if(!await exportPreflight(Array.isArray(indices)?indices:doc.slides.map((_,i)=>i),'pdf'))return;
 if(printInFlight||heldState||inlineEdit)return;
 const button=$('pdfBtn'),startDoc=doc,startProject=projectId,startEdit=editSeq;
 const oldTitle=document.title;
 let root,timer,opened=false,cleaned=false;
 const cleanup=()=>{
  if(cleaned)return;
  cleaned=true;
  clearTimeout(timer);
  window.removeEventListener('afterprint',cleanup);
  root?.remove();
  if(opened)document.title=oldTitle;
  button.disabled=false;
  printInFlight=false;
 };
 printInFlight=true;
 button.disabled=true;
 try{
  root=buildPrintRoot(indices,withNotes,handoutPer);
  document.body.append(root);
  // Lay out the hidden slides before reading fonts.ready so their fonts are requested.
  void root.offsetWidth;
  const assets=Promise.all([
   document.fonts?.ready,
   ...Array.from(root.querySelectorAll('img'),img=>img.decode())
  ]);
  const deadline=new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(new Error('Print assets timed out')),5000);
  });
  await Promise.race([assets,deadline]);
  clearTimeout(timer);
  if(heldState||inlineEdit||doc!==startDoc||projectId!==startProject||editSeq!==startEdit){
   cleanup();
   if(!heldState)toast(tx('המצגת השתנתה בזמן ההכנה. לחצו שוב על PDF.','The deck changed during preparation. Click PDF again.'));
   return;
  }
  root.classList.add('print-active');
  document.title=safeString(startDoc.title,90)||oldTitle;
  opened=true;
  window.addEventListener('afterprint',cleanup,{once:true});
  toast(tx('בחרו "שמירה כ־PDF" כיעד בחלון ההדפסה.','Choose "Save as PDF" as the destination in the print dialog.'));
  window.print();
 }catch{
  cleanup();
  toast(opened
   ?tx('לא ניתן לפתוח את חלון ההדפסה. נסו שוב.','Could not open the print dialog. Try again.')
   :tx('לא ניתן להכין את הגופנים והתמונות להדפסה. בדקו את התמונות ונסו שוב.','Could not prepare fonts and images for printing. Check the images and try again.'));
 }
}
async function renderSlidePng(slide){const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');ctx.fillStyle=slide.background;ctx.fillRect(0,0,W,H);const pngObjects=slide.hideMaster!==true?masterObjects().concat(slide.objects):slide.objects;for(const o of pngObjects){ctx.save();ctx.globalAlpha=o.opacity??1;if(o.rotation){ctx.translate(o.x+o.w/2,o.y+o.h/2);ctx.rotate(o.rotation*Math.PI/180);ctx.translate(-(o.x+o.w/2),-(o.y+o.h/2))}if(o.type==='shape'){ctx.fillStyle=gradOf(o)?gradCanvas(ctx,o,gradOf(o)):o.color;if(SHADOW_CANVAS[o.shadow]&&canShadow(o)){const sd=SHADOW_CANVAS[o.shadow];ctx.shadowColor='rgba('+(sd.rgb||'0,0,0')+','+sd.a+')';ctx.shadowBlur=sd.blur;ctx.shadowOffsetX=sd.x;ctx.shadowOffsetY=sd.y}ctx.beginPath();if(o.shape==='ellipse')ctx.ellipse(o.x+o.w/2,o.y+o.h/2,o.w/2,o.h/2,0,0,Math.PI*2);else if(o.shape==='line'){if(lineArrows(o)){const a=arrowSize(o);ctx.rect(o.x+(o.arrowStart===true?a.L/2:0),o.y,o.w-(o.arrowStart===true?a.L/2:0)-(o.arrowEnd===true?a.L/2:0),a.t)}else ctx.rect(o.x,o.y,o.w,o.h)}else if(o.shape==='wedge'){wedgePts(o.angleStart,o.angleEnd,o.innerRatio||0).forEach(([px0,py0],i)=>{i?ctx.lineTo(o.x+px0*o.w,o.y+py0*o.h):ctx.moveTo(o.x+px0*o.w,o.y+py0*o.h)});ctx.closePath()}else if(PRESET_PTS[o.shape]){PRESET_PTS[o.shape].forEach(([px0,py0],i)=>{const px=o.flipH===true?1-px0:px0,py=o.flipV===true?1-py0:py0;i?ctx.lineTo(o.x+px*o.w,o.y+py*o.h):ctx.moveTo(o.x+px*o.w,o.y+py*o.h)});ctx.closePath()}else ctx.roundRect(o.x,o.y,o.w,o.h,Math.min(o.radius||0,o.w/2,o.h/2));ctx.fill();if(lineArrows(o)){const a=arrowSize(o),cy=o.y+a.t/2;ctx.beginPath();if(o.arrowEnd===true){ctx.moveTo(o.x+o.w-a.L,cy-a.H/2);ctx.lineTo(o.x+o.w,cy);ctx.lineTo(o.x+o.w-a.L,cy+a.H/2);ctx.closePath()}if(o.arrowStart===true){ctx.moveTo(o.x+a.L,cy-a.H/2);ctx.lineTo(o.x,cy);ctx.lineTo(o.x+a.L,cy+a.H/2);ctx.closePath()}ctx.fill()}ctx.shadowColor='transparent';if(labelOf(o)){ctx.save();ctx.beginPath();ctx.rect(o.x,o.y,o.w,o.h);ctx.clip();ctx.fillStyle=labelColorOf(o);ctx.font=`600 ${labelSizeOf(o)}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';const llh=labelSizeOf(o)*1.2,lr=labelRegion(o),lcx=o.x+(lr?lr.l+lr.w/2:.5)*o.w,lcy=o.y+(lr?lr.t+lr.h/2:.5)*o.h,lines=wrapText(ctx,labelOf(o),Math.max(1,(lr?lr.w:1)*o.w-16));lines.forEach((ln,i)=>ctx.fillText(ln,lcx,lcy+(i-(lines.length-1)/2)*llh));ctx.restore()}if(typeof o.stroke==='string'&&o.stroke.length>0&&!PRESET_PTS[o.shape]&&o.shape!=='wedge'&&!lineArrows(o)){const width=clamp(Number(o.strokeWidth)||2,0,20);if(width>0){const sw=Math.max(o.w,2*width),sh=Math.max(o.shape==='line'?Math.max(2,o.h):o.h,2*width);ctx.beginPath();ctx.strokeStyle=o.stroke;ctx.lineWidth=width;if(o.strokeDash==='dashed')ctx.setLineDash([width*3,width*2]);else if(o.strokeDash==='dotted')ctx.setLineDash([width,width*1.5]);if(o.shape==='ellipse')ctx.ellipse(o.x+sw/2,o.y+sh/2,sw/2-width/2,sh/2-width/2,0,0,Math.PI*2);else if(o.shape==='line')ctx.rect(o.x+width/2,o.y+width/2,sw-width,sh-width);else ctx.roundRect(o.x+width/2,o.y+width/2,sw-width,sh-width,Math.max(0,Math.min(o.radius||0,sw/2,sh/2)-width/2));ctx.stroke()}}}else if(o.type==='text'&&o.paragraphs&&await drawRichText(ctx,o)){}
 else if(o.type==='text'){if(bgOf(o)){ctx.fillStyle=bgOf(o);ctx.fillRect(o.x,o.y,o.w,o.h)}ctx.fillStyle=o.color;ctx.font=`${o.bold?'750':'450'} ${o.fontSize}px ${o.fontFamily||'Arial'}`;ctx.letterSpacing=letterSp(o)+'px';if(tshOf(o)){const sd=TEXT_SHADOW_CANVAS[o.textShadow];ctx.shadowColor='rgba(0,0,0,'+sd.a+')';ctx.shadowBlur=sd.blur;ctx.shadowOffsetX=sd.x;ctx.shadowOffsetY=sd.y}ctx.direction=o.dir==='ltr'?'ltr':'rtl';ctx.textAlign=o.align==='left'?'left':o.align==='center'?'center':'right';ctx.textBaseline='alphabetic';const x=o.align==='left'?o.x:o.align==='center'?o.x+o.w/2:o.x+o.w;const lh=o.fontSize*lineSp(o);const pgroups=String(o.text).split('\n').map(t=>wrapText(ctx,t,o.w)),vlines=pgroups.reduce((n,g)=>n+g.length,0),vfree=Math.max(0,o.h-vlines*lh-Math.max(0,pgroups.length-1)*paraGap(o)),vdy=vAlignOf(o)==='middle'?vfree/2:vAlignOf(o)==='bottom'?vfree:0;ctx.save();ctx.beginPath();ctx.rect(o.x,o.y,o.w,o.h);ctx.clip();/* like the editor, the box clips its text; no horizontal squeeze */const fm=ctx.measureText('Mg'),asc=fm.fontBoundingBoxAscent||o.fontSize*0.905,dsc=fm.fontBoundingBoxDescent||o.fontSize*0.212,y0=(lh-(asc+dsc))/2+asc;/* CSS-style half-leading from the font metrics (font weights 450/750 match the stage; static fonts may render both pairs identically) */pgroups.forEach((g,gi)=>g.forEach((line,li)=>{const idx=pgroups.slice(0,gi).reduce((n,q)=>n+q.length,0)+li;if(toutOf(o)){const ol=TEXT_OUTLINE_CANVAS[o.textOutline];ctx.lineWidth=ol.w;ctx.strokeStyle=ol.c;ctx.lineJoin='round';ctx.strokeText(line,x,o.y+vdy+idx*lh+gi*paraGap(o)+y0)}ctx.fillText(line,x,o.y+vdy+idx*lh+gi*paraGap(o)+y0)}));ctx.restore()}else if(o.type==='image'){const img=new Image();img.src=o.src;await img.decode().catch(()=>{});if(img.complete&&img.naturalWidth){if(SHADOW_CANVAS[o.shadow]&&canShadow(o)){const sd=SHADOW_CANVAS[o.shadow];ctx.shadowColor='rgba('+(sd.rgb||'0,0,0')+','+sd.a+')';ctx.shadowBlur=sd.blur;ctx.shadowOffsetX=sd.x;ctx.shadowOffsetY=sd.y}if(o.frame==='ellipse'){ctx.beginPath();ctx.ellipse(o.x+o.w/2,o.y+o.h/2,o.w/2,o.h/2,0,0,Math.PI*2);ctx.clip()}else if(o.frame==='rounded'){ctx.beginPath();ctx.roundRect(o.x,o.y,o.w,o.h,Math.min(o.w,o.h)/6);ctx.clip()}if(o.flipH||o.flipV){ctx.translate(o.x+o.w/2,o.y+o.h/2);ctx.scale(o.flipH?-1:1,o.flipV?-1:1);ctx.translate(-(o.x+o.w/2),-(o.y+o.h/2))}if(o.crop){const c=o.crop,nw=img.naturalWidth,nh=img.naturalHeight;ctx.drawImage(img,c.left*nw,c.top*nh,(1-c.left-c.right)*nw,(1-c.top-c.bottom)*nh,o.x,o.y,o.w,o.h)}else ctx.drawImage(img,o.x,o.y,o.w,o.h)}}ctx.restore()}
 return canvas}
if(new URLSearchParams(location.search).has('studio-test-access'))window.__AIStudioUndoTest=Object.freeze({commitUnlabeled:()=>commit(()=>{doc.title=safeString(doc.title+'!',90)})});/* K150: opt-in, same flag as the PNG hook: one commit with no label, so the generic undo announcement is testable without a user action */
if(new URLSearchParams(location.search).has('studio-test-access'))window.__AIStudioPngTest=Object.freeze({wrapText,renderSlidePng});/* opt-in test access only (frozen handles, not a purity guarantee: renderSlidePng can set the rich-PNG fallback flag) */
// Slide selection for PNG/PDF export. Text like "1,3-4" (1-based), "all" or "current". Returns {ok,indices} or {ok:false}; never partial.
function parseSlideSelection(text,count,current){const t=String(text||'').trim().toLowerCase();if(t==='all'||t==='הכל')return{ok:true,indices:[...Array(count).keys()]};if(t==='current'||t==='נוכחית'||t==='נוכחי'||t==='')return{ok:true,indices:[current]};const set=new Set();for(const part of t.split(/[,\s]+/).filter(Boolean)){const m=/^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part);if(!m)return{ok:false};const a=Number(m[1]),b=m[2]?Number(m[2]):a;if(a<1||b<a||b>count)return{ok:false};for(let n=a;n<=b;n++)set.add(n-1)}if(!set.size)return{ok:false};return{ok:true,indices:[...set].sort((x,y)=>x-y)}}
async function exportPNG(indices){if(heldState||exportsBlockedForLossy())return;indices=Array.isArray(indices)?indices.slice():[slideIndex];/* pinned once: the reviewed slides are exactly the exported slides, even if the user navigates while the warning is open */if(!await exportPreflight(indices,'png'))return;if(heldState||exportsBlockedForLossy())return;const startDoc=doc,startProject=projectId,startEdit=editSeq,base=filename();const list=Array.isArray(indices)?indices:[slideIndex];richPngFallback=false;const multi=list.length>1,pad=String(startDoc.slides.length).length;let n=0;
 const stale=()=>heldState||doc!==startDoc||projectId!==startProject||editSeq!==startEdit;
 const stopMsg=why=>toast(n?tx('הייצוא נעצר ('+why+'). '+n+' הורדות התחילו לפני כן; בדקו את תיקיית ההורדות.','Export stopped ('+why+'). '+n+' download(s) had started before that; check your downloads folder.'):tx('הייצוא נעצר ('+why+'). לא הורדה אף תמונה.','Export stopped ('+why+'). Nothing was downloaded.'));
 for(const i of list){const slide=startDoc.slides[i];if(!slide)return;
  let b;try{const canvas=await renderSlidePng(slide);b=await new Promise((res,rej)=>{try{canvas.toBlob(x=>x?res(x):rej(new Error('encode')),'image/png')}catch(e){rej(e)}})}catch{stopMsg(tx('שגיאת יצירת תמונה','image could not be created'));return}
  if(stale()){stopMsg(tx('המצגת השתנתה','the deck changed'));return}
  download(b,base+'-slide-'+(multi?String(i+1).padStart(pad,'0'):String(i+1))+'.png');n++;if(multi)await new Promise(r=>setTimeout(r,200))}
 toast(richPngFallback?tx('ההורדה התחילה, אבל עיצוב טקסט עשיר לא נתמך בדפדפן הזה ויוצא כטקסט פשוט','PNG download started, but this browser could not draw rich text formatting; it was exported as plain text'):(multi?tx('ההורדה של '+n+' קובצי PNG התחילה לפי סדר השקופיות. הדפדפן מחליט אם לשמור, בדקו את תיקיית ההורדות.',n+' PNG downloads started in slide order. Your browser decides whether to save them; check your downloads folder.'):tx('הורדת התמונה התחילה','PNG download started')))}
function heldKey(e){
  const root=$('modalRoot');if(!root.childElementCount)return;
  if(e.key==='Escape'){e.preventDefault();root.replaceChildren();($('heldReview')||$('heldRetry'))?.focus();return;}
  if(e.key!=='Tab')return;
  const items=[...root.querySelectorAll('button,input,select,textarea,a[href],summary')].filter(x=>!x.disabled&&x.getClientRects().length>0);if(!items.length)return;
  const i=items.indexOf(document.activeElement);
  if(i<0||(e.shiftKey&&i===0)||(!e.shiftKey&&i===items.length-1)){e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
}
let modalReturnFocus=null;let modalGen=0;
function modalFocusables(root){return[...root.querySelectorAll('button,summary,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.getClientRects().length>0)}
// The invoker is captured with its stable handles: inspector and canvas controls are rebuilt on
// re-render, so a disconnected invoker is re-resolved by id, then by canvas data-item-id, before
// falling back to the project library button (same as PowerPoint returning focus to the object).
function captureModalFocus(el){return el&&el!==document.body?{el,id:el.id||'',itemId:el.dataset&&el.dataset.itemId||''}:null}
function resolveModalFocus(ret){if(!ret)return null;if(ret.el&&ret.el.isConnected&&ret.el!==document.body)return ret.el;if(ret.id){const byId=document.getElementById(ret.id);if(byId)return byId}if(ret.itemId)return document.querySelector('#slideCanvas > .slide-element[data-item-id="'+CSS.escape(ret.itemId)+'"]');return null}
function restoreModalFocus(){const ret=modalReturnFocus;modalReturnFocus=null;const el=resolveModalFocus(ret)||$('projectsBtn')||$('addSlideBtn');el?.focus?.()}
function closeOrdinaryModal(){const root=$('modalRoot');if(!root.childElementCount||root.firstElementChild?.dataset.pptxSaving==='true')return;root.replaceChildren();restoreModalFocus()}
function openModal(title,body,controls,allowHeld){if(heldState&&!allowHeld)return;modalReturnFocus=captureModalFocus(document.activeElement);const gen=++modalGen;$('modalRoot').replaceChildren();const back=document.createElement('div');back.className='modal-backdrop';const box=document.createElement('div');box.className='modal';box.innerHTML=`<button class="modal-close" aria-label="${esc(tx('סגירה','Close'))}">×</button><h2>${esc(title)}</h2><p>${esc(body)}</p>`;const slot=document.createElement('div');box.appendChild(slot);const hd=box.querySelector('h2');hd.id='modalTitle';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','modalTitle');let closedOnce=false;const dismiss=()=>{if(gen!==modalGen||closedOnce||back.dataset.pptxSaving==='true')return;closedOnce=true;back.remove();restoreModalFocus()};controls(slot,dismiss);back.appendChild(box);$('modalRoot').appendChild(back);let armed=false;back.addEventListener('pointerdown',e=>{armed=e.target===back});back.addEventListener('pointercancel',()=>{armed=false});back.addEventListener('click',e=>{if(armed&&e.target===back){armed=false;const ret=modalReturnFocus;dismiss();const back2=()=>{if(gen!==modalGen||$('modalRoot').childElementCount||(document.activeElement&&document.activeElement!==document.body))return;const t=resolveModalFocus(ret)||$('projectsBtn')||$('addSlideBtn');t?.focus?.()};setTimeout(back2,0);const up=()=>{document.removeEventListener('mouseup',up,true);setTimeout(back2,0)};document.addEventListener('mouseup',up,true);setTimeout(()=>document.removeEventListener('mouseup',up,true),1000)}});box.querySelector('.modal-close').onclick=dismiss;box.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const items=modalFocusables(box);if(!items.length)return;const i=items.indexOf(document.activeElement);if(i<0||(e.shiftKey&&i===0)||(!e.shiftKey&&i===items.length-1)){e.preventDefault();items[e.shiftKey?items.length-1:0].focus()}});queueMicrotask(()=>{if(!box.isConnected||box.contains(document.activeElement))return;const items=modalFocusables(box);(items[0]||box.querySelector('.modal-close'))?.focus()})}

// Find and replace (Ctrl+H): text boxes only, whole deck. Matches stay inside one paragraph; a replacement keeps the style at the match start; locked boxes are skipped and counted; Replace all is one undo step.
function findHits(q,matchCase){const out=[];if(!q)return out;const R=AIStudioRich,nq=matchCase?q:q.toLowerCase();doc.slides.forEach((sl,si)=>sl.objects.forEach((o,oi)=>{if(o.type!=='text')return;const paras=o.paragraphs||R.fromPlain(o.text||'');let base=0;paras.forEach(p=>{const t=p.runs.map(r=>r.text).join(''),nt=matchCase?t:t.toLowerCase();if(nt.length===t.length){let i=nt.indexOf(nq);while(i>=0){out.push({si,oi,id:o.id,start:base+i,len:q.length,locked:isLocked(o)});i=nt.indexOf(nq,i+q.length)}}base+=t.length+1})}));return out}
function matchStyle(paras,start){const R=AIStudioRich;let pos=0;for(const p of paras){const len=p.runs.reduce((n,r)=>n+r.text.length,0);if(start<=pos+len){let o=pos;for(const r of p.runs){if(start<o+r.text.length||r===p.runs[p.runs.length-1]){const st={};for(const k of R.STYLE_KEYS)if(r[k]!==undefined)st[k]=r[k];return st}o+=r.text.length}return {}}pos+=len+1}return {}}
// All-or-nothing: every changed box is rebuilt first and checked against the exact expected text; if any would be cut by the rich-text limits (or altered at all), nothing is changed and no undo step is made.
function replaceHits(hits,repl){const R=AIStudioRich,by=new Map();for(const h of hits){if(h.locked)continue;(by.get(h.id)||by.set(h.id,[]).get(h.id)).push(h)}if(!by.size)return {n:0,refused:0};
 const plan=new Map();let refused=0,n=0;
 for(const sl of doc.slides)for(const o of sl.objects){const list=by.get(o.id);if(!list)continue;const hadRich=!!o.paragraphs,old=R.clone(o.paragraphs||R.fromPlain(o.text||''));let paras=old,want=R.docText(old);
  for(const h of list.slice().sort((a,b)=>b.start-a.start)){paras=R.replaceRange(paras,h.start,h.start+h.len,repl,matchStyle(paras,h.start));want=want.slice(0,h.start)+repl+want.slice(h.start+h.len)}
  if(R.docText(paras)!==want||paras.length!==old.length||want.length>R.LIMITS.text){refused++;continue}plan.set(o.id,{hadRich,paras,k:list.length})}
 if(refused)return {n:0,refused};
 commit(()=>{for(const sl of doc.slides)for(const o of sl.objects){const pl=plan.get(o.id);if(!pl)continue;if(!pl.hadRich&&isPlainModel(pl.paras))o.text=R.plainText(pl.paras);else o.paragraphs=pl.paras;n+=pl.k}},{label:tx('החלפה בכל המצגת','Replace in deck')});return {n,refused:0}}
let paintStyle=null;
function paintLook(o){const R=AIStudioRich;if(o.type==='text'){const first=((o.paragraphs||[]).flatMap(p=>p.runs||[])[0])||{},run={};for(const k of R.STYLE_KEYS)if(first[k]!==undefined)run[k]=first[k];return{type:'text',color:o.color,fontSize:o.fontSize,fontFamily:o.fontFamily,bold:!!o.bold,align:o.align,run}}if(o.type==='shape')return{type:'shape',color:o.color,radius:o.radius,opacity:o.opacity,stroke:isHex(o.stroke)?o.stroke:null,strokeWidth:isHex(o.stroke)?o.strokeWidth:null,strokeDash:isHex(o.stroke)&&(o.strokeDash==='dashed'||o.strokeDash==='dotted')?o.strokeDash:null};return null}
function paintShortcut(copy){if(heldState||lossyHold||inlineEdit)return;const objs=selectedObjects();
 if(copy){if(objs.length!==1||!paintLook(objs[0])){toast(tx('בחרו תיבת טקסט או צורה אחת כדי להעתיק עיצוב','Select one text box or shape to copy its style'));return}paintStyle=paintLook(objs[0]);toast(tx('העיצוב הועתק. סמנו אלמנטים והדביקו עיצוב (Ctrl+Alt+V)','Style copied. Select elements and paste style (Ctrl+Alt+V)'));return}
 if(!paintStyle){toast(tx('אין עיצוב מועתק. העתיקו עיצוב עם Ctrl+Alt+C','No style copied. Copy a style with Ctrl+Alt+C'));return}
 const targets=objs.filter(o=>o.type===paintStyle.type);if(!targets.length){toast(tx('אין אלמנט מאותו סוג בבחירה','No selected element of the same kind'));return}
 if(lockedIn(targets)){refuseLocked();return}
 const R=AIStudioRich,P=paintStyle;commit(()=>{for(const o of targets){if(P.type==='shape'){o.color=P.color;if(P.radius!==undefined)o.radius=P.radius;if(P.opacity!==undefined)o.opacity=P.opacity;if(P.stroke){o.stroke=P.stroke;if(P.strokeWidth!=null)o.strokeWidth=P.strokeWidth;else delete o.strokeWidth;if(P.strokeDash)o.strokeDash=P.strokeDash;else delete o.strokeDash}else{delete o.strokeDash;delete o.stroke;delete o.strokeWidth}continue}
  o.color=P.color;o.fontSize=P.fontSize;o.fontFamily=P.fontFamily;o.bold=P.bold;o.align=P.align;
  const paras=R.clone(o.paragraphs||R.fromPlain(o.text||''));const hadRich=!!o.paragraphs;for(const p of paras)for(const r of p.runs)for(const k of R.STYLE_KEYS)delete r[k];
  for(const p of paras)delete p.align;
  for(const p of paras)for(const r of p.runs)Object.assign(r,P.run);
  if(!hadRich&&isPlainModel(paras))o.text=R.plainText(paras);else o.paragraphs=paras}},{label:tx('הדבקת עיצוב','Paste format')});
 toast(tx('העיצוב הודבק','Style pasted'))}
function showFindReplace(){if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;
 openModal(tx('חיפוש והחלפה','Find and replace'),tx('מחפש בתיבות טקסט בכל המצגת. תיבות נעולות לא מוחלפות.','Searches text boxes across the whole deck. Locked boxes are not replaced.'),(slot,close)=>{
  const mk=(id,label)=>{const l=document.createElement('label');l.style.cssText='display:block;margin:8px 0';l.append(label+' ');const i=document.createElement('input');i.id=id;i.type='text';i.style.cssText='width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #BDC6D6;border-radius:6px;font:inherit;margin-top:4px';l.append(i);slot.append(l);return i};
  const q=mk('frFind',tx('חפש','Find')),r=mk('frReplace',tx('החלף ב','Replace with'));
  const cl=document.createElement('label');const mc=document.createElement('input');mc.type='checkbox';mc.id='frCase';cl.append(mc,' '+tx('התאם רישיות','Match case'));slot.append(cl);
  const st=document.createElement('div');st.id='frStatus';st.setAttribute('role','status');st.style.cssText='margin:10px 0;min-height:1.4em';slot.append(st);
  let cur=null;const hits=()=>findHits(q.value,mc.checked),after=(h,c)=>!c||h.si>c.si||(h.si===c.si&&(h.oi>c.oi||(h.oi===c.oi&&h.start>c.start)));
  const show=(h,all)=>{cur={si:h.si,oi:h.oi,start:h.start};slideIndex=h.si;chooseSelection(h.id);setElementMode();renderAll();st.textContent=tx('נמצא '+(all.indexOf(h)+1)+' מתוך '+all.length+' (התיבה נבחרה)','Match '+(all.indexOf(h)+1)+' of '+all.length+' (the box is selected)')};
  const next=()=>{const all=hits();if(!q.value){st.textContent=tx('הקלידו מה לחפש','Type what to find');return}if(!all.length){cur=null;st.textContent=tx('לא נמצא','No matches');return}show(all.find(h=>after(h,cur))||all[0],all)};
  const foot=document.createElement('div');foot.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin-top:12px';slot.append(foot);
  const btn=(id,label,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className=id==='frNext'||id==='frAll'?'modal-primary':'modal-secondary';b.textContent=label;b.style.padding='9px 16px';b.onclick=fn;foot.append(b)};
  btn('frNext',tx('חפש הבא','Find next'),next);
  btn('frOne',tx('החלף','Replace'),()=>{const all=hits(),h=cur&&all.find(x=>x.si===cur.si&&x.oi===cur.oi&&x.start===cur.start);if(!h){next();return}if(h.locked){st.textContent=tx('התיבה נעולה','That box is locked');cur={si:h.si,oi:h.oi,start:h.start+1};next();return}if(replaceHits([h],r.value).refused){st.textContent=tx('לא הוחלף: הטקסט יחרוג ממגבלת 8000 התווים','Not replaced: the box would exceed the 8000-character limit');return}cur={si:h.si,oi:h.oi,start:h.start+r.value.length-1};next()});
  btn('frAll',tx('החלף הכול','Replace all'),()=>{const all=hits();if(!q.value){st.textContent=tx('הקלידו מה לחפש','Type what to find');return}const skipped=all.filter(h=>h.locked).length,res=replaceHits(all,r.value),n=res.n;if(res.refused){st.textContent=tx('לא הוחלף דבר: '+res.refused+' תיבות יחרגו ממגבלת 8000 התווים','Nothing was replaced: '+res.refused+' box(es) would exceed the 8000-character limit');return}st.textContent=tx('הוחלפו '+n+(skipped?', '+skipped+' בתיבות נעולות דולגו':''),'Replaced '+n+(skipped?', skipped '+skipped+' in locked boxes':''))});
  btn('frClose',tx('סגור','Close'),close);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();next()}});q.addEventListener('input',()=>{cur=null});mc.addEventListener('change',()=>{cur=null});
  const dialog=slot.closest('.modal'),ret=document.activeElement;if(dialog){dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');const hd=dialog.querySelector('h2');if(hd){hd.id='frHeading';dialog.setAttribute('aria-labelledby','frHeading')}
   dialog.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const f=[...dialog.querySelectorAll('button,input')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!f.length)return;const i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}});
   const mo=new MutationObserver(()=>{if(!dialog.isConnected){mo.disconnect();if(ret&&ret.isConnected&&ret!==document.body&&ret.focus)ret.focus()}});mo.observe($('modalRoot'),{childList:true,subtree:true})}
  setTimeout(()=>q.focus(),0);
 });}
const GPT_PROMPT=`צור לי מצגת מקצועית בעברית בנושא [הנושא שלך], 8-12 שקופיות, בעיצוב מודרני ומגוון עם סיפור הגיוני. החזר אך ורק JSON תקין לפי פורמט AI Studio Presentation Studio הבא:\n{ "schemaVersion":1,"title":"...","locale":"he-IL","slides":[{"title":"...","background":"#101C32","objects":[{"type":"text","text":"...","x":100,"y":100,"w":1050,"h":110,"fontSize":64,"bold":true,"color":"#FFFFFF","align":"right","dir":"rtl"},{"type":"shape","shape":"rect","x":100,"y":300,"w":300,"h":180,"color":"#4CE0BD","radius":18}]}]}\nיחידות הן פיקסלים בקנבס 1280x720. כל אלמנט חייב להישאר בתוך גבולות השקופית. בנה פריסות שונות ועקביות, לפחות 4 סוגי שקופיות, לא להשתמש בתמונות או נתוני מחקר בלתי מאומתים. כל טקסט יהיה ניתן לעריכה. החזר JSON בלבד, ללא Markdown.`;
// Import reads the pasted text exactly as JSON. Only when the whole text is not JSON, and it holds exactly ONE code fence, is the fence content read instead; the text outside it is returned so the user must confirm it. Several blocks, no fence or any parse failure is refused: never first/last guesses, never repairs.
function newRequestCode(){const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',b=new Uint8Array(8);crypto.getRandomValues(b);return 'QX-'+[...b].map(x=>A[x%32]).join('')} // C4: random per-copy correlation code, in memory only; links a reply to a copy, never proves authorship
function extractAiJson(text){const t=String(text==null?'':text);if(!t.trim())return{error:'empty'};try{return{value:JSON.parse(t)}}catch(whole){const fences=[...t.matchAll(/```[^\n`]*\n([\s\S]*?)```/g)];if(!fences.length)return{error:'none',message:whole.message};if(fences.length>1)return{error:'several',count:fences.length};try{const value=JSON.parse(fences[0][1]);if(!value||typeof value!=='object'||Array.isArray(value))return{error:'invalid',message:'the code block is not a deck object'};return{value,outside:(t.slice(0,fences[0].index)+t.slice(fences[0].index+fences[0][0].length)).trim()}}catch(e){return{error:'invalid',message:e.message}}}}
function showPrompt(){openModal(tx('יצירת מצגת עם GPT','Create with GPT'),tx('העתק את הפרומפט לצ׳אט GPT. הדבק את ה־JSON שתקבל בממשק שלנו.','Copy the prompt to GPT and paste the resulting JSON back here.'),(slot,close)=>{const pre=document.createElement('div');pre.className='prompt-code';pre.textContent=GPT_PROMPT;slot.append(pre);const row=document.createElement('div');row.className='modal-actions';const copy=document.createElement('button');copy.className='modal-primary';copy.textContent=tx('העתק פרומפט','Copy prompt');copy.onclick=()=>navigator.clipboard.writeText(GPT_PROMPT).then(()=>{toast(tx('הפרומפט הועתק','Prompt copied'));close()}).catch(()=>toast(tx('לא ניתן להעתיק אוטומטית','Clipboard unavailable')));const imp=document.createElement('button');imp.className='modal-secondary';imp.textContent=tx('הדבקת JSON','Paste JSON');imp.onclick=()=>{close();showJSONImport()};row.append(copy,imp);slot.append(row);if(window.AIStudioAiAssist&&AIStudioAiAssist.available)AIStudioAiAssist.available().then(ok=>{if(!ok||!row.isConnected)return;const ai=document.createElement('button');ai.className='modal-secondary';ai.id='askAiBtn';ai.textContent=tx('שאל AI ישירות (המפתח שלך)','Ask AI directly (your key)');ai.onclick=()=>{close();openAskAi()};row.append(ai)})})}
function openAskAi(){if(heldState||!window.AIStudioAiAssist||!AIStudioAiAssist.open)return;AIStudioAiAssist.open({openModal,tx,getDoc:()=>doc,system:GPT_PROMPT,onReply:text=>showJSONImport(null,null,text),toast})}

// Cloud (experimental, test mode). Visible only with ?cloud=1. Explicit actions only: no automatic upload, sync or retry. Local projects are never changed by a
// cloud action; Open creates a NEW local project through createNewProject.
// Durable state lives in a SEPARATE opt-in IndexedDB (cloud-journal.js), keyed by origin + the authenticated account's opaque namespace + local project, so an
// account switch never sees another account's link or pending request. The exact request is written to the journal BEFORE it is sent. If the journal cannot be
// written, nothing is sent. It holds no session secret.
const cloudClient=CLOUD_ON?window.AIStudioCloud.createCloudClient():null;
function showCloud(){
 if(!cloudClient)return;
 openModal(tx('ענן (ניסיוני, בדיקה)','Cloud (experimental test)'),tx('מצב בדיקה בלבד: חשבונות מדומים ותוכן מדומה. אל תשמור כאן תוכן אישי או אמיתי. שום דבר לא נשלח עד שתלחץ על שמירה. המצגת המקומית לא משתנה בשום פעולה כאן. בקשת שמירה שממתינה נשמרת בדפדפן הזה (בבסיס נתונים נפרד) עד שהיא נפתרת.','Test mode only: synthetic accounts and synthetic content. Do not store personal or real content here. Nothing is sent until you press save. Your local deck is never changed by anything here. A pending save request is kept in this browser (in a separate database) until it is resolved.'),(slot,close)=>{
  const status=document.createElement('p');status.id='cloudStatus';status.className='guide-note';status.setAttribute('role','status');
  const list=document.createElement('div');list.id='cloudList';
  const row=document.createElement('div');row.className='modal-actions';
  const save=document.createElement('button');save.className='modal-primary';save.id='cloudSave';save.disabled=true;
  const refresh=document.createElement('button');refresh.className='modal-secondary';refresh.id='cloudRefresh';refresh.textContent=tx('רענון הרשימה','Refresh list');
  const say=(h,e,warn)=>{status.textContent=tx(h,e);status.className='guide-note'+(warn?' guide-warn':'')};
  let journal=null,ns=null,journalOk=false;
  const keyFor=(pid)=>window.AIStudioCloudJournal.entryKey(location.origin,ns,pid);
  const entryOf=async(pid)=>(await journal.get(keyFor(pid)))||{key:keyFor(pid),localProjectId:pid,ns,link:null,pending:null};
  const label=async()=>{const e=journalOk?await entryOf(projectId).catch(()=>null):null;save.textContent=e&&e.pending?tx('נסה שוב את השמירה הממתינה','Retry the pending save'):e&&e.link?tx('שמור גרסה חדשה בענן','Save new revision to cloud'):tx('שמור בענן כפרויקט חדש','Save to cloud as a new project')};
  async function init(){
   const s=await cloudClient.session();
   if(!s.ok){say(s.kind==='unauthenticated'?'אין חיבור לחשבון בדיקה. המצגת המקומית לא השתנתה.':'לא ניתן להתחבר לענן. המצגת המקומית לא השתנתה.',s.kind==='unauthenticated'?'No test account session. Your local deck is unchanged.':'Could not reach the cloud. Your local deck is unchanged.',true);return false}
   ns=s.data.account;
   try{journal=await window.AIStudioCloudJournal.open();journalOk=true}catch{journalOk=false;say('לא ניתן לשמור מצב בדפדפן הזה, ולכן שמירה בענן כבויה כדי לא לשלוח בקשה שאי אפשר לעקוב אחריה. המצגת המקומית לא השתנתה.','Cannot keep cloud state in this browser, so saving to the cloud is off: a request that cannot be tracked is not sent. Your local deck is unchanged.',true);return true}
   // Remove entries of this account whose local project no longer exists. A pending request is only dropped together with a deleted project.
   try{const live=new Set((await projectStore.list()).map(x=>x.id));for(const e of await journal.all())if(e.ns===ns&&!live.has(e.localProjectId))await journal.del(e.key)}catch{/* best effort */}
   return true;
  }
  async function drawList(){
   const r=await cloudClient.list();list.replaceChildren();
   if(!r.ok){say(r.kind==='unauthenticated'?'אין חיבור לחשבון בדיקה. המצגת המקומית לא השתנתה.':'לא ניתן לטעון את רשימת הענן. המצגת המקומית לא השתנתה.',r.kind==='unauthenticated'?'No test account session. Your local deck is unchanged.':'Could not load the cloud list. Your local deck is unchanged.',true);return}
   if(!r.data.projects.length){const p=document.createElement('p');p.className='guide-note';p.id='cloudEmpty';p.textContent=tx('אין עדיין פרויקטים בענן בחשבון הזה.','No cloud projects in this account yet.');list.append(p);return}
   for(const p of r.data.projects){
    const item=document.createElement('div');item.className='cloud-item';item.dataset.cloudId=p.id;
    const t=document.createElement('span');t.textContent=tx('גרסה ','Revision ')+p.revision+' · '+p.updatedAt.slice(0,19).replace('T',' ');
    const open=document.createElement('button');open.className='modal-secondary';open.textContent=tx('פתח כפרויקט חדש','Open as a new project');
    open.onclick=async()=>{
     const g=await cloudClient.open(p.id);
     if(!g.ok){say('לא ניתן לפתוח את הפרויקט מהענן. המצגת המקומית לא השתנתה.','Could not open the cloud project. Your local deck is unchanged.',true);return}
     if(await createNewProject(g.data.document)){
      let kept=true;if(journalOk){try{const e=await entryOf(projectId);e.link={cloudId:p.id,revision:g.data.revision};await journal.put(e)}catch{kept=false}}
      close();toast(tx('נפתח כפרויקט חדש מהענן (גרסה '+g.data.revision+'). המצגת הקודמת נשמרה.'+(kept?'':' הקישור לענן לא נשמר בדפדפן הזה.'),'Opened as a new project from the cloud (revision '+g.data.revision+'). Previous deck preserved.'+(kept?'':' The cloud link could not be kept in this browser.')))}
    };
    item.append(t,open);list.append(item);
   }
  }
  // An unresolved write keeps its exact payload, target and operation id in the journal until it is resolved, whatever is edited or reloaded meanwhile.
  save.onclick=async()=>{
   if(!journalOk)return;
   const local=projectId;
   save.disabled=true;
   try{
    let e=await entryOf(local),stale=false;
    const current=JSON.stringify(stampSchema(normalizeDocument(clone(stampSchema(doc))))); // canonical form
    if(!e.pending){
     const req={cloudId:e.link?e.link.cloudId:null,revision:e.link?e.link.revision:null,payload:current};
     req.opId=await window.AIStudioCloud.contentOperationId([req.cloudId,req.revision,req.payload]);
     e.pending=req;
     try{await journal.put(e)}catch{say('לא ניתן לתעד את הבקשה בדפדפן הזה, ולכן לא נשלח דבר. המצגת המקומית לא השתנתה.','The request could not be recorded in this browser, so nothing was sent. Your local deck is unchanged.',true);return}
    }else stale=e.pending.payload!==current;
    say('שומר בענן...','Saving to the cloud...');
    const pend=e.pending,body=JSON.parse(pend.payload);
    const r=pend.cloudId?await cloudClient.save(pend.cloudId,pend.revision,body,pend.opId):await cloudClient.create(body,pend.opId);
    if(r.ok){
     e.link={cloudId:r.data.id,revision:r.data.revision};e.pending=null;
     let kept=true;try{await journal.put(e)}catch{kept=false} // if this fails the pending request stays and a retry replays it
     if(stale)say('הבקשה הקודמת הושלמה: נשמרה הגרסה שנשלחה קודם (גרסה '+r.data.revision+'). העריכות החדשות שלך עדיין לא נשמרו בענן. לחץ שוב על שמירה כדי לשמור אותן.','The earlier request completed: the deck as it was when you first pressed save is stored (revision '+r.data.revision+'). Your newer edits are NOT saved to the cloud yet. Press save again to save them.',true);
     else say('נשמר בענן, גרסה '+r.data.revision+'.'+(kept?'':' הקישור לא נשמר בדפדפן הזה. לחיצה נוספת בטוחה.'),'Saved to the cloud, revision '+r.data.revision+'.'+(kept?'':' The link could not be kept in this browser. Pressing save again is safe.'),!kept);
     await drawList();return}
    if(r.kind==='conflict'){e.pending=null;try{await journal.put(e)}catch{}say('העותק בענן השתנה (גרסה '+r.headRevision+'). שום דבר לא נדרס, והמצגת המקומית לא השתנתה. אפשר לפתוח את העותק שבענן כפרויקט חדש.','The cloud copy changed (revision '+r.headRevision+'). Nothing was overwritten and your local deck is unchanged. You can open the cloud copy as a new project.',true);return}
    if(r.kind==='network'||r.kind==='unavailable'||r.kind==='server'){
     say(stale?'לא ידוע אם הבקשה הקודמת הצליחה, והיא עדיין ממתינה. עד שתיפתר, לחיצה על שמירה שולחת שוב את אותה בקשה ולא את העריכות החדשות. המצגת המקומית נשמרה אצלך.':'לא ידוע אם השמירה בענן הצליחה. המצגת המקומית נשמרה אצלך כרגיל. לחיצה חוזרת על שמירה בטוחה ולא תיצור כפילות, גם אחרי רענון הדף.',stale?'It is not known whether the earlier request succeeded and it is still pending. Until it is resolved, pressing save re-sends that same request, not your newer edits. Your local deck is kept.':'It is not known whether the cloud save succeeded. Your local deck is kept as usual. Pressing save again is safe and will not create a duplicate, even after a page reload.',true);return}
    e.pending=null;try{await journal.put(e)}catch{} // a definite refusal: nothing was stored
    if(r.kind==='too-large')say('המצגת גדולה מדי או שמכסת הענן הסתיימה. המצגת המקומית לא השתנתה.','The deck is too large or the cloud limit is reached. Your local deck is unchanged.',true);
    else if(r.kind==='unauthenticated')say('אין חיבור לחשבון בדיקה. המצגת המקומית לא השתנתה.','No test account session. Your local deck is unchanged.',true);
    else say('הענן לא קיבל את המצגת. המצגת המקומית לא השתנתה.','The cloud did not accept the deck. Your local deck is unchanged.',true);
   }finally{save.disabled=!journalOk;await label()}
  };
  refresh.onclick=drawList;
  row.append(save,refresh);slot.append(status,row,list);
  (async()=>{const ok=await init();if(!ok)return;save.disabled=!journalOk;await label();await drawList();if(journalOk){const e=await entryOf(projectId).catch(()=>null);if(e&&e.pending)say('יש בקשת שמירה ממתינה לפרויקט הזה. לחיצה על שמירה שולחת שוב בדיוק את אותה בקשה.','There is a pending save request for this project. Pressing save re-sends exactly that request.',true)}})();
 });
}

function showGuide(startGoal){
 const G=window.AIStudioGuide;if(!G){toast(tx('מדריך ההתחלה אינו זמין','Guided start unavailable'));return;}
 openModal(tx('מדריך התחלה','Guided start'),tx('בחר מה אתה רוצה לעשות ובאיזו פלטפורמה תציג. נבנה לך צעדים ופרומפט מוכן ל־AI שתבחר.','Choose what you want to do and where you will present. We build the steps and a ready prompt for the AI you choose.'),(slot,close)=>{
  const selIds=(slideMultiProject===projectId&&slideMulti.size>=2)?doc.slides.filter(x=>slideMulti.has(x.id)).map(x=>x.id):[];let cache=null;const st={goal:startGoal==='improve'?'improve':'create',platform:'powerpoint',source:'current',topic:'',audience:'',slides:10,instruction:'',deckLang:uiLang,skills:true};
  const form=document.createElement('div');form.className='guide-form';
  const out=document.createElement('div');out.className='guide-out';
  const field=(label,el)=>{const l=document.createElement('label');l.className='guide-field';const s=document.createElement('span');s.textContent=label;l.append(s,el);return l};
  const sel=(id,opts,key)=>{const e=document.createElement('select');e.id=id;for(const[v,t]of opts){const o=document.createElement('option');o.value=v;o.textContent=t;e.append(o)}e.value=st[key];e.onchange=()=>{st[key]=e.value;draw()};return e};
  const inp=(id,key,ph,area)=>{const e=document.createElement(area?'textarea':'input');e.id=id;e.placeholder=ph;e.maxLength=area?1500:300;e.oninput=()=>{st[key]=e.value;draw(true)};return e};
  const goal=sel('guideGoal',[['create',tx('ליצור מצגת חדשה','Create a new deck')],['improve',tx('לשפר מצגת קיימת','Improve an existing deck')]],'goal');
  const plat=sel('guidePlatform',[['powerpoint','PowerPoint'],['google-slides','Google Slides'],['canva','Canva'],['studio',tx('הפלטפורמה שלנו','This platform')]],'platform');
  const src=sel('guideSource',[['current',tx('המצגת הפתוחה כאן','The deck open here')],['file',tx('קובץ שיש לי (PPTX או אחר)','A file I have (PPTX or other)')],...(selIds.length>=2?[['selected',tx('רק '+selIds.length+' השקופיות שנבחרו','Only the '+selIds.length+' selected slides')]]:[])],'source');
  const topic=inp('guideTopic','topic',tx('נושא המצגת','Deck topic'));const aud=inp('guideAudience','audience',tx('קהל יעד','Audience'));
  const cnt=inp('guideSlides','slides','10');cnt.type='number';cnt.min=3;cnt.max=30;cnt.value=10;
  const ins=inp('guideInstruction','instruction',tx('מה לשפר? למשל: לקצר טקסטים, לשפר עיצוב','What to improve? e.g. shorten text, improve design'),true);
  const dlang=sel('guideDeckLang',[['he',tx('עברית','Hebrew')],['en',tx('אנגלית','English')]],'deckLang');
  const skl=document.createElement('input');skl.type='checkbox';skl.id='guideSkills';skl.checked=true;skl.onchange=()=>{st.skills=skl.checked;draw(true)};
  const sklField=document.createElement('label');sklField.className='guide-check';const sklText=document.createElement('span');sklText.id='guideSkillsText';sklField.append(skl,sklText);
  const fCreate=[sklField,field(tx('נושא','Topic'),topic),field(tx('שפת השקופיות','Language of the slides'),dlang),field(tx('קהל','Audience'),aud),field(tx('מספר שקופיות','Slide count'),cnt)];
  const scopeHint=document.createElement('p');scopeHint.id='guideScopeHint';scopeHint.className='guide-note';
  const fImprove=[field(tx('מקור המצגת','Deck source'),src),scopeHint,field(tx('הנחיות לשיפור','Instructions'),ins)];
  const targetNote=document.createElement('p');targetNote.id='guideTargetNote';
  form.append(field(tx('מה אתה רוצה?','What do you want?'),goal),field(tx('איפה תציג?','Where will you present?'),plat),targetNote,...fCreate,...fImprove);
  const actions=document.createElement('div');actions.className='guide-actions';
  slot.append(form,actions,out);
  function draw(keep){
   fCreate.forEach(f=>f.hidden=st.goal!=='create');fImprove.forEach(f=>f.hidden=st.goal!=='improve');
   scopeHint.hidden=st.goal!=='improve'||st.source==='file';scopeHint.textContent=selIds.length>=2?tx('אפשר לשלוח רק '+selIds.length+' שקופיות שנבחרו: בחר "רק השקופיות שנבחרו" למעלה. ההעתקה כוללת רק אותן ושאר המצגת לא נשלחת. התשובה נבדקת ומוחלת על המצגת הזאת, ורק על השקופיות שנבחרו. אם הן גדולות מדי לפרומפט לא יועתק JSON ותתבקש לבחור פחות שקופיות.','You can send only the '+selIds.length+' selected slides: choose "Only the selected slides" above. The copy then holds only those and the rest of the deck is not sent. The reply is reviewed and applied to this deck, and only to the selected slides. If they are too large for the prompt, no JSON is copied and you are asked to select fewer slides.'):tx('כדי לשלוח רק חלק מהשקופיות, בחר 2 שקופיות או יותר ברשימה (Shift או Ctrl). שקופית אחת בלבד נשלחת רק כחלק מהמצגת כולה.','To send only some slides, first select 2 or more slides in the slide list (Shift or Ctrl click). A single slide is only sent as part of the whole deck.');
   if(!keep||cache===null){
    cache={issues:[],json:'',code:''};
    if(st.goal==='improve'&&(st.source==='current'||st.source==='selected')){
     cache.json=st.source==='selected'?scopedDeckJson(selIds):JSON.stringify(stampSchema(doc));cache.code=newRequestCode();if(cache.json.length>G.MAX_DECK_CHARS){try{cache.pjson=assetStripView(cache.json);if(cache.pjson&&(cache.pjson.length>G.MAX_DECK_CHARS||/data:(image|application|text)|blob:|https?:\/\/[^"]*\.(png|jpe?g|gif|webp|svg)/i.test(cache.pjson)))cache.pjson=null}catch(e){cache.pjson=null}}
     if(window.AIStudioQuality&&st.source!=='selected'){try{cache.issues=measuredAudit(window.AIStudioQuality).issues}catch(e){cache.issues=[]}}
    }
   }
   const g=G.buildGuide({...st,lang:uiLang,deckJson:cache.pjson||cache.json,assetTokens:!!cache.pjson,issues:cache.issues,requestCode:cache.code,scopeCount:st.source==='selected'?selIds.length:0});
   out.replaceChildren();
   const ol=document.createElement('ol');ol.className='guide-steps';g.steps.forEach(x=>{const li=document.createElement('li');li.textContent=x;ol.append(li)});out.append(ol);
   targetNote.className='guide-note'+(g.platformVerified?'':' guide-warn');targetNote.textContent=g.platformNote;
   if(g.intermediateNote){const im=document.createElement('p');im.className='guide-note';im.id='guideIntermediate';im.textContent=g.intermediateNote;out.append(im)}
   g.warnings.forEach(w=>{const p=document.createElement('p');p.className='guide-note guide-warn';p.textContent=w;out.append(p)});
   sklText.textContent=tx('הוסף הנחיות מומלצות לפרומפט (מחקר, סיפור, עיצוב ובדיקה עצמית'+(st.deckLang==='he'?', ועברית RTL':'')+'). זה הנחיות לעוזר ה־AI שלך, לא הבטחת איכות.','Add recommended instructions to the prompt (research, story, design and self-check'+(st.deckLang==='he'?', plus Hebrew RTL':'')+'). Guidance for your AI, not a quality guarantee.');
   const pre=document.createElement('div');pre.className='prompt-code';pre.id='guidePrompt';pre.textContent=g.prompt;
   const row=document.createElement('div');row.className='modal-actions';
   const copy=document.createElement('button');copy.className='modal-primary';copy.id='guideCopy';copy.textContent=tx('העתק פרומפט','Copy prompt');
   copy.onclick=()=>{const frozen=st.goal==='improve'&&(st.source==='current'||st.source==='selected')&&cache&&cache.json?{before:JSON.parse(cache.json),issues:cache.issues,projectId,code:cache.code,tokenized:!!cache.pjson,scope:st.source==='selected'?{ids:selIds.slice()}:null}:null;const text=g.prompt;
    // Each Copy click spends its code (the next click gets a new one) and invalidates the linked copy until the write outcome is known. Overlapping writes form a burst: when it ends, exactly one success links that copy; no success restores the previous link (the clipboard was not changed); several successes are ambiguous (clipboard order unknown), so no copy is linked.
    if(frozen&&frozen.code){cache.code=newRequestCode();draw(true)}
    reviewTicket=null; // a new Copy click invalidates any open or retained review admission
    if(guideCopyPending===0)guideBurst={prev:guideCopyBase,oks:[]};
    guideCopyPending++;guideCopyBase=null;
    const ambMsg=()=>tx('כמה העתקות חופפות הסתיימו יחד, ולכן לא ברור מה בלוח. העתק שוב כדי לקשר תשובה להעתקה.','Several overlapping copies finished together, so it is unclear which one the clipboard holds. Copy again to link a reply to a copy.');
    const settle=(ok)=>{guideCopyPending--;if(ok)guideBurst.oks.push(frozen);if(guideCopyPending===0){const n=guideBurst.oks.length;guideCopyBase=n===1?guideBurst.oks[0]:n===0?guideBurst.prev:null;guideBurst=null;return n>1}return false};
    return new Promise((res)=>res(navigator.clipboard.writeText(text))).then(()=>{const amb=settle(true);toast(amb?ambMsg():g.skillApplied?tx('הפרומפט הועתק, כולל ההנחיות המומלצות','Prompt copied, recommended instructions included'):tx('הפרומפט הועתק','Prompt copied'))},()=>{const amb=settle(false);toast(amb?ambMsg():tx('לא ניתן להעתיק אוטומטית. סמן והעתק ידנית.','Clipboard unavailable. Select and copy manually.'))})};
   const imp=document.createElement('button');imp.className='modal-secondary';imp.id='guideImport';imp.textContent=tx('הדבקת JSON','Paste JSON');imp.onclick=()=>{const base=guideCopyBase&&guideCopyBase.projectId===projectId?{before:JSON.parse(JSON.stringify(guideCopyBase.before)),issues:guideCopyBase.issues,projectId:guideCopyBase.projectId,code:guideCopyBase.code,tokenized:!!guideCopyBase.tokenized,scope:guideCopyBase.scope?{ids:guideCopyBase.scope.ids.slice()}:null}:(st.goal==='improve'&&st.source==='current'&&cache&&cache.json?{before:JSON.parse(cache.json),issues:cache.issues,tokenized:!!cache.pjson}:null);const intent=st.goal==='create'?{slides:Math.min(30,Math.max(3,parseInt(st.slides,10)||10)),deckLang:st.deckLang,audience:String(st.audience||'').trim(),topic:String(st.topic||'').trim()}:null;close();showJSONImport(base,intent)};
   const qa=document.createElement('button');qa.className='modal-secondary';qa.id='guideQuality';qa.textContent=tx('בדיקת איכות','Quality review');qa.onclick=()=>{close();showQualityReview()};
   row.append(copy,imp,qa);actions.replaceChildren(row);out.append(pre);
  }
  draw();
 });
}
// C4-big: images are ~99% of a realistic deck. For the prompt only, image data URLs become stable tokens "asset:<objectId>"; the frozen base keeps the real bytes. On a code-matched reply the tokens are restored from that base. Unknown, foreign, duplicated or non-image tokens are refused.
function scopeIdClash(inc,cur,ids){if(!inc||!Array.isArray(inc.slides)||inc.slides.length!==ids.length||inc.slides.some((s,k)=>!s||s.id!==ids[k]))return true;const seen=new Set();for(const s of [...(cur.slides||[]).filter(s=>!ids.includes(s.id)),...inc.slides]){if(!Array.isArray(s.objects))return true;for(const id of [s.id,...s.objects.map(o=>o&&o.id)]){if(typeof id!=='string'||!id||seen.has(id))return true;seen.add(id)}}return false}
function scopeReattach(inc,cur,ids){const M=window.AIStudioComments;if(!M)return false;const m=mergeScoped(cur,inc,ids);return (cur.comments||[]).some(c=>M.anchorState(c,cur.slides).orphaned&&!M.anchorState(c,m.slides).orphaned)}
function scopedDeckJson(ids){const f=stampSchema(doc),set=new Set(ids),sub={...f,slides:f.slides.filter(x=>set.has(x.id))};delete sub.comments;return sub.slides.length===ids.length?JSON.stringify(sub):''}
function mergeScoped(cur,inc,ids){const by=new Map(inc.slides.map(x=>[x.id,x])),set=new Set(ids);return {...cur,slides:cur.slides.map(x=>set.has(x.id)?by.get(x.id):x)}}
function assetStripView(full){const d=JSON.parse(full);const ids=new Map(),dup=new Set();let n=0;
 (function w(o){if(Array.isArray(o))o.forEach(w);else if(o&&typeof o==='object'){if(o.type==='image'&&typeof o.src==='string'&&/^data:image\//.test(o.src)&&typeof o.id==='string'){if(ids.has(o.id))dup.add(o.id);else ids.set(o.id,o.src)}Object.values(o).forEach(w)}})(d);
 if(!ids.size)return null;
 (function w(o){if(Array.isArray(o))o.forEach(w);else if(o&&typeof o==='object'){if(o.type==='image'&&typeof o.src==='string'&&/^data:image\//.test(o.src)&&ids.has(o.id)&&!dup.has(o.id)){o.src='asset:'+o.id;n++}Object.values(o).forEach(w)}})(d);
 return n?JSON.stringify(d):null}
function restoreAssets(raw,before){const src=new Map(),dup=new Set();
 const objs=(d,fn)=>{(d&&d.slides||[]).forEach((s,si)=>{(function w(list){if(!Array.isArray(list))return;list.forEach(o=>{if(o&&typeof o==='object'){fn(o,si);if(Array.isArray(o.objects))w(o.objects);if(Array.isArray(o.children))w(o.children)}})})(s&&s.objects)})};
 objs(before,(o)=>{if(o.type==='image'&&typeof o.id==='string'&&typeof o.src==='string'&&/^data:image\//.test(o.src)){if(src.has(o.id))dup.add(o.id);else src.set(o.id,o.src)}});
 const copy=JSON.parse(JSON.stringify(raw));const used=new Set();let err=null,restored=0;
 objs(copy,(o)=>{if(err||typeof o.src!=='string'||!/^asset:/.test(o.src))return;const id=o.src.slice(6);if(o.type!=='image'||o.id!==id||!src.has(id)||dup.has(id))err='unknown';else if(used.has(id))err='duplicate';else{used.add(id);o.src=src.get(id);restored++}});
 return err?{error:err}:{value:copy,restored}}
function hasAssetToken(raw){let f=false;(raw&&raw.slides||[]).forEach(s=>{(function w(list){if(!Array.isArray(list))return;list.forEach(o=>{if(o&&typeof o==='object'){if(typeof o.src==='string'&&/^asset:/.test(o.src))f=true;if(Array.isArray(o.objects))w(o.objects);if(Array.isArray(o.children))w(o.children)}})})(s&&s.objects)});return f}

function imageChanges(before,after){const idx=(d)=>{const m=new Map();(d&&d.slides||[]).forEach((s,i)=>{(function w(o){if(Array.isArray(o))o.forEach(w);else if(o&&typeof o==='object'){if(o.type==='image'&&typeof o.id==='string'&&!m.has(o.id))m.set(o.id,{slide:i+1,o,pos:(s.objects||[]).indexOf(o)});Object.values(o).forEach(w)}})(s.objects||[])});return m};
 const b=idx(before),a=idx(after),out=[];const f=['x','y','w','h','rotation','opacity'];
 for(const [id,x] of b){const y=a.get(id);if(!y){out.push({slide:x.slide,id,he:'הוסרה או הוחלפה במזהה אחר.',en:'removed (or its id changed).'});continue}
  const d=[];if(x.o.src!==y.o.src)d.push(['הקובץ שונה','picture data changed']);
  const ch=f.filter(k=>x.o[k]!==y.o[k]);if(ch.length)d.push(['שונו: '+ch.join(', '),'changed: '+ch.join(', ')]);
  if(JSON.stringify(x.o.crop)!==JSON.stringify(y.o.crop))d.push(['חיתוך שונה','crop changed']);
  if(y.slide!==x.slide)d.push(['הועברה משקופית '+x.slide,'moved from slide '+x.slide]);else if(x.pos!==y.pos)d.push(['סדר השכבות בשקופית השתנה','layer order on the slide changed']);
  if(d.length)out.push({slide:y.slide,id,he:d.map(z=>z[0]).join('; ')+'.',en:d.map(z=>z[1]).join('; ')+'.'})}
 for(const [id,y] of a)if(!b.has(id))out.push({slide:y.slide,id,he:'תמונה חדשה.',en:'new image.'});
 return out}
imageChanges.count=(d)=>{let n=0;(d&&d.slides||[]).forEach(s=>{(function w(o){if(Array.isArray(o))o.forEach(w);else if(o&&typeof o==='object'){if(o.type==='image')n++;Object.values(o).forEach(w)}})(s.objects||[])});return n};
function reviewLayout(slot,row){const box=slot.parentElement;if(!box)return;box.style.display='flex';box.style.flexDirection='column';box.style.overflow='hidden';row.remove();const sc=document.createElement('div');sc.id='changeReviewBody';sc.tabIndex=0;sc.setAttribute('role','region');sc.setAttribute('aria-label',tx('תוכן הסקירה (ניתן לגלילה)','Review content (scrollable)'));sc.style.cssText='overflow:auto;flex:1 1 auto;min-height:0;padding-bottom:8px';[...box.children].forEach(c=>{if(!c.classList.contains('modal-close'))sc.append(c)});row.style.cssText='flex:none;margin:0;padding:10px 0 0;border-top:1px solid #d7dbe8;background:#fff';if(!document.getElementById('changeReviewCss')){const st=document.createElement('style');st.id='changeReviewCss';st.textContent='@media (max-height:420px){#changeReviewBody~.modal-actions{gap:6px}#changeReviewBody~.modal-actions button{padding:6px 10px;font-size:12px;min-height:0;flex:1 1 auto}}';document.head.append(st)}box.append(sc,row)}
function showChangeReview(base,raw,incoming,importLosses=[],applyMode=false,codeState='none'){
 const G=window.AIStudioGuide;if(!G)return;
 const cmp=G.compareDecks(base.before,incoming,base.issues);const fonts=G.unsupportedFonts(raw);
 openModal(tx('סקירת שינויים','Change review'),applyMode&&base.scope?tx('השוואת הטקסט והרשימות בין השקופיות שנבחרו ששלחת לבין התשובה. עדיין לא שונה דבר. "החל" מחליף רק את השקופיות שנבחרו. שאר השקופיות נשארות בדיוק כפי שהן. ביטול (Ctrl+Z) מחזיר אותן רק בעורך הפתוח הזה, עד רענון או סגירה.','A comparison of text and lists between the selected slides you sent and the reply. Nothing has changed yet. Apply replaces only the selected slides. All other slides stay exactly as they are. Undo (Ctrl+Z) restores them only in this open editor, until you reload or close.'):applyMode?tx('השוואת הטקסט והרשימות בין המצגת ששלחת לבין התשובה. עדיין לא שונה דבר. "החל" מחליף את המצגת הזו בתשובה, בלי עותק נפרד של המקור. ביטול (Ctrl+Z) מחזיר אותה רק בעורך הפתוח הזה, עד רענון או סגירה. כדי לשמור את שניהם, בחר "יצירת עותק נסקר".','A comparison of text and lists between the deck you sent and the reply. Nothing has changed yet. Apply replaces this deck with the reply, with no separate copy of the original. Undo (Ctrl+Z) restores it only in this open editor, until you reload or close. To keep both, use "Create reviewed copy".'):tx('השוואת הטקסט והרשימות בין המצגת ששלחת לבין התשובה. נוצר פרויקט חדש והמקור נשאר.','A comparison of text and lists between the deck you sent and the reply. A new project was created and the original stays.'),(slot,close)=>{
  const gen0=modalGen,ticket={};reviewTicket=ticket;const admitted=()=>slot.isConnected&&modalGen===gen0&&reviewTicket===ticket; // live, single-modal review admission: Cancel/Close/replacement/new Copy make a retained handler refuse
  const stale=()=>{toast(tx('הסקירה הזו כבר לא בתוקף. לא שונה דבר. פתח סקירה מחדש.','This review is no longer current. Nothing was changed. Open the review again.'));return true};
  const scopeStale=()=>{const cur=new Map(stampSchema(doc).slides.map(x=>[x.id,JSON.stringify(x)]));return base.before.slides.some(x=>cur.get(x.id)!==JSON.stringify(x))};
  const ul=document.createElement('ul');ul.className='guide-steps';ul.id='changeReviewList';
  const li=t=>{const e=document.createElement('li');e.textContent=t;ul.append(e);return e};
  for(const loss of importLosses)li(loss);
  li(tx('שקופיות: '+cmp.slidesBefore+' לפני, '+cmp.slidesAfter+' אחרי.','Slides: '+cmp.slidesBefore+' before, '+cmp.slidesAfter+' after.'));
  if(cmp.commentsChanged||cmp.commentsRemoved||cmp.commentsAdded)li(tx('הערות המצגת לפי מזהה: '+cmp.commentsChanged+' שונו (טקסט או סטטוס פתור), '+cmp.commentsRemoved+' נעלמו, '+cmp.commentsAdded+' חדשות.','Deck comments by id: '+cmp.commentsChanged+' changed (text or resolved status), '+cmp.commentsRemoved+' gone, '+cmp.commentsAdded+' new.')).className='change-other';
  if(cmp.commentsBefore!==cmp.commentsAfter)li(tx('הערות המצגת: '+cmp.commentsBefore+' לפני, '+cmp.commentsAfter+' אחרי (בייבוא רגיל לא מוחזרות הערות שחסרות בתשובה).','Deck comments: '+cmp.commentsBefore+' before, '+cmp.commentsAfter+' after (a normal import does not restore comments missing from the reply).'));
  const unchangedItems=[],changedIdx=[];
  for(const s of cmp.slides){const item=li(tx('שקופית '+(s.index+1)+': '+(s.existsBefore?'':'חדשה. ')+(s.existsAfter?'':'הוסרה. ')+(s.moved?'הוזזה ממקום '+(s.beforeIndex+1)+' (הותאמה לפי מזהה שקופית). ':'')+(s.matchedBy==='position'?'הותאמה לפי מיקום ולא לפי מזהה. ':'')+s.kept+' טקסטים זהים (נספרו לפי שקופית, לא לפי אובייקט), '+s.removed+' הוחלפו או הוסרו, '+s.added+' חדשים.','Slide '+(s.index+1)+': '+(s.existsBefore?'':'new. ')+(s.existsAfter?'':'removed. ')+(s.moved?'moved from position '+(s.beforeIndex+1)+' (matched by slide id). ':'')+(s.matchedBy==='position'?'matched by position, not by id. ':'')+s.kept+' texts identical (counted per slide, not per object), '+s.removed+' replaced or removed, '+s.added+' new.'));
   const sub=document.createElement('ul');sub.className='change-texts';
   for(const o of (s.other||[])){const e=document.createElement('li');e.className='change-other';e.textContent=({'notes-removed':tx('הערות הדובר של השקופית הוסרו.','The speaker notes of this slide were removed.'),'notes-changed':tx('הערות הדובר של השקופית השתנו.','The speaker notes of this slide changed.'),'crop-removed':tx('חיתוך של תמונה הוסר.','A picture crop was removed.'),'crop-changed':tx('חיתוך של תמונה השתנה.','A picture crop changed.'),'rotation-changed':tx('סיבוב של אובייקט השתנה.','An object rotation changed.'),'image-source-changed':tx('התמונה עצמה הוחלפה.','A picture itself was replaced.'),'geometry-changed':tx('גודל או מיקום השתנו ב־'+o.count+' אובייקטים (לפי מזהה).','Size or position changed in '+o.count+' ID-matched objects.'),'style-changed':tx('עיצוב (גופן, צבע, יישור, צורה וכו׳) השתנה ב־'+o.count+' אובייקטים (לפי מזהה).','Style (font, color, alignment, shape and so on) changed in '+o.count+' ID-matched objects.'),'background-changed':tx('רקע השקופית השתנה.','The slide background changed.'),'objects-replaced':tx('אותה כמות תמונות וצורות, אבל מזהים שונים: אובייקטים הוחלפו.','Same number of pictures and shapes, but different ids: objects were replaced.'),'objects-count':tx('תמונות וצורות: '+o.before+' לפני, '+o.after+' אחרי.','Pictures and shapes: '+o.before+' before, '+o.after+' after.')})[o.kind];sub.append(e)}
   if(s.listChanges){const change=document.createElement('li');change.textContent=tx('הרשימות השתנו ב־'+s.listChanges+' תיבות טקסט שהותאמו לפי מזהה.','Lists changed in '+s.listChanges+' ID-matched text boxes.');sub.append(change)}
   const add=(label,text)=>{const e=document.createElement('li');const l=document.createElement('strong');l.textContent=label;const t=document.createElement('span');t.dir='auto';t.textContent=' '+text;e.append(l,t);sub.append(e)};
   for(const x of s.pairs){add(tx('לפני (אותו מזהה אובייקט):','Before (same object id):'),x.before);add(tx('אחרי:','After:'),x.after);if(x.differsAt)add(tx('ההבדל הראשון בתו '+x.differsAt+' (ספירה ביחידות UTF-16, קטע בלבד):','First difference at character '+x.differsAt+' (UTF-16 units, excerpt only):'),'')}
   for(const x of s.removedTexts)add(tx('הוסר או הוחלף (לא הותאם):','Removed or replaced (not matched):'),x);
   for(const x of s.addedTexts)add(tx('נוסף (לא הותאם):','Added (not matched):'),x);
   if(s.hiddenCount)add(tx('עוד:','More:'),String(s.hiddenCount));
   if(sub.childElementCount)item.append(sub);
   if(cmp.slides.length>8&&s.existsBefore&&s.existsAfter&&!s.moved&&s.matchedBy!=='position'&&!sub.childElementCount&&!(s.pairs||[]).length&&!(s.removedTexts||[]).length&&!(s.addedTexts||[]).length){unchangedItems.push(item)}else changedIdx.push(s.index+1)}
  if(unchangedItems.length){const dli=document.createElement('li');dli.id='changeReviewUnchanged';const det=document.createElement('details');const sm=document.createElement('summary');sm.textContent=tx(unchangedItems.length+' שקופיות ללא שינוי בטקסט, ברשימות או בהערות הדובר (לחץ להצגה)',unchangedItems.length+' slides with no change in text, lists or speaker notes (click to show)');const inner=document.createElement('ul');unchangedItems.forEach(x=>inner.append(x));det.append(sm,inner);dli.append(det);ul.append(dli)}
  const imgCh=imageChanges(base.before,incoming);imgCh.forEach(c=>{if(!changedIdx.includes(c.slide))changedIdx.push(c.slide)});changedIdx.sort((x,y)=>x-y);
  if(cmp.slides.length>8){const sum=document.createElement('li');sum.id='changeReviewChangedSummary';sum.textContent=changedIdx.length?tx('שקופיות עם שינוי: '+changedIdx.join(', ')+'.','Slides with changes: '+changedIdx.join(', ')+'.'):tx('אין שקופיות עם שינוי בטקסט, ברשימות או בהערות.','No slide has a change in text, lists or notes.');ul.insertBefore(sum,ul.firstChild)}
  if(imgCh.length||(base.before&&imageChanges.count(base.before))){const h=document.createElement('li');h.id='changeReviewImages';if(imgCh.length)h.className='change-other';h.textContent=imgCh.length?tx('שינויים בתמונות ('+imgCh.length+'): ','Image changes ('+imgCh.length+'): '):tx('תמונות: '+imageChanges.count(base.before)+' לפני, ללא שינוי בתשובה (מזהה, מיקום, גודל, חיתוך, סיבוב, שקיפות).','Images: '+imageChanges.count(base.before)+' before, none changed in the reply (id, position, size, crop, rotation, opacity).');if(imgCh.length){const iu=document.createElement('ul');for(const c of imgCh){const e=document.createElement('li');e.className='change-other';e.textContent=tx('שקופית '+c.slide+', תמונה '+c.id+': '+c.he,'Slide '+c.slide+', image '+c.id+': '+c.en);iu.append(e)}h.append(iu)}const cv=document.createElement('p');cv.className='guide-note';cv.id='changeReviewImagesCaveat';cv.textContent=tx('הרשימה מכסה נתוני תמונה, מיקום, גודל, סיבוב, שקיפות, חיתוך, שקופית וסדר שכבות. היא אינה ממצה (למשל אנימציית כניסה, רדיוס פינות וקו מתאר אינם נבדקים).','This list covers picture data, position, size, rotation, opacity, crop, slide and layer order. It is not exhaustive (for example entrance animation, corner radius and outline are not checked).');h.append(cv);ul.insertBefore(h,ul.children[1]||null)}
  let commentWarn=null;
  if(base.comments){
   const O=window.AIStudioCommentOps,M=window.AIStudioComments;
   const cc=O.compareComments(base.before.comments||[],(incoming.comments||[]).filter(c=>!(base.restored||[]).includes(c.id)));
   const orphans=(incoming.comments||[]).filter(c=>M.anchorState(c,incoming.slides).orphaned).length;
   li(tx('הערות: '+cc.resolved.length+' סומנו כנפתרו, '+cc.stillOpen.length+' נשארו פתוחות, '+cc.added.length+' חדשות, '+cc.replies+' תשובות חדשות.','Comments: '+cc.resolved.length+' marked resolved, '+cc.stillOpen.length+' still open, '+cc.added.length+' new, '+cc.replies+' new replies.'));
   const note=(n,he,en)=>{if(n)li(tx(he,en))};
   note(cc.missing.length+cc.missingResolved.length,(cc.missing.length+cc.missingResolved.length)+' הערות לא הוחזרו. הן שוחזרו בדיוק כפי שהיו (לא נחשבות כנפתרו).',(cc.missing.length+cc.missingResolved.length)+' comments were not returned. They were restored exactly as they were (omission is not resolution).');
   note(cc.reopened.length,cc.reopened.length+' הערות שנפתרו נפתחו מחדש.',cc.reopened.length+' resolved comments were reopened.');
   note(cc.textChanged.length,'הטקסט של '+cc.textChanged.length+' הערות קיימות שונה.','The text of '+cc.textChanged.length+' existing comments was changed.');
   note(cc.anchorChanged.length,'היעד של '+cc.anchorChanged.length+' הערות שונה.','The target of '+cc.anchorChanged.length+' comments was changed.');
   note(cc.replyBodyChanged.length,'תשובות קיימות ב־'+cc.replyBodyChanged.length+' הערות שונו.','Existing replies on '+cc.replyBodyChanged.length+' comments were changed.');
   note(orphans,orphans+' הערות מפנות ליעד שלא נמצא במצגת החדשה (מזהים שונו או נמחקו). הן נשמרו ומסומנות.',orphans+' comments point to a target not found in the new deck (ids changed or deleted). They were kept and are marked.');
   const warn=document.createElement('p');warn.className='guide-note guide-warn';warn.id='changeReviewCommentsNote';warn.textContent=tx('תשובות ה־AI מוצגות כפי שנכתבו בקובץ שהוחזר ולא מאומתות. בדוק את השינויים במצגת בעצמך.','AI replies are shown as written in the returned file and are unverified. Check the deck changes yourself.');commentWarn=warn;
  }
  let orphAck=null,orphLab=null;
  if(base.scope){
   const ign=Object.keys(raw||{}).filter(k=>k!=='slides'&&k!=='requestCode'&&JSON.stringify(raw[k])!==JSON.stringify(base.before[k]));
   if(ign.length)li(tx('שדות ברמת המצגת בתשובה לא הוחלו ('+ign.join(', ')+'). רק השקופיות שנבחרו מוחלפות.','Deck-level fields in the reply were not applied ('+ign.join(', ')+'). Only the selected slides are replaced.'));
   const M=window.AIStudioComments;
   if(M){const merged=mergeScoped(doc,incoming,base.scope.ids),was=new Set((doc.comments||[]).filter(c=>!M.anchorState(c,doc.slides).orphaned).map(c=>c.id)),newly=(doc.comments||[]).filter(c=>was.has(c.id)&&M.anchorState(c,merged.slides).orphaned);
    if(newly.length){li(tx(newly.length+' הערות מפנות לאובייקט או לשקופית שהוחלפו או נמחקו בתשובה. אם תחיל, הן נשמרות ומסומנות "היעד נמחק", ולא יוצמדו אוטומטית לשום דבר אחר.',newly.length+' comments point to an object or slide that the reply replaced or removed. If you apply, they are kept and marked "Target deleted", and are not re-attached to anything automatically.'));
     const lab=document.createElement('label');lab.className='guide-check';orphAck=document.createElement('input');orphAck.type='checkbox';orphAck.id='changeReviewOrphanAck';const sp=document.createElement('span');sp.textContent=tx('הבנתי. להחיל בכל זאת','I understand. Apply anyway');lab.append(orphAck,sp);orphLab=lab}}
  }
  slot.append(ul);if(orphLab)slot.append(orphLab);if(commentWarn)slot.append(commentWarn);
  if(cmp.carried.length){const h=document.createElement('p');h.className='guide-note guide-warn';h.id='changeReviewCarried';h.textContent=tx('אלמנטים שסומנו בבדיקה המקומית וחזרו עם טקסט זהה. בדוק אם הם עדיין נחוצים: ','Objects the local review flagged that came back with identical text. Check whether they are still needed: ')+cmp.carried.map(c=>'['+tx('שקופית ','slide ')+c.slideAfter+'] "'+c.text+'" ('+c.code+')').join(' · ');slot.append(h)}
  if(fonts.length){const f=document.createElement('p');f.className='guide-note guide-warn';f.id='changeReviewFonts';f.textContent=tx('גופנים שאינם בעורך הוצגו כ־Arial: ','Fonts the editor does not have were shown as Arial: ')+fonts.join(', ');slot.append(f)}
  if(cmp.richBefore>cmp.richAfter){const r=document.createElement('p');r.className='guide-note guide-warn';r.id='changeReviewRich';r.textContent=applyMode?tx('במצגת הנוכחית '+cmp.richBefore+' תיבות עם עיצוב בתוך הטקסט (מודגש, צבע וכד׳), ובתשובה '+cmp.richAfter+'. אם תחיל, העיצוב שלא חזר יאבד מהמצגת הזו. אין עותק נפרד של המקור: ביטול (Ctrl+Z) מחזיר אותו רק בעורך הפתוח הזה, עד שתרענן או תסגור. כדי לשמור את שניהם, בחר "יצירת עותק נסקר".','The current deck has '+cmp.richBefore+' text box(es) with formatting inside the text (bold, color and so on); the reply has '+cmp.richAfter+'. If you apply, formatting that did not come back is lost from this deck. There is no separate copy of the original: Undo (Ctrl+Z) restores it only in this open editor, until you reload or close. To keep both, use "Create reviewed copy".'):tx('במצגת המקורית '+cmp.richBefore+' תיבות עם עיצוב בתוך הטקסט (מודגש, צבע וכד׳), ובתשובה '+cmp.richAfter+'. העיצוב הזה לא חזר מהתשובה בכל מקום. המקור לא השתנה: אפשר להעתיק ממנו.','The original has '+cmp.richBefore+' text box(es) with formatting inside the text (bold, color and so on); the reply has '+cmp.richAfter+'. That formatting did not come back everywhere. The original is unchanged, so you can copy from it.');slot.append(r)}
  if(applyMode){const pv=document.createElement('p');pv.className='guide-note guide-warn';pv.id='changeReviewProvenance';pv.textContent=tx('ההשוואה היא מול ההעתקה האחרונה שהצליחה בזרימה הזו; העתקה חדשה מחליפה את נקודת ההשוואה. מקור התשובה שהודבקה לא מאומת: ייתכן שהיא נכתבה למצגת אחרת או להעתקה ישנה. בדוק שהיא מתאימה להעתקה האחרונה, או ייבא אותה בנפרד כפרויקט חדש.','The comparison is against the last successful copy in this flow; a new copy replaces that reference. The origin of the pasted reply is not verified: it may have been written for another deck or an older copy. Check that it matches that last copy, or import it separately as a new project instead.');if(codeState==='match'){pv.textContent=tx('ההשוואה היא מול ההעתקה האחרונה שהצליחה בזרימה הזו. קוד הבקשה שבתשובה תואם להעתקה הזו. הקוד מקשר את התשובה להעתקה, והוא לא מוכיח מי או מה כתב אותה.','The comparison is against the last successful copy in this flow. The reply\'s request code matches that copy. The code links the reply to the copy; it does not prove who or what wrote it.');pv.classList.remove('guide-warn');pv.dataset.code='match'}else if(codeState==='missing'){pv.textContent+=tx(' בתשובה אין קוד בקשה, ולכן אי אפשר לקשר אותה להעתקה.',' The reply has no request code, so it cannot be linked to that copy.');pv.dataset.code='missing'}slot.append(pv)}
  const lim=document.createElement('p');lim.className='guide-note';lim.id='changeReviewLimits';lim.textContent=tx('ההשוואה והבדיקה האוטומטית אינן שופטות אם תוכן רלוונטי, נכון או יפה, ואינן מזהות תיבה מיותרת שאינה מסומנת. עבור על כל שקופית בעצמך. הרשימה אינה ממצה: היא מכסה טקסט, רשימות, הערות דובר, חיתוך, סיבוב ומקור של תמונות, גודל, מיקום, עיצוב נפוץ, רקע והערות לפי מזהה.','This comparison and the automated review cannot judge whether content is relevant, correct or good-looking, and cannot find an unneeded box that was not flagged. Go through each slide yourself. The list is not exhaustive: it covers text, lists, speaker notes, picture crop, rotation and source, size, position, common style, background and comments by id.');slot.append(lim);
  const row=document.createElement('div');row.className='modal-actions';const ok=document.createElement('button');ok.className='modal-primary';ok.id='changeReviewClose';ok.textContent=tx('סגור','Close');ok.onclick=close;const qa=document.createElement('button');qa.className='modal-secondary';qa.textContent=tx('בדיקת איכות','Quality review');qa.onclick=()=>{close();showQualityReview()};
  if(applyMode){
   ok.id='changeReviewCancel';ok.className='modal-secondary';ok.textContent=tx('ביטול, בלי שינוי','Cancel, change nothing');
   const ap=document.createElement('button');ap.className='modal-primary';ap.id='changeReviewApply';ap.textContent=tx('החל על המצגת הזו','Apply to this deck');
   if(orphAck){ap.disabled=true;orphAck.onchange=()=>{ap.disabled=!orphAck.checked}}
   ap.onclick=()=>{
    if(!admitted()){stale();return}
    if(orphAck&&!orphAck.checked)return;
    // Apply only to exactly the revision that was sent. Anything else (edit, project switch, held storage) refuses and changes nothing.
    if(heldState||lossyHold){toast(tx('הספרייה חסומה כרגע. שום דבר לא שונה.','The library is held right now. Nothing was changed.'));return}
    if(projectId!==base.projectId||(base.scope?scopeStale():JSON.stringify(stampSchema(doc))!==JSON.stringify(base.before))){toast(base.scope?tx('השקופיות שנבחרו השתנו מאז ההעתקה ל־AI, ולכן לא הוחלף דבר. עריכות בשקופיות אחרות לא מפריעות. העתק שוב את השקופיות המעודכנות.','The selected slides changed since they were copied for your AI, so nothing was replaced. Edits to other slides do not matter. Copy the updated slides again.'):tx('המצגת השתנתה מאז ההעתקה ל־AI, ולכן לא הוחלף דבר. אפשר לייבא את התשובה כפרויקט חדש.','This deck changed since it was copied for your AI, so nothing was replaced. You can still import the reply as a new project.'));return}
    if(base.scope&&(scopeIdClash(incoming,doc,base.scope.ids)||scopeReattach(incoming,doc,base.scope.ids))){toast(tx('מאז הסקירה נוסף או שונה מזהה בשקופיות אחרות והוא מתנגש עם התשובה. לא הוחלף דבר. העתק שוב את השקופיות.','Since the review, another slide now uses an id that clashes with the reply. Nothing was replaced. Copy the slides again.'));return}
    if(!base.scope)clearDeckPalettes();commit(()=>{slideMulti.clear();doc=base.scope?mergeScoped(doc,incoming,base.scope.ids):normalizeDocument(incoming);publishNotice(incoming);slideIndex=Math.min(slideIndex,doc.slides.length-1);clearSelection();inspectorMode='slide'},{label:tx('ייבוא מצגת','Import deck')});
    close();toast(tx('התשובה הוחלה על המצגת הזו. ביטול (Ctrl+Z) מחזיר את הקודמת, רק עד רענון או סגירה.','Reply applied to this deck. Undo (Ctrl+Z) restores the previous one, only until you reload or close.'));
   };
   // C4: keep the original untouched and create the reviewed reply as a separate project (existing createNewProject path: held/stale/failed-save guards, no overwrite).
   const cp=document.createElement('button');cp.className='modal-secondary';cp.id='changeReviewCopy';cp.type='button';cp.textContent=tx('יצירת עותק נסקר, המקור נשאר','Create reviewed copy, keep the original');
   let copying=false,createdId=null; // createdId: a copy that is durably committed but not open (late hold, failed load, edit, or a failure after install). A retry opens THAT project and never creates another.
   const unlock=()=>{copying=false;cp.disabled=false;ap.disabled=false};
   const done=(msgHe,msgEn)=>{createdId=null;close();toast(tx(msgHe,msgEn))};
   cp.onclick=async()=>{
    if(copying)return;
    if(!admitted()){stale();return}
    if(heldState||lossyHold){toast(tx('הספרייה חסומה כרגע. שום דבר לא שונה.','The library is held right now. Nothing was changed.'));return}
    copying=true;cp.disabled=true;ap.disabled=true;
    try{
     if(createdId){
      // Reconcile first: adopt the already-committed copy (same id), never create a second one. Opening it replaces nothing, so the stale-deck check below does not apply.
      let e,loadErr=false;try{e=await projectStore.load(createdId)}catch(x){loadErr=true}
      if(loadErr){toast(tx('לא ניתן לאמת את העותק שנוצר. נסה שוב. לא נוצר עותק נוסף.','Cannot verify the copy created earlier. Try again. No second copy was made.'));unlock();return}
      if(e){
       let ok=false;try{ok=await activateProject(createdId)}catch(x){ok=projectId===createdId}   // a failure after install still leaves the copy open
       if(ok||projectId===createdId){done('העותק שנוצר קודם נפתח, בלי עותק נוסף. המצגת המקורית נשארה בספרייה.','Opened the reviewed copy created earlier, no duplicate. The original deck stays in the library.');return}
       toast(tx('העותק שנוצר קודם עדיין לא נפתח (הספרייה חסומה או שהמצב השתנה). נסה שוב. לא נוצר עותק נוסף.','The copy created earlier is not open yet (library held or state changed). Try again. No second copy will be made.'));unlock();return}
      createdId=null; // it is gone from the store: fall through to a normal create
     }
     if(projectId!==base.projectId||JSON.stringify(stampSchema(doc))!==JSON.stringify(base.before)){toast(tx('המצגת השתנתה מאז ההעתקה ל־AI, ולכן לא נוצר עותק. אפשר לייבא את התשובה כפרויקט חדש.','This deck changed since it was copied for your AI, so no copy was made. You can still import the reply as a new project.'));unlock();return}
     // createNewProject saves the open deck first only when its stored copy differs (the user's own edits, never the reply). Reply content is never written to the original's record.
     createOutcome={id:null,installed:false};lastCreatedOrphan=null;
     let made=false,threw=false,counterRefresh=null;
     try{made=await createNewProject(incoming,{preserveUnchangedSource:true,onCounterRefresh:pending=>{counterRefresh=pending;}})}catch(error){threw=true}
     const oc=createOutcome;
     if(oc.id){
      // Something was committed. Report from the durable outcome, not from the boolean or the exception.
      if(oc.installed&&projectId===oc.id){
       const warning=['נוצר עותק נסקר והוא פתוח, אבל רענון הספרייה נכשל (המונה עלול להיות לא מעודכן). המצגת המקורית נשארה בספרייה.','The reviewed copy was created and is open, but refreshing the library failed (the counter may be stale). The original deck is in the library.'];
       const success=['נוצר עותק נסקר כפרויקט נפרד. המצגת המקורית נשארה בספרייה ללא שינוי.','Reviewed copy created as a separate project. The original deck is unchanged in the library.'];
       const installedId=oc.id,installedDoc=doc,installedEpoch=rgEpoch;
       done(...(threw?warning:success));
       // Report a failed cosmetic read only for this still-open reviewed copy. Never delay installation or retry creation.
       if(!threw&&counterRefresh)void counterRefresh.catch(()=>{
        if(!heldState&&projectId===installedId&&doc===installedDoc&&rgEpoch===installedEpoch)toast(tx(...warning));
       });
       return;
      }
      createdId=oc.id;lastCreatedOrphan=null;
      if(threw)toast(tx('העותק נוצר ונשמר אך לא נפתח. לחץ שוב כדי לפתוח אותו, בלי ליצור עותק נוסף.','The copy was created and saved but not opened. Press again to open it; no second copy will be made.'));
      unlock();return}
     if(made){done('נוצר עותק נסקר כפרויקט נפרד. המצגת המקורית נשארה בספרייה ללא שינוי.','Reviewed copy created as a separate project. The original deck is unchanged in the library.');return}
     if(threw)toast(tx('יצירת העותק נכשלה. לא נוצר עותק והמצגת המקורית לא שונתה.','Creating the copy failed. No copy was created and the original deck was not changed.'));
    }catch(error){toast(tx('הפעולה נכשלה. בדוק את הספרייה לפני ניסיון נוסף.','The action failed. Check the library before trying again.'))}
    unlock();
   };
   if(base.scope)row.append(ap,ok,qa);else row.append(ap,cp,ok,qa);slot.append(row);reviewLayout(slot,row);return;
  }
  row.append(ok,qa);slot.append(row);reviewLayout(slot,row);
 });
}
// C1: what the wizard asked for, kept only for this one import (session, never saved). Compared with what actually came back; a mismatch is reported, nothing is changed or translated.
function intentMismatch(deck,intent){
 if(!intent)return[];const out=[],sl=(deck&&deck.slides)||[];
 if(sl.length!==intent.slides)out.push(tx('מספר שקופיות: ביקשת '+intent.slides+', התקבלו '+sl.length+'.','Slide count: you asked for '+intent.slides+', the reply has '+sl.length+'.'));
 let he=0,la=0;for(const x of sl)for(const o of (x.objects||[])){const t=[o.text,...(o.paragraphs||[]).flatMap(p=>(p.runs||[]).map(r=>r.text))].filter(Boolean).join(' ');he+=(t.match(/[\u05D0-\u05EA]/g)||[]).length;la+=(t.match(/[A-Za-z]/g)||[]).length}
 // Script check only (Hebrew vs Latin letters). It cannot tell English from French or any other Latin-script language, and it is not a language verification.
 if(he+la>=20){const hs=he/(he+la),ask=intent.deckLang==='he'?'עברית':'אנגלית',askEn=intent.deckLang==='he'?'Hebrew':'English';
  if(intent.deckLang==='he'&&hs<.5)out.push(tx('כתב הטקסט: ביקשת עברית, אבל רוב האותיות בטקסט הן לטיניות (יכול להיות אנגלית, צרפתית או שפה אחרת). זו בדיקת כתב בלבד ולא אימות שפה.','Text script: you asked for Hebrew, but most letters in the text are Latin script (could be English, French or another language). This is a script check only, not a language check.'));
  else if(intent.deckLang==='en'&&hs>=.5)out.push(tx('כתב הטקסט: ביקשת אנגלית, אבל רוב האותיות בטקסט הן עבריות. זו בדיקת כתב בלבד ולא אימות שפה.','Text script: you asked for English, but most letters in the text are Hebrew script. This is a script check only, not a language check.'));
  else if(Math.min(hs,1-hs)>=.25)out.push(tx('כתב הטקסט מעורב: אותיות עבריות ולטיניות יחד. כדאי לבדוק שזו הכוונה. זו בדיקת כתב בלבד ולא אימות שפה.','Text script is mixed: Hebrew and Latin letters together. Check this is intended. This is a script check only, not a language check.'))}
 return out;
}
function showJSONImport(base=null,intent=null,prefill=''){if(heldState)return;
  openModal(tx('ייבוא מצגת מ־AI','Import a deck from an AI'),
  (base&&base.projectId&&base.projectId===projectId)?tx('הדבק JSON של מצגת. "ייבוא כפרויקט חדש" משאיר את המצגת הפעילה כמות שהיא. "סקירה והחלה" מציג את השינויים ורק אחרי אישור מחליף את המצגת הפעילה, ללא עותק נפרד (ביטול מחזיר רק בעורך הפתוח).','Paste deck JSON. "Import as new project" leaves the active deck as it is. "Review, then apply" shows the changes and only after you confirm replaces the active deck, with no separate copy (Undo restores it only in this open editor).'):tx('הדבק JSON של מצגת. הייבוא ייצור פרויקט חדש ולא ימחק את המצגת הפעילה.','Paste deck JSON. Import creates a separate project without replacing the active deck.'),
  (slot,close)=>{
    const input=document.createElement('textarea');
    input.placeholder='{ "schemaVersion": 1, "title": "...", "slides": [...] }';
    if(prefill)input.value=String(prefill);
    slot.appendChild(input);
    const pick=document.createElement('input');pick.type='file';pick.accept='.json,.txt,.md,text/plain,application/json';pick.id='jsonReplyFile';pick.setAttribute('aria-label',tx('טעינת תשובת AI מקובץ טקסט','Load an AI reply from a text file'));
    let readGen=0,readPending=0;input.addEventListener('input',()=>{readGen++;if(readPending){readPending=0;setBusy(false)}});
    const setBusy=(b)=>{[...slot.querySelectorAll('button')].forEach(x=>{if(x.id==='importReviewApply'||x.classList.contains('modal-primary')){x.disabled=b;x.setAttribute('aria-busy',b?'true':'false')}})};
    pick.onchange=async()=>{const f=pick.files&&pick.files[0];if(!f)return;const my=++readGen;if(f.size>2000000){if(readPending){readPending=0;setBusy(false)}toast(tx('הקובץ גדול מ־2MB. הדבק רק את בלוק ה־JSON.','The file is over 2 MB. Paste only the JSON block.'));pick.value='';return}readPending=my;setBusy(true);let t;try{t=await f.text()}catch(e){if(my===readGen&&slot.isConnected){readPending=0;setBusy(false);pick.value='';toast(tx('לא ניתן לקרוא את הקובץ.','The file could not be read.'))}return}if(my!==readGen||!slot.isConnected){return}input.value=t;readPending=0;setBusy(false);pick.value=''};
    slot.appendChild(pick);
    const row=document.createElement('div');row.className='modal-actions';
    const button=document.createElement('button');button.className='modal-primary';
    button.textContent=tx('ייבוא כפרויקט חדש','Import as new project');
    const run=async(mode)=>{
      if(readPending){toast(tx('הקובץ עדיין נטען. המתן לסיום לפני הייבוא.','The file is still loading. Wait for it to finish before importing.'));return}
      clearTimeout(toastTimer);$('toast').classList.remove('visible'); // a new attempt supersedes any earlier message
      try{
        const found=extractAiJson(input.value);
        if(found.error){toast(found.error==='empty'?tx('הדבק כאן את תשובת ה־AI.','Paste the AI reply here.'):found.error==='several'?tx('נמצאו '+found.count+' בלוקי קוד בטקסט. הדבק רק את בלוק ה־JSON הסופי שאתה רוצה לייבא.','Found '+found.count+' code blocks in the text. Paste only the one final JSON block you want to import.'):found.error==='none'?tx('הטקסט אינו JSON תקין ואין בו בלוק קוד יחיד. הדבק רק את ה־JSON, או את בלוק הקוד שה־AI החזיר. ','The text is not valid JSON and has no single code block. Paste only the JSON, or the code block the AI returned. ')+found.message:tx('JSON לא תקין: ','Invalid JSON: ')+found.message+tx(' (בקש מה־AI: "החזר שוב רק JSON תקין, בלי גרשיים מתולתלים ובלי פסיק אחרון").',' (ask the AI: "return only valid JSON again, with straight quotes and no trailing commas").'));return}
        if(found.outside&&found.outside.length>3000){toast(tx('יש יותר מ־3000 תווים מחוץ לבלוק הקוד, ולא אציג אותם בחלון אישור. הדבק רק את בלוק ה־JSON.','More than 3000 characters sit outside the code block, too much to confirm safely. Paste only the JSON block.'));return}
        if(found.outside&&!window.confirm(tx('בטקסט שהדבקת יש גם טקסט מחוץ לבלוק הקוד. ייובא רק בלוק הקוד, והטקסט הזה לא ייכנס למצגת:\n\n','Your paste also has text outside the code block. Only the code block is imported; this text will not go into the deck:\n\n')+found.outside+tx('\n\nלייבא את בלוק הקוד?','\n\nImport the code block?')))return;
        let raw=found.value;
        // C4 correlation: the echoed request code is read and stripped before any validation, so it is never part of the deck. Correlation only, not authorship.
        let echo;if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&Object.prototype.hasOwnProperty.call(raw,'requestCode')){echo=raw.requestCode;delete raw.requestCode}
        const codeState=!(base&&base.code)?'none':echo===undefined?'missing':(echo===base.code?'match':'mismatch');
        if(codeState==='mismatch'&&mode==='apply'){toast(tx('הקוד שבתשובה שונה מההעתקה האחרונה. ייתכן שהיא נכתבה להעתקה אחרת או למצגת אחרת. לא נפתחה סקירה ולא שונה דבר. אפשר לייבא אותה בנפרד כפרויקט חדש.','The reply\'s request code differs from the last copy, so it may belong to another copy or deck. No review was opened and nothing changed. You can import it separately as a new project.'));return}
        if(base&&base.scope){
          if(mode!=='apply'){toast(tx('התשובה הזו מכסה רק שקופיות נבחרות ואפשר רק לסקור ולהחיל אותה. לא שונה דבר.','This reply covers only selected slides, so it can only be reviewed and applied. Nothing changed.'));return}
          if(codeState!=='match'){toast(tx('לתשובה על שקופיות נבחרות חייב להיות קוד בקשה תואם. לא נפתחה סקירה ולא שונה דבר.','A reply for selected slides must carry the matching request code. No review was opened and nothing changed.'));return}
          const rs=raw&&Array.isArray(raw.slides)?raw.slides.map(x=>x&&typeof x==='object'?x.id:undefined):null,want=base.scope.ids;
          if(!rs||rs.length!==want.length||rs.some((v,i)=>v!==want[i])){toast(tx('התשובה חייבת לכלול בדיוק את השקופיות שנבחרו, באותם מזהים ובאותו סדר, בלי להוסיף, למחוק או לסדר מחדש. לא נפתחה סקירה ולא שונה דבר.','The reply must contain exactly the selected slides, with the same ids in the same order: no added, deleted or reordered slides. No review was opened and nothing changed.'));return}
        }
        const importLosses=[];
        if(base&&base.tokenized){let bad=false;(function w(o){if(Array.isArray(o))o.forEach(w);else if(o&&typeof o==='object'){if(o.type==='image'&&typeof o.src==='string'&&/^data:image\//i.test(o.src))bad=true;Object.values(o).forEach(w)}})(raw);
          if(bad){toast(tx('התשובה מכילה קובץ תמונה חדש במקום הפניה. בזרימה הזו התמונות נשארות במחשב ואינן מוחלפות על ידי ה־AI. לא שונה דבר.','The reply contains new picture data instead of a reference. In this flow pictures stay on your device and the AI cannot replace them. Nothing changed.'));return}}
        const hasTok=hasAssetToken(raw);
        if(hasTok){if(codeState!=='match'||!base||!base.before){toast(tx('בתשובה יש הפניות לתמונות (asset:) אבל אין קוד בקשה תואם להעתקה האחרונה. לא נשחזרו תמונות ולא שונה דבר.','The reply has image references (asset:) but no matching request code for the last copy. No images were restored and nothing changed.'));return}
          const rs=restoreAssets(raw,base.before);if(rs.error){toast(tx('הפניה לתמונה לא מוכרת, כפולה או לא תקינה. הייבוא נעצר ולא שונה דבר.','An image reference is unknown, duplicated or invalid. Import stopped; nothing changed.'));return}raw=rs.value}
        let incoming;
        // Validation failures keep the "Invalid JSON" label with their detail. Anything after validation (merge, create, render) can fail after state changed, so it gets a neutral label below.
        try{incoming=loadImport(raw,importLosses)}catch(error){toast(tx('JSON לא תקין: ','Invalid JSON: ')+error.message);return}
        if(incoming&&base&&base.comments&&base.before.comments?.length){
          // Comments the AI left out come back exactly as they were, never counted as resolved. Over the cap nothing is truncated: the import is refused and the pasted text stays.
          const merged=window.AIStudioCommentOps.mergeOmitted(base.before.comments,incoming.comments||[]);
          if(merged.error){toast(tx('לא ניתן לייבא: ההערות שהחזרת וההערות שהיו קודם יחד חורגות מהמקסימום ('+merged.max+'). הטקסט שהדבקת נשמר. מחק הערות ישנות ונסה שוב.','Cannot import: the returned comments plus the original ones exceed the maximum ('+merged.max+'). Your pasted text is kept. Delete some old comments and try again.'));return}
          base.restored=merged.restored;incoming.comments=merged.comments;const keptNotice=noticeFor.get(incoming);incoming=stampSchema(incoming);if(keptNotice)noticeFor.set(incoming,keptNotice);
        }
        if(incoming&&base&&base.scope){if(scopeIdClash({slides:raw.slides},doc,base.scope.ids)||scopeIdClash(incoming,doc,base.scope.ids)){toast(tx('התשובה משתמשת במזהה (שקופית או אובייקט) ששייך לשקופית אחרת, שמופיע פעמיים או שחסר. לא נפתחה סקירה ולא שונה דבר.','The reply uses an id (slide or object) that belongs to another slide, appears twice, or is missing. No review was opened and nothing changed.'));return}if(scopeReattach(incoming,doc,base.scope.ids)){toast(tx('התשובה מחזירה מזהה שהערה שכבר אבדה את היעד שלה הייתה מצביעה אליו. כדי לא להצמיד הערה למשהו אחר, לא נפתחה סקירה ולא שונה דבר.','The reply reuses an id that a comment with a deleted target pointed to. To avoid silently re-attaching a comment, no review was opened and nothing changed.'));return}}
        if(mode==='apply'){if(incoming){close();showChangeReview(base,raw,incoming,importLosses,true,codeState)}return}
        if(incoming&&await createNewProject(incoming)){close();toast(tx('פרויקט חדש יובא לספרייה','Imported as a separate project'));if(base&&codeState==='mismatch')toast(tx('הקוד שבתשובה שונה מההעתקה האחרונה, ולכן לא נפתחה השוואה מולה.','The reply\'s request code differs from the last copy, so no comparison against it was opened.'));else if(base)showChangeReview(base,raw,incoming,importLosses,false,codeState);else{const mm=intentMismatch(incoming,intent);if(mm.length)openModal(tx('התשובה שונה ממה שביקשת','The reply differs from what you asked'),mm.join(' ')+tx(' המצגת יובאה כפרויקט חדש כפי שהתקבלה, בלי תרגום או שינוי. המצגת הקודמת נשארת בספרייה ללא שינוי. אפשר לערוך כאן, או לחזור למדריך ולבקש שוב.',' The deck was imported as a new project exactly as received, with no translation or change. Your previous deck is unchanged in the library. Edit it here, or go back to the guide and ask again.'),(slot,close2)=>{const r=document.createElement('div');r.className='modal-actions';const b=document.createElement('button');b.id='intentMismatchOk';b.className='modal-primary';b.textContent=tx('הבנתי','OK');b.onclick=close2;r.append(b);slot.append(r)})}}
      }catch(error){toast(tx('הייבוא נכשל: ','Import failed: ')+error.message);}
    };
    button.onclick=()=>run('new');
    if(!(base&&base.scope))row.append(button);
    if(base&&base.projectId&&base.projectId===projectId){const rv=document.createElement('button');rv.className='modal-secondary';rv.id='importReviewApply';rv.textContent=tx('סקירה והחלה על המצגת הזו','Review, then apply to this deck');rv.onclick=()=>run('apply');row.append(rv)}
    slot.append(row);
  });
 }
 function wire(){
 wireThumbnailReorder();
 $('newDeckBtn').onclick=newDeck;$('projectsBtn').onclick=showProjects;
 
 const SLIDE_LAYOUTS=[
  ['title',['שקופית פתיחה','Title slide'],['כותרת גדולה ושורת משנה','Large title and a subtitle']],
  ['body',['כותרת וטקסט','Title and text'],['כותרת עם גוף טקסט רחב','A title with one wide text block']],
  ['two',['שני טורים','Two columns'],['כותרת ושני בלוקים של טקסט','A title and two text blocks']],
  ['section',['פתיחת פרק','Section divider'],['פס צבע וכותרת פרק','An accent bar and a section title']],
  ['statement',['משפט מרכזי','Key statement'],['משפט אחד גדול במרכז','One large statement in the middle']],
  ['blank',['שקופית ריקה','Blank slide'],['בלי אלמנטים','No elements']]
 ];
 function layoutObjects(kind){
  const dk=(h,e)=>doc.locale==='en-US'?e:h,d=textDir(doc.locale),rtl=d.dir==='rtl',C='#1A2943',M='#3B4660';
  const T=(v,x,y,w,h,size,color,weight)=>text(v,x,y,w,h,size,color,weight,d);
  const title=dk('כותרת השקופית','Slide title'),body=dk('כתוב כאן את הטקסט','Write your text here');
  const A='#6259DF',P='#ECEAFB',BODY='#3B4660',X=(x,w)=>rtl?1280-x-w:x;
  const bar=(x,y,w,h)=>shape(X(x,w),y,w,h,A,h/2);
  if(kind==='title')return[bar(105,196,120,10),{...T(dk('כותרת המצגת','Presentation title'),X(105,1030),226,1030,130,72,C,700),isTitle:true},T(dk('שורת משנה','Subtitle'),X(105,900),376,900,70,32,M,400)];
  if(kind==='body')return[{...T(title,X(105,1030),70,1030,100,56,C,700),isTitle:true},bar(105,176,120,8),T(body,X(105,1030),216,1030,380,34,BODY,400)];
  if(kind==='two')return[{...T(title,X(105,1030),70,1030,100,56,C,700),isTitle:true},bar(105,176,120,8),shape(X(105,520),216,520,380,P,20),shape(X(655,520),216,520,380,P,20),T(body,X(135,460),246,460,320,30,BODY,400),T(body,X(685,460),246,460,320,30,BODY,400)];
  if(kind==='section')return[shape(rtl?1224:0,0,56,720,A,0),{...T(dk('כותרת הפרק','Section title'),rtl?105:140,250,1035,200,64,C,700),isTitle:true}];
  if(kind==='statement')return[bar(590,236,100,10),text(dk('המשפט המרכזי שלך','Your key statement'),140,290,1000,160,60,C,700,{...d,align:'center',isTitle:true})];
  return[];
 }
 // Ready-made sets: a short run of layout slides with real headings, added after the current slide in one undo step. Plain layouts only, every element editable.
 const SLIDE_SETS=[
  ['update',['עדכון עבודה','Work update'],['פתיחה, סדר יום, התקדמות, מסר מרכזי וצעדים הבאים','Title, agenda, progress, key message and next steps'],[['title',['עדכון עבודה','Work update']],['body',['סדר היום','Agenda']],['two',['מה הושג ומה הבא','Done and next']],['statement',['המסר המרכזי','Key message'],['כתבו כאן את המסר המרכזי במשפט אחד','Write the one message you want remembered']],['body',['צעדים הבאים','Next steps']]]],
  ['pitch',['הצגת רעיון','Idea pitch'],['פתיחה, הבעיה, הפתרון, התוכנית ובקשה','Title, problem, solution, plan and the ask'],[['title',['הרעיון שלנו','Our idea']],['statement',['הבעיה','The problem'],['תארו את הבעיה במשפט אחד','Describe the problem in one sentence']],['two',['הפתרון והיתרונות','Solution and benefits']],['body',['התוכנית','The plan']],['body',['מה אנחנו מבקשים','What we ask']]]],
  ['talk',['הרצאה או שיעור','Talk or lesson'],['פתיחה, פרקים, נקודות עיקריות וסיכום','Title, sections, main points and a summary'],[['title',['נושא ההרצאה','Talk title']],['section',['חלק ראשון','Part one']],['body',['הנקודות העיקריות','Main points']],['section',['חלק שני','Part two']],['two',['השוואה','Compare']],['statement',['סיכום','Summary'],['סכמו את ההרצאה במשפט אחד','Sum up the talk in one sentence']]]]
 ];

// C3: "Project status report" family. Real sample content (replace it), built only from the existing text and rectangle objects, so everything stays editable and exports to PPTX. State is always spelled out in words, never by color alone.
function statusSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB',G='#1E7A4C',Y='#8A5A00',R='#B23A2E';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=(t)=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};inheritPalette(sl);return sl};
 const out=[];
 // 1 title
 out.push(mk(dk('דוח סטטוס פרויקט','Project status report'),[S(105,196,120,10,A,5),{...T(dk('דוח סטטוס פרויקט','Project status report'),105,226,1030,130,72,C,700),isTitle:true},T(dk('מיגרציית אטלס · שבוע 14 · הוכן על ידי דנה לוי','Atlas migration · Week 14 · Prepared by Dana Levi'),105,376,1030,60,30,M,400),S(105,480,380,60,P,30),T(dk('מצב כללי: בלו"ז','Overall: On track'),125,490,340,40,28,G,700)]));
 // 2 glance
 const cards=[[dk('לוח זמנים','Schedule'),dk('בלו"ז','On track'),G,dk('אבן דרך אחת מתוך ארבע הושלמה','One of four milestones done')],[dk('תקציב','Budget'),dk('בסיכון','At risk'),Y,dk('8% מעל התכנון בגלל רישוי ענן','8% over plan because of cloud licences')],[dk('היקף','Scope'),dk('בלו"ז','On track'),G,dk('ללא שינויים מאז אישור התכנית','No changes since the plan was approved')]];
 const g=head(dk('איפה אנחנו עומדים','Where we stand'));
 cards.forEach((c,i)=>{const x=105+i*350;g.push(S(x,216,330,270,P,20),T(c[0],x+25,236,280,40,26,M,400),T(c[1],x+25,290,280,60,44,c[2],700),T(c[3],x+25,370,280,90,24,M,400))});
 g.push(T(dk('המסר: נשארים בלו"ז אם נאשר היום את תוספת הרישוי.','Message: we stay on schedule if we approve the licence top-up today.'),105,516,1030,100,30,C,700));
 out.push(mk(dk('איפה אנחנו עומדים','Where we stand'),g));
 // 3 data
 const rows=[[dk('תכנון','Design'),100,100],[dk('פיתוח','Build'),65,80],[dk('בדיקות','Testing'),25,40],[dk('הכנה להשקה','Launch prep'),10,20]];
 const dt=head(dk('התקדמות מול התוכנית','Progress against plan'));
 rows.forEach((r,i)=>{const y=216+i*92;dt.push(T(r[0],105,y,240,44,28,C,700),S(360,y+8,440,24,P,12),S(360,y+8,Math.max(24,Math.round(r[1]*4.4)),24,A,12),S(358+Math.round(r[2]*4.4),y+2,4,36,C,0),T(dk('בפועל '+r[1]+'% · בתוכנית '+r[2]+'%','Actual '+r[1]+'% · Plan '+r[2]+'%'),820,y,315,44,22,M,400))});
 dt.push(T(dk('הפס הכהה הוא היעד לפי התוכנית. הנתונים הם דוגמה: החליפו אותם בנתוני הפרויקט.','The dark tick is the plan target. Sample numbers: replace them with your project data.'),105,596,1030,40,20,M,400));
 out.push(mk(dk('התקדמות מול התוכנית','Progress against plan'),dt));
 // 4 milestones
 const ms=[[dk('תכנון סופי','Final design'),dk('הושלם','Done'),dk('14 בפברואר','14 Feb'),G],[dk('סיום פיתוח','Build complete'),dk('בביצוע','In progress'),dk('28 במרץ','28 Mar'),Y],[dk('בדיקות קבלה','Acceptance tests'),dk('מתוכנן','Planned'),dk('18 באפריל','18 Apr'),M],[dk('השקה','Launch'),dk('מתוכנן','Planned'),dk('5 במאי','5 May'),M]];
 const tl=head(dk('אבני דרך','Milestones'));
 tl.push(S(105,346,1030,8,P,4));
 ms.forEach((m,i)=>{const x=105+i*270;tl.push(S(x,334,32,32,m[3],16),T(m[2],x,270,250,44,28,C,700),T(m[0],x,386,250,50,28,C,700),T(m[1],x,440,250,44,26,m[3],700))});
 out.push(mk(dk('אבני דרך','Milestones'),tl));
 // 5 comparison
 const cmp=head(dk('סיכונים והחלטות','Risks and decisions'));
 const col=(x,title,items)=>{cmp.push(S(x,216,500,340,P,20),T(title,x+30,236,440,50,34,C,700));items.forEach((it,i)=>cmp.push(T(it,x+30,306+i*110,440,90,26,M,400)))};
 col(105,dk('סיכונים','Risks'),[dk('1. עיכוב באישור רישוי הענן (השפעה: שבוע)','1. Cloud licence approval may slip (impact: one week)'),dk('2. עומס על צוות הבדיקות באפריל','2. The test team is overloaded in April')]);
 col(635,dk('החלטות נדרשות','Decisions needed'),[dk('לאשר תוספת רישוי של 12,000 ₪','Approve the 12,000 licence top-up'),dk('לבחור חלון השקה: 5 או 12 במאי','Choose a launch window: 5 or 12 May')]);
 out.push(mk(dk('סיכונים והחלטות','Risks and decisions'),cmp));
 // 6 next steps + closing
 const ns=[[dk('לאשר תוספת רישוי','Approve the licence top-up'),dk('דנה לוי','Dana Levi'),dk('15 במרץ','15 Mar')],[dk('לסיים בדיקות אינטגרציה','Finish integration tests'),dk('רון כהן','Ron Cohen'),dk('28 במרץ','28 Mar')],[dk('להכין תוכנית השקה','Prepare the launch plan'),dk('מיכל אבני','Michal Avni'),dk('10 באפריל','10 Apr')]];
 const nx=head(dk('צעדים הבאים','Next steps'));
 ns.forEach((r,i)=>{const y=216+i*100;nx.push(S(105,y,1030,80,P,16),T(r[0],130,y+16,540,48,28,C,700),T(r[1],690,y+16,230,48,26,M,400),T(r[2],930,y+16,185,48,26,M,400))});
 nx.push(S(105,540,1030,80,A,20),T(dk('שאלות והחלטות: בערוץ הפרויקט','Questions and decisions: in the project channel'),130,556,980,48,30,'#FFFFFF',700));
 out.push(mk(dk('צעדים הבאים','Next steps'),nx));
 return out;
}
// C3: "Meeting notes and action items" family. Real sample content (replace it), built only from the existing text and rectangle objects (no new model object, no new export path).
function meetingSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=(t)=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};inheritPalette(sl);return sl};
 const out=[];
 out.push(mk(dk('סיכום פגישה','Meeting notes'),[S(105,196,120,10,A,5),{...T(dk('סיכום פגישה','Meeting notes'),105,226,1030,130,72,C,700),isTitle:true},T(dk('סנכרון צוות המוצר · יום ג׳ בבוקר · רשמה: דנה לוי','Product team sync · Tuesday morning · Notes by Dana Levi'),105,376,1030,60,30,M,400),S(105,480,520,60,P,30),T(dk('משתתפים: דנה, יואב, מיכל, רון','Attendees: Dana, Yoav, Michal, Ron'),125,490,480,40,26,A,700)]));
 const ag=head(dk('סדר היום','Agenda'));
 [[dk('סיכום מהפגישה הקודמת','Review of last meeting'),dk('5 דק׳','5 min')],[dk('התקדמות בגרסה החדשה','Progress on the new release'),dk('15 דק׳','15 min')],[dk('משוב מלקוחות','Customer feedback'),dk('10 דק׳','10 min')],[dk('חלוקת משימות','Assigning tasks'),dk('10 דק׳','10 min')]].forEach((r,i)=>{const y=216+i*100;ag.push(S(105,y,1030,80,P,16),T(String(i+1),130,y+16,60,48,30,A,700),T(r[0],200,y+16,640,48,28,C,700),T(r[1],880,y+16,230,48,26,M,400))});
 out.push(mk(dk('סדר היום','Agenda'),ag));
 const dc=head(dk('דיון והחלטות','Discussion and decisions'));
 const col=(x,title,items)=>{dc.push(S(x,216,500,340,P,20),T(title,x+30,236,440,50,34,C,700));items.forEach((t,i)=>dc.push(T(t,x+30,300+i*84,440,76,24,M,400)))};
 col(105,dk('מה דנו','Discussed'),[dk('1. הגרסה החדשה מוכנה ב-80% ונותרו שתי בדיקות.','1. The release is 80% ready and two checks remain.'),dk('2. לקוחות מבקשים ייצוא ל-PPTX עם נתונים.','2. Customers ask for PPTX export with data.'),dk('3. חסר בעל תחום לתיעוד.','3. Nobody owns the documentation yet.')]);
 col(635,dk('מה הוחלט','Decided'),[dk('1. השקה ביום חמישי הבא אם הבדיקות עוברות.','1. Launch next Thursday if the checks pass.'),dk('2. ייצוא עם נתונים נכנס לגרסה שאחריה.','2. Export with data goes in the following release.'),dk('3. מיכל מובילה את התיעוד.','3. Michal leads the documentation.')]);
 out.push(mk(dk('דיון והחלטות','Discussion and decisions'),dc));
 const ac=head(dk('משימות לביצוע','Action items'));
 [[dk('להשלים שתי בדיקות אחרונות','Finish the last two checks'),dk('יואב','Yoav'),dk('עד יום ד׳','By Wed')],[dk('לכתוב מדריך למשתמשים','Write the user guide'),dk('מיכל','Michal'),dk('עד יום ה׳','By Thu')],[dk('לעדכן את הלקוחות המבקשים','Update the customers who asked'),dk('רון','Ron'),dk('עד יום ו׳','By Fri')]].forEach((r,i)=>{const y=216+i*100;ac.push(S(105,y,1030,80,P,16),T(r[0],130,y+16,560,48,28,C,700),T(r[1],700,y+16,200,48,26,A,700),T(r[2],910,y+16,200,48,26,M,400))});
 ac.push(S(105,540,1030,80,A,20),T(dk('כל משימה יוצאת עם בעלים ותאריך. הטקסט הוא דוגמה: החליפו אותו.','Every task leaves with an owner and a date. The text is a sample: replace it.'),135,556,970,48,26,'#FFFFFF',700));
 out.push(mk(dk('משימות לביצוע','Action items'),ac));
 const nx=head(dk('הפגישה הבאה','Next meeting'));
 nx.push(S(105,216,1030,200,P,20),T(dk('יום ג׳ הבא, 10:00','Next Tuesday, 10:00'),140,250,960,70,48,C,700),T(dk('נעבור על המשימות ונאשר את ההשקה.','We will go through the tasks and confirm the launch.'),140,336,960,60,28,M,400),S(105,460,1030,80,A,20),T(dk('שאלות? כתבו בערוץ הצוות','Questions? Write in the team channel'),135,476,970,48,28,'#FFFFFF',700));
 out.push(mk(dk('הפגישה הבאה','Next meeting'),nx));
 return out;
}

// C3: "Decision proposal" family. Sample wording is editable text and shapes only.
function proposalSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB',G='#1E7A4C',Y='#8A5A00',R='#B23A2E';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=(t)=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};inheritPalette(sl);return sl};
 const out=[];
 out.push(mk(dk('הצעה להחלטה','Decision proposal'),[
  S(105,196,120,10,A,5),
  {...T(dk('הצעה להחלטה','Decision proposal'),105,226,1030,130,72,C,700),isTitle:true},
  T(dk('בעלת ההחלטה: דנה לוי · 28 בנובמבר 2026','Decision owner: Dana Levi · 28 November 2026'),105,376,1030,55,30,M,400),
  S(105,480,450,60,P,30),
  T(dk('סטטוס: נדרש אישור','Status: Approval requested'),125,490,410,40,28,A,700)
 ]));
 const problem=head(dk('הבעיה ולמה עכשיו','Problem and why now'));
 problem.push(T(dk('תהליך קליטת הלקוחות איטי ולא עקבי. לפני גל ההצטרפות בינואר, עלינו לבחור שיפור שאפשר להשיק בבטחה.','Customer onboarding is slow and inconsistent. Before the January intake, we need to choose an improvement we can launch safely.'),105,206,1030,76,28,C,500));
 const facts=[
  [dk('12 ימים','12 days'),dk('חציון עד הפעלה מלאה','Median time to activation')],
  [dk('31%','31%'),dk('מהלקוחות נדרשו לעזרה נוספת','of customers needed extra help')],
  [dk('3 צוותים','3 teams'),dk('מעדכנים את אותו מידע ידנית','manually update the same information')]
 ];
 facts.forEach((f,i)=>{const x=105+i*350;problem.push(S(x,328,330,210,P,20),T(f[0],x+24,350,282,62,40,A,700),T(f[1],x+24,430,282,88,24,M,400))});
 out.push(mk(dk('הבעיה ולמה עכשיו','Problem and why now'),problem));
 const options=head(dk('האפשרויות: יתרונות וחסרונות','Options: pros and cons'));
 const choices=[
  [dk('א. להשאיר כמות שהוא','A. Keep as is'),dk('יתרון: אין עלות הקמה.','Pro: No setup cost.'),dk('חיסרון: העיכוב והעבודה הכפולה נמשכים.','Con: Delays and duplicate work continue.')],
  [dk('ב. טופס קליטה אחיד','B. Shared intake form'),dk('יתרון: השקה מהירה, פחות הזנה כפולה.','Pro: Fast launch, less duplicate entry.'),dk('חיסרון: דורש הדרכה ואחריות ברורה.','Con: Needs training and clear ownership.')],
  [dk('ג. אוטומציה מלאה','C. Full automation'),dk('יתרון: פחות טיפול ידני בהמשך.','Pro: Less manual handling long term.'),dk('חיסרון: יקרה יותר ותאריך ההשקה רחוק.','Con: Higher cost and a later launch date.')]
 ];
 choices.forEach((c,i)=>{const x=105+i*350;options.push(S(x,216,330,380,P,20),T(c[0],x+22,238,286,54,26,C,700),T(dk('יתרון','Pro'),x+22,310,286,32,21,G,700),T(c[1],x+22,346,286,82,22,M,400),T(dk('חיסרון','Con'),x+22,440,286,32,21,R,700),T(c[2],x+22,476,286,96,22,M,400))});
 out.push(mk(dk('האפשרויות: יתרונות וחסרונות','Options: pros and cons'),options));
 const rollout=head(dk('ההמלצה ותוכנית ההשקה','Recommendation and rollout'));
 rollout.push(S(105,210,1030,100,P,20),T(dk('ממליצים על אפשרות ב׳: טופס אחיד, עם בדיקה לאחר חודש.','Recommend option B: a shared intake form, with a review after one month.'),132,222,975,78,28,C,700));
 [[dk('2 בדצמבר','2 Dec'),dk('אישור בעלות ותוכן הטופס','Approve form owner and content')],[dk('9 בדצמבר','9 Dec'),dk('פיילוט עם צוות התמיכה','Pilot with the support team')],[dk('5 בינואר','5 Jan'),dk('השקה לכל הלקוחות החדשים','Launch for all new customers')]].forEach((r,i)=>{const y=340+i*86;rollout.push(S(105,y,1030,68,P,16),T(r[0],128,y+12,190,44,24,A,700),T(r[1],340,y+12,755,44,24,C,500))});
 out.push(mk(dk('ההמלצה ותוכנית ההשקה','Recommendation and rollout'),rollout));
 const close=head(dk('סיכונים וההחלטה המבוקשת','Risks and requested decision'));
 close.push(T(dk('סיכונים','Risks'),105,202,460,38,24,R,700),T(dk('הצוות עמוס בדצמבר; נתונים חסרים עלולים לעכב את הפיילוט.','December team capacity is tight; missing data could delay the pilot.'),105,244,490,74,22,M,400),T(dk('צמצום: פיילוט קטן, ובדיקת נתונים לפני ההשקה.','Mitigation: keep the pilot small and check data before launch.'),105,320,490,52,21,M,400));
 close.push(S(635,202,500,170,P,18),T(dk('ההחלטה המבוקשת','Requested decision'),660,222,450,42,27,C,700),T(dk('לאשר אפשרות ב׳ ואת ההשקה ב-5 בינואר.','Approve option B and the 5 January launch.'),660,276,450,72,24,A,700));
 [[dk('להכין את הטופס','Prepare the form'),dk('דנה לוי','Dana Levi'),dk('2 בדצמבר','2 Dec')],[dk('לאשר שדות נתונים','Approve data fields'),dk('רון כהן','Ron Cohen'),dk('4 בדצמבר','4 Dec')],[dk('להוביל את הפיילוט','Lead the pilot'),dk('מיכל אבני','Michal Avni'),dk('9 בדצמבר','9 Dec')]].forEach((r,i)=>{const y=408+i*68;close.push(S(105,y,1030,56,P,14),T(r[0],125,y+9,490,38,22,C,700),T(r[1],650,y+9,240,38,21,M,400),T(r[2],920,y+9,190,38,21,A,700))});
 out.push(mk(dk('סיכונים וההחלטה המבוקשת','Risks and requested decision'),close));
 return out;
}

// C3: "Product roadmap" family. Synthetic, editable sample content built only from existing text and rectangle objects.
function roadmapSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB',G='#1E7A4C',Y='#8A5A00';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=(t)=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};inheritPalette(sl);return sl};
 const out=[];
 out.push(mk(dk('מפת דרכים למוצר','Product roadmap'),[
  S(105,196,120,10,A,5),
  {...T(dk('מוצר Nova','Nova product'),105,226,1030,130,72,C,700),isTitle:true},
  T(dk('חוויית מוצר פשוטה, מהירה ואמינה','A simple, fast, reliable product experience'),105,376,1030,55,30,M,400),
  S(105,480,450,60,P,30),
  T(dk('תאריך יעד: [חודש ושנה]','Target date: [Month YYYY]'),125,490,410,40,28,A,700)
 ]));
 const timeline=head(dk('מפת לוח זמנים','Quarterly timeline'));
 const quarters=[
  [dk('רבעון 1','Q1'),dk('בסיס','Core setup'),dk('מודל נתונים','Data model'),dk('סקירת הרשאות','Role review'),dk('בוצע','Done'),G],
  [dk('רבעון 2','Q2'),dk('הוכחת כיוון','Pilot readiness'),dk('זרימת הטופס','Form flow'),dk('מדריך צוות','Team guide'),dk('בביצוע','In progress'),Y],
  [dk('רבעון 3','Q3'),dk('הרחבה','Scale'),dk('דוחות','Reporting'),dk('בקרות גישה','Access controls'),dk('מתוכנן','Planned'),A],
  [dk('רבעון 4','Q4'),dk('השקה','Launch'),dk('פיילוט שני','Second pilot'),dk('סקירת השקה','Launch review'),dk('מתוכנן','Planned'),A]
 ];
 timeline.push(S(105,330,1000,8,P,4));
 quarters.forEach((q,i)=>{const x=105+i*260;timeline.push(S(x,216,240,360,P,20),T(q[0],x+20,238,200,38,24,M,700),T(q[1],x+20,280,200,50,28,C,700),S(x+20,340,200,4,q[5],2),T(q[2],x+20,360,200,48,22,M,400),T(q[3],x+20,414,200,48,22,M,400),T(q[4],x+20,506,200,44,24,q[5],700))});
 out.push(mk(dk('מפת לוח זמנים','Quarterly timeline'),timeline));
 const now=head(dk('עכשיו / אחר כך / מאוחר יותר','Now / Next / Later'));
 const lanes=[
  [dk('עכשיו','Now'),[dk('אישור נוסח הטופס','Approve form copy'),dk('אישור הנתונים','Confirm data fields'),dk('התחלת פיילוט','Start pilot')]],
  [dk('אחר כך','Next'),[dk('דוחות לצוות','Team reporting'),dk('בדיקת גישה','Access check'),dk('הכוונת לקוחות','Customer guide')]],
  [dk('מאוחר יותר','Later'),[dk('פיילוט שני','Second pilot'),dk('אוטומציה','Automation'),dk('סקירת השקה','Launch review')]]
 ];
 lanes.forEach((lane,i)=>{const x=105+i*350;now.push(S(x,216,330,380,P,20),T(lane[0],x+24,238,282,50,34,C,700));lane[1].forEach((item,j)=>now.push(T(dk('• ','• ')+item,x+24,320+j*78,282,58,24,M,400)))});
 out.push(mk(dk('עכשיו / אחר כך / מאוחר יותר','Now / Next / Later'),now));
 const risks=head(dk('תלויות וסיכונים','Dependencies and risks'));
 risks.push(S(105,216,500,390,P,20),T(dk('תלויות','Dependencies'),130,238,450,48,30,C,700),
  T(dk('1. אישורי נתונים: רון כהן','1. Data approval: Ron Cohen'),130,310,450,58,23,M,400),
  T(dk('2. זמינות צוות תמיכה: מיכל אבני','2. Support team capacity: Michal Avni'),130,388,450,58,23,M,400),
  T(dk('3. סיום מדריך: דנה לוי','3. Guide completion: Dana Levi'),130,466,450,58,23,M,400));
 risks.push(S(635,216,500,390,P,20),T(dk('סיכונים','Risks'),660,238,450,48,30,C,700),
  T(dk('1. עיכוב באישור, בעלים: רון','1. Approval delay, Owner: Ron'),660,310,450,58,23,M,400),
  T(dk('2. עומס פיילוט, בעלים: מיכל','2. Pilot overload, Owner: Michal'),660,388,450,58,23,M,400),
  T(dk('3. נתונים חסרים, בעלים: דנה','3. Missing data, Owner: Dana'),660,466,450,58,23,M,400));
 out.push(mk(dk('תלויות וסיכונים','Dependencies and risks'),risks));
 const ask=head(dk('בקשה והצעדים הבאים','Ask and next steps'));
 ask.push(S(105,206,1030,150,P,20),
  T(dk('החלטה נדרשת: אישור פיילוט רבעון 2','Decision needed: approve the Q2 pilot'),130,228,980,50,28,C,700),
  T(dk('מקבלת ההחלטה: דנה לוי','Decision maker: Dana Levi'),130,286,470,42,24,M,400),
  T(dk('מועד: 15 במרץ [שנה]','Due: 15 March [YEAR]'),650,286,460,42,24,M,400));
 [[dk('לאשר את תוכן הפיילוט','Approve pilot content'),dk('דנה','Dana'),dk('3 במרץ','3 Mar')],
  [dk('לאשר שדות נתונים','Approve data fields'),dk('רון','Ron'),dk('8 במרץ','8 Mar')],
  [dk('להוביל את הפיילוט','Lead the pilot'),dk('מיכל','Michal'),dk('15 במרץ','15 Mar')]].forEach((r,i)=>{const y=386+i*68;ask.push(S(105,y,1030,56,P,14),T(r[0],125,y+9,490,38,22,C,700),T(r[1],650,y+9,210,38,21,M,400),T(r[2],920,y+9,190,38,21,A,700))});
 out.push(mk(dk('בקשה והצעדים הבאים','Ask and next steps'),ask));
 return out;
}

// C3: Lesson/workshop family with editable sample content.
function lessonSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=(t)=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects,notes)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};if(notes)sl.notes=notes;inheritPalette(sl);return sl};
 const N=[
  dk('הקריאו את המטרה בקול. שאלו מה התלמידים כבר יודעים על שברים.','Read the goal aloud. Ask what students already know about fractions.'),
  dk('הציגו את שלושת חלקי השיעור. התאימו את הזמנים לכיתה שלכם.','Show the three parts of the session. Adjust the timing to your class.'),
  dk('צרו את תמונת הפיצה על הלוח. שאלו: האם חצי שווה לשני רבעים?','Draw the pizza picture on the board. Ask: is one half the same amount as two quarters?'),
  dk('עברו שלב אחר שלב. עצרו אחרי כל שלב ובקשו מהתלמידים לנחש את הבא.','Go one step at a time. Pause after each step and ask students to predict the next.'),
  dk('תנו שתי דקות. תשובה: שתי שמיניות שוות לרבע אחד, כי 1 כפול 2 חלקי 4 כפול 2 הוא 2 חלקי 8.','Give two minutes. Answer: two eighths equal one quarter, because 1 times 2 over 4 times 2 is 2 over 8.'),
  dk('בקשו משני תלמידים לומר את הכלל במילים שלהם. אספו את הציורים.','Ask two students to say the rule in their own words. Collect the drawings.')
 ];
 return [
  [dk('מטרת הלמידה','Learning goal'),
   dk('נזהה שברים שווי ערך.','Recognize equivalent fractions.'),
   dk('נוכל להסביר למה חצי ושני רבעים שווים.','Explain why one half equals two quarters.')],
  [dk('סדר היום','Agenda'),
   dk('נראה איך שברים שונים מייצגים אותה כמות.','See how different fractions represent the same amount.'),
   dk('נפתור דוגמה יחד.','Work through an example together.'),
   dk('נפתור שאלה לבד ונבדוק את התשובה.','Solve a problem on your own and check your answer.')],
  [dk('הרעיון ודוגמה','Concept and Example'),
   dk('שברים שווי ערך מייצגים אותה כמות.','Equivalent fractions represent the same amount.'),
   dk('חצי פיצה שווה לשתי פרוסות של רבע פיצה.','Half a pizza equals two quarter slices.')],
  [dk('שלבים לפתרון','Worked Steps'),
   dk('מתחילים בשבר שליש.','Start with one third.'),
   dk('מכפילים את המונה ואת המכנה בשתיים.','Multiply the numerator and denominator by two.'),
   dk('מקבלים שתי שישיות, ששוות לשליש.','The result is two sixths, which equals one third.')],
  [dk('שאלת תרגול','Practice question'),
   dk('כמה שמיניות שוות לרבע אחד?','How many eighths equal one quarter?'),
   dk('הסבירו מה עשיתם למונה ולמכנה.','Explain what you did to the numerator and denominator.')],
  [dk('סיכום והצעד הבא','Recap and next action'),
   dk('כפל המונה והמכנה באותו מספר שלם חיובי שומר על ערך השבר.','Multiply both parts by one positive whole number: same value.'),
   dk('ציירו שני שברים שווי ערך ובדקו שהם מכסים שטח זהה.','Draw two equivalent fractions and check that they cover the same area.')]
 ].map(([title,...rows],ni)=>{
  const objects=head(title);
  rows.forEach((row,i)=>{
   const y=220+i*112;
   objects.push(S(105,y,1030,92,P,0),T(row,130,y+12,980,68,i===0?30:26,i===0?C:M,i===0?700:400));
  });
  return mk(title,objects,N[ni]);
 });
}

// C3: Event planning family with editable sample content.
function eventSlides(){
 const en=doc.locale==='en-US',dk=(h,e)=>en?e:h,d=textDir(doc.locale),rtl=!en,X=(x,w)=>rtl?1280-x-w:x;
 const C='#1A2943',M='#3B4660',A='#6259DF',P='#ECEAFB';
 const T=(v,x,y,w,h,size,color,weight)=>text(v,X(x,w),y,w,h,size,color,weight,d);
 const S=(x,y,w,h,color,r)=>shape(X(x,w),y,w,h,color,r);
 const head=t=>[{...T(t,105,70,1030,100,56,C,700),isTitle:true},S(105,176,120,8,A,4)];
 const mk=(title,objects,notes)=>{const sl={id:uid(),title,background:'#F9F7F1',objects};if(notes)sl.notes=notes;inheritPalette(sl);return sl};
 const N=[
  dk('קבלו את פני המתנדבים החדשים. הסבירו שכל משתתף יבחר תפקיד ויכיר את איש הקשר שלו.','Welcome the new volunteers. Explain that each attendee will choose a role and meet their contact.'),
  dk('עברו עם האחראים על סדר הפעילויות: רישום, היכרות עם התפקידים ובחירת תפקיד.','Review the order with the segment owners. Start with check-in, then introduce the roles and move to sign-up.'),
  dk('ודאו שרשימת המשתתפים ותגי השם מוכנים. בדקו את המיקרופון, הכינו כרטיסי תפקידים והקימו עמדת הרשמה ליד היציאה.','Check the attendee list and name badges. Test the microphone, prepare role cards and set up the sign-up desk by the exit.'),
  dk('אם הפתיחה מתעכבת, התחילו בהיכרות בזוגות. אם המקרן לא עובד, חלקו כרטיסי תפקידים מודפסים.','If the start is delayed, open with introductions in pairs. If the projector fails, hand out printed role cards.'),
  dk('החליפו את נתוני הדמה בסכומים שלכם. עדכנו אומדן, סכום בפועל ואישור לכל סעיף.','Replace the placeholder figures with your own. Update the estimate, actual and approval for each item.'),
  dk('לפני הפתיחה בדקו שילוט, ציוד ורשימת משתתפים. בסיום אספו הרשמות ואשרו את האחראים לתפקידים. אחר כך שלחו למתנדבים את פרטי איש הקשר.','Check signs, equipment and the attendee list before opening. At close, collect sign-ups and confirm role owners. After the event, send volunteers their contact details.')
 ];
 const columns=[[130,170],[330,440],[800,310]];
 return [
  [dk('מטרת האירוע והקהל','Event goal and audience'),
   [dk('דוגמה: מפגש היכרות למתנדבים חדשים','Sample: Welcome session for new volunteers')],
   [dk('המטרה: כל משתתף בוחר תפקיד ומכיר את איש הקשר שלו.','Goal: Each attendee chooses a role and meets their contact.')]],
  [dk('לוח זמנים','Run of show'),
   [dk('שעה','Time'),dk('פעילות','Segment'),dk('אחריות','Owner')],
   ['09:00',dk('קבלת פנים ורישום','Welcome and check-in'),dk('צוות קבלה','Welcome team')],
   ['09:15',dk('היכרות עם התפקידים','Role introductions'),dk('הנחיה','Facilitator')],
   ['09:45',dk('בחירת תפקיד והמשך','Role sign-up and next steps'),dk('תיאום מתנדבים','Volunteer coordinator')]],
  [dk('תפקידים ולוגיסטיקה','Roles and logistics'),
   [dk('צוות קבלה: הכינו רשימת משתתפים ותגי שם.','Welcome team: Prepare the attendee list and name badges.')],
   [dk('הנחיה: בדקו את המיקרופון והכינו כרטיסי תפקידים.','Facilitator: Test the microphone and prepare role cards.')],
   [dk('תיאום מתנדבים: הכינו עמדת הרשמה ליד היציאה.','Volunteer coordinator: Set up a sign-up desk by the exit.')]],
  [dk('סיכונים וחלופות','Risks and fallback'),
   [dk('איחור בפתיחה: התחילו בהיכרות בזוגות.','Late start: Open with introductions in pairs.')],
   [dk('תקלה במקרן: חלקו כרטיסי תפקידים מודפסים.','Projector failure: Hand out printed role cards.')]],
  [dk('תקציב לדוגמה','Budget placeholder'),
   [dk('דוגמה בלבד: מקום, ציוד, הדפסה וכיבוד','Sample only: Venue, equipment, printing and refreshments')],
   [dk('לכל סעיף: [אומדן] · [בפועל] · [אישור]','For each item: [Estimate] · [Actual] · [Approval]')]],
  [dk('צ׳קליסט ליום האירוע והמשך','Checklist and next actions'),
   [dk('לפני הפתיחה: בדקו שילוט, ציוד ורשימת משתתפים.','Before doors open: Check signs, equipment and the attendee list.')],
   [dk('בסיום: אספו הרשמות ואשרו מי אחראי לכל תפקיד.','At close: Collect sign-ups and confirm each role owner.')],
   [dk('אחרי האירוע: שלחו למתנדבים את פרטי איש הקשר.','After the event: Send volunteers their contact details.')]]
 ].map(([title,...rows],ni)=>{
  const objects=head(title);
  rows.forEach((row,i)=>{
   const y=212+i*112;
   objects.push(S(105,y,1030,96,P,0));
   row.forEach((value,j)=>{
    const [x,w]=row.length===1?[130,980]:columns[j];
    objects.push(T(value,x,y+12,w,72,i===0?30:26,i===0?C:M,i===0?700:400));
   });
  });
  return mk(title,objects,N[ni]);
 });
}
 function layoutSlide(kind,heading,prompt){const found=SLIDE_LAYOUTS.find(x=>x[0]===kind),en=doc.locale==='en-US',name=heading?(en?heading[1]:heading[0]):found?(en?found[1][1]:found[1][0]):'Slide';const objects=layoutObjects(kind);if(heading){const first=objects.find(o=>o.type==='text');if(first)first.text=prompt?(en?prompt[1]:prompt[0]):name}const slide={id:uid(),title:name,background:'#F9F7F1',objects};inheritPalette(slide);return slide}
 function showLayouts(){if(heldState||lossyHold||inlineEdit)return;openModal(tx('גלריית פריסות','Layout gallery'),tx('בחר פריסה או ערכת שקופיות, בדוק את התצוגה ואז הוסף במפורש. התוכן הוא שלד לעריכה, לא מצגת גמורה.','Choose a single layout or a slide set, inspect the preview, then insert explicitly. Content is an editable skeleton, not a finished deck.'),(slot,close)=>{
 const box=slot.closest('.modal');box.classList.add('layout-gallery');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');const prior=document.activeElement;const choices=[];
 for(const[k,name,desc]of SLIDE_LAYOUTS)choices.push({id:k,set:false,name:tx(...name),desc:tx(...desc),slides:[layoutSlide(k)]});
 for(const[k,name,desc,list]of SLIDE_SETS)choices.push({id:k,set:true,name:tx(...name),desc:tx(...desc),slides:list.map(([kind,head,prompt])=>layoutSlide(kind,head,prompt))});
 choices.push({id:'status',set:true,name:tx('דוח סטטוס פרויקט','Project status report'),desc:tx('פתיחה, מצב כללי, נתונים, אבני דרך, סיכונים והחלטות וצעדים הבאים, עם תוכן לדוגמה להחלפה','Title, status at a glance, data, milestones, risks and decisions, and next steps, with sample content to replace'),slides:statusSlides()});
 choices.push({id:'meeting',set:true,name:tx('סיכום פגישה ומשימות','Meeting notes and action items'),desc:tx('פתיחה, סדר יום, דיון והחלטות, משימות עם בעלים ותאריך והפגישה הבאה, עם תוכן לדוגמה להחלפה','Title, agenda, discussion and decisions, tasks with owner and date, and the next meeting, with sample content to replace'),slides:meetingSlides()});
 choices.push({id:'proposal',set:true,name:tx('הצעה לקבלת החלטה','Decision proposal'),desc:tx('הבעיה, השוואת אפשרויות, המלצה, תוכנית השקה, סיכונים והחלטה מבוקשת','Problem, options comparison, recommendation, rollout, risks and requested decision'),slides:proposalSlides()});
 choices.push({id:'roadmap',set:true,name:tx('מפת דרכים למוצר','Product roadmap'),desc:tx('חזון, לוח זמנים רבעוני, עכשיו ואחר כך, תלויות וסיכונים ובקשה וצעדים הבאים','Vision, quarterly timeline, now/next/later, dependencies and risks, ask and next steps'),slides:roadmapSlides()});
 choices.push({id:'lesson',set:true,name:tx('שיעור וסדנה','Lesson and workshop'),desc:tx('מטרת למידה, סדר יום, דוגמה, שלבי פתרון, תרגול וסיכום','Learning goal, agenda, example, worked steps, practice and recap'),slides:lessonSlides()});
 choices.push({id:'event',set:true,name:tx('תכנון אירוע','Event plan / run of show'),desc:tx('מטרה וקהל, לוח זמנים, תפקידים, סיכונים, תקציב וצ׳קליסט','Goal and audience, run of show, roles, risks, budget and checklist'),slides:eventSlides()});
 let selected=null,index=0;const grid=document.createElement('div');grid.className='gallery-grid';const options=document.createElement('div');options.className='gallery-options';const detail=document.createElement('div');detail.className='gallery-detail';const label=document.createElement('h3');label.id='gallerySelection';label.textContent=tx('בחר כדי לראות תצוגה','Select a choice to preview');const viewport=document.createElement('div');viewport.className='gallery-viewport';const canvas=document.createElement('div');canvas.id='galleryPreview';canvas.className='slide-canvas';viewport.append(canvas);const nav=document.createElement('div');nav.className='gallery-nav';const prev=document.createElement('button'),next=document.createElement('button'),position=document.createElement('span');prev.type=next.type='button';prev.id='galleryPrev';next.id='galleryNext';prev.textContent=tx('הקודמת','Previous');next.textContent=tx('הבאה','Next');nav.append(prev,position,next);prev.onclick=()=>{index--;paint()};next.onclick=()=>{index++;paint()};
 const note=document.createElement('p');note.textContent=tx('התצוגה משתמשת באותם אלמנטים שיתווספו, בשפת המצגת ובצבעיה. אין שינוי בשקופיות הקיימות.','Preview uses the exact elements that will be inserted, in the deck language and palette. Existing slides stay unchanged.');detail.append(label,viewport,nav,note);grid.append(options,detail);
 const actions=document.createElement('div');actions.className='gallery-actions';const cancel=document.createElement('button'),insert=document.createElement('button');cancel.id='galleryCancel';insert.id='galleryInsert';cancel.type=insert.type='button';cancel.className='modal-secondary';insert.className='modal-primary';cancel.textContent=tx('ביטול','Cancel');insert.textContent=tx('הוסף אחרי השקופית הנוכחית','Insert after current slide');insert.disabled=true;actions.append(cancel,insert);slot.append(grid,actions);
 function thumb(slide){const frame=document.createElement('div');frame.className='gallery-thumb';frame.setAttribute('aria-hidden','true');const mini=document.createElement('div');mini.className='slide-canvas';mini.style.background=slide.background;for(const o of slide.objects)mini.append(stageObject(o,false));frame.append(mini);return frame}
 for(const set of[false,true]){const h=document.createElement('h3');h.textContent=set?tx('ערכות שקופיות','Slide sets'):tx('פריסה לשקופית אחת','Single-slide layouts');options.append(h);const row=document.createElement('div');row.className='gallery-cards';for(const choice of choices.filter(x=>x.set===set)){const btn=document.createElement('button');btn.type='button';btn.className='gallery-card';btn.dataset[set?'set':'layout']=choice.id;btn.setAttribute('aria-pressed','false');const title=document.createElement('strong'),desc=document.createElement('small');title.textContent=choice.name+(set?' ('+choice.slides.length+')':'');desc.textContent=choice.desc;btn.append(thumb(choice.slides[0]),title,desc);btn.onclick=()=>{selected=choice;index=0;for(const b of options.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===btn));insert.disabled=false;paint()};row.append(btn)}options.append(row)}
 function paint(){for(const el of options.querySelectorAll('.gallery-thumb'))el.firstElementChild.style.transform='scale('+el.clientWidth/1280+')';canvas.replaceChildren();if(selected){const slide=selected.slides[index];canvas.style.background=slide.background;canvas.dir=textDir(doc.locale).dir;for(const o of slide.objects)canvas.append(stageObject(o,false));label.textContent=selected.name;position.textContent=(index+1)+' / '+selected.slides.length;prev.disabled=index===0;next.disabled=index===selected.slides.length-1;}else{position.textContent='';prev.disabled=next.disabled=true}canvas.style.transform='scale('+viewport.clientWidth/1280+')'}
 let ended=false;const resize=new ResizeObserver(paint);resize.observe(viewport);const watch=new MutationObserver(()=>{if(!box.isConnected)cleanup()});watch.observe($('modalRoot'),{childList:true,subtree:true});function cleanup(){if(ended)return;ended=true;resize.disconnect();watch.disconnect();document.removeEventListener('keydown',key,true);if(prior?.isConnected)prior.focus()}
 function done(){cleanup();close()}cancel.onclick=done;insert.onclick=()=>{if(!selected)return;const added=selected.slides;commit(()=>{doc.slides.splice(slideIndex+1,0,...added);slideIndex++;clearSelection();chooseSelection((added[0].objects.find(o=>o.type==='text')||added[0].objects[0])?.id||null)},{label:tx('הוספת שקופיות','Insert slides')});done()};function key(e){e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();done()}else if(e.key==='Tab'){const all=[...box.querySelectorAll('button')].filter(b=>!b.disabled),i=all.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();all.at(-1)?.focus()}else if(!e.shiftKey&&(i===all.length-1||i===-1)){e.preventDefault();all[0]?.focus()}}}document.addEventListener('keydown',key,true);paint();queueMicrotask(()=>options.querySelector('button')?.focus());
 })}
 const outlineButton=document.createElement('button');outlineButton.id='outlineBtn';outlineButton.type='button';outlineButton.className='add-slide';const labelOutline=()=>{outlineButton.textContent=tx('מתוכנית למצגת','Outline to slides')};labelOutline();$('layoutBtn').after(outlineButton);new MutationObserver(labelOutline).observe($('langBtn'),{childList:true});outlineButton.onclick=()=>{if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;if(W!==1280){toast(tx('הכלי הזה זמין כרגע ביחס מסך 16:9 בלבד','This tool is available for 16:9 slides only for now'));return};AIStudioOutlineDialog.open({locale:doc.locale,tx,layoutObjects,renderObject:stageObject,createProject:d=>createNewProject(d,{preserveUnchangedSource:true}),returnFocus:outlineButton})};
 $('slideBulkDup').onclick=duplicateSlides;$('slideBulkDel').onclick=removeSlides;$('slideBulkClear').onclick=()=>{slideMulti.clear();renderThumb()};$('addSlideBtn').onclick=$('addSlideMini').onclick=addSlide;$('layoutBtn').onclick=showLayouts;
 $('prevSlide').onclick=()=>{slideIndex=Math.max(0,slideIndex-1);clearSelection();renderAll()};$('nextSlide').onclick=()=>{slideIndex=Math.min(doc.slides.length-1,slideIndex+1);clearSelection();renderAll()};
 $('undoBtn').onclick=undo;$('redoBtn').onclick=redo;
 const presenterButton=document.createElement('button');presenterButton.id='presenterConsoleBtn';presenterButton.type='button';presenterButton.className='tool-btn';const labelPresenter=()=>{presenterButton.textContent=tx('תצוגת מגיש','Presenter view')};labelPresenter();$('toolbarSecondary').append(presenterButton);new MutationObserver(labelPresenter).observe($('langBtn'),{childList:true});presenterButton.onclick=()=>{if(heldState||inlineEdit||$('modalRoot').childElementCount||AIStudioPresent.isOpen())return;const show=showSlides(slideIndex);if(!show){allHiddenToast();return}if(!AIStudioPresenterConsole.open({slideWidth:W,slides:show.slides,startIndex:show.start,masterObjects:masterObjects(),renderObject:stageObject,tx,returnFocus:presenterButton,locale:doc.locale,talkMinutes:doc.talkMinutes,onApplyAdvance:applyRehearsalAdvance}))toast(tx('אפשר חלונות קופצים ונסה שוב. ההערות לא נפתחו במסך הקהל.','Allow popups and try again. Notes were not opened on the audience display.'))};
 const barsButton=document.createElement('button');barsButton.id='dataBarsBtn';barsButton.type='button';barsButton.className='tool-btn';const labelBars=()=>{barsButton.textContent=tx('פסים מנתונים','Data bars')};labelBars();$('addGridBtn').after(barsButton);new MutationObserver(labelBars).observe($('langBtn'),{childList:true});barsButton.onclick=()=>{if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;if(W!==1280){toast(tx('הכלי הזה זמין כרגע ביחס מסך 16:9 בלבד','This tool is available for 16:9 slides only for now'));return};AIStudioDataBarsDialog.open({locale:doc.locale,tx,renderObject:stageObject,returnFocus:barsButton,insertSlide:s=>commit(()=>{doc.slides.splice(slideIndex+1,0,s);slideIndex++;clearSelection();inspectorMode='slide'},{label:tx('הוספת שקופית פסים','Add data bars slide')})})};
 const colsButton=document.createElement('button');colsButton.id='colChartBtn';colsButton.type='button';colsButton.className='tool-btn';const labelCols=()=>{colsButton.textContent=tx('עמודות מנתונים','Data columns')};labelCols();barsButton.after(colsButton);new MutationObserver(labelCols).observe($('langBtn'),{childList:true});colsButton.onclick=()=>{if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;if(W!==1280){toast(tx('הכלי הזה זמין כרגע ביחס מסך 16:9 בלבד','This tool is available for 16:9 slides only for now'));return};AIStudioColumnChartDialog.open({locale:doc.locale,tx,renderObject:stageObject,returnFocus:colsButton,insertSlide:s=>commit(()=>{doc.slides.splice(slideIndex+1,0,s);slideIndex++;clearSelection();inspectorMode='slide'},{label:tx('הוספת שקופית עמודות','Add data columns slide')})})};
 const pieButton=document.createElement('button');pieButton.id='pieChartBtn';pieButton.type='button';pieButton.className='tool-btn';const labelPie=()=>{pieButton.textContent=tx('עוגה מנתונים','Data pie')};labelPie();colsButton.after(pieButton);new MutationObserver(labelPie).observe($('langBtn'),{childList:true});pieButton.onclick=()=>{if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;if(W!==1280){toast(tx('הכלי הזה זמין כרגע ביחס מסך 16:9 בלבד','This tool is available for 16:9 slides only for now'));return};AIStudioPieChartDialog.open({locale:doc.locale,tx,renderObject:stageObject,returnFocus:pieButton,insertSlide:s=>commit(()=>{doc.slides.splice(slideIndex+1,0,s);slideIndex++;clearSelection();inspectorMode='slide'},{label:tx('הוספת שקופית עוגה','Add data pie slide')})})};
 const logoStampButton=document.createElement('button');
 logoStampButton.id='logoStampBtn';
 logoStampButton.type='button';
 logoStampButton.className='tool-btn';
 const labelLogoStamp=()=>{logoStampButton.textContent=tx('הוספת לוגו','Add logo')};
 labelLogoStamp();
 colsButton.after(logoStampButton);
 new MutationObserver(labelLogoStamp).observe($('langBtn'),{childList:true});
 logoStampButton.onclick=()=>{
   if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;
   AIStudioLogoStampDialog.open({
     canvasW:W,
     locale:doc.locale,
     tx,
     slides:structuredClone(doc.slides.map(({objects})=>({objects}))),
     uid:()=>crypto.randomUUID(),
     returnFocus:logoStampButton,
     apply:additions=>commit(()=>{
       for(const {slideIndex,object} of additions)doc.slides[slideIndex].objects.push(object);
       clearSelection();
     },{label:tx('הוספת תרשים','Add chart')})
   });
 };
 // Brand kit: palette + font + logo kept together and applied to the whole deck as ONE undo step, through the existing palette recolor, font field and logo stamp code. Kits live in this browser only.
 const KIT_KEY='ai-studio:brand-kits:v1',KIT_MAX=5,KIT_LOGO_MAX=300000;
 const loadKits=()=>{try{const a=JSON.parse(localStorage.getItem(KIT_KEY)||'[]');return Array.isArray(a)?a.map(k=>AIStudioBrandKit.normalizeKit(k)).filter(r=>r.ok).map(r=>r.kit).slice(0,KIT_MAX):[]}catch{return []}};
 const saveKits=a=>{try{localStorage.setItem(KIT_KEY,JSON.stringify(a));return true}catch{return false}};
 const brandKitButton=document.createElement('button');brandKitButton.id='brandKitBtn';brandKitButton.type='button';brandKitButton.className='tool-btn';
 const labelBrandKit=()=>{brandKitButton.textContent=tx('ערכת מותג','Brand kit')};labelBrandKit();logoStampButton.after(brandKitButton);
 new MutationObserver(labelBrandKit).observe($('langBtn'),{childList:true});
 function reviewKit(kit){
  const X=deckPaletteExtra(),target=clone(doc.slides),r=applyPaletteTo(target,kit.palette,X);
  const fp=AIStudioBrandKit.planFonts(doc.slides,kit,isLocked);
  let lp=null;if(kit.logo){lp=AIStudioLogoStamp.plan({slides:structuredClone(doc.slides.map(({objects})=>({objects}))),canvasW:W,logo:{src:kit.logo.src,naturalW:kit.logo.naturalW,naturalH:kit.logo.naturalH},corner:kit.logo.corner,widthPx:kit.logo.widthPx,marginPx:kit.logo.marginPx,skipFirst:false,locale:doc.locale},{uid:()=>crypto.randomUUID()})}
  const logoN=lp&&lp.ok?lp.additions.length:0;
  const lines=[tx('ערכת "'+kit.name+'" תחול על כל '+doc.slides.length+' השקופיות: צבעים ('+r.texts+' טקסטים, '+r.shapes+' צורות'+'), ','Kit "'+kit.name+'" will apply to all '+doc.slides.length+' slides: colors ('+r.texts+' texts, '+r.shapes+' shapes), ')+(kit.fontFamily?tx('גופן '+kit.fontFamily+' ב־'+fp.changes.length+' תיבות טקסט','font '+kit.fontFamily+' in '+fp.changes.length+' text boxes'):tx('ללא שינוי גופן','no font change'))+(kit.logo?tx(', לוגו ב־'+logoN+' שקופיות',', logo on '+logoN+' slides'):'')+'.'];
  if(fp.runOverrides)lines.push(tx(fp.runOverrides+' קטעי טקסט עם גופן משלהם לא ישתנו.',fp.runOverrides+' text runs with their own font will not change.'));
  if(r.locked)lines.push(tx(r.locked+' אלמנטים נעולים לא ישתנו.',r.locked+' locked element(s) will not change.'));
  if(lp&&!lp.ok)lines.push(tx('הלוגו לא יתווסף: ','The logo will not be added: ')+lp.errors.join(', '));
  lines.push(tx('הכול בצעד ביטול אחד. תמונות וצבעים שאינם סטנדרטיים לא משתנים.','Everything is one undo step. Pictures and non-standard colors are not changed.'));
  openModal(tx('החלת ערכת מותג','Apply brand kit'),lines.join(' '),(slot,close)=>{
   const row=document.createElement('div');row.className='modal-actions';const ok=document.createElement('button');ok.id='kitApply';ok.className='primary';ok.textContent=tx('החל','Apply');const no=document.createElement('button');no.id='kitCancel';no.textContent=tx('ביטול','Cancel');no.onclick=close;
   ok.onclick=()=>{close();const rec=[];commit(()=>{applyPaletteTo(doc.slides,kit.palette,X,rec);const ids=new Set(fp.changes.map(c=>c.slideIndex+'|'+c.id));doc.slides.forEach((sl,si)=>sl.objects.forEach(o=>{if(o.type==='text'&&ids.has(si+'|'+o.id)&&!isLocked(o))o.fontFamily=kit.fontFamily}));if(lp&&lp.ok)for(const {slideIndex,object} of lp.additions)doc.slides[slideIndex].objects.push(object);clearSelection()},{label:tx('החלפת פלטה','Replace palette')});registerDeckPalette(kit.palette,rec);toast(tx('ערכת המותג הוחלה.','Brand kit applied.'))};
   row.append(ok,no);slot.append(row)});
 }
 function openBrandKit(){
  if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;
  openModal(tx('ערכות מותג','Brand kits'),tx('ערכה שומרת צבעים, גופן ולוגו יחד. הערכות נשמרות בדפדפן הזה בלבד (עד '+KIT_MAX+').','A kit keeps colors, a font and a logo together. Kits are stored in this browser only (up to '+KIT_MAX+').'),(slot,close)=>{
   const draw=()=>{slot.replaceChildren();const kits=loadKits();
    const list=document.createElement('div');list.id='kitList';list.className='kit-list';kits.forEach((k,i)=>{const row=document.createElement('div');row.className='kit-row';const sw=document.createElement('span');sw.className='kit-sw';for(const c of [k.palette.bg,k.palette.fg,k.palette.accent]){const d=document.createElement('i');d.style.background=c;sw.append(d)}const info=document.createElement('span');info.className='kit-info';const nm=document.createElement('strong');nm.dir='auto';nm.textContent=k.name;const meta=document.createElement('small');meta.textContent=[k.fontFamily||'',k.logo?tx('לוגו','logo'):''].filter(Boolean).join(' · ');const ap=document.createElement('button');ap.id='kitUse-'+i;ap.className='modal-primary';ap.textContent=tx('החל על המצגת','Apply to deck');ap.onclick=()=>{close();reviewKit(k)};const rm=document.createElement('button');rm.id='kitDel-'+i;rm.className='modal-secondary';rm.textContent=tx('מחק','Delete');rm.onclick=()=>{saveKits(loadKits().filter((_,j)=>j!==i));draw()};info.append(nm,meta);row.append(sw,info,ap,rm);list.append(row)});slot.append(list);
    const f=document.createElement('div');f.className='kit-form';
    const lab=(t,el)=>{const l=document.createElement('label');l.className='kit-field';const s=document.createElement('span');s.textContent=t;el.style.maxWidth='100%';el.style.boxSizing='border-box';if(el.type!=='color'&&el.type!=='file')el.style.width='100%';l.append(s,el);return l};
    const name=document.createElement('input');name.id='kitName';name.dir='auto';name.maxLength=AIStudioBrandKit.NAME_MAX;
    const col=(id,v)=>{const c=document.createElement('input');c.type='color';c.id=id;c.value=v;return c};const bg=col('kitBg','#101C32'),fg=col('kitFg','#FFFFFF'),ac=col('kitAccent','#4CE0BD');
    const font=document.createElement('select');font.id='kitFont';for(const [v,t] of [['',tx('ללא שינוי גופן','Keep fonts')],...AIStudioBrandKit.FONTS.map(x=>[x,x])]){const o=document.createElement('option');o.value=v;o.textContent=t;font.append(o)}
    const file=document.createElement('input');file.type='file';file.id='kitLogo';file.accept='image/png,image/jpeg,image/webp';
    const corner=document.createElement('select');corner.id='kitCorner';for(const c of ['top-end','top-start','bottom-end','bottom-start']){const o=document.createElement('option');o.value=c;o.textContent={'top-end':tx('למעלה, סוף','Top, end'),'top-start':tx('למעלה, התחלה','Top, start'),'bottom-end':tx('למטה, סוף','Bottom, end'),'bottom-start':tx('למטה, התחלה','Bottom, start')}[c];corner.append(o)}
    const msg=document.createElement('p');msg.id='kitMsg';msg.setAttribute('role','status');msg.className='kit-msg';
    const save=document.createElement('button');save.id='kitSave';save.className='modal-primary kit-save';save.textContent=tx('שמור ערכה','Save kit');
    save.onclick=async()=>{msg.textContent='';const cur=loadKits();if(cur.length>=KIT_MAX){msg.textContent=tx('הגעת למספר הערכות המרבי. מחק ערכה קודם.','Kit limit reached. Delete a kit first.');return}
     const input={name:name.value,palette:{bg:bg.value,fg:fg.value,accent:ac.value}};if(font.value)input.fontFamily=font.value;
     const fl=file.files&&file.files[0];if(fl){if(fl.size>KIT_LOGO_MAX){msg.textContent=tx('הלוגו גדול מדי (עד 300KB).','The logo is too large (up to 300 KB).');return}
      try{const src=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result));r.onerror=rej;r.readAsDataURL(fl)});const dim=await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res({w:im.naturalWidth,h:im.naturalHeight});im.onerror=rej;im.src=src});input.logo={src,naturalW:dim.w,naturalH:dim.h,corner:corner.value,widthPx:120,marginPx:32}}catch{msg.textContent=tx('לא ניתן לקרוא את הלוגו.','The logo could not be read.');return}}
     const r=AIStudioBrandKit.normalizeKit(input);if(!r.ok){msg.textContent=tx('הערכה לא נשמרה: ','Kit not saved: ')+r.errors.join(', ');return}
     if(!saveKits([...cur,r.kit])){msg.textContent=tx('השמירה בדפדפן נכשלה (אין מקום).','Saving in this browser failed (no space).');return}draw()};
    f.append(lab(tx('שם','Name'),name),(()=>{const g=document.createElement('div');g.className='kit-colors';g.append(lab(tx('רקע','Background'),bg),lab(tx('טקסט','Text'),fg),lab(tx('הדגשה','Accent'),ac));return g})(),lab(tx('גופן','Font'),font),lab(tx('לוגו (PNG, JPEG, WebP)','Logo (PNG, JPEG, WebP)'),file),lab(tx('פינת הלוגו','Logo corner'),corner),msg,save);slot.append(f)};
   draw()});
 }
 brandKitButton.onclick=openBrandKit;
 const openSlideNumbers=()=>{
   if(heldState||lossyHold||inlineEdit||$('modalRoot').childElementCount)return;
   AIStudioSlideNumbersDialog.open({
     canvasW:W,
     locale:doc.locale,
     tx,
     slides:structuredClone(doc.slides.map(({objects})=>({objects}))),
     backgrounds:doc.slides.map(s=>s.background),
     uid:()=>crypto.randomUUID(),
     returnFocus:()=>$('slideNumbersBtn')||$('deckTitle'),
     apply:({additions,updates})=>commit(()=>{
       for(const {slideIndex,object} of additions)doc.slides[slideIndex].objects.push(object);
       for(const {slideIndex,id,from,to} of updates){
         const stamp=doc.slides[slideIndex].objects.find(o=>o.id===id);
         if(stamp&&stamp.type==='text'&&!stamp.paragraphs&&stamp.text===from)stamp.text=to;
       }
       clearSelection();
     },{label:tx('הוספת תרשים','Add chart')})
   });
 };
 slideNumbersOpener=openSlideNumbers;
 $('addTextBtn').onclick=()=>addItem('text');$('addGridBtn').onclick=showGridDialog;$('addIconBtn').onclick=showIconDialog;$('addShapeBtn').onclick=()=>addItem('shape');$('addImageBtn').onclick=()=>$('imageFile').click();$('imageFile').onchange=e=>{saveImageFile(e.target.files?.[0]);e.target.value=''};
 $('duplicateBtn').onclick=duplicateItem;$('deleteBtn').onclick=deleteItem;$('qualityBtn').onclick=showQualityReview;$('presentBtn').onclick=openPresentation;$('masterBtn').onclick=()=>setMasterMode(!masterMode);$('guideBtn').onclick=showGuide;if(CLOUD_ON){$('cloudBtn').hidden=false;$('cloudBtn').onclick=showCloud}

// Both PPTX pickers use the same staged reader and require the isolated runner.
// The flag still controls the legacy lab button and workbench, not authorization.
(function pptxEntry(){
 const lab=/[?&#]pptx-import-lab=1(&|$)/.test(location.search+location.hash);
 const H=window.AIStudioPptxImport,M=window.AIStudioPptxMap,V=window.AIStudioPptxView;if(!H||!M||!V)return;
 H.supported().then(ok=>{
  if(!ok)return;
  const picker=(isLab)=>{
   const input=document.createElement('input');input.type='file';input.id=isLab?'pptxLabFile':'pptxImportFile';input.accept='.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation';input.hidden=true;
   const btn=document.createElement('button');btn.type='button';btn.className='btn-ghost';btn.id=isLab?'pptxLabBtn':'pptxImportBtn';
   if(isLab)btn.textContent=tx('↥ ייבוא PPTX (חלקי, ניסיוני)','↥ Import PPTX (partial, lab)');
   else{btn.dataset.i18n='importPowerPoint';btn.textContent=tx(he.importPowerPoint,en.importPowerPoint)}
   $('importBtn').after(btn,input);
   btn.onclick=()=>{if(heldState)return;input.click()};
   input.onchange=e=>{const file=e.target.files?.[0];e.target.value='';if(file&&!heldState)void readPptx(file,!isLab)};
  };
  if(lab)picker(true);
  picker(false);
  // Local entry to the separate original-file workbench (the local server answers only GET on this route, so the probe is a no-store GET whose body is discarded). Shown only under this opt-in, on explicit loopback http, after a no-store same-origin route probe succeeds. Route readiness only, not parser readiness.
  if(lab&&location.protocol==='http:'&&/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)){
   const WB='/original-pptx.html',wl=document.createElement('a');wl.id='pptxWorkbenchLink';wl.className='add-slide';wl.target='_blank';wl.rel='noopener noreferrer';wl.hidden=true;wl.style.cssText='display:none;text-decoration:none;text-align:center;align-items:center';wl.setAttribute('aria-describedby','pptxWorkbenchHint');
   const wh=document.createElement('span');wh.id='pptxWorkbenchHint';wh.hidden=true;wh.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
   const wbProbe=async()=>{try{const r=await fetch(WB,{cache:'no-store',redirect:'manual',credentials:'omit'});try{r.body?.cancel()}catch{}return r.status===200&&!r.redirected&&r.type==='basic'}catch{return false}};
   const wbLabel=()=>{wl.textContent=tx('↗ סביבת קובץ מקורי (נפתחת בנפרד)','↗ Original-file workbench (opens separately)');wl.href=WB+(uiLang==='en'?'?lang=en':'');wl.title=wh.textContent=tx('הייבוא החלקי יוצר פרויקט חדש וניתן לעריכה. סביבת הקובץ המקורי נפתחת בלשונית נפרדת, עורכת טקסט בלבד ומורידה קובץ נפרד. הפרויקט הפתוח כאן לא ישתנה.','Partial import creates a new editable project. The original-file workbench opens in a separate tab, edits supported text in place and downloads a separate file. Your open project here is not changed.')};
   wbLabel();($('outlineBtn')||$('layoutBtn')).after(wl,wh);new MutationObserver(wbLabel).observe($('langBtn'),{childList:true});
   let wbOk=false;const show=ok=>{wbOk=ok;wl.hidden=!ok;wl.style.display=ok?'flex':'none';wh.hidden=!ok};
   wbProbe().then(show);
   let pending=false;const go=async e=>{e.preventDefault();if(!wbOk||!wl.isConnected||pending)return;pending=true;try{const ok=await wbProbe();if(!ok||!wl.isConnected){show(false);return}window.open(wl.href,'_blank','noopener,noreferrer')}finally{pending=false}};
   wl.addEventListener('click',go);wl.addEventListener('auxclick',e=>e.preventDefault());
  }
 });
 async function readPptx(file,ordinary){
   if(ordinary)dismissToast(); // A new file supersedes the preceding import result.
   // Closing this progress dialog by any route (Cancel, cross, backdrop, Escape) aborts the real read, guard worker and parser frame.
   const ac=new AbortController();let finished=false,closeRead;
   openModal(tx('קורא את הקובץ…','Reading the file…'),tx('הקובץ נבדק ונקרא בסביבה מבודדת. לא יובא דבר. ביטול עוצר את הקריאה.','The file is checked and read in an isolated frame. Nothing is imported. Cancel stops the read.'),(slot,close)=>{closeRead=close;const b=document.createElement('button');b.className='modal-secondary';b.id='pptxLabReadCancel';b.textContent=tx('ביטול','Cancel');b.onclick=close;slot.append(b)});
   const readDialog=$('modalRoot').firstElementChild;
   const watch=new MutationObserver(()=>{if(!finished&&!readDialog?.isConnected)ac.abort()});watch.observe($('modalRoot'),{childList:true});
   // Bake supported vertical anchors into editable text-box geometry using the SAME rich-text DOM renderer as the editor.
   // No new document semantics or schema: source remains intact and the ledger reports this lowering.
   const measureImportedText=o=>{
    const safe=normalizeDocument({schemaVersion:3,title:'measure',locale:'en-US',slides:[{id:'measure',objects:[o]}]}).slides[0].objects[0];
    if(!safe)return null;const box=stageObject(safe,false);box.style.visibility='hidden';box.style.left='-100000px';box.style.top='0';box.style.height='auto';
    const inner=box.querySelector('.inner-text');if(!inner)return null;inner.style.height='auto';
    document.body.append(box);try{return inner.getBoundingClientRect().height}finally{box.remove()}
   };
   const r=await H.run(file,(ser,media,skipped)=>M.mapDraft(ser,media,skipped,{measureText:measureImportedText,carryAlt:PPTX_ALT_ON}),{signal:ac.signal});
   finished=true;watch.disconnect();
   if(ac.signal.aborted){toast(tx('הקריאה בוטלה, לא יובא דבר','Read cancelled, nothing was imported'));return}
   closeRead?.();
   if(!r.ok){toast(tx('הייבוא נעצר, לא יובא דבר. סיבה: ','Import stopped, nothing was imported. Reason: ')+r.code);return}
   showPptxStaging(V.buildStaging(r.map,file.name),r.map,file.name,ordinary);
 }
 function showPptxStaging(v,map,fileName,ordinary){
  openModal(tx('ייבוא PPTX חלקי: בדיקה לפני שמירה','Partial PPTX import: review before saving'),tx('הקובץ עדיין לא יובא. זהו ייבוא חלקי: רקעים נתמכים, צבעי וגופני ערכת נושא והערות דובר פשוטות נקראים; אובייקטים ועיצובים לא נתמכים מפורטים למטה.','Nothing is imported yet. This is a partial import: supported backgrounds, theme colours/fonts and plain speaker notes are read; unsupported objects and formatting losses are listed below.'),(slot,close)=>{
   const sum=document.createElement('p');sum.className='pptx-lab-summary';sum.id='pptxLabSummary';
   sum.textContent=v.fileName+' · '+tx('בקובץ '+v.slides+' שקופיות ו־'+v.counts.objects+' אובייקטים. יובאו '+v.counts.mapped+(v.counts.refused?', לא יובאו '+v.counts.refused:'')+(v.counts.withLosses?', ו־'+v.counts.withLosses+' יובאו עם שינויים.':'.'),'The file has '+v.slides+' slides and '+v.counts.objects+' objects. '+v.counts.mapped+' imported'+(v.counts.refused?', '+v.counts.refused+' not imported':'')+(v.counts.withLosses?', and '+v.counts.withLosses+' imported with changes.':'.'));
   slot.append(sum);
   if(v.blockedReason){const bl=document.createElement('p');bl.className='pptx-lab-blocked';bl.id='pptxLabBlocked';bl.setAttribute('role','alert');bl.textContent=tx('אי אפשר לייבא את הקובץ הזה: אף אחד מהאובייקטים בו לא נתמך, ולכן לא ייווצר פרויקט. הפרויקט הפתוח לא ישתנה.','This file cannot be imported: none of its objects are supported, so no project will be created. Your open project will not change.');slot.append(bl)}
   const gl=(title,items)=>{if(!items.length)return;const h=document.createElement('p');h.className='pptx-lab-gh';h.textContent=title;const ul=document.createElement('ul');ul.className='pptx-lab-doc pptx-lab-group';for(const g of items){const li=document.createElement('li');li.textContent=tx(g.he,g.en)+' ('+g.n+')';ul.append(li)}slot.append(h,ul)};
   gl(tx('לא יובאו:','Not imported:'),v.groups.refused.map(g=>({he:g.he,en:g.en,n:g.n})));
   gl(tx('יובאו עם שינויים:','Imported with changes:'),v.groups.losses);
   gl(tx('נשמרו:','Kept:'),v.groups.kept||[]);
   const REASON_HE={picture:'תמונות עדיין לא נתמכות בייבוא, והאובייקט לא נוסף.',picturetype:'התמונה לא יובאה: סוג התמונה לא נתמך ב-Studio (רק PNG, JPEG, WEBP).',picturesize:'התמונה לא יובאה: התמונה גדולה מ-4 MB.',picturemedia:'התמונה לא יובאה: לא התקבלו נתוני התמונה או שלא ניתן היה לקרוא את חלק התמונה.',group:'קבוצות לא נתמכות: האובייקט והפריטים שבתוכו לא נוספו.',table:'טבלאות לא נתמכות, והאובייקט לא נוסף.',chart:'סוג האובייקט לא נתמך, והוא לא נוסף.',hidden:'אובייקט מוסתר לא נוסף.',other:'האובייקט לא נתמך ולא נוסף.'};
   const REASON_EN={picture:'Pictures are not supported yet; the object was not added.',picturetype:'Picture not imported: image type not supported by Studio (only PNG, JPEG, WEBP).',picturesize:'Picture not imported: image larger than 4 MB.',picturemedia:'Picture not imported: image bytes were not provided or the image part could not be read.',group:'Groups are not supported: the object and its contents were not added.',table:'Tables are not supported; the object was not added.',chart:'This object type is not supported; it was not added.',hidden:'A hidden object was not added.',other:'This object is not supported and was not added.'};
   const rowEl=(r,raw)=>{const d=document.createElement('div');d.className='pptx-lab-row';d.dataset.result=r.result;
    d.dir='auto';const head=document.createElement('strong');head.dir='auto';head.textContent=(r.result==='refused'?tx('לא יובא: ','Not imported: '):'')+tx('שקף ','Slide ')+r.slide+' · '+r.name+' ('+r.kind+')';
    d.append(head);if(r.outputIds.length){const ids=document.createElement('span');ids.className='pptx-lab-ids';ids.textContent='→ '+r.outputIds.join(', ');d.append(ids)}
    if(r.result==='refused'){const t=document.createElement('span');t.className='pptx-lab-reason';t.textContent=tx(REASON_HE[r.reasonKey]||REASON_HE.other,REASON_EN[r.reasonKey]||REASON_EN.other);d.append(t)}
    if(r.result!=='refused'||raw)for(const loss of r.losses){const t=document.createElement('span');t.className='pptx-lab-loss';t.dir='auto';t.textContent='• '+loss;d.append(t)}return d};
   const refusedRows=v.rows.filter(r=>r.result==='refused');
   if(refusedRows.length){const list=document.createElement('div');list.className='pptx-lab-rows pptx-lab-refused';list.style.cssText='max-height:160px;overflow:auto;text-align:start';for(const r of refusedRows)list.append(rowEl(r));slot.append(list)}
   const det=document.createElement('details');det.className='pptx-lab-tech';det.id='pptxLabTech';
   const dsum=document.createElement('summary');dsum.textContent=tx('פרטים טכניים (באנגלית): כל האובייקטים והערות על המסמך','Technical details: every object and document notes');det.append(dsum);
   if(v.docNotes.length){const ul=document.createElement('ul');ul.className='pptx-lab-doc';ul.dir='ltr';for(const n of v.docNotes){const li=document.createElement('li');li.textContent=n;ul.append(li)}det.append(ul)}
   const list=document.createElement('div');list.className='pptx-lab-rows';list.style.cssText='max-height:300px;overflow:auto;text-align:start';
   for(const r of v.rows)list.append(rowEl(r,true));
   det.append(list);slot.append(det);
   const row=document.createElement('div');row.className='modal-actions';
   const accept=document.createElement('button');accept.className='modal-primary';accept.id='pptxLabAccept';accept.textContent=tx('ייבא כפרויקט חדש (חלקי)','Import as a new project (partial)');accept.disabled=!v.canAccept;
   let createdId=null,saving=false,installed=false;
   const acceptLabel=accept.textContent;
   const savingLabel=document.createElement('span');savingLabel.className='sr-only';savingLabel.setAttribute('role','status');
   const setSaving=value=>{
    saving=value;
    const dialog=slot.parentElement,back=dialog.parentElement;
    accept.disabled=value;cancel.disabled=value;dl.disabled=value;
    // Keep the Saving status readable while its action is disabled; leave the shared stylesheet untouched.
    accept.style.opacity=value?'1':'';accept.style.cursor=value?'progress':'';
    dialog.querySelector('.modal-close').disabled=value;
    if(value){back.dataset.pptxSaving='true';accept.textContent=tx('שומר…','Saving…');savingLabel.textContent=accept.textContent;dialog.tabIndex=-1;dialog.focus()}
    else{delete back.dataset.pptxSaving;accept.textContent=acceptLabel;savingLabel.textContent='';dialog.removeAttribute('tabindex')}
   };
   const done=()=>{installed=true;toast(tx('יובא כפרויקט חדש (חלקי). הפרויקט הנוכחי נשמר ללא החלפה.','Imported as a new project (partial). Imported separately; your current deck was retained.'))};
   accept.onclick=async()=>{if(accept.disabled||saving)return;setSaving(true);
    try{
     if(createdId){if(await activateProject(createdId))done();return}
     const draft={...map.draft,title:String(fileName||'').replace(/\.pptx$/i,'').slice(0,90)||'PPTX import'};
     const incoming=loadImport(draft);
     if(!incoming)return;
     // Do not reset another caller's durable outcome while its create is in progress.
     if(ordinary&&!createInFlight)createOutcome={id:null,installed:false};
     const trackCreate=ordinary&&!createInFlight;
     let made;
     try{made=await createNewProject(incoming,{preserveUnchangedSource:ordinary})}
     finally{if(trackCreate&&createOutcome.id){createdId=createOutcome.id;if(lastCreatedOrphan===createdId)lastCreatedOrphan=null;}}
     if(made)done();
    }catch(error){
     if(createdId){if(projectId===createdId)done();return}
     toast(tx('הייבוא נכשל, הפרויקט הפתוח לא הוחלף ולא נוצר פרויקט מיובא: ','Import failed. Your open project was not replaced and no imported project was created: ')+error.message)
    }finally{
     setSaving(false);
     if(installed)close();else if(accept.isConnected)accept.focus();
    }};
   const dl=document.createElement('button');dl.className='modal-secondary';dl.id='pptxLabLedger';dl.textContent=tx('הורד דוח אובדן (JSON)','Download loss report (JSON)');
   dl.onclick=()=>download(new Blob([v.ledgerJson],{type:'application/json'}),String(fileName||'import').replace(/[^\w.-]+/g,'_')+'-loss-report.json');
   const cancel=document.createElement('button');cancel.className='modal-secondary';cancel.id='pptxLabCancel';cancel.textContent=tx('ביטול','Cancel');cancel.onclick=close;
   row.append(accept,dl,cancel);slot.append(row,savingLabel)})}
})();
 $('importBtn').onclick=()=>{if(heldState)return;$('importFile').click()};$('importFile').onchange=e=>{for(const f of Array.from(e.target.files||[]))enqueueImport(f);e.target.value=''};
 $('saveBtn').onclick=exportJSON;$('exportBtn').onclick=exportPPTX;
 $('showPromptBtn').onclick=showPrompt;$('langBtn').onclick=()=>{uiLang=uiLang==='he'?'en':'he';saveUiLang();const hadWelcome=!!document.getElementById('welcomeStrip');document.getElementById('welcomeStrip')?.remove();document.querySelector('.stage-topline')?.classList.remove('has-welcome');renderAll();renderRecovery();if(hadWelcome)drawWelcomeStrip();if(SAVE_OK.test(($('workspaceLabel').textContent||'').trim()))savedLabel(true)};
 $('slideSettingsBtn').onclick=()=>{inspectorMode='slide';renderInspector()};document.querySelector('.inspector-tabs button').onclick=()=>{inspectorMode='element';renderInspector()};$('commentsTabBtn').onclick=()=>{inspectorMode='comments';renderInspector()};
 $('deckTitle').addEventListener('change',e=>commit(()=>doc.title=safeString(e.target.value,90),{label:tx('שם המצגת','Deck title')}));
 $('slideCanvas').tabIndex=0;
 $('slideCanvas').addEventListener('pointerdown',startMarquee);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&projectStorageReady&&!heldState){clearTimeout(saveTimer);void persistCurrentProject();}});
 $('zoomIn').onclick=()=>setZoom(zoomFactor+.1);$('zoomOut').onclick=()=>setZoom(zoomFactor-.1);$('slideFrame').addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)||$('modalRoot').childElementCount||inlineEdit)return;e.preventDefault();setZoom(zoomFactor+(e.deltaY<0?.1:-.1))},{passive:false});$('fitZoom').onclick=()=>fitStage(true);$('rulerBtn').onclick=()=>setRulers(!rulersOn);$('slideFrame').addEventListener('pointermove',moveRulerMark);$('jumpProps').onclick=()=>{$('properties').scrollIntoView({block:'start'})};$('jumpSlide').onclick=()=>{$('slideFrame').scrollIntoView({block:'center'})};
 new ResizeObserver(()=>fitStage(false)).observe($('slideFrame'));
 document.addEventListener('keydown',()=>{kbMode=true},true);document.addEventListener('pointerdown',()=>{kbMode=false},true);
 // One eligibility rule for every outside-in paste or drop: not while a project is held, a text is being edited, a dialog is open, or focus is in a form field.
function pasteAllowed(target){return !heldState&&!inlineEdit&&!$('modalRoot').childElementCount&&!target?.closest?.('input,textarea,select,[contenteditable]')}
// Pictures from outside the app: Ctrl+V of a copied image, or dropping an image file on the slide. Same checks as the Image button.
function pictureFilesFrom(dt){return dt?[...(dt.files||[])].filter(f=>/^image\//.test(f.type)):[]}
// The paste event owns the choice. Real Chromium fires it on the focused non-editable element right after the Ctrl+V keydown (checked
// with a real key press on a button and on the stage), so there is no keydown timer: a copied picture wins; a picture the app refuses
// (wrong type, too big) is refused visibly and no object is pasted; with no picture on the clipboard the in-app object clipboard is pasted.
document.addEventListener('paste',e=>{
  if(!pasteAllowed(e.target))return;
  const files=pictureFilesFrom(e.clipboardData);
  if(files.length){
    e.preventDefault();
    if(files.length>1){toast(tx('הדבק תמונה אחת בכל פעם','Paste one picture at a time'));return}
    saveImageFile(files[0]);return;
  }
  if(objectClipboard){e.preventDefault();pasteObjects()}
});
{const frame=$('slideFrame');
 const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
 frame.addEventListener('dragover',e=>{if(hasFiles(e)&&!heldState)e.preventDefault()});
 frame.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();if(!pasteAllowed(e.target))return;
  const files=[...e.dataTransfer.files];
  if(files.length!==1){toast(tx('גררו תמונה אחת בכל פעם','Drop one picture at a time'));return}
  saveImageFile(files[0]);});}
document.addEventListener('keydown',e=>{
  if(heldState){heldKey(e);return;}
  if($('modalRoot').childElementCount){
    if(e.key==='Escape'){e.preventDefault();closeOrdinaryModal();return}
    if(e.target?.closest?.('#modalRoot input, #modalRoot textarea, #modalRoot select, #modalRoot [contenteditable]'))return;
    return;
  }
  if(inlineEdit)return;
  const node=e.target;
  if(node?.closest?.('input,textarea,select,[contenteditable]'))return;
  const errToast=$('toast');
  if(e.key==='Escape'&&errToast&&errToast.classList.contains('error')&&errToast.classList.contains('visible')){e.preventDefault();dismissToast();return;}
  if(e.key==='Tab'){cycleCanvasSelection(e);return;}
  if(e.key==='F5'){e.preventDefault();openPresentation();return;}
  const modifier=e.ctrlKey||e.metaKey;
  const key=e.key.toLowerCase();
  const slideTarget=node?.closest?.('#slideList .slide-item');
  const slideTargetIdx=slideTarget?Array.from($('slideList').children).indexOf(slideTarget):-1;
  const slideKeys=slideTargetIdx>=0&&(!selectedIds.size||slideTargetIdx!==slideIndex);
  // The shortcut acts on the FOCUSED thumbnail, not on whichever slide is open: make it the open slide first (same state change as clicking it).
  const syncSlideFocus=()=>{if(slideTargetIdx!==slideIndex){slideIndex=slideTargetIdx;clearSelection();setElementMode();renderAll()}};
  if(modifier&&!e.altKey&&!e.shiftKey&&key==='k'&&selectedIds.size===1&&current()&&current().type!=='text'&&!$('modalRoot').childElementCount){
    e.preventDefault();setObjectLink();
  }else if(modifier&&!e.altKey&&key==='g'&&selectedIds.size&&!inlineEdit&&!$('modalRoot').childElementCount&&!/^(INPUT|TEXTAREA|SELECT)$/.test(node?.tagName||'')&&!node?.isContentEditable){
    e.preventDefault();if(e.shiftKey)ungroupSelected();else groupSelected();
  }else if(modifier&&e.shiftKey&&!e.altKey&&key==='l'){
    e.preventDefault();if(!$('modalRoot').childElementCount)toggleLock();
  }else if(modifier&&!e.altKey&&['=','+','-','_','0'].includes(e.key)&&!$('modalRoot').childElementCount){
    // Editor zoom keys (replace the browser page zoom only while the editor has focus, and only outside fields and dialogs).
    e.preventDefault();if(e.key==='0')fitStage(true);else setZoom(zoomFactor+(e.key==='-'||e.key==='_'?-.1:.1));
  }else if(modifier&&key==='z'){
    e.preventDefault();
    if(e.shiftKey)redo();else undo();
  }else if(modifier&&key==='y'){
    e.preventDefault();redo();
  }else if(modifier&&key==='s'){
    e.preventDefault();exportJSON();
  }else if(modifier&&e.altKey&&!e.shiftKey&&(e.code==='KeyC'||e.code==='KeyV')&&!$('modalRoot').childElementCount){
    // Copy / paste style (PowerPoint's format painter shortcuts, Ctrl+Alt+C / Ctrl+Alt+V). Text keeps its words; the look of the first selected box is applied to the selected boxes of the same kind. One undo step; locked targets refuse.
    e.preventDefault();paintShortcut(e.code==='KeyC');
  }else if(slideKeys&&!$('modalRoot').childElementCount&&modifier&&!e.shiftKey&&!e.altKey&&['c','x','v','d'].includes(key)&&(key!=='v'||slideClipboard)){
    // Cutting the last slide is refused without clipboard changes. Slide paste otherwise falls through to object paste and restores thumbnail focus.
    e.preventDefault();syncSlideFocus();
    const multi=slideMulti.size>=2;
    if(key==='x'&&(multi?slideMulti.size>=doc.slides.length:doc.slides.length===1)){if(multi)toast(tx('לא ניתן לגזור את כל השקופיות','Cannot cut every slide'));else removeSlide();}
    else if(key==='c'||key==='x'){
      // Slide comments anchor to the original slide and are intentionally not copied. With several slides selected in the rail, all of them (in deck order) are copied/cut.
      slideClipboard=(multi?multiList():[active()]).map(x=>clone(x));objectClipboard=null;
      const n=slideClipboard.length;
      toast(n>1?tx(n+(key==='c'?' שקופיות הועתקו':' שקופיות נגזרו'),n+(key==='c'?' slides copied':' slides cut')):tx(key==='c'?'השקופית הועתקה':'השקופית נגזרה',key==='c'?'Slide copied':'Slide cut'));
      if(key==='x'){if(multi)removeSlides();else removeSlide()}
    }else if(key==='v'){
      const copies=slideClipboard.map(src=>{const c=clone(src);c.id=uid();c.objects.forEach(o=>o.id=uid());return c});
      commit(()=>{doc.slides.splice(slideIndex+1,0,...copies);slideIndex+=copies.length;slideMulti.clear();clearSelection()},{label:tx('הדבקת שקופיות','Paste slides')});
      if(copies.length>1)toast(tx(copies.length+' שקופיות הודבקו',copies.length+' slides pasted'));
    }else{if(multi)duplicateSlides();else duplicateSlide()}
    $('slideList').children[slideIndex]?.focus();
  }else if(slideKeys&&!$('modalRoot').childElementCount&&!modifier&&!e.shiftKey&&!e.altKey&&(e.key==='Delete'||e.key==='Backspace')){
    e.preventDefault();syncSlideFocus();
    if(slideMulti.size>=2){if(slideMulti.size>=doc.slides.length)toast(tx('לא ניתן למחוק את כל השקופיות','Cannot delete every slide'));else if(confirm(tx('למחוק '+slideMulti.size+' שקופיות?','Delete '+slideMulti.size+' slides?')))removeSlides()}
    else if(confirm(tx('למחוק את השקופית?','Delete slide?')))removeSlide();
    $('slideList').children[slideIndex]?.focus(); // after accept AND cancel: sync re-rendered the list
  }else if(modifier&&!e.shiftKey&&key==='c'&&selectedIds.size){
    e.preventDefault();copyObjects();
  }else if(modifier&&!e.shiftKey&&key==='x'&&selectedIds.size){
    e.preventDefault();cutObjects();
  }else if(modifier&&!e.shiftKey&&!e.altKey&&key==='b'&&!$('modalRoot').childElementCount&&selectedIds.size===1&&selectedIds.has(selectedId)&&current()?.type==='text'){
    // Same whole-box meaning as the panel's Bold/Regular choice (replaces per-run bold). Text editing keeps the browser/editor shortcut (inlineEdit and inputs return above).
    e.preventDefault();
    changeItem(item=>{item.bold=!item.bold;clearRunStyle(item,'bold')},true,tx('הדגשה','Bold'));
  }else if(modifier&&!e.shiftKey&&!e.altKey&&key==='m'&&!$('modalRoot').childElementCount){
    // New slide after the current one (PowerPoint's Ctrl+M): the same action as the + button, one undo step.
    e.preventDefault();addSlide();
  }else if(modifier&&e.shiftKey&&!e.altKey&&(e.key==='>'||e.key==='<')&&!$('modalRoot').childElementCount&&selectedIds.size===1&&selectedIds.has(selectedId)&&current()?.type==='text'){
    // Font size step on the selected text box (PowerPoint's Ctrl+Shift+> / Ctrl+Shift+<), 2 px per step, clamped 6..400. Text editing keeps its own behavior (inlineEdit and inputs return above).
    e.preventDefault();
    const d=e.key==='>'?2:-2;
    changeItem(item=>{item.fontSize=Math.min(400,Math.max(6,(item.fontSize||16)+d))},true,tx('גודל גופן','Font size'));
  }else if(modifier&&!e.shiftKey&&!e.altKey&&(key==='i'||key==='u')&&!$('modalRoot').childElementCount&&selectedIds.size===1&&selectedIds.has(selectedId)&&current()?.type==='text'){
    // Selected (not editing) text box: Ctrl+I / Ctrl+U apply or remove the existing run property on EVERY run (no box-level model property exists). If every run already has it, it is removed from all; otherwise it is set on all. One undo step. Text editing keeps its own Ctrl+I/U.
    e.preventDefault();
    const prop=key==='i'?'italic':'underline';
    changeItem(item=>{const paras=item.paragraphs||AIStudioRich.fromPlain(item.text);const runs=paras.flatMap(p=>p.runs||[]);if(!runs.length)return;const all=runs.every(r=>r[prop]===true);for(const r of runs){if(all)delete r[prop];else r[prop]=true}item.paragraphs=paras},true,key==='i'?tx('נטוי','Italic'):tx('קו תחתון','Underline'));
  }else if(modifier&&!e.shiftKey&&!e.altKey&&(key==='h'||key==='f')&&!$('modalRoot').childElementCount){
    e.preventDefault();showFindReplace();
  }else if(modifier&&!e.shiftKey&&key==='d'&&selectedIds.size){
    e.preventDefault();duplicateItem();
  }else if(modifier&&key==='a'){
    e.preventDefault();
    selEpoch++;selectedIds=new Set(editObjects().map(o=>o.id));
    selectedId=editObjects().at(-1)?.id||null;
    setElementMode();renderAll();
  }else if((e.key==='Delete'||e.key==='Backspace')&&selectedIds.size){
    e.preventDefault();deleteItem();
  }else if(modifier&&['[',']','{','}'].includes(e.key)&&(selectedIds.size||selectedId)&&!$('modalRoot').childElementCount){
    // Layer order, as in PowerPoint and Canva: Ctrl+] / Ctrl+[ one step, Ctrl+Shift+] / Ctrl+Shift+[ to the very front or back.
    // Acts on the whole selection and keeps the selected objects' relative order.
    e.preventDefault();const toEdge=e.shiftKey||e.key==='{'||e.key==='}',up=e.key===']'||e.key==='}';
    applyLayerOrder({up,toEdge});
  }else if(!modifier&&!e.altKey&&!e.shiftKey&&(e.key==='PageDown'||e.key==='PageUp')&&!$('modalRoot').childElementCount){
   // PageUp/PageDown navigate slides from anywhere outside form fields and dialogs, the rail included (as in PowerPoint's thumbnail pane).
    // Previous or next slide from the keyboard. No wrap-around; the selection is cleared like a click on a thumbnail.
    const next=slideIndex+(e.key==='PageDown'?1:-1);if(next<0||next>=doc.slides.length)return;
    e.preventDefault();slideIndex=next;clearSelection();setElementMode();renderAll();
  }else if(modifier&&e.shiftKey&&!e.altKey&&!$('modalRoot').childElementCount&&
           node===document.activeElement&&node?.matches?.('#slideList > .slide-item')&&
           ['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
    e.preventDefault();
    const source=Array.from(node.parentElement.children).indexOf(node);
    const last=doc.slides.length-1;
    const target=e.key==='Home'?0:e.key==='End'?last:source+(e.key==='ArrowUp'?-1:1);
    moveSlideTo(source,target,true);
  }else if(!modifier&&e.shiftKey&&!e.altKey&&!$('modalRoot').childElementCount&&node===document.activeElement&&node?.matches?.('#slideList > .slide-item')&&['ArrowUp','ArrowDown'].includes(e.key)){
    // Shift+Up/Down: extend the slide range from the current slide to the focused slide's neighbour (selection only, nothing moves)
    e.preventDefault();const f=Array.from(node.parentElement.children).indexOf(node),t=Math.max(0,Math.min(doc.slides.length-1,f+(e.key==='ArrowUp'?-1:1)));
    const a=Math.min(slideIndex,t),b=Math.max(slideIndex,t);slideMulti=new Set(doc.slides.slice(a,b+1).map(x=>x.id));if(slideMulti.size<2)slideMulti.clear();renderThumb();$('slideList').children[t]?.focus();
    toast(slideMulti.size?tx(slideMulti.size+' שקופיות נבחרו',slideMulti.size+' slides selected'):tx('בחירה נוספת נוקתה','Selection cleared'));
  }else if(e.key==='Escape'&&slideMulti.size&&node?.closest?.('#slideList')){
    e.preventDefault();const f=Array.from($('slideList').children).indexOf(node.closest('.slide-item'));slideMulti.clear();renderThumb();$('slideList').children[f>=0?f:slideIndex]?.focus();
  }else if(e.key==='Escape'){
    clearSelection();renderAll();
  }else if(selectedIds.size&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    const step=e.shiftKey?10:1;
    const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;
    const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;
    nudgeSelected(dx,dy);
  }
});
 // Additional actions are intentionally accessible from keyboard through native buttons.
 const menu=document.createElement('div');menu.className='export-more';const png=document.createElement('button');png.textContent='PNG';png.title=tx('ייצא את השקופית כתמונה','Export current slide as PNG');Object.assign(png.style,{background:'transparent',color:'#6b62dc',fontSize:'11px',fontWeight:'700',border:'1px solid #e4e5f1',borderRadius:'7px',padding:'7px 9px'});png.onclick=()=>exportPNG();menu.appendChild(png);const selb=document.createElement('button');selb.id='exportSelBtn';selb.textContent=tx('בחירה…','Select…');selb.title=tx('ייצוא שקופיות נבחרות כ־PNG או PDF','Export selected slides as PNG or PDF');selb.style.cssText=png.style.cssText;selb.onclick=openExportSelection;menu.appendChild(selb);const pdf=document.createElement('button');pdf.id='pdfBtn';pdf.textContent='PDF';pdf.title=tx('שמור את כל השקופיות כ־PDF דרך חלון ההדפסה של הדפדפן','Save all slides as PDF through the browser print dialog');pdf.style.cssText=png.style.cssText;pdf.onclick=printAllSlides;menu.appendChild(pdf);const htmlBtn=document.createElement('button');htmlBtn.id='htmlBtn';htmlBtn.textContent='HTML';htmlBtn.title=tx('ייצא כקובץ HTML עצמאי עם אנימציות, מצב הצגה וניווט מקלדת — רץ בדפדפן בלי אינטרנט','Export a self-contained HTML file with animations, present mode and keyboard navigation — runs offline in the browser');htmlBtn.style.cssText=png.style.cssText;htmlBtn.onclick=exportHTML;menu.appendChild(htmlBtn);const canvaBtn=document.createElement('button');canvaBtn.id='canvaBtn';canvaBtn.textContent='Canva';canvaBtn.title=tx('ייצא PPTX להעלאה ל-Canva, עם סקירת תאימות מלאה לפני הייצוא','Export a PPTX for upload to Canva, with a full compatibility review before exporting');canvaBtn.style.cssText=png.style.cssText;canvaBtn.onclick=exportCanva;menu.appendChild(canvaBtn);const relabelExport=()=>{png.title=tx('ייצא את השקופית כתמונה','Export current slide as PNG');selb.textContent=tx('בחירה…','Select…');selb.title=tx('ייצוא שקופיות נבחרות כ־PNG או PDF','Export selected slides as PNG or PDF')};new MutationObserver(relabelExport).observe($('langBtn'),{childList:true,characterData:true,subtree:true});$('toolbarSecondary').appendChild(menu);
}
new MutationObserver(renderSaveChip).observe($('workspaceLabel'),{childList:true,characterData:true,subtree:true});
renderSaveChip();
// marker CSS lives in styles.css (external, CSP-safe); it must stay equal to AIStudioRich.MARKER_CSS (checked by e2e)
// Optional canvas-first chrome. Core editor controls keep their own events and storage semantics.
function wireCanvasFocus(){
 const root=document.documentElement,stage=$('stageScroll'),primary=stage.querySelector('.stage-bottom .zoom');
 const propBox=$('properties'),notesMode=()=>inspectorMode==='comments';
 const toggle=document.createElement('button');toggle.id='editorFocusView';toggle.type='button';toggle.className='editor-focus-switch';
 const context=document.createElement('div');context.id='focusContext';context.className='focus-context';context.setAttribute('role','group');
 const dock=document.createElement('div');dock.id='focusDock';dock.className='focus-dock';dock.setAttribute('role','group');
 const inspector=document.querySelector('.inspector'),slides=document.querySelector('.slides-panel');
 inspector.id='focusInspectorPanel';slides.id='focusSlidesPanel';
 const controls=document.querySelector('.toolbar-tools');controls.id='focusToolPanel';
 primary.append(toggle);stage.before(context);stage.after(dock);
 const specs=[
  ['layouts','▤','פריסות','Layouts','layoutBtn'],['text','T','טקסט','Text','addTextBtn'],
  ['images','▧','תמונות','Images','addImageBtn'],['brand','◉','מותג','Brand','brandKitBtn'],
  ['slides','▥','שקופיות','Slides',null,slides],['inspector','◫','מאפיינים','Properties',null,inspector],
  ['tools','⋯','כל הכלים','All tools',null,controls]
 ];
 const ready=()=>!heldState&&!inlineEdit&&!$('modalRoot').childElementCount;
 const panels=specs.filter(([, , , , , el])=>el);
 const desktop=matchMedia('(min-width:1000px)'),modeKey='ai-studio-editor-view-v1';
 let wantsCanvas=true;
 try{wantsCanvas=localStorage.getItem(modeKey)!=='full';}catch{}
 let enabled=false,open='',shownKey='',focusSnapshot='',lastFocused=null,desktopReturn=null;
 // Keep desktop-only focus from falling to BODY when the CSS breakpoint hides its node.
 const belongsToCanvasChrome=el=>!!el&&(dock.contains(el)||context.contains(el)||el===toggle);
 document.addEventListener('focusin',event=>{
  lastFocused=event.target;
  if(!desktopReturn||desktopReturn.dialog?.contains(event.target))return;
  if(event.target===$('deckTitle')&&!desktopReturn.dialog?.isConnected)desktopReturn.dialog=null;
  else desktopReturn=null;
 });
 const clearOnMobileInput=()=>{if(!desktop.matches&&!desktopReturn?.dialog?.isConnected)desktopReturn=null};
 document.addEventListener('pointerdown',clearOnMobileInput,true);
 document.addEventListener('keydown',clearOnMobileInput,true);
 function selectPanel(name){
  open=name===open?'':name;root.dataset.focusPanel=open;
  for(const [key] of panels)$('focusDock-'+key).setAttribute('aria-expanded',String(open===key));
 }
 for(const [key,symbol,he,en,target,panel] of specs){
  const b=document.createElement('button');b.id='focusDock-'+key;b.type='button';
  const mark=document.createElement('span');mark.textContent=symbol;mark.setAttribute('aria-hidden','true');mark.className='focus-dock-symbol';
  const word=document.createElement('span');word.className='focus-dock-label';b.append(mark,word);dock.append(b);
  if(panel){b.setAttribute('aria-controls',panel.id);b.setAttribute('aria-expanded','false')}
  b.onclick=()=>{if(!ready())return;if(panel){selectPanel(key);if(open===key)[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')].find(el=>el.tabIndex>=0&&el.getClientRects().length)?.focus();return}const real=$(target);if(real&&!real.disabled)real.click()};
 }
 for(const [key,,,,,panel] of panels)panel.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!enabled||open!==key||!ready())return;
  // Let the existing rail shortcut clear the range and retain thumbnail focus first.
  if(key==='slides'&&slideMulti.size&&event.target?.closest?.('#slideList'))return;
  event.preventDefault();event.stopPropagation();selectPanel(key);$('focusDock-'+key).focus();
 });
 const modes={slide:['רקע השקופית','Slide background',[['slideBackground','color']]],text:['טקסט','Text',[['fontFamily','select'],['bold','toggle'],['align','select'],['color','color']]],shape:['צורה','Shape',[['shape','select'],['color','color']]],image:['תמונה','Image',[['imageFrame','select'],['replaceImageBtn','action']]],multi:['בחירה מרובה','Multiple selection',[]]};
 const bound=()=>JSON.stringify([projectId,slideIndex,masterMode,inspectorMode,[...selectedIds],current()?.id]);
 const source=(key,kind)=>kind==='action'?propBox.querySelector('#'+key):propBox.querySelector(`[data-prop="${key}"]`);
 function refresh(){
  toggle.textContent=enabled?tx('עורך מלא','Full editor'):tx('תצוגת קנבס','Canvas view');toggle.setAttribute('aria-pressed',String(enabled));
  context.setAttribute('aria-label',tx('כלים לבחירה','Selection tools'));dock.setAttribute('aria-label',tx('כלי קנבס','Canvas commands'));
  for(const [key,symbol,he,en] of specs)$('focusDock-'+key).querySelector('.focus-dock-label').textContent=tx(he,en);
  if(!enabled)return;
  const mode=notesMode()||selectedIds.size>1?'multi':inspectorMode==='slide'||!current()?'slide':current().type;
  const [he,en,items]=modes[mode]||modes.multi;
  const live=items.map(([key,kind])=>[key,kind,source(key,kind)]).filter(([key,kind,node])=>node&&(key!=='color'||!$('colorMixedNote')));
  const key=JSON.stringify([uiLang,mode,live.map(([id])=>id)]);
  focusSnapshot=bound();
  if(key!==shownKey){
   shownKey=key;context.replaceChildren();const label=document.createElement('span');label.className='focus-context-title';label.textContent=tx(he,en);context.append(label);
   for(const [name,kind,real] of live){
    const node=kind==='select'?real.cloneNode(true):document.createElement(kind==='color'?'input':'button');
    node.removeAttribute('data-prop');node.id='focusProp-'+name;node.className='focus-quick';
    const words=real.getAttribute('aria-label')||real.textContent.trim();node.setAttribute('aria-label',words);node.title=words;
    if(kind==='color')node.type='color';
    if(kind==='toggle'||kind==='action'){node.type='button';node.textContent=kind==='toggle'?tx('מודגש','Bold'):real.textContent}
    const apply=()=>{const original=source(name,kind);if(!enabled||!ready()||bound()!==focusSnapshot||!original||original.disabled)return;
     if(kind==='action'){original.click();return;}
     original.value=kind==='toggle'?String(original.value!=='true'):node.value;
     original.dispatchEvent(new Event(kind==='color'?'input':'change',{bubbles:true}));
    };
    node.addEventListener(kind==='action'||kind==='toggle'?'click':kind==='color'?'input':'change',apply);context.append(node);
   }
  }
  for(const [name,kind,real] of live){const n=$('focusProp-'+name);n.disabled=real.disabled;if(kind==='toggle')n.setAttribute('aria-pressed',String(real.value==='true'));else if(kind!=='action'&&n.value!==real.value)n.value=real.value;}
 }
 function applyView(explicit=false){
  const wide=desktop.matches,next=wide&&wantsCanvas;
  const active=document.activeElement,focused=active===document.body?lastFocused:active;
  const modal=$('modalRoot').firstElementChild,fallback=$('deckTitle');
  if(!wide){
   // While a dialog is open, leave focus inside it. Only redirect its future return if its launcher vanished.
   const oldReturn=modal&&modalReturnFocus?.el;
   if(belongsToCanvasChrome(oldReturn)){
    desktopReturn={target:oldReturn,dialog:modal};modalReturnFocus=captureModalFocus(fallback);
   }else if(!modal&&belongsToCanvasChrome(focused))desktopReturn={target:focused,dialog:null};
  }
  if(next!==enabled||explicit){
   const panelToKeep=next&&!explicit&&focused?.isConnected?panels.find(([, , , , , el])=>el.contains(focused))?.[0]:null;
   enabled=next;root.dataset.canvasFocus=String(enabled);
   if(open)selectPanel(open);
   if(enabled){dock.append(toggle);if(panelToKeep)selectPanel(panelToKeep);}
   else primary.append(toggle);
  }
  refresh();
  if(explicit){desktopReturn=null;toggle.focus();return;}
  if(!wide){if(!modal&&desktopReturn&&belongsToCanvasChrome(focused))fallback.focus();return;}
  const pending=desktopReturn;desktopReturn=null;
  if(!pending?.target.isConnected||!pending.target.getClientRects().length)return;
  if(modal&&pending.dialog===modal&&modalReturnFocus?.el===fallback)modalReturnFocus=captureModalFocus(pending.target);
  else if(!modal&&document.activeElement===fallback)pending.target.focus();
 }
 toggle.onclick=()=>{
  if(!ready()||!desktop.matches)return;
  wantsCanvas=!enabled;
  try{localStorage.setItem(modeKey,wantsCanvas?'canvas':'full');}catch{}
  applyView(true);
 };
 desktop.addEventListener('change',()=>applyView());
 new MutationObserver(()=>{if(enabled)refresh()}).observe(propBox,{childList:true});
 new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['lang']});
 applyView();
}
// Editor chrome only. The original CSS grid stays unchanged when there is no pointer effect.
function wireStageDotHover(){
 const root=document.documentElement,stage=$('stageScroll');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(any-hover: hover) and (any-pointer: fine)');
 const layer=document.createElement('canvas');layer.className='stage-dot-hover';layer.setAttribute('aria-hidden','true');layer.hidden=true;
 const ctx=layer.getContext('2d');if(!ctx)return;stage.prepend(layer);
 const step=16,radius=51;
 let target=null,point=null,amount=0,frame=0,prev=0;
 const available=()=>root.dataset.canvasFocus==='true'&&fine.matches&&!reduced.matches&&!document.hidden;
 function reset(){
  if(frame)cancelAnimationFrame(frame);frame=0;prev=0;point=target=null;amount=0;layer.hidden=true;
 }
 function queue(){if(!frame)frame=requestAnimationFrame(paint);}
 function leave(){target=null;if(point)queue();}
 function paint(time){
  frame=0;if(!available()){reset();return;}
  const dt=Math.min(prev?time-prev:16,40);prev=time;
  const goal=target?1:0;
  amount+=(goal-amount)*(1-Math.exp(-dt/(target?48:70)));
  if(!target&&amount<.018){reset();return;}
  if(!point)return;
  if(target){const follow=1-Math.exp(-dt/35);point.x+=(target.x-point.x)*follow;point.y+=(target.y-point.y)*follow;}
  const rect=stage.getBoundingClientRect(),w=stage.clientWidth,h=stage.clientHeight;
  const sx=stage.scrollLeft,sy=stage.scrollTop,dpr=Math.min(devicePixelRatio||1,2);
  const px=point.x-rect.left-stage.clientLeft,py=point.y-rect.top-stage.clientTop;
  if(!w||!h){reset();return;}
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
  layer.style.width=w+'px';layer.style.height=h+'px';layer.style.transform=`translate(${sx}px,${sy}px)`;
  layer.hidden=false;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  // CSS radial-gradient centers are half a tile from the stage padding edge.
  const ground=getComputedStyle(root).getPropertyValue('--focus-ground').trim();
  const rgb=root.dataset.theme==='dark'?'172,157,255':'115,80,215';
  const start=(p)=>Math.floor((p-radius-step/2)/step)*step+step/2;
  for(let y=start(py);y<py+radius;y+=step)for(let x=start(px);x<px+radius;x+=step){
   const dx=x-px,dy=y-py,d=Math.hypot(dx,dy);if(d>=radius)continue;
   const power=amount*(1-d/radius)**1.5;if(power<.018)continue;
   const move=4.2*power/(d||1),nx=x+dx*move,ny=y+dy*move;
   ctx.fillStyle=ground;ctx.globalAlpha=Math.min(power*3,1);ctx.fillRect(x-1.6,y-1.6,3.2,3.2);
   const glow=ctx.createRadialGradient(nx,ny,.3,nx,ny,5);glow.addColorStop(0,`rgba(${rgb},.68)`);glow.addColorStop(.45,`rgba(${rgb},.22)`);glow.addColorStop(1,`rgba(${rgb},0)`);
   ctx.globalAlpha=Math.min(power*1.4,1);ctx.fillStyle=glow;ctx.fillRect(nx-5,ny-5,10,10);
   ctx.fillStyle=`rgb(${rgb})`;ctx.globalAlpha=Math.min(power*1.35,.88);ctx.beginPath();ctx.arc(nx,ny,1+power*.38,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  if(Math.abs(goal-amount)>.005||(target&&Math.hypot(point.x-target.x,point.y-target.y)>.15))queue();else prev=0;
 }
 stage.addEventListener('pointermove',e=>{
  if(!available())return;
  if(e.pointerType!=='mouse'||e.buttons||e.target.closest('.slide-scale,button,input,select,textarea,a,[role=button]')){leave();return;}
  target={x:e.clientX,y:e.clientY};if(!point)point={...target};queue();
 },{passive:true});
 for(const event of ['pointerleave','pointerdown','pointercancel'])stage.addEventListener(event,leave,{passive:true});
 stage.addEventListener('scroll',reset,{passive:true});window.addEventListener('resize',reset,{passive:true});window.addEventListener('blur',reset);
 for(const preference of [reduced,fine])preference.addEventListener('change',reset);
 document.addEventListener('visibilitychange',reset);
 new MutationObserver(reset).observe(root,{attributes:true,attributeFilter:['data-canvas-focus','data-theme']});
}
wire();wireLegacyRecovery();wireCanvasFocus();wireStageDotHover();renderAll();void initProjectLibrary();
async function revealGateLogout(){
  if(location.protocol!=='https:') return;
  try {
    const response=await fetch('/login',{method:'GET',credentials:'omit',redirect:'error'});
    if(response.status!==200 || !response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) return;
    if((await response.text()).includes('action="/gate/login"')) $('gateLogoutForm').hidden=false;
  } catch {
    // A failed probe leaves the form hidden.
  }
}
$('gateLogoutForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const button=$('gateLogoutBtn');
  if(event.currentTarget.hidden || button.disabled) return;
  button.disabled=true;

  try {
    const response=await fetch('/gate/logout',{method:'POST',credentials:'same-origin',redirect:'manual'});
    if(response.ok || response.type==='opaqueredirect' || response.status===303){
      location.assign('/login');
      return;
    }
  } catch {
    // Network failures use the same retry message as rejected responses.
  }

  button.disabled=false;
  toast(tx('היציאה נכשלה, נסו שוב','Log out failed, try again'));
});
void revealGateLogout();
})();
