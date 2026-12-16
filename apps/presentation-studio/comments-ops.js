(function(root, factory) {
  const model = typeof module === 'object' && module.exports ? require('./comments-model.js') : root && root.AIStudioComments;
  const api = factory(model);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioCommentOps = api;
})(typeof window !== 'undefined' ? window : null, function(model) {
  'use strict';
  // Pure comment operations. Nothing here touches the DOM, the network or storage; every function returns new data.
  // Caps mirror comments-model.js. Over a cap the operation is REFUSED before anything changes; nothing is truncated here.
  const MAX_TEXT = 4000, MAX_COMMENTS = 500, MAX_REPLIES = 100;
  const clip = (value, n) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const L = (lang, he, en) => lang === 'he' ? he : en;

  function newId(random = Math.random) { return 'c' + Date.now().toString(36) + Math.floor(random() * 1e9).toString(36); }

  // Returns {comments, id} or {error: 'empty'|'too-long'|'limit', max}. The caller keeps the typed text on any error.
  function addComment(comments, {anchor, text, now = new Date(), id = newId()}) {
    const body = String(text ?? '').trim();
    if (!body) return {error: 'empty'};
    if (body.length > MAX_TEXT) return {error: 'too-long', max: MAX_TEXT};
    if ((comments || []).length >= MAX_COMMENTS) return {error: 'limit', max: MAX_COMMENTS};
    const comment = {id, anchor: {...anchor}, text: body, createdAt: new Date(now).toISOString(), resolved: false};
    return {comments: [...(comments || []), comment], id};
  }
  const setResolved = (comments, id, resolved) => (comments || []).map(c => c.id === id ? {...c, resolved: !!resolved} : c);
  const removeComment = (comments, id) => (comments || []).filter(c => c.id !== id);
  function addReply(comments, id, text, author = 'user', now = new Date()) {
    const body = String(text ?? '').trim();
    if (!body) return {error: 'empty'};
    if (body.length > MAX_TEXT) return {error: 'too-long', max: MAX_TEXT};
    const target = (comments || []).find(c => c.id === id);
    if (!target) return {error: 'missing'};
    if ((target.replies || []).length >= MAX_REPLIES) return {error: 'limit', max: MAX_REPLIES};
    return {comments: comments.map(c => c.id === id
      ? {...c, replies: [...(c.replies || []), {text: body, createdAt: new Date(now).toISOString(), author}]} : c)};
  }

  function objectSummary(object) {
    if (!object) return '';
    const label = typeof object.text === 'string' && object.text.trim() ? '"' + clip(object.text, 60) + '"' : '';
    return [object.type || 'object', label].filter(Boolean).join(' ');
  }
  // Human label for an anchor, e.g. 'Slide 2, text "Title"'. Orphaned comments keep a clear label.
  function describeAnchor(comment, slides, lang = 'en') {
    const state = model.anchorState(comment, slides);
    if (state.type === 'deck') return L(lang, 'כל המצגת', 'Whole deck');
    const index = state.slide ? slides.indexOf(state.slide) + 1 : 0;
    if (state.orphaned) return L(lang, 'היעד נמחק או אינו חד משמעי', 'Target deleted or ambiguous') + ' (' + (state.type === 'slide' ? L(lang, 'שקופית', 'slide') : L(lang, 'אובייקט', 'object')) + ')';
    if (state.type === 'slide') return L(lang, 'שקופית ', 'Slide ') + index + (state.slide.title ? ': ' + clip(state.slide.title, 50) : '');
    return L(lang, 'שקופית ', 'Slide ') + index + ', ' + objectSummary(state.object);
  }

  // Text for the user to copy and paste into their own AI. Nothing is sent anywhere. Only open comments are listed as work;
  // the AI is told that omission is not resolution. The full deck JSON follows so the user can see exactly what is copied.
  function buildAiPrompt(doc, lang = 'en', stamp = value => value) {
    const stamped = stamp(doc);
    const slides = doc.slides || [];
    const all = doc.comments || [];
    const open = all.filter(c => !c.resolved);
    const lines = open.map((c, i) => {
      const state = model.anchorState(c, slides);
      const where = describeAnchor(c, slides, 'en');
      const extra = state.object ? ' [object id ' + c.anchor.objectId + ', x=' + state.object.x + ' y=' + state.object.y + ' w=' + state.object.w + ' h=' + state.object.h + ']'
        : state.slide ? ' [slide id ' + c.anchor.slideId + ']' : '';
      const replies = (c.replies || []).map(r => '    reply (' + r.author + '): ' + clip(r.text, 400)).join('\n');
      return (i + 1) + '. comment id ' + c.id + ' on ' + where + extra + ': ' + clip(c.text, 800) + (replies ? '\n' + replies : '');
    });
    const schema = typeof stamped.schemaVersion === 'number' ? ' (schemaVersion ' + stamped.schemaVersion + ')' : '';
    const header = lang === 'he'
      ? 'להלן הערות על מצגת. החל כל הערה פתוחה על המצגת, והחזר את קובץ ה-JSON המלא של המצגת בלבד' + schema + '. שמור על כל המזהים (id) של שקופיות, אובייקטים והערות. בהערה שטופלה קבע resolved:true והוסף reply עם author:"ai" שמסביר מה שונה. אל תמחק הערות. הערה שלא הוחזרה או לא סומנה נחשבת פתוחה, לא פתורה.'
      : 'Below are review comments on a presentation. Apply every open comment to the deck and return ONLY the complete deck JSON' + schema + '. Keep all slide ids, object ids and comment ids unchanged. For each comment you handled, set resolved:true and add a reply with author:"ai" saying what you changed. Do not delete comments. A comment you leave out or do not mark resolved is treated as still open, not as resolved.';
    return [header, '', L(lang, 'הערות פתוחות (', 'Open comments (') + open.length + (all.length - open.length ? L(lang, '; הערות שנפתרו ולכן לא מופיעות: ', '; already resolved and not listed: ') + (all.length - open.length) : '') + '):',
      lines.join('\n') || L(lang, '(אין הערות פתוחות)', '(no open comments)'), '', L(lang, 'המצגת (JSON):', 'Deck (JSON):'), JSON.stringify(stamped, null, 2)].join('\n');
  }

  // Compare comments before and after an AI round trip. Omitted comments are reported as missing (resolved ones separately)
  // and are never counted as resolved. Any change to an existing comment's anchor, text or reply bodies is reported.
  function compareComments(before = [], after = []) {
    const byId = new Map(after.map(c => [c.id, c]));
    const out = {resolved: [], reopened: [], stillOpen: [], missing: [], missingResolved: [], added: [], replies: 0, textChanged: [], anchorChanged: [], replyBodyChanged: []};
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const old of before) {
      const next = byId.get(old.id);
      if (!next) { (old.resolved ? out.missingResolved : out.missing).push(old.id); continue; }
      if (!old.resolved && next.resolved) out.resolved.push(old.id);
      else if (old.resolved && !next.resolved) out.reopened.push(old.id);
      else if (!old.resolved) out.stillOpen.push(old.id);
      if (next.text !== old.text) out.textChanged.push(old.id);
      if (!same(old.anchor, next.anchor)) out.anchorChanged.push(old.id);
      const oldReplies = old.replies || [], newReplies = next.replies || [];
      if (oldReplies.some((r, i) => !same(r, newReplies[i]))) out.replyBodyChanged.push(old.id);
      out.replies += Math.max(0, newReplies.length - oldReplies.length);
    }
    const had = new Set(before.map(c => c.id));
    for (const next of after) if (!had.has(next.id)) out.added.push(next.id);
    return out;
  }

  // Comments the AI omitted are restored EXACTLY as they were (a resolved one stays resolved, history is not reopened).
  // If the result would exceed the cap nothing is truncated: the caller gets {error:'over-limit'} and must reject or ask.
  function mergeOmitted(before = [], after = []) {
    const have = new Set(after.map(c => c.id));
    const restored = before.filter(c => !have.has(c.id));
    const merged = [...after, ...restored];
    if (merged.length > MAX_COMMENTS) return {error: 'over-limit', total: merged.length, max: MAX_COMMENTS, restored: restored.map(c => c.id)};
    return {comments: merged, restored: restored.map(c => c.id)};
  }

  return {MAX_TEXT, MAX_COMMENTS, MAX_REPLIES, addComment, setResolved, removeComment, addReply, describeAnchor, buildAiPrompt, compareComments, mergeOmitted};
});
