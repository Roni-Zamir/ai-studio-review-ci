(function () {
  'use strict';
  const NS = (window.AIStudioAiAssist = window.AIStudioAiAssist || {});
  const holder = () => (NS._holder = NS._holder || NS.model.createKeyHolder());
  try { NS.model.purgeLegacyKey(window.sessionStorage); } catch {}

  // Resolves true when this page can offer Ask AI: the local relay answers, or (hosted) the page carries the explicit direct-mode switch.
  // Direct mode is OFF unless <meta name="ai-studio-ai-direct" content="1"> is present, and the hosting CSP must list the provider hosts.
  NS.available = async function () {
    try { const r = await fetch('/api/v1/ai/status', { cache: 'no-store', credentials: 'omit' }); if (r.ok) { const d = await r.json(); if (d && d.available === true) { NS._mode = 'relay'; return true; } } } catch {}
    if (document.querySelector('meta[name="ai-studio-ai-direct"][content="1"]')) { NS._mode = 'direct'; return true; }
    NS._mode = null; return false;
  };

  // Opens the Ask AI dialog inside the app's own modal. The reply is never applied: it is handed to onReply(jsonText) which opens the normal import review.
  NS.open = function ({ openModal, tx, getDoc, system, onReply, toast }) {
    const M = NS.model;
    const direct = NS._mode === 'direct';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(M.SETTINGS_KEY) || '{}') || {}; } catch {}
    openModal(tx('שאל AI (המפתח שלך)', 'Ask AI (your own key)'),
      tx('הבקשה נשלחת רק כשתלחץ "שלח", לספק שבחרת, עם המפתח שלך. התשובה לא מוחלת לבד: היא נפתחת בסקירת הייבוא הרגילה כפרויקט חדש.', 'Your request is sent only when you press Send, to the provider you choose, with your own key. The reply is never applied by itself: it opens in the normal import review as a new project.'),
      (slot, close) => {
        const el = (tag, props = {}, text) => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
        const field = (label, node) => { const w = el('label', { className: 'ai-field' }); w.style.cssText = 'display:block;margin:8px 0'; w.append(el('span', {}, label), node); node.style.cssText += ';display:block;width:100%;box-sizing:border-box;margin-top:4px'; return w; };
        const base = direct ? el('select', { id: 'aiBase', dir: 'ltr' }) : el('input', { id: 'aiBase', dir: 'ltr', type: 'url', placeholder: 'https://api.example.com/v1', value: saved.baseUrl || '', autocomplete: 'off', spellcheck: false });
        if (direct) { for (const p of M.DIRECT_PROVIDERS) base.append(el('option', { value: p.base }, p.label + ' (' + new URL(p.base).host + ')')); base.value = (M.directProvider(saved.baseUrl) || M.DIRECT_PROVIDERS[0]).base; }
        const model = el('input', { id: 'aiModel', dir: 'ltr', type: 'text', placeholder: 'model-name', value: saved.model || '', autocomplete: 'off', spellcheck: false });
        const preset = direct ? el('select', { id: 'aiFreePreset', dir: 'ltr' }) : null;
        if (preset) { preset.append(el('option', { value: '' }, tx('בחירה ידנית של מודל', 'Choose the model myself'))); for (const f of M.FREE_MODELS) preset.append(el('option', { value: f.id }, f.label)); }
        const freeNote = el('p', { id: 'aiFreeNote', role: 'note' }); freeNote.style.cssText = 'margin:8px 0;font-size:.92em'; freeNote.hidden = true;
        const key = el('input', { id: 'aiKey', dir: 'ltr', type: 'password', autocomplete: 'off', spellcheck: false });
        const request = el('textarea', { id: 'aiRequest', rows: 4, maxLength: M.LIMITS.promptChars, placeholder: tx('מה תרצה שה־AI ייצור או ישנה?', 'What should the AI create or change?') });
        const incl = el('input', { id: 'aiIncludeDeck', type: 'checkbox' }); incl.checked = false;
        const consent = el('input', { id: 'aiConsent', type: 'checkbox' }); consent.checked = false;
        const facts = el('p', { id: 'aiFacts' }); facts.style.cssText = 'margin:8px 0;font-weight:600';
        const status = el('p', { id: 'aiStatus', role: 'status' }); status.style.cssText = 'margin:8px 0;min-height:1.2em';
        const send = el('button', { id: 'aiSend', className: 'modal-primary' }, tx('שלח', 'Send'));
        const cancel = el('button', { id: 'aiCancel', className: 'modal-secondary' }, tx('סגור', 'Close'));
        const note = el('small', {}, tx('המפתח נשמר בזיכרון בלבד בזמן שהחלון פתוח, נמחק אחרי כל שליחה ובסגירה, ואינו נשמר בדפדפן, במצגת, בגיבוי או בייצוא.', 'The key is held in memory only while this window is open and is dropped after each send and on close. It is not saved in the browser, the deck, backups or exports. Your browser or password manager may still offer to save it.'));
        const inc = el('label', {}); inc.append(incl, el('span', {}, ' ' + tx('כלול את המצגת הנוכחית (בלי תמונות ובלי הערות)', 'Include the current deck (without images or comments)')));
        const con = el('label', {}); con.append(consent, el('span', {}, ' ' + tx('אני מבין שהתוכן שמופיע למעלה יוצא מהדפדפן לספק החיצוני', 'I understand the content listed above leaves my browser for the external provider')));
        slot.append(field(direct ? tx('ספק', 'Provider') : tx('כתובת ספק (https)', 'Provider address (https)'), base), (preset ? field(tx('מודל חינמי', 'Free model'), preset) : document.createDocumentFragment()), field(tx('מודל', 'Model'), model), freeNote, field(tx('מפתח API', 'API key'), key), field(tx('בקשה', 'Request'), request), inc, facts, con, status, note);
        const row = el('div', { className: 'modal-actions' }); row.append(send, cancel); slot.append(row);
        let inFlight = false, aborter = null, closed = false;
        // The modal X, backdrop click, Escape or another modal removes this window without calling cancel: watch for it and abort + drop the key.
        const gone = () => { if (closed) return; closed = true; if (aborter) aborter.abort(); holder().clear(); try { key.value = ''; } catch {} if (watcher) watcher.disconnect(); };
        const watcher = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (!slot.isConnected) gone(); }) : null;
        if (watcher) { const root = document.getElementById('modalRoot') || document.body; watcher.observe(root, { childList: true, subtree: true }); }
        const refresh = () => {
          freeNote.hidden = !M.isFreeModel(model.value);
          freeNote.textContent = M.isFreeModel(model.value) ? tx('מודל חינמי: נקודת קצה חינמית עשויה לשמור את הבקשות ולהשתמש בהן לשיפור המוצר של הספק (בספק NVIDIA הדבר מתועד). אל תשלחו מידע רגיש או אישי, ואל תכללו את המצגת אם יש בה כזה. ייתכנו מגבלות קצב. עדיין נדרש מפתח OpenRouter (יצירתו חינם).', 'Free model: a free endpoint may keep your prompts and use them to improve the provider\'s products (documented for NVIDIA). Do not send sensitive or personal data, and leave the deck out if it holds any. Rate limits may apply. You still need an OpenRouter API key (free to create).') : '';
          consent.checked = false; // any change to what is sent or to whom needs a fresh yes
          const b = M.parseBase(base.value);
          const built = M.buildSend({ system, request: request.value || 'x', doc: getDoc(), includeDeck: incl.checked });
          if (!b) { facts.textContent = tx('הכנס כתובת https תקינה של ספק.', 'Enter a valid https provider address.'); return; }
          const f = M.consentFacts({ host: b.host, model: model.value.trim() || '?', built: built.ok ? built : null });
          facts.textContent = tx('יישלחו אל ' + f.host + ' (מודל ' + f.model + '): הטקסט שכתבת' + (f.deck ? ' ובנוסף המצגת הנוכחית (' + f.slides + ' שקופיות, כ־' + f.kb + 'KB' + (f.imagesLeftOut ? ', ' + f.imagesLeftOut + ' תמונות לא נשלחות' : '') + '; הערות דובר ותיאורי תמונות לא נשלחים)' : ' בלבד, בלי המצגת') + ', וכן ההוראות הקבועות של האפליקציה (' + f.systemChars + ' תווים, אותו טקסט של "העתק פרומפט").',
            'Sent to ' + f.host + ' (model ' + f.model + '): the text you wrote' + (f.deck ? ' plus the current deck (' + f.slides + ' slides, about ' + f.kb + ' KB' + (f.imagesLeftOut ? ', ' + f.imagesLeftOut + ' images not sent' : '') + '; speaker notes and image descriptions are not sent)' : ' only, not the deck') + ', plus the app\'s fixed instructions (' + f.systemChars + ' characters, the same text as "Copy prompt").');
        };
        if (preset) preset.addEventListener('change', () => { const f = M.FREE_MODELS.find(x => x.id === preset.value); if (f) { base.value = f.base; model.value = f.id; } refresh(); });
        [base, model, incl, request].forEach(n => n.addEventListener('input', refresh)); incl.addEventListener('change', refresh); refresh();
        const setBusy = b => { inFlight = b; [send, base, model, key, request, incl, consent, preset].forEach(n => { if (n) n.disabled = b; }); send.setAttribute('aria-busy', b ? 'true' : 'false'); };
        const say = (t, bad) => { status.textContent = t; status.style.color = bad ? '#B42318' : ''; };
        cancel.onclick = () => { if (aborter) aborter.abort(); closed = true; holder().clear(); key.value = ''; close(); };
        send.onclick = async () => {
          if (inFlight) return;
          const v = M.validateSettings({ baseUrl: base.value, model: model.value, key: key.value });
          if (!v.ok) { say(tx('בדוק: ' + v.errors.map(e => ({ baseUrl: 'כתובת', model: 'מודל', key: 'מפתח' })[e]).join(', '), 'Check: ' + v.errors.map(e => ({ baseUrl: 'address', model: 'model', key: 'key' })[e]).join(', ')), true); return; }
          if (!consent.checked) { say(tx('סמן את אישור השליחה לפני שליחה.', 'Tick the consent box before sending.'), true); return; }
          const built = M.buildSend({ system, request: request.value, doc: getDoc(), includeDeck: incl.checked });
          if (!built.ok) { say(built.error === 'empty' ? tx('כתוב בקשה.', 'Write a request.') : tx('הבקשה גדולה מדי. קצר אותה או בטל "כלול מצגת".', 'The request is too large. Shorten it or untick "Include the deck".'), true); return; }
          const keyText = key.value.trim();
          holder().set(keyText);
          try { localStorage.setItem(M.SETTINGS_KEY, JSON.stringify({ baseUrl: v.base.url, model: v.model })); } catch {}
          setBusy(true); say(tx('שולח…', 'Sending…')); aborter = new AbortController();
          const timer = setTimeout(() => aborter.abort(), 100000);
          try {
            let d, ok;
            if (direct) {
              if (!M.directProvider(v.base.url)) { say(tx('ספק לא מורשה', 'Provider not allowed'), true); return; }
              const prov = M.directProvider(v.base.url); const req = M.buildRequest(prov, { model: v.model, key: keyText, messages: built.messages });
              const r = await fetch(req.url, { method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: aborter.signal, headers: req.headers, body: req.body });
              const cap = await M.readCapped(r, M.MAX_REPLY_BYTES); if (closed) return;
              if (cap.tooLarge) { say(tx('התשובה גדולה מדי', 'The reply is too large'), true); return; }
              const raw = cap.text;
              let doc = null; try { doc = JSON.parse(raw); } catch {}
              const rd = M.readReply(r.status, doc, keyText, M.directProvider(v.base.url).api); ok = !rd.error; d = ok ? { text: rd.text } : { error: rd.error };
            } else {
              const r = await fetch('/api/v1/ai/chat', { method: 'POST', credentials: 'omit', signal: aborter.signal, headers: { 'Content-Type': 'application/json', 'X-AI-Key': keyText }, body: JSON.stringify({ baseUrl: v.base.url, model: v.model, max_tokens: M.LIMITS.maxTokens, messages: built.messages }) });
              d = await r.json().catch(() => ({})); ok = r.ok;
            }
            if (closed) return;
            if (!ok) { say((d && d.error) || tx('הקריאה נכשלה', 'The call failed'), true); return; }
            close();
            onReply(String(d.text || '')); // the FULL reply goes to the existing import parser, which owns ambiguity (several blocks, text outside a block)
          } catch (e) { if (!closed) say(e && e.name === 'AbortError' ? tx('הקריאה בוטלה או חרגה מהזמן', 'The call was cancelled or timed out') : direct ? tx('לא ניתן להגיע לספק (חסימת דפדפן או רשת)', 'Cannot reach the provider (browser block or network)') : tx('לא ניתן להגיע לשרת המקומי', 'Cannot reach the local server'), true); }
          finally { clearTimeout(timer); aborter = null; holder().clear(); key.value = ''; if (!closed) { setBusy(false); consent.checked = false; } }
        };
      });
  };
})();
