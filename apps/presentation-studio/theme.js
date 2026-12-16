(function () {
  'use strict';
  var KEY = 'ai-studio-theme', root = document.documentElement;
  function read() { try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } }
  function apply(mode) { root.setAttribute('data-theme', mode); }
  apply(read());
  function label() { return (root.lang || 'he').slice(0, 2) === 'he' ? 'מצב בהיר' : 'Light mode'; }
  function mount() {
    var host = document.querySelector('.top-actions') || document.getElementById('hdr');
    if (!host || document.getElementById('themeToggle')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'themeToggle'; b.className = 'theme-toggle';
    function paint() {
      var m = root.getAttribute('data-theme');
      b.textContent = '\u2600';
      b.setAttribute('aria-label', label()); b.title = label();
      b.setAttribute('aria-pressed', String(m === 'light'));
    }
    b.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.classList.add('theme-anim');
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
      paint();
      setTimeout(function () { root.classList.remove('theme-anim'); }, 320);
    });
    var lang = host.querySelector('.lang, #langBtn');
    if (lang && lang.nextSibling) host.insertBefore(b, lang.nextSibling); else host.appendChild(b);
    paint();
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['lang'] });
    window.addEventListener('storage', function (e) { if (e.key === KEY) { apply(read()); paint(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // K184: html[data-entered="1"] is set once the pane entrance animation (sd-up) is over. Event driven, no timers: it is
  // set at once in the light theme and under reduced motion (no animation runs); in the dark theme it waits for the
  // sd-up animations to start (the shell is shown after load) and then to end. Measured positions are stable from then on.
  function markEntered() { root.setAttribute('data-entered', '1'); }
  function noEntrance() {
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    return reduced || root.getAttribute('data-theme') !== 'dark';
  }
  function entranceRunning() {
    return document.getAnimations ? document.getAnimations().some(function (a) { return a.animationName === 'sd-up'; }) : false;
  }
  function watchEntrance() {
    if (noEntrance()) { markEntered(); return; }
    var started = false;
    function check(e) {
      if (!e || e.animationName !== 'sd-up') return;
      if (e.type === 'animationstart') { started = true; return; }
      if (started && !entranceRunning()) { markEntered(); document.removeEventListener('animationend', check, true); document.removeEventListener('animationcancel', check, true); document.removeEventListener('animationstart', check, true); }
    }
    document.addEventListener('animationstart', check, true);
    document.addEventListener('animationend', check, true);
    document.addEventListener('animationcancel', check, true);
    if (entranceRunning()) started = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchEntrance); else watchEntrance();
})();
