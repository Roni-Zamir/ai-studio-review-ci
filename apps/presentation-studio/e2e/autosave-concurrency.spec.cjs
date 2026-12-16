const {test, expect} = require('@playwright/test');
const fixture = {
  schemaVersion:1, title:'Probe deck', locale:'he-IL',
  slides:[{title:'שקופית', background:'#FFFFFF', objects:[
    {type:'text',x:120,y:160,w:560,h:120,text:'כותרת מקורית',fontSize:44,color:'#111D33',dir:'rtl',align:'right'},
  ]}]
};
const PREFIX = 'ai-studio:unsaved-edit:v7:';
const title = page => page.locator('#slideCanvas > .slide-element');
async function shown(page, text) { await expect(title(page)).toHaveCount(1); await expect(title(page)).toContainText(text); }
async function openDeck(page) {
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({name:'probe.aistudio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await expect(title(page)).toHaveCount(1);
  await shown(page, 'כותרת מקורית');
  await page.waitForTimeout(1000);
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
const slotOf = page => page.evaluate(prefix => {
  const found = Object.keys(localStorage).filter(k => k.startsWith(prefix)).map(k => JSON.parse(localStorage.getItem(k)));
  return found.length ? found : null;
}, PREFIX);
const forge = (page, slot) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [PREFIX + slot.page, JSON.stringify(slot)]);
const projectCount = page => page.evaluate(() => window.AIStudioProjects.list().then(l => l.length));

test('two fresh tabs recovering the same conflicted dead slot create exactly one recovery project', async ({browser}) => {
  const ctx = await browser.newContext();
  // Two-page barrier right before recovery runs, so both tabs read the dead slot before either clears it.
  await ctx.addInitScript(() => {
    const arm = () => {
      if (!window.AIStudioProjects || window.AIStudioProjects.__probeArmed) return;
      window.AIStudioProjects.__probeArmed = true;
      const real = window.AIStudioProjects.migrateLegacy;
      window.AIStudioProjects.migrateLegacy = async (storage) => {
        if (localStorage.getItem('probe:arm') === '1') {
          // Wall-clock barrier: first arriver sets the release time; both spin (timer throttling cannot skew it).
          if (!localStorage.getItem('probe:go')) localStorage.setItem('probe:go', String(Date.now() + 700));
          const go = +localStorage.getItem('probe:go');
          while (Date.now() < go) { /* deliberate sync spin */ }
        }
        return real(storage);
      };
    };
    const t = setInterval(() => { if (window.AIStudioProjects) { arm(); clearInterval(t); } }, 10);
  });
  const setup = await ctx.newPage();
  await openDeck(setup);
  const projectId = await setup.evaluate(() => localStorage.getItem('ai-studio:active-project:v1'));
  await forge(setup, {id: projectId, baseline: '2000-01-01T00:00:00.000Z', seq: 1, page: 'deadtab1',
    document: {...fixture, slides: [{...fixture.slides[0], objects: [{...fixture.slides[0].objects[0], text: 'עריכה מתה'}]}]}});
  await setup.evaluate(() => localStorage.setItem('probe:arm', '1'));
  await setup.close();
  const B = await ctx.newPage();
  const C = await ctx.newPage();
  await Promise.all([B.goto('/'), C.goto('/')]);
  await B.waitForTimeout(5000);
  const count = await projectCount(B);
  const titles = await B.evaluate(() => window.AIStudioProjects.list().then(l => l.map(e => e.title)));
  const recoveryCopies = titles.filter(t => t.includes('unsaved recovery')).length;
  expect(recoveryCopies).toBe(1);
  expect(count).toBe(3); // starter deck, the imported project, one recovery copy
  expect(await slotOf(B)).toBeNull();
  await ctx.close();
});

test("without Web Locks a starting tab leaves every foreign backup in place and says so", async ({browser}) => {
  const ctx = await browser.newContext();
  const A = await ctx.newPage();
  // Disable Web Locks on tab B only. Schema 7 saves require Web Locks, so a locks-free tab A
  // can no longer flush/import at all and the test never reached the behavior it pins. The pinned behavior is the
  // STARTING tab without Web Locks (resolvePending locksSupported=false -> 'unsupported'), so only B needs it.
  await openDeck(A);
  await A.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('disk full', 'QuotaExceededError'); }; });
  await editTitle(A, 'A-LIVE-UNSAVED');
  await expect.poll(async () => (await slotOf(A))?.length).toBe(1);
  const B = await ctx.newPage();
  await B.addInitScript(() => { Object.defineProperty(window.navigator, 'locks', { get: () => undefined }); });
  await B.goto('/');
  await expect(title(B)).toHaveCount(1);
  await expect(B.locator('#toast, .toast').first()).toContainText(/לא מאפשר לשחזר|cannot recover them automatically/);
  await expect(title(B)).not.toContainText('A-LIVE-UNSAVED');
  expect((await slotOf(A))).toHaveLength(1); // A's backup is untouched
  expect(JSON.stringify((await slotOf(A))[0].document)).toContain('A-LIVE-UNSAVED');
  await ctx.close();
});

test('both tabs without locks: the writer tab still leaves its unsaved-edit slot and the other tab keeps the foreign backup', async ({browser}) => {
  const ctx = await browser.newContext();
  // Seed the project with locks available; every tab below runs without Web Locks.
  const seed = await ctx.newPage(); await openDeck(seed); await seed.close();
  await ctx.addInitScript(() => { Object.defineProperty(window.navigator, 'locks', { get: () => undefined }); });
  const A = await ctx.newPage(); await A.goto('/');
  await shown(A, 'כותרת מקורית');
  // A edits: persistCurrentProject marks the slot inflight BEFORE the save, and the lockless save
  // (project-store save() throws schema7-lock-unavailable for any schema) fails, so the slot stays.
  await editTitle(A, 'A-NO-LOCKS-EDIT');
  await expect.poll(async () => (await slotOf(A))?.length).toBe(1);
  const B = await ctx.newPage(); await B.goto('/');
  await expect(title(B)).toHaveCount(1);
  await expect(B.locator('#toast, .toast').first()).toContainText(/לא מאפשר לשחזר|cannot recover them automatically/);
  await shown(B, 'כותרת מקורית');
  expect(JSON.stringify(await slotOf(B))).toContain('A-NO-LOCKS-EDIT'); // the foreign backup is left in place
  const foreign = JSON.stringify((await slotOf(B))[0]);
  await editTitle(B, 'B-NO-LOCKS-EDIT');
  await expect.poll(async () => (await slotOf(B))?.length).toBe(2);      // B's own slot is separate
  expect(JSON.stringify((await slotOf(B)).find(s => JSON.stringify(s).includes('A-NO-LOCKS-EDIT')))).toBe(foreign);
  await ctx.close();
});

test('a project deleted in tab B is not recreated by the stale tab autosave, and tab A says so', async ({browser}) => {
  const ctx = await browser.newContext();
  const A = await ctx.newPage();
  await openDeck(A);
  const projectId = await A.evaluate(() => localStorage.getItem('ai-studio:active-project:v1'));
  await A.evaluate(() => { window.__realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('disk full', 'QuotaExceededError'); }; });
  await editTitle(A, 'A-PENDING-EDIT');
  await expect.poll(async () => (await slotOf(A))?.length).toBe(1);
  const B = await ctx.newPage();
  await B.goto('/');
  await shown(B, 'כותרת מקורית');
  await B.evaluate(id => window.AIStudioProjects.remove(id), projectId);
  await expect.poll(async () => await slotOf(B)).toBeNull(); // the deleted project's backup is removed in every tab
  const countAfterDelete = await projectCount(B);
  await A.evaluate(() => { IDBObjectStore.prototype.put = window.__realPut; });
  await editTitle(A, 'A-AFTER-DELETE');
  await expect(A.locator('#workspaceLabel')).toContainText(/נמחק בלשונית אחרת|deleted in another tab/);
  await A.waitForTimeout(1200);
  expect(await projectCount(B)).toBe(countAfterDelete); // not resurrected
  expect(await slotOf(B)).toBeNull(); // and no content of the deleted project is retained
  expect(countAfterDelete).toBe(1);
  await ctx.close();
});

test('deleting is refused, and the project kept, when the browser cannot store the deletion marker; the stale tab then saves normally', async ({browser}) => {
  const ctx = await browser.newContext();
  const A = await ctx.newPage();
  await openDeck(A);
  const projectId = await A.evaluate(() => localStorage.getItem('ai-studio:active-project:v1'));
  const B = await ctx.newPage();
  await B.goto('/');
  await shown(B, 'כותרת מקורית');
  await B.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (String(key).startsWith('ai-studio:deleted-project:')) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, value); }; });
  const outcome = await B.evaluate(id => window.AIStudioProjects.remove(id).then(() => 'deleted', e => e.code), projectId);
  expect(outcome).toBe('delete-guard-failed');
  expect(await projectCount(B)).toBe(2); // starter deck and the project are both still there
  await editTitle(A, 'A-SAVES-AFTER-REFUSED-DELETE');
  await A.waitForTimeout(1200);
  await B.reload();
  const texts = (await B.evaluate(() => window.AIStudioProjects.list().then(l => Promise.all(l.map(e => window.AIStudioProjects.load(e.id)))).then(es => es.map(e => JSON.stringify(e.document))))).join('|');
  expect(texts).toContain('A-SAVES-AFTER-REFUSED-DELETE');
  expect(await projectCount(B)).toBe(2);
  await ctx.close();
});
