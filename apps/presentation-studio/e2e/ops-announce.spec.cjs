'use strict';
// Clipboard and delete operations narrate their
// result in the hidden live region (#a11yStatus), like PowerPoint's screen-reader feedback.
// Copy and cut already toast (a visible status region); delete, duplicate and paste were silent.
const { test, expect } = require('@playwright/test');
const deck = () => ({ schemaVersion: 6, title: 'OpsA11y', locale: 'en-US', slides: [
  { id: 's0', title: 'One', background: '#ffffff', objects: [
    { id: 'R1', type: 'shape', x: 500, y: 40, w: 120, h: 80, shape: 'rect', color: '#336699' },
    { id: 'R2', type: 'shape', x: 700, y: 40, w: 120, h: 80, shape: 'rect', color: '#aa3300' } ] } ] });
async function open(page, lang = 'en') {
  await page.addInitScript(l => localStorage.setItem('ai-studio-ui-lang', l), lang);
  await page.goto('/');
  await page.locator('#importFile').setInputFiles({ name: 'd.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck())) });
  await expect(page.locator('#slideList .slide-item')).toHaveCount(1);
  await page.waitForTimeout(900);
}
const el = (page, id) => page.locator(`#slideCanvas > .slide-element[data-item-id="${id}"]`);
const region = page => page.locator('#a11yStatus');
const count = page => page.locator('#slideCanvas > .slide-element').count();

test('delete announces the count', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await el(page, 'R2').click({ position: { x: 5, y: 5 }, force: true, modifiers: ['Shift'] });
  await page.keyboard.press('Delete');
  await expect(region(page)).toContainText('2 element(s) deleted');
  expect(await count(page)).toBe(0);
});

test('duplicate announces the count', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await page.keyboard.press('Control+d');
  await expect(region(page)).toContainText('1 element(s) duplicated');
  expect(await count(page)).toBe(3);
});

test('paste announces the count', async ({ page }) => {
  await open(page);
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(region(page)).toContainText('1 element(s) pasted');
  expect(await count(page)).toBe(3);
});

test('announcements follow the UI language', async ({ page }) => {
  await open(page, 'he');
  await el(page, 'R1').click({ position: { x: 5, y: 5 }, force: true });
  await page.keyboard.press('Delete');
  await expect(region(page)).toContainText('1 אלמנטים נמחקו');
});
