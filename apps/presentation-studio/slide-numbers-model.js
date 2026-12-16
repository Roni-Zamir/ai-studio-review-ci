(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    root.AIStudioSlideNumbers = factory();
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const PREFIX = 'slidenum:v1:';
  const LIMITS = Object.freeze({
    canvasW: 1280,
    canvasH: 720,
    stampW: 80,
    stampH: 36,
    fontSizeMin: 12,
    fontSizeMax: 48,
    fontSizeDefault: 18,
    marginMin: 16,
    marginMax: 120,
    marginDefault: 24
  });

  const corners = ['top-start', 'top-end', 'bottom-start', 'bottom-end'];
  const HEX = /^#[0-9a-fA-F]{6}$/;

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

  function isOwned(object) {
    return isObject(object) &&
      object.type === 'text' &&
      typeof object.id === 'string' &&
      object.id.startsWith(PREFIX);
  }

  function hasReservedId(object) {
    return isObject(object) &&
      typeof object.id === 'string' &&
      object.id.startsWith(PREFIX);
  }

  function bareAsciiNumber(text) {
    return typeof text === 'string' && /^\d{1,3}$/.test(text);
  }

  function describe(object) {
    const type = isObject(object) && typeof object.type === 'string' ? object.type : 'object';
    let label = type;
    if (type === 'text' && typeof object.text === 'string') {
      const flat = object.text.replace(/\s+/g, ' ').trim();
      label = flat.length > 24 ? flat.slice(0, 24) + '...' : flat;
      if (!label) label = 'text';
    } else if (type === 'shape' && typeof object.shape === 'string') {
      label = object.shape;
    }
    return { id: typeof object.id === 'string' ? object.id : '', type, label };
  }

  function targetNumber(slideIndex, skipFirst) {
    if (skipFirst === true && slideIndex === 0) return null;
    return String(slideIndex + 1);
  }

  function intersects(object, x, y, w, h) {
    const { x: ox, y: oy, w: ow, h: oh } = object;
    return [ox, oy, ow, oh].every(Number.isFinite) &&
      ow > 0 && oh > 0 &&
      ox < x + w && ox + ow > x &&
      oy < y + h && oy + oh > y;
  }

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

  function textColorForBackground(background) {
    const bg = typeof background === 'string' && HEX.test(background) ? background : '#FFFFFF';
    const dark = '#5B6577';
    const light = '#E8ECF2';
    const toDark = contrast(bg, dark);
    const toLight = contrast(bg, light);
    if (toLight !== null && toDark !== null && toLight >= toDark) return light;
    return dark;
  }

  function stampGeometry(corner, marginPx, locale, canvasW = LIMITS.canvasW) {
    const left = corner.endsWith('-start') === (locale === 'en-US');
    const x = left ? marginPx : canvasW - marginPx - LIMITS.stampW;
    const y = corner.startsWith('top-') ? marginPx : LIMITS.canvasH - marginPx - LIMITS.stampH;
    const align = left ? 'left' : 'right';
    return { x, y, w: LIMITS.stampW, h: LIMITS.stampH, align };
  }

  function defaultCorner(locale) {
    return 'bottom-end';
  }

  function plan(input, deps) {
    if (!isPlainObject(input) || deps == null) {
      return { ok: false, errors: ['input-invalid'] };
    }

    const {
      slides,
      locale,
      corner: cornerIn,
      marginPx,
      fontSize,
      skipFirst,
      backgrounds
    } = input;

    const errors = [];
    const usedIds = new Set();

    if (!Array.isArray(slides)) {
      errors.push('slides-invalid');
    } else if (slides.length === 0) {
      errors.push('no-slides');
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
          if (typeof object.id === 'string') usedIds.add(object.id);
        }
      }
    }

    if (locale !== 'he-IL' && locale !== 'en-US') errors.push('locale-invalid');

    const corner = cornerIn === undefined ? defaultCorner(locale) : cornerIn;
    if (!corners.includes(corner)) errors.push('corner-invalid');

    if (!integerInRange(marginPx, LIMITS.marginMin, LIMITS.marginMax)) {
      errors.push('margin-invalid');
    }

    const size = fontSize === undefined ? LIMITS.fontSizeDefault : fontSize;
    if (!integerInRange(size, LIMITS.fontSizeMin, LIMITS.fontSizeMax)) {
      errors.push('font-size-invalid');
    }

    if (skipFirst !== undefined && typeof skipFirst !== 'boolean') {
      errors.push('skip-first-invalid');
    }

    if (typeof deps.uid !== 'function') errors.push('uid-invalid');
    if (errors.length > 0) return { ok: false, errors };

    const skip = skipFirst === true;
    const geom = stampGeometry(corner, marginPx, locale, Number.isInteger(input.canvasW) && input.canvasW >= 640 && input.canvasW <= LIMITS.canvasW ? input.canvasW : LIMITS.canvasW);
    const additions = [];
    const updates = [];
    const leftAlone = [];
    const claims = [];
    const existing = [];
    const overlaps = [];
    const review = [];

    for (const [slideIndex, slide] of slides.entries()) {
      const objects = slide.objects;
      const number = targetNumber(slideIndex, skip);
      const owned = objects.filter(isOwned);
      const foreignClaims = objects.filter(o => hasReservedId(o) && !isOwned(o));

      for (const object of foreignClaims) {
        claims.push({ slideIndex, id: object.id, kind: 'reserved-id-non-owned', objectType: describe(object).type });
        existing.push({ slideIndex, id: object.id, kind: 'non-text', type: describe(object).type, text: '', action: 'left', reason: 'not-text' });
      }

      const slideOverlaps = [];
      const stampTargets = [];

      if (number === null) {
        for (const stamp of owned) {
          leftAlone.push({ slideIndex, id: stamp.id, reason: 'skip-first' });
          review.push({ slideIndex, action: 'left', reason: 'skip-first', id: stamp.id });
          existing.push({ slideIndex, id: stamp.id, kind: 'text', type: 'text', text: typeof stamp.text === 'string' ? stamp.text : '', action: 'left', reason: 'skip-first' });
        }
        continue;
      }

      if (owned.length === 0) {
        const bg = Array.isArray(backgrounds) ? backgrounds[slideIndex] : slide.background;
        let id;
        try {
          id = PREFIX + deps.uid();
        } catch {
          return { ok: false, errors: ['uid-invalid'] };
        }
        if (typeof id !== 'string' || id.length === 0 || usedIds.has(id)) {
          return { ok: false, errors: ['uid-invalid'] };
        }
        usedIds.add(id);

        const object = {
          id,
          type: 'text',
          text: number,
          x: geom.x,
          y: geom.y,
          w: geom.w,
          h: geom.h,
          fontSize: size,
          color: textColorForBackground(bg),
          align: geom.align,
          dir: 'ltr'
        };
        additions.push({ slideIndex, object });
        stampTargets.push({ x: geom.x, y: geom.y, w: geom.w, h: geom.h });
        review.push({ slideIndex, action: 'add', to: number });
      } else {
        for (const stamp of owned) {
          const note = (action, reason) => existing.push({
            slideIndex, id: stamp.id, kind: 'text', type: 'text',
            text: typeof stamp.text === 'string' ? stamp.text : '', action, reason
          });
          if (stamp.paragraphs !== undefined && stamp.paragraphs !== null) {
            // Rich text: the editor derives text from paragraphs, so a text-only change would silently not stick.
            leftAlone.push({ slideIndex, id: stamp.id, reason: 'formatted-text' });
            review.push({ slideIndex, action: 'left', reason: 'formatted', id: stamp.id, text: stamp.text });
            note('left', 'formatted-text');
            stampTargets.push({ x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h });
            continue;
          }
          if (!bareAsciiNumber(stamp.text)) {
            leftAlone.push({ slideIndex, id: stamp.id, reason: 'edited-non-numeric' });
            review.push({ slideIndex, action: 'left', reason: 'edited', id: stamp.id, text: stamp.text });
            note('left', 'edited-non-numeric');
            stampTargets.push({ x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h });
            continue;
          }
          if (stamp.text === number) {
            leftAlone.push({ slideIndex, id: stamp.id, reason: 'already-correct' });
            review.push({ slideIndex, action: 'left', reason: 'unchanged', id: stamp.id, text: stamp.text });
            note('left', 'already-correct');
            stampTargets.push({ x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h });
            continue;
          }
          updates.push({ slideIndex, id: stamp.id, from: stamp.text, to: number });
          review.push({ slideIndex, action: 'renumber', from: stamp.text, to: number, id: stamp.id });
          note('renumber', 'bare-number');
          stampTargets.push({ x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h });
        }
      }

      for (const object of objects) {
        if (isOwned(object)) continue;
        for (const box of stampTargets) {
          if (intersects(object, box.x, box.y, box.w, box.h)) {
            slideOverlaps.push(object.id);
            break;
          }
        }
        if (additions.some(a => a.slideIndex === slideIndex) &&
            intersects(object, geom.x, geom.y, geom.w, geom.h)) {
          if (!slideOverlaps.includes(object.id)) slideOverlaps.push(object.id);
        }
      }

      if (slideOverlaps.length) {
        overlaps.push({
          slideIndex,
          objectIds: slideOverlaps,
          objects: slideOverlaps.map(id => describe(objects.find(o => o.id === id)))
        });
      }
    }

    return { ok: true, additions, updates, leftAlone, claims, existing, overlaps, review };
  }

  return { LIMITS, PREFIX, plan, isOwned, bareAsciiNumber, textColorForBackground };
});