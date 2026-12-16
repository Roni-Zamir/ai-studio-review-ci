/* AI Studio geometry engine: deterministic, side-effect-free and browser/Node compatible.
 * Logical 1280x720 coordinates. Rendering guides is a separate UI concern.
 * Concepts follow Konva's official object snap/guide documentation; no copied source.
 */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioLayout = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const DEFAULT_THRESHOLD = 8;
  const finite = n => Number.isFinite(n);
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  function bounds(rectangles) {
    if (!Array.isArray(rectangles) || !rectangles.length) return null;
    const left = Math.min(...rectangles.map(r => r.x));
    const top = Math.min(...rectangles.map(r => r.y));
    const right = Math.max(...rectangles.map(r => r.x + r.w));
    const bottom = Math.max(...rectangles.map(r => r.y + r.h));
    if (![left, top, right, bottom].every(finite)) return null;
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  function anchors(rect, axis) {
    const start = axis === 'x' ? rect.x : rect.y;
    const size = axis === 'x' ? rect.w : rect.h;
    return [start, start + size / 2, start + size];
  }

  function targetValues(canvas, others, axis) {
    const max = axis === 'x' ? canvas.width : canvas.height;
    const targets = [0, max / 2, max];
    for (const box of others) targets.push(...anchors(box, axis));
    return targets;
  }

  function nearestSnap(box, canvas, others, axis, threshold) {
    const current = anchors(box, axis);
    const targets = targetValues(canvas, others, axis);
    let best = null;
    for (const value of current) {
      for (const target of targets) {
        const delta = target - value;
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, guide: target };
        }
      }
    }
    return best;
  }

  function snapMove(box, others, canvas, threshold = DEFAULT_THRESHOLD) {
    if (!box || !canvas || !finite(box.x) || !finite(box.y) || !finite(box.w) || !finite(box.h)) throw new TypeError('Valid bounds required');
    if (box.w > canvas.width || box.h > canvas.height) throw new RangeError('Object exceeds slide');
    const candidate = {
      x: clamp(box.x, 0, canvas.width - box.w),
      y: clamp(box.y, 0, canvas.height - box.h),
      w: box.w, h: box.h,
    };
    const xSnap = nearestSnap(candidate, canvas, others || [], 'x', threshold);
    const ySnap = nearestSnap(candidate, canvas, others || [], 'y', threshold);
    const x = clamp(candidate.x + (xSnap?.delta || 0), 0, canvas.width - box.w);
    const y = clamp(candidate.y + (ySnap?.delta || 0), 0, canvas.height - box.h);
    return {
      x, y,
      vertical: xSnap && x === candidate.x + xSnap.delta ? xSnap.guide : null,
      horizontal: ySnap && y === candidate.y + ySnap.delta ? ySnap.guide : null,
    };
  }

  // Resizing is supported on the right/bottom only, matching the app's handle.
  function snapResize(box, others, canvas, threshold = DEFAULT_THRESHOLD) {
    if (!box || !canvas) throw new TypeError('Valid bounds required');
    const w = clamp(box.w, 30, canvas.width - box.x);
    const h = clamp(box.h, 18, canvas.height - box.y);
    const xTarget = box.x + w;
    const yTarget = box.y + h;
    const find = (target, axis) => {
      let best = null;
      for (const guide of targetValues(canvas, others || [], axis)) {
        const delta = guide - target;
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, guide };
        }
      }
      return best;
    };
    const xs = find(xTarget, 'x');
    const ys = find(yTarget, 'y');
    const newW = clamp(w + (xs?.delta || 0), 30, canvas.width - box.x);
    const newH = clamp(h + (ys?.delta || 0), 18, canvas.height - box.y);
    return {
      w: newW, h: newH,
      vertical: xs && newW === w + xs.delta ? xs.guide : null,
      horizontal: ys && newH === h + ys.delta ? ys.guide : null,
    };
  }

  function boundedDelta(rectangles, dx, dy, canvas) {
    const box = bounds(rectangles);
    if (!box || !canvas) return { dx: 0, dy: 0 };
    return {
      dx: clamp(dx, -box.x, canvas.width - box.x - box.w),
      dy: clamp(dy, -box.y, canvas.height - box.y - box.h),
    };
  }

  function align(rectangles, direction) {
    const box = bounds(rectangles);
    if (!box) return [];
    return rectangles.map(item => {
      let x = item.x, y = item.y;
      switch (direction) {
        case 'left': x = box.x; break;
        case 'center-x': x = box.x + (box.w - item.w) / 2; break;
        case 'right': x = box.x + box.w - item.w; break;
        case 'top': y = box.y; break;
        case 'center-y': y = box.y + (box.h - item.h) / 2; break;
        case 'bottom': y = box.y + box.h - item.h; break;
        default: throw new RangeError('Unsupported alignment: ' + direction);
      }
      return { x: Math.round(x), y: Math.round(y) };
    });
  }

  function visualBounds(item) {
    const degrees = (item.rotation || 0) % 180;
    if (degrees === 0) return { x: item.x, y: item.y, w: item.w, h: item.h };
    const radians = degrees * Math.PI / 180;
    const quarterTurn = Math.abs(degrees) === 90;
    const cos = quarterTurn ? 0 : Math.abs(Math.cos(radians));
    const sin = quarterTurn ? 1 : Math.abs(Math.sin(radians));
    const w = item.w * cos + item.h * sin;
    const h = item.w * sin + item.h * cos;
    return { x: item.x + (item.w - w) / 2, y: item.y + (item.h - h) / 2, w, h };
  }

  function distribute(items, axis) {
    if (axis !== 'h' && axis !== 'v') throw new RangeError('Unsupported distribution: ' + axis);
    const positions = items.map(({ x, y }) => ({ x, y }));
    if (items.length < 3) return positions;

    const [coordinate, dimension] = axis === 'h' ? ['x', 'w'] : ['y', 'h'];
    const sorted = items.map((item, index) => {
      const box = visualBounds(item);
      return { index, start: box[coordinate], size: box[dimension] };
    }).sort((a, b) => a.start - b.start || a.index - b.index);

    const firstStart = sorted[0].start;
    let maxEnd = firstStart;
    let totalSize = 0;
    for (const { start, size } of sorted) {
      maxEnd = Math.max(maxEnd, start + size);
      totalSize += size;
    }
    const gap = (maxEnd - firstStart - totalSize) / (sorted.length - 1);
    let cursor = firstStart;
    for (const { index, start, size } of sorted) {
      positions[index][coordinate] = Math.round(positions[index][coordinate] + (cursor - start));
      cursor += size + gap;
    }
    return positions;
  }

  // True when the proposed positions keep the visual order and equal neighbour gaps (rounding allowed). Overlap alone is fine; a reordering is not.
  function distributionHolds(items, positions, axis) {
    const [coordinate, dimension] = axis === 'h' ? ['x', 'w'] : ['y', 'h'];
    const boxes = items.map((item, index) => {
      const box = visualBounds({ ...item, x: positions[index].x, y: positions[index].y });
      return { index, start: box[coordinate], end: box[coordinate] + box[dimension] };
    });
    const before = items.map((item, index) => ({ index, start: visualBounds(item)[coordinate] }))
      .sort((p, q) => p.start - q.start || p.index - q.index).map(p => p.index);
    const after = boxes.slice().sort((p, q) => p.start - q.start || p.index - q.index).map(p => p.index);
    if (before.some((index, i) => index !== after[i])) return false;
    const gaps = [];
    for (let i = 1; i < before.length; i++) gaps.push(boxes[before[i]].start - boxes[before[i - 1]].end);
    return Math.max(...gaps) - Math.min(...gaps) <= 2.01;
  }

  return { bounds, snapMove, snapResize, boundedDelta, align, visualBounds, distribute, distributionHolds, DEFAULT_THRESHOLD };
});
