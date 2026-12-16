(function () {
  'use strict';

  const defaultWidth = 1280;
  const height = 720;
  let dismiss = null;
  // Elapsed presenting time survives exit and re-enter within this page session. It counts only while a presentation is open.
  let accumulatedMs = 0;

  function isOpen() {
    return dismiss !== null;
  }

  function close() {
    dismiss?.();
  }

  function open({ slides, startIndex = 0, renderObject, tx, returnFocus, locale, onExit, linkTarget, slideWidth, masterObjects = [] }) {
      // Deck master slice 3: the deck-wide master layer renders behind each slide's objects; a slide with hideMaster skips it.
      const effObjects = (slide) => (masterObjects.length && slide && slide.hideMaster !== true) ? masterObjects.concat(slide.objects || []) : (slide && slide.objects) || [];
    if (isOpen() || !slides.length) return;
    // K169: 4:3 decks pass 960; anything else keeps the 1280 stage.
    const width = slideWidth === 960 ? 960 : defaultWidth;

    const lastIndex = slides.length - 1;
    const clamp = (index) => Math.min(lastIndex, Math.max(0, index));
    let index = clamp(Math.trunc(startIndex) || 0);
    let fadeTimer;
    let wasFullscreen = false;
    let keepOpenOnFullscreenExit = false;
    const priorInert = new Map();

    const overlay = document.createElement('div');
    overlay.id = 'presentOverlay';
    overlay.tabIndex = -1;
    overlay.dir = /^he(?:-|$)/i.test(locale) ? 'rtl' : 'ltr';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', tx('מצגת', 'Presentation'));
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '10000',
      background: '#101010',
      overflow: 'hidden',
    });

    const stage = document.createElement('div');
    stage.dir = overlay.dir;
    // Not inert: inert would hide the slide text from assistive technology. Nothing inside is focusable (see render()).
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-roledescription', tx('שקופית', 'slide'));
    Object.assign(stage.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: width + 'px',
      height: height + 'px',
      overflow: 'hidden',
      isolation: 'isolate', // own stacking context, so a z-index -1 morph ghost paints above the stage background
      pointerEvents: 'none',
    });

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = tx('סגור', 'Close');
    Object.assign(closeButton.style, {
      position: 'absolute',
      top: '12px',
      insetInlineEnd: '12px',
      padding: '8px 14px',
      border: '1px solid #aaa',
      borderRadius: '6px',
      background: '#202020',
      color: '#fff',
      cursor: 'pointer',
    });

    const counter = document.createElement('div');
    counter.setAttribute('aria-live', 'polite');
    counter.setAttribute('aria-atomic', 'true');
    Object.assign(counter.style, {
      position: 'absolute',
      bottom: '12px',
      insetInlineEnd: '12px',
      padding: '4px 8px',
      borderRadius: '4px',
      background: '#202020',
      color: '#fff',
      font: '12px system-ui, sans-serif',
      pointerEvents: 'none',
      transition: 'opacity 200ms ease',
    });
    // Speaker notes: hidden until the presenter presses N, so an audience never sees them by accident. Text only (textContent).
    let notesOn = false;
    // Slide-number jump: digits accumulate (up to 3), Enter navigates. Any other key clears the buffer.
    let numBuf = '';
    const notesPanel = document.createElement('div');
    notesPanel.id = 'presentNotes';
    notesPanel.hidden = true;
    Object.assign(notesPanel.style, {
      position: 'absolute',
      left: '0',
      right: '0',
      bottom: '0',
      maxHeight: '35%',
      overflowY: 'auto',
      // Bottom room keeps the slide counter (bottom corner) off the notes text.
      padding: '12px 20px 44px',
      background: 'rgba(16,16,16,0.92)',
      color: '#fff',
      font: '18px/1.4 system-ui, sans-serif',
      whiteSpace: 'pre-wrap',
      pointerEvents: 'auto',
    });
    notesPanel.tabIndex = -1;
    notesPanel.setAttribute('role', 'region');
    notesPanel.setAttribute('aria-label', tx('הערות דובר', 'Speaker notes'));
    notesPanel.addEventListener('click', (event) => event.stopPropagation());
    notesPanel.addEventListener('focus', () => { notesPanel.style.outline = '2px solid #ffd27a'; notesPanel.style.outlineOffset = '-2px'; });
    notesPanel.addEventListener('blur', () => { notesPanel.style.outline = 'none'; });
    const notesWarning = tx('ההערות מוצגות על אותו מסך. אם המסך משותף, הקהל רואה אותן. N להסתרה.', 'Notes are shown on this same screen. If it is shared, the audience sees them. Press N to hide.');
    const notesMore = tx(' Tab ואז החצים לגלילה בהערות.', ' Press Tab, then the arrow keys, to scroll the notes.');
    function renderNotes() {
      const text = typeof slides[index].notes === 'string' ? slides[index].notes.trim() : '';
      notesPanel.hidden = !notesOn;
      const head = document.createElement('div');
      head.textContent = notesWarning;
      // The warning is interface text: it follows the interface language direction, not the deck language.
      head.dir = tx('rtl', 'ltr');
      Object.assign(head.style, { font: '13px system-ui, sans-serif', color: '#ffd27a', marginBottom: '6px' });
      const body = document.createElement('div');
      body.textContent = text || tx('אין הערות דובר לשקופית זו', 'No speaker notes for this slide');
      body.style.opacity = text ? '1' : '0.7';
      body.dir = 'auto';
      notesPanel.replaceChildren(head, body);
      notesPanel.scrollTop = 0;
      // The hint sits in the header, which is the first thing in the panel and is visible at scrollTop 0.
      if (notesOn && notesPanel.scrollHeight > notesPanel.clientHeight + 1) head.textContent = notesWarning + notesMore;
      if (!notesOn && document.activeElement === notesPanel) overlay.focus();
    }
    // Timer: hidden until T (same screen as the audience, so it is opt-in). Shift+T resets. Plain text, no network.
    let timerOn = false;
    let timerStart = performance.now();
    let timerInterval;
    const timerEl = document.createElement('span');
    timerEl.id = 'presentTimer';
    timerEl.hidden = true;
    timerEl.setAttribute('role', 'timer');
    timerEl.setAttribute('aria-label', tx('זמן הצגה שחלף בהפעלת הדפדפן הזו', 'Elapsed presenting time in this browser session'));
    Object.assign(timerEl.style, {
      padding: '4px 8px',
      borderRadius: '4px',
      background: '#202020',
      color: '#fff',
      font: '14px system-ui, sans-serif',
      fontVariantNumeric: 'tabular-nums',
    });
    // Visible, touch-sized controls so timer and fullscreen are not keyboard-only secrets. Clicks on them never navigate slides.
    const ctlBar = document.createElement('div');
    Object.assign(ctlBar.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' });
    // Bar and status share one column in normal flow, so a wrapped bar can never sit under the status line.
    const topStart = document.createElement('div');
    Object.assign(topStart.style, { position: 'absolute', top: '12px', insetInlineStart: '12px', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start', maxWidth: 'calc(100% - 100px)' });
    const ctls = [];
    function ctl(id, text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.textContent = text;
      Object.assign(b.style, { minHeight: '36px', padding: '6px 12px', border: '1px solid #aaa', borderRadius: '6px', background: '#202020', color: '#fff', cursor: 'pointer', font: '14px system-ui, sans-serif' });
      b.addEventListener('click', fn);
      ctls.push(b);
      return b;
    }
    const timerBtn = ctl('presentTimerBtn', tx('שעון (T)', 'Timer (T)'), () => toggleTimer());
    const fsBtn = ctl('presentFullscreenBtn', tx('מסך מלא (F)', 'Fullscreen (F)'), () => toggleFullscreen());
    const resetBtn = ctl('presentTimerReset', tx('אפס שעון', 'Reset timer'), () => resetTimer());
    resetBtn.hidden = true;
    timerBtn.setAttribute('aria-pressed', 'false');
    function toggleTimer() {
      timerOn = !timerOn;
      timerEl.hidden = !timerOn;
      resetBtn.hidden = !timerOn;
      timerBtn.setAttribute('aria-pressed', String(timerOn));
      paintTimer();
    }
    function resetTimer() {
      accumulatedMs = 0;
      timerStart = performance.now();
      paintTimer();
      say(tx('השעון אופס.', 'Timer reset.'));
    }
    ctlBar.append(timerBtn, fsBtn, timerEl, resetBtn);
    const elapsed = () => accumulatedMs + (performance.now() - timerStart);
    function paintTimer() {
      const total = Math.floor(elapsed() / 1000);
      const pad = (n) => String(n).padStart(2, '0');
      timerEl.textContent = pad(Math.floor(total / 3600)) + ':' + pad(Math.floor(total / 60) % 60) + ':' + pad(total % 60);
    }
    function bankTimer() {
      accumulatedMs = elapsed();
      timerStart = performance.now();
    }
    // Status line: honest fullscreen and offline messages. Polite live region, never steals focus.
    const statusEl = document.createElement('div');
    statusEl.id = 'presentStatus';
    statusEl.setAttribute('role', 'status');
    Object.assign(statusEl.style, {
      padding: '4px 8px',
      borderRadius: '4px',
      background: '#202020',
      color: '#ffd27a',
      font: '13px system-ui, sans-serif',
      pointerEvents: 'none',
    });
    statusEl.hidden = true;
    let statusTimer;
    function say(text, sticky) {
      clearTimeout(statusTimer);
      statusEl.textContent = text;
      statusEl.hidden = !text;
      if (text && !sticky) statusTimer = setTimeout(() => { statusEl.hidden = true; }, 4000);
    }
    const offlineText = () => tx('אין חיבור לרשת. השקופיות מציגות רק תוכן ששמור במצגת (טקסט ותמונות מוטמעות).', 'You are offline. Slides show only content saved in this deck (text and embedded images).');
    function onNetwork() {
      if (navigator.onLine === false) say(offlineText(), true);
      else say(tx('החיבור חזר.', 'Back online.'));
    }
    topStart.append(ctlBar, statusEl);
    // Keyboard help (H or ?). Hidden: not focusable, so the established Tab path is unchanged. Visible: focused, last Tab stop, keys scroll it.
    const helpPanel = document.createElement('div');
    helpPanel.id = 'presentHelp';
    helpPanel.hidden = true;
    Object.assign(helpPanel.style, {
      position: 'absolute', top: '56px', left: '50%', transform: 'translateX(-50%)',
      boxSizing: 'border-box', width: 'max-content', maxWidth: 'min(440px, calc(100% - 32px))', maxHeight: 'calc(100% - 108px)',
      overflowY: 'auto', padding: '14px 18px', borderRadius: '10px', background: '#141414', border: '1px solid #5a5a5a',
      color: '#fff', font: '15px/1.5 system-ui, sans-serif', whiteSpace: 'pre-line', overflowWrap: 'anywhere',
      pointerEvents: 'auto', zIndex: '5',
    });
    helpPanel.setAttribute('role', 'region');
    helpPanel.setAttribute('aria-label', tx('קיצורי מקלדת', 'Keyboard shortcuts'));
    helpPanel.textContent = tx(
      'קיצורי מקלדת\nחץ ימינה / למטה, PageDown, רווח: שקופית הבאה\nחץ שמאלה / למעלה, PageUp: שקופית קודמת\nHome / End: ראשונה או אחרונה\nספרות ואז Enter: מעבר לשקופית\nB או .: מסך שחור\nW או ,: מסך לבן\nN: הערות דובר\nS: זרקור (Shift+חצים: הזזה, [ ו-]: גודל)\nT: שעון (Shift+T: איפוס)\nF: מסך מלא\nTab: מעבר בין הפקדים\nH או ?: הצגה או הסתרה של העזרה\nEsc: סגירה',
      'Keyboard shortcuts\nRight / Down arrow, PageDown, Space: next slide\nLeft / Up arrow, PageUp: previous slide\nHome / End: first or last slide\nNumber then Enter: go to slide\nB or .: black screen\nW or ,: white screen\nN: speaker notes\nS: spotlight (Shift+arrows: move, [ and ]: size)\nT: timer (Shift+T: reset)\nF: fullscreen\nTab: move between controls\nH or ?: show or hide this help\nEsc: close'
    );
    helpPanel.addEventListener('click', (event) => event.stopPropagation());
    let helpReturn = null;
    helpPanel.tabIndex = -1;
    // Blank screen (B or . black, W or , white), the PowerPoint delivery keys. Covers the whole overlay,
    // any navigation clears it. Not focusable and click-through, so the Tab path and click-advance are unchanged.
    let blank = null;
    const blankEl = document.createElement('div');
    blankEl.setAttribute('data-blank-screen', '');
    blankEl.hidden = true;
    Object.assign(blankEl.style, { position: 'absolute', inset: '0', zIndex: '6', pointerEvents: 'none' });
    function setBlank(kind) {
      blank = kind;
      blankEl.hidden = !kind;
      if (kind) blankEl.style.background = kind === 'black' ? '#000' : '#fff';
      if (kind === 'black') say(tx('מסך שחור. B או . לחזרה להצגה.', 'Black screen. B or . to return.'));
      else if (kind === 'white') say(tx('מסך לבן. W או , לחזרה להצגה.', 'White screen. W or , to return.'));
    }
    // Spotlight (S, GM-23). A click-through dim layer painted above the stage with a transparent circle
    // that follows the pointer; Shift+Arrow moves it in steps from the keyboard. Off by default. Any slide
    // change and closing the presentation turn it off, and nothing is written to the deck, so it never
    // reaches PPTX, PDF or HTML export. Movement is instant, so reduced motion has no easing to drop.
    // The layer sits below the notes, help and controls (DOM order), so those views stay fully readable.
    // The buttons live in their own bottom strip, outside the top bar's pinned Tab cycle.
    const SPOT = window.PresentSpotlight;
    let spot = null; // {size: 's'|'m'|'l', x, y} in overlay px while on; null = off
    const spotEl = document.createElement('div');
    spotEl.setAttribute('data-spotlight', '');
    spotEl.hidden = true;
    Object.assign(spotEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    const spotCtls = [];
    function spotCtl(id, text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.textContent = text;
      Object.assign(b.style, { minHeight: '36px', padding: '6px 12px', border: '1px solid #aaa', borderRadius: '6px', background: '#202020', color: '#fff', cursor: 'pointer', font: '14px system-ui, sans-serif' });
      b.addEventListener('click', fn);
      spotCtls.push(b);
      return b;
    }
    const spotBtn = spotCtl('presentSpotlightBtn', tx('זרקור (S)', 'Spotlight (S)'), () => setSpot(spot ? null : 'm'));
    spotBtn.setAttribute('aria-pressed', 'false');
    const spotSizeBtns = [['s', tx('קטן', 'Small')], ['m', tx('בינוני', 'Medium')], ['l', tx('גדול', 'Large')]].map(([id, label]) => {
      const b = spotCtl('presentSpotlightSize' + id, label, () => { if (spot) setSpotSize(id); });
      b.dataset.size = id;
      b.hidden = true;
      b.setAttribute('aria-pressed', 'false');
      return b;
    });
    const spotBar = document.createElement('div');
    Object.assign(spotBar.style, { position: 'absolute', bottom: '12px', left: '50%', transform: 'translateX(-50%)', display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', maxWidth: 'calc(100% - 24px)' });
    spotBar.append(spotBtn, ...spotSizeBtns);
    function paintSpot() {
      if (!spot || !SPOT) { spotEl.hidden = true; return; }
      spotEl.hidden = false;
      const p = SPOT.clampCenter(spot.x, spot.y, overlay.clientWidth || 1, overlay.clientHeight || 1);
      spot.x = p.x;
      spot.y = p.y;
      spotEl.style.background = SPOT.gradient(p.x, p.y, SPOT.radius(spot.size), 0.72);
    }
    function setSpotSize(id) {
      if (!spot || !SPOT) return;
      spot.size = SPOT.size(id);
      for (const b of spotSizeBtns) b.setAttribute('aria-pressed', String(b.dataset.size === spot.size));
      say(tx('גודל הזרקור: ', 'Spotlight size: ') + { s: tx('קטן', 'Small'), m: tx('בינוני', 'Medium'), l: tx('גדול', 'Large') }[spot.size]);
      paintSpot();
    }
    function setSpot(size, quiet) {
      spot = size && SPOT ? { size: SPOT.size(size), x: (overlay.clientWidth || 1) / 2, y: (overlay.clientHeight || 1) / 2 } : null;
      spotBtn.setAttribute('aria-pressed', String(!!spot));
      for (const b of spotSizeBtns) {
        b.hidden = !spot;
        b.setAttribute('aria-pressed', String(!!spot && b.dataset.size === spot.size));
      }
      if (spot) {
        // No pointer position is known yet: center on the focused control. The overlay itself means screen center.
        const el = document.activeElement;
        if (el && el !== overlay && overlay.contains(el) && typeof el.getBoundingClientRect === 'function') {
          const r = el.getBoundingClientRect();
          const o = overlay.getBoundingClientRect();
          if (r.width || r.height) { spot.x = r.left - o.left + r.width / 2; spot.y = r.top - o.top + r.height / 2; }
        }
        if (!quiet) say(tx('הזרקור פועל. S לכיבוי, [ ו-] לגודל, Shift+חצים להזזה.', 'Spotlight on. S to turn off, [ and ] for size, Shift+arrows to move.'));
      } else if (!quiet) say(tx('הזרקור כבוי.', 'Spotlight off.'));
      layoutBottom(); // the strip grows or shrinks by a row when the size buttons show or hide
      paintSpot();
    }
    function moveSpot(dx, dy) {
      if (!spot || !SPOT) return;
      const p = SPOT.move(spot.x, spot.y, dx, dy, overlay.clientWidth || 1, overlay.clientHeight || 1);
      spot.x = p.x;
      spot.y = p.y;
      paintSpot();
    }
    function onSpotPointer(event) {
      if (!spot) return;
      const o = overlay.getBoundingClientRect();
      spot.x = event.clientX - o.left;
      spot.y = event.clientY - o.top;
      paintSpot();
    }
    overlay.append(stage, spotEl, spotBar, notesPanel, closeButton, counter, topStart, helpPanel, blankEl);

    function fit() {
      const scale = Math.min(overlay.clientWidth / width, overlay.clientHeight / height);
      stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
      // GM-23b: at narrow widths the bottom spotlight strip can wrap to several rows; lift the slide counter above it.
      layoutBottom();
      paintSpot(); // re-clamp the spotlight center to the new viewport
    }
    function layoutBottom() {
      const narrow = (overlay.clientWidth || 0) <= 700;
      counter.style.bottom = narrow ? (spotBar.offsetHeight + 20) + 'px' : '12px';
    }

    // Automatic advance (K84). The countdown starts only when nothing else is in control: no unrevealed click step, notes/help/blank closed,
    // not the last slide. It restarts from full on every user input. It waits for the slide's own entrances to finish first (none under
    // reduced motion). It never loops and never leaves the last slide.
    let advTimer = null;
    function settleMs(slide) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
      let max = 0;
      for (const o of effObjects(slide)) {
        const p = window.PresentEnter && window.PresentEnter.plan ? window.PresentEnter.plan(o) : null;
        if (p) max = Math.max(max, p.delayMs + p.durMs);
        const x = window.PresentEnter && window.PresentEnter.planExit ? window.PresentEnter.planExit(o) : null;
        if (x && x.start === 'auto') max = Math.max(max, x.delayMs + x.durMs);
      }
      return max;
    }
    function armAdvance() {
      clearTimeout(advTimer);
      advTimer = null;
      if (dismiss !== stop) return;
      const slide = slides[index];
      if (!slide || typeof slide.advanceMs !== 'number' || index >= slides.length - 1) return;
      if (blank || notesOn || !helpPanel.hidden) return;
      if (window.PresentEnter && window.PresentEnter.pending(stage) > 0) return;
      advTimer = setTimeout(() => { advTimer = null; if (dismiss === stop) navigate(index + 1); }, settleMs(slide) + slide.advanceMs);
    }
    function armSoon() { setTimeout(armAdvance, 0); }

    function render() {
      const slide = slides[index];
      stage.style.background = slide.background || '';
      if (window.PresentEnter) window.PresentEnter.cancel(stage);
      stage.replaceChildren(...effObjects(slide).map((object) => renderObject(object, false)));
      if (window.PresentEnter) window.PresentEnter.apply(stage, effObjects(slide), { reducedMotion: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) });
      stage.setAttribute('aria-label', tx(`שקופית ${index + 1} מתוך ${slides.length}`, `Slide ${index + 1} of ${slides.length}`));
      for (const el of stage.querySelectorAll('a, button, input, select, textarea, iframe, [tabindex], [contenteditable]')) {
        el.setAttribute('tabindex', '-1');
        el.removeAttribute('contenteditable');
      }
      clickTotal = window.PresentEnter && typeof window.PresentEnter.pending === 'function' ? window.PresentEnter.pending(stage) : 0;
      counterText();
      clearTimeout(fadeTimer);
      renderNotes();
      counter.style.opacity = '1';
      fadeTimer = setTimeout(() => {
        counter.style.opacity = '0';
      }, 1500);
      armAdvance();
    }

    let clickTotal = 0;
    function counterText() {
      const left = window.PresentEnter && typeof window.PresentEnter.pending === 'function' ? window.PresentEnter.pending(stage) : 0;
      counter.textContent = tx(
        `שקופית ${index + 1} מתוך ${slides.length}`,
        `Slide ${index + 1} of ${slides.length}`
      ) + (clickTotal ? tx(` · לחיצות: ${clickTotal - left} מתוך ${clickTotal}`, ` · Clicks: ${clickTotal - left} of ${clickTotal}`) : '') + (typeof slides[index].notes === 'string' && slides[index].notes.trim() ? tx(' · N: הערות', ' · N: notes') : '');
    }

    function navigate(nextIndex) {
      const next = clamp(nextIndex);
      if (next === index) return;
      if (blank) setBlank(null);
      if (spot) setSpot(null, true); // GM-23: the spotlight never persists across slides (quiet: the slide change announces itself)
      const previous = index;
      const prevObjects = effObjects(slides[previous]);
      index = next;
      render();
      const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      let morphed = 0;
      if (window.PresentEnter && typeof window.PresentEnter.morph === 'function') morphed = window.PresentEnter.morph(stage, prevObjects, effObjects(slides[index]), renderObject, { reducedMotion: reducedMotion });
      if (morphed && window.PresentEnter && typeof window.PresentEnter.pending === 'function') { clickTotal = window.PresentEnter.pending(stage); counterText(); }
      if (window.PresentEnter) window.PresentEnter.transition(stage, morphed ? 'none' : slides[index].transition, next < previous, overlay.dir === 'rtl', { reducedMotion: reducedMotion });
    }

    // A forward step first reveals the next click-start entrance on this slide; only when none is waiting does it change slide.
    function advanceEntrance() {
      const did = !!(window.PresentEnter && typeof window.PresentEnter.reveal === 'function' && window.PresentEnter.reveal(stage));
      if (did) {
        counterText();
        clearTimeout(fadeTimer);
        counter.style.opacity = '1';
        fadeTimer = setTimeout(() => { counter.style.opacity = '0'; }, 1500);
      }
      return did;
    }

    function onClick(event) {
      armSoon();
      if (closeButton.contains(event.target)) {
        stop();
        return;
      }
      if (ctlBar.contains(event.target)) return;
      if (spotBar.contains(event.target)) return; // GM-23: spotlight controls never navigate slides
      // K153/K157: a click on a link (text run, shape or picture) does not advance the slide. https opens in a new tab without an opener; '#slide:N' goes to that slide like a normal slide change (a hidden or missing target does nothing).
      // The slide layer takes no pointer events, so the link is found by the click point against each link's own line boxes.
      let linked = event.target && event.target.closest ? event.target.closest('[data-link]') : null;
      if (!linked) {
        for (const candidate of [...overlay.querySelectorAll('[data-link]')].reverse()) {
          if ([...candidate.getClientRects()].some((r) => event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom)) { linked = candidate; break; }
        }
      }
      if (linked && overlay.contains(linked)) {
        const href = linked.getAttribute('data-link') || '';
        if (/^https:\/\//i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
        else { const m = /^#slide:([1-9][0-9]{0,3})$/.exec(href); const t = m && typeof linkTarget === 'function' ? linkTarget(Number(m[1])) : -1; if (t >= 0) navigate(t); }
        return;
      }
      const bounds = overlay.getBoundingClientRect();
      const backward = event.clientX - bounds.left < bounds.width / 3;
      if (!backward && advanceEntrance()) return;
      navigate(index + (backward ? -1 : 1));
    }

    function onKeyDown(event) {
      armSoon();
      event.stopImmediatePropagation();
      event.preventDefault();
      // Notes focused (Tab to reach them): the keys scroll the notes and slide navigation is paused. Tab, N and Esc keep working.
      if (document.activeElement === notesPanel && notesOn) {
        const page = Math.round(Math.max(40, notesPanel.clientHeight * 0.85));  // integer page step: fractional scrollBy rounds each way on integer-scrollTop displays and a PageDown/PageUp round-trip sticks 1px from the top
        const scroll = { ArrowDown: () => notesPanel.scrollBy(0, 40), ArrowUp: () => notesPanel.scrollBy(0, -40), PageDown: () => notesPanel.scrollBy(0, page), PageUp: () => notesPanel.scrollBy(0, -page), ' ': () => notesPanel.scrollBy(0, page), Home: () => { notesPanel.scrollTop = 0; }, End: () => { notesPanel.scrollTop = notesPanel.scrollHeight; } }[event.key];
        if (scroll) { scroll(); return; }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return;  // slide navigation is paused while the notes have focus
      }
      // Help focused: the keys scroll the help and slide navigation is paused. Tab, H, ? and Esc keep working.
      if (document.activeElement === helpPanel && !helpPanel.hidden) {
        const hp = Math.round(Math.max(40, helpPanel.clientHeight * 0.85));  // integer page step, same round-trip reason as the notes panel above
        const hs = { ArrowDown: () => helpPanel.scrollBy(0, 40), ArrowUp: () => helpPanel.scrollBy(0, -40), PageDown: () => helpPanel.scrollBy(0, hp), PageUp: () => helpPanel.scrollBy(0, -hp), ' ': () => helpPanel.scrollBy(0, hp), Home: () => { helpPanel.scrollTop = 0; }, End: () => { helpPanel.scrollTop = helpPanel.scrollHeight; } }[event.key];
        if (hs) { hs(); return; }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return;
      }
      if ((ctls.includes(document.activeElement) || spotCtls.includes(document.activeElement)) && (event.key === 'Enter' || event.key === ' ')) {
        document.activeElement.click();
        return;
      }
      if (!/^[0-9]$/.test(event.key) && event.key !== 'Enter') numBuf = '';
      // GM-23: with the spotlight on, Shift+Arrow moves it in steps and never changes the slide. Plain arrows keep navigating.
      if (spot && event.shiftKey && SPOT) {
        const step = { ArrowRight: [SPOT.STEP, 0], ArrowLeft: [-SPOT.STEP, 0], ArrowDown: [0, SPOT.STEP], ArrowUp: [0, -SPOT.STEP] }[event.key];
        if (step) { moveSpot(step[0], step[1]); return; }
      }
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
          if (!advanceEntrance()) navigate(index + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          navigate(index - 1);
          break;
        case 'Home':
          navigate(0);
          break;
        case 'End':
          navigate(lastIndex);
          break;
        case 't':
        case 'T':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          if (event.shiftKey) {
            resetTimer();
            break;
          }
          toggleTimer();
          break;
        case 'h':
        case 'H':
        case '?':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          if (helpPanel.hidden) {
            helpReturn = document.activeElement && overlay.contains(document.activeElement) && document.activeElement !== helpPanel ? document.activeElement : overlay;
            helpPanel.hidden = false;
            helpPanel.tabIndex = 0;  // visible help is a Tab stop (last in the trap) and takes focus so its keys scroll it
            helpPanel.focus();
          } else {
            helpPanel.hidden = true;
            helpPanel.tabIndex = -1;
            (helpReturn && helpReturn.isConnected && !helpReturn.hidden ? helpReturn : overlay).focus();
            helpReturn = null;
          }
          break;
        case 'f':
        case 'F':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          toggleFullscreen();
          break;
        case 'n':
        case 'N':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          if (notesOn && document.activeElement === notesPanel) overlay.focus();  // hiding the notes while they have focus hands focus back to the presentation
          notesOn = !notesOn;
          // Re-register while the panel is on screen so the browser attaches the handler to the visible layout.
                    renderNotes();
          break;
        case 'Tab':
          {
            const bar = ctls.filter((b) => !b.hidden);
            // Timer and fullscreen buttons come after Close so the established Tab path (overlay, notes, Close) is unchanged.
            const helpStop = helpPanel.hidden ? [] : [helpPanel];
            const order = notesOn ? [overlay, notesPanel, closeButton, ...bar, ...helpStop] : [overlay, closeButton, ...bar, ...helpStop];
            const at = order.indexOf(document.activeElement);
            order[(event.shiftKey ? (at <= 0 ? order.length : at) - 1 : (at + 1) % order.length)].focus();
          }
          break;
        case 's':
        case 'S':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          setSpot(spot ? null : 'm');
          break;
        case '[':
          if (spot && SPOT) setSpotSize(SPOT.nextSize(spot.size, -1));
          break;
        case ']':
          if (spot && SPOT) setSpotSize(SPOT.nextSize(spot.size, 1));
          break;
        case 'Enter':
          if (numBuf) { const target = clamp(parseInt(numBuf, 10) - 1); numBuf = ''; navigate(target); }
          else if (document.activeElement === closeButton) stop();
          else if (document.activeElement === overlay) { if (!advanceEntrance()) navigate(index + 1); }
          break;
        case 'b':
        case 'B':
        case '.':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          setBlank(blank === 'black' ? null : 'black');
          break;
        case 'w':
        case 'W':
        case ',':
          if (event.ctrlKey || event.metaKey || event.altKey) break;
          setBlank(blank === 'white' ? null : 'white');
          break;
        default:
          if (!event.ctrlKey && !event.metaKey && !event.altKey && /^[0-9]$/.test(event.key)) numBuf = (numBuf + event.key).slice(0, 3);
          break;
        case 'Escape':
          // GM-23: with the spotlight on, the first Escape only turns it off; the next Escape closes the presentation.
          if (spot) { setSpot(null); break; }
          stop();
          break;
      }
    }

    function makeSiblingsInert() {
      for (const sibling of document.body.children) {
        if (sibling === overlay || priorInert.has(sibling)) continue;
        priorInert.set(sibling, sibling.getAttribute('inert'));
        sibling.setAttribute('inert', '');
      }
    }

    const observer = new MutationObserver(makeSiblingsInert);

    function toggleFullscreen() {
      if (document.fullscreenElement === overlay) {
        keepOpenOnFullscreenExit = true;
        say(tx('יצאת ממסך מלא. ההצגה נמשכת בחלון. F לחזרה למסך מלא.', 'Left fullscreen. Still presenting in the window. Press F for fullscreen.'));
        Promise.resolve(document.exitFullscreen?.()).catch(() => { keepOpenOnFullscreenExit = false; });
        return;
      }
      requestOwnedFullscreen();
    }

    function requestOwnedFullscreen() {
      if (!overlay.requestFullscreen || document.fullscreenEnabled === false) {
        say(tx('מסך מלא לא זמין בדפדפן הזה. ההצגה נמשכת בחלון.', 'Fullscreen is not available in this browser. Presenting in the window.'));
        return;
      }
      try {
        Promise.resolve(overlay.requestFullscreen()).then(() => {
          // A late success after this presentation closed must not leave a stale overlay fullscreen. exitOwnedFullscreen only exits when THIS overlay is the fullscreen element, so a newer presentation is never touched.
          if (dismiss !== stop) exitOwnedFullscreen();
        }).catch(() => {
          if (dismiss === stop) say(tx('הדפדפן לא אישר מסך מלא. ההצגה נמשכת בחלון. F לניסיון נוסף.', 'The browser did not allow fullscreen. Presenting in the window. Press F to try again.'));
        });
      } catch {
        say(tx('מסך מלא לא זמין. ההצגה נמשכת בחלון.', 'Fullscreen is not available. Presenting in the window.'));
      }
    }

    function exitOwnedFullscreen() {
      if (document.fullscreenElement === overlay) {
        document.exitFullscreen?.()?.catch(() => {});
      }
    }

    function onFullscreenChange() {
      if (document.fullscreenElement === overlay) {
        wasFullscreen = true;
        fit();
      } else if (wasFullscreen) {
        // F leaves fullscreen but keeps presenting. Esc in fullscreen is the browser's own exit and ends the presentation.
        if (keepOpenOnFullscreenExit) {
          keepOpenOnFullscreenExit = false;
          wasFullscreen = false;
          fit();
        } else stop();
      }
    }

    function stop() {
      if (dismiss !== stop) return;
      dismiss = null;
      bankTimer();
      clearInterval(timerInterval);
      window.removeEventListener('offline', onNetwork);
      window.removeEventListener('online', onNetwork);
      observer.disconnect();
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('resize', fit);
      overlay.removeEventListener('click', onClick);
      overlay.removeEventListener('pointermove', onSpotPointer);
      clearTimeout(fadeTimer);
      clearTimeout(advTimer);
      if (window.PresentEnter) window.PresentEnter.cancel(stage);
      exitOwnedFullscreen();
      overlay.remove();
      try { onExit?.({ index }); } catch {}
      for (const [sibling, inert] of priorInert) {
        if (inert === null) sibling.removeAttribute('inert');
        else sibling.setAttribute('inert', inert);
      }
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    }

    render();
    dismiss = stop;
    armAdvance(); // render() ran before dismiss was set, so arm the first slide here
    document.body.append(overlay);
    makeSiblingsInert();
    observer.observe(document.body, { childList: true });
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('resize', fit);
    overlay.addEventListener('click', onClick);
    overlay.addEventListener('pointermove', onSpotPointer);
    fit();
    overlay.focus({ preventScroll: true });

    timerInterval = setInterval(() => { if (timerOn) paintTimer(); }, 500);
    window.addEventListener('offline', onNetwork);
    window.addEventListener('online', onNetwork);
    if (navigator.onLine === false) say(offlineText(), true);
    try {
      if (overlay.requestFullscreen) {
        Promise.resolve(overlay.requestFullscreen()).then(() => {
          if (dismiss !== stop) exitOwnedFullscreen();
        }).catch(() => {
          say(tx('הדפדפן לא אישר מסך מלא. ההצגה נמשכת בחלון. F לניסיון נוסף.', 'The browser did not allow fullscreen. Presenting in the window. Press F to try again.'));
        });
      } else requestOwnedFullscreen();
    } catch {
      requestOwnedFullscreen();
    }
  }

  window.AIStudioPresent = { open, close, isOpen };
})();
