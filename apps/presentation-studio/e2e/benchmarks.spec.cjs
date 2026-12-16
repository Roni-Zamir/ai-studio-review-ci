const { test, expect } = require('@playwright/test');
const { showLayoutPanel } = require('./visible-layout-route.cjs');
const fs = require('node:fs');
const path = require('node:path');

// Source of truth is checked into the repo; no model/provider requests in this test.
const fixturesRoot = path.resolve(__dirname, '../../../benchmarks/presentations');
const manifest = JSON.parse(fs.readFileSync(path.join(fixturesRoot, 'manifest.json'), 'utf8'));
const screenshotDir = path.resolve(__dirname, '../test-results/benchmark-screenshots');

for (const entry of manifest.benchmarks) {
  test(`frozen ${entry.id}: 12 editable slides, local audit, images, native PPTX`, async ({page}) => {
    test.setTimeout(90_000);
    const deck = JSON.parse(fs.readFileSync(path.join(fixturesRoot, entry.file), 'utf8'));
    await page.goto('/');
    await expect(page.locator('#projectsBtn')).toContainText('(1)');
    await page.locator('#importFile').setInputFiles({
      name:`${entry.id}.aistudio.json`, mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(deck)),
    });
    await expect(page.locator('#deckTitle')).toHaveValue(deck.title);
    await expect(page.locator('#slideList .slide-item')).toHaveCount(12);
    await showLayoutPanel(page, 'tools');
    await page.locator('#qualityBtn').click();
    await expect(page.locator('.quality-summary')).toContainText('12');
    const critical = await page.locator('.quality-issue.severity-error, .quality-issue.severity-warning').allTextContents();
    expect(critical, `${entry.id} quality audit should not report clipping/contrast/overlap`).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modalRoot')).toBeEmpty();
    await showLayoutPanel(page, 'slides');
    const folder = path.join(screenshotDir, entry.id);
    fs.mkdirSync(folder, {recursive:true});
    for (let index = 0; index < deck.slides.length; index++) {
      await page.locator('#slideList .slide-item').nth(index).click();
      await expect(page.locator('#slidePosition')).toContainText(`${index + 1} / 12`);
      await expect(page.locator('#slideCanvas > .slide-element')).toHaveCount(deck.slides[index].objects.length);
      await page.locator('#slideCanvas').screenshot({
        path:path.join(folder, `${String(index+1).padStart(2,'0')}.png`),
        animations:'disabled',
      });
    }
    // Actual runtime export, not a mock. The Python gate independently reopens the file.
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#exportBtn').click();
    const downloaded = await downloadEvent;
    expect(downloaded.suggestedFilename()).toMatch(/\.pptx$/i);
    const actual = await downloaded.path();
    expect(fs.statSync(actual).size).toBeGreaterThan(10_000);
  });
}