/* Local outline model. No storage, network or content generation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AIStudioOutline=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const LIMITS={slides:12,deckTitle:90,title:70,body:420,lines:8};const LAYOUTS=['title','body','two','section','statement'];
function validate(plan){const errors=[];if(!plan||typeof plan!=='object')return{ok:false,errors:[{field:'plan',code:'required'}]};
 const check=(v,max,field,required=true)=>{if(typeof v!=='string'||(required&&!v.trim()))errors.push({field,code:'required'});else if(v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))errors.push({field,code:'too-long-or-control'});};
 check(plan.title,LIMITS.deckTitle,'title');if(!['en-US','he-IL'].includes(plan.locale))errors.push({field:'locale',code:'unsupported'});
 if(!Array.isArray(plan.slides)||!plan.slides.length||plan.slides.length>LIMITS.slides)errors.push({field:'slides',code:'count'});
 else plan.slides.forEach((s,i)=>{if(!s||typeof s!=='object'){errors.push({field:'slides.'+i,code:'required'});return}check(s.title,LIMITS.title,'slides.'+i+'.title');check(s.body,LIMITS.body,'slides.'+i+'.body',false);if(typeof s.body==='string'&&s.body.split('\n').length>LIMITS.lines)errors.push({field:'slides.'+i+'.body',code:'lines'});if(!LAYOUTS.includes(s.layout))errors.push({field:'slides.'+i+'.layout',code:'unsupported'});if(['section','statement'].includes(s.layout)&&typeof s.body==='string'&&s.body.trim())errors.push({field:'slides.'+i+'.body',code:'layout-no-body'});});
 return{ok:!errors.length,errors};}
function build(plan,{uid,layoutObjects}){const result=validate(plan);if(!result.ok)return result;
 const slides=plan.slides.map(s=>{const objects=layoutObjects(s.layout),texts=objects.filter(o=>o.type==='text');if(!texts.length)throw Error('Layout has no editable title');texts[0].text=s.title.trim();delete texts[0].paragraphs;
 for(let i=1;i<texts.length;i++){texts[i].text=i===1?s.body.trim():'';delete texts[i].paragraphs;}
 // Preserve all authored content in the first body. Two-column layout intentionally leaves a second editable column empty.
 return{id:uid(),title:s.title.trim(),background:'#F9F7F1',objects};});
 return{ok:true,document:{schemaVersion:6,title:plan.title.trim(),locale:plan.locale,slides}};}
function seed(kind,locale){const en=locale==='en-US';const names={blank:en?['','','']:['','',''],update:en?['Work update','Progress','Next steps']:['עדכון עבודה','התקדמות','הצעדים הבאים'],pitch:en?['Our idea','The problem','The solution','The plan','The ask']:['הרעיון שלנו','הבעיה','הפתרון','התוכנית','הבקשה'],talk:en?['Talk title','Main idea','Takeaways']:['נושא ההרצאה','הרעיון המרכזי','מה לוקחים הלאה']};const headings=names[kind]||names.blank;return{title:'',locale,slides:headings.map((title,i)=>({title,body:'',layout:i===0?'title':'body'}))};}
function parseText(source,locale){
 if(typeof source!=='string'||source.length>12000)return{ok:false,errors:[{field:'paste',code:'paste-size'}]};
 const lines=source.replace(/\r\n?/g,'\n').split('\n');let title=null,slides=[],current=null;const errors=[];
 for(let i=0;i<lines.length;i++){const line=lines[i];
  if(/^# /.test(line)){if(title!==null||slides.length){errors.push({field:'paste',code:'paste-syntax',line:i+1});continue}title=line.slice(2);continue}
  if(/^## /.test(line)){current={title:line.slice(3),body:'',layout:slides.length?'body':'title',lines:[]};slides.push(current);continue}
  if(/^\s*#{1,6}(?:\s|$)/.test(line)||/^\s*(```|~~~)/.test(line)){errors.push({field:'paste',code:'paste-syntax',line:i+1});continue}
  if(current)current.lines.push(line);else if(line.trim())errors.push({field:'paste',code:'paste-syntax',line:i+1});
 }
 const plan={title:title===null?'':title,locale,slides:slides.map(({lines,...s})=>({...s,body:lines.join('\n').trim()}))};
 if(title===null)errors.push({field:'paste',code:'paste-syntax'});
 errors.push(...validate(plan).errors);return errors.length?{ok:false,errors}:{ok:true,plan};
}

// ---- Source registry (user-provided strings only: no fetching, no verification of what a source says) ----
// plan.sources=[{id:'S1',text}] and slide.src=['S1',...] live in the dialog. They are expanded into plain editable text on creation.
const SRC={max:8,text:100,perSlide:3};
function sourceErrors(plan){const errors=[],list=Array.isArray(plan.sources)?plan.sources:[];
 if(list.length>SRC.max)errors.push({field:'sources',code:'source-count'});
 const ids=new Set();list.forEach((x,i)=>{if(!x||typeof x.id!=='string'||!/^S[1-9]\d?$/.test(x.id)||ids.has(x.id))errors.push({field:'sources.'+i,code:'source-id'});else ids.add(x.id);
  if(!x||typeof x.text!=='string'||!x.text.trim())errors.push({field:'sources.'+i,code:'source-empty'});
  else if(x.text.length>SRC.text||/[\u0000-\u001f]/.test(x.text))errors.push({field:'sources.'+i,code:'source-long'})});
 (plan.slides||[]).forEach((c,i)=>{const m=Array.isArray(c&&c.src)?c.src:[];if(!m.length)return;
  if(['section','statement'].includes(c.layout))errors.push({field:'slides.'+i+'.sources',code:'source-layout'});
  for(const id of m)if(!ids.has(id))errors.push({field:'slides.'+i+'.sources',code:'source-unsupported',id})});
 return errors;}
// Status of one card: 'none' (no sources chosen), 'ok', or 'unsupported' (maps to a source that was removed).
function cardSupport(plan,i){const c=plan.slides[i],m=Array.isArray(c&&c.src)?c.src:[];if(!m.length)return{status:'none',missing:[]};
 const have=new Set((plan.sources||[]).map(x=>x.id)),missing=m.filter(id=>!have.has(id));return{status:missing.length?'unsupported':'ok',missing};}
function hasSourceData(plan){return !!((plan.sources&&plan.sources.length)||(plan.slides||[]).some(c=>c&&c.src&&c.src.length));}
function expandSources(plan,labels){const list=plan.sources||[];if(!list.length&&!(plan.slides||[]).some(c=>c&&c.src&&c.src.length))return{plan,notes:null};
 const notes=[],slides=plan.slides.map(c=>{const m=(c.src||[]);const {src,...rest}=c;if(!m.length){notes.push('');return rest}
  notes.push(labels.notes+' '+m.map(id=>id+': '+((list.find(x=>x.id===id)||{}).text||'')).join('; '));
  return{...rest,body:(rest.body?rest.body+'\n':'')+'['+m.join(', ')+']'}});
 for(let k=0;k<list.length;k+=SRC.perSlide){const part=list.slice(k,k+SRC.perSlide);notes.push('');slides.push({title:labels.title+(list.length>SRC.perSlide?' ('+(k/SRC.perSlide+1)+')':''),body:part.map(x=>x.id+': '+x.text.trim()).join('\n'),layout:'body'})}
 return{plan:{...plan,slides,sources:undefined},notes};}
function buildWithSources(plan,ctx,labels){const e=sourceErrors(plan);if(e.length)return{ok:false,errors:e};
 const x=expandSources(plan,labels);const r=build(x.plan,ctx);if(!r.ok||!x.notes)return r;
 r.document.slides.forEach((s,i)=>{if(x.notes[i])s.notes=x.notes[i]});return r;}

const DRAFT={format:'ai-studio-outline-draft',version:1,versionSources:2,maxChars:524288,deckTitle:1000,title:1000,body:5000,slides:12,sourceText:400};
// One shared shape check for export AND open. Draft bounds are wider than the editing limits on purpose, so unfinished
// or over-limit raw work can be backed up and reloaded; the normal review step still reports over-limit cards.
function draftShape(plan,locale){
 const bad=code=>({ok:false,errors:[{field:'draft',code}]});
 if(!plan||typeof plan!=='object'||Array.isArray(plan))return bad('draft-shape');
 if(!['en-US','he-IL'].includes(plan.locale))return bad('draft-shape');
 if(locale!==undefined&&plan.locale!==locale)return bad('draft-locale');
 if(typeof plan.title!=='string'||plan.title.length>DRAFT.deckTitle||!Array.isArray(plan.slides)||!plan.slides.length||plan.slides.length>DRAFT.slides)return bad('draft-limits');
 for(const s of plan.slides){
  if(!s||typeof s!=='object'||Array.isArray(s))return bad('draft-shape');
  if(typeof s.title!=='string'||typeof s.body!=='string'||!LAYOUTS.includes(s.layout))return bad('draft-shape');
  if(s.title.length>DRAFT.title||s.body.length>DRAFT.body)return bad('draft-limits');}
 if(plan.sources!==undefined||plan.slides.some(s=>s.src!==undefined)){
  const list=plan.sources===undefined?[]:plan.sources,idOk=id=>typeof id==='string'&&/^S[1-9]\d?$/.test(id);
  if(!Array.isArray(list))return bad('draft-shape');if(list.length>SRC.max)return bad('draft-limits');
  const seen=new Set();for(const x of list){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>k!=='id'&&k!=='text')||!idOk(x.id)||seen.has(x.id)||typeof x.text!=='string')return bad('draft-shape');if(x.text.length>DRAFT.sourceText)return bad('draft-limits');seen.add(x.id)}
  for(const c of plan.slides){if(c.src===undefined)continue;if(!Array.isArray(c.src)||c.src.length>SRC.max||new Set(c.src).size!==c.src.length||!c.src.every(idOk))return bad('draft-shape')}
 }
 return{ok:true};
}
function exportDraft(plan){
 const c=draftShape(plan);if(!c.ok)return c;
 const withSources=hasSourceData(plan);
 const text=JSON.stringify(withSources?{format:DRAFT.format,version:DRAFT.versionSources,locale:plan.locale,title:plan.title,sources:(plan.sources||[]).map(x=>({id:x.id,text:x.text})),slides:plan.slides.map(s=>({title:s.title,body:s.body,layout:s.layout,src:[...(s.src||[])]}))}
  :{format:DRAFT.format,version:DRAFT.version,locale:plan.locale,title:plan.title,slides:plan.slides.map(s=>({title:s.title,body:s.body,layout:s.layout}))},null,2)+'\n';
 if(text.length>DRAFT.maxChars)return{ok:false,errors:[{field:'draft',code:'draft-limits'}]};
 return{ok:true,text};
}
function parseDraft(source,locale){
 const bad=code=>({ok:false,errors:[{field:'draft',code}]});
 if(typeof source!=='string'||source.length>DRAFT.maxChars)return bad('draft-size');
 let d;try{d=JSON.parse(source)}catch{return bad('draft-json')}
 if(!d||typeof d!=='object'||Array.isArray(d)||d.format!==DRAFT.format)return bad('draft-format');
 if(d.version!==DRAFT.version&&d.version!==DRAFT.versionSources)return bad('draft-version');
 const v2=d.version===DRAFT.versionSources;
 if(Object.keys(d).some(k=>!['format','version','locale','title','slides'].concat(v2?['sources']:[]).includes(k)))return bad('draft-shape');
 if(Array.isArray(d.slides)&&d.slides.some(s=>s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).some(k=>!['title','body','layout'].concat(v2?['src']:[]).includes(k))))return bad('draft-shape');
 const c=draftShape(d,locale);if(!c.ok)return c;
 if(v2)return{ok:true,plan:{title:d.title,locale:d.locale,sources:(d.sources||[]).map(x=>({id:x.id,text:x.text})),slides:d.slides.map(s=>({title:s.title,body:s.body,layout:s.layout,src:[...(s.src||[])]}))}};
 return{ok:true,plan:{title:d.title,locale:d.locale,slides:d.slides.map(s=>({title:s.title,body:s.body,layout:s.layout}))}};
}
// ---- Overflow re-flow (CP-2): overflowing body lines move onto continuation slides in the same layout instead of blocking.
// measure(document) returns [{slide, text}], one entry per slide with an overflowing text box; text is the index among the
// slide's text objects (0 is the layout's title box, which is never re-flowable). Still errors when no split can fit
// (single line, title overflow, or the 12-slide cap). Speaker notes follow the tail piece, where the source marker line lives.
// K34: overflow that cannot split (the title box, a single body line, or a deck at the slide cap) shrinks that box's font
// to REFLOW_FONT_FLOOR (the same readable floor as the quality repair) instead of blocking; only a
// box that still overflows at the floor errors. Boxes without a finite fontSize cannot shrink and keep the block behavior.
// K36: the shrink is a per-box binary search (~6 probes) instead of 1px steps, which shared the 200-pass guard and could
// exhaust it on several unsplittable boxes. The only caller is the outline dialog (outline-dialog.js reflowed()).
const CONT_SUFFIX={'he-IL':' (המשך)','en-US':' (cont.)'};
const REFLOW_FONT_FLOOR=18;
function reflowDocument(plan,ctx,labels,measure){
 const e=sourceErrors(plan);if(e.length)return{ok:false,errors:e};
 const x=expandSources(plan,labels);
 let slides=x.plan.slides.map((s,i)=>({...s,_chain:i,_note:x.notes?x.notes[i]:''}));
 let reflowed=false,shrunk=false;
 const applyFonts=(doc,list)=>{doc.slides.forEach((s,si)=>{const f=list[si]&&list[si]._fonts;if(!f)return;const texts=s.objects.filter(o=>o.type==='text');for(const k of Object.keys(f)){const t=texts[Number(k)];if(t&&Number.isFinite(f[k]))t.fontSize=f[k];}});};
 for(let guard=0;guard<200;guard++){
  const r=build({...x.plan,sources:undefined,slides},ctx);if(!r.ok)return r;
  applyFonts(r.document,slides);
  const over=measure(r.document);
  if(!over||!over.length){r.document.slides.forEach((s,i)=>{if(slides[i]._note)s.notes=slides[i]._note});
   // K37: derive the shrunk slide numbers once, from the final slides and their final _fonts, so a splice
   // after a shrink can never stale a recorded index. (Processing is front-to-back on the lowest overflowing
   // slide and fixes never re-dirty earlier slides, so in fact no earlier split can follow a shrink; deriving
   // at the end makes the numbers correct regardless of that argument.)
   const shrunkSlides=slides.map((s,i)=>s&&s._fonts&&Object.keys(s._fonts).length?i+1:null).filter(n=>n!==null);
   return{ok:true,document:r.document,reflowed,shrunk,shrunkSlides};}
  const first=over[0],i=first.slide,slide=slides[i];
  const fail=[{field:'slides.'+i+(first.text<1?'.title':'.body'),code:'overflow'}];
  if(!slide)return{ok:false,errors:fail};
  const texts=r.document.slides[i].objects.filter(o=>o.type==='text');
  const cur=texts[first.text];
  const lines=first.text>=1&&typeof slide.body==='string'?slide.body.split('\n'):null;
  if(lines)while(lines.length>1&&!lines[lines.length-1].trim())lines.pop();
  if(!lines||lines.length<2||slides.length>=LIMITS.slides){
   if(cur&&Number.isFinite(cur.fontSize)&&cur.fontSize>REFLOW_FONT_FLOOR){
    // Per-box binary search for the largest size that fits. A probe that leaves this box the first overflowing
    // one on its slide means the size is still too big; the slide gone from the list, or a later box on it
    // overflowing instead, means it fits at the probed size (earlier boxes on the slide are already fixed).
    let lo=REFLOW_FONT_FLOOR,hi=cur.fontSize-1,fit=0;
    while(lo<=hi){
     const mid=(lo+hi)>>1;
     const probe=slides.slice();probe[i]={...slide,_fonts:{...(slide._fonts||{}),[first.text]:mid}};
     const pr=build({...x.plan,sources:undefined,slides:probe},ctx);if(!pr.ok)return pr;
     applyFonts(pr.document,probe);
     const pover=measure(pr.document)||[];
     if(pover.some(o=>o.slide===i&&o.text===first.text))hi=mid-1;else{fit=mid;lo=mid+1;}
    }
    if(!fit)return{ok:false,errors:fail}; // even the readable floor overflows
    slides=slides.slice();slides[i]={...slide,_fonts:{...(slide._fonts||{}),[first.text]:fit}};shrunk=true;continue;
   }
   return{ok:false,errors:fail};
  }
  const moved=lines[lines.length-1].trim();
  const kept=lines.slice(0,-1).join('\n').trim();
  const next=slides[i+1];slides=slides.slice();
  if(next&&next._cont&&next._chain===slide._chain){slides[i]={...slide,body:kept,_note:''};slides[i+1]={...next,body:moved+'\n'+next.body,_note:slide._note||next._note};}
  else{const base=slide._cont?slide.title.trim():slide.title.trim()+(CONT_SUFFIX[x.plan.locale]||CONT_SUFFIX['en-US']);slides[i]={...slide,body:kept,_note:''};slides.splice(i+1,0,{title:base.slice(0,LIMITS.title).trim(),body:moved,layout:slide.layout,_cont:true,_chain:slide._chain,_note:slide._note});}
  reflowed=true;
 }
 return{ok:false,errors:[{field:'slides.0.body',code:'overflow'}]};
}
return{LIMITS,LAYOUTS,validate,build,seed,parseText,exportDraft,parseDraft,DRAFT,SRC,sourceErrors,cardSupport,hasSourceData,expandSources,buildWithSources,reflowDocument};});
