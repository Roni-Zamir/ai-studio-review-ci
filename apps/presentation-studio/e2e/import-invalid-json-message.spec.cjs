const {test,expect}=require('@playwright/test');
// A file that is not JSON must give a plain message in the UI language, not the browser's raw parser text, and change nothing.
for(const lang of ['he','en'])
test('non-JSON file import shows a plain message and changes nothing ('+lang+' UI)',async({page})=>{
 await page.setViewportSize({width:1280,height:720});
 await page.goto('/');await page.waitForTimeout(700);
 if(lang==='en'){await page.locator('#langBtn').click();await page.waitForTimeout(200)}
 const before=await page.locator('.slide-item').count();
 await page.locator('#importFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{not json')});
 await expect(page.getByText(lang==='he'?'זה לא קובץ JSON תקין':'this is not a valid JSON file')).toBeVisible();
 await expect(page.getByText(/Expected property name|position 1|Unexpected token/)).toHaveCount(0);
 expect(await page.locator('.slide-item').count()).toBe(before);
});
test('valid JSON with a wrong shape keeps its own existing message',async({page})=>{
 await page.goto('/');await page.waitForTimeout(700);
 await page.locator('#importFile').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from('{"schemaVersion":99,"slides":[]}')});
 // The invalid-file message now renders in two places (the toast and the per-file import status row added with the queued-import UI), so an unscoped getByText is ambiguous. Scoped to #toast, keeping the original assertion surface and wording.
 await expect(page.locator('#toast').getByText('קובץ המצגת אינו תקין')).toBeVisible();
});

// Valid JSON whose later import step throws a SyntaxError must keep the generic message, never claim "not valid JSON / nothing changed".
test('a SyntaxError after a successful parse is not reported as invalid JSON',async({page})=>{
 await page.addInitScript(()=>{window.__arm=false;window.__after=false;const si=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){if(window.__arm&&/setActive/.test(new Error().stack))window.__after=true;return si.apply(this,a)};const sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(...a){if(window.__after&&/renderAll/.test(new Error().stack)){window.__after=false;window.__arm=false;window.__thrown=true;throw new SyntaxError('late failure marker')}return sa.apply(this,a)}});
 await page.goto('/');await page.waitForTimeout(700);
 const deck={schemaVersion:5,title:'ok',locale:'he-IL',slides:[{id:'s',objects:[]}]};
 await page.evaluate(()=>{window.__arm=true});
 await page.locator('#importFile').setInputFiles({name:'ok.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
 await page.waitForTimeout(900);
 expect(await page.evaluate(()=>window.__thrown===true),'the injected SyntaxError (after the new project was created, during renderAll) must have fired').toBe(true);
 await expect(page.getByText('שגיאה בקובץ: late failure marker')).toBeVisible();
 await expect(page.getByText('זה לא קובץ JSON תקין')).toHaveCount(0);
});

// Same rule in the pasted-JSON path: a SyntaxError after validation and project creation must not be labelled "Invalid JSON".
test('pasted JSON: a SyntaxError after validation and create gets a neutral label',async({page})=>{
 await page.addInitScript(()=>{window.__arm=false;window.__after=false;const si=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){if(window.__arm&&/setActive/.test(new Error().stack))window.__after=true;return si.apply(this,a)};const sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(...a){if(window.__after&&/renderAll/.test(new Error().stack)){window.__after=false;window.__arm=false;window.__thrown=true;throw new SyntaxError('late failure marker')}return sa.apply(this,a)}});
 await page.goto('/');await page.waitForTimeout(700);
 await page.locator('#welcomePaste').click();
 await page.locator('.modal textarea').fill(JSON.stringify({schemaVersion:5,title:'ok',locale:'he-IL',slides:[{id:'s',objects:[]}]}));
 await page.evaluate(()=>{window.__arm=true});
 await page.locator('.modal-primary').click();
 await page.waitForTimeout(900);
 expect(await page.evaluate(()=>window.__thrown===true),'the injected SyntaxError must have fired after create').toBe(true);
 await expect(page.getByText('הייבוא נכשל: late failure marker')).toBeVisible();
 await expect(page.getByText(/JSON לא תקין|Invalid JSON/)).toHaveCount(0);
});
test('pasted JSON: a validation failure keeps the Invalid JSON label',async({page})=>{
 await page.goto('/');await page.waitForTimeout(700);
 await page.locator('#welcomePaste').click();
 await page.locator('.modal textarea').fill(JSON.stringify({schemaVersion:5,title:'x',slides:[]}));
 await page.locator('.modal-primary').click();
 await expect(page.getByText(/JSON לא תקין|Invalid JSON/)).toBeVisible();
});
