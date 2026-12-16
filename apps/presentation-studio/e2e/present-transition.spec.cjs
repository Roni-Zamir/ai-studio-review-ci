// Present plays stored slide transitions (fade, slide) on navigation, with reduced motion off, direction mirroring export, and no animation on open. In-app Present only.
const {test,expect}=require('@playwright/test');
const mk=(tr)=>({schemaVersion:6,title:'Trans',locale:'en-US',slides:['A','B'].map((t,i)=>({id:'s'+i,title:t,background:'#ffffff',transition:i?tr:undefined,objects:[{id:'o'+i,type:'text',x:80,y:60,w:900,h:90,fontSize:44,color:'#111111',text:t}]}))});
async function open(page,d,reduced,locale){
 if(reduced)await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 await page.setInputFiles('#importFile',{name:'t.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 await page.waitForFunction(()=>document.querySelector('#deckTitle').value==='Trans');
 // Select the same first slide through the visible Canvas Slides drawer.
 const slides=page.locator('#focusDock-slides');
 await slides.click();
 await expect(slides).toHaveAttribute('aria-expanded','true');
 const first=page.locator('#slideList').getByRole('button',{name:'1. A',exact:true});
 await first.click();
 await expect(first).toHaveAttribute('aria-current','true');
 await slides.click();
 await expect(slides).toHaveAttribute('aria-expanded','false');
 await page.click('#presentBtn');await page.waitForFunction(()=>{const s=document.querySelector('#presentOverlay [role="group"]');return !!(s&&s.getAttribute('aria-label'));});
 await expect(page.locator('#presentOverlay [role="group"]').getByText('A',{exact:true})).toBeVisible();
}
const beat=(page)=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const probe=(page)=>page.evaluate(()=>{const o=document.querySelector('#presentOverlay');const st=[...o.children].find(c=>c.getAttribute('role')==='group');const a=st.getAnimations();return {n:a.length,kf:a.length?a[0].effect.getKeyframes().map(k=>k.transform||k.opacity):[],dur:a.length?a[0].effect.getTiming().duration:0}});
test('opening Present plays no slide transition',async({page})=>{await open(page,mk('fade'));await beat(page);expect((await probe(page)).n).toBe(0)});
test('navigating into a fade slide animates the stage for 320ms',async({page})=>{await open(page,mk('fade'));await page.keyboard.press('ArrowRight');const r=await probe(page);expect(r.n).toBe(1);expect(r.dur).toBe(320);expect(r.kf.map(String)).toEqual(['0','1'])});
test('slide transition direction: forward enters from the end, back from the start (ltr)',async({page})=>{await open(page,mk('slide'));await page.keyboard.press('ArrowRight');let r=await probe(page);expect(r.kf[0]).toContain('translateX(100%)');await page.waitForFunction(()=>{const o=document.querySelector('#presentOverlay');const st=[...o.children].find(c=>c.getAttribute('role')==='group');return st.getAnimations().length===0;});await page.keyboard.press('ArrowLeft');r=await probe(page);expect(r.n).toBe(0,'slide 0 has no transition stored')});
test('back into a slide that has a slide transition enters from the start side',async({page})=>{const d=mk('slide');d.slides.push({...d.slides[1],id:'s2',transition:'slide'});await open(page,d);await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>{const o=document.querySelector('#presentOverlay');const st=[...o.children].find(c=>c.getAttribute('role')==='group');return st.getAnimations().length===0;});await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>{const o=document.querySelector('#presentOverlay');const st=[...o.children].find(c=>c.getAttribute('role')==='group');return st.getAnimations().length===0;});await page.keyboard.press('ArrowLeft');const r=await probe(page);expect(r.kf[0]).toContain('translateX(-100%)')});
test('reduced motion: no slide transition',async({page})=>{await open(page,mk('slide'),true);await page.keyboard.press('ArrowRight');await beat(page);expect((await probe(page)).n).toBe(0)});
test('no stored transition or unknown value: nothing',async({page})=>{await open(page,mk('spin'));await page.keyboard.press('ArrowRight');await beat(page);expect((await probe(page)).n).toBe(0)});
test('rapid navigation leaves at most one transition on the stage',async({page})=>{const d=mk('fade');d.slides.push({...d.slides[1],id:'s2'});await open(page,d);await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');expect((await probe(page)).n).toBeLessThanOrEqual(1)});
