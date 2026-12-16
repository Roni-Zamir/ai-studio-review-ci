(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AIStudioAiAssist = Object.assign(root.AIStudioAiAssist || {}, { model: factory() });
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({ requestBytes: 200 * 1024, maxTokens: 4096, promptChars: 4000, keyChars: 400, modelChars: 120 });
  const SETTINGS_KEY = 'ai-studio:ai-settings:v1'; // base URL and model only, never the key
  const KEY_SESSION = 'ai-studio:ai-key-tab';

  // These direct browser providers require an explicit CSP connect-src entry and CORS support.
  const DIRECT_PROVIDERS = Object.freeze([
    Object.freeze({ id: 'openai', label: 'OpenAI', base: 'https://api.openai.com/v1', api: 'openai' }),
    Object.freeze({ id: 'openrouter', label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', api: 'openai' }),
    Object.freeze({ id: 'gemini', label: 'Google Gemini (OpenAI-compatible)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', api: 'openai' }),
    // Anthropic Messages API. Browser calls are accepted only with the anthropic-dangerous-direct-browser-access header (platform.claude.com/docs/en/manage-claude/authentication, "Requests sent from a browser").
    Object.freeze({ id: 'anthropic', label: 'Anthropic Claude', base: 'https://api.anthropic.com/v1', api: 'anthropic' })
  ]);
  const ANTHROPIC_VERSION = '2026-10-21'; // current version per platform.claude.com/docs/en/api/versioning; the 2023-06-01 to 2026-10-21 breaking changes do not touch this request shape
  // K181: free models offered as a preset. The id was checked against the OpenRouter model page on 2026-12-05 (free, 1,000,000 token context). Using it still needs an OpenRouter API key (free to create); it only avoids paid credit.
  const FREE_MODELS = Object.freeze([Object.freeze({ id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'NVIDIA Nemotron 3 Ultra (free, 1M context)', provider: 'openrouter', base: 'https://openrouter.ai/api/v1' })]);
  const isFreeModel = (model) => /:free$/.test(String(model || '').trim());
  const DIRECT_HOSTS = Object.freeze(DIRECT_PROVIDERS.map(p => new URL(p.base).origin));
  const MAX_REPLY_BYTES = 400 * 1024;
  // K180: provider text (reply and error message) is cleaned with the shared cleaner in richtext.js before anything uses it.
  const rich = () => (typeof module === 'object' && module.exports) ? require('./richtext.js') : (typeof window !== 'undefined' ? window.AIStudioRich : null);
  const cleanReply = (t, limit) => { const R = rich(); return R ? R.cutText(t, limit) : String(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').slice(0, limit); };

  function parseBase(value) {
    const v = String(value == null ? '' : value).trim();
    if (!v || v.length > 300 || /[^\x21-\x7e]/.test(v)) return null;
    let u; try { u = new URL(v); } catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || !u.hostname) return null;
    const rest = v.slice(v.indexOf('://') + 3);
    if (/%|\\/.test(rest) || /(^|\/)\.{1,2}(\/|$)|\/\//.test(rest.slice(rest.indexOf('/') < 0 ? rest.length : rest.indexOf('/')))) return null;
    return { url: u.origin + u.pathname.replace(/\/+$/, ''), host: u.host };
  }

  function validateSettings(s) {
    const errors = [];
    const base = parseBase(s && s.baseUrl);
    if (!base) errors.push('baseUrl');
    const model = String((s && s.model) || '').trim();
    if (!model || model.length > LIMITS.modelChars || !/^[A-Za-z0-9._:\/@+-]+$/.test(model)) errors.push('model');
    const key = String((s && s.key) || '').trim();
    if (!key || key.length > LIMITS.keyChars || /[^\x21-\x7e]/.test(key)) errors.push('key');
    return { ok: !errors.length, errors, base, model };
  }

  // The deck as it would leave the browser: no comments, no embedded images.
  function deckForAi(doc) {
    const out = JSON.parse(JSON.stringify(doc || {}));
    delete out.comments;
    let images = 0;
    const KEEP_IMG = new Set(['id', 'type', 'x', 'y', 'w', 'h', 'rotation', 'opacity', 'color', 'src']);
    for (const slide of out.slides || []) {
      delete slide.notes; // speaker notes are never sent
      for (const o of slide.objects || []) {
        if (!o) continue;
        if (o.type === 'image') { images += 1; for (const k of Object.keys(o)) if (!KEEP_IMG.has(k)) delete o[k]; o.src = '[image left out]'; }
        for (const k of Object.keys(o)) if (/^(alt|aria|description|label|caption)/i.test(k)) delete o[k]; // image descriptions are never sent
      }
    }
    return { deck: out, imagesLeftOut: images, slides: (out.slides || []).length };
  }

  function buildSend({ system, request, doc, includeDeck }) {
    const text = String(request || '').trim();
    if (!text) return { ok: false, error: 'empty' };
    if (text.length > LIMITS.promptChars) return { ok: false, error: 'long' };
    let user = text, slides = 0, imagesLeftOut = 0;
    if (includeDeck) {
      const d = deckForAi(doc); slides = d.slides; imagesLeftOut = d.imagesLeftOut;
      user = text + '\n\nCurrent deck JSON:\n' + JSON.stringify(d.deck);
    }
    const messages = [];
    if (system) messages.push({ role: 'system', content: String(system) });
    messages.push({ role: 'user', content: user });
    const bytes = new TextEncoder().encode(JSON.stringify(messages)).length;
    if (bytes > LIMITS.requestBytes - 4096) return { ok: false, error: 'bytes', bytes };
    return { ok: true, messages, bytes, slides, imagesLeftOut, includeDeck: !!includeDeck, systemChars: system ? String(system).length : 0 };
  }

  // The consent line shown before Send. Names exactly what leaves the browser and who receives it.
  function consentFacts({ host, model, built }) {
    return { host, model, deck: !!(built && built.includeDeck), slides: built ? built.slides : 0, imagesLeftOut: built ? built.imagesLeftOut : 0, kb: built ? Math.max(1, Math.round(built.bytes / 1024)) : 0, systemChars: built ? built.systemChars : 0 };
  }

  // Read a fetch Response body with a hard byte cap while streaming. Returns { text } or { tooLarge: true }. Cancels the stream when the cap is passed.
  async function readCapped(resp, maxBytes) {
    const len = Number(resp.headers && resp.headers.get && resp.headers.get('content-length'));
    if (len > maxBytes) { try { resp.body && resp.body.cancel(); } catch {} return { tooLarge: true }; }
    if (!resp.body || !resp.body.getReader) { const t = await resp.text(); return new TextEncoder().encode(t).length > maxBytes ? { tooLarge: true } : { text: t }; }
    const rd = resp.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > maxBytes) { try { await rd.cancel(); } catch {} return { tooLarge: true }; } parts.push(value); }
    const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.byteLength; }
    return { text: new TextDecoder().decode(all) };
  }


  // Key holder: memory only. Never writes to any storage. clear() drops the reference (a JS string cannot be wiped; no claim beyond dropping it).
  function createKeyHolder() {
    let key = '';
    return {
      set(k) { key = String(k || ''); },
      get() { return key; },
      clear() { key = ''; }
    };
  }
  // Earlier builds could leave the key in sessionStorage under KEY_SESSION. Remove it on load.
  function purgeLegacyKey(storageLike) { try { storageLike && storageLike.removeItem(KEY_SESSION); } catch {} }

  // The base address must be exactly one of the fixed providers; anything else is refused in direct mode.
  function directProvider(baseUrl) { const b = parseBase(baseUrl); return b ? DIRECT_PROVIDERS.find(p => p.base === b.url) || null : null; }
  function scrubKey(text, key) { const t = String(text == null ? '' : text); return (key ? t.split(key).join('[key]') : t).slice(0, 300); }
  // Reads a chat-completions reply object; returns { text } or { error }.
  // The exact HTTP request for a fixed provider. OpenAI-style providers get chat/completions with a Bearer key; Anthropic gets the Messages API shape.
  function buildRequest(provider, { model, key, messages, maxTokens }) {
    if (!provider || !DIRECT_PROVIDERS.includes(provider)) return null;
    const mt = maxTokens || LIMITS.maxTokens;
    if (provider.api === 'anthropic') {
      const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const rest = messages.filter(m => m.role !== 'system');
      const body = { model, max_tokens: mt, messages: rest }; if (sys) body.system = sys;
      return { url: provider.base + '/messages', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) };
    }
    return { url: provider.base + '/chat/completions', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, body: JSON.stringify({ model, max_tokens: mt, stream: false, messages }) };
  }
  function readReply(status, doc, key, api) {
    if (status === 200 && api === 'anthropic') {
      const blocks = doc && Array.isArray(doc.content) ? doc.content.filter(b => b && b.type === 'text' && typeof b.text === 'string') : [];
      return blocks.length ? { text: cleanReply(blocks.map(b => b.text).join(''), MAX_REPLY_BYTES) } : { error: 'Provider reply had no text in the Messages format' };
    }
    return readReplyOpenAi(status, doc, key);
  }
  function readReplyOpenAi(status, doc, key) {
    if (status !== 200) { const e = doc && doc.error; const msg = e && typeof e.message === 'string' ? e.message : typeof e === 'string' ? e : ''; return { error: 'Provider refused the call (HTTP ' + status + ')' + (msg ? ': ' + cleanReply(scrubKey(msg, key), 300).replace(/[\t\n\r]+/g, ' ') : '') }; }
    const text = doc && doc.choices && doc.choices[0] && doc.choices[0].message && doc.choices[0].message.content;
    return typeof text === 'string' ? { text: cleanReply(text, MAX_REPLY_BYTES) } : { error: 'Provider reply was not in chat-completions format' };
  }
  return { FREE_MODELS, isFreeModel, buildRequest, ANTHROPIC_VERSION, DIRECT_PROVIDERS, DIRECT_HOSTS, MAX_REPLY_BYTES, directProvider, scrubKey, readReply, LIMITS, SETTINGS_KEY, KEY_SESSION, parseBase, validateSettings, deckForAi, buildSend, consentFacts, createKeyHolder, purgeLegacyKey, readCapped };
});
