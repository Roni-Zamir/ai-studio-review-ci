// In a 4:3 deck every layout keeps its objects inside the 960 px slide (layouts are drawn for 1280, a clamp keeps them on the canvas).
const { test, expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');

test('layouts added to a 4:3 deck stay inside the slide', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#newDeckBtn').click(); await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await page.locator('#slideCanvas').click({ position: { x: 20, y: 700 }, force: true });
  await showLayoutPanel(page,'inspector');
  await page.locator('[data-prop="deckSlideSize"]').selectOption('4:3');
  expect(await page.locator('#slideCanvas').evaluate((e) => parseFloat(getComputedStyle(e).width))).toBe(960);
  for (const kind of ['title', 'body', 'two', 'section', 'statement']) {
    await showLayoutPanel(page,'slides');await page.locator('#layoutBtn').click(); await page.locator(`.modal button[data-layout="${kind}"]`).click(); await page.locator('#galleryInsert').click();
    await expect(page.locator('.modal')).toHaveCount(0);
    const right = await page.evaluate(() => [...document.querySelectorAll('#slideCanvas > .slide-element')].map((el) => parseFloat(el.style.left) + parseFloat(el.style.width)));
    expect(right.length, kind).toBeGreaterThan(0); for (const r of right) expect(r, kind).toBeLessThanOrEqual(960.5);
  }
  expect(errors).toEqual([]);
});
