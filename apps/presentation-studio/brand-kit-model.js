(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AIStudioBrandKit = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  // A brand kit is plain data: one palette (bg, fg, accent), one font family from the export font list, and an optional logo with its stamp settings.
  // This module only validates and plans. It never touches a deck: the host applies the palette and the logo through its existing code paths.
  const FONTS = Object.freeze(['Arial', 'Calibri', 'Aptos', 'David', 'Tahoma', 'Segoe UI']);
  const HEX6 = /^#[0-9a-fA-F]{6}$/;
  const CORNERS = ['top-start', 'top-end', 'bottom-start', 'bottom-end'];
  const NAME_MAX = 40;
  // K180: the kit name must survive the shared cleaner unchanged (no controls, bidi overrides, BOM, lone surrogates), else it is refused.
  const rich = () => (typeof module === 'object' && module.exports) ? require('./richtext.js') : (typeof globalThis === 'object' ? globalThis.AIStudioRich : null);
  const hex = (v) => (typeof v === 'string' && HEX6.test(v) ? v.toUpperCase() : null);

  function normalizeKit(input) {
    const errors = [];
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['kit-invalid'] };
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const R = rich();
    if (!name || name.length > NAME_MAX || /[\u0000-\u001f<>]/.test(name) || (R && R.cleanText(input.name) !== input.name)) errors.push('name-invalid');
    const p = input.palette && typeof input.palette === 'object' ? input.palette : {};
    const bg = hex(p.bg), fg = hex(p.fg), accent = hex(p.accent);
    if (!bg || !fg || !accent) errors.push('palette-invalid');
    const fontFamily = input.fontFamily === undefined ? undefined : input.fontFamily;
    if (fontFamily !== undefined && !FONTS.includes(fontFamily)) errors.push('font-invalid');
    let logo;
    if (input.logo !== undefined) {
      const l = input.logo;
      const ok = l && typeof l === 'object' && typeof l.src === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(l.src) && l.src.length <= 2000000 &&
        Number.isInteger(l.naturalW) && l.naturalW > 0 && Number.isInteger(l.naturalH) && l.naturalH > 0 &&
        CORNERS.includes(l.corner) && Number.isInteger(l.widthPx) && l.widthPx >= 40 && l.widthPx <= 400 && Number.isInteger(l.marginPx) && l.marginPx >= 16 && l.marginPx <= 120;
      if (!ok) errors.push('logo-invalid');
      else logo = { src: l.src, naturalW: l.naturalW, naturalH: l.naturalH, corner: l.corner, widthPx: l.widthPx, marginPx: l.marginPx };
    }
    if (errors.length) return { ok: false, errors };
    return { ok: true, kit: { name, palette: { name, bg, fg, accent }, ...(fontFamily ? { fontFamily } : {}), ...(logo ? { logo } : {}) } };
  }

  // Which text objects would change font. Objects that already use the kit font are not listed; objects the host
  // reports as locked (optional isLocked predicate) are listed nowhere, so the preview count matches the apply exactly.
  // Per-run fonts inside rich text are NOT touched here (reported as runOverrides).
  function planFonts(slides, kit, isLocked) {
    if (!kit || !kit.fontFamily || !Array.isArray(slides)) return { changes: [], runOverrides: 0 };
    const locked = typeof isLocked === 'function' ? isLocked : () => false;
    const changes = []; let runOverrides = 0;
    slides.forEach((s, si) => { for (const o of (s && Array.isArray(s.objects) ? s.objects : [])) {
      if (!o || o.type !== 'text') continue;
      if (Array.isArray(o.paragraphs)) for (const p of o.paragraphs) for (const r of (p && p.runs) || []) if (r && r.fontFamily && r.fontFamily !== kit.fontFamily) runOverrides++;
      if (!locked(o) && (o.fontFamily || 'Arial') !== kit.fontFamily) changes.push({ slideIndex: si, id: o.id, from: o.fontFamily || 'Arial', to: kit.fontFamily });
    } });
    return { changes, runOverrides };
  }
  return { FONTS, NAME_MAX, normalizeKit, planFonts };
});
