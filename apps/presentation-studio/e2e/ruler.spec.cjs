// Ruler toggle, zoom and tick geometry, cursor tracking, reload persistence, and Present isolation.
const { test, expect } = require('@playwright/test');
test('rulers: toggle, slide-pixel ticks follow zoom, cursor mark, persisted, not saved in the deck', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText('(');
  const top = page.locator('#rulerTop'), left = page.locator('#rulerLeft'), btn = page.locator('#rulerBtn');
  await expect(btn).toHaveAttribute('aria-pressed', 'false'); await expect(top).toBeHidden(); await expect(left).toBeHidden();
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true'); await expect(top).toBeVisible(); await expect(left).toBeVisible();
  const labels = (loc) => loc.locator('b').allTextContents();
  expect(await labels(top)).toContain('0'); expect(await labels(top)).toContain('1200'); expect(await labels(left)).toContain('700'); expect(await labels(left)).not.toContain('0');
  const slide = await page.locator('#slideScale').boundingBox(), tb = await top.boundingBox(), lb = await left.boundingBox();
  expect(Math.abs(tb.width - slide.width)).toBeLessThan(2); expect(Math.abs(lb.height - slide.height)).toBeLessThan(2);
  // the 1000 px tick sits at 1000/1280 of the slide width
  const tick = await top.locator('b', { hasText: /^1000$/ }).boundingBox();
  expect(Math.abs((tick.x - tb.x) / tb.width - 1000 / 1280)).toBeLessThan(0.02);
  // zoom in: ruler grows with the slide
  await page.locator('#zoomOut').click(); await page.locator('#zoomOut').click();
  const slide2 = await page.locator('#slideScale').boundingBox(), tb2 = await top.boundingBox();
  expect(slide2.width).toBeLessThan(slide.width); expect(Math.abs(tb2.width - slide2.width)).toBeLessThan(2);
  // cursor mark follows the pointer
  const s = await page.locator('#slideScale').boundingBox();
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 4);
  const mx = await top.locator('em').evaluate((n) => parseFloat(n.style.left)), my = await left.locator('em').evaluate((n) => parseFloat(n.style.top));
  expect(Math.abs(mx - s.width / 2)).toBeLessThan(3); expect(Math.abs(my - s.height / 4)).toBeLessThan(3);
  // Ruler visibility persists across reload.
  await page.reload(); await expect(page.locator('#projectsBtn')).toContainText('(');
  await expect(page.locator('#rulerBtn')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#rulerTop')).toBeVisible();
  const saved = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 900)); return JSON.stringify(AIStudioProjects.load(AIStudioProjects.getActive(localStorage))); });
  expect(saved.toLowerCase()).not.toContain('ruler');
  // present does not carry the rulers
  await page.click('#presentBtn'); await page.waitForSelector('#presentOverlay');
  expect(await page.locator('#presentOverlay .ruler').count()).toBe(0);
  await page.keyboard.press('Escape');
  await page.locator('#rulerBtn').click(); await expect(page.locator('#rulerTop')).toBeHidden();
  expect(errors).toEqual([]);
});
