/* AI Studio: deterministic cross-slide morph engine (3D continuity / morph milestone, slice A1).
   Pure and dependency-free: no DOM, no timers, no randomness. A morph plan interpolates the 2D pose
   (x, y, w, h, rotation, opacity) of one object that continues across two adjacent slides. sample()
   at a named timeline time is exact and repeatable, which is what visual review and capture rely on.
   Renderer adapters (present mode, exports, a future 3D runtime) consume plans; this module never renders. */
(function (root) {
  'use strict';

  var EASINGS = {
    'linear': function (t) { return t; },
    'ease-in-out': function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    'ease-out': function (t) { return 1 - Math.pow(1 - t, 2); }
  };

  function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false;
    try { var p = Object.getPrototypeOf(value); return p === Object.prototype || p === null; } catch (e) { return false; }
  }
  function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
  function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
  function round3(value) { return Math.round(value * 1000) / 1000; }

  // 6-digit hex to RGB; anything else (including 3-digit hex and named colors) is not interpolated.
  function hexRGB(value) {
    if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
    return { r: parseInt(value.slice(1, 3), 16), g: parseInt(value.slice(3, 5), 16), b: parseInt(value.slice(5, 7), 16) };
  }
  function sameRGB(a, b) { return a.r === b.r && a.g === b.g && a.b === b.b; }

  // Shortest signed rotation delta from a to b, in (-180, 180].
  function rotationDelta(from, to) {
    var d = ((to - from) % 360 + 360) % 360;
    if (d > 180) d -= 360;
    return d;
  }

  function poseOf(object) {
    if (!isPlainObject(object)) return null;
    var x = object.x, y = object.y, w = object.w, h = object.h;
    if (![x, y, w, h].every(finite) || w <= 0 || h <= 0) return null;
    var rotation = finite(object.rotation) ? ((object.rotation % 360) + 360) % 360 : 0;
    var opacity = finite(object.opacity) ? clamp(object.opacity, 0, 1) : 1;
    return { x: x, y: y, w: w, h: h, rotation: rotation, opacity: opacity };
  }

  // plan(objectA, objectB, options) -> a frozen morph plan, or null when there is nothing honest to animate:
  // unmorphable geometry, different object kinds, identical poses, or reduced motion requested.
  function plan(objectA, objectB, options) {
    if (!isPlainObject(objectA) || !isPlainObject(objectB) || objectA.type !== objectB.type) return null;
    if (options && options.reducedMotion === true) return null;
    var from = poseOf(objectA), to = poseOf(objectB);
    if (!from || !to) return null;
    var opts = isPlainObject(options) ? options : {};
    var easing = typeof opts.easing === 'string' && EASINGS[opts.easing] ? opts.easing : 'ease-in-out';
    var durMs = finite(opts.durMs) ? clamp(Math.round(opts.durMs), 50, 3000) : 480;
    var fromColor = hexRGB(objectA.color), toColor = hexRGB(objectB.color);
    var colors = fromColor && toColor ? { from: fromColor, to: toColor } : null;
    // A5: box font size interpolates for text objects (PowerPoint morphs scale text smoothly). Runs with
    // their own size keep it; only the box size morphs. Sizes interpolate only when the paired text is
    // equal: a morph clone always renders the OLD text, so growing or shrinking it toward a different-
    // content box's size can overflow and clip mid-morph. Unequal or missing text leaves the size to pop.
    // A shape-kind change with one continuity key (for example rect to ellipse) is animatable as a
    // form crossfade even when the poses are identical: the old form fades out, the new one fades in.
    var formChange = objectA.type === 'shape' && objectB.type === 'shape' &&
      typeof objectA.shape === 'string' && typeof objectB.shape === 'string' && objectA.shape !== objectB.shape;
    var sameText = typeof objectA.text === 'string' && typeof objectB.text === 'string' && objectA.text === objectB.text;
    var fontSizes = sameText && objectA.type === 'text' && objectB.type === 'text' && finite(objectA.fontSize) && objectA.fontSize > 0 &&
      finite(objectB.fontSize) && objectB.fontSize > 0 ? { from: objectA.fontSize, to: objectB.fontSize } : null;
    if (from.x === to.x && from.y === to.y && from.w === to.w && from.h === to.h &&
        from.rotation === to.rotation && from.opacity === to.opacity &&
        (!colors || sameRGB(colors.from, colors.to)) &&
        (!fontSizes || fontSizes.from === fontSizes.to) && !formChange) return null;
    var delta = rotationDelta(from.rotation, to.rotation);
    return Object.freeze({
      type: objectA.type,
      from: Object.freeze(from),
      to: Object.freeze(to),
      rotationDelta: delta,
      colors: colors ? Object.freeze({ from: Object.freeze(colors.from), to: Object.freeze(colors.to) }) : null,
      fontSizes: fontSizes ? Object.freeze({ from: fontSizes.from, to: fontSizes.to }) : null,
      formChange: formChange,
      durMs: durMs,
      easing: easing
    });
  }

  // sample(plan, t) -> the exact pose at timeline time t (seconds fraction 0..1 of durMs), rounded to 3 decimals.
  function sample(morphPlan, t) {
    if (!morphPlan || !EASINGS[morphPlan.easing]) return null;
    var k = clamp(finite(t) ? t : 0, 0, 1);
    var e = EASINGS[morphPlan.easing](k);
    var from = morphPlan.from, to = morphPlan.to;
    var lerp = function (a, b) { return a + (b - a) * e; };
    var pose = {
      x: round3(lerp(from.x, to.x)),
      y: round3(lerp(from.y, to.y)),
      w: round3(lerp(from.w, to.w)),
      h: round3(lerp(from.h, to.h)),
      rotation: round3((from.rotation + morphPlan.rotationDelta * e + 360) % 360),
      opacity: round3(lerp(from.opacity, to.opacity))
    };
    if (morphPlan.colors) {
      var two = function (n) { return (n < 16 ? '0' : '') + n.toString(16); };
      pose.color = '#' + two(Math.round(lerp(morphPlan.colors.from.r, morphPlan.colors.to.r))) +
        two(Math.round(lerp(morphPlan.colors.from.g, morphPlan.colors.to.g))) +
        two(Math.round(lerp(morphPlan.colors.from.b, morphPlan.colors.to.b)));
    }
    if (morphPlan.fontSizes) pose.fontSize = round3(lerp(morphPlan.fontSizes.from, morphPlan.fontSizes.to));
    return Object.freeze(pose);
  }

  var api = { plan: plan, sample: sample, EASINGS: Object.freeze(Object.keys(EASINGS)) };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioMotionMorph = api;
})(typeof window !== 'undefined' ? window : null);
