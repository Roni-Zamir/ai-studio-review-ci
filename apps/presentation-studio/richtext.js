/* AI Studio rich text model: paragraphs of styled runs and optional lists.
 * Pure functions plus small DOM helpers. Browser and Node compatible (Node tests use the pure part only).
 * The model is the source of truth. Offsets count characters; a paragraph break counts 1, a soft line break
 * (U+2028 inside a run) counts 1. Text is in logical order, the browser applies bidi when it paints.
 */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioRich = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const LIMITS = Object.freeze({ runs: 4000, paragraphs: 2000, text: 8000 });
  const SOFT = '\u2028';
  const FONTS = ['Arial', 'Aptos', 'Calibri', 'David', 'Tahoma', 'Segoe UI'];
  const STYLE_KEYS = ['bold', 'italic', 'underline', 'strike', 'highlight', 'color', 'fontSize', 'fontFamily', 'baseline', 'link'];
  const PARA_KEYS = ['align', 'dir', 'list', 'level', 'listStyle', 'listStart'];
  const MAX_LEVEL = 2;
  const isList = value => value === 'bullet' || value === 'number';
  // K135: marker style. Bullets: disc (absent), circle, square, dash. Numbers: decimal (absent), alpha, roman (lower case).
  const LIST_STYLES = Object.freeze({ bullet: ['circle', 'square', 'dash'], number: ['alpha', 'roman'] });
  const BULLET_CHARS = Object.freeze({ disc: '\u2022', circle: '\u25E6', square: '\u25AA', dash: '\u2013' });
  // K140: paragraph.listStart, an integer 2..999 on a numbered paragraph; it restarts the count there (absent = continue, or 1 at a run start).
  const isListStart = v => Number.isInteger(v) && v >= 2 && v <= 999;
  const isListStyle = (list, value) => !!LIST_STYLES[list] && LIST_STYLES[list].includes(value);
  const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  function numberText(n, style) {
    if (style === 'alpha') { let t = '', k = n; while (k > 0) { k -= 1; t = String.fromCharCode(97 + (k % 26)) + t; k = Math.floor(k / 26); } return t + '.'; }
    if (style === 'roman') { let t = '', k = n; for (const [v, r] of ROMAN) while (k >= v) { t += r; k -= v; } return t + '.'; }
    return n + '.';
  }
  function markerText(para, n) { return para.list === 'bullet' ? BULLET_CHARS[para.listStyle] || BULLET_CHARS.disc : numberText(n, para.listStyle); }
  const isLevel = value => Number.isInteger(value) && value >= 0 && value <= MAX_LEVEL;
  const levelOf = para => para.level ?? 0;
  const MARKER_CSS = '.rt-p[data-marker]::before{content:attr(data-marker);display:inline-block;direction:ltr;unicode-bidi:isolate;margin-right:.35em;color:var(--rt-marker-color,currentColor);font-size:var(--rt-marker-size,1em);user-select:none}'
    + '.rt-p[data-marker]:dir(rtl)::before{margin-left:.35em;margin-right:0}';
  const HEX = /^#[0-9A-Fa-f]{6}$/;
  // eslint-disable-next-line no-control-regex
  const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
  /* K179: one text cleaner for every user-data field (deck, slide, object text, rich-text runs, alt text, notes, comments). Removes C0 controls except tab, LF and CR, DEL and C1, bidi embeddings, overrides and isolates (U+202A-202E, U+2066-2069), the BOM and lone surrogates, then NFC. LRM, RLM, ZWJ and ZWNJ stay (Hebrew and emoji text). */
  const STRIP_CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
  const cleanText = s => { if (typeof s !== 'string') return ''; if (/^[\x20-\x7E\t\n\r]*$/.test(s)) return s; return s.replace(LONE_SURROGATE, '').replace(STRIP_CONTROLS, '').normalize('NFC'); };
  const cutText = (s, limit) => { const c = cleanText(s); return (c.length > limit ? c.slice(0, limit) : c).replace(LONE_SURROGATE, ''); };

  // K153: run link. https URL (no credentials, no spaces, at most 2000 characters) or '#slide:N' (N = 1..9999). Nothing else is kept.
  const isLink = v => {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    if (/^#slide:[1-9][0-9]{0,3}$/.test(s)) return true;
    if (s.length > 2000 || /[\s\u0000-\u001f\u007f\u2028\u2029]/.test(s) || !/^https:\/\//i.test(s)) return false;
    try { const u = new URL(s); return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password; } catch (e) { return false; }
  };
  const clampNum = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function cleanStyle(source) {
    const out = {};
    if (!source || typeof source !== 'object') return out;
    if (source.bold === true) out.bold = true;
    if (source.italic === true) out.italic = true;
    if (source.underline === true) out.underline = true;
    if (source.strike === true) out.strike = true;
    if (typeof source.highlight === 'string' && HEX.test(source.highlight)) out.highlight = source.highlight.toUpperCase();
    if (isLink(source.link)) out.link = source.link.trim();
    if (source.baseline === 'super' || source.baseline === 'sub') out.baseline = source.baseline;
    if (typeof source.color === 'string' && HEX.test(source.color)) out.color = source.color.toUpperCase();
    if (typeof source.fontSize === 'number' && Number.isFinite(source.fontSize)) out.fontSize = Math.round(clampNum(source.fontSize, 12, 120) * 10) / 10;
    if (typeof source.fontFamily === 'string' && FONTS.includes(source.fontFamily)) out.fontFamily = source.fontFamily;
    return out;
  }
  const sameStyle = (a, b) => STYLE_KEYS.every(k => a[k] === b[k]);
  const styleOf = run => { const s = {}; for (const k of STYLE_KEYS) if (run[k] !== undefined) s[k] = run[k]; return s; };
  const runLen = run => run.text.length;
  const paraLen = p => p.runs.reduce((n, r) => n + runLen(r), 0);
  const length = paras => paras.reduce((n, p, i) => n + paraLen(p) + (i ? 1 : 0), 0);

  function mergeRuns(runs) {
    const out = [];
    for (const run of runs) {
      if (!run.text) continue;
      const last = out[out.length - 1];
      if (last && sameStyle(last, run)) last.text += run.text;
      else out.push({ ...run });
    }
    return out;
  }

  // The only gate: every read and write path passes stored or imported paragraphs through here.
  // Returns canonical paragraphs, or null when the input is not an array. Problems are added to `warnings`.
  function normalize(input, warnings = [], adjustments) {
    if (!Array.isArray(input)) return null;
    const warn = m => { if (!warnings.includes(m)) warnings.push(m); };
    const paras = [];
    let runs = 0;
    let chars = 0;
    for (const source of input) {
      if (paras.length >= LIMITS.paragraphs) { warn('Rich text was cut at ' + LIMITS.paragraphs + ' paragraphs'); break; }
      if (!source || typeof source !== 'object' || !Array.isArray(source.runs)) { warn('A text paragraph was malformed and was dropped'); continue; }
      const para = { runs: [] };
      if (['left', 'center', 'right'].includes(source.align)) para.align = source.align;
      if (['rtl', 'ltr', 'auto'].includes(source.dir)) para.dir = source.dir;
      if (Object.hasOwn(source, 'list')) {
        if (isList(source.list)) para.list = source.list;
        else {
          warn('An invalid list type was dropped');
          if (adjustments) adjustments.style++;
        }
      }
      if (Object.hasOwn(source, 'level')) {
        if (para.list && isLevel(source.level)) para.level = source.level;
        else {
          warn('An invalid or unattached list level was dropped');
          if (adjustments) adjustments.style++;
        }
      }
      if (Object.hasOwn(source, 'listStyle')) {
        if (para.list && isListStyle(para.list, source.listStyle)) para.listStyle = source.listStyle;
        else {
          warn('An invalid or unattached list style was dropped');
          if (adjustments) adjustments.style++;
        }
      }
      if (Object.hasOwn(source, 'listStart')) {
        if (para.list === 'number' && isListStart(source.listStart)) para.listStart = source.listStart;
        else {
          warn('An invalid or unattached list start number was dropped');
          if (adjustments) adjustments.style++;
        }
      }
      for (const run of source.runs) {
        if (!run || typeof run !== 'object' || typeof run.text !== 'string') { warn('A text run was malformed and was dropped'); continue; }
        if (Object.hasOwn(run, 'link') && !isLink(run.link)) { warn('An invalid link was dropped (only https links and #slide:N are kept)'); if (adjustments) adjustments.style++; }
        let text = cleanText(run.text).replace(/\r\n|\r|\n/g, SOFT);
        if (!text) continue;
        if (runs >= LIMITS.runs) { warn('Rich text was cut at ' + LIMITS.runs + ' runs'); text = ''; break; }
        const room = LIMITS.text - chars - (paras.length ? 1 : 0);
        if (text.length > room) { text = text.slice(0, Math.max(0, room)); warn('Rich text was cut at ' + LIMITS.text + ' characters'); }
        if (!text) break;
        runs += 1;
        chars += text.length;
        para.runs.push({ text, ...cleanStyle(run) });
      }
      para.runs = mergeRuns(para.runs);
      chars += paras.length ? 1 : 0;
      paras.push(para);
    }
    return paras.length ? paras : [{ runs: [] }];
  }

  const plainText = paras => paras.map(p => p.runs.map(r => r.text).join('').split(SOFT).join('\n')).join('\n');

  function fromPlain(text, style) {
    const s = cleanStyle(style);
    return normalize(cleanText(String(text)).split(/\r\n|\r|\n/).map(line => ({ runs: line ? [{ text: line, ...s }] : [] })));
  }

  function clone(paras) { return paras.map(p => ({ ...p, runs: p.runs.map(r => ({ ...r })) })); }

  // paragraph index and offset inside it for a document offset (end-of-paragraph wins at a boundary)
  function locate(paras, offset) {
    let rest = clampNum(offset, 0, length(paras));
    for (let i = 0; i < paras.length; i += 1) {
      const n = paraLen(paras[i]);
      if (rest <= n) return { p: i, o: rest };
      rest -= n + 1;
    }
    const last = paras.length - 1;
    return { p: last, o: paraLen(paras[last]) };
  }

  function splitParaAt(para, o) {
    const left = [];
    const right = [];
    let pos = 0;
    for (const run of para.runs) {
      const end = pos + run.text.length;
      if (end <= o) left.push({ ...run });
      else if (pos >= o) right.push({ ...run });
      else { left.push({ ...run, text: run.text.slice(0, o - pos) }); right.push({ ...run, text: run.text.slice(o - pos) }); }
      pos = end;
    }
    return [left, right];
  }

  // style a typed character inherits: the run to its left in the same paragraph, else the run to its right
  function inheritStyle(para, o) {
    let pos = 0;
    let right = null;
    for (const run of para.runs) {
      const end = pos + run.text.length;
      if (o > pos && o <= end) return styleOf(run);
      if (o <= pos && !right) right = run;
      pos = end;
    }
    return right ? styleOf(right) : {};
  }

  function caretStyle(paras, offset) {
    const { p, o } = locate(paras, offset);
    return inheritStyle(paras[p], o);
  }

  // Composition commit: merge caret + pending-at-caret (when valid) for collapsed insertion only.
  function compCaptureStyle(paras, selStart, selEnd, pending, pendingAt) {
    if (selStart !== selEnd) return null;
    const fromCaret = caretStyle(paras, selStart);
    const fromPending = pendingAt === selStart && pending ? cleanStyle(pending) : {};
    const merged = { ...fromCaret, ...fromPending };
    return Object.keys(merged).length ? merged : null;
  }

  // After IME syncText, style exactly the inserted span at the original caret offset.
  function compInsertStyleAfterSync(beforeParas, nextParas, caretStart, style) {
    if (style == null || !Object.keys(style).length) return nextParas;
    const oldLen = length(beforeParas);
    const newLen = length(nextParas);
    const delta = newLen - oldLen;
    if (delta <= 0) return nextParas;
    return applyStyle(nextParas, caretStart, caretStart + delta, style);
  }

  // Replace [start, end) with text. "\n" in the inserted text starts a new paragraph. Soft breaks arrive as U+2028.
  function replaceRange(paras, start, end, insert, style) {
    const total = length(paras);
    let s = clampNum(start, 0, total);
    let e = clampNum(end, 0, total);
    if (e < s) [s, e] = [e, s];
    const a = locate(paras, s);
    const b = locate(paras, e);
    const style0 = style ? cleanStyle(style) : inheritStyle(paras[a.p], a.o);
    const [headLeft] = splitParaAt(paras[a.p], a.o);
    const [, tailRight] = splitParaAt(paras[b.p], b.o);
    const lines = String(insert || '').replace(CONTROL, '').split(/\r\n|\r|\n/);
    const mid = lines.map(line => (line ? [{ text: line, ...style0 }] : []));
    const out = paras.slice(0, a.p).map(p => ({ ...p, runs: p.runs.map(r => ({ ...r })) }));
    const proto = paras[a.p];
    mid.forEach((runs, i) => {
      let all = runs;
      if (i === 0) all = [...headLeft, ...all];
      if (i === mid.length - 1) all = [...all, ...tailRight];
      out.push({ ...proto, runs: mergeRuns(all) });
    });
    for (let i = b.p + 1; i < paras.length; i += 1) out.push({ ...paras[i], runs: paras[i].runs.map(r => ({ ...r })) });
    return normalize(out);
  }

  function enter(paras, start, end, style) {
    const { p } = locate(paras, start);
    if (start === end && paras[p].list && !paraLen(paras[p])) {
      return { paras: applyPara(paras, start, end, { list: null }), caret: start };
    }
    return { paras: replaceRange(paras, start, end, '\n', style), caret: Math.min(start, end) + 1 };
  }

  // A null result tells the editor to handle ordinary character/range deletion.
  function backspaceList(paras, start, end) {
    if (start !== end) return null;
    const { p, o } = locate(paras, start);
    return o === 0 && paras[p].list ? applyPara(paras, start, end, { list: null }) : null;
  }

  function indentList(paras, start, end, delta) {
    const a = locate(paras, Math.min(start, end)).p;
    const b = locate(paras, Math.max(start, end)).p;
    return paras.map((p, i) => {
      if (!p.list || i < a || i > b) return p;
      const level = clampNum(levelOf(p) + delta, 0, MAX_LEVEL);
      return level === levelOf(p) ? p : { ...p, level };
    });
  }

  function listNumbers(paras) {
    const counts = [];
    return paras.map(para => {
      if (!para.list) { counts.length = 0; return null; }
      const level = levelOf(para);
      if (para.list === 'bullet') {
        counts.length = Math.min(counts.length, level);
        return null;
      }
      counts.length = level + 1;
      if (isListStart(para.listStart)) return counts[level] = para.listStart;
      return counts[level] = (counts[level] || 0) + 1;
    });
  }

  // patch: style keys to set; a key set to null removes it. Returns new paragraphs.
  function applyStyle(paras, start, end, patch) {
    const total = length(paras);
    const s = clampNum(Math.min(start, end), 0, total);
    const e = clampNum(Math.max(start, end), 0, total);
    if (s === e) return clone(paras);
    const clean = {};
    for (const k of STYLE_KEYS) {
      if (!(k in patch)) continue;
      if (patch[k] === null) clean[k] = null;
      else { const one = cleanStyle({ [k]: patch[k] }); if (k in one) clean[k] = one[k]; }
    }
    let pos = 0;
    const out = paras.map((para, i) => {
      if (i) pos += 1;
      const runs = [];
      for (const run of para.runs) {
        const rs = pos;
        const re = pos + run.text.length;
        pos = re;
        const lo = Math.max(rs, s);
        const hi = Math.min(re, e);
        if (lo >= hi) { runs.push({ ...run }); continue; }
        if (lo > rs) runs.push({ ...run, text: run.text.slice(0, lo - rs) });
        const mid = { ...run, text: run.text.slice(lo - rs, hi - rs) };
        for (const k of Object.keys(clean)) { if (clean[k] === null) delete mid[k]; else mid[k] = clean[k]; }
        runs.push(mid);
        if (hi < re) runs.push({ ...run, text: run.text.slice(hi - rs) });
      }
      return { ...para, runs: mergeRuns(runs) };
    });
    return normalize(out);
  }

  // K131: one-shot text rewrite over [start, end), like PowerPoint's Change Case. Runs are split at the selection bounds so only the selected characters change; run styles are kept. fn(slice, previousCharacter).
  function mapText(paras, start, end, fn) {
    const total = length(paras);
    const s = clampNum(Math.min(start, end), 0, total);
    const e = clampNum(Math.max(start, end), 0, total);
    if (s === e) return clone(paras);
    const full = docText(paras);
    let pos = 0;
    const out = paras.map((para, i) => {
      if (i) pos += 1;
      const runs = [];
      for (const run of para.runs) {
        const rs = pos;
        const re = pos + run.text.length;
        pos = re;
        const lo = Math.max(rs, s);
        const hi = Math.min(re, e);
        if (lo >= hi) { runs.push({ ...run }); continue; }
        if (lo > rs) runs.push({ ...run, text: run.text.slice(0, lo - rs) });
        runs.push({ ...run, text: fn(run.text.slice(lo - rs, hi - rs), lo > 0 ? full[lo - 1] : '') });
        if (hi < re) runs.push({ ...run, text: run.text.slice(hi - rs) });
      }
      return { ...para, runs: mergeRuns(runs) };
    });
    return normalize(out);
  }
  // The Word/PowerPoint cycle, decided once from the whole selected text: mixed or Title goes UPPER, UPPER goes lower, lower goes Title. Hebrew has no case and is untouched.
  function caseFn(t) {
    if (!/[A-Za-z]/.test(t)) return (x) => x;
    if (t === t.toUpperCase()) return (x) => x.toLowerCase();
    if (t === t.toLowerCase()) return (x, prev) => (prev + x).replace(/(^|[^\p{L}])(\p{L})/gu, (m, p, c) => p + c.toUpperCase()).slice(prev.length);
    return (x) => x.toUpperCase();
  }
  function changeCase(paras, start, end) {
    const total = length(paras);
    const s = clampNum(Math.min(start, end), 0, total);
    const e = clampNum(Math.max(start, end), 0, total);
    return mapText(paras, s, e, caseFn(docText(paras).slice(s, e)));
  }

  // Common style over [start, end): per key a value, or 'mixed'. Toolbar state.
  function styleAcross(paras, start, end, defaults = {}) {
    const total = length(paras);
    const s = clampNum(Math.min(start, end), 0, total);
    const e = clampNum(Math.max(start, end), 0, total);
    const seen = [];
    let pos = 0;
    paras.forEach((para, i) => {
      if (i) pos += 1;
      for (const run of para.runs) {
        const rs = pos;
        const re = pos + run.text.length;
        pos = re;
        if (s === e ? (s > rs && s <= re) || (s === rs && rs === 0) : Math.max(rs, s) < Math.min(re, e)) seen.push(run);
      }
    });
    if (!seen.length) return Object.fromEntries(STYLE_KEYS.map(k => [k, defaults[k]]));
    const out = {};
    for (const k of STYLE_KEYS) {
      const values = seen.map(r => (r[k] === undefined ? defaults[k] : r[k]));
      out[k] = values.every(v => v === values[0]) ? values[0] : 'mixed';
    }
    return out;
  }

  // Effective styles for every run: the single input both the canvas PNG path and the PPTX writer use.
  function resolve(paras, defaults) {
    return paras.map(p => ({
      align: p.align || defaults.align,
      dir: p.dir || defaults.dir,
      runs: p.runs.map(r => ({
        text: r.text,
        bold: r.bold !== undefined ? r.bold : !!defaults.bold,
        italic: !!r.italic,
        underline: !!r.underline,
        strike: !!r.strike,
        ...(r.link ? { link: r.link } : {}),
        ...(r.baseline === 'super' || r.baseline === 'sub' ? { baseline: r.baseline } : {}),
        color: r.color || defaults.color,
        fontSize: r.fontSize || defaults.fontSize,
        fontFamily: r.fontFamily || defaults.fontFamily || 'Arial',
      })),
    }));
  }

  // ---------- DOM helpers (browser only) ----------
  function render(container, paras, defaults, doc) {
    const d = doc || container.ownerDocument;
    container.replaceChildren();
    const numbers = listNumbers(paras);
    paras.forEach((para, i) => {
      const el = d.createElement('div');
      el.dataset.p = String(i);
      el.className = 'rt-p';
      el.dir = para.dir || defaults.dir || 'auto';
      el.style.textAlign = para.align || defaults.align || 'right';
      if (para.list) {
        el.dataset.marker = markerText(para, numbers[i]);
        el.style.paddingInlineStart = levelOf(para) * 1.25 + 'em';
        const first = para.runs[0];
        if (first?.color) el.style.setProperty('--rt-marker-color', first.color);
        if (first?.fontSize) el.style.setProperty('--rt-marker-size', first.fontSize + 'px');
      }
      // The paragraph's line box (strut) takes its own text size, not the box default, when every run states a size: otherwise a
      // small paragraph under a large first paragraph keeps the large strut and sits too low. Mixed or unsized runs keep the box default.
      // Non-list paragraphs only: list indent and marker geometry are em-based, so changing a list paragraph's font size would move them.
      if (!para.list && para.runs.length && para.runs.every(r => typeof r.fontSize === 'number' && r.fontSize > 0)) el.style.fontSize = Math.max(...para.runs.map(r => r.fontSize)) + 'px';
      if (!para.runs.length) el.appendChild(d.createElement('br'));
      para.runs.forEach((run, j) => {
        const span = d.createElement('span');
        span.dataset.r = String(j);
        if (run.bold) span.style.fontWeight = '750';
        if (run.italic) span.style.fontStyle = 'italic';
        const deco = []; if (run.underline) deco.push('underline'); if (run.strike) deco.push('line-through'); if (run.link && !run.underline) deco.push('underline'); if (run.link) span.dataset.link = run.link; if (deco.length) span.style.textDecoration = deco.join(' ');
        if (run.highlight) span.style.background = run.highlight;
        if (run.color) span.style.color = run.color;
        if (run.fontSize) span.style.fontSize = run.fontSize + 'px';
        if (run.fontFamily) span.style.fontFamily = run.fontFamily;
        if (run.baseline === 'super' || run.baseline === 'sub') { span.style.verticalAlign = run.baseline; span.style.fontSize = '0.75em'; } /* after the px size so the em size wins */
        run.text.split(SOFT).forEach((piece, k) => {
          if (k) { const br = d.createElement('br'); br.dataset.soft = '1'; span.appendChild(br); }
          if (piece) span.appendChild(d.createTextNode(piece));
        });
        el.appendChild(span);
      });
      container.appendChild(el);
    });
  }

  // characters before (node, offset) inside a paragraph element
  function measure(pEl, node, nodeOffset) {
    let count = 0;
    let done = false;
    const walk = n => {
      if (done) return;
      if (n === node) {
        if (n.nodeType === 3) count += nodeOffset;
        else for (let i = 0; i < nodeOffset && i < n.childNodes.length; i += 1) count += contentLen(n.childNodes[i]);
        done = true;
        return;
      }
      if (n.nodeType === 3) { count += n.nodeValue.length; return; }
      if (n.nodeType === 1 && n.dataset && n.dataset.soft) { count += 1; return; }
      for (const c of n.childNodes) { walk(c); if (done) return; }
    };
    walk(pEl);
    return count;
  }
  function contentLen(n) {
    if (n.nodeType === 3) return n.nodeValue.length;
    if (n.nodeType === 1 && n.dataset && n.dataset.soft) return 1;
    let c = 0;
    for (const k of n.childNodes) c += contentLen(k);
    return c;
  }

  function domToOffset(container, paras, node, nodeOffset) {
    const starts = [];
    let acc = 0;
    paras.forEach((p, i) => { starts.push(acc); acc += paraLen(p) + 1; });
    if (node === container) {
      const i = clampNum(nodeOffset, 0, paras.length);
      return i >= paras.length ? length(paras) : starts[i];
    }
    let el = node.nodeType === 1 ? node : node.parentNode;
    while (el && el !== container && !(el.dataset && el.dataset.p !== undefined && el.parentNode === container)) el = el.parentNode;
    if (!el || el === container) return length(paras);
    const i = Number(el.dataset.p);
    return Math.min(starts[i] + measure(el, node, nodeOffset), starts[i] + paraLen(paras[i]));
  }

  function offsetToDom(container, paras, offset) {
    const { p, o } = locate(paras, offset);
    const el = container.children[p];
    if (!el) return { node: container, offset: container.childNodes.length };
    let rest = o;
    let result = null;
    const walk = n => {
      if (result) return;
      if (n.nodeType === 3) {
        if (rest <= n.nodeValue.length) { result = { node: n, offset: rest }; return; }
        rest -= n.nodeValue.length;
        return;
      }
      if (n.nodeType === 1 && n.dataset && n.dataset.soft) {
        if (rest === 0) { result = { node: n.parentNode, offset: Array.prototype.indexOf.call(n.parentNode.childNodes, n) }; return; }
        rest -= 1;
        return;
      }
      for (const c of n.childNodes) { walk(c); if (result) return; }
    };
    walk(el);
    return result || { node: el, offset: el.childNodes.length };
  }

  // Untrusted HTML (clipboard) to paragraphs. Supported: bold, italic, underline, color, font size, font family,
  // paragraph and line breaks. Everything else is reduced to its text. Scripts and styles are skipped entirely.
  const BLOCK = new Set(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'TABLE']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'TITLE', 'META', 'LINK']);
  function cssColor(value) {
    if (!value) return undefined;
    const v = String(value).trim();
    if (HEX.test(v)) return v.toUpperCase();
    const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v);
    if (short) return ('#' + short[1] + short[1] + short[2] + short[2] + short[3] + short[3]).toUpperCase();
    const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(v);
    if (!m) return undefined;
    return '#' + [m[1], m[2], m[3]].map(x => clampNum(Number(x), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  function fromHtml(html, doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const Parser = d?.defaultView?.DOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!d || !Parser) return null;
    const parsed = new Parser().parseFromString(String(html).slice(0, 400000), 'text/html');
    const paras = [];
    let runs = [];
    const flush = item => {
      if (runs.length) {
        paras.push({ runs, ...(item && !item.used ? item.attributes : {}) });
        if (item) item.used = true;
        runs = [];
      }
    };
    const walk = (node, style, lists = [], item = null) => {
      if (node.nodeType === 3) {
        const text = node.nodeValue.replace(/\s+/g, ' ');
        if (text) runs.push({ text, ...style });
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (SKIP.has(tag)) return;
      if (tag === 'BR') { runs.push({ text: SOFT, ...style }); return; }
      const next = { ...style };
      const css = node.style || {};
      if (tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(css.fontWeight || '')) next.bold = true;
      if (tag === 'I' || tag === 'EM' || css.fontStyle === 'italic') next.italic = true;
      if (tag === 'U' || /underline/.test(css.textDecoration || css.textDecorationLine || '')) next.underline = true;
      if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(css.textDecoration || css.textDecorationLine || '')) next.strike = true;
      if (tag === 'SUP' || css.verticalAlign === 'super') next.baseline = 'super'; else if (tag === 'SUB' || css.verticalAlign === 'sub') next.baseline = 'sub';
      const bgm = (css.backgroundColor || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (bgm) { const hx = '#' + [bgm[1], bgm[2], bgm[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('').toUpperCase(); if (hx !== '#000000' && HEX.test(hx)) next.highlight = hx; }
      const color = cssColor(css.color);
      if (color) next.color = color;
      const size = /^([\d.]+)(px|pt)$/.exec(css.fontSize || '');
      if (size) next.fontSize = Number(size[1]) * (size[2] === 'pt' ? 4 / 3 : 1);
      const family = String(css.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
      if (FONTS.includes(family)) next.fontFamily = family;
      if (tag === 'UL' || tag === 'OL') {
        flush(item);
        // An item containing only a nested list still has its own marker.
        if (item && !item.used) {
          paras.push({ runs: [], ...item.attributes });
          item.used = true;
        }
        const nested = [...lists, tag === 'UL' ? 'bullet' : 'number'];
        for (const child of node.children) walk(child, next, nested);
        flush(null);
        return;
      }
      if (tag === 'LI' && lists.length) {
        flush(item);
        const li = { attributes: { list: lists[lists.length - 1], level: Math.min(lists.length - 1, MAX_LEVEL) }, used: false };
        const children = Array.from(node.childNodes);
        for (const [index, child] of children.entries()) {
          if (child.nodeType === 3 && !child.nodeValue.trim() &&
              (!runs.length || BLOCK.has(children[index + 1]?.tagName))) continue;
          walk(child, next, lists, li);
        }
        flush(li);
        if (!li.used) paras.push({ runs: [], ...li.attributes });
        return;
      }
      const block = BLOCK.has(tag);
      if (block) flush(item);
      for (const child of node.childNodes) walk(child, next, lists, item);
      if (block) flush(item);
    };
    walk(parsed.body, {});
    flush(null);
    return normalize(paras);
  }

  // Replace [start, end) with whole paragraphs (clipboard). First pasted paragraph joins the text before the range,
  // the last joins the text after it; siblings keep their own styles.
  function insertRich(paras, start, end, pasted) {
    const total = length(paras);
    const s = clampNum(Math.min(start, end), 0, total);
    const e = clampNum(Math.max(start, end), 0, total);
    const a = locate(paras, s);
    const b = locate(paras, e);
    const [headLeft] = splitParaAt(paras[a.p], a.o);
    const [, tailRight] = splitParaAt(paras[b.p], b.o);
    const out = paras.slice(0, a.p).map(p => ({ ...p, runs: p.runs.map(r => ({ ...r })) }));
    pasted.forEach((para, i) => {
      let runs = para.runs.map(r => ({ ...r }));
      if (i === 0) runs = [...headLeft, ...runs];
      if (i === pasted.length - 1) runs = [...runs, ...tailRight];
      const next = { runs: mergeRuns(runs) };
      const source = i === 0 ? paras[a.p] : para;
      if (source.align) next.align = source.align;
      if (source.dir) next.dir = source.dir;
      // With no surviving prefix, a structured paste can supply the first item's list.
      const listSource = i === 0 && (headLeft.length || !para.list) ? source : para;
      if (listSource.list) {
        next.list = listSource.list;
        if (listSource.level !== undefined) next.level = listSource.level;
        if (listSource.listStyle !== undefined && listSource.list === next.list) next.listStyle = listSource.listStyle;
      }
      out.push(next);
    });
    for (let i = b.p + 1; i < paras.length; i += 1) out.push({ ...paras[i], runs: paras[i].runs.map(r => ({ ...r })) });
    return normalize(out);
  }

  // Text with "\n" between paragraphs and soft breaks kept as U+2028. Offsets match the model exactly.
  const docText = paras => paras.map(p => p.runs.map(r => r.text).join('')).join('\n');

  // Text of an editing surface, read back from the DOM (used after IME composition ends).
  function readDomText(container) {
    return Array.prototype.map.call(container.children, el => {
      let out = '';
      const walk = n => {
        if (n.nodeType === 3) out += n.nodeValue;
        else if (n.nodeType === 1 && n.dataset && n.dataset.soft) out += SOFT;
        else for (const c of n.childNodes) walk(c);
      };
      walk(el);
      return out.replace(CONTROL, '');
    }).join('\n');
  }

  // New model for a changed text, applying only the differing middle so every untouched run keeps its style.
  function syncText(paras, newText) {
    const oldText = docText(paras);
    if (oldText === newText) return paras;
    let p = 0;
    const max = Math.min(oldText.length, newText.length);
    while (p < max && oldText[p] === newText[p]) p += 1;
    let q = 0;
    while (q < max - p && oldText[oldText.length - 1 - q] === newText[newText.length - 1 - q]) q += 1;
    return replaceRange(paras, p, oldText.length - q, newText.slice(p, newText.length - q));
  }

  // Paragraph attributes for every paragraph the range touches (null removes the override).
  function applyPara(paras, start, end, patch) {
    const a = locate(paras, Math.min(start, end)).p;
    const b = locate(paras, Math.max(start, end)).p;
    return normalize(paras.map((p, i) => {
      if (i < a || i > b) return { ...p, runs: p.runs.map(r => ({ ...r })) };
      const next = { ...p, runs: p.runs.map(r => ({ ...r })) };
      for (const k of PARA_KEYS) if (Object.hasOwn(patch, k)) { if (patch[k] === null) delete next[k]; else next[k] = patch[k]; }
      if (!next.list) { delete next.level; delete next.listStyle; delete next.listStart; }
      else if (next.list !== 'number') delete next.listStart;
      else if (next.listStyle && (next.list !== p.list) && !Object.hasOwn(patch, 'listStyle')) delete next.listStyle;
      return next;
    }));
  }

  // One-shot marker style cycle for the list paragraphs the range touches: disc > circle > square > dash > disc, decimal > alpha > roman > decimal.
  // The next style is decided once from the first touched list paragraph of each type; non-list paragraphs are untouched. Returns null with no list paragraph.
  function cycleListStyle(paras, start, end) {
    const a = locate(paras, Math.min(start, end)).p;
    const b = locate(paras, Math.max(start, end)).p;
    const next = {};
    for (let i = a; i <= b; i += 1) {
      const t = paras[i].list;
      if (t && !(t in next)) { const order = [undefined, ...LIST_STYLES[t]]; next[t] = order[(order.indexOf(paras[i].listStyle) + 1) % order.length]; }
    }
    if (!Object.keys(next).length) return null;
    return normalize(paras.map((p, i) => {
      const q = { ...p, runs: p.runs.map(r => ({ ...r })) };
      if (i >= a && i <= b && p.list) { if (next[p.list] === undefined) delete q.listStyle; else q.listStyle = next[p.list]; }
      return q;
    }));
  }

  // K140: set (or clear with null/1) the start number on the first numbered paragraph the range touches. Returns null with no numbered paragraph.
  function setListStart(paras, start, end, value) {
    const a = locate(paras, Math.min(start, end)).p;
    const b = locate(paras, Math.max(start, end)).p;
    let at = -1;
    for (let i = a; i <= b; i += 1) if (paras[i].list === 'number') { at = i; break; }
    if (at < 0) return null;
    return normalize(paras.map((p, i) => {
      const q = { ...p, runs: p.runs.map(r => ({ ...r })) };
      if (i === at) { if (isListStart(value)) q.listStart = value; else delete q.listStart; }
      return q;
    }));
  }

  // Text offset (model units) of a DOM point inside an editing surface, read from the DOM itself.
  // Used after IME composition, when the DOM has moved ahead of the model.
  function domTextOffset(container, node, nodeOffset) {
    const len = n => {
      if (n.nodeType === 3) return n.nodeValue.replace(CONTROL, '').length;
      if (n.nodeType === 1 && n.dataset && n.dataset.soft) return 1;
      let t = 0;
      for (const c of n.childNodes) t += len(c);
      return t;
    };
    const kids = Array.prototype.slice.call(container.children);
    if (node === container) {
      let acc = 0;
      for (let i = 0; i < Math.min(nodeOffset, kids.length); i += 1) acc += len(kids[i]) + 1;
      return Math.max(0, Math.min(acc, kids.reduce((t, k) => t + len(k) + 1, 0) - 1));
    }
    let acc = 0;
    for (const el of kids) {
      if (el === node || el.contains(node)) {
        let res = 0;
        let done = false;
        const walk = n => {
          if (done) return;
          if (n === node) {
            if (n.nodeType === 3) res += Math.min(nodeOffset, n.nodeValue.length);
            else for (let i = 0; i < nodeOffset && i < n.childNodes.length; i += 1) res += len(n.childNodes[i]);
            done = true;
            return;
          }
          if (n.nodeType === 3) { res += len(n); return; }
          if (n.nodeType === 1 && n.dataset && n.dataset.soft) { res += 1; return; }
          for (const c of n.childNodes) { walk(c); if (done) return; }
        };
        walk(el);
        return acc + res;
      }
      acc += len(el) + 1;
    }
    return Math.max(0, acc - 1);
  }

  return { cleanText, cutText, isLink, setListStart, LIMITS, SOFT, MAX_LEVEL, MARKER_CSS, levelOf, listNumbers, enter, backspaceList, indentList, applyPara, cycleListStyle, markerText, numberText, LIST_STYLES, domTextOffset, insertRich, docText, readDomText, syncText, STYLE_KEYS, normalize, plainText, fromPlain, clone, length, locate, replaceRange, applyStyle, mapText, changeCase, styleAcross, resolve, caretStyle, compCaptureStyle, compInsertStyleAfterSync,
    render, domToOffset, offsetToDom, fromHtml };
});
