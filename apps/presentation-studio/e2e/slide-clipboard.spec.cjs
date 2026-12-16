// Slide-sorter keyboard clipboard.
const {test,expect}=require('@playwright/test');
const {showSlideRail}=require('./visible-slide-rail.cjs');
const mk=(loc,t)=>({title:t,background:'#FFFFFF',objects:[{type:'text',text:'txt-'+t,x:100,y:100,w:400,h:80,fontSize:30,color:'#101B34',dir:loc==='he-IL'?'rtl':'ltr'}]});
const deckOf=loc=>({schemaVersion:1,title:loc==='he-IL'?'לוח שקפים':'Sorter',locale:loc,slides:['A','B','C'].map(t=>mk(loc,t))});
const items=page=>page.locator('#slideList .slide-item');
const order=page=>page.evaluate(()=>[...document.querySelectorAll('#slideList .slide-item')].map(x=>x.textContent.replace(/\s+/g,' ')));
const texts=async page=>{const n=await items(page).count();const out=[];for(let i=0;i<n;i++){await items(page).nth(i).click();out.push(await page.locator('#slideCanvas > .slide-element').first().innerText().catch(()=>''))}return out};
async function open(page,loc){
  await page.addInitScript(l=>localStorage.setItem('ai-studio-ui-lang',l),loc==='he-IL'?'he':'en');
  await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');
  const d=deckOf(loc);
  await page.locator('#importFile').setInputFiles({name:'s.aistudio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
  await expect(page.locator('#deckTitle')).toHaveValue(d.title);await expect(items(page)).toHaveCount(3);
  await showSlideRail(page);
}
const focusSlide=async(page,i)=>{await items(page).nth(i).click();await items(page).nth(i).focus()};
const focusedIndex=page=>page.evaluate(()=>[...document.querySelectorAll('#slideList .slide-item')].findIndex(x=>x===document.activeElement));
for(const loc of ['he-IL','en-US']){
 test(`${loc}: copy, paste repeatedly, cut, duplicate, delete+undo, with focus kept`,async({page})=>{
  await open(page,loc);
  await focusSlide(page,0);await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(4);
  expect(await focusedIndex(page)).toBe(1);
  await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(5);
  expect(await focusedIndex(page)).toBe(2);
  expect(await texts(page)).toEqual(['txt-A','txt-A','txt-A','txt-B','txt-C']);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(4);
  await focusSlide(page,3);await page.keyboard.press('Control+x');await expect(items(page)).toHaveCount(3);
  expect(await texts(page)).toEqual(['txt-A','txt-A','txt-B']);
  await focusSlide(page,0);await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(4);
  expect(await texts(page)).toEqual(['txt-A','txt-C','txt-A','txt-B']);
  await focusSlide(page,0);await page.keyboard.press('Control+d');await expect(items(page)).toHaveCount(5);
  expect(await focusedIndex(page)).toBe(1);
  page.once('dialog',d=>d.accept());
  await page.keyboard.press('Delete');await expect(items(page)).toHaveCount(4);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(5);
 });
 test(`${loc}: cut of the only slide refuses with no false toast, paste with nothing copied does nothing, dialog blocks`,async({page})=>{
  await open(page,loc);
  await focusSlide(page,0);await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(3);
  await page.keyboard.press('Control+x');await page.keyboard.press('Control+x');
  await expect(items(page)).toHaveCount(1);
  await page.keyboard.press('Control+x');await expect(items(page)).toHaveCount(1);
  await expect(page.locator('#toast, .toast').filter({hasText:/Cannot delete the only slide|לא ניתן למחוק את השקופית האחרונה/})).toHaveCount(1);
  await page.locator('#undoBtn').click();await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  await page.locator('#projectsBtn').click();
  await page.keyboard.press('Control+d');await expect(items(page)).toHaveCount(3);
 });
}
test('object clipboard is not double-pasted and slide paste does not fire with an object selected',async({page})=>{
  await open(page,'en-US');
  const els=page.locator('#slideCanvas > .slide-element');
  await els.first().click();await page.keyboard.press('Control+c');
  await focusSlide(page,1);await page.keyboard.press('Control+v');
  await expect(items(page)).toHaveCount(3);await expect(els).toHaveCount(2); // object paste only: one extra object on the slide, no slide inserted
  await focusSlide(page,0);await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(4);
  await expect(page.locator('#slideCanvas > .slide-element')).toHaveCount(1);
});
test('slide clipboard pastes into a new deck',async({page})=>{
  await open(page,'en-US');
  await focusSlide(page,2);await page.keyboard.press('Control+c');
  await page.locator('#newDeckBtn').click();await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await expect(items(page)).toHaveCount(1);
  await focusSlide(page,0);await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(2);
  await expect(page.locator('#slideCanvas > .slide-element').first()).toContainText('txt-C');
});

// Additional checks: one-undo semantics, field/inline-edit safeguards, and pixels of focused thumbnail + toast.
for(const loc of ['he-IL','en-US']){
 test(`${loc}: paste is one undo step, cut is one undo step, redo reapplies, pixels`,async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await open(page,loc);
  await focusSlide(page,0);await page.keyboard.press('Control+c');
  await expect(page.locator('#toast')).toContainText(loc==='he-IL'?'השקופית הועתקה':'Slide copied');
  await page.screenshot({path:`/tmp/shots/slideclip-${loc}-copy.png`});
  await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(4);
  await page.screenshot({path:`/tmp/shots/slideclip-${loc}-paste.png`});
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C']);
  await page.locator('#redoBtn').click();await expect(items(page)).toHaveCount(4);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  await focusSlide(page,1);await page.keyboard.press('Control+x');await expect(items(page)).toHaveCount(2);
  await expect(page.locator('#toast')).toContainText(loc==='he-IL'?'השקופית נגזרה':'Slide cut');
  await page.screenshot({path:`/tmp/shots/slideclip-${loc}-cut.png`});
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C']);
  await page.locator('#redoBtn').click();await expect(items(page)).toHaveCount(2);
 });
}
test('title field and inline text editing are not hijacked',async({page})=>{
  await open(page,'en-US');
  await focusSlide(page,0);await page.keyboard.press('Control+c');
  await page.locator('#deckTitle').focus();
  await page.keyboard.press('Control+v');await page.keyboard.press('Control+d');await page.keyboard.press('Delete');
  await expect(items(page)).toHaveCount(3);
  const el=page.locator('#slideCanvas > .slide-element').first();await el.dblclick();
  await expect(page.locator('#slideCanvas textarea, #slideCanvas [contenteditable]').first()).toBeVisible();
  await page.keyboard.press('Control+v');await page.keyboard.press('Control+d');
  await expect(items(page)).toHaveCount(3);
});

// Regression check: keys act on the focused thumbnail even when another slide is open. Focus is moved WITHOUT a click.
const focusOnly=(page,i)=>items(page).nth(i).focus();
const openSlide=async(page,i)=>{await items(page).nth(i).click()};
test('focused non-active thumbnail: copy/paste, cut, duplicate and delete use the focused slide, one undo each',async({page})=>{
  await open(page,'en-US');
  await openSlide(page,0);await focusOnly(page,1);
  await page.keyboard.press('Control+c');await page.keyboard.press('Control+v');await expect(items(page)).toHaveCount(4);
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-B','txt-C']);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  await openSlide(page,0);await focusOnly(page,2);await page.keyboard.press('Control+x');await expect(items(page)).toHaveCount(2);
  expect(await texts(page)).toEqual(['txt-A','txt-B']);
  await page.locator('#undoBtn').click();expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C']);
  await openSlide(page,0);await focusOnly(page,1);await page.keyboard.press('Control+d');await expect(items(page)).toHaveCount(4);
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-B','txt-C']);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  await openSlide(page,0);await focusOnly(page,1);page.once('dialog',d=>d.accept());
  await page.keyboard.press('Delete');await expect(items(page)).toHaveCount(2);
  expect(await texts(page)).toEqual(['txt-A','txt-C']);
  await page.locator('#undoBtn').click();expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C']);
});
test('object selected on the open slide: Ctrl+C on that slide keeps object copy; focus on another thumbnail uses that slide',async({page})=>{
  await open(page,'en-US');
  await page.locator('#slideCanvas > .slide-element').first().click();
  await focusOnly(page,2);await page.keyboard.press('Control+c');await page.keyboard.press('Control+v');
  await expect(items(page)).toHaveCount(4);expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C','txt-C']);
});

test('Delete on a focused non-active thumbnail then Cancel: no change, no undo entry, focus stays on that thumbnail and a later shortcut still targets it',async({page})=>{
  await open(page,'en-US');
  await openSlide(page,0);await focusOnly(page,1);
  page.once('dialog',d=>d.dismiss());
  await page.keyboard.press('Delete');
  await expect(items(page)).toHaveCount(3);
  expect(await focusedIndex(page)).toBe(1);
  await page.keyboard.press('Control+d');await expect(items(page)).toHaveCount(4);
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-B','txt-C']);
  await page.locator('#undoBtn').click();await expect(items(page)).toHaveCount(3);
  // the cancelled delete left no entry: undo is now unavailable (disabled) and the deck is unchanged
  await expect(page.locator('#undoBtn')).toBeDisabled();
  expect(await texts(page)).toEqual(['txt-A','txt-B','txt-C']);
});
