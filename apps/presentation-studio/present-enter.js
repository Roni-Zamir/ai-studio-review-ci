(function (root) {
  'use strict';

  var ENTER_KINDS = ['fade', 'rise', 'zoom', 'wipe', 'blur'];

  function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false;
    try {
      var prototype = Object.getPrototypeOf(value);
      return prototype === Object.prototype || prototype === null;
    } catch (error) {
      return false;
    }
  }

  function finiteNumber(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function plan(object) {
    if (!isPlainObject(object)) return null;

    var enter;
    var kind;
    var delayValue;
    var durationValue;
    var startValue;
    try {
      enter = object.enter;
      if (!isPlainObject(enter)) return null;
      kind = enter.kind;
      delayValue = enter.delayMs;
      durationValue = enter.durMs;
      startValue = enter.start;
    } catch (error) {
      return null;
    }
    if (ENTER_KINDS.indexOf(kind) === -1) return null;

    var delayMs = clamp(Math.round(finiteNumber(delayValue, 0)), 0, 5000);
    var durMs = clamp(Math.round(finiteNumber(durationValue, 400)), 50, 3000);
    var keyframes;

    if (kind === 'fade') {
      keyframes = [{ opacity: 0 }, { opacity: 1 }];
    } else if (kind === 'rise') {
      keyframes = [
        { opacity: 0, transform: 'translateY(24px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ];
    } else if (kind === 'wipe') {
      // Top-down reveal, direction-neutral so RTL decks need no mirroring. Clip only, authored opacity is untouched.
      keyframes = [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }];
    } else if (kind === 'blur') {
      keyframes = [{ opacity: 0, filter: 'blur(12px)' }, { opacity: 1, filter: 'none' }];
    } else {
      keyframes = [
        { opacity: 0, transform: 'scale(.85)' },
        { opacity: 1, transform: 'scale(1)' }
      ];
    }

    // wipe and blur drive clip-path and filter, which an object may author itself: hold only the start state so the authored value returns at the end.
    return { kind: kind, delayMs: delayMs, durMs: durMs, start: startValue === 'click' ? 'click' : 'auto', keyframes: keyframes, fill: (kind === 'wipe' || kind === 'blur') ? 'backwards' : 'both' };
  }

  // K89: exit animation plan (object.exit). Same clamps as plan(); fade, rise and zoom only, keyframes run from the visible state
  // to hidden; 'forwards' fill keeps the object hidden after it ends. start is 'click' unless the object says 'auto'.
  var EXIT_KINDS = ['fade', 'rise', 'zoom'];
  function planExit(object) {
    if (!isPlainObject(object)) return null;
    var exit, kind, delayValue, durationValue, startValue;
    try {
      exit = object.exit;
      if (!isPlainObject(exit)) return null;
      kind = exit.kind; delayValue = exit.delayMs; durationValue = exit.durMs; startValue = exit.start;
    } catch (error) {
      return null;
    }
    if (EXIT_KINDS.indexOf(kind) === -1) return null;
    var keyframes;
    if (kind === 'fade') keyframes = [{ opacity: 1 }, { opacity: 0 }];
    else if (kind === 'rise') keyframes = [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(24px)' }];
    else keyframes = [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.85)' }];
    return {
      kind: kind, delayMs: clamp(Math.round(finiteNumber(delayValue, 0)), 0, 5000), durMs: clamp(Math.round(finiteNumber(durationValue, 400)), 50, 3000),
      start: startValue === 'auto' ? 'auto' : 'click', keyframes: keyframes, fill: 'forwards'
    };
  }
  // An auto exit whose object still waits on a click entrance starts when that entrance is revealed (delay counted from then).
  var chainByAnim = typeof WeakMap === 'function' ? new WeakMap() : null;
  function runChain(anim) {
    var chain = chainByAnim && anim ? chainByAnim.get(anim) : null;
    if (!chain) return;
    chainByAnim.delete(anim);
    chain.forEach(function (fn) { try { fn(); } catch (error) { /* a refused exit leaves the object visible */ } });
  }

  // Click-group stepping: held entrances per stage, in object order. reveal() plays the next one.
  var pendingByStage = typeof WeakMap === 'function' ? new WeakMap() : null;
  function pendingFor(stage) {
    if (!pendingByStage) return [];
    var list = pendingByStage.get(stage);
    if (!list) { list = []; pendingByStage.set(stage, list); }
    return list;
  }
  // A morph target's own click entrance is replaced by the morph: drop it from the click list and from the aria-hidden hold, so the
  // click counter and Space do not wait for it.
  function releaseHeld(stage, el) {
    var list = pendingByStage && stage ? pendingByStage.get(stage) : null;
    if (list) for (var i = list.length - 1; i >= 0; i -= 1) { if (list[i] && !list[i].isExit && list[i].effect && list[i].effect.target === el) { var gone = list.splice(i, 1)[0]; runChain(gone); } }
    if (el && el.getAttribute && el.getAttribute('data-click-held') === '1') { el.removeAttribute('aria-hidden'); el.removeAttribute('data-click-held'); }
  }
  function pending(stage) { return pendingByStage && stage && pendingByStage.get(stage) ? pendingByStage.get(stage).length : 0; }
  function reveal(stage) {
    var list = pendingByStage && stage ? pendingByStage.get(stage) : null;
    if (!list || !list.length) return false;
    // A held animation can have been cancelled since (a morph or a slide change cancels the stage's animations): skip those, never replay them.
    while (list.length) {
      var next = list.shift();
      if (next.playState !== 'paused') continue;
      try { next.play(); } catch (error) { continue; }
      runChain(next);
      var held = next.effect && next.effect.target;
      if (held && held.getAttribute && held.getAttribute('data-click-held') === '1') { held.removeAttribute('aria-hidden'); held.removeAttribute('data-click-held'); }
      return true;
    }
    return false;
  }

  function apply(stage, objects, options) {
    if (stage && pendingByStage) pendingByStage.delete(stage);
    if (options && options.reducedMotion === true) return 0;
    if (!stage || !stage.children || !objects ||
        stage.children.length !== objects.length) return 0;

    var started = 0;
    var exits = [];
    for (var index = 0; index < objects.length; index += 1) {
      var animation = plan(objects[index]);
      var exitPlan = planExit(objects[index]);
      var element = stage.children[index];
      if (exitPlan && element && typeof element.animate === 'function') exits.push({ element: element, plan: exitPlan, entrance: null });
      if (!animation || !element || typeof element.animate !== 'function') continue;

      // Owner repair (raw copilot file 3f90271b lacked this): the object's own inline transform (rotation) must be kept, or fill:both on a rise/zoom keyframe overrides it.
      var base = element.style && element.style.transform ? element.style.transform : '';
      // Owner repair 2: the authored opacity (hidden or translucent objects) is the end state, not 1.
      var parsedOpacity = element.style && element.style.opacity !== '' ? Number(element.style.opacity) : 1;
      var authoredOpacity = Number.isFinite(parsedOpacity) ? Math.max(0, Math.min(1, parsedOpacity)) : 1;
      var keyframesIn = animation.keyframes;
      // A wipe would replace the object's own clip-path (triangle, diamond, arrow) with a rectangle for the whole entrance and then snap back. Those objects fade in instead, same timing.
      if (animation.kind === 'wipe') {
        var ownClip = element.style && (element.style.clipPath || element.style.getPropertyValue('clip-path'));
        if (ownClip && ownClip !== 'none') keyframesIn = [{ opacity: 0 }, { opacity: 1 }];
      }
      var frames = keyframesIn.map(function (frame) {
        var copy = {};
        for (var key in frame) copy[key] = frame[key];
        if (base && copy.transform) copy.transform = base + ' ' + copy.transform;
        if (copy.opacity === 1) copy.opacity = authoredOpacity;
        return copy;
      });
      var running = element.animate(frames, {
        duration: animation.durMs,
        delay: animation.delayMs,
        easing: 'ease-out',
        fill: animation.fill
      });
      // start 'click': the object waits in its start state (paused at 0) until the presenter reveals it. Others play now.
      if (exitPlan && exits.length && exits[exits.length - 1].element === element) exits[exits.length - 1].entrance = animation.start === 'click' ? running : null;
      if (animation.start === 'click' && typeof running.pause === 'function') {
        running.pause();
        // Held objects are not announced until revealed (opacity 0 alone still leaves them in the accessibility tree).
        if (typeof element.setAttribute === 'function') { element.setAttribute('aria-hidden', 'true'); element.setAttribute('data-click-held', '1'); }
        pendingFor(stage).push(running);
      }
      started += 1;
    }
    // Exits (K89): click exits are click steps after every click entrance, in object order. Each is created only when revealed (a paused
    // animation at time 0 would override the entrance's own held start state). Auto exits play now, or after their click entrance.
    exits.forEach(function (item) {
      var el2 = item.element, ex = item.plan;
      var base2 = el2.style && el2.style.transform ? el2.style.transform : '';
      var po = el2.style && el2.style.opacity !== '' ? Number(el2.style.opacity) : 1;
      var authored = Number.isFinite(po) ? Math.max(0, Math.min(1, po)) : 1;
      var begin = function () {
        var frames2 = ex.keyframes.map(function (frame) {
          var copy = {};
          for (var key in frame) copy[key] = frame[key];
          if (base2 && copy.transform) copy.transform = base2 + ' ' + copy.transform;
          if (copy.opacity === 1) copy.opacity = authored;
          return copy;
        });
        var anim = el2.animate(frames2, { duration: ex.durMs, delay: ex.delayMs, easing: 'ease-in', fill: ex.fill });
        // Once gone, the object is not announced either (opacity 0 alone leaves it in the accessibility tree).
        anim.onfinish = function () { if (el2.setAttribute) { el2.setAttribute('aria-hidden', 'true'); el2.setAttribute('data-exit-done', '1'); } };
      };
      if (ex.start === 'click') {
        pendingFor(stage).push({ isExit: true, playState: 'paused', effect: { target: el2 }, play: function () { this.playState = 'running'; begin(); } });
      } else if (item.entrance && item.entrance.playState === 'paused' && chainByAnim) {
        var chain = chainByAnim.get(item.entrance) || [];
        chain.push(begin); chainByAnim.set(item.entrance, chain);
      } else {
        begin();
      }
      started += 1;
    });
    return started;
  }

  // Slide transition on the stage (same stored values and 320ms/ease as html-export). Mirrors export direction: ltr forward enters from the end side.
  function transition(stage, kind, back, rtl, options) {
    if (!stage || typeof stage.animate !== 'function') return 0;
    if (typeof stage.getAnimations === 'function') stage.getAnimations().forEach(function (a) { a.cancel(); });
    if (options && options.reducedMotion === true) return 0;
    if (kind !== 'fade' && kind !== 'slide') return 0;
    var frames;
    if (kind === 'fade') {
      frames = [{ opacity: 0 }, { opacity: 1 }];
    } else {
      var base = stage.style && stage.style.transform ? stage.style.transform + ' ' : '';
      var fromEnd = rtl ? back : !back;
      var off = fromEnd ? 'translateX(100%)' : 'translateX(-100%)';
      frames = [{ transform: base + off }, { transform: base + 'translateX(0)' }];
    }
    stage.animate(frames, { duration: 320, easing: 'ease' });
    return 1;
  }

  // Owner repair 3: explicit cancel of the stage's and its children's animations (before children are replaced, and on stop) so nothing keeps running on detached nodes.
  function cancel(stage) {
    if (!stage) return 0;
    if (pendingByStage) pendingByStage.delete(stage);
    var count = 0;
    function run(node) {
      if (!node || typeof node.getAnimations !== 'function') return;
      node.getAnimations().forEach(function (a) { a.cancel(); count += 1; });
      if (node.getAttribute && node.getAttribute('data-click-held') === '1') { node.removeAttribute('aria-hidden'); node.removeAttribute('data-click-held'); }
      if (node.getAttribute && node.getAttribute('data-exit-done') === '1') { node.removeAttribute('aria-hidden'); node.removeAttribute('data-exit-done'); }
    }
    run(stage);
    if (stage.children) for (var i = 0; i < stage.children.length; i += 1) run(stage.children[i]);
    var clones = stage.querySelectorAll ? stage.querySelectorAll('.morph-clone') : [];
    for (var c = 0; c < clones.length; c += 1) { if (clones[c].parentNode) clones[c].parentNode.removeChild(clones[c]); }
    var hidden = stage.querySelectorAll ? stage.querySelectorAll('[data-morph-hidden]') : [];
    for (var h = 0; h < hidden.length; h += 1) { hidden[h].style.visibility = ''; hidden[h].removeAttribute('data-morph-hidden'); }
    return count;
  }

  function finite2(value) { return typeof value === 'number' && Number.isFinite(value); }

  // Continuity pairs: objects on adjacent slides sharing a non-empty cont key are one continuing object.
  // First occurrence of a key on each side pairs; unmatched objects animate normally (or not at all).
  function pairs(prevObjects, nextObjects) {
    if (!Array.isArray(prevObjects) || !Array.isArray(nextObjects)) return [];
    var byKey = {};
    for (var i = 0; i < prevObjects.length; i += 1) {
      var prev = prevObjects[i];
      if (!prev || typeof prev.cont !== 'string' || !prev.cont) continue;
      if (!(prev.cont in byKey)) byKey[prev.cont] = i;
    }
    var out = [];
    var used = {};
    for (var j = 0; j < nextObjects.length; j += 1) {
      var next = nextObjects[j];
      if (!next || typeof next.cont !== 'string' || !next.cont) continue;
      if (!(next.cont in byKey) || used[next.cont]) continue;
      used[next.cont] = true;
      out.push({ key: next.cont, prevIndex: byKey[next.cont], nextIndex: j });
    }
    return out;
  }

  // Morph playback: after render() replaced the stage with nextObjects' elements (1:1 by index), each
  // continuing object is animated from its old pose to its new pose via a clone overlay. The stage
  // transition is skipped when at least one pair runs (the morph itself is the motion).
  // While a morph runs, incoming objects that are not part of a pair and have no entrance of their
  // own fade in over the longest running morph's duration instead of popping in, and objects that
  // were on the previous slide without joining a pair fade out as clones (render() has already
  // replaced the stage). A keyed pair whose plan is null (for example identical poses, or a type
  // mismatch) neither morphs nor crossfades: identical poses are already visually continuous, and a
  // type mismatch is treated as a data oddity, not a continuing object.
  function morph(stage, prevObjects, nextObjects, renderObject, options) {
    if (options && options.reducedMotion === true) return 0;
    if (!stage || typeof stage.animate !== 'function' || typeof renderObject !== 'function') return 0;
    var engine = root.AIStudioMotionMorph;
    if (!engine || typeof engine.plan !== 'function') return 0;
    var list = pairs(prevObjects, nextObjects);
    if (!list.length || !stage.children || stage.children.length !== nextObjects.length) return 0;
    var started = 0;
    var maxDurMs = 0;
    for (var i = 0; i < list.length; i += 1) {
      var pair = list[i];
      var prevObject = prevObjects[pair.prevIndex];
      var nextObject = nextObjects[pair.nextIndex];
      var plan2 = engine.plan(prevObject, nextObject, {});
      if (!plan2) continue;
      var el = stage.children[pair.nextIndex];
      if (!el) continue;
      var clone = renderObject(prevObject, false);
      if (!clone) continue;
      clone.classList.add('morph-clone');
      clone.setAttribute('aria-hidden', 'true');
      clone.style.pointerEvents = 'none';
      if (typeof el.getAnimations === 'function') el.getAnimations().forEach(function (a) { a.cancel(); });
      releaseHeld(stage, el);
      // Form crossfade (a shape-kind change with one cont key, for example rect to ellipse): the old
      // form fades out on the clone while the new form fades in on the target, which stays visible.
      var formChange = plan2.formChange === true;
      if (!formChange) {
        el.style.visibility = 'hidden';
        el.setAttribute('data-morph-hidden', '1');
      }
      stage.appendChild(clone);
      var frames = [
        {
          left: plan2.from.x + 'px', top: plan2.from.y + 'px',
          width: plan2.from.w + 'px', height: plan2.from.h + 'px',
          transform: 'rotate(' + plan2.from.rotation + 'deg)', opacity: plan2.from.opacity
        },
        {
          left: plan2.to.x + 'px', top: plan2.to.y + 'px',
          width: plan2.to.w + 'px', height: plan2.to.h + 'px',
          transform: 'rotate(' + plan2.to.rotation + 'deg)', opacity: plan2.to.opacity
        }
      ];
      if (plan2.colors) {
        var css = function (c) { return 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')'; };
        var prop = nextObject.type === 'text' ? 'color' : 'backgroundColor';
        frames[0][prop] = css(plan2.colors.from);
        frames[1][prop] = css(plan2.colors.to);
      }
      // A5: text font size morphs on the clone root; the editor styles box size there and inner text inherits.
      if (plan2.fontSizes) {
        frames[0].fontSize = plan2.fontSizes.from + 'px';
        frames[1].fontSize = plan2.fontSizes.to + 'px';
      }
      if (formChange) frames[1].opacity = 0; // the old form fades out while the new form fades in on the target
      (function (node, target, crossfade, endOpacity) {
        var fade = null;
        if (crossfade) {
          try {
            fade = target.animate([{ opacity: 0 }, { opacity: endOpacity }], { duration: plan2.durMs, easing: plan2.easing, fill: 'both' });
            if (fade) fade.onfinish = function () { fade.cancel(); };
          } catch (error) { fade = null; }
        }
        var done = function () {
          if (node.parentNode) node.parentNode.removeChild(node);
          if (crossfade) {
            if (fade && fade.playState !== 'finished') { fade.onfinish = null; try { fade.cancel(); } catch (error) { /* ignore */ } }
          } else {
            target.style.visibility = '';
            target.removeAttribute('data-morph-hidden');
          }
        };
        try {
          var anim = node.animate(frames, { duration: plan2.durMs, easing: plan2.easing, fill: 'forwards' });
          anim.onfinish = done;
          anim.oncancel = done;
        } catch (error) {
          done();
        }
      })(clone, el, formChange, plan2.to.opacity);
      maxDurMs = Math.max(maxDurMs, plan2.durMs);
      started += 1;
    }
    if (started > 0) {
      var pairedIndex = {};
      for (var pi = 0; pi < list.length; pi += 1) pairedIndex[list[pi].nextIndex] = true;
      var fadeMs = maxDurMs || 480;
      for (var fi = 0; fi < nextObjects.length; fi += 1) {
        if (pairedIndex[fi]) continue;
        var unmatched = nextObjects[fi];
        if (!unmatched || plan(unmatched)) continue; // an object with its own entrance plays that instead
        var uel = stage.children[fi];
        if (!uel || typeof uel.animate !== 'function') continue;
        var endOpacity = finite2(unmatched.opacity) ? Math.min(1, Math.max(0, unmatched.opacity)) : 1;
        try {
          var fadeAnim = uel.animate([{ opacity: 0 }, { opacity: endOpacity }], { duration: fadeMs, easing: 'ease-in-out', fill: 'both' });
          // On finish, drop the lingering fill: the element's own style already carries the authored
          // opacity, so cancelling lands on the same value and nothing later is overridden.
          if (fadeAnim) fadeAnim.onfinish = function () { fadeAnim.cancel(); };
        } catch (error) { /* a refused fade leaves the object visible */ }
      }
      var prevPaired = {};
      for (var qi = 0; qi < list.length; qi += 1) prevPaired[list[qi].prevIndex] = true;
      for (var gi = 0; gi < prevObjects.length; gi += 1) {
        if (prevPaired[gi]) continue;
        var departing = prevObjects[gi];
        if (!departing) continue;
        // Media guard: the app has no video, audio or embed object types, and a departing
        // clone must never start playback; only text, shape and image (static <img>) fade out.
        if (departing.type !== 'text' && departing.type !== 'shape' && departing.type !== 'image') continue;
        var dclone = renderObject(departing, false);
        if (!dclone) continue;
        dclone.classList.add('morph-clone', 'morph-depart');
        dclone.setAttribute('aria-hidden', 'true');
        dclone.style.pointerEvents = 'none';
        // Beneath the incoming objects: a negative z-index paints the ghost over the slide
        // background (painted on the stage itself) but under the positioned object elements,
        // without reordering the stage's child indices. The ghost is aria-hidden, so no
        // screen-reader or keyboard surface; it is a 480 ms fade-out visual only.
        dclone.style.zIndex = '-1';
        stage.appendChild(dclone);
        var startOpacity = finite2(departing.opacity) ? Math.min(1, Math.max(0, departing.opacity)) : 1;
        (function (node, fromOpacity) {
          var done = function () { if (node.parentNode) node.parentNode.removeChild(node); };
          try {
            var anim = node.animate([{ opacity: fromOpacity }, { opacity: 0 }], { duration: fadeMs, easing: 'ease-in-out', fill: 'forwards' });
            anim.onfinish = done;
            anim.oncancel = done;
          } catch (error) { done(); }
        })(dclone, startOpacity);
      }
    }
    return started;
  }

  var api = { plan: plan, planExit: planExit, apply: apply, transition: transition, cancel: cancel, reveal: reveal, pending: pending, pairs: pairs, morph: morph };
  root.PresentEnter = api;
  if (typeof module !== 'undefined' && module) module.exports = api;
})(globalThis);
