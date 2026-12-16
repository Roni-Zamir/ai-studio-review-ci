const { expect } = require('@playwright/test');

// The narrow editor already shows the rail; desktop Canvas opens it with Slides.
async function selectPresentFirstSlide(page, title) {
  const drawer = page.locator('#focusDock-slides');
  const inCanvas = await drawer.isVisible();
  if (inCanvas) {
    await drawer.click();
    await expect(drawer).toHaveAttribute('aria-expanded','true');
  }
  const first = page.locator('#slideList').getByRole('button',{name:`1. ${title}`,exact:true});
  await first.click();
  await expect(first).toHaveAttribute('aria-current','true');
  if (inCanvas) {
    await drawer.click();
    await expect(drawer).toHaveAttribute('aria-expanded','false');
  }
}

module.exports = { selectPresentFirstSlide };
