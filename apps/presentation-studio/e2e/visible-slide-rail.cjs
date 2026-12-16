const { expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');

async function showSlideRail(page) {
  const rail = page.locator('#slideList');
  if (!await rail.isVisible()) await showLayoutPanel(page, 'slides');
  await expect(rail).toBeVisible();
}

module.exports = { showSlideRail };
