const { expect } = require('@playwright/test');

// Keep the same selected slide while taking the ordinary desktop Canvas path.
async function selectFirstCanvasSlide(page, title) {
  const drawer = page.locator('#focusDock-slides');
  await drawer.click();
  await expect(drawer).toHaveAttribute('aria-expanded', 'true');
  const first = page.locator('#slideList').getByRole('button', { name: `1. ${title}`, exact: true });
  await first.click();
  await expect(first).toHaveAttribute('aria-current', 'true');
  await drawer.click();
  await expect(drawer).toHaveAttribute('aria-expanded', 'false');
}

module.exports = { selectFirstCanvasSlide };
