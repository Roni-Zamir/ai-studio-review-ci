// Editor inspector behavior for exit kind and timing controls.
const { test, expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');
async function openDeck(page, exit) {
  const d = { schemaVersion: 8, title: 'Exit QA', locale: 'en-US', slides: [{ id: 'a', title: 'A', background: '#FFFFFF', objects: [
    Object.assign({ id: 'q', type: 'text', x: 80, y: 160, w: 900, h: 80, fontSize: 40, color: '#111111', text: 'One' }, exit ? { exit } : {})] }] };
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(');
  await page.locator('#importFile').setInputFiles({ name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await expect(page.locator('#deckTitle')).toHaveValue('Exit QA');
  await page.waitForTimeout(300); await page.locator('.slide-canvas .slide-element.text').first().click();
  await showLayoutPanel(page, 'inspector');
}
const set = async (page, prop, v) => { const l = page.locator('[data-prop="' + prop + '"]'); await l.fill(String(v)); await l.dispatchEvent('change'); };
test('choosing an exit shows start, delay and duration with click as the default; none removes them', async ({ page }) => {
  await openDeck(page, null);
  await expect(page.locator('[data-prop="exitKind"]')).toHaveValue('none');
  await expect(page.locator('[data-prop="exitStart"]')).toHaveCount(0);
  await page.locator('[data-prop="exitKind"]').selectOption('fade');
  await expect(page.locator('[data-prop="exitStart"]')).toHaveValue('click');
  await expect(page.locator('[data-prop="exitDelay"]')).toHaveValue('0');
  await expect(page.locator('[data-prop="exitDur"]')).toHaveValue('400');
  await page.locator('[data-prop="exitKind"]').selectOption('none');
  await expect(page.locator('[data-prop="exitStart"]')).toHaveCount(0);
  await expect(page.locator('[data-prop="exitDelay"]')).toHaveCount(0);
});
test('values clamp, a kind change keeps them, start can be automatic, and each edit is one undo step', async ({ page }) => {
  await openDeck(page, { kind: 'fade', delayMs: 100, durMs: 300, start: 'click' });
  await expect(page.locator('[data-prop="exitDelay"]')).toHaveValue('100');
  await set(page, 'exitDelay', 99999);
  await expect(page.locator('[data-prop="exitDelay"]')).toHaveValue('5000');
  await set(page, 'exitDur', 1);
  await expect(page.locator('[data-prop="exitDur"]')).toHaveValue('50');
  await page.locator('[data-prop="exitStart"]').selectOption('auto');
  await page.locator('[data-prop="exitKind"]').selectOption('zoom');
  await expect(page.locator('[data-prop="exitDelay"]')).toHaveValue('5000');
  await expect(page.locator('[data-prop="exitDur"]')).toHaveValue('50');
  await expect(page.locator('[data-prop="exitStart"]'), 'a kind change keeps the start').toHaveValue('auto');
  const reselect = async () => { await page.waitForTimeout(300); await page.locator('.slide-canvas .slide-element.text').first().click(); };
  await page.waitForTimeout(300); await page.locator('#undoBtn').click(); await reselect();
  await expect(page.locator('[data-prop="exitKind"]')).toHaveValue('fade');
  await expect(page.locator('[data-prop="exitStart"]')).toHaveValue('auto');
  await page.waitForTimeout(300); await page.locator('#undoBtn').click(); await reselect();
  await expect(page.locator('[data-prop="exitStart"]')).toHaveValue('click');
});
test('entrance-only kinds are not offered for an exit, and the entrance control is unchanged', async ({ page }) => {
  await openDeck(page, null);
  const exitKinds = await page.locator('[data-prop="exitKind"] option').evaluateAll((o) => o.map((x) => x.value));
  expect(exitKinds).toEqual(['none', 'fade', 'rise', 'zoom']);
  const enterKinds = await page.locator('[data-prop="enterKind"] option').evaluateAll((o) => o.map((x) => x.value));
  expect(enterKinds).toEqual(['none', 'fade', 'rise', 'zoom', 'wipe', 'blur']);
});
