// First-run welcome: shown once, only when this start created the library's sample deck itself.
const { test, expect } = require('@playwright/test');

const strip = page => page.locator('#welcomeStrip');
const ready = async page => { await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText('(1)'); };
const reopen2 = async (page, n) => { await page.reload(); await expect(page.locator('#projectsBtn')).toContainText('(' + n + ')'); };
const reopen = async page => { await page.reload(); await expect(page.locator('#projectsBtn')).toContainText('(1)'); };
const importDeck = (page, deck) => page.locator('#importFile').setInputFiles({ name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck)) });
const deck = title => ({ schemaVersion: 1, title, locale: 'en-US', slides: [{ id: 's', title: 'S', background: '#FFFFFF',
  objects: [{ type: 'text', id: 't', text: 'Body ' + title, x: 100, y: 100, w: 400, h: 100, fontSize: 40, color: '#111111' }] }] });

test('fresh library: strip shows create, improve, paste and sample, in Hebrew and English', async ({ page }) => {
  await ready(page);
  await expect(strip(page)).toBeVisible();
  await expect(strip(page)).toContainText('חדש כאן');
  await expect(strip(page)).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#welcomeCreate')).toBeVisible();
  await expect(page.locator('#welcomeImprove')).toBeVisible();
  await expect(page.locator('#welcomePaste')).toBeVisible();
  await expect(page.locator('#welcomeDismiss')).toBeVisible();
  // Switching language rebuilds it in English instead of dropping it or leaving Hebrew.
  await page.locator('#langBtn').click();
  await expect(strip(page)).toContainText('New here?');
  await expect(strip(page)).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#welcomeCreate')).toHaveText('Create a deck with AI');
  // The sample and the expert controls stay reachable (nothing modal).
  await expect(page.locator('#exportBtn')).toBeEnabled();
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
});

test('create, improve and paste open the right dialog and the hint stays through open and cancel', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomeCreate').click();
  await expect(page.locator('#guideGoal')).toHaveValue('create');
  await page.locator('.modal-close').click();
  await expect(strip(page)).toBeVisible();
  await page.locator('#welcomeImprove').click();
  await expect(page.locator('#guideGoal')).toHaveValue('improve');
  await page.locator('.modal-close').click();
  await expect(strip(page)).toBeVisible();
  await page.locator('#welcomePaste').click();
  await expect(page.locator('.modal textarea')).toBeVisible();
  await expect(page.locator('.modal h2')).not.toContainText('GPT');
  await page.locator('.modal-close').click();
  await expect(strip(page)).toBeVisible();
  // Ordinary selection on the canvas and a no-op title input are not project actions.
  await page.locator('#slideCanvas .slide-element').first().click();
  await expect(strip(page)).toBeVisible();
  const same = await page.locator('#deckTitle').inputValue();
  await page.locator('#deckTitle').fill(same);
  await expect(strip(page)).toBeVisible();
  // The language switch keeps it too.
  await page.locator('#langBtn').click();
  await expect(strip(page)).toContainText('New here?');
  await page.locator('#langBtn').click();
  await expect(strip(page)).toBeVisible();
});

test('a real project action hides the hint: import creates a project, or editing the deck title', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomePaste').click();
  await page.locator('.modal textarea').fill(JSON.stringify(deck('Pasted AI deck')));
  await page.locator('.modal-primary').click();
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await expect(strip(page)).toHaveCount(0);
  const q = await (await page.context().browser().newContext()).newPage();
  await q.goto('/');
  await expect(q.locator('#projectsBtn')).toContainText('(1)');
  await expect(q.locator('#welcomeStrip')).toBeVisible();
  await q.locator('#deckTitle').fill('My own title');
  await expect(q.locator('#welcomeStrip')).toHaveCount(0);
  await q.context().close();
});

test('a new profile still shows the hint once, then a second page does not', async ({ page }) => {
  await ready(page);
  await expect(strip(page)).toBeVisible();
  const p2 = await page.context().newPage();
  await p2.goto('/');
  await expect(p2.locator('#projectsBtn')).toContainText('(1)');
  await expect(p2.locator('#welcomeStrip')).toHaveCount(0); // flag set and a project exists
  await p2.close();
});

test('dismiss hides it and a refresh does not bring it back', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomeDismiss').click();
  await expect(strip(page)).toHaveCount(0);
  await reopen(page);
  await expect(strip(page)).toHaveCount(0);
});

test('refresh without acting: the project exists now, so it does not return', async ({ page }) => {
  await ready(page);
  await expect(strip(page)).toBeVisible();
  await reopen(page);
  await expect(strip(page)).toHaveCount(0);
});

test('returning user with a project never sees it even when the flag is missing', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomeDismiss').click();
  await page.evaluate(() => localStorage.removeItem('ai-studio-welcome-seen'));
  await reopen(page);
  await expect(strip(page)).toHaveCount(0);
});

test('a project imported from JSON is not treated as fresh when the flag is cleared', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomeDismiss').click();
  await importDeck(page, deck('Imported'));
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await page.evaluate(() => localStorage.removeItem('ai-studio-welcome-seen'));
  await reopen2(page, 2);
  await expect(strip(page)).toHaveCount(0);
});

test('an edited built-in sample is not treated as fresh when the flag is cleared', async ({ page }) => {
  await ready(page);
  await page.locator('#welcomeDismiss').click();
  await page.locator('#deckTitle').fill('Edited sample');
  await page.locator('#deckTitle').blur();
  await expect.poll(() => page.evaluate(async () => (await AIStudioProjects.list()).some(p => p.title === 'Edited sample'))).toBe(true);
  await page.evaluate(() => localStorage.removeItem('ai-studio-welcome-seen'));
  await page.reload();
  await expect(page.locator('#deckTitle')).toHaveValue('Edited sample');
  await expect(strip(page)).toHaveCount(0);
});

test('a real backup file restored into a new profile is not treated as fresh', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await expect(a.locator('#projectsBtn')).toContainText('(1)');
  const [dl] = await Promise.all([a.waitForEvent('download'), a.locator('#saveBtn').click()]);
  const path = await dl.path();
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  await b.goto('/');
  await expect(b.locator('#projectsBtn')).toContainText('(1)');
  await b.locator('#welcomeDismiss').click();
  await b.locator('#importFile').setInputFiles(path);
  await expect(b.locator('#projectsBtn')).toContainText('(2)');
  await b.evaluate(() => localStorage.removeItem('ai-studio-welcome-seen'));
  await b.reload();
  await expect(b.locator('#projectsBtn')).toContainText('(2)');
  await expect(b.locator('#welcomeStrip')).toHaveCount(0);
  await ctxB.close();
});

test('storage that cannot write or read the flag skips the strip and the app works', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem; const get = Storage.prototype.getItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'ai-studio-welcome-seen') throw new Error('denied'); return set.call(this, k, v); };
    Storage.prototype.getItem = function (k) { if (k === 'ai-studio-welcome-seen') throw new Error('denied'); return get.call(this, k); };
  });
  await ready(page);
  await expect(strip(page)).toHaveCount(0);
  await expect(page.locator('#exportBtn')).toBeEnabled();
});

test('flag already set: the strip is not shown on a fresh library', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ai-studio-welcome-seen', '1'));
  await ready(page);
  await expect(strip(page)).toHaveCount(0);
});

test('guide target note sits beside the selector and stays above the fold at 1280x720', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  await page.locator('#guideBtn').click();
  await page.locator('#guidePlatform').selectOption('google-slides');
  const note = page.locator('#guideTargetNote');
  await expect(note).toContainText('לא אימתנו');
  const box = await note.boundingBox();
  const modal = await page.locator('.modal').boundingBox();
  expect(box.y + box.height).toBeLessThan(modal.y + modal.height);
  await expect(page.locator('#guideCopy')).toBeInViewport();
});

test('a pending unsaved-edit slot suppresses the welcome strip (does not assert recovered content)', async ({ browser }) => {
  // Page A: dirty edit whose autosave never completes, leaving a pending unsaved-edit slot.
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await a.goto('/');
  await expect(a.locator('#projectsBtn')).toContainText('(1)');
  await a.evaluate(() => {
    AIStudioProjects.save = () => { window.started = true; return new Promise(() => {}); };
  });
  await a.locator('#deckTitle').fill('Unsaved recovery title');
  await a.locator('#deckTitle').blur();
  await a.waitForFunction(() => window.started);
  await a.waitForFunction(() => AIStudioProjects.listPending(localStorage).some(x => x.slot));
  const pending = await a.evaluate(() => {
    const { prefix, page } = AIStudioProjects.listPending(localStorage).find(x => x.slot);
    return { key: prefix + page, raw: localStorage.getItem(prefix + page) };
  });
  await ctxA.close();
  // Page B: a brand new browser profile (empty library) that carries only that pending slot, with the writer page gone.
  const ctxB = await browser.newContext();
  await ctxB.addInitScript(({ key, raw }) => { if (!localStorage.getItem('seeded-once')) { localStorage.setItem(key, raw); localStorage.setItem('seeded-once', '1'); } }, pending);
  const b = await ctxB.newPage();
  await b.goto('/');
  await expect(b.locator('#projectsBtn')).toContainText(/\(\d+\)/);
  await b.waitForTimeout(800);
  expect(await b.locator('#welcomeStrip').count()).toBe(0);
  expect(await b.evaluate(() => localStorage.getItem('ai-studio-welcome-seen'))).toBeNull();
  await ctxB.close();
});

for (const lang of ['en', 'he']) {
  test(`${lang}: Guided start at 1280x720 keeps three actions fully inside the modal, hit-testable, focusable and clickable for every goal and target`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await ready(page);
    if (lang === 'en') await page.locator('#langBtn').click();
    await page.locator('#welcomeCreate').click();
    for (const goal of ['create', 'improve']) {
      await page.locator('#guideGoal').selectOption(goal);
      for (const target of ['powerpoint', 'google-slides', 'canva', 'studio']) {
        await page.locator('#guidePlatform').selectOption(target);
        await expect(page.locator('#guideTargetNote')).toBeVisible();
        for (const id of ['#guideCopy', '#guideImport', '#guideQuality']) {
          const label = `${goal}/${target}/${id}`;
          await page.locator(id).focus();
          await expect(page.locator(id), label).toBeFocused();
          const m = await page.locator(id).evaluate(el => {
            const r = el.getBoundingClientRect(), md = el.closest('.modal').getBoundingClientRect();
            const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
            const hitBottom = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 2);
            return { top: r.top, bottom: r.bottom, mTop: md.top, mBottom: md.bottom, left: r.left, right: r.right, mLeft: md.left, mRight: md.right, vh: innerHeight, hit: hit === el || el.contains(hit), hitBottom: hitBottom === el || el.contains(hitBottom) };
          });
          // 5px = the 3px focus outline plus its 2px offset, so the ring is not cut either.
          expect(m.bottom + 5, label + ' bottom + focus ring inside modal').toBeLessThanOrEqual(m.mBottom);
          expect(m.top, label).toBeGreaterThanOrEqual(m.mTop);
          expect(m.bottom, label).toBeLessThanOrEqual(m.vh);
          expect(m.left, label).toBeGreaterThanOrEqual(m.mLeft);
          expect(m.right, label).toBeLessThanOrEqual(m.mRight);
          expect(m.hit, label + ' centre hit').toBe(true);
          expect(m.hitBottom, label + ' bottom edge hit').toBe(true);
        }
      }
    }
    await page.locator('#guideGoal').selectOption('create');
    await page.locator('#guideCopy').click();
    await page.locator('#guideImport').click();
    await expect(page.locator('.modal textarea')).toBeVisible();
  });
}

test('UI language persists across reload as a preference, and unreadable storage falls back to Hebrew', async ({ page, browser }) => {
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await page.locator('#langBtn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await reopen(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#projectsBtn')).toContainText('Project library');
  await page.locator('#langBtn').click();
  await reopen(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  // A junk stored value is ignored.
  await page.evaluate(() => localStorage.setItem('ai-studio-ui-lang', 'xx'));
  await reopen(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  // Storage that throws on read or write: the app opens in Hebrew, the switch still works for the session.
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  await q.addInitScript(() => {
    const set = Storage.prototype.setItem; const get = Storage.prototype.getItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'ai-studio-ui-lang') throw new Error('denied'); return set.call(this, k, v); };
    Storage.prototype.getItem = function (k) { if (k === 'ai-studio-ui-lang') throw new Error('denied'); return get.call(this, k); };
  });
  await q.goto('/');
  await expect(q.locator('#projectsBtn')).toContainText('(1)');
  await expect(q.locator('html')).toHaveAttribute('lang', 'he');
  await q.locator('#langBtn').click();
  await expect(q.locator('html')).toHaveAttribute('lang', 'en');
  await ctx.close();
});
