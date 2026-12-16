const { test, expect } = require('@playwright/test');

const deck = {
  schemaVersion: 1,
  title: 'style retention',
  locale: 'en-US',
  slides: [{
    title: 's',
    background: '#152439',
    objects: [
      {
        type: 'text', x: 60, y: 40, w: 700, h: 120, text: 'Mix Alpha', fontSize: 44, color: '#1A2943',
        paragraphs: [{ runs: [{ text: 'Mix ', color: '#FF0000', bold: true, fontSize: 44 }, { text: 'Alpha', color: '#00AAFF', italic: true, fontSize: 44 }] }],
      },
      {
        type: 'text', x: 60, y: 220, w: 700, h: 120, text: 'Plain White', fontSize: 44, color: '#1A2943',
        paragraphs: [{ runs: [{ text: 'Plain White', color: '#FFFFFF', bold: true, fontSize: 44 }] }],
      },
      {
        type: 'text', x: 60, y: 400, w: 700, h: 120, text: 'Default only', fontSize: 44, color: '#EEEEEE',
      },
    ],
  }],
};

async function loadDeck(page) {
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({
    name: 'style.aistudio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(deck)),
  });
  await expect(page.locator('#slideCanvas > .slide-element.text')).toHaveCount(3);
}

async function readProject(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const r = indexedDB.open('ai-studio-presentations');
    r.onsuccess = () => {
      const q = r.result.transaction('projects').objectStore('projects').getAll();
      q.onsuccess = () => resolve(q.result);
    };
  }));
}

async function openEditor(page, index) {
  const el = page.locator('#slideCanvas > .slide-element.text').nth(index);
  const bb = await el.boundingBox();
  await page.mouse.dblclick(bb.x + bb.width / 2, bb.y + bb.height / 2);
  const ed = page.locator('.inline-editor');
  await expect(ed).toBeVisible();
  return ed;
}

async function firstRun(page) {
  const recs = await readProject(page);
  const doc = recs.find((r) => r.document.title === 'style retention').document;
  return doc.slides[0].objects;
}

function runOf(obj, pi = 0, ri = 0) {
  const p = (obj.paragraphs || [])[pi];
  return p && p.runs[ri];
}

test('B1 white bold: select-all, backspace, type keeps #FFFFFF bold', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.keyboard.type('NEW');
  await ed.blur();
  await page.waitForTimeout(800);
  const run = runOf((await firstRun(page))[1]);
  expect(run.color).toBe('#FFFFFF');
  expect(run.bold).toBe(true);
  expect(run.text).toBe('NEW');
});

test('B2 mixed runs: empty then type keeps left run style', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 0);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.keyboard.type('NEW');
  await ed.blur();
  await page.waitForTimeout(800);
  const run = runOf((await firstRun(page))[0]);
  expect(run.color).toBe('#FF0000');
  expect(run.bold).toBe(true);
  expect(run.italic).toBeUndefined();
});

test('B3 char-by-char backspace to empty then type', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1);
  const len = 'Plain White'.length;
  for (let i = 0; i < len; i++) await ed.press('Backspace');
  await page.keyboard.type('X');
  await ed.blur();
  const run = runOf((await firstRun(page))[1]);
  expect(run.color).toBe('#FFFFFF');
  expect(run.bold).toBe(true);
});

test('B4 cut all then type keeps style', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1);
  await ed.press('Control+A');
  await ed.press('Control+X');
  await page.keyboard.type('CUT');
  await ed.blur();
  const run = runOf((await firstRun(page))[1]);
  expect(run.color).toBe('#FFFFFF');
  expect(run.bold).toBe(true);
});

test('B5 caret move after empty clears delete-pending style', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 2);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await ed.press('Home');
  await page.keyboard.type('Z');
  await ed.blur();
  await page.waitForTimeout(800);
  const obj = (await firstRun(page))[2];
  expect(obj.text).toBe('Z');            // an object without runs is committed as plain text
  expect(obj.paragraphs).toBeUndefined();
});

test('B5b delete-remembered style is dropped when the caret moves to another paragraph', async ({ page }) => {
  const two = { schemaVersion: 1, title: 'style retention', locale: 'en-US', slides: [{ title: 's', background: '#152439', objects: [
    { type: 'text', x: 60, y: 40, w: 700, h: 220, text: 'AAA\nBBB', fontSize: 44, color: '#1A2943',
      paragraphs: [{ runs: [{ text: 'AAA', color: '#FF0000', bold: true, fontSize: 44 }] }, { runs: [{ text: 'BBB', color: '#00AAFF', italic: true, fontSize: 44 }] }] },
  ] }] };
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({ name: 's.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(two)) });
  await expect(page.locator('#slideCanvas > .slide-element.text')).toHaveCount(1);
  const ed = await openEditor(page, 0);
  await ed.press('Control+End');
  for (let i = 0; i < 3; i += 1) await ed.press('Backspace');   // paragraph 2 is now empty; blue italic is remembered
  await ed.press('ArrowUp');                                     // caret leaves the emptied paragraph
  await ed.press('End');
  await page.keyboard.type('Z');                                 // must inherit the red bold run, not the blue italic memory
  await ed.blur();
  const obj = (await firstRun(page))[0];
  const runs = obj.paragraphs[0].runs;
  expect(runs[runs.length - 1].color).toBe('#FF0000');
  expect(runs[runs.length - 1].italic).toBeFalsy();
});

test('B6 undo restores runs; redo then type keeps style', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await ed.press('Control+Z');
  await ed.press('Control+Y');
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.keyboard.type('U');
  await ed.blur();
  const run = runOf((await firstRun(page))[1]);
  expect(run.color).toBe('#FFFFFF');
  expect(run.bold).toBe(true);
});

test('B7 toolbar bold after empty wins over remembered style', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 0);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.locator('.rich-bar button:has(b)').click();
  await page.keyboard.type('T');
  await ed.blur();
  const run = runOf((await firstRun(page))[0]);
  expect(run.bold).toBe(true);
  expect(run.color).not.toBe('#00AAFF');
});

test('B8 object with no runs stays without style keys', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 2);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.keyboard.type('D');
  await ed.blur();
  await page.waitForTimeout(800);
  const obj = (await firstRun(page))[2];
  expect(obj.text).toBe('D');            // plain object: no run, so no style keys can exist
  expect(obj.paragraphs).toBeUndefined();
  expect(obj.color).toBe('#EEEEEE');
});

test('B9 partial delete does not empty paragraph', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 0);
  for (let i = 0; i < 5; i++) await ed.press('ArrowRight');
  await ed.press('Backspace');
  await page.keyboard.type('!');
  await ed.blur();
  const obj = (await firstRun(page))[0];
  expect(obj.paragraphs[0].runs.length).toBeGreaterThan(1);
});

test('B10 contrast oracle after empty-then-type on dark slide', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1);
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.keyboard.type('NEW');
  await ed.blur();
  const el = page.locator('#slideCanvas > .slide-element.text').nth(1);
  const shot = await el.screenshot();
  const stats = await page.evaluate(async (png) => {
    const blob = new Blob([new Uint8Array(png)], { type: 'image/png' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const rel = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      const r = (n >> 16) / 255;
      const g = ((n >> 8) & 255) / 255;
      const b = (n & 255) / 255;
      const lin = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const bg = rel('#152439');
    let best = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 32) continue;
      const lum = rel(`#${data[i].toString(16).padStart(2, '0')}${data[i + 1].toString(16).padStart(2, '0')}${data[i + 2].toString(16).padStart(2, '0')}`);
      const c1 = (Math.max(lum, bg) + 0.05) / (Math.min(lum, bg) + 0.05);
      if (c1 > best) best = c1;
    }
    return best;
  }, [...shot]);
  expect(stats).toBeGreaterThanOrEqual(4.5);
});
// Additional negative-control tests.
test('B11 emptied second paragraph keeps ITS style, not the first paragraph', async ({ page }) => {
  const two = { schemaVersion: 1, title: 'style retention', locale: 'en-US', slides: [{ title: 's', background: '#152439', objects: [
    { type: 'text', x: 60, y: 40, w: 700, h: 220, text: 'AAA\nBBB', fontSize: 44, color: '#1A2943',
      paragraphs: [{ runs: [{ text: 'AAA', color: '#FF0000', bold: true, fontSize: 44 }] }, { runs: [{ text: 'BBB', color: '#00AAFF', italic: true, fontSize: 44 }] }] },
  ] }] };
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({ name: 's.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(two)) });
  await expect(page.locator('#slideCanvas > .slide-element.text')).toHaveCount(1);
  const ed = await openEditor(page, 0);
  await ed.press('Control+End');
  for (let i = 0; i < 3; i += 1) await ed.press('Backspace');
  await page.keyboard.type('Q');
  await ed.blur();
  await page.waitForTimeout(800);
  const obj = (await firstRun(page))[0];
  const last = obj.paragraphs[obj.paragraphs.length - 1].runs.slice(-1)[0];
  expect(last.text).toContain('Q');
  expect(last.color).toBe('#00AAFF');
  expect(last.italic).toBe(true);
});

test('B12 toolbar Bold toggle after delete-to-empty overrides the remembered bold', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1); // Plain White, bold run
  await ed.press('Control+A');
  await ed.press('Backspace');
  await page.locator('.rich-bar button:has(b)').click();
  await page.keyboard.type('T');
  await ed.blur();
  await page.waitForTimeout(800);
  const run = runOf((await firstRun(page))[1]);
  expect(run.text).toBe('T');
  expect(run.color).toBe('#FFFFFF');
  expect(run.bold).toBeFalsy();
});

// Negative control.
test('B13 emptied by selection then caret moves to paragraph 1: remembered style must not leak', async ({ page }) => {
  const two = { schemaVersion: 1, title: 'style retention', locale: 'en-US', slides: [{ title: 's', background: '#152439', objects: [
    { type: 'text', x: 60, y: 40, w: 700, h: 220, text: 'AAA\nBBB', fontSize: 44, color: '#1A2943',
      paragraphs: [{ runs: [{ text: 'AAA', color: '#FF0000', bold: true, fontSize: 44 }] }, { runs: [{ text: 'BBB', color: '#00AAFF', italic: true, fontSize: 44 }] }] },
  ] }] };
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({ name: 's.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(two)) });
  await expect(page.locator('#slideCanvas > .slide-element.text')).toHaveCount(1);
  const ed = await openEditor(page, 0);
  await ed.press('Control+End');
  await ed.press('Shift+Home');
  await ed.press('Backspace');
  await ed.press('ArrowUp');
  await ed.press('End');
  await page.keyboard.type('Q');
  await ed.blur();
  await page.waitForTimeout(800);
  const obj = (await firstRun(page))[0];
  const first = obj.paragraphs[0].runs;
  const last = first[first.length - 1];
  expect(last.text).toContain('Q');
  expect(last.color).toBe('#FF0000');
  expect(last.italic).toBeFalsy();
});


// Additional negative controls.
test('B14 toolbar Bold toggled BEFORE deleting wins over remembered bold (precedence)', async ({ page }) => {
  await loadDeck(page);
  const ed = await openEditor(page, 1); // Plain White, bold run
  await ed.press('Control+End');
  await page.locator('.rich-bar button:has(b)').click(); // pending bold:false at a collapsed caret
  await ed.press('Shift+Home');
  await ed.press('Backspace');
  await page.keyboard.type('T');
  await ed.blur();
  await page.waitForTimeout(800);
  const run = runOf((await firstRun(page))[1]);
  expect(run.text).toBe('T');
  expect(run.bold).toBeFalsy();
});

test('B15 a stale delete-position must not suppress a later toolbar style', async ({ page }) => {
  const two = { schemaVersion: 1, title: 'style retention', locale: 'en-US', slides: [{ title: 's', background: '#152439', objects: [
    { type: 'text', x: 60, y: 40, w: 700, h: 220, text: 'AAA\nBBB', fontSize: 44, color: '#1A2943',
      paragraphs: [{ runs: [{ text: 'AAA', color: '#FF0000', fontSize: 44 }] }, { runs: [{ text: 'BBB', color: '#00AAFF', fontSize: 44 }] }] },
  ] }] };
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await page.locator('#importFile').setInputFiles({ name: 's.aistudio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(two)) });
  await expect(page.locator('#slideCanvas > .slide-element.text')).toHaveCount(1);
  const ed = await openEditor(page, 0);
  await ed.press('Control+End');
  await ed.press('Shift+Home');
  await ed.press('Backspace');       // para 2 emptied, delete position remembered
  await page.keyboard.type('Q');     // consumes it
  await ed.press('ArrowUp');
  await ed.press('End');
  await page.locator('.rich-bar button:has(b)').click(); // toolbar bold pending at a new position
  await page.keyboard.type('W');
  await ed.blur();
  await page.waitForTimeout(800);
  const obj = (await firstRun(page))[0];
  const runs = obj.paragraphs[0].runs;
  const w = runs.find((r) => r.text.includes('W'));
  expect(w && w.bold).toBe(true);
});
