(function (root) {
  'use strict';
  // GM-23 spotlight math, pure and DOM-free so unit tests can run it without a browser.
  // The spotlight is a presentation aid only: a dim layer with a transparent circle that
  // follows the pointer. Nothing here is saved to a deck or read by an exporter.
  // Feature description source: Gamma help center (cited in the GM-23 row note; text not copied).

  var SIZES = ['s', 'm', 'l'];
  var RADII = { s: 90, m: 160, l: 260 };
  var STEP = 40;

  function size(id) {
    return SIZES.indexOf(id) >= 0 ? id : 'm';
  }

  function radius(id) {
    return RADII[size(id)];
  }

  // dir < 0 shrinks, dir >= 0 grows; clamps at both ends instead of wrapping.
  function nextSize(id, dir) {
    var i = SIZES.indexOf(size(id));
    var j = Math.min(SIZES.length - 1, Math.max(0, i + (dir < 0 ? -1 : 1)));
    return SIZES[j];
  }

  // Keeps the spotlight center inside the viewport so it can never be lost off-screen.
  // A non-finite center falls back to the viewport middle; a non-positive viewport is treated as 1px.
  function clampCenter(x, y, width, height) {
    var w = Number.isFinite(width) && width > 0 ? width : 1;
    var h = Number.isFinite(height) && height > 0 ? height : 1;
    var cx = Number.isFinite(x) ? x : w / 2;
    var cy = Number.isFinite(y) ? y : h / 2;
    return { x: Math.min(w, Math.max(0, cx)), y: Math.min(h, Math.max(0, cy)) };
  }

  function move(x, y, dx, dy, width, height) {
    var sx = Number.isFinite(dx) ? dx : 0;
    var sy = Number.isFinite(dy) ? dy : 0;
    return clampCenter((Number.isFinite(x) ? x : 0) + sx, (Number.isFinite(y) ? y : 0) + sy, width, height);
  }

  // The dim as a radial gradient: fully transparent inside the circle so text under the
  // spotlight keeps its own contrast, dim outside it, with a soft edge at the boundary.
  function gradient(x, y, r, dim) {
    var rad = Number.isFinite(r) && r > 0 ? r : RADII.m;
    var alpha = Number.isFinite(dim) ? Math.min(1, Math.max(0, dim)) : 0.72;
    var cx = Number.isFinite(x) ? Math.round(x) : 0;
    var cy = Number.isFinite(y) ? Math.round(y) : 0;
    var inner = Math.round(rad * 0.85);
    return 'radial-gradient(circle ' + Math.round(rad) + 'px at ' + cx + 'px ' + cy + 'px, rgba(0,0,0,0) 0px, rgba(0,0,0,0) ' + inner + 'px, rgba(0,0,0,' + alpha + ') ' + Math.round(rad) + 'px)';
  }

  var api = { SIZES: SIZES, STEP: STEP, size: size, radius: radius, nextSize: nextSize, clampCenter: clampCenter, move: move, gradient: gradient };
  root.PresentSpotlight = api;
  if (typeof module !== 'undefined' && module) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
