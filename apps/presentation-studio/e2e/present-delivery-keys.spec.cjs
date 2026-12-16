// PowerPoint delivery-key parity in Present:
// number then Enter jumps to a slide, B or . blanks the screen black, W or , blanks it white,
// any navigation clears the blank, Enter advances while the presentation itself has focus.
// Evidence: support.microsoft.com "Use keyboard shortcuts to deliver PowerPoint presentations" (fetched 2026-12-03).
const {test,expect}=require('@playwright/test');
const { selectFirstCanvasSlide } = require('./visible-editor-route.cjs');
const deck=()=>({schemaVersion:6,title:'Keys',locale:'en-US',slides:[
 {id:'s0',title:'A',background:'#ffffff',objects:[{id:'a',type:'text',x:80,y:100,w:400,h:60,fontSize:36,color:'#111111',text:'One'}]},
 {id:'s1',title:'B',background:'#ffffff',objects:[{id:'b',type:'text',x:80,y:100,w:400,h:60,fontSize:36,color:'#111111',text:'Two'}]},
 {id:'s2',title:'C',background:'#ffffff',objects:[{id:'c',type:'text',x:80,y:100,w:400,h:60,fontSize:36,color:'#111111',text:'Three'}]}]});
async function open(page){
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 await page.setInputFiles('#importFile',{name:'m.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck()))});
 await page.waitForFunction(()=>document.querySelector('#deckTitle').value==='Keys');
 const lang0=await page.evaluate(()=>document.documentElement.lang);await page.click('#langBtn');await page.waitForFunction((p)=>document.documentElement.lang!==p,lang0);
 await selectFirstCanvasSlide(page, 'A');await page.click('#presentBtn');await page.waitForFunction(()=>{const s=document.querySelector('#presentOverlay [role="group"]');return !!(s&&s.getAttribute('aria-label'));});
}
const counter=(page)=>page.evaluate(()=>[...document.querySelector('#presentOverlay').children].find(c=>c.getAttribute('aria-live')==='polite').textContent);
const blank=(page)=>page.evaluate(()=>{const b=document.querySelector('[data-blank-screen]');return {hidden:b.hidden,bg:b.style.background}});
const status=(page)=>page.locator('#presentStatus');

test('number then Enter jumps to that slide',async({page})=>{
 await open(page);
 expect(await counter(page)).toContain('Slide 1 of 3');
 await page.keyboard.press('3');await page.keyboard.press('Enter');
 expect(await counter(page)).toContain('Slide 3 of 3','a jump crosses slides; a plain advance would land on 2');
 await page.keyboard.press('Home');
 await page.keyboard.press('9');await page.keyboard.press('9');await page.keyboard.press('Enter');
 expect(await counter(page)).toContain('Slide 3 of 3','out-of-range number clamps to the last slide');
});
test('a non-digit key clears the pending number',async({page})=>{
 await open(page);
 await page.keyboard.press('1');await page.keyboard.press('x');await page.keyboard.press('Enter');
 expect(await counter(page)).toContain('Slide 2 of 3','Enter advanced instead of jumping, so the buffer was cleared');
});
test('B and . toggle a black screen with an announcement',async({page})=>{
 await open(page);
 await page.keyboard.press('b');
 expect(await blank(page)).toEqual({hidden:false,bg:'rgb(0, 0, 0)'});
 await expect(status(page)).toContainText('Black screen');
 await page.keyboard.press('b');
 expect((await blank(page)).hidden).toBe(true);
 await page.keyboard.press('.');
 expect(await blank(page)).toEqual({hidden:false,bg:'rgb(0, 0, 0)'});
 await page.keyboard.press('.');
 expect((await blank(page)).hidden).toBe(true);
});
test('W and , toggle a white screen and navigation clears the blank',async({page})=>{
 await open(page);
 await page.keyboard.press('w');
 expect(await blank(page)).toEqual({hidden:false,bg:'rgb(255, 255, 255)'});
 await expect(status(page)).toContainText('White screen');
 await page.keyboard.press('ArrowRight');
 expect((await blank(page)).hidden).toBe(true);
 expect(await counter(page)).toContain('Slide 2 of 3');
 await page.keyboard.press(',');
 expect(await blank(page)).toEqual({hidden:false,bg:'rgb(255, 255, 255)'});
});
test('Enter advances while the presentation has focus',async({page})=>{
 await open(page);
 await page.keyboard.press('Enter');
 expect(await counter(page)).toContain('Slide 2 of 3');
});
test('the help panel lists the delivery keys',async({page})=>{
 await open(page);
 await page.keyboard.press('h');
 const t=await page.locator('#presentHelp').innerText();
 expect(t).toMatch(/Number then Enter: go to slide/);
 expect(t).toMatch(/B or \.: black screen/);
 expect(t).toMatch(/W or ,: white screen/);
});
