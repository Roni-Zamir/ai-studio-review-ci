'use strict';
// Geometry changes narrate their result in a
// hidden polite live region (#a11yStatus), the feedback screen-reader users get in PowerPoint:
// keyboard nudge, pointer drag (move/resize) and layer ordering all announce the outcome.
const { test, expect } = require('@playwright/test');
const mk = (id, type, x, y, extra) => Object.assign({ id, type, x, y, w: 200, h: 60, color: '#336699' }, extra);
const deck = () => ({ schemaVersion: 6, title: 'GeomA11y', locale: 'en-US', slides: [
  { id: 's0', title: 'One', background: '#ffffff', objects: [
    mk('T1', 'text', 40, 40, { text: 'Hello', fontSize: 24, color: '#111111' }),
    mk('R1', 'shape', 500, 40, { shape: 'rect', w: 120, h: 80 }),
    mk('R2', 'shape', 700, 40, { shape: 'rect', w: 120, h: 80, color: '#aa3300' }) ] } ] });
async function open(page) {
  await page.addInitScript(l => localStorage.setItem('ai-studio-ui-lang', l), 'en');
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({ name: 'd.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck())) });
  await expect(page.locator('#slideList .slide-item')).toHaveCount(1);
  await page.waitForTimeout(900);
}
const el = (page, id) => page.locator(`#slideCanvas > .slide-element[data-item-id="${id}"]`);
const region = page => page.locator('#a11yStatus');

test('region exists, hidden, and polite', async ({ page }) => {
  await open(page);
  await expect(region(page)).toHaveAttribute('role', 'status');
  await expect(region(page)).toHaveAttribute('aria-live', 'polite');
  await expect(region(page)).toHaveClass(/sr-only/);
});

test('arrow-key nudge announces the new position', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await page.keyboard.press('ArrowRight');
  await expect(region(page)).toContainText('Position x 501, y 40');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(region(page)).toContainText('Position x 501, y 50');
});

test('layer ordering announces the new depth, and only on change', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await page.keyboard.press('Control+Shift+]');
  await expect(region(page)).toContainText('Layer 3 of 3');
  const before = await region(page).textContent();
  await page.keyboard.press('Control+Shift+]'); // already at the front: no change, no new announcement
  await page.waitForTimeout(300);
  expect(await region(page).textContent()).toBe(before);
});

test('pointer drag announces the final position', async ({ page }) => {
  await open(page);
  const box = await el(page, 'R2').boundingBox();
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 110, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(region(page)).toContainText(/Position x 8\d\d, y \d+/);
});

test('resize announces the final size', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  const handle = page.locator('#slideCanvas .resize-handle').first();
  await expect(handle).toBeVisible();
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 40, hb.y + hb.height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  await expect(region(page)).toContainText(/Size 1\d\d by \d+/);
});

test('multi-object moves announce a count, and repeats still update the region', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await el(page, 'R2').click({ position: { x: 5, y: 5 }, force: true, modifiers: ['Shift'] });
  await page.keyboard.press('ArrowRight');
  await expect(region(page)).toContainText('2 objects moved');
  const first = await region(page).textContent();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const second = await region(page).textContent();
  expect(second).not.toBe(first); // flip suffix: identical message must still be a new announcement
  expect(second.replace(/⁠/g, '')).toBe('2 objects moved');
});
