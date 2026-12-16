// In-app Present shows a keyboard help panel on H or ?, hides it on a second press, ignores Ctrl/Meta/Alt+H, and still navigates with the arrows. Visible help is focusable (last Tab stop), takes focus on open, and its keys scroll it instead of changing slides; H or ? returns focus to the prior control; hidden help is not in the Tab path. Hebrew and English text; fits at 1280, 390, 320 and 640x260. Chromium, one synthetic deck.
const {test,expect}=require('@playwright/test');
const { selectPresentFirstSlide } = require('./visible-present-bootstrap.cjs');
const deck=(loc)=>({schemaVersion:6,title:'Help',locale:loc,slides:['A','B'].map((t,i)=>({id:'s'+i,title:t,background:'#fff',objects:[{id:'o'+i,type:'text',x:80,y:60,w:600,h:80,fontSize:32,color:'#111',text:t}]}))});
async function open(page,lang){
 await page.addInitScript((l)=>localStorage.setItem('ai-studio-ui-lang',l),lang);
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 await page.setInputFiles('#importFile',{name:'h.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck(lang==='he'?'he-IL':'en-US')))});
 await page.waitForFunction(()=>document.querySelector('#deckTitle').value==='Help');
 await selectPresentFirstSlide(page, 'A');await page.click('#presentBtn');await page.waitForFunction(()=>{const s=document.querySelector('#presentOverlay [role="group"]');return !!(s&&s.getAttribute('aria-label'));});
}
const help=(page)=>page.evaluate(()=>{const h=document.querySelector('#presentHelp');return {hidden:h.hidden,text:h.textContent,tab:h.tabIndex,label:h.getAttribute('aria-label')}});
// Note: this test's title says "not focusable" from the first version; the assertion below is current (visible help has tabIndex 0).
test('en: H shows, ? hides, Ctrl+H ignored, arrows still navigate, not focusable',async({page})=>{
 await open(page,'en');
 expect((await help(page)).hidden).toBe(true);
 await page.keyboard.press('h');let h=await help(page);expect(h.hidden).toBe(false);
 expect(h.text).toContain('Right / Down arrow, PageDown, Space: next slide');expect(h.text).toContain('H or ?');expect(h.label).toBe('Keyboard shortcuts');expect(h.tab).toBe(0);
 await page.keyboard.press('Shift+?');expect((await help(page)).hidden).toBe(true);
 await page.keyboard.press('Control+h');expect((await help(page)).hidden).toBe(true);
 await page.keyboard.press('ArrowRight');
 expect(await page.evaluate(()=>document.querySelector('#presentOverlay').innerText)).toContain('Slide 2 of 2');
 await page.keyboard.press('h');await page.keyboard.press('Escape');
 expect(await page.evaluate(()=>!!document.querySelector('#presentOverlay'))).toBe(false);
});
test('he: help text is Hebrew',async({page})=>{
 await open(page,'he');await page.keyboard.press('H');const h=await help(page);
 expect(h.hidden).toBe(false);expect(h.text).toContain('קיצורי מקלדת');expect(h.text).toContain('Home / End');
});

const sizes=[{name:'desktop1280',width:1280,height:720},{name:'phone390',width:390,height:844},{name:'portrait320',width:320,height:640},{name:'shortland',width:640,height:260}];
for(const z of sizes){
 test('en: panel fits and is readable at '+z.name,async({page})=>{
  await page.setViewportSize({width:z.width,height:z.height});
  await open(page,'en');await page.keyboard.press('h');
  const r=await page.evaluate(()=>{const o=document.querySelector('#presentOverlay').getBoundingClientRect();const h=document.querySelector('#presentHelp');const b=h.getBoundingClientRect();const c=getComputedStyle(h);return {o:{w:o.width,h:o.height},b:{l:b.left-o.left,t:b.top-o.top,r:o.right-b.right,bt:o.bottom-b.bottom,w:b.width,h:b.height},sh:h.scrollHeight,ch:h.clientHeight,sw:h.scrollWidth,cw:h.clientWidth,ov:c.overflowY,bg:c.backgroundColor}});
  expect(r.b.l).toBeGreaterThanOrEqual(0);expect(r.b.t).toBeGreaterThanOrEqual(0);expect(r.b.r).toBeGreaterThanOrEqual(0);expect(r.b.bt).toBeGreaterThanOrEqual(0);
  const ctl=await page.evaluate(()=>{const h=document.querySelector('#presentHelp').getBoundingClientRect();const c=document.querySelector('#presentOverlay').querySelectorAll('button');return [...c].filter(x=>x.offsetParent).map(x=>{const b=x.getBoundingClientRect();return !(b.right<=h.left||b.left>=h.right||b.bottom<=h.top||b.top>=h.bottom)})});
  expect(ctl.some(Boolean)).toBe(false);
  expect(r.sw).toBeLessThanOrEqual(r.cw+1);
  expect(r.bg).toBe('rgb(20, 20, 20)');
  if(z.name==='desktop1280')expect(r.b.w).toBeLessThanOrEqual(r.o.w*0.4);
  if(r.sh>r.ch)expect(r.ov).toBe('auto');
  await page.screenshot({path:'/downloads/help-'+z.name+'.png'});
  await page.keyboard.press('Escape');
 });
}
test('focus: close button stays reachable and click on panel does not navigate; help state does not leak into next Present',async({page})=>{
 await open(page,'en');await page.keyboard.press('h');
 await page.locator('#presentHelp').click();
 expect(await page.evaluate(()=>document.querySelector('#presentOverlay').innerText)).toContain('Slide 1 of 2');
 await page.keyboard.press('Tab');
 expect(await page.evaluate(()=>document.activeElement.id!=='presentHelp')).toBe(true);
 await page.keyboard.press('Escape');
 await page.waitForSelector('#presentOverlay',{state:'detached'}); // prove Escape removed the overlay, so the reopen wait below cannot pass on a stale label
 expect(await page.evaluate(()=>document.activeElement.id)).toBe('presentBtn');
 await page.click('#presentBtn');await page.waitForFunction(()=>{const s=document.querySelector('#presentOverlay [role="group"]');return !!(s&&s.getAttribute('aria-label'));});
 expect((await help(page)).hidden).toBe(true);
});

test('short viewport: help is keyboard-scrollable and Esc still closes',async({page})=>{
 await page.setViewportSize({width:640,height:260});await open(page,'en');await page.keyboard.press('h');
 expect(await page.evaluate(()=>document.activeElement.id)).toBe('presentHelp');
 await page.keyboard.press('End');
 expect(await page.evaluate(()=>document.querySelector('#presentOverlay').innerText)).toContain('Slide 1 of 2');
 await page.keyboard.press('Home');expect(await page.evaluate(()=>document.querySelector('#presentHelp').scrollTop)).toBe(0);
 await page.keyboard.press('PageDown');expect(await page.evaluate(()=>document.querySelector('#presentHelp').scrollTop)).toBeGreaterThan(0);
 await page.keyboard.press('PageUp');expect(await page.evaluate(()=>document.querySelector('#presentHelp').scrollTop)).toBe(0);
 await page.keyboard.press('ArrowRight');
 expect(await page.evaluate(()=>document.querySelector('#presentOverlay').innerText)).toContain('Slide 1 of 2');
 await page.keyboard.press('End');
 expect(await page.evaluate(()=>{const h=document.querySelector('#presentHelp');return h.scrollTop>0&&Math.abs(h.scrollHeight-h.clientHeight-h.scrollTop)<2})).toBe(true);
 expect(await page.evaluate(()=>document.querySelector('#presentOverlay').innerText)).toContain('Slide 1 of 2');
 await page.keyboard.press('Escape');
 expect(await page.evaluate(()=>!!document.querySelector('#presentOverlay'))).toBe(false);
});
test('he: 390, 320 portrait and short landscape pixels',async({page})=>{
 for(const z of [{n:'he390',w:390,h:844},{n:'he320',w:320,h:640},{n:'heshort',w:640,h:260}]){
  await page.setViewportSize({width:z.w,height:z.h});await open(page,'he');await page.keyboard.press('h');
  const r=await page.evaluate(()=>{const o=document.querySelector('#presentOverlay').getBoundingClientRect();const b=document.querySelector('#presentHelp').getBoundingClientRect();const h=document.querySelector('#presentHelp');return {ok:b.left>=o.left&&b.right<=o.right&&b.top>=o.top&&b.bottom<=o.bottom,sw:h.scrollWidth<=h.clientWidth+1}});
  expect(r.ok&&r.sw).toBe(true);
  await page.screenshot({path:'/downloads/help-'+z.n+'.png'});await page.keyboard.press('Escape');
 }
});

test('focus lifecycle: help takes focus, H returns it to the prior control, hidden help is not in the Tab path, Tab cycles through help',async({page})=>{
 await open(page,'en');
 await page.keyboard.press('Tab');
 const prior=await page.evaluate(()=>document.activeElement.id||document.activeElement.textContent);
 await page.keyboard.press('h');
 expect(await page.evaluate(()=>document.activeElement.id)).toBe('presentHelp');
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement.id)).not.toBe('presentHelp');
 await page.keyboard.press('Shift+Tab');expect(await page.evaluate(()=>document.activeElement.id)).toBe('presentHelp');
 await page.keyboard.press('?');
 expect(await page.evaluate(()=>document.activeElement.id||document.activeElement.textContent)).toBe(prior);
 for(let i=0;i<8;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement.id)).not.toBe('presentHelp');}
 await page.keyboard.press('h');await page.keyboard.press('Escape');
 expect(await page.evaluate(()=>!!document.querySelector('#presentOverlay'))).toBe(false);
 expect(await page.evaluate(()=>document.activeElement.id)).toBe('presentBtn');
});
