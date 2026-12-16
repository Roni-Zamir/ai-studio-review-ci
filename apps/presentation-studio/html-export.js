'use strict';
// Self-contained animated HTML deck export (browser "code" output).
// Builds ONE offline .html file from a normalized presentation document: inline CSS/JS only, images are
// already data URIs, fonts are the editor's system-font allow-list, and a CSP meta tag blocks every
// network request, so the file cannot phone anywhere. Declarative motion (object.enter, slide.transition)
// is rendered as data-driven CSS animation only: allow-listed kinds, clamped numbers, never executed script.
// Browser global AIStudioHtmlExport; Node via require. No DOM, storage or clock access at build time.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioHtmlExport = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const W = 1280, H = 720;
  const flipClip = (c, h, v) => ((h || v) ? c.replace(/(-?[\d.]+)(%?) (-?[\d.]+)(%?)/g, (m, x, px, y, py) => (h ? (100 - Number(x)) + '%' : x + px) + ' ' + (v ? (100 - Number(y)) + '%' : y + py)) : c);
  const SHADOW_CSS = { soft: '0 4px 12px rgba(0,0,0,.3)', hard: '4px 4px 0 rgba(0,0,0,.35)', glow: '0 0 16px 2px rgba(113,105,237,.75)' };
  const TEXT_SHADOW_CSS = { soft: '0 2px 6px rgba(0,0,0,.35)', hard: '2px 2px 0 rgba(0,0,0,.4)' };
  // K125: text outline presets as -webkit-text-stroke (width and color); paint-order keeps the fill on top of the stroke.
  const TEXT_OUTLINE_CSS = { dark: '2px #111111', light: '2px #FFFFFF' };
  const shadowStyle = (o) => ((o.type === 'shape' ? (o.shape === undefined || o.shape === 'rect' || o.shape === 'ellipse') : o.type === 'image' && !o.frame) && SHADOW_CSS[o.shadow] ? 'box-shadow:' + SHADOW_CSS[o.shadow] + ';' : '');
  const PRESET_CLIP = { triangle: 'polygon(50% 0,100% 100%,0 100%)', diamond: 'polygon(50% 0,100% 50%,50% 100%,0 50%)', arrow: 'polygon(0 25%,60% 25%,60% 0,100% 50%,60% 100%,60% 75%,0 75%)',star:'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)',pentagon:'polygon(50% 0,100% 38%,81% 100%,19% 100%,0 38%)',hexagon:'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)',chevron:'polygon(0 0,75% 0,100% 50%,75% 100%,0 100%,25% 50%)',plus:'polygon(36% 0,64% 0,64% 36%,100% 36%,100% 64%,64% 64%,64% 100%,36% 100%,36% 64%,0 64%,0 36%,36% 36%)' };
  const wedgePts = (a1, a2, ir) => { const rad = (d) => d * Math.PI / 180, P = (a, r) => [0.5 + 0.5 * r * Math.sin(rad(a)), 0.5 - 0.5 * r * Math.cos(rad(a))]; const span = a2 - a1, n = Math.max(4, Math.ceil(span / 7.5)), pts = []; if (ir > 0) { for (let k = 0; k <= n; k++) pts.push(P(a1 + span * k / n, 1)); for (let k = n; k >= 0; k--) pts.push(P(a1 + span * k / n, ir)); } else { pts.push([0.5, 0.5]); for (let k = 0; k <= n; k++) pts.push(P(a1 + span * k / n, 1)); } return pts; };
  // Wedge (pie/donut slice): same polygon math as the editor stage; angles are degrees, 0 = top, clockwise.
  const wedgeClip = (o) => { const p = (v) => Math.round(v * 10000) / 100; return 'polygon(' + wedgePts(o.angleStart, o.angleEnd, o.innerRatio || 0).map(([x, y]) => p(x) + '% ' + p(y) + '%').join(',') + ')'; };
  const ENTER_KINDS = ['fade', 'rise', 'zoom', 'wipe', 'blur'];
  const TRANSITION_KINDS = ['fade', 'slide'];
  const FONTS = ['Arial', 'Aptos', 'Calibri', 'David', 'Tahoma', 'Segoe UI'];
  const ALIGNS = ['left', 'center', 'right'];
  const DIRS = ['rtl', 'ltr', 'auto'];
  const HEX = /^#[0-9a-fA-F]{6}$/;
  // Full-match validation: the string is inserted into a quoted src attribute, so a prefix-only test
  // would let a quote in the tail break out and create an executable event attribute.
  const IMG_SRC = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const SOFT = '\u2028'; // richtext soft line break
  const MAX_LEVEL = 8;

  const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escapeAttr = (s) => escapeHtml(s).replace(/"/g, '&quot;');
  const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const round = (n) => Math.round(n * 1000) / 1000;
  const px = (n) => round(n) + 'px';
  const hexOr = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d);
  const fontOr = (v, d) => (FONTS.includes(v) ? v : d);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  // --- declarative motion: re-validated here too, because export must be safe on any in-memory document ---
  function readEnter(source, report, where) {
    if (source === undefined || source === null) return null;
    if (typeof source !== 'object' || Array.isArray(source) || !ENTER_KINDS.includes(source.kind)) {
      if (!(source && source.kind === 'none')) report.dropped.push({ where, field: 'enter', reason: 'unknown entrance animation' });
      return null;
    }
    const delayMs = clamp(Math.round(num(source.delayMs, 0)), 0, 5000);
    const durMs = clamp(Math.round(num(source.durMs, 400)), 50, 3000);
    if (delayMs !== source.delayMs || durMs !== source.durMs) report.clamped++;
    return { kind: source.kind, delayMs, durMs, start: source.start === 'click' ? 'click' : 'auto' };
  }
  // K91: exit animation (object.exit): fade, rise, zoom; start 'auto' or (default) 'click'. Re-validated like readEnter.
  const EXIT_KINDS = ['fade', 'rise', 'zoom'];
  function readExit(source, report, where) {
    if (source === undefined || source === null) return null;
    if (typeof source !== 'object' || Array.isArray(source) || !EXIT_KINDS.includes(source.kind)) {
      report.dropped.push({ where, field: 'exit', reason: 'unknown exit animation' });
      return null;
    }
    const delayMs = clamp(Math.round(num(source.delayMs, 0)), 0, 5000);
    const durMs = clamp(Math.round(num(source.durMs, 400)), 50, 3000);
    if (delayMs !== source.delayMs || durMs !== source.durMs) report.clamped++;
    return { kind: source.kind, delayMs, durMs, start: source.start === 'auto' ? 'auto' : 'click' };
  }
  function readTransition(source, report, where) {
    if (source === undefined || source === null || source === 'none') return null;
    if (!TRANSITION_KINDS.includes(source)) { report.dropped.push({ where, field: 'transition', reason: 'unknown slide transition' }); return null; }
    return source;
  }

  // --- rich text: same paragraphs/runs semantics as richtext.js render() (markers, numbering, soft breaks) ---
  const levelOf = (para) => clamp(Math.trunc(num(para.level, 0)), 0, MAX_LEVEL);
  function listNumbers(paras) {
    const counts = [];
    return paras.map((para) => {
      if (!para.list) { counts.length = 0; return null; }
      const level = levelOf(para);
      if (para.list === 'bullet') { counts.length = Math.min(counts.length, level); return null; }
      counts.length = level + 1;
      if (Number.isInteger(para.listStart) && para.listStart >= 2 && para.listStart <= 999) return (counts[level] = para.listStart);
      return (counts[level] = (counts[level] || 0) + 1);
    });
  }
  // K135: same marker text as richtext.js markerText (kept equal by a test).
  const BULLET_CHARS = { disc: '\u2022', circle: '\u25E6', square: '\u25AA', dash: '\u2013' };
  const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  function markerText(para, n) {
    if (para.list === 'bullet') return Object.hasOwn(BULLET_CHARS, para.listStyle) ? BULLET_CHARS[para.listStyle] : BULLET_CHARS.disc;
    if (para.listStyle === 'alpha') { let t = '', k = n; while (k > 0) { k -= 1; t = String.fromCharCode(97 + (k % 26)) + t; k = Math.floor(k / 26); } return t + '.'; }
    if (para.listStyle === 'roman') { let t = '', k = n; for (const [v, r] of ROMAN) while (k >= v) { t += r; k -= v; } return t + '.'; }
    return n + '.';
  }
  let slideTotal = 0;   // set by build(): '#slide:N' links to a slide that does not exist stay plain text
  function runHtml(run) {
    let style = '';
    if (run.bold === true) style += 'font-weight:750;';
    if (run.italic === true) style += 'font-style:italic;';
    const deco = []; if (run.underline === true) deco.push('underline'); if (run.strike === true) deco.push('line-through'); if (deco.length) style += 'text-decoration:' + deco.join(' ') + ';';
    if (typeof run.highlight === 'string' && HEX.test(run.highlight)) style += 'background:' + run.highlight + ';';
    if (typeof run.color === 'string' && HEX.test(run.color)) style += 'color:' + run.color + ';';
    if (typeof run.fontSize === 'number' && Number.isFinite(run.fontSize)) style += 'font-size:' + round(clamp(run.fontSize, 12, 120)) + 'px;';
    if (FONTS.includes(run.fontFamily)) style += 'font-family:' + run.fontFamily + ';';
    if (run.baseline === 'super' || run.baseline === 'sub') style += 'vertical-align:' + run.baseline + ';font-size:0.75em;'; // last so the em size wins over the px size
    const text = String(run.text === undefined || run.text === null ? '' : run.text);
    const body = escapeHtml(text).split(SOFT).join('<br>');
    const span = '<span' + (style ? ' style="' + style + '"' : '') + '>' + body + '</span>';
    // K153: run link. https opens in a new tab; '#slide:N' jumps inside the page (see the click handler in the page script).
    if (typeof run.link === 'string') {
      const m = /^#slide:([1-9][0-9]{0,3})$/.exec(run.link);
      if (m && Number(m[1]) <= slideTotal) return '<a class="deck-link" href="#" data-goto="' + m[1] + '" style="color:inherit">' + span + '</a>';
      if (!m && /^https:\/\/[^\s\u0000-\u001f\u007f"<>]{1,2000}$/i.test(run.link)) return '<a class="deck-link" href="' + escapeAttr(run.link) + '" target="_blank" rel="noopener noreferrer" style="color:inherit">' + span + '</a>';
    }
    return span;
  }
  function paragraphsHtml(paras, defaults) {
    const numbers = listNumbers(paras);
    let out = '';
    paras.forEach((para, i) => {
      const runs = Array.isArray(para.runs) ? para.runs : [];
      const dir = DIRS.includes(para.dir) ? para.dir : defaults.dir;
      const align = ALIGNS.includes(para.align) ? para.align : defaults.align;
      let style = 'text-align:' + align + ';';
      // Same rule as richtext.js render(): when every run states a size, the paragraph's own line box takes the largest of them.
      if (para.list !== 'bullet' && para.list !== 'number' && runs.length && runs.every((r) => r && typeof r.fontSize === 'number' && Number.isFinite(r.fontSize) && r.fontSize > 0)) style += 'font-size:' + round(clamp(Math.max(...runs.map((r) => r.fontSize)), 12, 120)) + 'px;';
      let marker = '';
      if (para.list === 'bullet' || para.list === 'number') {
        marker = markerText(para, numbers[i]);
        style += 'padding-inline-start:' + levelOf(para) * 1.25 + 'em;';
        const first = runs[0];
        if (first && typeof first.color === 'string' && HEX.test(first.color)) style += '--rt-marker-color:' + first.color + ';';
        if (first && typeof first.fontSize === 'number' && Number.isFinite(first.fontSize)) style += '--rt-marker-size:' + round(clamp(first.fontSize, 12, 120)) + 'px;';
      }
      const body = runs.length ? runs.map(runHtml).join('') : '<br>';
      out += '<div class="rt-p" dir="' + dir + '" style="' + style + '"' + (marker ? ' data-marker="' + escapeAttr(marker) + '"' : '') + '>' + body + '</div>';
    });
    return out;
  }

  function objectHtml(o, localeDir, report, slideNo, index) {
    const where = 'slide ' + slideNo + ' object ' + (index + 1);
    if (!o || typeof o !== 'object' || !['text', 'shape', 'image'].includes(o.type)) { report.skipped.push({ where, reason: 'unsupported type' }); return ''; }
    for (const k of ['x', 'y', 'w', 'h']) if (!Number.isFinite(o[k])) { report.skipped.push({ where, reason: 'missing geometry' }); return ''; }
    const enter = readEnter(o.enter, report, where);
    const exit = readExit(o.exit, report, where);
    const dir = DIRS.includes(o.dir) ? o.dir : localeDir;
    const opacity = clamp(num(o.opacity, 1), 0, 1);
    let attrs = ' class="obj ' + o.type + '" style="left:' + px(o.x) + ';top:' + px(o.y) + ';width:' + px(o.w) + ';height:' + px(o.h) + ';opacity:' + String(opacity) + '" dir="' + dir + '"';
    let anim = '<div class="anim"' + (enter ? ' data-enter="' + enter.kind + '"' + (enter.start === 'click' ? ' data-start="click"' : '') + ' style="--dur:' + enter.durMs + 'ms;--del:' + enter.delayMs + 'ms"' : '') + '>';
    let rotStyle = '';
    if (Number.isFinite(o.rotation) && o.rotation) rotStyle = 'transform:rotate(' + round(o.rotation) + 'deg)';
    let inner = '';
    if (o.type === 'text') {
      const fontSize = clamp(num(o.fontSize, 40), 1, 400);
      const style = 'color:' + hexOr(o.color, '#1A2943') + ';font-size:' + px(fontSize) + ';font-weight:' + (o.bold ? '750' : '450') +
        ';font-family:' + fontOr(o.fontFamily, 'Arial') + ';text-align:' + (ALIGNS.includes(o.align) ? o.align : 'right');
      const defaults = { align: ALIGNS.includes(o.align) ? o.align : 'right', dir };
      const body = Array.isArray(o.paragraphs) ? paragraphsHtml(o.paragraphs, defaults) : escapeHtml(String(o.text === undefined || o.text === null ? '' : o.text)).split('\n').join('<br>');
      const iv=o.insets;const ip=iv&&['l','t','r','b'].every(k=>typeof iv[k]==='number'&&Number.isFinite(iv[k])&&iv[k]>=0&&iv[k]<=600)?'padding:'+iv.t+'px '+iv.r+'px '+iv.b+'px '+iv.l+'px;box-sizing:border-box':'';
      const bgc = typeof o.bgColor === 'string' && HEX.test(o.bgColor) ? ';background:' + o.bgColor : '';
      const tsh = o.textShadow === 'soft' || o.textShadow === 'hard' ? ';text-shadow:' + TEXT_SHADOW_CSS[o.textShadow] : '';
      const tout = o.textOutline === 'dark' || o.textOutline === 'light' ? ';-webkit-text-stroke:' + TEXT_OUTLINE_CSS[o.textOutline] + ';paint-order:stroke fill' : '';
      const lsp = typeof o.letterSpacing === 'number' && Number.isFinite(o.letterSpacing) && Math.round(o.letterSpacing) !== 0 && o.letterSpacing >= -5 && o.letterSpacing <= 20 ? ';letter-spacing:' + Math.round(o.letterSpacing) + 'px' : '';
      const lh = typeof o.lineSpacing === 'number' && o.lineSpacing >= 1 && o.lineSpacing <= 2.5 && o.lineSpacing !== 1.2 ? ';line-height:' + o.lineSpacing : '';
      const va = o.valign === 'middle' ? 'display:flex;flex-direction:column;justify-content:center' : o.valign === 'bottom' ? 'display:flex;flex-direction:column;justify-content:flex-end' : '';
      inner = '<div class="rot t" style="' + (rotStyle ? rotStyle + ';' : '') + style + bgc + lsp + tsh + tout + lh + '"><div class="inner-text"'+(o.autofit === 'shrink' ? ' data-af="1"' : '')+' style="'+ip+(ip && va ? ';' : '')+va+(typeof o.paraSpacing === 'number' && o.paraSpacing >= 1 && o.paraSpacing <= 48 ? ((ip || va) ? ';' : '') + '--para-gap:' + o.paraSpacing + 'px' : '')+'">' + body + '</div></div>';
    } else if (o.type === 'shape') {
      const shape = ['rect', 'ellipse', 'line', 'triangle', 'diamond', 'arrow', 'star', 'pentagon', 'hexagon', 'chevron', 'plus', 'wedge'].includes(o.shape) ? o.shape : 'rect';
      const gr = shape !== 'line' && o.gradient && typeof o.gradient === 'object' && hexOr(o.gradient.to, null) && ({ v: 180, h: 90, d: 135 })[o.gradient.dir];
      let style = 'background:' + (gr ? 'linear-gradient(' + gr + 'deg,' + hexOr(o.color, '#6E63DA') + ',' + o.gradient.to + ')' : hexOr(o.color, '#6E63DA')) + ';';
      if (shape === 'ellipse') style += 'border-radius:50%;';
      else if (shape === 'line') style += 'border-radius:0;height:' + px(Math.max(2, o.h)) + ';';
      // K156: arrowheads on a line. The bar is cut half a head short on each arrowed side and the head is a clipped triangle in the same colour.
      const lineArrow = shape === 'line' && (o.arrowStart === true || o.arrowEnd === true);
      let arrowHeads = '';
      if (lineArrow) {
        const t = Math.max(2, o.h), aH = Math.max(12, 4 * t), aL = Math.min(aH, o.w / 2), col = hexOr(o.color, '#6E63DA');
        const cs = o.arrowStart === true ? aL / 2 : 0, ce = o.arrowEnd === true ? aL / 2 : 0;
        style += 'overflow:visible;background:linear-gradient(to right,transparent ' + px(cs) + ',' + col + ' ' + px(cs) + ',' + col + ' calc(100% - ' + px(ce) + '),transparent calc(100% - ' + px(ce) + '));';
        const head = (end) => '<div class="line-head" data-end="' + (end ? 'end' : 'start') + '" style="position:absolute;top:50%;width:' + px(aL) + ';height:' + px(aH) + ';transform:translateY(-50%);background:' + col + ';left:' + (end ? 'calc(100% - ' + px(aL) + ')' : '0') + ';clip-path:' + (end ? 'polygon(0 0,100% 50%,0 100%)' : 'polygon(100% 0,0 50%,100% 100%)') + '"></div>';
        arrowHeads = (o.arrowStart === true ? head(false) : '') + (o.arrowEnd === true ? head(true) : '');
      }
      else if (PRESET_CLIP[shape]) style += 'border-radius:0;clip-path:' + flipClip(PRESET_CLIP[shape], o.flipH === true && shape !== 'diamond', o.flipV === true && shape !== 'diamond') + ';';
      else if (shape === 'wedge') style += 'border-radius:0;clip-path:' + wedgeClip(o) + ';';
      else style += 'border-radius:' + px(clamp(num(o.radius, 0), 0, 250)) + ';';
      if (hexOr(o.stroke, null) && !PRESET_CLIP[shape] && shape !== 'wedge' && !lineArrow) style += 'border:' + px(clamp(num(o.strokeWidth, 0), 0, 20) || 2) + (o.strokeDash === 'dashed' ? ' dashed ' : o.strokeDash === 'dotted' ? ' dotted ' : ' solid ') + o.stroke + ';';
      // K127: labels extended to triangle and diamond; the region (fractions of the box) keeps the label inside the visible part of the clip shape.
      const lreg = shape === 'diamond' ? { l: 0.25, t: 0.27, w: 0.5, h: 0.46 } : shape === 'triangle' ? (o.flipV === true ? { l: 0.25, t: 0.03, w: 0.5, h: 0.42 } : { l: 0.25, t: 0.55, w: 0.5, h: 0.42 }) : null;
      const lpct = (v) => Math.round(v * 10000) / 100;
      const lab = ['rect', 'ellipse', 'triangle', 'diamond'].includes(shape) && typeof o.label === 'string' && o.label.length >= 1 && o.label.length <= 120 && !/[\r\n]/.test(o.label) ? '<div class="shape-label" style="' + (lreg ? 'position:absolute;left:' + lpct(lreg.l) + '%;top:' + lpct(lreg.t) + '%;width:' + lpct(lreg.w) + '%;height:' + lpct(lreg.h) + '%;' : '') + 'color:' + (HEX.test(o.labelColor) ? o.labelColor : '#FFFFFF') + ';font-size:' + (Number.isFinite(o.labelSize) && o.labelSize >= 8 && o.labelSize <= 200 ? Math.round(o.labelSize) : 24) + 'px">' + o.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>' : '';
      inner = '<div class="rot s" style="' + (rotStyle ? rotStyle + ';' : '') + style + shadowStyle(o) + '">' + lab + arrowHeads + '</div>';
    } else {
      if (typeof o.src !== 'string' || !IMG_SRC.test(o.src)) { report.skipped.push({ where, reason: 'image source is not an inline data image' }); report.skippedImages++; return ''; }
      let imgStyle = 'width:100%;height:100%;object-fit:cover;display:block';
      const c = o.crop;
      const validCrop = c && typeof c === 'object' && ['left', 'right', 'top', 'bottom'].every((k) => Number.isFinite(c[k]) && c[k] >= -9 && c[k] <= 1) && c.left + c.right >= -9 && c.left + c.right <= 0.99 && c.top + c.bottom >= -9 && c.top + c.bottom <= 0.99;
      if (validCrop && (c.left || c.right || c.top || c.bottom)) {
        const kx = 1 - c.left - c.right, ky = 1 - c.top - c.bottom;
        imgStyle = 'position:absolute;object-fit:fill;width:' + round(100 / kx) + '%;height:' + round(100 / ky) + '%;left:' + round((-c.left / kx) * 100) + '%;top:' + round((-c.top / ky) * 100) + '%';
      }
      const flipT = (o.flipH === true ? ' scaleX(-1)' : '') + (o.flipV === true ? ' scaleY(-1)' : '');
      if (flipT) rotStyle = 'transform:' + (rotStyle ? rotStyle.slice('transform:'.length) : '') + flipT;
      inner = '<div class="rot i" style="' + (rotStyle ? rotStyle + ';' : '') + shadowStyle(o) + 'overflow:hidden' + (o.frame === 'ellipse' ? ';border-radius:50%' : o.frame === 'rounded' ? ';border-radius:' + round(Math.min(o.w, o.h) / 6) + 'px' : '') + '"><img alt="' + escapeAttr(typeof o.alt === 'string' ? o.alt : '') + '" src="' + escapeAttr(o.src) + '" style="' + imgStyle + '"></div>';
    }
    if (enter) report.animatedObjects++;
    if (exit) report.exitObjects++;
    // The exit sits in its own wrapper inside .anim so its animation never competes with the entrance for the same property.
    // An auto exit on an object that waits on a click entrance starts at that entrance's reveal (data-after).
    const xitOpen = exit ? '<div class="xit" data-exit="' + exit.kind + '" data-xstart="' + exit.start + '"' + (exit.start === 'auto' && enter && enter.start === 'click' ? ' data-after="1"' : '') + ' style="--xdur:' + exit.durMs + 'ms;--xdel:' + exit.delayMs + 'ms">' : '';
    // K157: object link on a shape or picture: a transparent anchor over the whole object (https in a new tab, '#slide:N' jumps inside the page).
    let objLink = '';
    if (o.type !== 'text' && typeof o.link === 'string') {
      const m = /^#slide:([1-9][0-9]{0,3})$/.exec(o.link);
      const lbl = (localeDir === 'rtl' ? 'קישור: ' : 'Link: ') + o.link;
      if (m && Number(m[1]) <= slideTotal) objLink = '<a class="deck-link obj-link" href="#" data-goto="' + m[1] + '" aria-label="' + escapeAttr(lbl) + '"></a>';
      else if (!m && /^https:\/\/[^\s\u0000-\u001f\u007f"<>]{1,2000}$/i.test(o.link)) objLink = '<a class="deck-link obj-link" href="' + escapeAttr(o.link) + '" target="_blank" rel="noopener noreferrer" aria-label="' + escapeAttr(lbl) + '"></a>';
    }
    return '<div' + attrs + '>' + anim + xitOpen + inner + objLink + (exit ? '</div>' : '') + '</div></div>';
  }

  const MARKER_CSS = '.rt-p[data-marker]::before{content:attr(data-marker);display:inline-block;direction:ltr;unicode-bidi:isolate;margin-right:.35em;color:var(--rt-marker-color,currentColor);font-size:var(--rt-marker-size,1em);user-select:none}'
    + '.rt-p[data-marker]:dir(rtl)::before{margin-left:.35em;margin-right:0}';

  const STRINGS = {
    he: {
      lang: 'he', dir: 'rtl', label: 'מצגת', slideOf: 'שקופית %1 מתוך %2', notesHint: ' · N: הערות', notesLabel: 'הערות דובר',
      noNotes: 'אין הערות דובר לשקופית זו',
      notesWarn: 'ההערות מוצגות על אותו מסך. אם המסך משותף, הקהל רואה אותן. N להסתרה. Tab ואז החצים לגלילה בהערות.',
      helpTitle: 'מקשי הצגה', helpBody: 'חצים / רווח: שקופית הבאה או הקודמת · Home/End: ראשונה/אחרונה · N: הערות דובר · F: מסך מלא · H: עזרה',
      noscript: 'קובץ זה הוא מצגת אינטראקטיבית. כדי לנוע בין השקופיות יש לאפשר JavaScript; כל השקופיות מוצגות כאן ברצף.'
    },
    en: {
      lang: 'en', dir: 'ltr', label: 'Presentation', slideOf: 'Slide %1 of %2', notesHint: ' · N: notes', notesLabel: 'Speaker notes',
      noNotes: 'No speaker notes for this slide',
      notesWarn: 'Notes are shown on this same screen. If it is shared, the audience sees them. Press N to hide. Press Tab, then the arrow keys, to scroll the notes.',
      helpTitle: 'Presentation keys', helpBody: 'Arrows / Space: next or previous slide · Home/End: first/last · N: speaker notes · F: fullscreen · H: help',
      noscript: 'This file is an interactive presentation. Enable JavaScript to navigate; every slide is listed below in order.'
    }
  };

  // The player runtime. Plain script, no network, no storage, no eval: navigation, declarative CSS motion
  // re-trigger, speaker notes, fullscreen and scaling only. Deck content never reaches this script as code.
  const PLAYER_JS = [
    "(function(){",
    "'use strict';",
    "var W=1280,H=720;",
    "var deck=document.getElementById('deck');",
    "var S=JSON.parse(document.getElementById('ui-strings').textContent);",
    "var stage=document.getElementById('stage');",
    "var slides=Array.prototype.slice.call(stage.querySelectorAll('.slide'));",
    "var notesData=Array.prototype.slice.call(document.querySelectorAll('.notes-data'));",
    "var counter=document.getElementById('counter');",
    "var notes=document.getElementById('notes');",
    "var notesBody=document.getElementById('notesBody');",
    "var help=document.getElementById('help');",
    "var index=0,notesOn=false,fadeTimer=null,leaveTimer=null,leaving=null;",
    "var rtl=deck.dir==='rtl';",
    "function fit(){var s=Math.min(window.innerWidth/W,window.innerHeight/H);stage.style.transform='translate(-50%, -50%) scale('+s+')';}",
    "function slideText(n,tpl){return tpl.replace('%1',String(n)).replace('%2',String(slides.length));}",
    "function renderNotes(){",
    " notes.hidden=!notesOn;",
    " var t=notesOn&&notesData[index]?notesData[index].textContent.trim():'';",
    " notesBody.textContent=t||S.noNotes;",
    " notesBody.style.opacity=t?'1':'0.7';",
    " notes.scrollTop=0;",
    "}",
    "function render(dir){",
    " slides.forEach(function(s,i){",
    "  if(i!==index){s.classList.remove('active','tin-fade','tin-slide','dir-fwd','dir-back');return;}",
    "  s.classList.remove('active','tin-fade','tin-slide','dir-fwd','dir-back');",
    "  void s.offsetWidth;",
    "  if(dir){var kind=s.getAttribute('data-transition');if(kind==='fade'||kind==='slide'){s.classList.add(kind==='fade'?'tin-fade':'tin-slide');if(kind==='slide')s.classList.add(dir==='back'?'dir-back':'dir-fwd');}}",
    "  Array.prototype.forEach.call(s.querySelectorAll('.anim[data-start=click]'),function(a){a.classList.remove('revealed');if(reduced())a.removeAttribute('aria-hidden');else a.setAttribute('aria-hidden','true');});",
    "  Array.prototype.forEach.call(s.querySelectorAll('.xit'),function(x){x.classList.remove('exited');x.removeAttribute('aria-hidden');});",
    "  s.classList.add('active');",
    " });",
    " clearTimeout(leaveTimer);",
    " if(leaving){var old=leaving;leaveTimer=setTimeout(function(){old.classList.remove('leaving')},360);leaving=null;}",
    " stage.setAttribute('aria-label',slideText(index+1,S.slideOf));",
    " counter.textContent=slideText(index+1,S.slideOf)+(notesData[index]&&notesData[index].textContent.trim()?S.notesHint:'');",
    " clearTimeout(fadeTimer);counter.style.opacity='1';",
    " fadeTimer=setTimeout(function(){counter.style.opacity='0'},1500);",
    " renderNotes();",
    " arm();",
    "}",
    "// Automatic advance (K85): same rules as Present. Waits for entrances, holds on an unrevealed click step, pauses while notes or help are open, restarts on input, stops on the last slide.",
    "var advTimer=null;",
    "function settle(s){if(reduced())return 0;var m=0;Array.prototype.forEach.call(s.querySelectorAll('.anim[data-enter]'),function(a){m=Math.max(m,(parseFloat(a.style.getPropertyValue('--del'))||0)+(parseFloat(a.style.getPropertyValue('--dur'))||0));});Array.prototype.forEach.call(s.querySelectorAll('.xit[data-xstart=auto]'),function(x){m=Math.max(m,(parseFloat(x.style.getPropertyValue('--xdel'))||0)+(parseFloat(x.style.getPropertyValue('--xdur'))||0));});return m;}",
    "function arm(){",
    " clearTimeout(advTimer);advTimer=null;",
    " var s=slides[index];var ms=parseInt(s.getAttribute('data-advance'),10);",
    " if(!(ms>0)||index>=slides.length-1)return;",
    " if(notesOn||!help.hidden)return;",
    " if(!reduced()&&(s.querySelector('.anim[data-start=click]:not(.revealed)')||s.querySelector('.xit[data-xstart=click]:not(.exited)')))return;",
    " advTimer=setTimeout(function(){advTimer=null;navigate(index+1,'fwd');},settle(s)+ms);",
    "}",
    "var reduced=function(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);};",
    "function step(){",
    " if(reduced())return false;",
    " var waiting=slides[index].querySelector('.anim[data-start=click]:not(.revealed)');",
    " if(waiting){waiting.classList.add('revealed');waiting.removeAttribute('aria-hidden');var after=waiting.querySelector('.xit[data-after]');if(after)after.classList.add('exited');return true;}",
    " var leave=slides[index].querySelector('.xit[data-xstart=click]:not(.exited)');",
    " if(!leave)return false;",
    " leave.classList.add('exited');return true;",
    "}",
    "function navigate(to,dir){",
    " to=Math.min(slides.length-1,Math.max(0,to));",
    " if(to===index)return;",
    " if(dir){leaving=slides[index];leaving.classList.add('leaving');}",
    " index=to;render(dir);",
    "}",
    "function toggleNotes(){notesOn=!notesOn;renderNotes();if(notesOn)notes.focus();}",
    "function toggleHelp(){help.hidden=!help.hidden;}",
    "function toggleFullscreen(){",
    " if(document.fullscreenElement){if(document.exitFullscreen)document.exitFullscreen();}",
    " else if(deck.requestFullscreen)deck.requestFullscreen();",
    "}",
    "document.addEventListener('keydown',function(e){",
    " if(e.altKey||e.ctrlKey||e.metaKey)return;",
    " setTimeout(arm,0);",
    " if(document.activeElement===notes&&notesOn){",
    "  var page=Math.max(40,notes.clientHeight*0.85);",
    "  var scroll={ArrowDown:function(){notes.scrollBy(0,40)},ArrowUp:function(){notes.scrollBy(0,-40)},PageDown:function(){notes.scrollBy(0,page)},PageUp:function(){notes.scrollBy(0,-page)},' ':function(){notes.scrollBy(0,page)},Home:function(){notes.scrollTop=0},End:function(){notes.scrollTop=notes.scrollHeight}}[e.key];",
    "  if(scroll){e.preventDefault();scroll();return;}",
    "  if(e.key==='ArrowLeft'||e.key==='ArrowRight')return;",
    " }",
    " switch(e.key){",
    "  case 'ArrowRight':case 'ArrowDown':case 'PageDown':case ' ':e.preventDefault();if(!step())navigate(index+1,'fwd');break;",
    "  case 'ArrowLeft':case 'ArrowUp':case 'PageUp':e.preventDefault();navigate(index-1,'back');break;",
    "  case 'Home':e.preventDefault();navigate(0,'back');break;",
    "  case 'End':e.preventDefault();navigate(slides.length-1,'fwd');break;",
    "  case 'n':case 'N':toggleNotes();break;",
    "  case 'f':case 'F':toggleFullscreen();break;",
    "  case 'h':case 'H':case '?':toggleHelp();break;",
    "  case 'Escape':if(notesOn){notesOn=false;renderNotes();}else if(!help.hidden)toggleHelp();break;",
    " }",
    "});",
    "deck.addEventListener('click',function(e){",
    " setTimeout(arm,0);",
    " var lk=e.target&&e.target.closest?e.target.closest('a.deck-link'):null;",
    " if(lk){var g=lk.getAttribute('data-goto');if(g){e.preventDefault();navigate(Number(g)-1,'fwd');}return;}",
    " if(notes.contains(e.target)||help.contains(e.target))return;",
    " var r=deck.getBoundingClientRect();",
    " var left=e.clientX-r.left<r.width/3;",
    " if(!left&&step())return;",
    " navigate(index+(left?-1:1),left?'back':'fwd');",
    "});",
    "deck.addEventListener('animationend',function(e){var t=e.target;if(t&&t.classList&&t.classList.contains('xit')&&t.classList.contains('exited')||t&&t.classList&&t.classList.contains('xit')&&t.getAttribute('data-xstart')==='auto'&&!t.hasAttribute('data-after'))t.setAttribute('aria-hidden','true');});",
    "function afit(root){",
    " if(!root)return;",
    " var ns=root.querySelectorAll('.inner-text[data-af]');",
    " for(var k=0;k<ns.length;k++){var n=ns[k];if(!n.clientHeight)continue;",
    "  n.style.zoom='';n.removeAttribute('data-af-scale');",
    "  var jc=n.style.justifyContent;n.style.justifyContent='flex-start';", // K133-BOTTOM mirror: with flex-end the overflow grows above the scroll origin and scrollHeight never reports it
    "  if(n.scrollHeight<=n.clientHeight+1){n.style.justifyContent=jc;continue;}",
    "  var lo=0.4,hi=1,i,z;",
    "  for(i=0;i<8;i++){z=(lo+hi)/2;n.style.zoom=String(z);if(n.scrollHeight>n.clientHeight+1)hi=z;else lo=z;}",
    "  z=Math.floor(lo*100)/100;n.style.zoom=String(z);n.setAttribute('data-af-scale',String(z));n.style.justifyContent=jc;",
    " }",
    "}",
    "var renderBase=render;render=function(d){renderBase(d);afit(slides[index]);};",
    "if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){afit(slides[index]);});",
    "window.addEventListener('resize',fit);",
    "fit();render(null);",
    "})();"
  ].join('\n');

  const CSS = [
    'html,body{margin:0;height:100%;background:#101010;overflow:hidden}',
    '#deck{position:fixed;inset:0;overflow:hidden;outline:none;font-family:Arial,sans-serif}',
    '#stage{position:absolute;left:50%;top:50%;width:1280px;height:720px;overflow:hidden;pointer-events:none;transform-origin:center}',
    'a.deck-link{pointer-events:auto;cursor:pointer}',
    'a.obj-link{position:absolute;left:0;top:0;width:100%;height:100%;display:block}',
    'a.deck-link:focus-visible{outline:3px solid #1A73E8;outline-offset:2px;border-radius:2px}',
    '.slide{position:absolute;inset:0;display:none;overflow:hidden}',
    '.slide.active{display:block}',
    '.slide.leaving{display:block;z-index:0}',
    '.slide.active{z-index:1}',
    '.obj{position:absolute;box-sizing:border-box;white-space:pre-wrap;word-break:break-word}',
    '.anim{width:100%;height:100%}',
    // position:relative matters for images: the cropped <img> is absolutely positioned, and an ancestor's
    // overflow only clips descendants whose containing block chain passes through it. Without a positioned
    // .rot the img resolves against .obj and renders unclipped past the box (the editor clips on the box itself).
    '.rot{position:relative;width:100%;height:100%;overflow:hidden;box-sizing:border-box}',
    '.rot.t{display:flex;align-items:flex-start;line-height:1.2;overflow:hidden}',
    '.rot.s,.rot.i{overflow:hidden}',
    '.inner-text{width:100%;height:100%;overflow:hidden}',
    '.shape-label{width:100%;height:100%;padding:0 8px;box-sizing:border-box;display:flex;place-items:center;place-content:center;text-align:center;overflow:hidden;font-weight:600;line-height:1.2;font-family:Arial,sans-serif}',
    '.rt-p{min-height:1.2em}',
    '.inner-text .rt-p:not(:last-child){margin-bottom:var(--para-gap,0px)}',
    MARKER_CSS,
    '@keyframes astFade{from{opacity:0}to{opacity:1}}',
    '@keyframes astFromEnd{from{transform:translateX(100%)}to{transform:translateX(0)}}',
    '@keyframes astFromStart{from{transform:translateX(-100%)}to{transform:translateX(0)}}',
    '@keyframes astFadeIn{from{opacity:0}to{opacity:1}}',
    '@keyframes astRiseIn{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}',
    '@keyframes astZoomIn{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}',
    '@keyframes astWipeIn{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}',
    '@keyframes astBlurIn{from{opacity:0;filter:blur(12px)}to{opacity:1;filter:none}}',
    '.slide.tin-fade.active{animation:astFade 320ms ease both}',
    '#deck[dir=ltr] .slide.tin-slide.active.dir-fwd{animation:astFromEnd 320ms ease both}',
    '#deck[dir=ltr] .slide.tin-slide.active.dir-back{animation:astFromStart 320ms ease both}',
    '#deck[dir=rtl] .slide.tin-slide.active.dir-fwd{animation:astFromStart 320ms ease both}',
    '#deck[dir=rtl] .slide.tin-slide.active.dir-back{animation:astFromEnd 320ms ease both}',
    '.slide.active .anim[data-enter=fade]{animation:astFadeIn var(--dur,400ms) ease-out var(--del,0ms) both}',
    '.slide.active .anim[data-enter=rise]{animation:astRiseIn var(--dur,400ms) ease-out var(--del,0ms) both}',
    '.slide.active .anim[data-enter=zoom]{animation:astZoomIn var(--dur,400ms) ease-out var(--del,0ms) both}',
    '.slide.active .anim[data-enter=wipe]{animation:astWipeIn var(--dur,400ms) ease-out var(--del,0ms) backwards}',
    '.slide.active .anim[data-enter=blur]{animation:astBlurIn var(--dur,400ms) ease-out var(--del,0ms) backwards}',
    '@keyframes astFadeOut{from{opacity:1}to{opacity:0}}',
    '@keyframes astRiseOut{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(24px)}}',
    '@keyframes astZoomOut{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(.85)}}',
    '.xit{width:100%;height:100%}',
    '.slide.active .xit[data-exit=fade][data-xstart=auto]:not([data-after]),.slide.active .xit[data-exit=fade].exited{animation:astFadeOut var(--xdur,400ms) ease-in var(--xdel,0ms) forwards}',
    '.slide.active .xit[data-exit=rise][data-xstart=auto]:not([data-after]),.slide.active .xit[data-exit=rise].exited{animation:astRiseOut var(--xdur,400ms) ease-in var(--xdel,0ms) forwards}',
    '.slide.active .xit[data-exit=zoom][data-xstart=auto]:not([data-after]),.slide.active .xit[data-exit=zoom].exited{animation:astZoomOut var(--xdur,400ms) ease-in var(--xdel,0ms) forwards}',
    '.slide.active .anim[data-start=click]{animation-play-state:paused}',
    '.slide.active .anim[data-start=click].revealed{animation-play-state:running}',
    '#counter{position:absolute;bottom:12px;inset-inline-end:12px;padding:4px 8px;border-radius:4px;background:#202020;color:#fff;font:12px system-ui,sans-serif;pointer-events:none;transition:opacity 200ms ease;z-index:20}',
    '#notes{position:absolute;left:0;right:0;bottom:0;max-height:35%;overflow-y:auto;padding:12px 20px 44px;background:rgba(16,16,16,.92);color:#fff;font:18px/1.4 system-ui,sans-serif;white-space:pre-wrap;z-index:30;outline:none}',
    '#notesHead{font:13px system-ui,sans-serif;color:#ffd27a;margin-bottom:6px}',
    '#help{position:absolute;top:12px;inset-inline-start:12px;max-width:70%;padding:10px 14px;border-radius:8px;background:rgba(16,16,16,.92);color:#fff;font:14px/1.5 system-ui,sans-serif;z-index:30}',
    '#helpTitle{font-weight:700;margin-bottom:4px}',
    // Print / save as PDF: every slide on its own 1280x720 page, nothing held, no chrome. Notes are never printed.
    '@media print{@page{size:1280px 720px;margin:0}html,body{height:auto;overflow:visible;background:#fff}#deck{position:static;overflow:visible}#stage{position:static;transform:none !important;width:1280px;height:auto;overflow:visible}.slide,.slide.leaving{position:relative !important;display:block !important;width:1280px;height:720px;break-after:page;page-break-after:always;animation:none !important}.slide:last-child{break-after:auto;page-break-after:auto}.anim,.slide .anim{animation:none !important;opacity:1 !important;clip-path:none !important;filter:none !important}.xit,.slide .xit{animation:none !important;opacity:1 !important;transform:none !important}#counter,#notes,#help{display:none !important}}',
    '@media (prefers-reduced-motion:reduce){.anim{animation:none !important}.xit{animation:none !important}.slide{animation:none !important;transition:none !important}}'
  ].join('\n');

  // K169: a 4:3 deck is 960 wide. The 16:9 text is never touched; only these exact fragments change.
  const TO43 = [
    ['var W=1280,H=720;', 'var W=960,H=720;'],
    ['width:1280px;height:720px;overflow:hidden;pointer-events:none', 'width:960px;height:720px;overflow:hidden;pointer-events:none'],
    ['@page{size:1280px 720px;margin:0}', '@page{size:960px 720px;margin:0}']
  ];
  function to43(html) {
    let out = html;
    for (const [from, to] of TO43) {
      if (out.split(from).length !== 2) throw Error('4:3 export fragment missing: ' + from);
      out = out.replace(from, to);
    }
    return out;
  }
  function build(doc, opts) {
    slideTotal = doc && Array.isArray(doc.slides) ? doc.slides.length : 0;
    const lang = opts && opts.lang === 'en' ? 'en' : (opts && opts.lang === 'he' ? 'he' : (doc && doc.locale === 'en-US' ? 'en' : 'he'));
    const S = STRINGS[lang];
    const report = { slides: 0, objects: 0, animatedObjects: 0, exitObjects: 0, transitions: 0, dropped: [], skipped: [], clamped: 0, skippedImages: 0, fonts: [], notesSlides: 0, lang, offline: true };
    if (!doc || !Array.isArray(doc.slides) || !doc.slides.length) throw Error('Nothing to export');
    const localeDir = S.dir;
    const fontSeen = new Set();
    let slidesHtml = '', notesHtml = '';
    doc.slides.forEach((slide, si) => {
      if (!slide || !Array.isArray(slide.objects)) return;
      const where = 'slide ' + (si + 1);
      const transition = readTransition(slide.transition, report, where);
      if (transition) report.transitions++;
      const bg = hexOr(slide.background, '#FFFFFF');
      let objects = '';
      // Deck master slice 3: the master layer exports behind the slide's objects; hideMaster skips it.
      const masterLayer = (doc.master && Array.isArray(doc.master.objects) && slide.hideMaster !== true) ? doc.master.objects : [];
      masterLayer.concat(slide.objects).forEach((o, oi) => {
        const html = objectHtml(o, localeDir, report, si + 1, oi);
        if (html) {
          report.objects++;
          if (o && o.type === 'text' && FONTS.includes(o.fontFamily)) fontSeen.add(o.fontFamily);
          objects += html;
        }
      });
      report.slides++;
      const adv = Number.isFinite(slide.advanceMs) ? clamp(Math.round(slide.advanceMs), 1000, 600000) : 0;
      const label = escapeAttr(S.slideOf.replace('%1', String(si + 1)).replace('%2', String(doc.slides.length)));
      slidesHtml += '<section class="slide" role="group" aria-roledescription="' + escapeAttr(S.label) + '" aria-label="' + label + '"' +
        (transition ? ' data-transition="' + transition + '"' : '') + (adv ? ' data-advance="' + adv + '"' : '') + ' style="background:' + bg + '">' + objects + '</section>\n';
      const notes = typeof slide.notes === 'string' ? slide.notes : '';
      // One entry per slide, aligned with the player indexing notesData[slideIndex]: emitting only
      // nonempty notes would show a later slide's note on an earlier slide.
      if (notes.trim()) report.notesSlides++;
      notesHtml += '<div class="notes-data" hidden>' + escapeHtml(notes) + '</div>\n';
    });
    if (!report.slides) throw Error('Nothing to export');
    report.fonts = Array.from(fontSeen).sort();
    if (!report.fonts.length) report.fonts = ['Arial'];

    const stringsJson = JSON.stringify({ slideOf: S.slideOf, notesHint: S.notesHint, noNotes: S.noNotes }).replace(/</g, '\\u003c');
    const titleText = String(doc.title || S.label);
    const title = escapeHtml(titleText);
    const html = '<!doctype html>\n<html lang="' + S.lang + '" dir="' + S.dir + '">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">\n' +
      '<title>' + title + '</title>\n<style>\n' + CSS + '\n</style>\n</head>\n<body>\n' +
      // titleText goes into a quoted attribute here, so it needs attribute escaping (quotes), not just HTML text escaping.
      '<div id="deck" dir="' + S.dir + '" tabindex="0" role="application" aria-label="' + escapeAttr(S.label) + ': ' + escapeAttr(titleText) + '">\n' +
      '<div id="stage">\n' + slidesHtml + '</div>\n' +
      '<div id="counter" aria-live="polite" aria-atomic="true"></div>\n' +
      '<div id="notes" role="region" aria-label="' + escapeAttr(S.notesLabel) + '" tabindex="-1" hidden><div id="notesHead">' + escapeHtml(S.notesWarn) + '</div><div id="notesBody" dir="auto"></div></div>\n' +
      '<div id="help" hidden><div id="helpTitle">' + escapeHtml(S.helpTitle) + '</div><div>' + escapeHtml(S.helpBody) + '</div></div>\n' +
      notesHtml +
      '</div>\n' +
      '<noscript><style>#stage{position:static;transform:none}.slide{position:relative;display:block;height:720px;margin:16px 0}#counter,#help{display:none}</style><p style="color:#fff;font-family:sans-serif">' + escapeHtml(S.noscript) + '</p></noscript>\n' +
      '<script type="application/json" id="ui-strings">' + stringsJson + '</script>\n' +
      '<script>\n' + PLAYER_JS + '\n</script>\n</body>\n</html>\n';
    return { html: doc.slideSize === '4:3' ? to43(html) : html, report };
  }

  return { build, ENTER_KINDS, TRANSITION_KINDS, markerText };
});
