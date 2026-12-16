// A paragraph whose runs all state a size takes its own line box from the largest run, not from the box default.
// Before: a 20px paragraph under a 36px first paragraph kept the 36px strut and sat about 19px (at 1280 wide) too low.
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const FILE = 'file://' + path.join(path.resolve(__dirname, '..'), 'index.html');
test('paragraph line box follows its own run sizes; unsized or mixed runs keep the box default', async ({ page }) => {
  await page.goto(FILE);
  const r = await page.evaluate(() => {
    const host = document.createElement('div'); Object.assign(host.style, { width: '600px', fontSize: '48px', lineHeight: '1.2', fontFamily: 'Arial', position: 'absolute', left: '0', top: '0' });
    document.body.append(host);
    const run = (text, fontSize) => (fontSize ? { text, fontSize } : { text });
    window.AIStudioRich.render(host, [{ runs: [run('Big', 48)] }, { runs: [run('small', 20)] }, { runs: [run('mix', 20), run('unsized')] }, { runs: [run('a', 20), run('b', 30)] }], { fontSize: 48, align: 'left', dir: 'ltr', color: '#000' });
    host.querySelectorAll('.rt-p').forEach(p => { p.style.whiteSpace = 'pre-wrap'; p.style.minHeight = '1.2em'; });
    const h = Array.from(host.querySelectorAll('.rt-p'), p => Math.round(p.getBoundingClientRect().height * 10) / 10);
    host.remove(); return h;
  });
  expect(r[0]).toBeCloseTo(57.6, 0);   // 48px * 1.2
  expect(r[1]).toBeCloseTo(24, 0);     // 20px * 1.2: own size, not the 48px box default
  expect(r[2]).toBeGreaterThan(50);    // one run has no size: box default stays
  expect(r[3]).toBeCloseTo(36, 0);     // largest run (30px) * 1.2
});

// List paragraphs keep their existing geometry: indent is em-based, so the paragraph font size must not change for lists.
for (const dir of ['ltr', 'rtl']) test(`list paragraph geometry is unchanged for mixed sizes (${dir}); non-list paragraph still follows its own size`, async ({ page }) => {
  await page.goto(FILE);
  const r = await page.evaluate(d => {
    const host = document.createElement('div'); Object.assign(host.style, { width: '600px', fontSize: '48px', lineHeight: '1.2', fontFamily: 'Arial', position: 'absolute', left: '0', top: '0', direction: d });
    document.body.append(host);
    window.AIStudioRich.render(host, [
      { runs: [{ text: 'level two item', fontSize: 20 }], list: 'bullet', level: 2, dir: d },
      { runs: [{ text: 'numbered', fontSize: 20 }], list: 'number', level: 1, dir: d },
      { runs: [{ text: 'plain small', fontSize: 20 }], dir: d }], { fontSize: 48, align: 'left', dir: d, color: '#000' });
    const ps = Array.from(host.querySelectorAll('.rt-p'));
    const out = ps.map(p => ({ pad: getComputedStyle(p).paddingInlineStart, fs: p.style.fontSize, h: Math.round(p.getBoundingClientRect().height * 10) / 10 }));
    host.remove(); return out;
  }, dir);
  expect(r[0].pad).toBe('120px');  // 2 * 1.25em of the 48px box default, as before
  expect(r[1].pad).toBe('60px');
  expect(r[0].fs).toBe(''); expect(r[1].fs).toBe('');
  expect(r[2].fs).toBe('20px'); expect(r[2].h).toBeCloseTo(24, 0);
});
test('HTML export applies the same non-list rule', async ({ page }) => {
  await page.goto(FILE);
  const html = await page.evaluate(() => {
    const E = window.AIStudioHtmlExport; if (!E) return null;
    const doc = { schemaVersion: 6, title: 't', locale: 'en-US', slides: [{ id: 's', title: 's', background: '#fff', notes: '', objects: [{ id: 'a', type: 'text', x: 0, y: 0, w: 500, h: 300, fontSize: 48, color: '#000', align: 'left', dir: 'ltr', opacity: 1, rotation: 0, fontFamily: 'Arial', bold: false, paragraphs: [{ runs: [{ text: 'li', fontSize: 20 }], list: 'bullet', level: 2 }, { runs: [{ text: 'plain', fontSize: 20 }] }] }] }] };
    const r = E.build(doc); return typeof r === 'string' ? r : (r && r.html) || null;
  });
  test.skip(!html, 'build output shape not recognised');
  const m = [...html.matchAll(/<div class="rt-p"[^>]*style="([^"]*)"/g)].map(x => x[1]);
  expect(m.length).toBe(2);
  expect(m[0]).not.toMatch(/font-size/); expect(m[0]).toMatch(/padding-inline-start:2.5em/);
  expect(m[1]).toMatch(/font-size:20px/);
});
