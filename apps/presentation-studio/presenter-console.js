(function(){
'use strict';
let active=null;
function open({slides,startIndex=0,renderObject,tx,returnFocus,locale,onApplyAdvance,talkMinutes,slideWidth,masterObjects=[]}){
 const SW=slideWidth===960?960:1280;
 const targetMs=Number.isInteger(talkMinutes)&&talkMinutes>=1&&talkMinutes<=600?talkMinutes*60000:0;
 if(active||!slides.length)return false;
 const audience=window.open('about:blank','_blank','popup,width=1280,height=800');
 if(!audience){return false;}
 audience.opener=null;
 // Notes never leave this window. The audience gets rendered objects, not a deck or messages.
 // Deck master slice 3: previews match the audience view, master layer included unless the slide hides it.
 const frames=slides.map(s=>({background:s.background||'#FFFFFF',objects:JSON.parse(JSON.stringify((masterObjects.length&&s.hideMaster!==true)?masterObjects.concat(s.objects||[]):(s.objects||[])))}));

 const ids=slides.map(s=>typeof s.id==='string'?s.id:null);
 const notes=slides.map(s=>typeof s.notes==='string'?s.notes:'');
 const d=audience.document;d.title=tx('מסך קהל','Audience display');d.documentElement.lang=locale||'en-US';
 const style=d.createElement('style');
 style.textContent=Array.from(document.styleSheets).map(s=>{try{return Array.from(s.cssRules).map(r=>r.cssText).join('\n')}catch{return ''}}).join('\n')+'\nhtml,body{margin:0;width:100%;height:100%;overflow:hidden;background:#101827}';d.head.append(style);
 const audienceStage=d.createElement('div');audienceStage.id='audienceSlide';audienceStage.className='slide-canvas';audienceStage.dir=/^he/.test(locale)?'rtl':'ltr';Object.assign(audienceStage.style,{position:'absolute',left:'50%',top:'50%',width:SW+'px',height:'720px',overflow:'hidden',transformOrigin:'center'});d.body.replaceChildren(audienceStage);
 const overlay=document.createElement('section');overlay.id='presenterConsole';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.dir=tx('rtl','ltr');overlay.tabIndex=-1;
 Object.assign(overlay.style,{position:'fixed',inset:'0',zIndex:'10000',background:'#101827',color:'#F2F5FA',padding:'24px',boxSizing:'border-box',overflow:'auto',font:'16px system-ui,sans-serif'});
 const heading=document.createElement('h1');heading.textContent=tx('תצוגת מגיש','Presenter console');heading.style.margin='0 0 8px';
 const warning=document.createElement('p');warning.textContent=tx('שתף רק את חלון הקהל. שיתוף מסך מלא חושף את ההערות. המצגת היא צילום מצב, שינויים בעורך לא יתעדכנו כאן.','Share only the audience window. Sharing your whole screen exposes notes. This is a snapshot; editor changes are not reflected here.');warning.style.color='#BCC9DE';
 const status=document.createElement('div');status.id='presenterPosition';status.style.unicodeBidi='plaintext';status.setAttribute('aria-live','polite');
 const net=document.createElement('div');net.id='presenterNetwork';net.setAttribute('role','status');net.hidden=true;Object.assign(net.style,{color:'#FFD27A',margin:'8px 0',unicodeBidi:'plaintext'});
 const offlineMsg=()=>tx('אין חיבור לרשת. השקופיות וההערות ממשיכות לפעול ממה ששמור במצגת (טקסט ותמונות מוטמעות).','You are offline. Slides and notes keep working from what is saved in this deck (text and embedded images).');
 function onNet(){if(stopped)return;if(navigator.onLine===false){net.textContent=offlineMsg();net.hidden=false}else if(!net.hidden){net.textContent=tx('החיבור חזר.','Back online.')}}
 const clock=document.createElement('span');clock.id='presenterTimer';clock.setAttribute('aria-label',tx('זמן שחלף','Elapsed time'));clock.style.fontVariantNumeric='tabular-nums';
 const slideClock=document.createElement('span');slideClock.id='presenterSlideTimer';slideClock.setAttribute('aria-label',tx('זמן בשקופית הזו','Time on this slide'));slideClock.style.fontVariantNumeric='tabular-nums';slideClock.style.color='#BCC9DE';
 const remain=document.createElement('span');remain.id='presenterRemaining';remain.setAttribute('aria-label',tx('זמן שנותר להרצאה','Time left in the talk'));remain.style.fontVariantNumeric='tabular-nums';remain.hidden=!targetMs;
 const row=document.createElement('div');Object.assign(row.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:'24px',margin:'20px 0'});
 function preview(label,id){const panel=document.createElement('div'),head=document.createElement('h2'),box=document.createElement('div'),frame=document.createElement('div');head.textContent=label;head.style.fontSize='16px';box.style.cssText='position:relative;width:100%;aspect-ratio:'+(SW===960?'4/3':'16/9')+';overflow:hidden;background:#050911;border:1px solid #516078;border-radius:8px';frame.id=id;frame.className='slide-canvas';frame.dir=audienceStage.dir;frame.style.cssText='position:absolute;left:0;top:0;width:'+SW+'px;height:720px;transform-origin:top left;pointer-events:none';box.append(frame);panel.append(head,box);row.append(panel);return{box,frame};}
 const current=preview(tx('השקופית הנוכחית','Current slide'),'presenterCurrent'),next=preview(tx('השקופית הבאה','Next slide'),'presenterNext');
 const notesTitle=document.createElement('h2');notesTitle.textContent=tx('הערות דובר, בחלון זה בלבד','Speaker notes, this window only');notesTitle.style.fontSize='18px';
 const note=document.createElement('div');note.id='presenterNotes';note.dir='auto';note.tabIndex=0;Object.assign(note.style,{whiteSpace:'pre-wrap',maxHeight:'220px',overflow:'auto',padding:'20px',background:'#1D2A40',borderRadius:'8px',lineHeight:'1.6',fontSize:'20px'});
 const controls=document.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:20px';
 function button(id,label,fn){const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.style.cssText='padding:12px 20px;background:#E4EAF7;color:#12203A;border:0;border-radius:8px;font:600 16px system-ui;cursor:pointer';b.onclick=fn;controls.append(b);return b;}
 let index=Math.min(frames.length-1,Math.max(0,Math.trunc(startIndex)||0));let stopped=false;let revealed=0;
 const previous=button('presenterPrev',tx('הקודם','Previous'),()=>navigate(index-1));const forward=button('presenterForward',tx('הבא','Next'),()=>navigate(index+1));
 button('presenterResetTimer',tx('אפס שעון','Reset timer'),()=>{started=now();times.fill(0);lastMark=started;tick();if(!timesPanel.hidden)fillTimes()});
 const timesBtn=button('presenterTimes',tx('זמני חזרה','Rehearsal times'),()=>toggleTimes());
 // K111: pause and resume the timers (this window only). While paused every clock reads the frozen time; resume shifts the start marks by the paused span.
 let pausedAt=null;const now=()=>pausedAt===null?performance.now():pausedAt;
 const pauseBtn=button('presenterPause',tx('השהה שעון','Pause timer'),()=>{if(pausedAt===null){pausedAt=performance.now();pauseBtn.textContent=tx('המשך שעון','Resume timer');pauseBtn.setAttribute('aria-pressed','true');clock.dataset.paused='1'}else{const span=performance.now()-pausedAt;pausedAt=null;started+=span;lastMark+=span;pauseBtn.textContent=tx('השהה שעון','Pause timer');pauseBtn.setAttribute('aria-pressed','false');clock.dataset.paused='0'}tick()});
 pauseBtn.setAttribute('aria-pressed','false');
 // K110: speaker-note text size, this window only (not saved, not exported).
 const NOTE_SIZES=[16,20,24,28,32,40];let noteSize=20;
 const smaller=button('presenterNotesSmaller','A\u2212',()=>setNoteSize(-1)),larger=button('presenterNotesLarger','A+',()=>setNoteSize(1));
 smaller.setAttribute('aria-label',tx('הקטן הערות דובר','Smaller speaker notes'));larger.setAttribute('aria-label',tx('הגדל הערות דובר','Larger speaker notes'));
 function setNoteSize(step){const i=NOTE_SIZES.indexOf(noteSize)+step;if(i<0||i>=NOTE_SIZES.length)return;noteSize=NOTE_SIZES[i];note.style.fontSize=noteSize+'px';note.dataset.size=String(noteSize);smaller.disabled=i===0;larger.disabled=i===NOTE_SIZES.length-1}
 note.dataset.size='20';
 const end=button('presenterEnd',tx('סיים הצגה','End presentation'),stop);
 controls.append(clock,slideClock,remain);
 // K96 rehearsal: time per slide (this window only, nothing leaves the browser). Click steps inside a slide count toward that slide.
 const times=new Array(frames.length).fill(0);let lastMark=now();
 function mark(){const t=now();times[index]+=t-lastMark;lastMark=t}
 const fmtT=ms=>{const t=Math.floor(Math.max(0,ms)/1000);return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
 const timesPanel=document.createElement('div');timesPanel.id='presenterTimesPanel';timesPanel.hidden=true;timesPanel.setAttribute('role','region');timesPanel.setAttribute('aria-label',tx('זמני חזרה','Rehearsal times'));Object.assign(timesPanel.style,{marginTop:'16px',padding:'16px',background:'#1D2A40',borderRadius:'8px'});
 function fillTimes(){mark();timesPanel.replaceChildren();const list=document.createElement('ol');list.style.cssText='margin:0 0 12px;padding-inline-start:28px;font-variant-numeric:tabular-nums';let total=0;times.forEach((ms,i)=>{total+=ms;const li=document.createElement('li');li.textContent=fmtT(ms)+(i===index?tx(' (השקופית הנוכחית)',' (current slide)'):'');list.append(li)});
  const sum=document.createElement('div');sum.id='presenterTimesTotal';sum.dataset.over=targetMs&&total>targetMs?'1':'0';sum.textContent=tx('סך הכול: ','Total: ')+fmtT(total)+(targetMs?tx(' מתוך יעד של ',' of a target of ')+fmtT(targetMs)+(total>targetMs?tx(' (חריגה ',' (over by ')+fmtT(total-targetMs)+')':tx(' (נותרו ',' (')+fmtT(targetMs-total)+tx(')',' left)')):'');sum.style.marginBottom='12px';
  const note2=document.createElement('p');note2.style.cssText='margin:0 0 12px;color:#BCC9DE';note2.textContent=tx('הזמנים נשמרים רק בחלון הזה ונמחקים בסיום ההצגה. השקופית האחרונה לא מתקדמת אוטומטית ולכן לא מקבלת זמן.','Times stay in this window only and are dropped when the presentation ends. The last slide never auto-advances, so it gets no time.');
  timesPanel.append(list,sum,note2);
  if(typeof onApplyAdvance==='function'){const ap=document.createElement('button');ap.type='button';ap.id='presenterApplyTimes';ap.textContent=tx('השתמש כמעבר אוטומטי','Use as auto-advance');ap.style.cssText='padding:10px 16px;background:#E4EAF7;color:#12203A;border:0;border-radius:8px;font:600 15px system-ui;cursor:pointer';
   const res=document.createElement('div');res.id='presenterApplyResult';res.setAttribute('role','status');res.style.marginTop='10px';
   ap.onclick=()=>{mark();const entries=[];times.forEach((ms,i)=>{if(i>=frames.length-1||!ids[i]||ms<1000)return;entries.push({id:ids[i],ms:Math.min(600000,Math.max(1000,Math.round(ms/500)*500))})});if(!entries.length){res.textContent=tx('אין שקופית עם לפחות שנייה אחת. לא שונה דבר.','No slide has at least one second. Nothing changed.');return}let n=0;try{n=onApplyAdvance(entries)}catch{n=-1}res.textContent=n<0?tx('לא ניתן היה לעדכן את המצגת. לא שונה דבר.','The deck could not be updated. Nothing changed.'):tx('עודכן מעבר אוטומטי ב-'+n+' שקופיות. ביטול אפשר בעורך (Ctrl+Z).','Auto-advance set on '+n+' slide(s). Undo it in the editor (Ctrl+Z).')};
   timesPanel.append(ap,res)}}
 function toggleTimes(){timesPanel.hidden=!timesPanel.hidden;timesBtn.setAttribute('aria-expanded',String(!timesPanel.hidden));if(!timesPanel.hidden)fillTimes()}
 timesBtn.setAttribute('aria-expanded','false');
 overlay.append(heading,warning,net,status,row,notesTitle,note,controls,timesPanel);
 const inert=new Map();for(const el of document.body.children){inert.set(el,el.getAttribute('inert'));el.inert=true;}document.body.append(overlay);
 function clickSteps(frame){const steps=[];if(!frame||!window.PresentEnter||typeof window.PresentEnter.plan!=='function')return steps;for(const o of frame.objects){let p=null;try{p=window.PresentEnter.plan(o)}catch{}if(p&&p.start==='click')steps.push({o,t:'in'});}if(typeof window.PresentEnter.planExit==='function')for(const o of frame.objects){let p=null;try{p=window.PresentEnter.planExit(o)}catch{}if(p&&p.start==='click')steps.push({o,t:'out'});}return steps;}
 function clickIds(frame){return clickSteps(frame);}
 function paint(stage,frame,shown,ghost){stage.replaceChildren();stage.style.background=frame?.background||'#050911';if(!frame)return;const steps=clickSteps(frame),done=shown===undefined?Infinity:shown;const held=new Set(steps.filter((s,i)=>s.t==='in'&&i>=done).map(s=>s.o)),gone=new Set(steps.filter((s,i)=>s.t==='out'&&i<done).map(s=>s.o));for(const o of frame.objects){const isHeld=held.has(o),isGone=gone.has(o);if((isHeld||isGone)&&!ghost)continue;const node=renderObject(o,false);if(isHeld){node.style.opacity='0.25';node.dataset.clickHeld='1';}if(isGone){node.style.opacity='0.25';node.dataset.clickExited='1';}for(const e of [node,...node.querySelectorAll('*')]){e.removeAttribute('contenteditable');if(e.matches('a,button,input,select,textarea,iframe,[tabindex]'))e.setAttribute('tabindex','-1');}stage.append(node);}}
 function fit(){if(stopped)return;audienceStage.style.transform='translate(-50%,-50%) scale('+Math.min(audience.innerWidth/SW,audience.innerHeight/720)+')';for(const p of [current,next])p.frame.style.transform='scale('+p.box.clientWidth/SW+')';}
 function render(){const total=clickIds(frames[index]).length;if(revealed>total)revealed=total;paint(audienceStage,frames[index],revealed);paint(current.frame,frames[index],revealed,true);paint(next.frame,frames[index+1],0,false);next.box.setAttribute('aria-label',index+1===frames.length?tx('סוף המצגת','End of presentation'):tx('תצוגה מקדימה של השקופית הבאה','Next slide preview'));status.textContent=tx('שקופית ','Slide ')+(index+1)+' / '+frames.length+(total?tx(' · לחיצות: ',' · Clicks: ')+revealed+' / '+total:'');note.textContent=notes[index]||tx('אין הערות לשקופית זו','No notes for this slide');note.scrollTop=0;previous.disabled=index===0;forward.disabled=index===frames.length-1&&revealed>=total;fit();}
 function navigate(n,jump){const nx=Math.max(0,Math.min(frames.length-1,n));if(!jump&&nx>index&&revealed<clickIds(frames[index]).length){revealed+=1;render();return;}if(nx!==index){mark();revealed=0}index=nx;render();if(!timesPanel.hidden)fillTimes();}
 function key(e){e.stopImmediatePropagation();if(e.target.closest?.('button')&&[' ','Enter'].includes(e.key))return;if(e.target===note&&['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))return;const go={ArrowRight:1,ArrowDown:1,PageDown:1,' ':1,ArrowLeft:-1,ArrowUp:-1,PageUp:-1};if(e.key in go){e.preventDefault();e.stopImmediatePropagation();navigate(index+go[e.key]);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop();}else if(e.key==='Home'||e.key==='End'){e.preventDefault();e.stopImmediatePropagation();navigate(e.key==='Home'?0:frames.length-1,true);}else if(e.key==='Tab'&&e.currentTarget===document){const focus=[note,previous,forward,controls.querySelector('#presenterResetTimer'),timesBtn,pauseBtn,smaller,larger,...(timesPanel.hidden?[]:Array.from(timesPanel.querySelectorAll('button'))),end].filter(x=>!x.disabled);const at=focus.indexOf(document.activeElement);e.preventDefault();e.stopImmediatePropagation();focus[(at+(e.shiftKey?-1:1)+focus.length)%focus.length].focus();}}
 let started=now();function tick(){clock.textContent=new Date(Math.max(0,now()-started)).toISOString().slice(11,19);slideClock.textContent=tx('בשקופית: ','Slide: ')+fmtT(times[index]+now()-lastMark);if(targetMs){const left=targetMs-(now()-started);remain.textContent=left>=0?tx('נותר: ','Left: ')+fmtT(left):tx('חריגה: ','Over: ')+fmtT(-left);remain.style.color=left>=0?'#BCC9DE':'#FFD27A';remain.dataset.over=left<0?'1':'0'}}
 function stop(){if(stopped)return;stopped=true;active=null;clearInterval(timer);resize.disconnect();document.removeEventListener('keydown',key,true);window.removeEventListener('beforeunload',stop);window.removeEventListener('offline',onNet);window.removeEventListener('online',onNet);audience.removeEventListener('resize',fit);audience.document.removeEventListener('keydown',key,true);try{audience.close()}catch{}overlay.remove();for(const[el,value]of inert){if(value===null)el.removeAttribute('inert');else el.setAttribute('inert',value);}if(returnFocus?.isConnected)returnFocus.focus();}
 const resize=new ResizeObserver(fit);resize.observe(row);audience.addEventListener('resize',fit);document.addEventListener('keydown',key,true);audience.document.addEventListener('keydown',key,true);window.addEventListener('beforeunload',stop);window.addEventListener('offline',onNet);window.addEventListener('online',onNet);onNet();const timer=setInterval(()=>{if(audience.closed){stop();return}tick()},250);active={close:stop};render();tick();overlay.focus();return true;
}
window.AIStudioPresenterConsole={open,close:()=>active?.close(),isOpen:()=>!!active};
})();
