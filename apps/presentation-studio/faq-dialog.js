// K182: help chat UI for the built-in FAQ (faq-model.js). Everything is local: no fetch, no model, nothing leaves the browser.
(function () {
  'use strict';
  const NS = (window.AIStudioFaqHelp = window.AIStudioFaqHelp || {});

  NS.open = function ({ openModal, tx }) {
    const M = window.AIStudioFaq;
    if (!M) return;
    const lang = document.documentElement.lang === 'he' || (document.dir === 'rtl') ? 'he' : 'en';
    openModal(tx('עזרה: שאלות ותשובות', 'Help: questions and answers'),
      tx('התשובות מגיעות מרשימת שאלות נפוצות מובנית באפליקציה. אין כאן בינה מלאכותית, והשאלה שלך לא יוצאת מהדפדפן.', 'Answers come from a FAQ built into the app. There is no AI here, and your question never leaves the browser.'),
      (slot) => {
        const el = (tag, props = {}, text) => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
        const log = el('div', { id: 'faqLog', role: 'log', 'aria-live': 'polite' });
        log.style.cssText = 'display:flex;flex-direction:column;gap:8px;max-height:320px;overflow-y:auto;margin:8px 0;padding:8px;border:1px solid var(--line,#ccc);border-radius:8px';
        const suggest = el('div', { id: 'faqSuggest' });
        suggest.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0';
        const inputRow = el('div'); inputRow.style.cssText = 'display:flex;gap:8px;margin-top:8px';
        const input = el('input', { id: 'faqInput', type: 'text', maxLength: M.LIMITS.questionChars, autocomplete: 'off', spellcheck: false, placeholder: tx('כתוב שאלה…', 'Type a question…') });
        input.style.cssText = 'flex:1;min-width:0';input.dataset.faq = '1';
        const send = el('button', { id: 'faqSend', className: 'modal-primary', type: 'button' }, tx('שאל', 'Ask'));
        inputRow.append(input, send);
        const bubble = (text, who, label) => {
          const b = el('div', { className: 'faq-' + who });
          b.style.cssText = who === 'user' ? 'align-self:flex-end' : 'align-self:flex-start';
          if (label) { const l = el('small', {}, label); l.style.cssText = 'display:block;opacity:.7;margin-bottom:2px'; b.append(l); }
          b.append(el('span', {}, text));
          log.append(b); log.scrollTop = log.scrollHeight;
        };
        const ask = (raw) => {
          const question = String(raw == null ? '' : raw).trim();
          if (!question) return;
          bubble(question, 'user');
          const hit = M.answer(question, lang);
          if (hit) {
            bubble(hit.a, 'answer', tx('מתוך ה־FAQ המובנה', 'From the built-in FAQ'));
          } else {
            const b = el('div', { className: 'faq-answer', id: 'faqNoMatch' });
            b.style.cssText = 'align-self:flex-start';
            const l = el('small', {}, tx('מתוך ה־FAQ המובנה', 'From the built-in FAQ')); l.style.cssText = 'display:block;opacity:.7;margin-bottom:2px';
            b.append(l, el('span', {}, tx('אין לי תשובה מוכנה לשאלה הזו. נסח מחדש במילים אחרות, או בחר אחת מהשאלות המוצעות.', 'I have no ready answer for that. Rephrase it, or pick one of the suggested questions.')));
            const route = M.contactRoute(document);
            if (route) {
              const a = el('a', { id: 'faqContact', href: route.href, rel: 'noopener noreferrer' }, tx('יצירת קשר עם התמיכה', 'Contact support'));
              if (route.kind === 'link') a.target = '_blank';
              a.style.display = 'block'; b.append(a);
            }
            log.append(b); log.scrollTop = log.scrollHeight;
          }
          input.value = ''; input.focus();
        };
        for (const entry of M.FAQ.slice(0, 6)) {
          const text = entry.q[lang === 'he' ? 'he' : 'en'];
          const chip = el('button', { type: 'button', className: 'modal-secondary faq-chip' }, text);
          chip.style.cssText = 'font-size:.9em;padding:2px 10px';
          chip.onclick = () => ask(text);
          suggest.append(chip);
        }
        send.onclick = () => ask(input.value);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });
        slot.append(suggest, log, inputRow);
        bubble(tx('שלום! שאל אותי איך עובדת האפליקציה, למשל על ייצוא, שקופיות או אנימציות.', 'Hi! Ask me how the app works, for example about export, slides or animations.'), 'answer', tx('מתוך ה־FAQ המובנה', 'From the built-in FAQ'));
        queueMicrotask(() => input.focus());
      });
  };
})();
