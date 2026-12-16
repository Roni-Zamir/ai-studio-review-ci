// Editor alignment, including a rotated target and a 4:3 slide.
const { test, expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');
const deck = (size) => ({ schemaVersion: 8, title: 'יישור', locale: 'he-IL', ...(size ? { slideSize: size } : {}), slides: [{ id: 's', title: 'a', background: '#FFFFFF', objects: [
  { id: 'a', type: 'shape', shape: 'rect', color: '#6E63DA', x: 100, y: 100, w: 200, h: 100 },
  { id: 'b', type: 'shape', shape: 'rect', color: '#35BFA7', x: 500, y: 300, w: 120, h: 60 },
  { id: 'r', type: 'shape', shape: 'rect', color: '#F18E63', x: 700, y: 400, w: 200, h: 100, rotation: 90 }] }] });
const pos = (page, id) => page.locator(`#slideCanvas [data-item-id="${id}"]`).evaluate((e) => [parseFloat(e.style.left), parseFloat(e.style.top)]);
async function load(page, size) {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/'); await expect(page.locator('#projectsBtn')).toContainText('(');
  await page.locator('#importFile').setInputFiles({ name: 'f.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck(size))) });
  await expect(page.locator('#deckTitle')).toHaveValue('יישור');
}
test('single object: centre, right, bottom align to the slide; one undo restores; text is Hebrew', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await load(page);
  await page.locator('#slideCanvas [data-item-id="a"]').click();
  await expect(page.locator('#alignSlide_center-x')).toHaveText('מרכז אופקי בשקופית');
  await showLayoutPanel(page, 'inspector');
  await page.locator('#alignSlide_center-x').click(); expect(await pos(page, 'a')).toEqual([540, 100]);
  await page.locator('#alignSlide_bottom').click(); expect(await pos(page, 'a')).toEqual([540, 620]);
  await page.locator('#alignSlide_right').click(); expect(await pos(page, 'a')).toEqual([1080, 620]);
  await page.locator('#alignSlide_right').click(); await expect(page.locator('#toast')).toContainText('כבר מיושר');
  await page.locator('#undoBtn').click(); expect(await pos(page, 'a')).toEqual([540, 620]);
  expect(errors).toEqual([]);
});
test('rotated object aligns by its visual bounds', async ({ page }) => {
  await load(page);
  await page.locator('#slideCanvas [data-item-id="r"]').click();
  await showLayoutPanel(page, 'inspector');
  await page.locator('#alignSlide_left').click(); expect((await pos(page, 'r'))[0]).toBe(-50);
  await page.locator('#alignSlide_top').click(); expect((await pos(page, 'r'))[1]).toBe(50);
});
test('multiple objects each align to the slide, not to each other', async ({ page }) => {
  await load(page);
  await page.locator('#slideCanvas [data-item-id="a"]').click();
  await page.keyboard.down('Shift'); await page.locator('#slideCanvas [data-item-id="b"]').click(); await page.keyboard.up('Shift');
  await showLayoutPanel(page, 'inspector');
  await page.locator('[data-align-slide="left"]').click();
  expect((await pos(page, 'a'))[0]).toBe(0); expect((await pos(page, 'b'))[0]).toBe(0);
  expect((await pos(page, 'a'))[1]).toBe(100); expect((await pos(page, 'b'))[1]).toBe(300);
});
test('4:3 deck centres on 960', async ({ page }) => {
  await load(page, '4:3');
  await page.locator('#slideCanvas [data-item-id="a"]').click();
  await showLayoutPanel(page, 'inspector');
  await page.locator('#alignSlide_center-x').click(); expect(await pos(page, 'a')).toEqual([380, 100]);
});
