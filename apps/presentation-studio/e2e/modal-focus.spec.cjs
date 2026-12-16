'use strict';
// Dialog focus return: closing a dialog
// returns focus to the control that opened it, even when that control was rebuilt while the
// dialog was open (the inspector re-renders on every change). The X button label is bilingual.
const { test, expect } = require('@playwright/test');
const deck = () => ({ schemaVersion: 6, title: 'ModalFocus', locale: 'en-US', slides: [
  { id: 's0', title: 'One', background: '#ffffff', objects: [
    { id: 'R1', type: 'shape', x: 500, y: 40, w: 120, h: 80, shape: 'rect', color: '#336699' },
    { id: 'T1', type: 'text', x: 40, y: 40, w: 200, h: 60, text: 'Rotated', fontSize: 24, color: '#111111', rotation: 15 } ] } ] });
async function open(page, lang = 'en') {
  await page.addInitScript(l => localStorage.setItem('ai-studio-ui-lang', l), lang);
  await page.goto('/');
  await page.locator('#importFile').setInputFiles({ name: 'd.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck())) });
  await expect(page.locator('#slideList .slide-item')).toHaveCount(1);
  await page.waitForTimeout(900);
}
const activeId = page => page.evaluate(() => document.activeElement && document.activeElement.id);

test('x button label is bilingual', async ({ page }) => {
  await open(page, 'en');
  await page.locator('#projectsBtn').click();
  await expect(page.locator('.modal')).toBeVisible();
  await expect(page.locator('.modal .modal-close')).toHaveAttribute('aria-label', 'Close');
  await page.keyboard.press('Escape');
  await open(page, 'he');
  await page.locator('#projectsBtn').click();
  await expect(page.locator('.modal')).toBeVisible();
  await expect(page.locator('.modal .modal-close')).toHaveAttribute('aria-label', 'סגירה');
});

test('escape and x return focus to the invoker', async ({ page }) => {
  await open(page);
  for (const how of ['esc', 'x']) {
    await page.locator('#projectsBtn').click();
    await expect(page.locator('.modal')).toBeVisible();
    if (how === 'esc') await page.keyboard.press('Escape');
    else await page.locator('.modal .modal-close').click();
    await expect(page.locator('.modal')).toHaveCount(0);
    expect(await activeId(page)).toBe('projectsBtn');
  }
});

for (const how of ['esc', 'x']) test(`a rebuilt invoker re-resolves by id (${how})`, async ({ page }) => {
  await open(page);
  await page.locator('.inspector-tabs button').nth(1).click();
  const b = page.locator('#arrReview');
  await b.scrollIntoViewIfNeeded();
  await b.click(); // rotated text on the slide: arrange refuses, in a plain openModal dialog
  await expect(page.locator('.modal')).toBeVisible();
  // The inspector rebuilds its controls on every change: swap in a fresh node with the same id.
  await page.evaluate(() => { const old = document.getElementById('arrReview'); const copy = old.cloneNode(true); old.replaceWith(copy); });
  if (how === 'esc') await page.keyboard.press('Escape');
  else await page.locator('.modal .modal-close').click();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(await activeId(page)).toBe('arrReview'); // not the projectsBtn fallback
});
