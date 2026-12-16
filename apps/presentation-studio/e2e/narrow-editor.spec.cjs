// The normal editor (not only the held library) is usable on narrow viewports, in both directions.
// Chromium on Linux with a mouse and a narrow viewport only. This is not a touch or device claim.
const { test, expect } = require('@playwright/test');

const ids = ['langBtn', 'undoBtn', 'redoBtn', 'projectsBtn', 'guideBtn', 'newDeckBtn', 'importBtn', 'saveBtn', 'exportBtn',
  'deckTitle', 'addTextBtn', 'addShapeBtn', 'addImageBtn', 'duplicateBtn', 'deleteBtn', 'qualityBtn', 'presentBtn',
  'prevSlide', 'nextSlide', 'zoomOut', 'zoomIn', 'fitZoom', 'addSlideMini', 'slideSettingsBtn'];

for (const width of [320, 392, 600, 761, 799]) for (const ui of ['he', 'en']) {
  test(`narrow editor ${width}px (${ui}): no sideways page, every critical control on screen, editing works`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('#projectsBtn')).toContainText('(1)');
    await expect(page.locator('#app')).not.toHaveClass(/is-held/);
    if (ui === 'en') await page.locator('#langBtn').click();
    const dir = await page.evaluate(() => getComputedStyle(document.documentElement).direction);
    expect(dir).toBe(ui === 'he' ? 'rtl' : 'ltr');

    const report = await page.evaluate(ids => {
      const out = { sw: document.documentElement.scrollWidth, iw: innerWidth, off: [], tiny: [] };
      for (const id of ids) {
        const el = document.getElementById(id); const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.left < -0.5 || r.right > innerWidth + 0.5) out.off.push([id, Math.round(r.left), Math.round(r.right)]);
      }
      const f = document.getElementById('slideFrame').getBoundingClientRect(); out.frame = [f.width, f.height];
      return out;
    }, ids);
    expect(report.sw, 'page must not scroll sideways').toBeLessThanOrEqual(report.iw);
    expect(report.off, 'controls off screen').toEqual([]);
    expect(report.frame[0]).toBeGreaterThan(width - 40);
    expect(report.frame[1]).toBeGreaterThan(150);

    // Real work: new deck, add text, select it, type into the inspector, see it on the canvas.
    await page.locator('#newDeckBtn').click();
    await expect(page.locator('#projectsBtn')).toContainText('(2)');
    await page.locator('#addTextBtn').click();
    const els = page.locator('#slideCanvas > .slide-element');
    const n = await els.count();
    await els.nth(n - 1).click();
    const content = page.locator('#properties textarea[data-prop="text"]');
    await content.scrollIntoViewIfNeeded();
    await expect(content).toBeVisible();
    await content.fill('בדיקת מסך צר'); await content.blur();
    await expect(els.nth(n - 1)).toContainText('בדיקת מסך צר');
    const box = await content.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
    // Reach the properties and come back without hunting for them.
    await page.locator('#jumpProps').click();
    await expect(page.locator('#properties')).toBeInViewport();
    await page.locator('#jumpSlide').click();
    await expect(page.locator('#slideFrame')).toBeInViewport();
    // Zooming in pans inside the slide frame; the page itself never scrolls sideways or clips the canvas start.
    for (let i = 0; i < 6; i += 1) await page.locator('#zoomIn').click();
    const z = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, fs: document.getElementById('slideFrame').scrollWidth, fc: document.getElementById('slideFrame').clientWidth, sl: document.getElementById('slideFrame').scrollLeft }));
    expect(z.sw).toBeLessThanOrEqual(z.iw);
    expect(z.fs).toBeGreaterThan(z.fc);
    await page.locator('#fitZoom').click();
    // The export and save controls are reachable by scrolling the page, not hidden.
    await page.locator('#exportBtn').scrollIntoViewIfNeeded();
    await expect(page.locator('#exportBtn')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await ctx.close();
  });
}

test('at exactly 800px the desktop layout fits without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await page.goto('/');
  await expect(page.locator('#app')).not.toHaveClass(/is-held/);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, wd: getComputedStyle(document.querySelector('.workspace')).flexDirection }));
  expect(m.sw).toBeLessThanOrEqual(m.iw); expect(m.wd).toBe('row');
});

test('desktop layout keeps the fixed-height three-pane editor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.locator('#app')).not.toHaveClass(/is-held/);
  const m = await page.evaluate(() => ({
    appH: document.getElementById('app').getBoundingClientRect().height, ih: innerHeight,
    wd: getComputedStyle(document.querySelector('.workspace')).flexDirection,
    sw: document.documentElement.scrollWidth, iw: innerWidth,
  }));
  expect(await page.locator('#jumpProps').isVisible()).toBe(false);
  expect(m.appH).toBe(m.ih); expect(m.wd).toBe('row'); expect(m.sw).toBeLessThanOrEqual(m.iw);
});
