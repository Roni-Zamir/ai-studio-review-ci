// HTML, PPTX and Canva exports run the same warn-only clipping preflight as PNG/PDF (format-specific wording; Cancel exports nothing).
const {test,expect}=require('@playwright/test');
const deck=(text,h)=>JSON.stringify({schemaVersion:1,title:'Clip fmt',locale:'en-US',slides:[{title:'S',background:'#FFFFFF',objects:[{type:'text',text,x:100,y:100,w:300,h,fontSize:40,color:'#19263D'}]}]});
const FMT=[['html','#htmlBtn',/similar clipping|חיתוך דומה/],['pptx','#exportBtn',/PPTX/],['canva','#canvaBtn',/PPTX/]];
for(const [fmt,btn,re] of FMT){
 test(`${fmt}: clipped box warns with format wording, Cancel exports nothing, Continue exports; fitting deck does not warn`,async({page})=>{
  const errs=[];page.on('pageerror',e=>errs.push(String(e)));let dialogs=0;page.on('dialog',d=>{dialogs++;d.accept()});
  const files=[];page.on('download',d=>files.push(d.suggestedFilename()));
  await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');
  const load=async(t,h)=>{await page.setInputFiles('#importFile',{name:'c.json',mimeType:'application/json',buffer:Buffer.from(deck(t,h))});await expect(page.locator('#deckTitle')).toHaveValue('Clip fmt');await page.waitForTimeout(400)};
  await load('FITS',120);await page.locator(btn).click();await expect.poll(()=>files.length,{timeout:15000}).toBe(1);await expect(page.locator('#clipContinue')).toHaveCount(0);files.length=0;
  await load('CLIPPED '.repeat(30),60);
  await page.locator(btn).click();await expect(page.locator('#clipContinue')).toBeVisible();
  const txt=await page.locator('.modal').innerText();expect(txt).toMatch(/(slide|שקופית) 1\b/);expect(txt).toContain('CLIPPED');expect(txt).toMatch(re);expect(txt).toMatch(/(may be cut off|עלול להיחתך)/);
  const d0=dialogs;await page.locator('#clipCancel').click();await page.waitForTimeout(800);expect(files.length).toBe(0);expect(dialogs).toBe(d0);
  await page.locator(btn).click();await page.locator('#clipContinue').click();await expect.poll(()=>files.length,{timeout:15000}).toBe(1);
  expect(errs).toEqual([]);
 });
}

// Rich-text (schema 3 runs) boxes go through the same preflight: a clipped rich box warns for PNG; a rich box that fits does not.
test('rich-text runs: clipped box warns before PNG export, fitting rich box does not', async({page})=>{
 await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');
 const mk=(h)=>({type:'text',id:'rich1',text:'x',x:50,y:50,w:400,h,fontSize:20,color:'#000',paragraphs:Array.from({length:4},(_,i)=>({runs:[{text:'Line '+i,fontSize:60}]}))});
 const files=[];page.on('download',d=>files.push(d.suggestedFilename()));
 const load=async h=>{await page.setInputFiles('#importFile',{name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schemaVersion:3,title:'Rich clip',locale:'en-US',slides:[{title:'S',background:'#fff',objects:[mk(h)]}]}))});await expect(page.locator('#deckTitle')).toHaveValue('Rich clip');await page.waitForTimeout(500)};
 const png=page.locator('.export-more button',{hasText:'PNG'});
 await load(100);await png.click();await expect(page.locator('#clipContinue')).toBeVisible();expect(await page.locator('.modal').innerText()).toMatch(/(slide|שקופית) 1\b/);await page.locator('#clipCancel').click();await page.waitForTimeout(500);expect(files.length).toBe(0);
 await load(400);await png.click();await expect.poll(()=>files.length,{timeout:15000}).toBe(1);await expect(page.locator('#clipContinue')).toHaveCount(0);
});
