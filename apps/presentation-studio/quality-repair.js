/* AI Studio: non-destructive, opt-in visual quality repair proposals.
 * No automatic rewriting, cloud APIs or semantic content changes.
 * Only text color on verified solid backgrounds and safe object repositioning.
 */
(function(root, factory) {
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  if(root) root.AIStudioRepair=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  const WIDTH=1280, HEIGHT=720;
  let activeWidth=WIDTH; // K167: set by suggest and suggestClipped from options.width, so isCurrent and the split bounds follow a 4:3 deck
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const validHex=s=>typeof s==='string'&&/^#[0-9a-fA-F]{6}$/.test(s);
  const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const toHex=rgb=>'#'+rgb.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase();

  // Rich text runs that carry their own color override the box color, so a box-color patch would not change what is shown. Refuse those.
  function hasRunColors(obj){return (obj?.paragraphs||[]).some(p=>(p?.runs||[]).some(r=>r&&r.color!==undefined&&r.color!==null&&r.color!==''));}
  function accessibleColor(original, background, threshold, contrast){
    if(!validHex(original)||!validHex(background)||typeof contrast!=='function')return null;
    if(!Number.isFinite(threshold)||threshold<1||threshold>21)return null;
    if(contrast(original,background)>=threshold)return null;
    const rgb=channels(original), choices=[];
    for(const target of [0,255]){
      const limit=toHex([target,target,target]);
      if(contrast(limit,background)<threshold)continue;
      let low=0,high=1;
      for(let i=0;i<32;i++){
        const mid=(low+high)/2;
        const c=toHex(rgb.map(x=>x+(target-x)*mid));
        if(contrast(c,background)>=threshold)high=mid;else low=mid;
      }
      // Added a 1-step guard against rounding near the contrast boundary.
      let t=high, candidate=toHex(rgb.map(x=>x+(target-x)*t));
      for(let j=0;j<4&&contrast(candidate,background)<threshold;j++){
        t=Math.min(1,t+1/255);
        candidate=toHex(rgb.map(x=>x+(target-x)*t));
      }
      if(contrast(candidate,background)<threshold)continue;
      const changed=channels(candidate);
      const distance=changed.reduce((sum,x,i)=>sum+(x-rgb[i])**2,0);
      choices.push({color:candidate,distance});
    }
    return choices.sort((a,b)=>a.distance-b.distance)[0]?.color||null;
  }

  function clone(data){return JSON.parse(JSON.stringify(data));}
  function suggest(document, report, audit, options={}){
    if(!document||!Array.isArray(document.slides)||!Array.isArray(report?.issues)||!audit)throw new TypeError('Deck, report and audit engine are required');
    const width=options.width||WIDTH,height=options.height||HEIGHT;activeWidth=width;
    const suggestions=[];
    for(const issue of report.issues){
      const si=issue.slideIndex,oi=issue.objectIndex;
      const slide=document.slides[si], obj=slide?.objects?.[oi];
      if(!slide||!obj)continue;
      let patch=null,reason=null,previewBackground=null;
      if(issue.code==='low-contrast'&&obj.type==='text'&&Number(obj.opacity??1)>=1&&!hasRunColors(obj)){
        const bg=audit.backgroundForText(slide,oi,{x:obj.x,y:obj.y,w:obj.w,h:obj.h});
        const required=issue.detail?.required;
        const fg=accessibleColor(obj.color,bg,required,audit.contrast);
        if(fg){patch={color:fg};reason='contrast-safe-background';previewBackground=bg;}
      }
      if(issue.code==='outside-slide'&&[obj.x,obj.y,obj.w,obj.h].every(Number.isFinite)&&
        obj.w>0&&obj.h>0&&obj.w<=width&&obj.h<=height){
        const x=clamp(obj.x,0,width-obj.w),y=clamp(obj.y,0,height-obj.h);
        if(x!==obj.x||y!==obj.y){patch={x,y};reason='move-within-slide';}
      }
      if(!patch)continue;
      const before={};
      for(const key of Object.keys(patch))before[key]=obj[key];
      suggestions.push({
        id:'repair-'+si+'-'+oi+'-'+issue.code,
        slideIndex:si,objectIndex:oi,objectId:obj.id??null,
        issueCode:issue.code,reason,previewBackground,kind:'preview-only-until-approved',
        before,after:patch,
        // Full snapshot prevents applying a proposal after any intervening edit.
        expectedSlide:JSON.stringify(slide),
      });
    }
    return suggestions;
  }


  // Clipped text: measured, explicit, single-property proposals. Text, runs and every other property stay untouched.
  // measure(obj) must return {clipped:boolean, wide:boolean, extra:number} for an object rendered as-is
  // (wide = clipped sideways, extra = hidden vertical pixels). Each candidate is re-measured before it is offered.
  const FONT_FLOOR=18;
  function suggestClipped(document, report, audit, measure, options={}){
    if(!document||!Array.isArray(document.slides)||!Array.isArray(report?.issues)||!audit||typeof measure!=='function')throw new TypeError('Deck, report, audit engine and measure are required');
    const width=options.width||WIDTH,height=options.height||HEIGHT,floor=Number.isFinite(options.floor)?Math.max(options.floor,FONT_FLOOR):FONT_FLOOR;
    activeWidth=width;
    const suggestions=[],refusals=[];
    const rect=o=>({x:o.x,y:o.y,w:o.w,h:o.h});
    for(const issue of report.issues){
      if(issue.code!=='clipped-text')continue;
      const si=issue.slideIndex,oi=issue.objectIndex,slide=document.slides[si],obj=slide?.objects?.[oi];
      if(!slide||!obj||obj.type!=='text')continue;
      const refuse=why=>refusals.push({slideIndex:si,objectIndex:oi,objectId:obj.id??null,issueCode:'clipped-text',why});
      if(![obj.x,obj.y,obj.w,obj.h,obj.fontSize].every(Number.isFinite)||obj.w<=0||obj.h<=0){refuse('invalid-geometry');continue;}
      if(obj.rotation){refuse('rotated');continue;}
      if(obj.x<0||obj.y<0||obj.x+obj.w>width||obj.y+obj.h>height){refuse('outside-slide');continue;}
      let m;try{m=measure(obj);}catch(e){refuse('measurement-unavailable');continue;}
      if(!m||!m.clipped)continue;
      let patch=null,reason=null;
      if(!m.wide&&Number.isFinite(m.extra)&&m.extra>0){
        const newH=Math.ceil(obj.h+m.extra+2);
        const grown={...obj,h:newH};
        if(obj.y>=0&&obj.y+newH<=height&&obj.x>=0&&obj.x+obj.w<=width){
          // Growth claims only the new strip below the old box. Any other object touching that strip blocks it,
          // text or not, unless it is a textless shape painted behind the target (earlier in z-order) that contains both the old box and the whole strip.
          const strip={x:obj.x,y:obj.y+obj.h,w:obj.w,h:newH-obj.h};
          const bbox=o=>{const r=Number(o.rotation)||0;if(!r)return rect(o);const t=Math.abs(r%180)*Math.PI/180,c=Math.abs(Math.cos(t)),sn=Math.abs(Math.sin(t)),w=o.w*c+o.h*sn,h=o.w*sn+o.h*c;return{x:o.x+o.w/2-w/2,y:o.y+o.h/2-h/2,w,h};};
          const inside=(i,o)=>i.x<=o.x&&i.y<=o.y&&i.x+i.w>=o.x+o.w&&i.y+i.h>=o.y+o.h;
          let blocked=false;
          slide.objects.forEach((o,j)=>{
            if(j===oi||blocked)return;
            if(!o||![o.x,o.y,o.w,o.h].every(Number.isFinite)||o.w<=0||o.h<=0){blocked=true;return;}
            const bb=bbox(o);
            if(audit.intersection(bb,strip)<=0)return;
            if(o.type==='shape'&&j<oi&&!o.rotation&&!String(o.text||'').trim()&&inside(bb,rect(obj))&&inside(bb,strip))return; // grounded backdrop: a textless shape painted BEHIND the target
            blocked=true;
          });
          const newOverlap=blocked;
          let ok=false;try{ok=!newOverlap&&!measure(grown).clipped;}catch(e){}
          if(ok){patch={h:newH};reason='grow-box-height';}
        }
      }
      if(!patch){
        const runSized=(obj.paragraphs||[]).some(p=>(p.runs||[]).some(r=>r&&r.fontSize!==undefined));
        if(runSized){refuse('run-font-sizes');continue;}
        for(let fs=Math.floor(obj.fontSize)-1;fs>=floor;fs--){
          let clipped=true;try{clipped=measure({...obj,fontSize:fs}).clipped;}catch(e){break;}
          if(!clipped){patch={fontSize:fs};reason='shrink-font-to-fit';break;}
        }
      }
      // Last resort when neither growth nor shrink fits: move the measured overflowing tail of plain text into a new
      // boxes at the same spot on the following consecutive slides. Every character is kept:
      // after.text + concat(newBoxes[].box.text) === obj.text.
      if(!patch){
        const split=splitOffer(document,si,oi,slide,obj,measure,audit,rect,floor);
        if(split&&split.refusal){refuse(split.refusal);continue;}
        if(split){suggestions.push(split);continue;}
        refuse('no-safe-fit');continue;
      }
      const before={};for(const k of Object.keys(patch))before[k]=obj[k];
      suggestions.push({id:'repair-'+si+'-'+oi+'-clipped-text',slideIndex:si,objectIndex:oi,objectId:obj.id??null,
        issueCode:'clipped-text',reason,previewBackground:null,kind:'preview-only-until-approved',floor,before,after:patch,
        expectedSlide:JSON.stringify(slide)});
    }
    return {suggestions,refusals};
  }

  const rectsOverlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  // Axis-aligned bounding box of a (possibly rotated) object, for the same-spot-is-free check.
  const bboxOf=o2=>{
    if(!o2||![o2.x,o2.y,o2.w,o2.h].every(Number.isFinite)||o2.w<=0||o2.h<=0)return null;
    const t=Math.abs(Number(o2.rotation)||0)*Math.PI/180,c=Math.abs(Math.cos(t)),sn=Math.abs(Math.sin(t));
    return o2.rotation?{x:o2.x+o2.w/2-(o2.w*c+o2.h*sn)/2,y:o2.y+o2.h/2-(o2.w*sn+o2.h*c)/2,w:o2.w*c+o2.h*sn,h:o2.w*sn+o2.h*c}:{x:o2.x,y:o2.y,w:o2.w,h:o2.h};
  };
  // Longest word-boundary prefix length of text that fits the given box shape; never loses a character.
  const wordSplit=(text,fits)=>{
    const bounds=[0];for(let i=1;i<text.length;i++)if(/\s/.test(text[i-1])&&!/\s/.test(text[i]))bounds.push(i);
    let lo=0,hi=bounds.length-1,best=0;
    while(lo<=hi){const mid=(lo+hi)>>1;if(bounds[mid]<text.length&&fits(text.slice(0,bounds[mid]))){best=mid;lo=mid+1}else hi=mid-1;}
    while(best>0&&!fits(text.slice(0,bounds[best])))best--;
    return bounds[best];
  };
  // Hop-copy field decisions (K32): the continuation is a NEW box at the same spot, so geometry and text
  // style carry over and the moved text renders the same. Stripped, because they would duplicate behavior
  // that belongs to the source box: enter (the entrance animation would fire again on content the user
  // never animated), name (two identically named objects in the navigator), cont (a split copy is not a
  // morph twin). Objects carry no link/href field (the import allow-list has none), so nothing to strip there.
  const hopCopy=(obj,j)=>{const box={...obj,id:(obj.id??'text')+'-cont-'+j};delete box.cont;delete box.enter;delete box.exit;delete box.name;return box;};
  // K33: the offer picks the next free suffix when the hop id is taken on the hop slide (isCurrent stays the backstop).
  const freeId=(base,hopSlide)=>{let hid=base,n=2;while(hopSlide.objects.some(o=>o&&o.id===hid))hid=base+'-'+(n++);return hid;};
  function splitOffer(document,si,oi,slide,obj,measure,audit,rect,floor){
    const rich=Array.isArray(obj.paragraphs)&&obj.paragraphs.length>0;
    if(!rich&&(typeof obj.text!=='string'||!obj.text.trim()))return null;
    let m;try{m=measure(obj)}catch(e){return null}
    if(!m||!m.clipped||m.wide)return null; // sideways clipping cannot move downward
    if(!document.slides[si+1])return null;
    if(rich)return splitRichOffer(document,si,oi,slide,obj,measure,rect,floor);
    const text=obj.text,fitsIn=(t,o)=>{try{return !measure({...o,text:t}).clipped}catch(e){return false}};
    // Split only at word boundaries, keeping every character: prefix + tail === text.
    const cut=wordSplit(text,t=>fitsIn(t,obj));
    const prefix=text.slice(0,cut);
    let rest=text.slice(cut);
    if(!prefix||!rest.trim())return null;
    // The tail chains across the following CONSECUTIVE slides: each hop places a copy of the box at the same
    // spot, which must be free, and holds a word-boundary chunk; the last hop holds the remainder whole.
    // A hop that is occupied, or cannot hold a single word, refuses the whole repair rather than lose text.
    const r=rect(obj),newBoxes=[],expectedNextSlides=[];
    for(let j=si+1;j<document.slides.length&&rest.trim();j++){
      const hopSlide=document.slides[j];
      if(!hopSlide.objects.every(o2=>{const bb=bboxOf(o2);return bb!==null&&!rectsOverlap(bb,r)}))return null;
      // Fresh id per hop slide and no continuity key: the copy is new content, not the same object,
      // so it must not morph-pair with the source or collide with another hop's id.
      const box=Object.assign(hopCopy(obj,j),{text:rest});
      box.id=freeId(box.id,hopSlide);
      if(fitsIn(rest,box)){newBoxes.push({slideIndex:j,box});rest='';}
      else{
        const hopCut=wordSplit(rest,t=>fitsIn(t,box));
        const chunk=rest.slice(0,hopCut);
        if(!chunk.trim())return null;
        newBoxes.push({slideIndex:j,box:{...box,text:chunk}});
        rest=rest.slice(hopCut);
      }
      expectedNextSlides.push(JSON.stringify(hopSlide));
    }
    if(rest.trim())return null; // the remainder would reach past the last slide
    return {id:'repair-'+si+'-'+oi+'-clipped-text',slideIndex:si,objectIndex:oi,objectId:obj.id??null,
      issueCode:'clipped-text',reason:'split-overflow-to-next-slide',previewBackground:null,kind:'preview-only-until-approved',floor,
      before:{text:obj.text},after:{text:prefix},newBoxes,
      expectedSlide:JSON.stringify(slide),expectedNextSlides};
  }

  // Mirror of AIStudioRich.plainText (richtext.js): runs joined, soft breaks and paragraphs as newlines.
  const paraText=p=>(p.runs||[]).map(r=>String(r&&r.text!=null?r.text:'')).join('').split('\u2028').join('\n');
  const parasText=ps=>ps.map(paraText).join('\n');
  // K36: numbering checks use the real AIStudioRich.listNumbers, resolved at call time (richtext.js loads
  // before this module in index.html; tests set globalThis.AIStudioRich). Never a second copy: a mirror
  // could drift from the renderer. When it is unavailable, a split touching a numbered paragraph fails
  // closed, because per-box numbering cannot be verified.
  const richListNumbers=()=>{const g=typeof globalThis!=='undefined'?globalThis:null;const r=g&&g.AIStudioRich;return r&&typeof r.listNumbers==='function'?r.listNumbers:null;};
  // K37: a listNumbers that throws or returns junk must never crash the audit or sneak a bad split past the
  // guard; both paths fail closed. listNumbers numbers every paragraph whose list is set and not 'bullet',
  // so the trigger below matches that exactly, not only the 'number' kind the editor writes today.
  const safeListNumbers=(fn,ps)=>{try{const r=fn(ps);return Array.isArray(r)&&r.length===ps.length?r:null;}catch(e){return null;}};
  const hasNumberedList=ps=>ps.some(p=>p&&p.list&&p.list!=='bullet');
  // K35: listNumbers numbers PER BOX, so a chunk cut from the middle of a list restarts its numbers.
  // Compare every candidate box (kept prefix and each hop chunk) with the matching slice of the full
  // list and fail closed on any difference; the old boundary-only check missed a run hidden behind a
  // nested bullet, where the first moved paragraph is not numbered but a later one restarts silently.
  const numbersShift=(fn,full,chunk,off)=>{const local=safeListNumbers(fn,chunk);if(!local)return true;for(let i=0;i<chunk.length;i++)if(local[i]!==full[off+i])return true;return false;};
  // Rich text split: whole paragraphs only, never a cut inside a paragraph, so every run keeps its formatting.
  // The runs are the truth (document-model recomputes the plain mirror from them), so a box whose text mirror
  // disagrees with its runs is refused rather than risk losing text.
  function splitRichOffer(document,si,oi,slide,obj,measure,rect,floor){
    const ps=obj.paragraphs;
    if(!ps.every(p=>p&&Array.isArray(p.runs)))return null;
    if(obj.text!==parasText(ps))return {refusal:'stale-text-mirror'}; // the runs are the truth: a mirror that disagrees is a distinct refusal, not a fit failure
    if(!obj.text.trim())return null;
    const fitsParas=(sub,o)=>{try{return !measure({...o,paragraphs:sub,text:parasText(sub)}).clipped}catch(e){return false}};
    // Longest whole-paragraph prefix that still fits the source box.
    let lo=1,hi=ps.length-1,best=0;
    while(lo<=hi){const mid=(lo+hi)>>1;if(fitsParas(ps.slice(0,mid),obj)){best=mid;lo=mid+1}else hi=mid-1;}
    if(!best||best>=ps.length)return null; // one paragraph that cannot fit, or nothing overflowing, cannot split
    const prefixParas=ps.slice(0,best);let tail=ps.slice(best);
    if(!parasText(tail).trim())return null;
    // K35/K36: numbering must survive the split exactly. Fail closed when any candidate box would show
    // different numbers than those paragraphs have in the full list, and whenever a numbered paragraph
    // is involved but the real listNumbers is unavailable to verify it.
    const hasNumbered=hasNumberedList(ps);
    let numFn=null,fullNums=null;
    if(hasNumbered){
      numFn=richListNumbers();
      fullNums=numFn&&safeListNumbers(numFn,ps);
      if(!fullNums)return{refusal:'numbered-list-restart'}; // numbering cannot be verified
      if(numbersShift(numFn,fullNums,prefixParas,0))return{refusal:'numbered-list-restart'};
    }
    // Same hop rule as the plain split: consecutive slides, same spot must be free, fresh id per hop, no cont key.
    const r=rect(obj),newBoxes=[],expectedNextSlides=[];let off=best;
    for(let j=si+1;j<document.slides.length&&tail.length;j++){
      const hopSlide=document.slides[j];
      if(!hopSlide.objects.every(o2=>{const bb=bboxOf(o2);return bb!==null&&!rectsOverlap(bb,r)}))return null;
      const box=hopCopy(obj,j);
      box.id=freeId(box.id,hopSlide);
      let chunk=tail;
      if(!fitsParas(chunk,box)){
        let hlo=1,hhi=tail.length-1,hbest=0;
        while(hlo<=hhi){const mid=(hlo+hhi)>>1;if(fitsParas(tail.slice(0,mid),box)){hbest=mid;hlo=mid+1}else hhi=mid-1;}
        if(!hbest)return null; // a hop that cannot hold one whole paragraph refuses the whole repair
        chunk=tail.slice(0,hbest);
      }
      if(hasNumbered&&numbersShift(numFn,fullNums,chunk,off))return{refusal:'numbered-list-restart'};
      box.paragraphs=chunk;box.text=parasText(chunk);
      newBoxes.push({slideIndex:j,box});off+=chunk.length;tail=tail.slice(chunk.length);
      expectedNextSlides.push(JSON.stringify(hopSlide));
    }
    if(tail.length)return null; // the remainder would reach past the last slide
    return {id:'repair-'+si+'-'+oi+'-clipped-text',slideIndex:si,objectIndex:oi,objectId:obj.id??null,
      issueCode:'clipped-text',reason:'split-overflow-to-next-slide',previewBackground:null,kind:'preview-only-until-approved',floor,
      before:{text:obj.text,paragraphs:ps},after:{text:parasText(prefixParas),paragraphs:prefixParas},newBoxes,
      expectedSlide:JSON.stringify(slide),expectedNextSlides};
  }

  function isCurrent(document,proposal){
    const slide=document?.slides?.[proposal?.slideIndex];
    const obj=slide?.objects?.[proposal?.objectIndex];
    if(!slide||!obj||JSON.stringify(slide)!==proposal.expectedSlide)return false;
    if((obj.id??null)!==proposal.objectId)return false;
    const expectedKeys=proposal.issueCode==='low-contrast'?['color']:proposal.issueCode==='outside-slide'?['x','y']:proposal.issueCode==='clipped-text'?(proposal.reason==='grow-box-height'?['h']:proposal.reason==='shrink-font-to-fit'?['fontSize']:proposal.reason==='split-overflow-to-next-slide'?(Array.isArray(proposal.after.paragraphs)?['paragraphs','text']:['text']):null):null;
    if(!expectedKeys||Object.keys(proposal.after).sort().join()!==expectedKeys.sort().join())return false;
    if(!expectedKeys.every(k=>k==='paragraphs'?JSON.stringify(obj.paragraphs||null)===JSON.stringify(proposal.before.paragraphs||null):(obj[k]===proposal.before[k]&&Number.isFinite(obj[k])===Number.isFinite(proposal.after[k]))))return false;
    if(proposal.issueCode==='clipped-text'){
      // Value rules for the clipped branch: growth must be positive, whole-pixel and stay on the slide; shrink must go down and never below the readable floor.
      if(obj.type!=='text'||obj.rotation||![obj.x,obj.y,obj.w,obj.h].every(Number.isFinite)||obj.x<0||obj.y<0||obj.x+obj.w>activeWidth||obj.y+obj.h>HEIGHT)return false;
      if(proposal.reason==='grow-box-height'){const h=proposal.after.h;return Number.isInteger(h)&&h>obj.h&&obj.y+h<=HEIGHT;}
      if(proposal.reason==='split-overflow-to-next-slide'){
        if(obj.text!==proposal.before.text||typeof proposal.after.text!=='string'||!proposal.after.text.length)return false;
        if(!obj.text.startsWith(proposal.after.text))return false;
        const hops=proposal.newBoxes,expected=proposal.expectedNextSlides;
        if(!Array.isArray(hops)||!hops.length||!Array.isArray(expected)||hops.length!==expected.length)return false;
        const rich=Array.isArray(proposal.after.paragraphs);
        if(rich&&proposal.after.text!==parasText(proposal.after.paragraphs))return false; // mirror must match the kept runs
        const hasNumbered=rich&&hasNumberedList(proposal.before.paragraphs||[]);
        const numFn=hasNumbered?richListNumbers():null;
        const fullNums=hasNumbered&&numFn?safeListNumbers(numFn,proposal.before.paragraphs||[]):null;
        if(hasNumbered&&!fullNums)return false; // K36/K37: numbering cannot be verified
        if(hasNumbered&&numbersShift(numFn,fullNums,proposal.after.paragraphs,0))return false; // K35: the kept prefix must keep its full-list numbers
        const concatParas=rich?[...proposal.after.paragraphs]:null;
        let rest=obj.text.slice(proposal.after.text.length);
        for(let h=0;h<hops.length;h++){
          const hop=hops[h];
          if(!hop||hop.slideIndex!==proposal.slideIndex+1+h)return false; // hops must be consecutive slides
          const next=document.slides[hop.slideIndex];
          if(!next||JSON.stringify(next)!==expected[h])return false;
          if(hop.box&&hop.box.id&&next.objects.some(o2=>o2&&o2.id===hop.box.id))return false; // the hop id must be free on its slide
          const nb=hop.box;
          if(!nb||typeof nb!=='object'||typeof nb.text!=='string'||!nb.text.trim())return false;
          if(rich){
            // Whole-paragraph preservation: every hop box carries whole paragraphs with their runs, the mirror
            // matches them, and after.paragraphs + hop paragraphs concatenated are exactly the source paragraphs.
            if(!Array.isArray(nb.paragraphs)||!nb.paragraphs.length||nb.text!==parasText(nb.paragraphs))return false;
            if(hasNumbered&&numbersShift(numFn,fullNums,nb.paragraphs,concatParas.length))return false; // K35: a hop must keep its full-list numbers
            concatParas.push(...nb.paragraphs);
          }else{
            if(!rest.startsWith(nb.text))return false;
            rest=rest.slice(nb.text.length);
            if(nb.paragraphs&&nb.paragraphs.length)return false;
          }
          if(nb.type!=='text'||nb.rotation)return false;
          if(![nb.x,nb.y,nb.w,nb.h,nb.fontSize].every(Number.isFinite)||nb.w<=0||nb.h<=0)return false;
          if(nb.x<0||nb.y<0||nb.x+nb.w>activeWidth||nb.y+nb.h>HEIGHT)return false;
          const r={x:nb.x,y:nb.y,w:nb.w,h:nb.h};
          for(const o2 of next.objects){const bb=bboxOf(o2);if(bb===null||rectsOverlap(bb,r))return false;}
        }
        if(rich)return JSON.stringify(concatParas)===JSON.stringify(proposal.before.paragraphs); // every paragraph accounted for, runs intact
        return rest===''; // every character accounted for: after.text + concat(hop texts) === before.text
      }
      const f=proposal.after.fontSize;return Number.isFinite(f)&&f>=FONT_FLOOR&&f<obj.fontSize;
    }
    return true;
  }

  function apply(document,proposal){
    if(!isCurrent(document,proposal))return false;
    const obj=document.slides[proposal.slideIndex].objects[proposal.objectIndex];
    for(const key of Object.keys(proposal.after))obj[key]=Array.isArray(proposal.after[key])?JSON.parse(JSON.stringify(proposal.after[key])):proposal.after[key]; // rich splits carry paragraph arrays; the document must not share the proposal's references
    if(proposal.reason==='split-overflow-to-next-slide')for(const hop of proposal.newBoxes)document.slides[hop.slideIndex].objects.push(clone(hop.box));
    return true;
  }

  // Bulk contrast repair: every proposal must be a current low-contrast proposal on a distinct object, checked against the
  // unchanged document first. If any one fails nothing is applied, so one commit and one Undo cover the whole batch.
  function applyBatch(document,proposals){
    if(!Array.isArray(proposals)||!proposals.length)return{ok:false,applied:0,reason:'empty'};
    const seen=new Set();
    for(const p of proposals){
      if(!p||p.issueCode!=='low-contrast')return{ok:false,applied:0,reason:'unsupported'};
      const key=p.slideIndex+':'+p.objectIndex;
      if(seen.has(key))return{ok:false,applied:0,reason:'duplicate'};
      seen.add(key);
      if(!isCurrent(document,p))return{ok:false,applied:0,reason:'stale'};
    }
    for(const p of proposals){
      const obj=document.slides[p.slideIndex].objects[p.objectIndex];
      for(const k of Object.keys(p.after))obj[k]=p.after[k];
    }
    return{ok:true,applied:proposals.length,reason:null};
  }

  return {accessibleColor,suggest,suggestClipped,isCurrent,apply,applyBatch,hasRunColors,FONT_FLOOR};
});
