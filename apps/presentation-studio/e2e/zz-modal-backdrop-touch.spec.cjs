'use strict';
// Touch qualification for the generic modal backdrop: tap, drag, cancel. Real CDP Input.dispatchTouchEvent on a hasTouch mobile context, synthetic deck.
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
const deck = () => ({ schemaVersion: 6, title: 'TouchProbe', locale: 'en-US', slides: [ { id: 's0', title: 'One', background: '#ffffff', objects: [] } ] });
async function boot(page, lang) {
  await page.addInitScript(l => localStorage.setItem('ai-studio-ui-lang', l), lang);
  await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText(/\(\d+\)/);
  await page.locator('#importFile').setInputFiles({ name: 'd.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck())) });
  await expect(page.locator('#slideList .slide-item')).toHaveCount(1); await page.waitForTimeout(700);
  await page.evaluate(() => { window.__hits = []; for (const t of ['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchend']) document.addEventListener(t, e => { const x = e.target.closest && e.target.closest('button,input,select,textarea'); if (x && !e.target.closest('#modalRoot')) window.__hits.push(t + ':' + (x.id || x.className || x.tagName)); }, true); });
  await page.locator('#projectsBtn').tap(); await expect(page.locator('#modalRoot .modal')).toBeVisible(); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__hits.length = 0; });
}
const geo = page => page.evaluate(() => { const m = document.querySelector('#modalRoot .modal').getBoundingClientRect();
  const over = [...document.querySelectorAll('button,input,select')].find(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('#modalRoot')) return false; const x = r.left + r.width / 2, y = r.top + r.height / 2; return x > 0 && y > 0 && x < innerWidth && y < innerHeight && (y < m.top || y > m.bottom || x < m.left || x > m.right); });
  const r = over && over.getBoundingClientRect(); return { over: over ? (over.id || over.className) : null, ox: r && r.left + r.width / 2, oy: r && r.top + r.height / 2, ix: m.left + 30, iy: m.top + 50, ex: 4, ey: m.top + 50 }; });
const touch = async (cdp, type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
for (const lang of ['en', 'he']) {
  test(`tap on backdrop over a control closes once, nothing beneath receives events, focus returns [${lang}/touch]`, async ({ page }) => {
    await boot(page, lang); const g = await geo(page); test.skip(!g.over, 'no visible outside control');
    const cdp = await page.context().newCDPSession(page);
    const lang0 = await page.evaluate(() => document.documentElement.lang);
    await touch(cdp, 'touchStart', g.ox, g.oy); await touch(cdp, 'touchEnd'); await page.waitForTimeout(600);
    console.log('TOUCH lang', lang0, '->', await page.evaluate(() => document.documentElement.lang));
    expect(await page.evaluate(() => document.documentElement.lang), 'the control beneath was operated (language toggled)').toBe(lang0);
    const hits = await page.evaluate(() => window.__hits);
    console.log('TOUCH tap', lang, g.over, JSON.stringify(hits), 'active', await page.evaluate(() => document.activeElement.id));
    await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
    expect(hits.filter(h => !h.startsWith('touchstart') && !h.startsWith('touchend') && !h.startsWith('pointer')), 'compat mouse/click reached the control beneath').toEqual([]);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('projectsBtn');
  });
  test(`touch drag from inside the dialog to the backdrop does not close it [${lang}/touch]`, async ({ page }) => {
    await boot(page, lang); const g = await geo(page); const cdp = await page.context().newCDPSession(page);
    await touch(cdp, 'touchStart', g.ix, g.iy); await touch(cdp, 'touchMove', (g.ix + g.ex) / 2, g.iy); await touch(cdp, 'touchMove', g.ex, g.ey); await touch(cdp, 'touchEnd'); await page.waitForTimeout(500);
    await expect(page.locator('#modalRoot .modal')).toHaveCount(1);
  });
  test(`cancelled touch on the backdrop (pointercancel) does not close it and nothing beneath is operated [${lang}/touch]`, async ({ page }) => {
    await boot(page, lang); const g = await geo(page); test.skip(!g.over, 'no visible outside control'); const cdp = await page.context().newCDPSession(page);
    await touch(cdp, 'touchStart', g.ox, g.oy); await touch(cdp, 'touchCancel'); await page.waitForTimeout(500);
    const hits = await page.evaluate(() => window.__hits);
    console.log('TOUCH cancel', lang, JSON.stringify(hits));
    await expect(page.locator('#modalRoot .modal')).toHaveCount(1);
    expect(hits.filter(h => h.startsWith('click') || h.startsWith('mouse'))).toEqual([]);
  });
}
