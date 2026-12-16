// Present advances slides by themselves when slide.advanceMs is set. Timing-based: generous polls around 1 s timers.
const { test, expect } = require('@playwright/test');
const { selectFirstCanvasSlide } = require('./visible-editor-route.cjs');
const box = (id, extra) => Object.assign({ id, type: 'shape', shape: 'rect', x: 50, y: 100, w: 120, h: 80, color: '#336699' }, extra || {});
async function present(page, slides, title) {
  await page.goto('/');
  await page.waitForSelector('#importFile', { state: 'attached' });
  const d = { schemaVersion: 8, title, locale: 'en-US', slides };
  await page.setInputFiles('#importFile', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await page.waitForFunction((t) => document.querySelector('#deckTitle').value === t, title);
  await selectFirstCanvasSlide(page, slides[0].title);
  await page.click('#presentBtn');
  return page.locator('#presentOverlay [aria-live="polite"]').first();
}
const S = (id, adv, extra) => Object.assign({ id, title: id, background: '#fff', objects: [box(id + 'o')] }, adv ? { advanceMs: adv } : {}, extra || {});
test('slides advance by themselves, then stop on the last slide (no loop)', async ({ page }) => {
  const c = await present(page, [S('a', 1000), S('b', 1000), S('c', 1000)], 'Adv chain');
  await expect(c).toHaveText(/1.*3/);
  await expect(c).toHaveText(/2.*3/, { timeout: 4000 });
  await expect(c).toHaveText(/3.*3/, { timeout: 4000 });
  await page.waitForTimeout(2500);
  await expect(c).toHaveText(/3.*3/);
});
test('a slide without advanceMs stays until the presenter moves', async ({ page }) => {
  const c = await present(page, [S('a'), S('b', 1000)], 'Adv manual');
  await page.waitForTimeout(2500);
  await expect(c).toHaveText(/1.*2/);
});
test('an unrevealed click step holds the advance; once revealed the slide advances', async ({ page }) => {
  const click = { kind: 'fade', delayMs: 0, durMs: 100, start: 'click' };
  const c = await present(page, [S('a', 1000, { objects: [box('x', { enter: click })] }), S('b')], 'Adv click');
  await page.waitForTimeout(2500);
  await expect(c).toHaveText(/1.*2/);
  await page.keyboard.press('Space'); // reveal the click step
  await expect(c).toHaveText(/2.*2/, { timeout: 5000 });
});
test('open notes pause the countdown; closing them resumes it', async ({ page }) => {
  const c = await present(page, [S('a', 1000, { notes: 'N1' }), S('b')], 'Adv notes');
  await page.keyboard.press('n');
  await page.waitForTimeout(2500);
  await expect(c).toHaveText(/1.*2/);
  await page.keyboard.press('n');
  await expect(c).toHaveText(/2.*2/, { timeout: 5000 });
});
