const { expect } = require('@playwright/test');

async function openCanvasComments(page) {
  const props = page.locator('#focusDock-inspector');
  if (await props.getAttribute('aria-expanded') !== 'true') await props.click();
  await expect(props).toHaveAttribute('aria-expanded','true');
  await page.locator('#commentsTabBtn').click();
}

module.exports = { openCanvasComments };
