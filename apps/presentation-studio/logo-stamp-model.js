(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    root.AIStudioLogoStamp = factory();
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const LIMITS = Object.freeze({
    canvasW: 1280,
    canvasH: 720,
    widthMin: 40,
    widthMax: 400,
    marginMin: 16,
    marginMax: 120,
    heightMin: 20,
    heightMax: 200,
    srcMax: 2000000
  });

  const corners = ['top-start', 'top-end', 'bottom-start', 'bottom-end'];
  const imageSource = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

  function isObject(value) {
    return typeof value === 'object' && value !== null;
  }

  function isPlainObject(value) {
    if (!isObject(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === null || prototype === Object.prototype;
  }

  function integerInRange(value, min, max) {
    return Number.isInteger(value) && value >= min && value <= max;
  }

  function isValidLogo(logo) {
    return isObject(logo) &&
      typeof logo.src === 'string' &&
      logo.src.length <= LIMITS.srcMax &&
      imageSource.test(logo.src) &&
      Number.isInteger(logo.naturalW) && logo.naturalW > 0 &&
      Number.isInteger(logo.naturalH) && logo.naturalH > 0;
  }

  function intersects(object, x, y, w, h) {
    const { x: ox, y: oy, w: ow, h: oh } = object;
    return [ox, oy, ow, oh].every(Number.isFinite) &&
      ow > 0 && oh > 0 &&
      ox < x + w && ox + ow > x &&
      oy < y + h && oy + oh > y;
  }

  function plan(input, deps) {
    if (!isPlainObject(input) || deps == null) {
      return { ok: false, errors: ['input-invalid'] };
    }

    const { slides, logo, corner, widthPx: w, marginPx, skipFirst, locale } = input;
    const canvasW = Number.isInteger(input.canvasW) && input.canvasW >= 640 && input.canvasW <= LIMITS.canvasW ? input.canvasW : LIMITS.canvasW;
    const errors = [];
    const usedIds = new Set();

    if (Array.isArray(slides) && slides.length === 0) errors.push('no-slides');
    // Array iteration includes empty slots, which are malformed entries.
    if (!Array.isArray(slides)) {
      errors.push('slides-invalid');
    } else {
      validateSlides: for (const slide of slides) {
        if (!isObject(slide) || !Array.isArray(slide.objects)) {
          errors.push('slides-invalid');
          break;
        }
        for (const object of slide.objects) {
          if (!isObject(object)) {
            errors.push('slides-invalid');
            break validateSlides;
          }
          usedIds.add(object.id);
        }
      }
    }

    const logoValid = isValidLogo(logo);
    if (!logoValid) errors.push('logo-invalid');
    if (locale !== 'he-IL' && locale !== 'en-US') errors.push('locale-invalid');
    if (!corners.includes(corner)) errors.push('corner-invalid');

    const widthValid = integerInRange(w, LIMITS.widthMin, LIMITS.widthMax);
    if (!widthValid) errors.push('width-invalid');
    if (!integerInRange(marginPx, LIMITS.marginMin, LIMITS.marginMax)) {
      errors.push('margin-invalid');
    }

    let h;
    if (logoValid && widthValid) {
      h = Math.round(w * logo.naturalH / logo.naturalW);
      if (!integerInRange(h, LIMITS.heightMin, LIMITS.heightMax)) {
        errors.push('height-invalid');
      }
    }
    if (skipFirst !== undefined && typeof skipFirst !== 'boolean') {
      errors.push('skip-first-invalid');
    }
    if (typeof deps.uid !== 'function') errors.push('uid-invalid');
    if (errors.length > 0) return { ok: false, errors };

    const { src } = logo;
    const left = corner.endsWith('-start') === (locale === 'en-US');
    const x = left ? marginPx : canvasW - marginPx - w;
    const y = corner.startsWith('top-') ? marginPx : LIMITS.canvasH - marginPx - h;
    const additions = [];
    const skipped = [];
    const overlaps = [];

    for (const [slideIndex, slide] of slides.entries()) {
      if (skipFirst === true && slideIndex === 0) {
        skipped.push({ slideIndex, reason: 'first-slide' });
        continue;
      }
      if (slide.objects.some(object => object.type === 'image' && object.src === src &&
          object.x === x && object.y === y && object.w === w && object.h === h)) {
        skipped.push({ slideIndex, reason: 'already-present' });
        continue;
      }
      if (slide.objects.some(object => intersects(object, x, y, w, h))) {
        overlaps.push(slideIndex);
      }

      let id;
      try {
        id = deps.uid();
      } catch {
        return { ok: false, errors: ['uid-invalid'] };
      }
      if (typeof id !== 'string' || id.length === 0 || usedIds.has(id)) {
        return { ok: false, errors: ['uid-invalid'] };
      }
      usedIds.add(id);
      additions.push({ slideIndex, object: { id, type: 'image', src, x, y, w, h, rotation: 0 } });
    }

    return { ok: true, additions, skipped, overlaps };
  }

  return { LIMITS, plan };
});
