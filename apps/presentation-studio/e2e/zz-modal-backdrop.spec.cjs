'use strict';
// Failing-first probes: a pointer press on the generic modal backdrop closes the dialog; the same press sequence must NOT also operate the control under the pointer.
const { test, expect } = require('@playwright/test');
const deck = () => ({ schemaVersion: 6, title: 'BackdropProbe', locale: 'en-US', slides: [
  { id: 's0', title: 'One', background: '#ffffff', objects: [ { id: 'R1', type: 'shape', shape: 'rect', x: 500, y: 40, w: 120, h: 80, color: '#336699' } ] } ] });
async function open(page, lang, vp) {
  await page.setViewportSize(vp);
  await page.addInitScript(l => localStorage.setItem('ai-studio-ui-lang', l), lang);
  await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText(/\(\d+\)/);
  await page.locator('#importFile').setInputFiles({ name: 'd.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck())) });
  await expect(page.locator('#slideList .slide-item')).toHaveCount(1); await page.waitForTimeout(700);
}
const VP = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
for (const lang of ['en', 'he']) for (const [vn, vp] of Object.entries(VP)) {
  test(`backdrop press over a visible action does not operate it [${lang}/${vn}]`, async ({ page }) => {
    await open(page, lang, vp);
    await page.evaluate(() => { window.__hits = []; for (const t of ['pointerdown','mousedown','mouseup','click']) document.addEventListener(t, e => { const x = e.target.closest && e.target.closest('button,input,select,textarea,[role=button]'); if (x && !e.target.closest('#modalRoot')) window.__hits.push(t + ':' + (x.id || x.className || x.tagName)); }, true); });
    await page.locator('#projectsBtn').click(); await expect(page.locator('#modalRoot .modal')).toBeVisible();
    await page.evaluate(() => { window.__hits.length = 0; });
    const before = await page.locator('#slideList .slide-item').count();
    // a visible, outside-the-dialog action: Add slide (sidebar) on desktop, the header Guided start on mobile, whichever is outside the dialog rect
    const pt = await page.evaluate(() => { const m = document.querySelector('#modalRoot .modal').getBoundingClientRect();
      const cands = [...['addSlideBtn','newDeckBtn','undoBtn','redoBtn','duplicateBtn'].map(i => document.getElementById(i)), ...document.querySelectorAll('input.property-input,select')]; for (const e of cands) { if (!e) continue; const id = e.id || e.className || e.tagName; const r = e.getBoundingClientRect(); if (!r.width) continue; const x = r.left + r.width/2, y = r.top + r.height/2;
        if ((x < m.left || x > m.right || y < m.top || y > m.bottom) && x > 0 && y > 0 && x < innerWidth && y < innerHeight) return { id, x, y }; } return null; });
    test.skip(!pt, 'no visible outside action');
    await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
    await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
    const hits = await page.evaluate(() => window.__hits);
    const slides = await page.locator('#slideList .slide-item').count();
    const act = await page.evaluate(() => { const a = document.activeElement; return a.id || a.className || a.tagName; });
    console.log('PROBE', lang, vn, pt.id, JSON.stringify(hits), 'slides', before, '->', slides, 'active', act);
    expect(hits, 'the control under the backdrop received pointer events').toEqual([]);
    expect(slides).toBe(before);
  });
}

for (const lang of ['en', 'he']) for (const [vn, vp] of Object.entries(VP)) {
  test(`backdrop press over a visible input does not focus it [${lang}/${vn}]`, async ({ page }) => {
    await open(page, lang, vp);
    await page.evaluate(() => { window.__hits = []; for (const t of ['pointerdown','mousedown','mouseup','click']) document.addEventListener(t, e => { const x = e.target.closest && e.target.closest('button,input,select,textarea,[role=button]'); if (x && !e.target.closest('#modalRoot')) window.__hits.push(t + ':' + (x.id || x.className || x.tagName)); }, true); });
    await page.locator('#projectsBtn').click(); await expect(page.locator('#modalRoot .modal')).toBeVisible();
    await page.evaluate(() => { window.__hits.length = 0; });
    const before = await page.locator('#slideList .slide-item').count();
    // a visible, outside-the-dialog action: Add slide (sidebar) on desktop, the header Guided start on mobile, whichever is outside the dialog rect
    const pt = await page.evaluate(() => { const m = document.querySelector('#modalRoot .modal').getBoundingClientRect();
      const cands = [...document.querySelectorAll('input.property-input,select')]; for (const e of cands) { if (!e) continue; const id = e.id || e.className || e.tagName; const r = e.getBoundingClientRect(); if (!r.width) continue; const x = r.left + r.width/2, y = r.top + r.height/2;
        if ((x < m.left || x > m.right || y < m.top || y > m.bottom) && x > 0 && y > 0 && x < innerWidth && y < innerHeight) return { id, x, y }; } return null; });
    test.skip(!pt, 'no visible outside action');
    await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
    await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
    const hits = await page.evaluate(() => window.__hits);
    const slides = await page.locator('#slideList .slide-item').count();
    const act = await page.evaluate(() => { const a = document.activeElement; return a.id || a.className || a.tagName; });
    console.log('PROBE', lang, vn, pt.id, JSON.stringify(hits), 'slides', before, '->', slides, 'active', act);
    expect(hits, 'the control under the backdrop received pointer events').toEqual([]);
    expect(act).toBe('projectsBtn');
  });
}

test('press inside the dialog and release on the backdrop (text selection drag) does not close it; a press+release on the backdrop does', async ({ page }) => {
  await open(page, 'en', VP.desktop);
  await page.locator('#guideBtn').click(); await expect(page.locator('#modalRoot .modal')).toBeVisible();
  const r = await page.evaluate(() => { const m = document.querySelector('#modalRoot .modal').getBoundingClientRect(); return { x: m.left + 40, y: m.top + 60, ox: 40, oy: m.top + 60 }; });
  await page.mouse.move(r.x, r.y); await page.mouse.down(); await page.mouse.move(r.ox, r.oy); await page.mouse.up(); await page.waitForTimeout(300);
  await expect(page.locator('#modalRoot .modal')).toHaveCount(1);
  await page.mouse.move(r.ox, r.oy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300);
  await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.id)).toBe('guideBtn');
});
