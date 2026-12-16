/* In-browser PPTX export (M0 candidate, not wired into the UI).
 *
 * Mirrors make_pptx() in server.py so the editor can export without Python.
 * Needs the vendored PptxGenJS bundle (global PptxGenJS, which carries JSZip) loaded first.
 * No network, no eval. Images arrive as data URLs and are redrawn by an injected transcoder (JPEG when bytes are JPEG, else PNG).
 * Classic script: exposes window.PSPptxExport; also module.exports for tests.
 */
(function (root) {
  'use strict';
  // K107: shadow presets in the writer's units (blur and offset in pt = px x 0.75, angle in degrees clockwise from the x axis, opacity 0..1).
  // K124: text shadow presets (pt = px x 0.75): soft blur 4.5 offset 1.5 down, hard no blur offset 1.5 at 45 degrees.
  const TEXT_SHADOW_PPTX = { soft: { blur: 4.5, offset: 1.5, angle: 90, opacity: 0.35 }, hard: { blur: 0.1, offset: 2.121, angle: 45, opacity: 0.4 } };
  // K125: text outline presets: run-level outline (a:ln on the run properties), size in pt (2 px = 1.5 pt).
  const TEXT_OUTLINE_PPTX = { dark: { size: 1.5, color: '111111' }, light: { size: 1.5, color: 'FFFFFF' } };
  const SHADOW_PPTX = { soft: { blur: 9, offset: 3, angle: 90, opacity: 0.3 }, hard: { blur: 0.1, offset: 4.243, angle: 45, opacity: 0.35 }, glow: { blur: 12, offset: 0.01, angle: 90, opacity: 0.75, color: '7169ED' } };
  const NO_ALT_SENTINEL = '__studio_no_alt__';
  // K108: gradient fills. The writer has no gradient option, so a marker object name carries the end colour and
  // direction and the slide XML rewrite swaps the shape's solid fill for a:gradFill (a:lin, scaled 0). Fails closed to the solid fill.
  const GRAD_MARK = 'Shape __studio_grad__';
  const GRAD_ANG = { v: 5400000, h: 0, d: 2700000 };
  const ROUND_FRAME_NAME = 'Image __studio_round_frame__';
  let SLIDE_W = 1280; const SLIDE_H = 720, MAX_SLIDES = 100, MAX_OBJECTS = 400, MAX_NOTES = 20000;
  // K135: marker styles. PptxGenJS writes buChar from characterCode and buAutoNum type from style.
  const PPTX_BULLET_CODES = { circle: '25E6', square: '25AA', dash: '2013' };
  const PPTX_NUMBER_STYLES = { alpha: 'alphaLcPeriod', roman: 'romanLcPeriod' };
  const MAX_RICH_PARAGRAPHS = 2000, MAX_RICH_RUNS = 4000, MAX_RICH_CHARS = 8000, MAX_TEXT = 8000;
  const FONTS = ['Arial', 'Calibri', 'Aptos', 'David', 'Tahoma', 'Segoe UI'];
  const SOFT = '\u2028';
  const PRESET_PPTX = { triangle: 'triangle', diamond: 'diamond', arrow: 'rightArrow', star: 'star5', pentagon: 'pentagon', hexagon: 'hexagon', chevron: 'chevron', plus: 'mathPlus' };
  const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
  const DATA_RE = /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/i;
  const JPEG_EXPORT_QUALITY = 0.9;
  const OUTPUT_MAX_BYTES = 4 * 1024 * 1024;
  const CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
  const IN = 96;
  const richModel = root.AIStudioRich || (typeof module === 'object' && module.exports ? require('./richtext.js') : null);

  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  function bounded(v, lo, hi, fb) {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return isNum(n) && n >= lo && n <= hi ? n : fb;
  }
  const hex = (v, d) => (typeof v === 'string' && COLOR_RE.test(v) ? v : (typeof d === 'string' && COLOR_RE.test(d) ? d : '#19263D')).slice(1).toUpperCase();
  const inch = (px) => px / IN;
  function rotationDegrees(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
    const m = ((v % 360) + 360) % 360;
    return Math.round(m * 1000) / 1000 % 360;
  }
  function validCrop(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    const o = {};
    for (const s of ['left', 'right', 'top', 'bottom']) {
      const v = c[s];
      if (!isNum(v) || v < -9 || v > 1) return null;
      o[s] = v;
    }
    if (o.left + o.right > 0.99 || o.left + o.right < -9 || o.top + o.bottom > 0.99 || o.top + o.bottom < -9) return null;
    return o;
  }
  // Same rule as the editor and server.py: 'auto' follows the first strong character.
  const RTL_CHAR = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  const LTR_CHAR = /[A-Za-z\u00C0-\u02B8\u0370-\u058F\u0900-\u1FFF\u2C00-\uFB1C\uFE00-\uFE6F\uFF21-\uFF3A\uFF41-\uFF5A]/;
  function resolveRtl(direction, text, locale) {
    if (direction === 'rtl') return true;
    if (direction === 'ltr') return false;
    if (direction === 'auto') {
      for (const ch of String(text)) {
        if (RTL_CHAR.test(ch)) return true;
        if (LTR_CHAR.test(ch)) return false;
      }
      return false;
    }
    return locale === 'he-IL';
  }
  function richParagraphs(value) {
    if (!Array.isArray(value) || !value.length) return null;
    const out = []; let runsSeen = 0, chars = 0;
    for (const para of value.slice(0, MAX_RICH_PARAGRAPHS)) {
      if (!para || typeof para !== 'object' || !Array.isArray(para.runs)) continue;
      const runs = [];
      for (const run of para.runs) {
        if (runsSeen >= MAX_RICH_RUNS || chars >= MAX_RICH_CHARS) break;
        if (!run || typeof run !== 'object' || typeof run.text !== 'string') continue;
        let text = run.text.replace(CONTROL_RE, '').replace(/\r\n|\n|\r/g, SOFT).slice(0, MAX_RICH_CHARS - chars);
        if (!text) continue;
        chars += text.length; runsSeen += 1;
        runs.push(Object.assign({}, run, { text }));
      }
      const paragraph = { runs, align: para.align, dir: para.dir };
      if (Object.hasOwn(para, 'list') && (para.list === 'bullet' || para.list === 'number')) {
        paragraph.list = para.list;
        if (richModel.LIST_STYLES[para.list] && richModel.LIST_STYLES[para.list].includes(para.listStyle)) paragraph.listStyle = para.listStyle;
        if (para.list === 'number' && Number.isInteger(para.listStart) && para.listStart >= 2 && para.listStart <= 999) paragraph.listStart = para.listStart;
        if (Object.hasOwn(para, 'level') && Number.isInteger(para.level) && para.level >= 0 && para.level <= richModel.MAX_LEVEL) paragraph.level = para.level;
      }
      out.push(paragraph);
    }
    return out.length ? out : null;
  }
  // Text split on soft breaks into pieces; every piece after the first starts with a line break.
  // K153: run link. https goes out as an external hyperlink, '#slide:N' as a jump to slide N when the deck has that slide (otherwise the text stays plain).
  function linkOf(link, slideCount) {
    if (typeof link !== 'string') return undefined;
    if (/^#slide:[1-9][0-9]{0,3}$/.test(link)) { const n = Number(link.slice(7)); return n <= slideCount ? { slide: n } : undefined; }
    return /^https:\/\/[^\s\u0000-\u001f\u007f]{1,2000}$/i.test(link) ? { url: link } : undefined;
  }
  function pushPieces(target, text, base) {
    text.split(SOFT).forEach((piece, k) => {
      if (k) {
        // Empty pieces become an empty run that only carries the break, so consecutive breaks survive.
        target.push({ text: piece, options: Object.assign({}, base, { softBreakBefore: true }) });
      } else if (piece) {
        target.push({ text: piece, options: Object.assign({}, base) });
      }
    });
  }
  function alignOf(value, locale) {
    return value === 'left' || value === 'center' || value === 'right' ? value : (locale === 'he-IL' ? 'right' : 'left');
  }
  function textRuns(obj, locale, slideCount) {
    const baseSize = bounded(obj.fontSize, 12, 120, 40);
    const rich = richParagraphs(obj.paragraphs);
    const out = [];
    if (rich) {
      const baseFamily = FONTS.includes(obj.fontFamily) ? obj.fontFamily : 'Arial';
      const numbers = rich.some(p => p.list === 'number') ? richModel.listNumbers(rich) : [];
      rich.forEach((para, i) => {
        const align = alignOf(para.align || obj.align, locale);
        const joined = para.runs.map((r) => r.text).join('');
        const rtl = resolveRtl(para.dir || obj.dir, joined, locale);
        const last = i === rich.length - 1;
        const first = out.length;
        let paraPt = 0;
        for (const run of para.runs) {
          paraPt = Math.max(paraPt, bounded(run.fontSize, 12, 120, baseSize) * 0.75);
          const base = {
            fontSize: bounded(run.fontSize, 12, 120, baseSize) * 0.75,
            bold: typeof run.bold === 'boolean' ? run.bold : !!obj.bold,
            italic: run.italic === true || undefined,
            underline: run.underline === true ? { style: 'sng' } : undefined,
            strike: run.strike === true ? 'sngStrike' : undefined,
            hyperlink: linkOf(run.link, slideCount),
            highlight: typeof run.highlight === 'string' && COLOR_RE.test(run.highlight) ? hex(run.highlight) : undefined,
            superscript: run.baseline === 'super' ? true : undefined,
            subscript: run.baseline === 'sub' ? true : undefined,
            color: hex(run.color, typeof obj.color === 'string' ? obj.color : undefined),
            fontFace: FONTS.includes(run.fontFamily) ? run.fontFamily : baseFamily,
            align,
          };
          if (rtl) { base.rtlMode = true; base.lang = 'he-IL'; }
          pushPieces(out, run.text, base);
        }
        if (out.length === first) {
          out.push({ text: '', options: { fontSize: baseSize * 0.75, align, rtlMode: rtl || undefined, lang: rtl ? 'he-IL' : undefined } });
        }
        if (para.list) {
          // PptxGenJS takes paragraph properties from the first run. Give each automatic
          // number its model ordinal so nested series and restarts are explicit in the file.
          // The hanging indent grows with the text so the marker never touches it at large sizes (the 27 pt default is cramped above about 24 pt).
          const indent = Math.max(27, Math.round((paraPt || baseSize * 0.75) * 1.4));
          out[first].options.bullet = para.list === 'bullet' ? (para.listStyle ? { indent, characterCode: PPTX_BULLET_CODES[para.listStyle] } : { indent }) : { type: 'number', numberStartAt: numbers[i], indent, ...(para.listStyle ? { style: PPTX_NUMBER_STYLES[para.listStyle] } : {}) };
          out[first].options.indentLevel = para.level ?? 0;
        }
        if (!last) out[out.length - 1].options.breakLine = true;
      });
      return out;
    }
    const text = String(obj.text == null ? '' : obj.text).slice(0, MAX_TEXT);
    const align = alignOf(obj.align, locale);
    const rtl = resolveRtl(obj.dir, text, locale);
    const family = FONTS.includes(obj.fontFamily) ? obj.fontFamily : 'Arial';
    const base = { fontSize: baseSize * 0.75, bold: !!obj.bold, color: hex(obj.color), fontFace: family, align };
    if (rtl) { base.rtlMode = true; base.lang = 'he-IL'; }
    pushPieces(out, text.replace(CONTROL_RE, '').replace(/\r\n|\n|\r/g, SOFT), base);
    if (!out.length) out.push({ text: '', options: Object.assign({}, base) });
    return out;
  }

  // PptxGenJS writes a:pPr once per run, so a paragraph with several runs gets repeated pPr children,
  // which the schema forbids. Keep the first pPr of each paragraph.
  function normalizeParagraphs(xml) {
    const PPR = /<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g;
    return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (all, inner) => {
      let seen = false;
      return '<a:p>' + inner.replace(PPR, (m) => (seen ? '' : ((seen = true), m))) + '</a:p>';
    });
  }

  // Slide transitions: 'fade' exports as p:fade and 'slide' as p:push. ECMA-376 CT_Slide order is cSld, clrMapOvr,
  // transition, timing, extLst, and p:transition describes the change INTO the slide that carries it. No spd
  // attribute is written (the schema default applies), so PowerPoint's timing is its own and does not match the
  // app's 320 ms. The push dir letter names the ENTERING edge (verified by LibreOffice import: dir="l" reads as
  // fromLeft, dir="r" as fromRight; PowerPoint itself was not run). Present's forward navigation enters from the
  // reading-end side (present-enter.js transition), so an LTR deck gets dir="r" and an RTL (he*) deck dir="l";
  // back-navigation uses the opposite edge in Present, and the static file carries the forward case only.
  // Fail closed: if the pinned writer's slide XML does not have exactly one clrMapOvr anchor, stop the export
  // instead of guessing.
  const FADE_TRANSITION = '<p:transition><p:fade/></p:transition>';
  // PptxGenJS writes a bare <a:br/> between the lines of one paragraph. A bare break has no run properties, so a reader that styles the break itself (the PPTX import lab does) falls back to its default font and size for it, which shifts the line height. Inside each paragraph, every <a:br/> that follows a styled run (an <a:rPr> with children) gets that run's properties, the standard form PowerPoint writes. Consecutive breaks reuse the same run's properties. The copy leaves out hyperlink children (hlinkClick, hlinkMouseOver) so a break never becomes part of a link. A break with no styled run before it in its paragraph, or after a run whose rPr is empty, is left as it is.
  function styleLineBreaks(xml) {
    return xml.replace(/<a:p>[\s\S]*?<\/a:p>/g, (para) => {
      let last = null;
      return para.replace(/<a:r>(?:<a:rPr(?:\s[^>]*)?\/>|(<a:rPr(?:\s[^>]*)?>(?:(?!<\/a:rPr>)[\s\S])*<\/a:rPr>))?|<a:br\/>/g, (tok, rpr) => {
        if (tok !== '<a:br/>') { last = rpr || null; return tok; }
        return last ? '<a:br>' + last.replace(/<a:hlink(Click|MouseOver)\b[^>]*\/>|<a:hlink(Click|MouseOver)\b[^>]*>[\s\S]*?<\/a:hlink(?:Click|MouseOver)>/g, '') + '</a:br>' : tok;
      });
    });
  }

  // Morph (p14): adjacent slides whose objects share a continuity key export as a real PowerPoint morph.
  // The later slide gets a p14:morph transition inside mc:AlternateContent (p:fade fallback for readers
  // without p14), and each paired shape is renamed to the "!!key" convention PowerPoint uses to pair morph
  // objects across the two slides. Only the pairing and the transition are carried: PowerPoint plays morph
  // with its own engine and easing, at the written duration (the player's 480 ms default), not the app's
  // exact interpolation. cont keys are [A-Za-z0-9_-]{1,40} per the document model, attribute-safe.
  // Verified structurally (XML + zip); not opened in desktop PowerPoint.
  const MC_NS = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
  const P14_NS = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
  const MORPH_DUR_MS = 480; // motion-morph.js player default

  // Mirrors PresentEnter.pairs (first occurrence of each key on each side pairs, once). A unit test pins
  // the agreement between this copy and PresentEnter.pairs so the two cannot drift apart silently.
  function contPairs(prevObjects, nextObjects) {
    if (!Array.isArray(prevObjects) || !Array.isArray(nextObjects)) return [];
    const byKey = {};
    prevObjects.forEach((p, i) => { if (p && typeof p.cont === 'string' && p.cont && !(p.cont in byKey)) byKey[p.cont] = i; });
    const out = [], used = {};
    nextObjects.forEach((n, j) => {
      if (!n || typeof n.cont !== 'string' || !n.cont || !(n.cont in byKey) || used[n.cont]) return;
      used[n.cont] = true; out.push({ key: n.cont, prevIndex: byKey[n.cont], nextIndex: j });
    });
    return out;
  }

  function addMorphTransition(xml) {
    const CLOSE = '</p:clrMapOvr>';
    const first = xml.indexOf(CLOSE);
    if (first < 0 || xml.indexOf(CLOSE, first + 1) >= 0 || /<p:transition[\s>]/.test(xml) || xml.indexOf('<p:timing') >= 0 || xml.indexOf('mc:AlternateContent') >= 0) {
      const err = new Error('Slide transition could not be written safely');
      err.code = 'TRANSITION_EXPORT_UNSAFE';
      throw err;
    }
    const block = '<mc:AlternateContent xmlns:mc="' + MC_NS + '" xmlns:p14="' + P14_NS + '">'
      + '<mc:Choice Requires="p14"><p:transition spd="fast" p14:dur="' + MORPH_DUR_MS + '"><p14:morph option="byObject"/></p:transition></mc:Choice>'
      + '<mc:Fallback><p:transition spd="fast"><p:fade/></p:transition></mc:Fallback>'
      + '</mc:AlternateContent>';
    return xml.slice(0, first + CLOSE.length) + block + xml.slice(first + CLOSE.length);
  }

  // keys: one entry per exported shape on the slide (text/shape/image objects and tables, in document order;
  // null = keep the writer's name). The slide XML must contain exactly one p:cNvPr per entry plus the group
  // root; otherwise the ordinal mapping would rename the wrong shape, so the export fails closed.
  function renameMorphShapes(xml, keys) {
    const found = xml.match(/<p:cNvPr id="\d+" name="[^"]*"/g) || [];
    if (found.length !== keys.length + 1) {
      const err = new Error('Morph pairing could not be written safely');
      err.code = 'MORPH_EXPORT_UNSAFE';
      throw err;
    }
    let k = -1;
    return xml.replace(/<p:cNvPr id="\d+" name="[^"]*"/g, (whole) => {
      k += 1;
      if (k === 0) return whole; // the group root, not an exported object
      const key = keys[k - 1];
      return key ? whole.replace(/name="[^"]*"/, 'name="!!' + key + '"') : whole;
    });
  }

  // K117: which objects emit a label text box (one extra cNvPr right after the shape's). The export loop
  // and exportedShapes must agree exactly, or the cNvPr id mapping (entrances, morph names) breaks.
  function labelExported(obj) {
    return (obj.shape === undefined || ['rect', 'ellipse', 'triangle', 'diamond'].includes(obj.shape)) && typeof obj.label === 'string' && obj.label.length >= 1 && obj.label.length <= 120 && !/[\r\n]/.test(obj.label);
  }

  // The objects a slide exports, in order, mirroring the export loop's skip rules (tables count once).
  // A labeled shape adds one entry for its label text box right after the shape, so entries match the
  // slide XML's p:cNvPr elements one to one.
  function exportedShapes(objects) {
    const out = [];
    const tableList = findTables(objects);
    const tableAt = new Map(tableList.map((t) => [t.first, t]));
    const inTable = new Set(); tableList.forEach((t) => t.indices.forEach((i) => inTable.add(i)));
    for (let i = 0; i < objects.length; i += 1) {
      const obj = objects[i];
      if (tableAt.has(i)) { out.push({ table: true }); continue; }
      if (inTable.has(i)) continue;
      if (!obj || (obj.type !== 'text' && obj.type !== 'shape' && obj.type !== 'image')) continue;
      const x = bounded(obj.x, 0, SLIDE_W, 0), y = bounded(obj.y, 0, SLIDE_H, 0);
      const w = Math.min(bounded(obj.w, 1, SLIDE_W, 100), SLIDE_W - x), h = Math.min(bounded(obj.h, 1, SLIDE_H, 50), SLIDE_H - y);
      if (w <= 0 || h <= 0) continue;
      out.push({ obj });
      if (labelExported(obj)) out.push({ label: obj });
    }
    return out;
  }

  // Paired cont keys touching slide si (from either adjacency).
  function morphKeysForSlide(slides, si) {
    const keys = new Set();
    const prev = slides[si - 1], next = slides[si + 1];
    if (prev && Array.isArray(prev.objects)) contPairs(prev.objects, slides[si].objects).forEach((p) => keys.add(p.key));
    if (next && Array.isArray(next.objects)) contPairs(slides[si].objects, next.objects).forEach((p) => keys.add(p.key));
    return keys;
  }

  function addFadeTransition(xml) {
    const CLOSE = '</p:clrMapOvr>';
    const first = xml.indexOf(CLOSE);
    if (first < 0 || xml.indexOf(CLOSE, first + 1) >= 0 || /<p:transition[\s>]/.test(xml) || xml.indexOf('<p:timing') >= 0) {
      const err = new Error('Slide transition could not be written safely');
      err.code = 'TRANSITION_EXPORT_UNSAFE';
      throw err;
    }
    return xml.slice(0, first + CLOSE.length) + FADE_TRANSITION + xml.slice(first + CLOSE.length);
  }

  // Automatic advance (K86): slide.advanceMs exports as advTm (milliseconds, PowerPoint's "After" time) on the slide's p:transition.
  // A slide with no transition gets an empty p:transition carrying only advTm; a morph (mc:AlternateContent) gets it on both
  // branches. Verified by file structure and LibreOffice import; PowerPoint playback was not run. Fail closed on a bad anchor or a bad time.
  function addAdvance(xml, ms) {
    if (!Number.isInteger(ms) || ms < 1000 || ms > 600000) {
      const err = new Error('Slide advance time could not be written safely');
      err.code = 'TRANSITION_EXPORT_UNSAFE';
      throw err;
    }
    if (/<p:transition[\s>]/.test(xml)) return xml.replace(/<p:transition(?=[\s>])/g, '<p:transition advTm="' + ms + '"');
    const CLOSE = '</p:clrMapOvr>';
    const first = xml.indexOf(CLOSE);
    if (first < 0 || xml.indexOf(CLOSE, first + 1) >= 0 || xml.indexOf('<p:timing') >= 0) {
      const err = new Error('Slide transition could not be written safely');
      err.code = 'TRANSITION_EXPORT_UNSAFE';
      throw err;
    }
    return xml.slice(0, first + CLOSE.length) + '<p:transition advTm="' + ms + '"></p:transition>' + xml.slice(first + CLOSE.length);
  }

  // dir is the entering edge letter ('l' or 'r'); anything else fails closed like a bad anchor.
  function addPushTransition(xml, dir) {
    const CLOSE = '</p:clrMapOvr>';
    const first = xml.indexOf(CLOSE);
    if (first < 0 || xml.indexOf(CLOSE, first + 1) >= 0 || /<p:transition[\s>]/.test(xml) || xml.indexOf('<p:timing') >= 0 || (dir !== 'l' && dir !== 'r')) {
      const err = new Error('Slide transition could not be written safely');
      err.code = 'TRANSITION_EXPORT_UNSAFE';
      throw err;
    }
    return xml.slice(0, first + CLOSE.length) + '<p:transition><p:push dir="' + dir + '"/></p:transition>' + xml.slice(first + CLOSE.length);
  }

  // Sniff format from decoded bytes (declared MIME is untrusted).
  function sniffImageBytes(bytes) {
    if (!bytes || bytes.length < 3) return null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'png';
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'webp';
    return null;
  }

  function dataUrlDecodedLength(dataUrl) {
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return 0;
    const b64 = dataUrl.slice(comma + 1);
    const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
    return Math.floor((b64.length * 3) / 4) - pad;
  }

  // Browser transcoder: redraw through canvas; JPEG output when byte signature is JPEG, else PNG (same caps as server.py).
  async function browserTranscode(value) {
    if (typeof value !== 'string' || value.length > 6000000) throw new Error('Image source is not a bounded local data URL');
    const m = DATA_RE.exec(value);
    if (!m) throw new Error('Image must be an embedded PNG, JPEG or WEBP');
    let bytes;
    try {
      const bin = atob(m[2]); bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    } catch (e) { throw new Error('Malformed image data'); }
    if (bytes.length > OUTPUT_MAX_BYTES) throw new Error('Image exceeds the 4MB per-image limit');
    const sig = sniffImageBytes(bytes);
    let bmp;
    try { bmp = await createImageBitmap(new Blob([bytes], { type: 'image/' + m[1].toLowerCase() }), { imageOrientation: 'from-image' }); } catch (e) { throw new Error('Cannot decode the supplied image'); }
    try {
      if (bmp.width * bmp.height > 20000000) throw new Error('Image exceeds the pixel safety limit');
      const canvas = document.createElement('canvas'); canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      if (sig === 'jpeg') {
        // JPEG sources have no alpha channel; opaque redraw needs no fill-behind step.
        const data = canvas.toDataURL('image/jpeg', JPEG_EXPORT_QUALITY);
        if (dataUrlDecodedLength(data) > OUTPUT_MAX_BYTES) {
          const err = new Error('exported image would exceed the 4MB limit');
          err.code = 'IMAGE_EXPORT_TOO_LARGE';
          throw err;
        }
        return data;
      }
      return canvas.toDataURL('image/png');
    } finally { if (bmp.close) bmp.close(); }
  }

  // Objects the exporter leaves out: unknown types and objects that start at or past the slide edge.
  // K168: a deck with slideSize "4:3" is 960 wide; everything else stays 1280.
  function setSlideWidth(doc) { SLIDE_W = doc && typeof doc === 'object' && doc.slideSize === '4:3' ? 960 : 1280; }

  // Deck master (slice 4): the deck-wide master layer exports behind each slide's own objects; a slide with
  // hideMaster skips the layer (title slides). Every emission and honesty pass below works on this combined
  // list, so PPTX reporting (skipped items, motion losses, Canva review) covers the same objects the file carries.
  function exportObjectsOf(doc, slide) {
    const own = slide && Array.isArray(slide.objects) ? slide.objects : [];
    return (doc && doc.master && Array.isArray(doc.master.objects) && slide && slide.hideMaster !== true) ? doc.master.objects.concat(own) : own;
  }
  function skippedItems(doc) {
    const prev = SLIDE_W;
    try { setSlideWidth(doc); return skippedItemsInner(doc); } finally { SLIDE_W = prev; }
  }
  function skippedItemsInner(doc) {
    const out = [];
    if (!doc || !Array.isArray(doc.slides)) return out;
    doc.slides.forEach((slide, si) => {
      for (const obj of exportObjectsOf(doc, slide)) {
        if (!obj || typeof obj !== 'object') continue;
        if (obj.type !== 'text' && obj.type !== 'shape' && obj.type !== 'image') { out.push({ slide: si + 1, type: String(obj.type) }); continue; }
        const x = bounded(obj.x, 0, SLIDE_W, 0), y = bounded(obj.y, 0, SLIDE_H, 0);
        if (Math.min(bounded(obj.w, 1, SLIDE_W, 100), SLIDE_W - x) <= 0 || Math.min(bounded(obj.h, 1, SLIDE_H, 50), SLIDE_H - y) <= 0) out.push({ slide: si + 1, type: obj.type + ' (off the slide)' });
      }
    });
    return out;
  }

  // Motion the exporter leaves out: declarative entrance animations and slide transitions other than fade and
  // slide (push) are editor/browser data only; PPTX carries none of those. Reported separately from skippedItems
  // because the objects and slides themselves DO export - only the motion is lost, so the counts must not read
  // as dropped content.
  function motionLosses(doc, opts) {
    const canva = !!(opts && opts.canva); // Canva imports no PPTX transitions at all, so fade is lost there too.
    const out = [];
    if (!doc || !Array.isArray(doc.slides)) return out;
    doc.slides.forEach((slide, si) => {
      // 'fade' exports as p:fade and 'slide' as p:push (see addFadeTransition / addPushTransition). Every other non-'none' kind stays a loss.
      if (slide && typeof slide.transition === 'string' && slide.transition !== 'none' && (canva || (slide.transition !== 'fade' && slide.transition !== 'slide'))) out.push({ slide: si + 1, type: 'slide transition (' + slide.transition + ')' });
      // Morph (continuity pairs with the previous slide) exports as p14:morph with "!!key" shape pairing.
      // It stays a loss for pairs touching a table (a table is one graphicFrame; its cells cannot be
      // renamed) and for the Canva target, which imports no transitions at all.
      const prevSlide = si > 0 ? doc.slides[si - 1] : null;
      if (prevSlide && Array.isArray(prevSlide.objects) && Array.isArray(slide.objects)) {
        const prevTables = findTables(prevSlide.objects), slideTables = findTables(slide.objects);
        const inTbl = (tbls, idx) => tbls.some((t) => t.indices.includes(idx));
        for (const p of contPairs(prevSlide.objects, slide.objects)) {
          if (canva || inTbl(prevTables, p.prevIndex) || inTbl(slideTables, p.nextIndex)) out.push({ slide: si + 1, type: 'morph (continuity pair)' });
        }
      }
      // fade, rise, zoom and wipe entrances export as real PowerPoint effects (see addEntranceFades) for every
      // object the slide actually exports; entrances on table cells (one graphicFrame, no per-shape target)
      // and on the Canva target stay losses (K29 widened this from fade only, K-wipe added wipe). blur has no
      // OOXML equivalent and stays a disclosed loss.
      const exportedObjs = new Set(exportedShapes(exportObjectsOf(doc, slide)).filter((e) => e.obj).map((e) => e.obj));
      for (const obj of exportObjectsOf(doc, slide)) {
        if (obj && obj.enter && typeof obj.enter.kind === 'string' && obj.enter.kind !== 'none') {
          const carried = !canva && (obj.enter.kind === 'fade' || obj.enter.kind === 'rise' || obj.enter.kind === 'zoom' || obj.enter.kind === 'wipe') && exportedObjs.has(obj);
          if (!carried) out.push({ slide: si + 1, type: 'entrance animation (' + obj.enter.kind + ')' });
          // Click start is carried since K75: a click-start entrance is written as its own click step (nodeType clickEffect).
        }
      }
      // K92/K97: fade, rise and zoom exits are written as real exit effects; exits on table cells and the Canva target stay losses.
      for (const obj of exportObjectsOf(doc, slide)) {
        if (obj && obj.exit && typeof obj.exit.kind === 'string' && obj.exit.kind !== 'none') {
          if (!(!canva && (obj.exit.kind === 'fade' || obj.exit.kind === 'rise' || obj.exit.kind === 'zoom') && exportedObjs.has(obj))) out.push({ slide: si + 1, type: 'exit animation (' + obj.exit.kind + ')' });
        }
      }
    });
    return out;
  }

  // Canva-target profile. Grounded constraints (Canva help pages, verified by the research lane on the
  // user's own account 2026-11-21, https://www.canva.com/help/upload-formats-requirements/):
  // - Canva imports .pptx as a STATIC edit target: animations/transitions are not imported
  //   (already disclosed by motionLosses above).
  // - Charts, SmartArt, 3D objects, WordArt and pattern fills are ignored on import. This exporter
  //   never emits any of them: its whole vocabulary is text boxes, basic autoshapes and images
  //   with solid fills, so output is inside the plain subset by construction. Tables/charts in the
  //   document are not exported at all (skippedItems) - no flattening is forced on an assumption.
  // - Fonts are best-effort matched; any family Canva lacks is substituted (custom upload is a
  //   paid-tier feature). Disclosed, not silently remapped.
  // - 16:9 sources stay 16:9; this exporter always emits the fixed 13.33x7.5in layout.
  // Everything the exporter emits that the real Canva import route has NOT yet verified is reported
  // as unverified instead of claimed. The 'canva' target therefore changes no emission today; it
  // exists so callers opt in explicitly and get canvaAssessment alongside the artifact.
  // Observed compatibility evidence, one real Canva import of the probe artifact on the user's
  // account, 2026-11-21 (research lane report + screenshots): these features were preserved through
  // import and stayed editable. This is a VERSIONED, fixture-bound observation - it is not a
  // guarantee for every deck, and new emission changes need a fresh check.
  const CANVA_PROBE_EVIDENCE = 'canva-probe-2026-11-21';
  const CANVA_VERIFIED = new Set(['rotation', 'shapeTransparency', 'imageCrop', 'speakerNotes', 'rtlText', 'mixedBidiLine', 'richRuns', 'numberedList', 'bulletList', 'shapeStroke', 'roundRect']);
  function canvaAssessment(doc) {
    const fonts = new Set();
    const feats = { rotation: new Set(), shapeTransparency: new Set(), imageCrop: new Set(), speakerNotes: new Set(), rtlText: new Set(), mixedBidiLine: new Set(), richRuns: new Set(), numberedList: new Set(), bulletList: new Set(), shapeStroke: new Set(), presetShape: new Set(), roundRect: new Set(), realTable: new Set(), wedge: new Set() };
    if (doc && Array.isArray(doc.slides)) {
      const locale = doc.locale === undefined ? 'he-IL' : doc.locale;
      doc.slides.forEach((slide, si) => {
        if (!slide || typeof slide !== 'object') return;
        if (typeof slide.notes === 'string' && slide.notes) feats.speakerNotes.add(si + 1);
        if (findTables(exportObjectsOf(doc, slide)).length) feats.realTable.add(si + 1); // emitted as a real a:tbl; NOT in the Canva import probe, so it stays unverified
        for (const obj of exportObjectsOf(doc, slide)) {
          if (!obj || typeof obj !== 'object') continue;
          if (obj.type !== 'text' && obj.type !== 'shape' && obj.type !== 'image') continue;
          if (rotationDegrees(obj.rotation)) feats.rotation.add(si + 1);
          if (obj.type === 'shape') {
            if (bounded(obj.opacity === undefined ? 1 : obj.opacity, 0, 1, 1) < 1) feats.shapeTransparency.add(si + 1);
            if (obj.shape !== 'ellipse' && !PRESET_PPTX[obj.shape] && bounded(obj.radius, 0, 250, 0) > 5) feats.roundRect.add(si + 1);
            if (typeof obj.stroke === 'string' && COLOR_RE.test(obj.stroke) && !PRESET_PPTX[obj.shape] && obj.shape !== 'wedge') feats.shapeStroke.add(si + 1);
            if (PRESET_PPTX[obj.shape]) feats.presetShape.add(si + 1); // prstGeom triangle/diamond/rightArrow: NOT in the Canva import probe, so it stays unverified
            if (obj.shape === 'wedge') feats.wedge.add(si + 1); // prstGeom pie/blockArc: NOT in the Canva import probe, so it stays unverified
          }
          if (obj.type === 'image' && validCrop(obj.crop)) feats.imageCrop.add(si + 1);
          if (obj.type === 'text') {
            const rich = richParagraphs(obj.paragraphs);
            if (rich) {
              if (rich.some((p) => p.list === 'number')) feats.numberedList.add(si + 1);
              if (rich.some((p) => p.list === 'bullet')) feats.bulletList.add(si + 1);
              if (rich.some((p) => p.runs.length > 1 || p.runs.some((r) => r.bold || r.italic || r.underline))) feats.richRuns.add(si + 1);
              for (const p of rich) {
                if (!feats.rtlText.has(si + 1) && p.runs.some((r) => resolveRtl(p.dir || obj.dir, String(r.text), locale))) feats.rtlText.add(si + 1);
                for (const r of p.runs) {
                  if (FONTS.includes(r.fontFamily)) fonts.add(r.fontFamily);
                  if (resolveRtl(p.dir || obj.dir, String(r.text), locale) !== true && RTL_CHAR.test(String(r.text))) feats.mixedBidiLine.add(si + 1);
                }
              }
            } else {
              fonts.add(FONTS.includes(obj.fontFamily) ? obj.fontFamily : 'Arial');
              if (resolveRtl(obj.dir, String(obj.text == null ? '' : obj.text), locale)) feats.rtlText.add(si + 1);
              else if (RTL_CHAR.test(String(obj.text == null ? '' : obj.text))) feats.mixedBidiLine.add(si + 1);
            }
          }
        }
      });
    }
    const verified = [], unverified = [];
    for (const k of Object.keys(feats)) {
      if (!feats[k].size) continue;
      (CANVA_VERIFIED.has(k) ? verified : unverified).push({ feature: k, slides: Array.from(feats[k]).sort((a, b) => a - b) });
    }
    return {
      motion: motionLosses(doc, { canva: true }),   // lost on Canva import (official: static target)
      skipped: skippedItems(doc),  // never emitted (includes table/chart objects; editable source stays in ai-studio)
      fonts: Array.from(fonts).sort(), // families written to the file; Canva matches best-effort, may substitute
      fontNote: 'Canva substitutes fonts it lacks (observed: David -> David Libre); custom font upload is a paid-tier feature.',
      verified,                    // observed preserved in the real Canva import probe; evidence-bound, not universal
      unverified,                  // emitted, but not yet verified through the real Canva import route
      evidence: CANVA_PROBE_EVIDENCE,
    };
  }

  // Only disclose the observed same-level numbered -> plain -> numbered case.
  // Bullet interruptions and nested-parent changes rendered correctly in owner
  // counterexamples and must not be described as observed failures.
  function interruptedNumbering(doc) {
    let textBoxes = 0, restarts = 0;
    for (const slide of doc?.slides || []) for (const obj of slide?.objects || []) {
      if (obj?.type !== 'text') continue;
      const paras = richParagraphs(obj.paragraphs);
      if (!paras) continue;
      let count = 0, previousList = null, plainBreak = false;
      for (const para of paras) {
        if (!para.list) { if (previousList) plainBreak = true; continue; }
        const level = para.level ?? 0;
        if (plainBreak && previousList?.list === 'number' && para.list === 'number' && previousList.level === level) count++;
        previousList = { list: para.list, level };
        plainBreak = false;
      }
      if (count) { textBoxes++; restarts += count; }
    }
    return { textBoxes, restarts };
  }


  // Real tables. The cell-grid tool names its objects tbl1:<group>:<row>:<col>:<b|t> (b = cell box, t = cell text). A group is exported as one
  // real PowerPoint table ONLY when every cell is present once and the boxes still form an exact lattice (each column keeps one x and
  // width, each row one y and height, one constant gap, no rotation, text inside its box). Anything else is exported as the separate
  // shapes and text boxes it was. No identity is guessed from geometry alone: the explicit id marker is required.
  const TBL_ID = /^tbl1:([a-z0-9]{1,16}):(\d{1,2}):(\d{1,2}):([bt])$/;
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  // K160: a grid whose cells were merged (K159) is no longer a complete lattice by id. Rebuild the lattice from the boxes' own edges: the distinct left and
  // right edges must give the same number of columns (rows likewise) with one constant gap, every box must start on one column edge and end on another, and every slot
  // must be covered exactly once. Then each box is one cell with gridSpan/rowSpan. Anything else returns null and the grid stays separate shapes.
  function spanTable(gid, g) {
    const items = [];
    for (const c of g.cells.values()) {
      const b = c.b, t = c.t;
      if (!b || !t || b.type !== 'shape' || b.shape !== 'rect' || t.type !== 'text') return null;
      if (![b.x, b.y, b.w, b.h, t.x, t.y, t.w, t.h].every(isNum) || rotationDegrees(b.rotation) || rotationDegrees(t.rotation)) return null;
      if (t.x < b.x - 1 || t.y < b.y - 1 || t.x + t.w > b.x + b.w + 1 || t.y + t.h > b.y + b.h + 1) return null;
      items.push({ b, t });
    }
    if (items.length < 2) return null;
    const uniq = (vals) => { const o = []; for (const v of [...vals].sort((a, z) => a - z)) if (!o.some((u) => near(u, v, 1))) o.push(v); return o; };
    const axis = (lo, hi) => {
      const S = uniq(items.map((k) => lo(k.b))), E = uniq(items.map((k) => hi(k.b)));
      if (S.length !== E.length || S.length < 1) return null;
      const gaps = []; for (let i = 0; i + 1 < S.length; i++) gaps.push(S[i + 1] - E[i]);
      for (let i = 0; i < S.length; i++) if (E[i] < S[i] + 1) return null;
      if (gaps.some((v) => !near(v, gaps[0], 1) || v < -0.5)) return null;
      return { S, E, gap: gaps.length ? Math.max(0, gaps[0]) : 4 };
    };
    const X = axis((b) => b.x, (b) => b.x + b.w), Y = axis((b) => b.y, (b) => b.y + b.h);
    if (!X || !Y) return null;
    const C = X.S.length, R = Y.S.length;
    const idxOf = (arr, v) => arr.findIndex((u) => near(u, v, 1));
    const used = new Set(), cells = [];
    for (const { b, t } of items) {
      const c0 = idxOf(X.S, b.x), c1 = idxOf(X.E, b.x + b.w), r0 = idxOf(Y.S, b.y), r1 = idxOf(Y.E, b.y + b.h);
      if (c0 < 0 || c1 < c0 || r0 < 0 || r1 < r0) return null;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = r + ',' + c; if (used.has(k)) return null; used.add(k); }
      cells.push({ r: r0, c: c0, cs: c1 - c0 + 1, rs: r1 - r0 + 1, b, t });
    }
    if (used.size !== R * C || !cells.some((k) => k.cs > 1 || k.rs > 1)) return null;
    const grid = []; for (let r = 0; r < R; r++) grid.push(cells.filter((k) => k.r === r).sort((a, z) => a.c - z.c));
    const colW = X.S.map((s, i) => X.E[i] - s), rowH = Y.S.map((s, i) => Y.E[i] - s);
    const gapX = X.gap, gapY = Y.gap;
    return { gid, rows: R, cols: C, grid, x: X.S[0], y: Y.S[0], w: colW[0], h: rowH[0], colW, rowH, gapX, gapY, pitchX: C > 1 ? X.S[1] - X.S[0] : colW[0] + gapX, pitchY: R > 1 ? Y.S[1] - Y.S[0] : rowH[0] + gapY, gap: Math.min(gapX, gapY), indices: g.idx, first: Math.min(...g.idx), spans: true };
  }
  function findTables(objects) {
    const groups = new Map();
    (Array.isArray(objects) ? objects : []).forEach((o, i) => {
      if (!o || typeof o !== 'object' || typeof o.id !== 'string') return;
      const m = TBL_ID.exec(o.id);
      if (!m) return;
      let g = groups.get(m[1]);
      if (!g) { g = { cells: new Map(), idx: [], bad: false }; groups.set(m[1], g); }
      const key = m[2] + ',' + m[3];
      let c = g.cells.get(key);
      if (!c) { c = {}; g.cells.set(key, c); }
      if (c[m[4]]) g.bad = true;
      c[m[4]] = o; g.idx.push(i);
      g.r = Math.max(g.r || 0, Number(m[2]) + 1); g.c = Math.max(g.c || 0, Number(m[3]) + 1);
    });
    const out = [];
    for (const [gid, g] of groups) {
      const R = g.r, C = g.c;
      if (g.bad) continue;
      if (g.cells.size !== R * C) { const sp = spanTable(gid, g); if (sp) out.push(sp); continue; }
      if (R * C < 2) continue;
      let ok = true; const cells = [];
      for (let r = 0; r < R && ok; r++) for (let c = 0; c < C && ok; c++) {
        const cell = g.cells.get(r + ',' + c);
        if (!cell || !cell.b || !cell.t || cell.b.type !== 'shape' || cell.b.shape !== 'rect' || cell.t.type !== 'text') { ok = false; break; }
        const b = cell.b, t = cell.t;
        if (![b.x, b.y, b.w, b.h, t.x, t.y, t.w, t.h].every(isNum) || rotationDegrees(b.rotation) || rotationDegrees(t.rotation)) { ok = false; break; }
        if (t.x < b.x - 1 || t.y < b.y - 1 || t.x + t.w > b.x + b.w + 1 || t.y + t.h > b.y + b.h + 1) { ok = false; break; }
        cells.push({ r, c, b, t });
      }
      if (!ok) { const sp = spanTable(gid, g, true); if (sp) out.push(sp); continue; }
      // Columns: every box in a column shares its x and width; rows: every box shares its y and height. Widths and heights
      // may differ per column and row (a resized column, an imported table); the gap between neighbours must be one
      // constant (0 allowed: contiguous cells). Overlap beyond 0.5px is refused.
      const colX = [], colW = [], rowY = [], rowH = [];
      for (let c = 0; c < C && ok; c++) { const v = cells.filter((k) => k.c === c).map((k) => k.b); if (!v.every((b) => near(b.x, v[0].x, 1) && near(b.w, v[0].w, 0.5))) { ok = false; break; } colX.push(v[0].x); colW.push(v[0].w); }
      for (let r = 0; r < R && ok; r++) { const v = cells.filter((k) => k.r === r).map((k) => k.b); if (!v.every((b) => near(b.y, v[0].y, 1) && near(b.h, v[0].h, 0.5))) { ok = false; break; } rowY.push(v[0].y); rowH.push(v[0].h); }
      if (!ok) continue;
      // Output is in visual order (columns left to right, rows top to bottom); the row/column index in the id is only an identity.
      const cOrder = colX.map((x, c) => c).sort((a, b) => colX[a] - colX[b]);
      const rOrder = rowY.map((y, r) => r).sort((a, b) => rowY[a] - rowY[b]);
      const visX = cOrder.map((c) => colX[c]), visW = cOrder.map((c) => colW[c]), visY = rOrder.map((r) => rowY[r]), visH = rOrder.map((r) => rowH[r]);
      if (new Set(visX.map((x) => Math.round(x))).size !== C || new Set(visY.map((y) => Math.round(y))).size !== R) continue;
      const gapsOf = (p, sz) => { const g = []; for (let i = 0; i + 1 < p.length; i++) g.push(p[i + 1] - (p[i] + sz[i])); return g.length ? g : [4]; };
      const gx = gapsOf(visX, visW), gy = gapsOf(visY, visH);
      if (gx.some((v) => !near(v, gx[0], 1)) || gy.some((v) => !near(v, gy[0], 1))) continue;
      if (gx[0] < -0.5 || gy[0] < -0.5) continue;
      const gapX = Math.max(0, gx[0]), gapY = Math.max(0, gy[0]);
      const grid = rOrder.map((r) => cells.filter((k) => k.r === r).sort((a, b) => a.b.x - b.b.x));
      out.push({ gid, rows: R, cols: C, grid, x: visX[0], y: visY[0], w: colW[0], h: rowH[0], colW: visW, rowH: visH, gapX, gapY, pitchX: visX.length > 1 ? visX[1] - visX[0] : visW[0] + gapX, pitchY: visY.length > 1 ? visY[1] - visY[0] : visH[0] + gapY, gap: Math.min(gapX, gapY), indices: g.idx, first: Math.min(...g.idx) });
    }
    return out;
  }

  // PptxGenJS numbers cNvPr ids per object family, so a table and a text on the same slide both get id 2. OOXML wants
  // them unique per slide, and strict importers (ours included) fail closed on duplicates: the table-fill reader refuses
  // the whole frame. Renumber in document order, keeping id 1 on the group container.
  function uniqueShapeIds(xml) {
    let next = 2;
    return xml.replace(/<p:cNvPr id="(\d+)"/g, (whole, v) => (v === '1' ? whole : '<p:cNvPr id="' + (next++) + '"'));
  }

  async function exportDeck(doc, options) {
    try { return await exportDeckInner(doc, options); } finally { SLIDE_W = 1280; }
  }
  async function exportDeckInner(doc, options) {
    const opts = options || {};
    const Gen = opts.PptxGenJS || root.PptxGenJS;
    if (typeof Gen !== 'function') throw new Error('PPTX engine is not loaded');
    const transcode = opts.transcode || browserTranscode;
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('Expected a deck JSON object');
    const slides = doc.slides;
    if (!Array.isArray(slides) || slides.length < 1 || slides.length > MAX_SLIDES) throw new Error('Deck must contain between 1 and 100 slides');
    const locale = doc.locale === undefined ? 'he-IL' : doc.locale;
    if (locale !== 'he-IL' && locale !== 'en-US') throw new Error('Unsupported locale');
    if (opts.target !== undefined && opts.target !== 'canva') throw new Error('Unknown export target');
    setSlideWidth(doc);
    const pres = new Gen();
    const layoutName = SLIDE_W === 960 ? 'PS_4x3_960' : 'PS_16x9_1280';
    pres.defineLayout({ name: layoutName, width: inch(SLIDE_W), height: inch(SLIDE_H) });
    pres.layout = layoutName;
    pres.title = String(doc.title === undefined ? 'AI Studio' : doc.title).slice(0, 160);
    pres.author = 'AI Studio Presentation Studio';
    pres.company = ''; pres.subject = '';
    for (let slideIndex = 0; slideIndex < slides.length; slideIndex += 1) {
      const info = slides[slideIndex];
      if (!info || typeof info !== 'object' || Array.isArray(info)) throw new Error('Slide must be a JSON object');
      if (!Array.isArray(info.objects)) throw new Error('Invalid slide object count');
      // Deck master: the emission list is the master layer followed by the slide's own objects (hideMaster skips it).
      const objects = exportObjectsOf(doc, info);
      if (objects.length > MAX_OBJECTS) throw new Error('Invalid slide object count');
      const slide = pres.addSlide();
      if (typeof info.notes === 'string' && info.notes) slide.addNotes(info.notes.slice(0, MAX_NOTES));
      slide.background = { color: hex(info.background, '#FFFFFF') };
      const tableList = findTables(objects);
      const tableAt = new Map(tableList.map((t) => [t.first, t]));
      const inTable = new Set(); tableList.forEach((t) => t.indices.forEach((i) => inTable.add(i)));
      for (let objIndex = 0; objIndex < objects.length; objIndex += 1) {
        const obj = objects[objIndex];
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Slide item must be a JSON object');
        const tbl = tableAt.get(objIndex);
        if (tbl) {
          const edge = hex(info.background, '#FFFFFF');
          const rowsData = tbl.grid.map((row) => row.map(({ b, t, cs, rs }) => ({
            text: textRuns(t, locale, doc.slides.length),
            options: Object.assign({ fill: { color: hex(b.color, '#6E63DA') }, valign: 'middle', margin: [0, inch(Math.max(0, t.x - b.x)), 0, inch(Math.max(0, (b.x + b.w) - (t.x + t.w)))] /* table cell margins are inches in PptxGenJS */ }, cs > 1 ? { colspan: cs } : {}, rs > 1 ? { rowspan: rs } : {})
          })));
          slide.addTable(rowsData, {
            x: inch(tbl.x - tbl.gapX / 2), y: inch(tbl.y - tbl.gapY / 2),
            colW: tbl.colW.map((w) => inch(w + tbl.gapX)), rowH: tbl.rowH.map((h) => inch(h + tbl.gapY)),
            border: tbl.gap > 0 ? { type: 'solid', pt: tbl.gap * 0.75, color: edge } : { type: 'none' }
          });
          continue;
        }
        if (inTable.has(objIndex)) continue;
        const type = obj.type;
        if (type !== 'text' && type !== 'shape' && type !== 'image') continue;
        const x = bounded(obj.x, 0, SLIDE_W, 0), y = bounded(obj.y, 0, SLIDE_H, 0);
        let w = bounded(obj.w, 1, SLIDE_W, 100), h = bounded(obj.h, 1, SLIDE_H, 50);
        w = Math.min(w, SLIDE_W - x); h = Math.min(h, SLIDE_H - y);
        if (w <= 0 || h <= 0) continue;
        const rot = rotationDegrees(obj.rotation);
        const box = { x: inch(x), y: inch(y), w: inch(w), h: inch(h) };
        if (rot) box.rotate = rot;
        if (type === 'text') {
          const txtOpts = Object.assign({}, box, { margin: 0, valign: obj.valign === 'middle' ? 'middle' : obj.valign === 'bottom' ? 'bottom' : 'top', wrap: true, paraSpaceAfter: 0 });
          // K133: shrink text on overflow: writes a:normAutofit (PowerPoint applies the scale on edit, not on open).
          if (obj.autofit === 'shrink') txtOpts.shrinkText = true;
          // K115: text box fill.
          if (typeof obj.bgColor === 'string' && COLOR_RE.test(obj.bgColor)) txtOpts.fill = { color: hex(obj.bgColor) };
          // K124: text shadow.
          if (TEXT_SHADOW_PPTX[obj.textShadow]) txtOpts.shadow = Object.assign({ type: 'outer', color: '000000' }, TEXT_SHADOW_PPTX[obj.textShadow]);
          // K125: text outline (run-level).
          if (TEXT_OUTLINE_PPTX[obj.textOutline]) txtOpts.outline = TEXT_OUTLINE_PPTX[obj.textOutline];
          // K119: letter spacing px x 0.75 = pt character spacing.
          if (typeof obj.letterSpacing === 'number' && Number.isFinite(obj.letterSpacing) && Math.round(obj.letterSpacing) !== 0 && obj.letterSpacing >= -5 && obj.letterSpacing <= 20) txtOpts.charSpacing = Math.round(obj.letterSpacing) * 0.75;
          // K114: paragraph spacing = space after each paragraph (px x 0.75 = pt); PowerPoint also applies it after the last paragraph.
          if (typeof obj.paraSpacing === 'number' && Number.isFinite(obj.paraSpacing) && obj.paraSpacing >= 1 && obj.paraSpacing <= 48) txtOpts.paraSpaceAfter = Math.round(obj.paraSpacing) * 0.75;
          // K109: line spacing. The editor's default 1.2 is PowerPoint's single spacing (100%), so the multiplier is divided by 1.2.
          if (typeof obj.lineSpacing === 'number' && Number.isFinite(obj.lineSpacing) && obj.lineSpacing >= 1 && obj.lineSpacing <= 2.5 && Math.abs(obj.lineSpacing - 1.2) > 1e-9) txtOpts.lineSpacingMultiple = Math.round(obj.lineSpacing / 1.2 * 100) / 100;
          if (obj.insets && ['l','t','r','b'].every(k=>typeof obj.insets[k]==='number'&&Number.isFinite(obj.insets[k])&&obj.insets[k]>=0&&obj.insets[k]<=600)) txtOpts.margin = [obj.insets.l, obj.insets.r, obj.insets.b, obj.insets.t].map(px => px * 0.75);
          slide.addText(textRuns(obj, locale, doc.slides.length), txtOpts);
        } else if (type === 'shape') {
          const radius = bounded(obj.radius, 0, 250, 0);
          let kind = obj.shape === 'ellipse' ? 'ellipse' : PRESET_PPTX[obj.shape] ? PRESET_PPTX[obj.shape] : radius > 5 ? 'roundRect' : 'rect';
          const opacity = bounded(obj.opacity === undefined ? 1 : obj.opacity, 0, 1, 1);
          const o = Object.assign({}, box, { fill: { color: hex(obj.color, '#6E63DA') } });
          if (obj.shape === 'wedge') {
            // Wedge P2: prstGeom pie/blockArc through the writer's angleRange (degrees clockwise from
            // 3 o'clock; our model runs clockwise from the top, so shift by -90). arcThicknessRatio is
            // the ring thickness as a fraction of the radius (adj3 = 50000 x ratio), so 1 - innerRatio.
            // A full pie (span 360, innerRatio 0) is a plain ellipse; a full ring keeps equal adj
            // values, a 360-degree sweep.
            const a1 = typeof obj.angleStart === 'number' && Number.isFinite(obj.angleStart) ? obj.angleStart : 0;
            const a2 = typeof obj.angleEnd === 'number' && Number.isFinite(obj.angleEnd) ? obj.angleEnd : 360;
            const ir = typeof obj.innerRatio === 'number' && Number.isFinite(obj.innerRatio) ? obj.innerRatio : 0;
            const norm = (d) => ((d - 90) % 360 + 360) % 360;
            if (a2 - a1 >= 360 && ir <= 0) kind = 'ellipse';
            else {
              kind = ir > 0 ? 'blockArc' : 'pie';
              o.angleRange = [norm(a1), norm(a2)];
              if (ir > 0) o.arcThicknessRatio = 1 - ir;
            }
          }
          if (opacity < 1) o.fill.transparency = (1 - opacity) * 100;
          if (typeof obj.stroke === 'string' && COLOR_RE.test(obj.stroke) && !PRESET_PPTX[obj.shape] && obj.shape !== 'wedge') {
            o.line = { color: hex(obj.stroke), width: (bounded(obj.strokeWidth, 0, 20, 0) || 2) * 0.75 };
            // K104: dashed = prstDash dash, dotted = sysDot (the writer's lineDash names).
            if (obj.strokeDash === 'dashed') o.line.dashType = 'dash'; else if (obj.strokeDash === 'dotted') o.line.dashType = 'sysDot';
          } else o.line = { type: 'none' };
          if (kind === 'roundRect') {
            // DrawingML adj = min(0.5, r_px/min(w_px,h_px)); rectRadius API pairs with server.py adjustments[0].
            const r = bounded(obj.radius === undefined ? 16 : obj.radius, -Infinity, Infinity, 16);
            const ss = Math.max(1, Math.min(w, h));
            const frac = Math.min(0.5, r / ss);
            o.rectRadius = frac * Math.min(box.w, box.h);
          }
          // K106: flips on triangle and rightArrow shapes (the writer's flipH/flipV on the shape transform).
          if ((obj.shape === 'triangle' || obj.shape === 'arrow') && obj.flipH === true) o.flipH = true;
          if ((obj.shape === 'triangle' || obj.shape === 'arrow') && obj.flipV === true) o.flipV = true;
          if (SHADOW_PPTX[obj.shadow] && (obj.shape === undefined || obj.shape === 'rect' || obj.shape === 'ellipse')) o.shadow = Object.assign({ type: 'outer', color: '000000' }, SHADOW_PPTX[obj.shadow]);
          if (obj.shape !== 'line' && obj.gradient && typeof obj.gradient === 'object' && COLOR_RE.test(obj.gradient.to) && GRAD_ANG[obj.gradient.dir] !== undefined) o.objectName = GRAD_MARK + hex(obj.gradient.to) + '_' + obj.gradient.dir;
          const objHyper = linkOf(obj.link, doc.slides.length);
          if (obj.shape === 'line' && (obj.arrowStart === true || obj.arrowEnd === true)) {
            // K156: an arrowed line is written as a real line (a:prstGeom line) so headEnd/tailEnd apply; its width is the bar thickness. Without arrows the bar stays a rectangle.
            const lt = Math.max(2, bounded(obj.h, 0, Infinity, 2));
            const lo = { x: box.x, y: box.y + inch(lt / 2), w: box.w, h: 0, line: { color: hex(obj.color, '#6E63DA'), width: lt * 0.75 } };
            if (box.rotate) lo.rotate = box.rotate;
            if (opacity < 1) lo.line.transparency = (1 - opacity) * 100;
            if (obj.arrowStart === true) lo.line.beginArrowType = 'triangle';
            if (obj.arrowEnd === true) lo.line.endArrowType = 'triangle';
            if (objHyper) lo.hyperlink = objHyper;
            slide.addShape('line', lo);
          } else { if (objHyper) o.hyperlink = objHyper; slide.addShape(kind, o); }
          // K117: shape label as a transparent centered text box over the shape.
          // K127: triangle and diamond labels sit in a region inside the visible part of the shape; for a rotated shape the region center is rotated around the shape center so the label still overlays it.
          if (labelExported(obj)) {
            const lsz = Number.isFinite(obj.labelSize) && obj.labelSize >= 8 && obj.labelSize <= 200 ? Math.round(obj.labelSize) : 24;
            const lreg = obj.shape === 'diamond' ? { l: 0.25, t: 0.27, w: 0.5, h: 0.46 } : obj.shape === 'triangle' ? (obj.flipV === true ? { l: 0.25, t: 0.03, w: 0.5, h: 0.42 } : { l: 0.25, t: 0.55, w: 0.5, h: 0.42 }) : null;
            let lbox = box;
            if (lreg) {
              let dx = (lreg.l + lreg.w / 2 - 0.5) * w, dy = (lreg.t + lreg.h / 2 - 0.5) * h;
              if (rot) { const rad = rot * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad); const rx = dx * c - dy * s; dy = dx * s + dy * c; dx = rx; }
              lbox = { x: inch(x + w / 2 + dx - lreg.w * w / 2), y: inch(y + h / 2 + dy - lreg.h * h / 2), w: inch(lreg.w * w), h: inch(lreg.h * h) };
              if (rot) lbox.rotate = rot;
            }
            slide.addText(obj.label, Object.assign({}, lbox, { align: 'center', valign: 'middle', fontFace: 'Arial', bold: true, fontSize: lsz * 0.75, color: hex(COLOR_RE.test(obj.labelColor) ? obj.labelColor : '#FFFFFF'), margin: [6, 6, 0, 0], wrap: true, fit: 'none' }));
          }
        } else {
          let data;
          try {
            data = await transcode(obj.src === undefined ? '' : obj.src);
          } catch (e) {
            if (e && e.code === 'IMAGE_EXPORT_TOO_LARGE') {
              const n = slideIndex + 1;
              const msg = locale === 'he-IL'
                ? 'הייצוא נעצר: תמונה בשקופית ' + n + ' גדולה מדי לאחר העיבוד. הקטינו או החליפו אותה ונסו שוב.'
                : 'Export stopped: a picture on slide ' + n + ' is too large after processing. Use a smaller picture or replace it and try again.';
              const err = new Error(msg);
              err.code = 'IMAGE_EXPORT_TOO_LARGE';
              err.slide = n;
              throw err;
            }
            throw e;
          }
          const crop = validCrop(obj.crop);
          const o = Object.assign({}, box, { data });
          if (crop) {
            // PptxGenJS writes the crop from a sizing box measured on the full image, and sizes the frame by that box.
            const fw = box.w / (1 - crop.left - crop.right), fh = box.h / (1 - crop.top - crop.bottom);
            o.w = fw; o.h = fh;
            o.sizing = { type: 'crop', x: crop.left * fw, y: crop.top * fh, w: box.w, h: box.h };
          }
          // Both exporters write DrawingML a:alphaModFix for image opacity. PptxGenJS takes transparency as a percentage.
          const imgOpacity = bounded(obj.opacity === undefined ? 1 : obj.opacity, 0, 1, 1);
          if (imgOpacity < 1) o.transparency = (1 - imgOpacity) * 100;
          // K99: alternative text becomes the picture's descr attribute (PptxGenJS altText).
          // K100: images without alt text get a sentinel that is rewritten to an empty descr after writing, so the writer's default (a file name) never becomes the description.
          o.altText = typeof obj.alt === 'string' && obj.alt ? obj.alt : NO_ALT_SENTINEL;
          // K101: picture frames. 'ellipse' uses the writer's rounding flag (prstGeom ellipse). 'rounded' is a
          // roundRect rewritten after writing (marker name), adj 16667 = one sixth of the shorter side, the same
          // ratio the stage, HTML and PNG use.
          if (obj.flipH === true) o.flipH = true;
          if (obj.flipV === true) o.flipV = true;
          if (obj.frame === 'ellipse') o.rounding = true;
          else if (obj.frame === 'rounded') o.objectName = ROUND_FRAME_NAME;
          if (SHADOW_PPTX[obj.shadow] && !obj.frame) o.shadow = Object.assign({ type: 'outer', color: '000000' }, SHADOW_PPTX[obj.shadow]);
          { const imgHyper = linkOf(obj.link, doc.slides.length); if (imgHyper) o.hyperlink = imgHyper; }
          slide.addImage(o);
        }
      }
    }
    const raw = await pres.write({ outputType: 'uint8array' });
    const JSZipCtor = opts.JSZip || root.JSZip;
    if (typeof JSZipCtor !== 'function') throw new Error('PPTX engine is not loaded');
    const zip = await JSZipCtor.loadAsync(raw);
    const names = Object.keys(zip.files).filter((n) => /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(n));
    for (const n of names) {
      let xml = normalizeParagraphs(await zip.file(n).async('string'));
      const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(n);
      const src = m ? slides[Number(m[1]) - 1] : null;
      if (src && m) {
        const si0 = Number(m[1]) - 1;
        const prev = si0 > 0 ? slides[si0 - 1] : null;
        const morphsIn = prev && Array.isArray(prev.objects) && Array.isArray(src.objects) && contPairs(prev.objects, src.objects).length > 0;
        if (morphsIn) xml = addMorphTransition(xml);
        else if (src.transition === 'fade') xml = addFadeTransition(xml);
        // Deck direction uses the same rule as the Present stage (present.js overlay.dir): any he* locale is RTL.
        else if (src.transition === 'slide') xml = addPushTransition(xml, /^he(?:-|$)/i.test(locale) ? 'l' : 'r');
        if (opts.target !== 'canva' && typeof src.advanceMs === 'number' && Number.isFinite(src.advanceMs)) xml = addAdvance(xml, Math.min(600000, Math.max(1000, Math.round(src.advanceMs))));
        // K98: a hidden slide is marked show="0" (PowerPoint's Hide Slide). Not written for the Canva target, which imports a static deck.
        if (opts.target !== 'canva' && src.hidden === true) xml = addHiddenFlag(xml);
        const keys = morphKeysForSlide(slides, si0);
        if (keys.size) xml = renameMorphShapes(xml, exportedShapes(exportObjectsOf(doc, src)).map((e) => (e.obj && typeof e.obj.cont === 'string' && keys.has(e.obj.cont) ? e.obj.cont : null)));
      }
      if (m) xml = xml.split('descr="' + NO_ALT_SENTINEL + '"').join('descr=""');
      if (m && xml.includes(ROUND_FRAME_NAME)) xml = xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, (pic) => (pic.includes(ROUND_FRAME_NAME)
        ? pic.split(ROUND_FRAME_NAME).join('Picture').replace(/<a:prstGeom prst="rect">\s*<a:avLst\s*\/>\s*<\/a:prstGeom>/, '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 16667"/></a:avLst></a:prstGeom>').replace(/<a:prstGeom prst="rect"\s*\/>/, '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 16667"/></a:avLst></a:prstGeom>')
        : pic));
      if (m && xml.includes(GRAD_MARK)) xml = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (sp) => {
        const mk = /Shape __studio_grad__([0-9A-F]{6})_([vhd])/.exec(sp);
        if (!mk) return sp;
        const clean = sp.replace(/Shape __studio_grad__[0-9A-F]{6}_[vhd]/, 'Shape');
        const f = /<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"(?:\/>|>(<a:alpha val="\d+"\/>)<\/a:srgbClr>)<\/a:solidFill>/.exec(clean);
        if (!f) return clean;
        const stop = (pos, c) => '<a:gs pos="' + pos + '"><a:srgbClr val="' + c + '">' + (f[2] || '') + '</a:srgbClr></a:gs>';
        return clean.replace(f[0], '<a:gradFill rotWithShape="1"><a:gsLst>' + stop(0, f[1]) + stop(100000, mk[1]) + '</a:gsLst><a:lin ang="' + GRAD_ANG[mk[2]] + '" scaled="0"/></a:gradFill>');
      });
      if (m) xml = styleLineBreaks(xml);
      if (m) xml = uniqueShapeIds(xml);
      // K160: PptxGenJS also writes gridSpan/rowSpan on the cells a merge covers; a covered cell carries only hMerge/vMerge.
      if (/hMerge=|vMerge=/.test(xml)) xml = xml.replace(/<a:tc ([^>]*)>/g, (w, a) => (/(?:hMerge|vMerge)=/.test(a) ? '<a:tc ' + a.replace(/\s*(?:gridSpan|rowSpan)="\d+"/g, '').trim() + '>' : w));
      // Entrance animations go LAST: uniqueShapeIds renumbers cNvPr ids whenever PptxGenJS reused one across
      // object families (a table and a shape on one slide both get id 2), and spTgt spids are cNvPr ids, so a
      // timing tree written before the renumber would point at stale ids. Canva imports no animations.
      if (src && m && opts.target !== 'canva') xml = addEntranceFades(xml, exportedShapes(exportObjectsOf(doc, src)));
      zip.file(n, xml);
    }
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  // Entrance animations: fade, rise, zoom and wipe are exported (K29 added rise and zoom, K-wipe adds wipe); blur stays a disclosed loss.
  // Envelope grounding (K26 review): tmRoot/mainSeq/group nesting and the mainSeq prevCondLst/nextCondLst
  // (onPrev/onNext, sldTgt, delay 0) mirror a PowerPoint-authored slide sample (real presentation XML).
  // The auto-start group delay 0 (vs PowerPoint's click-group delay="indefinite"), the omission of bldLst,
  // and no stCondLst on p:set are unverified: no PowerPoint-authored AUTO-START sample was available, and
  // the ECMA animEffect example covers only the animEffect leaf itself.
  // Structure follows the PowerPoint entrance envelope (tmRoot > mainSeq > click group > effect par):
  // a p:set flipping style.visibility plus a p:animEffect filter="fade" per object (presetID 10 = fade
  // entrance, the documented ECMA-376 example), in one auto-starting group (group delay 0, first effect
  // afterEffect, the rest withEffect) with per-effect delay and duration from the object's clamped plan,
  // mirroring PresentEnter.plan for kind 'fade' (delay 0-5000 default 0, duration 50-3000 default 400).
  // A unit test pins the agreement of the two clamp copies. Verified by file structure and LibreOffice
  // import; PowerPoint playback not verified. Fail closed on unexpected slide XML.
  function enterFadePlan(obj) {
    if (!obj || typeof obj !== 'object' || !obj.enter || typeof obj.enter !== 'object' || obj.enter.kind !== 'fade') return null;
    const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    return { delayMs: clampN(Math.round(num(obj.enter.delayMs, 0)), 0, 5000), durMs: clampN(Math.round(num(obj.enter.durMs, 400)), 50, 3000) };
  }

  // K29: rise and zoom entrances export too. entrancePlan accepts every PresentEnter kind and returns the
  // clamped delay/duration (the same clamps, via enterFadePlan) plus the kind. Motion mirrors the app's
  // keyframes (PresentEnter.plan): rise = translateY(24px)->0 with a fade, zoom = scale(.85)->1 with a fade.
  // rise writes p:animMotion on a relative path 24/720 of the slide height (LibreOffice reads it as a real
  // ooo-entrance-fly-in from-bottom with the path preserved; an animEffect "fly in" filter degrades to an
  // empty transitionFilter there). zoom writes p:animScale from 85% to 100% (LibreOffice: ooo-entrance-zoom
  // sub-type "in" with a real animateTransform; an animEffect "zoom" filter degrades the same way).
  // Preset labels (for the reader's animation pane): fade 10/entr/0 (ECMA example). rise 2/entr/4 and
  // zoom 23/entr/16 are the CLOSEST gallery labels, not a claim of PowerPoint's exact presets: PowerPoint's
  // Fly In enters from off-screen, not a 24px rise, and 23/16 is unsourced for the modern Zoom (a catalog
  // lists 53, unverified by us; the ooxml corpus's fly 4=left / zoom 0 disagrees with LibreOffice's reading).
  // They stay because they are load-bearing: LibreOffice DROPS the effect entirely when presetID/presetSubtype
  // are removed, even with presetClass kept (K30 probe, three variants converted and compared). With them,
  // LO reads the real motion (from-bottom fly-in with the path, zoom "in" with the transform). PowerPoint
  // playback remains unverified; the UI copy says the file may need checking in PowerPoint.
  // Path syntax follows a PowerPoint-authored sample: segments end with " E" and ptsTypes stays empty
  // (ithelp.ithome.com.tw/articles/10187613: path="M 0 0  L 0.25 0  E" ptsTypes="").
  // Wipe entrance: the app's wipe is a top-down clip reveal (PresentEnter.plan: clip-path inset(0 0 100% 0) -> 0, opacity
  // untouched), so it maps to a bare animEffect filter="wipe(down)" with NO fade ride. wipe(down) is an ECMA-376 reserved
  // filter (19.5.3; MS-OE376 lists it for Office 2007+). LibreOffice probe (exported deck, filter swapped, converted to
  // flat ODP): LO reads it as a real entrance barWipe topToBottom reverse; the fromTop/fromBottom/fromLeft spellings are
  // dropped (empty smil:type). Preset label presetID="22" presetClass="entr" presetSubtype="4" (Wipe, from top) matches two
  // independent third-party corpora (the pptx-animation-skill filter vocabulary marks 22/4 visually-verified in PowerPoint;
  // ts-pptx and genoffice emit the same triple); we did not verify PowerPoint playback ourselves.
  function entrancePlan(obj) {
    if (!obj || typeof obj !== 'object' || !obj.enter || typeof obj.enter !== 'object') return null;
    const kind = obj.enter.kind;
    if (kind !== 'fade' && kind !== 'rise' && kind !== 'zoom' && kind !== 'wipe') return null;
    const clamped = enterFadePlan({ enter: { kind: 'fade', delayMs: obj.enter.delayMs, durMs: obj.enter.durMs } });
    return { kind, delayMs: clamped.delayMs, durMs: clamped.durMs };
  }

  // K92/K97: fade, rise and zoom exits are written (presetClass exit; rise = animMotion down 24px + fade out, zoom = animScale 100% to 85% + fade out, mirroring PresentEnter.planExit). start is 'auto' or 'click' (default click), same clamps as PresentEnter.planExit.
  function exitPlan(obj) {
    if (!obj || typeof obj !== 'object' || !obj.exit || typeof obj.exit !== 'object' || obj.exit.kind !== 'fade' && obj.exit.kind !== 'rise' && obj.exit.kind !== 'zoom') return null;
    const clamped = enterFadePlan({ enter: { kind: 'fade', delayMs: obj.exit.delayMs, durMs: obj.exit.durMs } });
    return { kind: obj.exit.kind, delayMs: clamped.delayMs, durMs: clamped.durMs, start: obj.exit.start === 'auto' ? 'auto' : 'click' };
  }

  // K98: CT_Slide has an optional show attribute (default true); show="0" is Hide Slide. Fails closed when the root tag is not the one this writer emits.
  function addHiddenFlag(xml) {
    if ((xml.match(/<p:sld[ >]/g) || []).length !== 1 || /<p:sld[^>]*\sshow=/.test(xml)) {
      const err = new Error('Hidden slide flag could not be written safely');
      err.code = 'HIDDEN_EXPORT_UNSAFE';
      throw err;
    }
    return xml.replace('<p:sld ', '<p:sld show="0" ');
  }

  // The slide XML's p:cNvPr ids in document order are the group root followed by exportedShapes(objects)
  // in order (the same mapping renameMorphShapes relies on); each table consumes exactly one entry and each
  // labeled shape consumes two (the shape, then its label text box).
  function addEntranceFades(xml, exported) {
    const plans = exported.map((e) => (e.obj ? entrancePlan(e.obj) : null));
    const exits = exported.map((e) => (e.obj ? exitPlan(e.obj) : null));
    if (!plans.some(Boolean) && !exits.some(Boolean)) return xml;
    const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)" name="[^"]*"/g)].map((m) => m[1]);
    // CT_Slide order is cSld, clrMapOvr, transition, timing, extLst. Instead of enumerating what may not
    // precede the appended timing (an extLst could hide after AlternateContent, whitespace, or a self-closing
    // clrMapOvr), require the known-good ending: the last child before </p:sld> must be exactly the clrMapOvr,
    // a transition, or a morph AlternateContent wrapper. Anything else (slide-level extLst, existing timing,
    // whitespace-shifted surprises) fails closed. A NESTED extLst is fine: PptxGenJS marks every table frame
    // with one ({D42A27DB-...} inside nvGraphicFramePr), and slides with tables must still get entrances.
    const beforeClose = xml.slice(0, xml.lastIndexOf('</p:sld>')).replace(/\s+$/, '');
    const safeTail = /<\/p:clrMapOvr>$/.test(beforeClose) || /<\/p:transition>$/.test(beforeClose) || /<\/mc:AlternateContent>$/.test(beforeClose);
    // The tail check alone is not enough: a p:timing earlier in the slide (before a final transition) would
    // pass it and gain a second p:timing, so an existing timing anywhere fails closed too (K28 review).
    if (ids.length !== exported.length + 1 || (xml.match(/<\/p:sld>/g) || []).length !== 1 || !safeTail || xml.indexOf('<p:timing') >= 0) {
      const err = new Error('Entrance animation could not be written safely');
      err.code = 'ENTRANCE_EXPORT_UNSAFE';
      throw err;
    }
    let nid = 1;
    const id = () => String(nid++);
    const RISE_PATH = 'M 0 ' + String(Math.round((24 / SLIDE_H) * 1e4) / 1e4) + '  L 0 0  E'; // the app's 24px rise, in slide-height fractions, PowerPoint-authored path syntax (trailing E, empty ptsTypes)
    const fadeXml = (spid, durMs) => '<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="' + id() + '" dur="' + durMs + '"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl></p:cBhvr></p:animEffect>';
    const effectXml = (spid, plan, nodeType) => {
      const effId = id(), setId = id();
      const preset = plan.kind === 'rise' ? 'presetID="2" presetClass="entr" presetSubtype="4"' : plan.kind === 'zoom' ? 'presetID="23" presetClass="entr" presetSubtype="16"' : plan.kind === 'wipe' ? 'presetID="22" presetClass="entr" presetSubtype="4"' : 'presetID="10" presetClass="entr" presetSubtype="0"';
      let behavior;
      if (plan.kind === 'wipe') {
        behavior = '<p:animEffect transition="in" filter="wipe(down)"><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl></p:cBhvr></p:animEffect>';
      } else if (plan.kind === 'rise') {
        behavior = '<p:animMotion origin="layout" path="' + RISE_PATH + '" pathEditMode="relative" ptsTypes=""><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '" fill="hold"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>';
      } else if (plan.kind === 'zoom') {
        behavior = '<p:animScale><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '" fill="hold"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl></p:cBhvr><p:from x="85000" y="85000"/><p:to x="100000" y="100000"/></p:animScale>';
      } else {
        behavior = fadeXml(spid, plan.durMs);
      }
      // rise and zoom fade while moving/scaling in the app (PresentEnter.plan keyframes), so the fade rides along.
      // wipe is a pure clip reveal in the app (opacity untouched), so it gets no ride.
      const ride = plan.kind === 'fade' || plan.kind === 'wipe' ? '' : fadeXml(spid, plan.durMs);
      return '<p:par><p:cTn id="' + effId + '" ' + preset + ' fill="hold" nodeType="' + nodeType + '">'
        + '<p:stCondLst><p:cond delay="' + plan.delayMs + '"/></p:stCondLst><p:childTnLst>'
        + '<p:set><p:cBhvr><p:cTn id="' + setId + '" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>'
        + behavior + ride
        + '</p:childTnLst></p:cTn></p:par>';
    };
    const exitXml = (spid, plan, nodeType) => {
      const effId = id();
      const motion = plan.kind === 'rise'
        ? '<p:animMotion origin="layout" path="M 0 0  L 0 ' + String(Math.round((24 / SLIDE_H) * 1e4) / 1e4) + '  E" pathEditMode="relative" ptsTypes=""><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '" fill="hold"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>'
        : plan.kind === 'zoom'
          ? '<p:animScale><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '" fill="hold"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl></p:cBhvr><p:from x="100000" y="100000"/><p:to x="85000" y="85000"/></p:animScale>'
          : '';
      const preset = plan.kind === 'rise' ? 'presetID="2" presetClass="exit" presetSubtype="4"' : plan.kind === 'zoom' ? 'presetID="23" presetClass="exit" presetSubtype="16"' : 'presetID="10" presetClass="exit" presetSubtype="0"';
      const eff = motion + '<p:animEffect transition="out" filter="fade"><p:cBhvr><p:cTn id="' + id() + '" dur="' + plan.durMs + '"/><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl></p:cBhvr></p:animEffect>';
      const setXml = '<p:set><p:cBhvr><p:cTn id="' + id() + '" dur="1" fill="hold"><p:stCondLst><p:cond delay="' + (plan.durMs - 1) + '"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="' + spid + '"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="hidden"/></p:to></p:set>';
      return '<p:par><p:cTn id="' + effId + '" ' + preset + ' fill="hold" nodeType="' + nodeType + '">'
        + '<p:stCondLst><p:cond delay="' + plan.delayMs + '"/></p:stCondLst><p:childTnLst>' + eff + setXml + '</p:childTnLst></p:cTn></p:par>';
    };
    const isClickEnter = (i) => !!(plans[i] && exported[i].obj.enter && exported[i].obj.enter.start === 'click');
    // A labeled shape's label text box (the next exported entry, one cNvPr later) animates with its shape:
    // same plan, always withEffect, so one click stays one click and the app's one-object behavior carries over.
    const lblSpid = (i) => (exported[i] && exported[i].obj && exported[i + 1] && exported[i + 1].label === exported[i].obj ? ids[i + 2] : null);
    // Start-with-the-slide objects share the first group (first effect afterEffect, the rest withEffect), as before. Each click-start object
    // is its own click step after it, in object order (outer par waits on delay="indefinite", effect nodeType clickEffect), matching
    // Present's one-reveal-per-click stepping. Only the exact shape written here is read back by the importer (strict-shape rule).
    let autoBody = '';
    let clickSteps = '';
    let first = true;
    plans.forEach((plan, i) => {
      const ex = exits[i];
      const chained = ex && ex.start === 'auto' && isClickEnter(i); // auto exit after a click entrance starts at that reveal (as in Present)
      const lb = lblSpid(i);
      if (plan) {
        if (isClickEnter(i)) {
          clickSteps += '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>'
            + '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
            + effectXml(ids[i + 1], plan, 'clickEffect')
            + (lb ? effectXml(lb, plan, 'withEffect') : '')
            + (chained ? exitXml(ids[i + 1], ex, 'withEffect') + (lb ? exitXml(lb, ex, 'withEffect') : '') : '')
            + '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>';
        } else {
          autoBody += effectXml(ids[i + 1], plan, first ? 'afterEffect' : 'withEffect') + (lb ? effectXml(lb, plan, 'withEffect') : '');
          first = false;
        }
      }
      if (ex && ex.start === 'auto' && !chained) {
        autoBody += exitXml(ids[i + 1], ex, first ? 'afterEffect' : 'withEffect') + (lb ? exitXml(lb, ex, 'withEffect') : '');
        first = false;
      }
    });
    // Click exits: one click step each, after every click entrance, in object order (Present's order).
    exits.forEach((ex, i) => {
      if (!ex || ex.start !== 'click') return;
      clickSteps += '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>'
        + '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        + exitXml(ids[i + 1], ex, 'clickEffect')
        + (lblSpid(i) ? exitXml(lblSpid(i), ex, 'withEffect') : '')
        + '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>';
    });
    const autoGroup = autoBody
      ? '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        + '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        + autoBody
        + '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>'
      : '';
    const timing = '<p:timing><p:tnLst><p:par><p:cTn id="' + id() + '" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
      + '<p:seq concurrent="1" nextAc="seek"><p:cTn id="' + id() + '" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
      + autoGroup + clickSteps
      + '</p:childTnLst></p:cTn>'
      // prevCondLst/nextCondLst mirror a PowerPoint-authored slide sample (real presentation XML):
      // the main sequence steps on slide next/prev with no delay.
      + '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
      + '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
      + '</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
    return xml.replace('</p:sld>', timing + '</p:sld>');
  }

  const api = { exportDeck, findTables, addFadeTransition, addPushTransition, addAdvance, addEntranceFades, addHiddenFlag, enterFadePlan, entrancePlan, exitPlan, addMorphTransition, renameMorphShapes, contPairs, exportedShapes, morphKeysForSlide, MORPH_DUR_MS, styleLineBreaks, skippedItems, motionLosses, canvaAssessment, interruptedNumbering, normalizeParagraphs, textRuns, resolveRtl, browserTranscode, sniffImageBytes, JPEG_EXPORT_QUALITY };
  root.PSPptxExport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
