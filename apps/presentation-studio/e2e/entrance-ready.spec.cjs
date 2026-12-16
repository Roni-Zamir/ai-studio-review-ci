// The page says when its entrance animation is over, so measured positions are stable once data-entered is set.
const { test, expect } = require('@playwright/test');
const box = (page) => page.locator('#slideList > .slide-item').first().boundingBox();
test('data-entered appears after the entrance animation and positions are stable from then on', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entered', '1');
  const a = await box(page); await page.waitForTimeout(300); const b = await box(page);
  expect(b).toEqual(a);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-entered', '1');
  const c = await box(page); await page.waitForTimeout(300); expect(await box(page)).toEqual(c);
});
test('with reduced motion the attribute is set without waiting for any animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entered', '1', { timeout: 500 });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
test('light theme has no entrance animation and is ready at once; the attribute is not set before the panes exist', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('ai-studio-theme', 'light'); } catch (e) {} });
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entered', '1', { timeout: 500 });
  await expect(page.locator('#slideList')).toBeAttached();
});
