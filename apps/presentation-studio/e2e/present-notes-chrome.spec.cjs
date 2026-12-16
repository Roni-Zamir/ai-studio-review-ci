// Present with speaker notes: the interface warning follows the UI language direction (not the deck's), and the slide counter never overlaps the notes text.
const { test, expect } = require('@playwright/test');
const ready = page => page.waitForFunction(() => document.querySelector('#projectsBtn').textContent.includes('(1)'));
for (const lang of ['he', 'en']) {
  test(`notes warning direction and counter clearance (${lang} UI, Hebrew sample deck)`, async ({ page }) => {
    await page.goto('/'); await ready(page);
    if (lang === 'en') await page.locator('#langBtn').click();
    await page.locator('#presentBtn').click();
    await page.keyboard.press('n');
    const panel = page.locator('#presentNotes');
    await expect(panel).toBeVisible();
    const head = panel.locator('div').first();
    expect(await head.evaluate(el => getComputedStyle(el).direction)).toBe(lang === 'he' ? 'rtl' : 'ltr');
    const boxes = await page.evaluate(() => {
      const r = el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
      const p = document.querySelector('#presentNotes');
      const body = p.children[1];
      const counter = [...document.querySelectorAll('#presentOverlay > div')].find(d => /Slide|שקופית/.test(d.textContent) && d !== p && !d.id);
      const range = document.createRange(); range.selectNodeContents(body);
      return { text: r(range.getBoundingClientRect ? { getBoundingClientRect: () => range.getBoundingClientRect() } : body), counter: r(counter) };
    });
    const overlap = !(boxes.text.bottom <= boxes.counter.top || boxes.counter.bottom <= boxes.text.top || boxes.text.right <= boxes.counter.left || boxes.counter.right <= boxes.text.left);
    expect(overlap).toBe(false);
  });
}

// Claim: at the bottom of the scroll the LAST line is readable (clear of the counter). While scrolled mid-way, text can still pass behind the counter.
const longDeck = notes => ({ schemaVersion: 1, title: 'Notes deck', locale: 'en-US', slides: [{ id: 's1', title: 'One', notes, objects: [{ id: 't1', type: 'text', x: 60, y: 60, w: 600, h: 120, text: 'Hello', fontSize: 40, color: '#111111' }] }] });
for (const [lang, w, h] of [['he', 1280, 720], ['en', 360, 640]]) {
  test(`long wrapped notes: last line clear of the counter at the bottom (${lang} UI, ${w}px, English deck)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/'); await ready(page);
    if (lang === 'en') await page.locator('#langBtn').click();
    const notes = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}: a deliberately long note sentence that must wrap across several lines on a narrow screen to test the bottom of the scroll.`).join('\n');
    await page.locator('#welcomePaste').click();
    await page.locator('.modal textarea').fill(JSON.stringify(longDeck(notes)));
    await page.locator('.modal-primary').click();
    await page.waitForFunction(() => document.querySelector('#projectsBtn').textContent.includes('(2)'));
    await page.locator('#presentBtn').click();
    await page.keyboard.press('n');
    const panel = page.locator('#presentNotes');
    await expect(panel).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('End');
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const P = document.querySelector('#presentNotes');
      const range = document.createRange(); range.selectNodeContents(P.children[1]);
      const rects = [...range.getClientRects()]; const last = rects[rects.length - 1];
      const counter = [...document.querySelectorAll('#presentOverlay > div')].find(d => /Slide|שקופית/.test(d.textContent) && !d.id).getBoundingClientRect();
      return { atBottom: Math.abs(P.scrollTop - (P.scrollHeight - P.clientHeight)) <= 1, scrollable: P.scrollHeight > P.clientHeight, lastBottom: last.bottom, counterTop: counter.top, head: getComputedStyle(P.children[0]).direction, body: getComputedStyle(P.children[1]).direction };
    });
    expect(r.scrollable).toBe(true);
    expect(r.atBottom).toBe(true);
    expect(r.lastBottom).toBeLessThanOrEqual(r.counterTop);
    expect(r.head).toBe(lang === 'he' ? 'rtl' : 'ltr');
    expect(r.body).toBe('ltr');
  });
}
