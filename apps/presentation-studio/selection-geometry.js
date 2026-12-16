(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.AIStudioSelectionGeometry = factory();
})(typeof globalThis === 'object' ? globalThis : this, function() {
  function normalizeRect(start, end) {
    return {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: Math.abs(end.x - start.x),
      h: Math.abs(end.y - start.y),
    };
  }

  function intersects(a, b) {
    return a.x <= b.x + b.w && b.x <= a.x + a.w &&
      a.y <= b.y + b.h && b.y <= a.y + a.h;
  }

  // The object as painted: its box rotated by `deg` clockwise (CSS rotate) around its centre, tested against the
  // axis-aligned marquee with the separating-axis test. Touching edges count as a hit, like intersects().
  function intersectsRotated(box, rect, deg) {
    const angle = (Number(deg) || 0) * Math.PI / 180;
    if (!(angle % (2 * Math.PI))) return intersects(box, rect);
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, c = Math.cos(angle), s = Math.sin(angle);
    const ux = {x: c, y: s}, uy = {x: -s, y: c}, hw = rect.w / 2, hh = rect.h / 2;
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => ({x: cx + a * ux.x + b * uy.x, y: cy + a * ux.y + b * uy.y}));
    const boxPts = [{x: box.x, y: box.y}, {x: box.x + box.w, y: box.y}, {x: box.x + box.w, y: box.y + box.h}, {x: box.x, y: box.y + box.h}];
    const eps = 1e-9;
    for (const axis of [{x: 1, y: 0}, {x: 0, y: 1}, ux, uy]) {
      const proj = (pts) => { const v = pts.map((p) => p.x * axis.x + p.y * axis.y); return [Math.min(...v), Math.max(...v)]; };
      const [a0, a1] = proj(corners), [b0, b1] = proj(boxPts);
      if (a1 < b0 - eps || b1 < a0 - eps) return false;
    }
    return true;
  }

  function toStagePoint(clientX, clientY, canvasRect, scale) {
    return {
      x: (clientX - canvasRect.left) / scale,
      y: (clientY - canvasRect.top) / scale,
    };
  }

  return {normalizeRect, intersects, intersectsRotated, toStagePoint};
});
