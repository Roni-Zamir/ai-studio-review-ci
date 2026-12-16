// Characterizes the exported offline HTML in a real browser for entrance animation vs authored opacity/rotation, strict numeric entrance values, reduced motion and he/en. Characterization of one synthetic deck in Chromium only.
const {test,expect}=require('@playwright/test');
const O=(id,extra)=>Object.assign({id,type:'text',x:80,y:40+Number(id.slice(1))*90,w:700,h:70,fontSize:32,color:'#111111',text:'T'+id},extra);
const deck=(loc)=>({schemaVersion:6,title:'Exp',locale:loc,slides:[{id:'a',title:'A',background:'#ffffff',objects:[
 O('o0',{opacity:0,enter:{kind:'fade',delayMs:100,durMs:100}}),
 O('o1',{opacity:0.25,enter:{kind:'rise',delayMs:100,durMs:100}}),
 O('o2',{rotation:15,enter:{kind:'zoom',delayMs:100,durMs:100}}),
 O('o3',{enter:{kind:'fade',delayMs:'900',durMs:NaN}}),
 O('o4',{enter:{kind:'rise',delayMs:99999,durMs:1}}),
 O('o5',{})]}]});
async function exported(page,loc){
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 return page.evaluate(({d,loc})=>AIStudioHtmlExport.build(d,{lang:loc==='en-US'?'en':'he'}),{d:deck(loc),loc});
}
const probe=(page)=>page.evaluate(()=>[...document.querySelectorAll('.obj')].map(obj=>{
 const a=obj.querySelector('.anim');const anims=a.getAnimations();const t=anims[0]&&anims[0].effect.getTiming();
 const startOp=Number(getComputedStyle(a).opacity);anims.forEach(x=>x.finish());
 const rot=obj.querySelector('.rot');
 return {id:obj.textContent.trim(),objOp:Number(getComputedStyle(obj).opacity),n:anims.length,delay:t&&t.delay,dur:t&&t.duration,startOp,endAnimOp:Number(getComputedStyle(a).opacity),
  effectiveEnd:Number(getComputedStyle(obj).opacity)*Number(getComputedStyle(a).opacity),rotB:rot?Math.abs(new DOMMatrix(getComputedStyle(rot).transform).b):0,
  dataEnter:a.getAttribute('data-enter'),style:a.getAttribute('style')}}));
for(const loc of['en-US','he-IL'])test('exported HTML motion, '+loc,async({page,browser})=>{
 const r=await exported(page,loc);
 const p=await browser.newPage();await p.setContent(r.html);await p.waitForTimeout(100);
 const rows=await probe(p);
 console.log(loc,JSON.stringify(rows),JSON.stringify(r.report));
 const by=Object.fromEntries(rows.map(x=>[x.id,x]));
 expect(by.To5.n).toBe(0);
 expect(by.To3.delay,'string delay takes default 0').toBe(0);expect(by.To3.dur,'NaN dur takes 400').toBe(400);
 expect(by.To4.delay).toBe(5000);expect(by.To4.dur).toBe(50);
 expect(by.To0.effectiveEnd).toBeCloseTo(0,2);expect(by.To1.effectiveEnd).toBeCloseTo(0.25,2);
 expect(by.To2.rotB).toBeGreaterThan(0.2);
 await p.close();
 const p2=await browser.newPage({reducedMotion:'reduce'});await p2.setContent(r.html);await p2.waitForTimeout(100);
 const rr=await probe(p2);expect(rr.every(x=>x.n===0)).toBe(true);
 expect(rr.find(x=>x.id==='To1').objOp).toBeCloseTo(0.25,2);
 await p2.close();
});
