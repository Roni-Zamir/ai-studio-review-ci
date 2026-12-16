// The gallery offers nine slide sets.
const { test, expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');
const read = page => page.evaluate(() => AIStudioProjects.load(AIStudioProjects.getActive(localStorage)));
const readLower = (page, id) => page.evaluate(id => AIStudioProjects.restorePriorSchema5(id), id);
const pixels = locator => locator.evaluateAll(es => es.map(e => ({style:e.style.cssText,text:e.querySelector('.inner-text')?.textContent||''})));
const canvas = page => page.locator('#slideCanvas');
const slides = page => page.locator('.slide-item');
const openGallery = async page => {
  // The narrow rail is already visible. Canvas on desktop opens it with Slides.
  if (!await page.locator('#layoutBtn').isVisible()) await showLayoutPanel(page, 'slides');
  await page.locator('#layoutBtn').click();
};

const sourceFixture = (lang, palette) => ({schemaVersion:1,title:'Source '+lang,locale:lang==='en'?'en-US':'he-IL',slides:[{title:'Existing',background:palette==='light'?'#F9F7F1':'#101C32',objects:[{type:'text',text:'Keep exact source',x:100,y:100,w:1000,h:120,fontSize:48,color:'#FFFFFF'}]}]});
async function loadFixture(page, fixture, count) {
  await page.setInputFiles('#importFile',{name:'gallery-source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await expect(page.locator('#projectsBtn')).toContainText(`(${count})`);
  await expect(page.locator('#deckTitle')).toHaveValue(fixture.title);
}
async function insertTalkSetAndCheck(page, before) {
  await page.locator('[data-set="talk"]').click();
  const previews=[];
  for(let i=0;i<6;i++){
    previews.push(await pixels(page.locator('#galleryPreview>.slide-element')));
    if(i<5)await page.locator('#galleryNext').click();
  }
  expect(await read(page)).toMatchObject({document:before.document});
  await page.locator('#galleryInsert').click();
  await expect.poll(async()=>(await read(page)).document.slides.length).toBe(7);
  for(let i=0;i<6;i++){
    await slides(page).nth(i+1).click();
    expect(await pixels(canvas(page).locator(':scope > .slide-element'))).toEqual(previews[i]);
  }
  const inserted = await read(page);
  expect(inserted.document.slides[0]).toEqual(before.document.slides[0]);
  return inserted;
}
async function expectVisibleSource(page, sourcePixels, sourceBackground){
  await expect(slides(page)).toHaveCount(1);
  expect(await pixels(canvas(page).locator(':scope > .slide-element'))).toEqual(sourcePixels);
  expect(await canvas(page).evaluate(e=>e.style.background)).toBe(sourceBackground);
}

for(const lang of ['en','he'])for(const palette of ['light','dark'])test('exact native gallery preview single and set, untouched source, one undo '+lang+' '+palette,async({page}, info)=>{
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  const original = sourceFixture(lang,palette);
  await loadFixture(page, original, 2);
  if(lang==='en')await page.locator('#langBtn').click();
  await page.waitForTimeout(500);

  // Exact original lower-format fixture: insertion introduces title flags.
  const lower = await read(page);
  expect(lower.document.schemaVersion).toBe(1);
  const sourcePixels = await pixels(canvas(page).locator(':scope > .slide-element'));
  const sourceBackground = await canvas(page).evaluate(e=>e.style.background);
  await openGallery(page);
  const higher = await insertTalkSetAndCheck(page, lower);
  expect(higher.id).toBe(lower.id);
  expect(higher.document.schemaVersion).toBe(8);
  const warning = [];
  const cancelDowngrade = async dialog => {warning.push({type:dialog.type(),text:dialog.message()});await dialog.dismiss()};
  page.on('dialog', cancelDowngrade);
  await page.locator('#undoBtn').click();
  await expect.poll(()=>warning.length).toBe(1);
  await expectVisibleSource(page, sourcePixels, sourceBackground);
  expect(warning[0].type).toBe('confirm');
  expect(warning[0].text).toMatch(lang==='en'?/title flag[\s\S]*schema 8[\s\S]*Cancel: keep the newer copy[\s\S]*Older copies saved here/:/סימון כותרת[\s\S]*גרסה 8[\s\S]*ביטול: להשאיר[\s\S]*עותקים ישנים יותר שנשמרו כאן/);
  expect((await read(page)).document).toEqual(higher.document);
  expect(await readLower(page,lower.id)).toEqual(lower.document);
  await page.reload();
  await showLayoutPanel(page,'slides');
  await expect(slides(page)).toHaveCount(7);
  expect((await read(page)).document).toEqual(higher.document);
  expect(await readLower(page,lower.id)).toEqual(lower.document);
  expect(warning).toHaveLength(1);
  page.off('dialog',cancelDowngrade);

  // Same fixture except one source title flag so Undo stays in schema 8.
  const sameFormat=sourceFixture(lang,palette);
  sameFormat.schemaVersion=8;
  sameFormat.slides[0].objects[0].isTitle=true;
  await loadFixture(page,sameFormat,3);
  await expect.poll(async()=>(await read(page)).id).not.toBe(lower.id);
  const before=await read(page);
  expect(before.id).not.toBe(lower.id);
  expect(before.document.schemaVersion).toBe(8);
  expect(before.document.slides[0].objects[0].isTitle).toBe(true);
  const unexpected=[];
  page.on('dialog',async dialog=>{unexpected.push(dialog.message());await dialog.dismiss()});
  await openGallery(page);
  await expect(page.locator('#galleryInsert')).toBeDisabled();
  await expect(page.locator('[data-layout]')).toHaveCount(6);
  await expect(page.locator('[data-set]')).toHaveCount(9);
  for(const kind of ['title','body','two','section','statement','blank']){
    const untouched=await read(page);
    await page.locator('[data-layout="'+kind+'"]').click();
    expect(await read(page)).toEqual(untouched);
    const preview=await pixels(page.locator('#galleryPreview>.slide-element'));
    const bg=await page.locator('#galleryPreview').evaluate(e=>e.style.background);
    await page.screenshot({path:info.outputPath('gallery-'+lang+'-'+palette+'-'+kind+'.png')});
    await page.locator('#galleryInsert').click();
    await expect(page.locator('.modal')).toHaveCount(0);
    expect(await pixels(canvas(page).locator(':scope > .slide-element'))).toEqual(preview);
    expect(await canvas(page).evaluate(e=>e.style.background)).toBe(bg);
    expect((await read(page)).document.slides[0]).toEqual(before.document.slides[0]);
    await page.locator('#undoBtn').click();
    await expect.poll(async()=>(await read(page)).document.slides.length).toBe(1);
    expect((await read(page)).document).toEqual(before.document);
    await page.waitForTimeout(500);
    await openGallery(page);
  }
  const inserted=await insertTalkSetAndCheck(page,before);
  await page.locator('#undoBtn').click();
  await expect.poll(async()=>(await read(page)).document.slides.length).toBe(1);
  expect((await read(page)).document).toEqual(before.document);
  await page.locator('#redoBtn').click();
  await expect.poll(async()=>(await read(page)).document).toEqual(inserted.document);
  await page.reload();
  await showLayoutPanel(page,'slides');
  await expect(slides(page)).toHaveCount(7);
  expect((await read(page)).document).toEqual(inserted.document);
  expect(unexpected).toHaveLength(0);
});
for(const lang of['en','he'])test('narrow gallery cancel and keyboard preserves source '+lang,async({page}, info)=>{await page.setViewportSize({width:390,height:780});await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');if(lang==='en')await page.locator('#langBtn').click();await page.waitForTimeout(500);const before=await read(page);await openGallery(page);await page.locator('[data-layout="two"]').click();await page.locator('#galleryInsert').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('gallery-narrow-'+lang+'.png')});const box=await page.locator('.layout-gallery').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);await page.keyboard.press('Escape');await expect(page.locator('.modal')).toHaveCount(0);await expect(page.locator('#layoutBtn')).toBeFocused();expect(await read(page)).toEqual(before)});
