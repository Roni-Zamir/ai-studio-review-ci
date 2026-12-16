const {test, expect} = require('@playwright/test');

const fixture = {
  schemaVersion:1, title:'Flush deck', locale:'he-IL',
  slides:[{title:'שקופית', background:'#FFFFFF', objects:[
    {type:'text',x:120,y:160,w:560,h:120,text:'כותרת מקורית',fontSize:44,color:'#111D33',dir:'rtl',align:'right'},
  ]}]
};
const PREFIX = 'ai-studio:unsaved-edit:v7:';
const title = page => page.locator('#slideCanvas > .slide-element');

// The starter deck (8 elements) is on screen until the library finishes loading, so wait for the one-element deck first.
async function shown(page, text) {
  await expect(title(page)).toHaveCount(1);
  await expect(title(page)).toContainText(text);
}
async function openDeck(page) {
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({name:'flush.aistudio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await expect(title(page)).toHaveCount(1);
  await shown(page, 'כותרת מקורית');
  await page.waitForTimeout(1000); // the imported deck itself is saved before the test edits
}
async function editTitle(page, text) {
  const box = await title(page).boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  const editor = page.locator('.inline-editor');
  await expect(editor).toBeVisible();
  await editor.press('Control+A'); await page.keyboard.type(text);
  await editor.blur();
  await expect(title(page)).toContainText(text);
}
// All backup slots currently in this browser profile, as parsed objects; null when there are none.
const slotOf = page => page.evaluate(prefix => {
  const found = Object.keys(localStorage).filter(k => k.startsWith(prefix)).map(k => JSON.parse(localStorage.getItem(k)));
  return found.length ? found : null;
}, PREFIX);
const forge = (page, slot) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [PREFIX + slot.page, JSON.stringify(slot)]);

test('an edit survives a reload that happens right after it, without waiting for the autosave debounce', async ({page}) => {
  await openDeck(page);
  await editTitle(page, 'נשמר מיד');
  await page.reload();
  await shown(page, 'נשמר מיד');
  await expect.poll(() => slotOf(page)).toBeNull();
});

test('a browser clock set back a day does not change what is restored', async ({page}) => {
  await page.addInitScript(() => { const real = Date.now; Date.now = () => real() - 86400000; });
  await openDeck(page);
  await editTitle(page, 'שעון אחורה');
  await page.reload();
  await shown(page, 'שעון אחורה');
});

test('a slot based on an older saved version never overwrites the newer saved project: both are kept', async ({page}) => {
  await openDeck(page);
  const projectId = await page.evaluate(() => localStorage.getItem('ai-studio:active-project:v1'));
  await editTitle(page, 'גרסה שמורה חדשה');
  await page.waitForTimeout(1000);
  const forged = {id: projectId, baseline: '2000-01-01T00:00:00.000Z', seq: 1, page: 'oldtab01',
    document: {...fixture, title: 'Flush deck', slides: [{...fixture.slides[0], objects: [{...fixture.slides[0].objects[0], text: 'עריכה ישנה'}]}]}};
  await forge(page, forged);
  await page.reload();
  await expect(page.locator('#projectsBtn')).toContainText('(3)');
  const texts = await page.evaluate(async () => {
    const all = await window.AIStudioProjects.list();
    return all.map(e => ({title: e.title, text: JSON.stringify(e.document?.slides?.[0]?.objects?.[0]?.text ?? '')}));
  });
  const saved = await page.evaluate(id => window.AIStudioProjects.load(id).then(e => e.document.slides[0].objects[0].text), projectId);
  expect(saved).toBe('גרסה שמורה חדשה');
  const copy = await page.evaluate(() => window.AIStudioProjects.list().then(all => all.length));
  expect(copy).toBe(3);
  expect(JSON.stringify(texts)).toContain('unsaved recovery');
  expect(await slotOf(page)).toBeNull();
});

test('a slot of a removed project is deleted at startup and project removal clears its slot', async ({page}) => {
  await openDeck(page);
  const forged = {id: 'removed-project', baseline: '2000-01-01T00:00:00.000Z', seq: 1, page: 'oldtab02', document: fixture};
  await forge(page, forged);
  await page.reload();
  await shown(page, 'כותרת מקורית');
  expect(await slotOf(page)).toBeNull();
  const projectId = await page.evaluate(() => localStorage.getItem('ai-studio:active-project:v1'));
  await forge(page, {...forged, id: projectId});
  await page.evaluate(id => window.AIStudioProjects.remove(id), projectId);
  expect(await slotOf(page)).toBeNull();
});

test('when the browser refuses the instant backup the page says so, and the normal save still lands', async ({page}) => {
  await openDeck(page);
  await page.evaluate(k => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (String(key).startsWith(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, value); }; }, PREFIX);
  await editTitle(page, 'בלי גיבוי מיידי');
  await expect(page.locator('#workspaceLabel')).toContainText(/גיבוי מיידי לא זמין|instant backup unavailable/);
  await page.waitForTimeout(1000);
  await page.reload();
  await shown(page, 'בלי גיבוי מיידי');
});

test('when the IndexedDB save fails the page reports it, the edit stays in the slot and is restored later', async ({page}) => {
  await openDeck(page);
  await page.evaluate(() => { window.__realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('disk full', 'QuotaExceededError'); }; });
  await editTitle(page, 'שמירה נכשלה');
  await expect(page.locator('#toast, .toast').first()).toContainText(/השמירה המקומית נכשלה|Local saving failed/);
  expect(await slotOf(page)).not.toBeNull();
  await page.reload();
  await shown(page, 'שמירה נכשלה');
  expect(await slotOf(page)).toBeNull();
});

// ---- two tabs in one browser profile (shared localStorage and IndexedDB) ----
async function twoTabs(browser, { failInA }) {
  const ctx = await browser.newContext();
  const A = await ctx.newPage();
  await openDeck(A);
  const B = await ctx.newPage();
  await B.goto('/');
  await shown(B, 'כותרת מקורית');
  if (failInA) await A.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('disk full', 'QuotaExceededError'); }; });
  return { ctx, A, B };
}
const savedTexts = page => page.evaluate(() => window.AIStudioProjects.list().then(l => Promise.all(l.map(e => window.AIStudioProjects.load(e.id)))).then(es => es.map(e => JSON.stringify(e.document))));
const failToast = page => expect(page.locator('#toast, .toast').first()).toContainText(/השמירה המקומית נכשלה|Local saving failed/);

test("two tabs, same project: tab A's failed save and tab B's later edit and save keep both edits", async ({browser}) => {
  const {ctx, A, B} = await twoTabs(browser, {failInA: true});
  await editTitle(A, 'TAB-A-EDIT');
  await failToast(A);
  await editTitle(B, 'TAB-B-EDIT');
  await B.waitForTimeout(1000); // B's own save lands and clears only B's slot
  const slots = await slotOf(B);
  expect(slots).toHaveLength(1);
  expect(JSON.stringify(slots[0].document)).toContain('TAB-A-EDIT');
  await B.reload(); // A is still open and holds its slot: B must not take it
  await shown(B, 'TAB-B-EDIT');
  expect(await slotOf(B)).toHaveLength(1);
  await A.close(); // A is gone with its edit unsaved: the next open recovers it without touching B's saved version
  await B.reload();
  await shown(B, 'TAB-B-EDIT');
  const texts = (await savedTexts(B)).join('|');
  expect(texts).toContain('TAB-A-EDIT');
  expect(texts).toContain('TAB-B-EDIT');
  expect(await slotOf(B)).toBeNull();
  await ctx.close();
});

test("two tabs, different projects: tab B working on another project never clears tab A's pending edit", async ({browser}) => {
  const {ctx, A, B} = await twoTabs(browser, {failInA: true});
  await B.locator('#newDeckBtn').click();
  await expect(B.locator('#projectsBtn')).toContainText('(3)');
  await editTitle(A, 'TAB-A-EDIT');
  await failToast(A);
  const aSlot = (await slotOf(B)).find(x => JSON.stringify(x.document).includes('TAB-A-EDIT'));
  expect(aSlot).toBeTruthy();
  await B.locator('#slideCanvas > .slide-element').first().dblclick();
  const editor = B.locator('.inline-editor');
  await expect(editor).toBeVisible();
  await editor.press('Control+A'); await B.keyboard.type('TAB-B-OTHER-PROJECT');
  await editor.blur();
  await B.waitForTimeout(1000);
  const after = await slotOf(B);
  expect(after.some(x => x.id === aSlot.id && JSON.stringify(x.document).includes('TAB-A-EDIT'))).toBe(true);
  await A.close();
  await B.reload();
  await B.waitForTimeout(1000);
  const texts = (await savedTexts(B)).join('|');
  expect(texts).toContain('TAB-A-EDIT');
  expect(texts).toContain('TAB-B-OTHER-PROJECT');
  expect(await slotOf(B)).toBeNull();
  await ctx.close();
});

test('unload with a failed save in one tab: the edit is recovered on the next open even while another tab is saving', async ({browser}) => {
  const {ctx, A, B} = await twoTabs(browser, {failInA: true});
  await editTitle(A, 'TAB-A-UNLOAD');
  await failToast(A);
  await A.close({runBeforeUnload: true});
  await editTitle(B, 'TAB-B-SAVED');
  await B.waitForTimeout(1000);
  await B.reload();
  await shown(B, 'TAB-B-SAVED');
  const texts = (await savedTexts(B)).join('|');
  expect(texts).toContain('TAB-A-UNLOAD');
  expect(texts).toContain('TAB-B-SAVED');
  await ctx.close();
});
