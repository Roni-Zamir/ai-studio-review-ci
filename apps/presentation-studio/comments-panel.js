(function(root, factory) {
  const api = factory(root && root.AIStudioComments, root && root.AIStudioCommentOps);
  if (root) root.AIStudioCommentsPanel = api;
})(typeof window !== 'undefined' ? window : null, function(model, ops) {
  'use strict';
  // Comments panel view. It renders from the data it is given and reports user intent through handlers; it owns no data and
  // never touches storage or the network. All user text is set with textContent, never as markup.
  const L = (lang, he, en) => lang === 'he' ? he : en;
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') node.textContent = v; else if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v);
    }
    node.append(...kids.filter(Boolean));
    return node;
  };


  function errorText(lang, result, kind) {
    const what = kind === 'reply' ? L(lang, 'התשובה', 'reply') : L(lang, 'ההערה', 'comment');
    if (result.error === 'empty') return kind === 'reply' ? L(lang, 'כתוב טקסט לתשובה.', 'Write some text for the reply.') : L(lang, 'כתוב טקסט להערה.', 'Write some text for the comment.');
    if (result.error === 'too-long') return L(lang, 'הטקסט ארוך מדי (עד ' + result.max + ' תווים). קצר אותו; מה שהקלדת נשמר בתיבה.', 'That is too long (limit ' + result.max + ' characters). Shorten it; what you typed is kept in the box.');
    if (result.error === 'limit') return kind === 'reply'
      ? L(lang, 'הגעת למקסימום ' + result.max + ' תשובות להערה זו. התשובה לא נוספה והטקסט נשמר.', 'This comment already has the maximum of ' + result.max + ' replies. Nothing was added and your text is kept.')
      : L(lang, 'הגעת למקסימום ' + result.max + ' הערות במצגת. ההערה לא נוספה והטקסט נשמר. מחק או פתור-ומחק הערות ישנות.', 'The deck already has the maximum of ' + result.max + ' comments. Nothing was added and your text is kept. Delete some old comments first.');
    return L(lang, 'לא ניתן להוסיף את ' + what + '.', 'Could not add the ' + what + '.');
  }
  // Re-rendering replaces every node, so unsent drafts, the chosen target and keyboard focus are captured by stable key and restored.
  function keyOf(node, container) {
    if (!node || !container.contains(node)) return null;
    if (node.id) return '#' + node.id;
    const li = node.closest && node.closest('[data-comment-id]');
    const cls = [...node.classList].find(c => c.startsWith('comment-'));
    return li && cls ? li.getAttribute('data-comment-id') + '|' + cls : null;
  }
  function find(container, key) {
    if (!key) return null;
    if (key[0] === '#') return container.querySelector(key);
    const [id, cls] = key.split('|');
    for (const li of container.querySelectorAll('[data-comment-id]')) if (li.getAttribute('data-comment-id') === id) return li.querySelector('.' + cls);
    return null;
  }
  function capture(container) {
    const replies = {};
    for (const li of container.querySelectorAll('[data-comment-id]')) { const i = li.querySelector('.comment-reply-input'); if (i && i.value) replies[li.getAttribute('data-comment-id')] = i.value; }
    const input = container.querySelector('#commentInput'), target = container.querySelector('#commentTarget'), active = document.activeElement;
    return {replies, composer: input ? input.value : '', target: target ? target.value : null, focus: keyOf(active, container),
      sel: active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null};
  }
  function restore(container, d) {
    const input = container.querySelector('#commentInput'), target = container.querySelector('#commentTarget');
    if (input && d.composer) input.value = d.composer;
    if (target && d.target && [...target.options].some(o => o.value === d.target)) target.value = d.target;
    for (const li of container.querySelectorAll('[data-comment-id]')) { const v = d.replies[li.getAttribute('data-comment-id')]; if (v) li.querySelector('.comment-reply-input').value = v; }
    const node = find(container, d.focus);
    if (node) { node.focus(); if (d.sel && typeof node.setSelectionRange === 'function') try { node.setSelectionRange(d.sel[0], d.sel[1]); } catch (e) { /* not a text field */ } }
    else if (d.focus) { const list = container.querySelector('#commentList'); if (list) { list.setAttribute('tabindex', '-1'); list.focus(); } }
  }

  // ctx: {lang, slides, slideIndex, selectedId, comments, showResolved, handlers:{add(type,text), toggle(id,resolved), remove(id), reply(id,text), jump(id), copy(), setShowResolved(bool)}}
  function render(container, ctx) {
    const {lang, slides, comments = [], handlers} = ctx;
    const slide = slides[ctx.slideIndex];
    const open = comments.filter(c => !c.resolved);
    const list = ctx.showResolved ? comments : open;
    const draft = capture(container);
    container.replaceChildren();
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', L(lang, 'הערות', 'Comments'));
    container.dir = lang === 'he' ? 'rtl' : 'ltr';

    const heading = el('h2', {class: 'comments-title', text: L(lang, 'הערות', 'Comments') + ' (' + open.length + ')'});
    const targets = [['deck', L(lang, 'כל המצגת', 'Whole deck')], ['slide', L(lang, 'השקופית הנוכחית', 'This slide')]];
    if (ctx.selectedId) targets.push(['object', L(lang, 'האובייקט הנבחר', 'Selected object')]);
    const select = el('select', {id: 'commentTarget', 'aria-label': L(lang, 'על מה ההערה', 'What the comment is about')});
    for (const [value, label] of targets) select.append(el('option', {value, text: label}));
    select.value = ctx.selectedId ? 'object' : 'slide';
    const input = el('textarea', {id: 'commentInput', rows: '3', 'aria-label': L(lang, 'טקסט ההערה', 'Comment text'), placeholder: L(lang, 'מה לשנות? למשל: להגדיל את הכותרת', 'What should change? For example: make the title bigger')});
    const error = el('p', {class: 'comments-error', role: 'alert', id: 'commentError'});
    const addBtn = el('button', {type: 'button', id: 'commentAdd', class: 'btn', text: L(lang, 'הוסף הערה', 'Add comment'), onclick: () => {
      const result = handlers.add(select.value, input.value);
      if (result && result.error) error.textContent = errorText(lang, result, 'comment');   // typed text stays in the box
      else { error.textContent = ''; input.value = ''; const live = container.querySelector('#commentInput'); if (live) live.value = ''; }   // the handler may have re-rendered: clear the LIVE composer only
    }});
    const copyBtn = el('button', {type: 'button', id: 'commentCopy', class: 'btn', text: L(lang, 'העתק הערות ל־AI שלי', 'Copy comments for my AI'), onclick: () => handlers.copy()});
    if (!open.length) copyBtn.disabled = true;
    const importBtn = handlers.importReply ? el('button', {type: 'button', id: 'commentImport', class: 'btn', text: L(lang, 'ייבוא תשובת ה־AI', 'Import my AI\'s reply'), onclick: () => handlers.importReply()}) : null;
    const toggle = el('label', {class: 'comments-toggle'}, el('input', {type: 'checkbox', id: 'commentShowResolved', onchange: e => handlers.setShowResolved(e.target.checked)}), ' ' + L(lang, 'הצג גם הערות שנפתרו', 'Show resolved'));
    toggle.querySelector('input').checked = !!ctx.showResolved;
    const note = el('p', {class: 'comments-note', id: 'commentNote', text: L(lang, 'ההערות נשמרות בקובץ המצגת. הכפתור "העתק הערות ל־AI שלי" מעתיק את כל תוכן המצגת (JSON מלא של כל השקופיות והטקסטים) יחד עם כל ההערות, גם אלה שנפתרו. שום דבר לא נשלח אוטומטית. הדבק רק בשירות AI שאתה בוחר ומסכים שיקבל את כל המצגת.', 'Comments are saved in the deck file. "Copy comments for my AI" copies the FULL deck content (complete JSON of every slide and text) plus ALL comments, including resolved ones. Nothing is sent automatically. Paste it only into an AI service you choose and are comfortable sharing the whole deck with.')});

    const items = el('ul', {class: 'comments-list', id: 'commentList'});
    for (const c of list) {
      const state = model.anchorState(c, slides);
      const li = el('li', {class: 'comment' + (c.resolved ? ' resolved' : '') + (state.orphaned ? ' orphaned' : ''), 'data-comment-id': c.id});
      li.append(el('p', {class: 'comment-anchor', text: ops.describeAnchor(c, slides, lang)}), el('p', {class: 'comment-text', text: c.text}));
      for (const r of c.replies || []) li.append(el('p', {class: 'comment-reply', text: (r.author === 'ai' ? L(lang, 'AI (לא מאומת, כפי שנכתב בקובץ שהוחזר): ', 'AI (unverified, as written in the returned file): ') : L(lang, 'אתה: ', 'You: ')) + r.text}));
      const replyInput = el('input', {type: 'text', class: 'comment-reply-input', 'aria-label': L(lang, 'תשובה', 'Reply')});
      const actions = el('div', {class: 'comment-actions'},
        !state.orphaned && state.type !== 'deck' ? el('button', {type: 'button', class: 'btn comment-jump', text: L(lang, 'עבור ליעד', 'Go to target'), onclick: () => handlers.jump(c.id)}) : null,
        el('button', {type: 'button', class: 'btn comment-resolve', text: c.resolved ? L(lang, 'פתח מחדש', 'Reopen') : L(lang, 'סמן כנפתר', 'Resolve'), onclick: () => handlers.toggle(c.id, !c.resolved)}),
        el('button', {type: 'button', class: 'btn comment-delete', text: L(lang, 'מחק', 'Delete'), onclick: () => handlers.remove(c.id)}));
      const replyError = el('p', {class: 'comments-error comment-reply-error', role: 'alert'});
      li.append(replyInput, replyError, el('button', {type: 'button', class: 'btn comment-reply-add', text: L(lang, 'הגב', 'Reply'), onclick: () => {
        const result = handlers.reply(c.id, replyInput.value);
        if (result && result.error) replyError.textContent = errorText(lang, result, 'reply');
        else { const liveLi = [...container.querySelectorAll('[data-comment-id]')].find(x => x.getAttribute('data-comment-id') === c.id); const liveIn = liveLi && liveLi.querySelector('.comment-reply-input'); if (liveIn) liveIn.value = ''; replyInput.value = ''; }
      }}), actions);
      items.append(li);
    }
    if (!list.length) items.append(el('li', {class: 'comments-empty', text: L(lang, 'אין הערות פתוחות.', 'No open comments.')}));
    container.append(heading, select, input, error, addBtn, el('div', {class: 'comments-tools'}, copyBtn, importBtn, toggle), note, items);
    restore(container, draft);
  }
  return {render};
});
