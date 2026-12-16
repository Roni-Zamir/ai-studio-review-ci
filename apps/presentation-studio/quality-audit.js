/* Presentation Studio local quality audit — no model/network calls.
 * Deterministic advisory checks; does not certify semantics, truth or PowerPoint fidelity.
 * W3C WCAG 2.2 contrast math and conservative geometry-based heuristics.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioQuality = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const MAX_ISSUES = 350;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const within = (value, min, max) => value >= min && value <= max;

  function rgb(hex) {
    if (typeof hex !== 'string' || !HEX.test(hex)) return null;
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  }
  function luminance(hex) {
    const parts = rgb(hex);
    if (!parts) return null;
    const c = parts.map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  }
  function contrast(a, b) {
    const x = luminance(a), y = luminance(b);
    if (x === null || y === null) return null;
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function box(o) {
    return o && [o.x, o.y, o.w, o.h].every(Number.isFinite) &&
      o.w > 0 && o.h > 0 ? { x: o.x, y: o.y, w: o.w, h: o.h } : null;
  }
  function intersection(a, b) {
    const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return w * h;
  }
  function contains(outer, inner) {
    return outer.x <= inner.x && outer.y <= inner.y &&
      outer.x + outer.w >= inner.x + inner.w &&
      outer.y + outer.h >= inner.y + inner.h;
  }
  // Conservative: check contrast only over a known solid background.
  // Skip text sitting on mixed/translucent/incompletely covered objects or images.
  // Conservative painted bounds: an upright box, or the axis-aligned bounds of the rotated box (same center). Not a geometry engine, only an over-approximation.
  function painted(area, rotation) {
    const r = Number(rotation);
    if (!area || !r) return area;
    const t = Math.abs(r % 180) * Math.PI / 180, c = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t));
    const w = area.w * c + area.h * n, h = area.w * n + area.h * c;
    return { x: area.x + area.w / 2 - w / 2, y: area.y + area.h / 2 - h / 2, w, h };
  }

  function backgroundForText(slide, index, target) {
    let background = slide.background;
    if (!rgb(background)) return null;
    const objects = slide.objects || [];
    const targetPainted = painted(target, objects[index] && objects[index].rotation);
    for (let i = 0; i < objects.length; i++) {
      if (i === index) continue;
      const object = objects[i];
      const area = box(object);
      if (!area) continue;
      // A rotated text box is not a backdrop; rotated shapes, images and a rotated target are.
      const objRot = object.type === 'text' ? 0 : Number(object.rotation);
      const rotated = !!(objRot || Number(objects[index] && objects[index].rotation));
      // Rotation is checked on painted bounds BEFORE the upright-box skip, so off-axis overlap cannot be missed.
      if (intersection(painted(area, objRot), targetPainted) === 0) continue;
      if (rotated) return null; // Rotated shape/image on either layer, or rotated text: coverage is uncertain, claim nothing.
      if (intersection(area, target) === 0) continue;
      if (i > index) return null; // Higher visual layer can change the result.
      if (object.type !== 'shape' || object.shape !== 'rect' ||
          Number(object.opacity ?? 1) < 1 || !contains(area, target) ||
          Number(object.radius || 0) > 0 || !rgb(object.color)) return null;
      background = object.color;
    }
    return background;
  }

  // True when any other layer overlaps this text (painted bounds) and either it or the text is rotated: contrast is then not assessed.
  function rotationAmbiguous(slide, index, target) {
    const objects = slide.objects || [];
    const targetPainted = painted(target, objects[index] && objects[index].rotation);
    for (let i = 0; i < objects.length; i++) {
      if (i === index) continue;
      const area = box(objects[i]);
      if (!area) continue;
      const objRot = objects[i].type === 'text' ? 0 : Number(objects[i].rotation);
      if (!(objRot || Number(objects[index] && objects[index].rotation))) continue;
      if (intersection(painted(area, objRot), targetPainted) > 0) return true;
    }
    return false;
  }

  function auditDeck(document, options = {}) {
    if (!document || !Array.isArray(document.slides)) throw new TypeError('A structured deck is required');
    const width = options.width || 1280, height = options.height || 720;
    const measure = typeof options.measureText === 'function' ? options.measureText : null;
    const issues = [];
    let truncated = false;
    function add(severity, code, slideIndex, objectIndex = null, detail = {}) {
      if (issues.length >= MAX_ISSUES) { truncated = true; return; }
      issues.push({ severity, code, slideIndex, objectIndex, detail });
    }
    for (const [si, slide] of document.slides.entries()) {
      const objects = Array.isArray(slide?.objects) ? slide.objects : [];
      if (!objects.length) add('warning', 'empty-slide', si);
      let textCount = 0, charCount = 0;
      for (const [oi, object] of objects.entries()) {
        const rect = box(object);
        if (!rect) { add('error', 'invalid-geometry', si, oi); continue; }
        if (!within(rect.x, 0, width) || !within(rect.y, 0, height) ||
            rect.x + rect.w > width || rect.y + rect.h > height) {
          add('error', 'outside-slide', si, oi);
        }
        if (typeof object.opacity === 'number' && Number.isFinite(object.opacity) &&
            object.opacity === 0) {
          add('advisory', 'invisible-object', si, oi, { type: String(object.type) });
        }
        if (object.type === 'image' && !(typeof object.alt === 'string' && object.alt.trim())) {
          add('advisory', 'image-without-alt', si, oi);
        }
        if (object.type !== 'text') continue;
        const value = String(object.text || '').trim();
        if (!value) { add('warning', 'empty-text', si, oi); continue; }
        textCount++;
        charCount += value.length;
        const fontSize = Number(object.fontSize);
        if (Number.isFinite(fontSize) && fontSize < 18) {
          add('advisory', 'small-text', si, oi, { fontSize });
        }
        if (measure) {
          try {
            if (measure(object, si, oi)) add('warning', 'clipped-text', si, oi);
          } catch (error) { add('advisory', 'measurement-unavailable', si, oi); }
        }
        if (Number(object.opacity ?? 1) >= 1 && rgb(object.color)) {
          const background = backgroundForText(slide, oi, rect);
          if (!background && rgb(slide.background) && rotationAmbiguous(slide, oi, rect)) {
            add('advisory', 'contrast-unchecked-rotated', si, oi);
          }
          if (background) {
            const ratio = contrast(object.color, background);
            // W3C large text: 18pt normal or 14pt bold (24 / ~18.67 CSS px).
            const large = fontSize >= 24 || (!!object.bold && fontSize >= 18.67);
            const required = large ? 3 : 4.5;
            if (ratio !== null && ratio < required) {
              add('warning', 'low-contrast', si, oi, {
                ratio: Math.round(ratio * 100) / 100, required,
              });
            }
          }
        }
      }
      const texts = objects.map((o, index) => ({ o, index, rect: box(o) }))
        .filter(x => x.o.type === 'text' && x.rect && String(x.o.text || '').trim());
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i], b = texts[j];
          const overlap = intersection(a.rect, b.rect);
          const minArea = Math.min(a.rect.w * a.rect.h, b.rect.w * b.rect.h);
          if (overlap > minArea * 0.15) {
            add('warning', 'text-overlap', si, b.index, { otherIndex: a.index });
          }
        }
      }
      if (objects.length && !textCount) add('advisory', 'slide-without-text', si);
      // PM-18b: a slide with content needs a text object flagged as its title (flag: text.isTitle). Advisory only.
      if (objects.length && !objects.some(o => o && o.type === 'text' && o.isTitle === true && String(o.text || '').trim())) add('advisory', 'slide-without-title', si);
      if (charCount > 620) add('advisory', 'dense-copy', si, null, { chars: charCount });
    }
    return {
      slidesChecked: document.slides.length,
      issues,
      counts: {
        error: issues.filter(x => x.severity === 'error').length,
        warning: issues.filter(x => x.severity === 'warning').length,
        advisory: issues.filter(x => x.severity === 'advisory').length,
      },
      truncated,
    };
  }

  return { auditDeck, contrast, luminance, intersection, backgroundForText };
});
