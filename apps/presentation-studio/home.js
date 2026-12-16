(function () {
  'use strict';
  const H = window.HomeModel; const $ = id => document.getElementById(id);
  const state = { lang: 'he', view: 'home', type: 'all', plat: 'all', fails: 0, lockUntil: 0, signedIn: false, timers: [] };
  try { const l = localStorage.getItem('ai-studio-home-lang'); if (l === 'he' || l === 'en') state.lang = l; } catch (e) {}
  const tx = k => H.t(state.lang, k);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const VIEWS = { invite: 'vInvite', signin: 'vSignin', onb: 'vOnb', home: 'vHome' };
  function clearTimers() { state.timers.forEach(clearTimeout); state.timers = []; }
  function later(fn, ms) { state.timers.push(setTimeout(fn, ms)); }

  function applyLang() {
    const d = document.documentElement; d.lang = state.lang; d.dir = H.LANGS[state.lang].dir;
    try { localStorage.setItem('ai-studio-home-lang', state.lang); } catch (e) {}
    $('lHe').setAttribute('aria-pressed', String(state.lang === 'he')); $('lEn').setAttribute('aria-pressed', String(state.lang === 'en'));
    const set = (id, k) => { $(id).textContent = tx(k); };
    ['nHome:home', 'nGallery:gallery', 'nBrowse:browse', 'dHome:home', 'dGallery:gallery', 'dTools:browse', 'dTitle:menu', 'banner:mockBadge', 'dNote:assumed',
     'iTitle:inviteTitle', 'iText:inviteText', 'iGo:inviteContinue', 'iMock:mockNote', 'sTitle:signinTitle', 'sUserL:user', 'sPassL:pass', 'sCapL:captcha', 'sMock:mockNote',
     'oTitle:onbTitle', 'o1:onb1', 'o2:onb2', 'o3:onb3', 'oEnter:enter', 'oSkip:skip', 'hTitle:heroTitle', 'hText:heroText', 'hStart:start', 'tTitle:toolsTitle', 'tNote:assumed',
     'gTitle:galleryTitle', 'gNote:galleryNote', 'fTypeL:filterType', 'fPlatL:filterPlatform', 'gEmpty:empty', 'skip:home'].forEach(p => { const [a, b] = p.split(':'); set(a, b); });
    splitTitle(); $('skip').textContent = state.lang === 'he' ? 'דילוג לתוכן' : 'Skip to content';
    $('burger').setAttribute('aria-label', tx('menu')); $('dClose').setAttribute('aria-label', tx('close'));
    $('sBtn').textContent = $('sStep2').hidden ? tx('signin') : tx('verify'); $('tText').textContent = tx('twofaText'); $('sTitle').textContent = $('sStep2').hidden ? tx('signinTitle') : tx('twofaTitle');
    document.title = tx('brand') + ' | ' + tx('home');
    renderTools(); renderFilters(); renderGallery(); if (state.view === 'invite') renderInviteStatus();
  }

  let io = null;
  function revealSoon(n) { if (io) io.observe(n); else n.classList.add('in'); }
  function initReveal() {
    document.documentElement.classList.add('js');
    if (!('IntersectionObserver' in window)) { document.querySelectorAll('.rv').forEach(n => n.classList.add('in')); return; }
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    document.querySelectorAll('.rv').forEach(n => { if (!n.classList.contains('in')) io.observe(n); });
  }
  window.addEventListener('scroll', () => $('hdr').classList.toggle('scrolled', window.scrollY > 8), { passive: true });
  function splitTitle() {
    const h = $('hTitle'); const words = tx('heroTitle').split(' '); h.replaceChildren();
    words.forEach((w, i) => { const s = el('span', 'w', w); s.style.setProperty('--i', String(i)); h.append(s, document.createTextNode(' ')); });
  }
  function renderTools() {
    const g = $('tGrid'); g.replaceChildren();
    for (const p of H.PLATFORMS) {
      const [name, desc] = H.T[state.lang]['p_' + p.id] || H.T.he['p_' + p.id];
      const b = el('button', 'tile'); b.type = 'button'; b.style.setProperty('--hue', String(p.hue)); b.disabled = !p.ready; b.dataset.platform = p.id;
      b.append(el('span', 'ic', p.icon), el('b', null, name), el('small', null, desc), el('span', 'tag', p.ready ? tx('open') + ' ›' : tx('comingSoon')));
      if (p.ready) b.addEventListener('click', () => { window.location.assign(p.href); });
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
      b.classList.add('rv'); b.style.setProperty('--d', (H.PLATFORMS.indexOf(p) * 90) + 'ms'); g.append(b); revealSoon(b);
    }
  }
  function pills(host, items, cur, onPick) {
    host.replaceChildren();
    for (const [val, label] of items) { const b = el('button', 'pill', label); b.type = 'button'; b.setAttribute('aria-pressed', String(val === cur)); b.addEventListener('click', () => onPick(val)); host.append(b); }
  }
  function renderFilters() {
    pills($('fType'), H.TYPES.map(v => [v, v === 'all' ? tx('all') : tx('type_' + v)]), state.type, v => { state.type = v; renderFilters(); renderGallery(); });
    pills($('fPlat'), [['all', tx('all')]].concat(H.PLATFORMS.map(p => [p.id, (H.T[state.lang]['p_' + p.id])[0]])), state.plat, v => { state.plat = v; renderFilters(); renderGallery(); });
  }
  function renderGallery() {
    const g = $('gGrid'); g.replaceChildren(); const items = H.filterGallery(H.GALLERY, state.type, state.plat);
    $('gEmpty').hidden = items.length > 0;
    items.forEach((it, i) => {
      const p = H.PLATFORMS.find(x => x.id === it.platform); const c = el('article', 'gi'); c.style.setProperty('--hue', String(p.hue)); c.style.animationDelay = (i * 50) + 'ms';
      const th = el('div', 'thumb', tx('type_' + it.type)); const m = el('div', 'm'); m.append(el('b', null, it.title[state.lang]), el('small', null, (H.T[state.lang]['p_' + it.platform])[0] + ' · ' + it.when[state.lang]));
      c.append(th, m); g.append(c);
    });
  }

  function show(view) {
    clearTimers(); state.view = view;
    for (const [k, id] of Object.entries(VIEWS)) $(id).hidden = k !== view;
    const signed = view === 'home'; $('hdrNav').style.display = signed ? '' : 'none'; $('burger').style.display = signed ? '' : 'none';
    if (view !== 'home') closeDrawer();
    $('main').focus({ preventScroll: true }); window.scrollTo(0, 0);
  }
  function go(where) {
    closeDrawer();
    if (state.view !== 'home') return;
    const t = where === 'tools' ? 'secTools' : where === 'gallery' ? 'secGallery' : null;
    if (t) $(t).scrollIntoView({ behavior: 'smooth', block: 'start' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function openDrawer() { const d = $('drawer'); d.inert = false; d.setAttribute('aria-hidden', 'false'); d.classList.add('open'); $('scrim').hidden = false; requestAnimationFrame(() => $('scrim').classList.add('show')); $('burger').setAttribute('aria-expanded', 'true'); $('dHome').focus(); }
  function closeDrawer() { const d = $('drawer'); if (!d.classList.contains('open')) return; d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); d.inert = true; $('scrim').classList.remove('show'); setTimeout(() => { $('scrim').hidden = true; }, 250); $('burger').setAttribute('aria-expanded', 'false'); $('burger').focus(); }

  function renderInviteStatus() {
    const code = H.codeFromLocation(location.pathname, location.hash); const ok = H.inviteCodeOk(code); const s = $('iStatus');
    $('iCode').textContent = ok ? code : '····-····'; $('iCode').hidden = !ok;
    if (state.inviteChecking) { s.className = 'status'; s.textContent = tx('inviteCheck') + '…'; return; }
    s.className = 'status ' + (ok ? 'ok' : 'bad'); s.textContent = ok ? '✓ ' + tx('inviteOk') : tx('inviteBad'); $('iGo').hidden = !ok;
  }
  function startInvite() {
    show('invite'); $('iGo').hidden = true; state.inviteChecking = true; renderInviteStatus();
    later(() => { state.inviteChecking = false; renderInviteStatus(); }, 900);
  }
  function startSignin() { show('signin'); $('sStep1').hidden = false; $('sStep2').hidden = true; $('sErr').textContent = ''; applyLang(); $('sUser').focus(); }
  function startOnb() {
    show('onb'); const lis = $('oSteps').children; for (const li of lis) li.classList.remove('on'); $('oBar').style.width = '0'; $('oEnter').hidden = true;
    [0, 1, 2].forEach(i => later(() => { lis[i].classList.add('on'); $('oBar').style.width = Math.round((i + 1) / 3 * 100) + '%'; if (i === 2) { $('oEnter').hidden = false; $('oEnter').focus(); } }, 500 + i * 700));
  }
  function submit(ev) {
    ev.preventDefault(); const err = $('sErr'); err.textContent = '';
    const now = Date.now(); if (now < state.lockUntil) { err.textContent = (state.lang === 'he' ? 'יותר מדי ניסיונות, נסו שוב בעוד ' : 'Too many tries, try again in ') + Math.ceil((state.lockUntil - now) / 1000) + (state.lang === 'he' ? ' שנ׳' : ' s'); return; }
    if ($('sStep2').hidden) {
      if (!H.signinCheck({ user: $('sUser').value, pass: $('sPass').value, captcha: $('sCap').checked })) { fail(); err.textContent = tx('needAll'); return; }
      $('sPass').value = ''; $('sStep1').hidden = true; $('sStep2').hidden = false; $('sTitle').textContent = tx('twofaTitle'); $('sBtn').textContent = tx('verify'); $('tCode').focus(); return;
    }
    if (!H.twofaOk($('tCode').value)) { fail(); err.textContent = tx('twofaBad'); return; }
    $('tCode').value = ''; state.fails = 0; startOnb();
  }
  function fail() { state.fails++; if (state.fails >= 5) { state.lockUntil = Date.now() + 15000; state.fails = 0; } }

  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  $('burger').addEventListener('click', openDrawer); $('dClose').addEventListener('click', closeDrawer); $('scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  $('lHe').addEventListener('click', () => { state.lang = 'he'; applyLang(); }); $('lEn').addEventListener('click', () => { state.lang = 'en'; applyLang(); });
  $('iGo').addEventListener('click', startSignin); $('sForm').addEventListener('submit', submit); $('oEnter').addEventListener('click', () => { show('home'); }); $('oSkip').addEventListener('click', () => { show('home'); });
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => document.querySelectorAll('.nav-btn').forEach(x => x.classList.toggle('on', x === b && !b.classList.contains('primary')))));
  // Soft follower: one glow element glides to the hovered or focused control. Event driven, no animation loop.
  const FOLLOW_SEL = 'button:not(:disabled), a.brand, .check, .link';
  const fol = $('follow'); let folTarget = null, folHide = 0, touchUntil = 0;
  const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function followTo(t) {
    if (reduce.matches || !t) return; const r = t.getBoundingClientRect(); if (!r.width || !r.height) return;
    const first = !fol.classList.contains('on'); fol.classList.toggle('snap', first);
    const sx = Math.max(0.6, (r.width + 56) / 140), sy = Math.max(0.6, (r.height + 56) / 140);
    fol.style.transform = 'translate3d(' + (r.left + r.width / 2 - 70) + 'px,' + (r.top + r.height / 2 - 70) + 'px,0) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
    if (first) { void fol.offsetWidth; fol.classList.remove('snap'); } fol.classList.add('on'); folTarget = t; clearTimeout(folHide);
  }
  function followHide(delay) { clearTimeout(folHide); folHide = setTimeout(() => { fol.classList.remove('on'); folTarget = null; }, delay || 0); }
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const t = e.target.closest ? e.target.closest(FOLLOW_SEL) : null; if (t) followTo(t); else followHide(120); });
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; const t = e.target.closest(FOLLOW_SEL); if (t) { followTo(t); followHide(650); touchUntil = Date.now() + 700; } });
  document.addEventListener('focusin', e => { const t = e.target; if (t.matches && t.matches(FOLLOW_SEL + ', input') && t.matches(':focus-visible')) followTo(t.closest('.check') || t); });
  document.addEventListener('focusout', () => { if (Date.now() > touchUntil) followHide(150); });
  document.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') followHide(0); });
  window.addEventListener('scroll', () => { if (folTarget) followHide(0); }, { passive: true });
  initReveal(); applyLang();
  document.querySelectorAll('.rv').forEach(n => { if (io) io.observe(n); });
  if (H.codeFromLocation(location.pathname, location.hash) !== null || /^\/invite\//.test(location.pathname) || /^#\/invite\//.test(location.hash)) startInvite(); else show('home');
  window.addEventListener('hashchange', () => { if (/^#\/invite\//.test(location.hash)) location.reload(); });
})();
