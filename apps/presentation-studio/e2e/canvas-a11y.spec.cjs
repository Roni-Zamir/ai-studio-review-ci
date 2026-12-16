// Canvas objects are real listbox options for screen readers:
// #slideCanvas is a multiselectable listbox, each interactive object is role=option with aria-selected
// and a label that keeps the "Element <type>" prefix and adds a text preview for text boxes.
const {test,expect}=require('@playwright/test');
const deck=()=>({schemaVersion:6,title:'A11y',locale:'en-US',slides:[
 {id:'s0',title:'One',background:'#ffffff',objects:[
  {id:'T1',type:'text',x:40,y:40,w:300,h:60,fontSize:24,color:'#111111',text:'Hello screen reader'},
  {id:'R1',type:'shape',x:400,y:40,w:120,h:80,shape:'rect',color:'#336699'}]}]});
async function open(page){
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 await page.click('#langBtn');
 await page.setInputFiles('#importFile',{name:'m.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck()))});
 await page.waitForFunction(()=>document.querySelector('#deckTitle').value==='A11y');
 await page.waitForTimeout(300);
}
test('the canvas is a multiselectable listbox and objects are labelled options',async({page})=>{
 await open(page);
 const c=page.locator('#slideCanvas');
 await expect(c).toHaveAttribute('role','listbox');
 await expect(c).toHaveAttribute('aria-multiselectable','true');
 await expect(c).toHaveAttribute('aria-label','Objects on the slide');
 const t=page.locator('#slideCanvas > .slide-element[data-item-id="T1"]');
 const r=page.locator('#slideCanvas > .slide-element[data-item-id="R1"]');
 await expect(t).toHaveAttribute('role','option');
 await expect(r).toHaveAttribute('role','option');
 await expect(t).toHaveAttribute('aria-label','Element text: Hello screen reader');
 await expect(r).toHaveAttribute('aria-label','Element shape');
 await expect(t).toHaveAttribute('aria-selected','false');
 await expect(r).toHaveAttribute('aria-selected','false');
});
test('selection and multi-selection announce through aria-selected',async({page})=>{
 await open(page);
 await page.locator('#slideCanvas > .slide-element[data-item-id="T1"]').click();
 await expect(page.locator('#slideCanvas > .slide-element[data-item-id="T1"]')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#slideCanvas > .slide-element[data-item-id="R1"]')).toHaveAttribute('aria-selected','false');
 await page.locator('#slideCanvas > .slide-element[data-item-id="R1"]').click({modifiers:['Shift']});
 await expect(page.locator('#slideCanvas > .slide-element[data-item-id="T1"]')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#slideCanvas > .slide-element[data-item-id="R1"]')).toHaveAttribute('aria-selected','true');
});
test('the canvas label follows the language switch',async({page})=>{
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 await expect(page.locator('#slideCanvas')).toHaveAttribute('aria-label','אלמנטים בשקופית');
 await page.click('#langBtn');
 await expect(page.locator('#slideCanvas')).toHaveAttribute('aria-label','Objects on the slide');
});
