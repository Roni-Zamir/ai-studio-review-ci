/* Library archive: faithful capture, codec, validation and inert staging of a Presentation Studio library.
   Custody only. It never writes localStorage, never opens the app database for writing, never restores anything into the app and never upgrades.
   The hash is a corruption check, not authentication. Capture is NOT atomic across IndexedDB and localStorage. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioArchive = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const FORMAT = 'ai-studio-library-archive';
  const VERSION = 1;
  const DB_NAME = 'ai-studio-presentations';
  const STORE = 'projects';
  const STAGING_DB = 'ai-studio-archive-staging-synthetic';
  const PENDING_PREFIXES = ['ai-studio:unsaved-edit:v7:', 'ai-studio:unsaved-edit:v6:', 'ai-studio:unsaved-edit:v5:', 'ai-studio:unsaved-edit:v4:', 'ai-studio:unsaved-edit:v3:'];
  const DELETED_PREFIX = 'ai-studio:deleted-project:v1:';
  const ACTIVE_KEY = 'ai-studio:active-project:v1';
  const LEGACY_KEY = 'ai-studio:presentations:v1';
  const LIMITS = Object.freeze({
    totalBytes: 50 * 1024 * 1024, records: 5000, depth: 64, nodes: 1000000, metadataChars: 256 * 1024,
    pendingCount: 1000, pendingBytes: 20 * 1024 * 1024, idLength: 128,
  });
  const ENVELOPE_KEYS = ['format', 'archiveVersion', 'source', 'records', 'pending', 'deleted', 'active', 'legacyDeck', 'counts', 'hash'];
  const problem = (code, where) => ({ code, ...(where === undefined ? {} : { where }) });
  const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  const utf8Length = text => new TextEncoder().encode(text).length;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // ---- strict, duplicate-aware JSON reader: null-prototype objects, depth and node limits, no lossy values ----
  function parseJson(text, limits = LIMITS) {
    let i = 0, nodes = 0;
    const fail = (code, where) => { throw Object.assign(new Error(code), { problem: problem(code, where) }); };
    const ws = () => { while (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r') i += 1; };
    function value(depth) {
      if (depth > limits.depth) fail('too-deep');
      nodes += 1; if (nodes > limits.nodes) fail('too-many-nodes');
      ws();
      const c = text[i];
      if (c === '{') return object(depth);
      if (c === '[') return array(depth);
      if (c === '"') return string();
      if (text.startsWith('true', i)) { i += 4; return true; }
      if (text.startsWith('false', i)) { i += 5; return false; }
      if (text.startsWith('null', i)) { i += 4; return null; }
      return number();
    }
    function string() {
      const start = i; i += 1;
      while (i < text.length && text[i] !== '"') { if (text[i] === '\\') i += 1; if (text.charCodeAt(i) < 0x20) fail('bad-json', i); i += 1; }
      if (text[i] !== '"') fail('bad-json', i);
      i += 1;
      let s;
      try { s = JSON.parse(text.slice(start, i)); } catch { fail('bad-json', start); }
      if (LONE_SURROGATE.test(s)) fail('lone-surrogate');
      return s;
    }
    function number() {
      const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
      if (!m) fail('bad-json', i);
      i += m[0].length;
      const n = Number(m[0]);
      if (!Number.isFinite(n)) fail('non-finite-number');
      if (Object.is(n, -0)) fail('negative-zero');
      return n;
    }
    function array(depth) {
      i += 1; const out = []; ws();
      if (text[i] === ']') { i += 1; return out; }
      for (;;) {
        out.push(value(depth + 1)); ws();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === ']') { i += 1; return out; }
        fail('bad-json', i);
      }
    }
    function object(depth) {
      i += 1; const out = Object.create(null); ws();
      if (text[i] === '}') { i += 1; return out; }
      for (;;) {
        ws(); if (text[i] !== '"') fail('bad-json', i);
        const key = string();
        if (hasOwn(out, key)) fail('duplicate-key', key.slice(0, 80));
        ws(); if (text[i] !== ':') fail('bad-json', i); i += 1;
        out[key] = value(depth + 1); ws();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === '}') { i += 1; return out; }
        fail('bad-json', i);
      }
    }
    const result = value(1); ws();
    if (i !== text.length) fail('trailing-content', i);
    return result;
  }

  // ---- faithful plain-JSON check for captured (live) values and for parsed ones ----
  // Returns null when the value is plain finite JSON that survives text and back unchanged, else a problem. Counts nodes and metadata characters.
  function checkFaithful(value, budget = { nodes: 0, meta: 0 }, limits = LIMITS) {
    const ancestors = new Set();
    function walk(v, depth) {
      if (depth > limits.depth) return problem('too-deep');
      budget.nodes += 1; if (budget.nodes > limits.nodes) return problem('too-many-nodes');
      if (v === null || typeof v === 'boolean') return null;
      if (typeof v === 'string') return LONE_SURROGATE.test(v) ? problem('lone-surrogate') : null;
      if (typeof v === 'number') return !Number.isFinite(v) ? problem('non-finite-number') : Object.is(v, -0) ? problem('negative-zero') : null;
      if (typeof v !== 'object') return problem('lossy-type', typeof v);
      if (ancestors.has(v)) return problem('cycle');
      const proto = Object.getPrototypeOf(v);
      const keys = Reflect.ownKeys(v);
      if (keys.some(k => typeof k === 'symbol')) return problem('symbol-key');
      ancestors.add(v);
      try {
        if (Array.isArray(v)) {
          if (proto !== Array.prototype) return problem('non-plain-array');
          if (keys.length !== v.length + 1) return problem('array-hole-or-extra-property');
          for (let n = 0; n < v.length; n += 1) {
            const d = Object.getOwnPropertyDescriptor(v, String(n));
            if (!d || !('value' in d) || !d.enumerable) return problem('array-hole-or-accessor', n);
            const r = walk(d.value, depth + 1); if (r) return r;
          }
          return null;
        }
        if (proto !== Object.prototype && proto !== null) return problem('non-plain-object');
        for (const k of keys) {
          const d = Object.getOwnPropertyDescriptor(v, k);
          if (!d || !('value' in d) || !d.enumerable) return problem('accessor-or-hidden-property', String(k).slice(0, 80));
          if (LONE_SURROGATE.test(k)) return problem('lone-surrogate');
          const r = walk(d.value, depth + 1); if (r) return r;
        }
        return null;
      } finally { ancestors.delete(v); }
    }
    return walk(value, 1);
  }

  const deepFreeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Reflect.ownKeys(v)) deepFreeze(v[k]); } return v; };
  // Strict private snapshot, taken synchronously: validates exactly like checkFaithful (own data properties only, no getter ever runs) and copies into
  // null-prototype objects and fresh arrays, so nothing the caller keeps can change what is hashed, written or returned.
  function snapshot(value, limits = LIMITS) {
    const budget = { nodes: 0 };
    const ancestors = new Set();
    function copy(v, depth) {
      if (depth > limits.depth) return { p: problem('too-deep') };
      budget.nodes += 1; if (budget.nodes > limits.nodes) return { p: problem('too-many-nodes') };
      if (v === null || typeof v === 'boolean') return { v };
      if (typeof v === 'string') return LONE_SURROGATE.test(v) ? { p: problem('lone-surrogate') } : { v };
      if (typeof v === 'number') return !Number.isFinite(v) ? { p: problem('non-finite-number') } : Object.is(v, -0) ? { p: problem('negative-zero') } : { v };
      if (typeof v !== 'object') return { p: problem('lossy-type', typeof v) };
      if (ancestors.has(v)) return { p: problem('cycle') };
      const proto = Object.getPrototypeOf(v);
      const keys = Reflect.ownKeys(v);
      if (keys.some(k => typeof k === 'symbol')) return { p: problem('symbol-key') };
      ancestors.add(v);
      try {
        if (Array.isArray(v)) {
          if (proto !== Array.prototype) return { p: problem('non-plain-array') };
          if (keys.length !== v.length + 1) return { p: problem('array-hole-or-extra-property') };
          const out = [];
          for (let n = 0; n < v.length; n += 1) {
            const d = Object.getOwnPropertyDescriptor(v, String(n));
            if (!d || !('value' in d) || !d.enumerable) return { p: problem('array-hole-or-accessor', n) };
            const r = copy(d.value, depth + 1); if (r.p) return r; out.push(r.v);
          }
          return { v: out };
        }
        if (proto !== Object.prototype && proto !== null) return { p: problem('non-plain-object') };
        const out = Object.create(null);
        for (const k of keys) {
          const d = Object.getOwnPropertyDescriptor(v, k);
          if (!d || !('value' in d) || !d.enumerable) return { p: problem('accessor-or-hidden-property', String(k).slice(0, 80)) };
          if (LONE_SURROGATE.test(k)) return { p: problem('lone-surrogate') };
          const r = copy(d.value, depth + 1); if (r.p) return r;
          Object.defineProperty(out, k, { value: r.v, enumerable: true, writable: true, configurable: true });
        }
        return { v: out };
      } finally { ancestors.delete(v); }
    }
    return copy(value, 1);
  }

  // ---- canonical text (sorted own keys) and hashing ----
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort(cmp).map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }
  async function sha256(text) {
    const subtle = typeof crypto !== 'undefined' && crypto.subtle;
    if (!subtle) throw Object.assign(new Error('SubtleCrypto is unavailable'), { code: 'no-crypto' });
    return [...new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Order-independent payload (everything except the hash) so two archives of the same content compare equal.
  function payloadOf(a) {
    const recs = [...a.records].sort((x, y) => cmp(x.id, y.id));
    const by = list => [...list].sort((x, y) => cmp(x[0], y[0]));
    return { format: a.format, archiveVersion: a.archiveVersion, source: a.source, records: recs, pending: by(a.pending), deleted: by(a.deleted), active: a.active, legacyDeck: a.legacyDeck, counts: a.counts };
  }
  const hashOf = a => sha256(canon(payloadOf(a)));

  // ---- capture: IndexedDB snapshot and localStorage observation, taken separately (NOT atomic) ----
  async function captureBase({ indexedDB: idb = globalThis.indexedDB, storage = globalThis.localStorage } = {}) {
    const dbName = DB_NAME, store = STORE;
    if (!idb || typeof idb.databases !== 'function') return { status: 'unverifiable', reason: 'no-databases-api' };
    let hit;
    try { hit = (await idb.databases()).find(d => d && d.name === dbName); } catch { return { status: 'unverifiable', reason: 'probe-failed' }; }
    let records = [], version = null;
    if (hit) {
      if (!Number.isInteger(hit.version)) return { status: 'unverifiable', reason: 'no-version' };
      version = hit.version;
      records = await new Promise(resolve => {
        let req;
        try { req = idb.open(dbName, hit.version); } catch { resolve(null); return; }
        req.onupgradeneeded = () => { try { req.transaction.abort(); } catch { /* nothing to undo */ } };
        req.onerror = () => resolve(null); req.onblocked = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result; db.onversionchange = () => db.close();
          if (!db.objectStoreNames.contains(store)) { db.close(); resolve(null); return; }
          const all = db.transaction(store, 'readonly').objectStore(store).getAll();
          all.onsuccess = () => { db.close(); resolve(all.result); };
          all.onerror = () => { db.close(); resolve(null); };
        };
      });
      if (!records) return { status: 'unverifiable', reason: 'read-failed' };
    }
    const idbReadAt = Date.now();
    const pending = [], deleted = [];
    let active = null, legacyDeck = null;
    try {
      const keys = [];
      for (let n = 0; n < storage.length; n += 1) keys.push(storage.key(n));
      for (const key of keys) {
        if (typeof key !== 'string') continue;
        const raw = storage.getItem(key);
        if (raw === null) continue;
        if (PENDING_PREFIXES.some(p => key.startsWith(p))) pending.push([key, raw]);
        else if (key.startsWith(DELETED_PREFIX)) deleted.push([key, raw]);
        else if (key === ACTIVE_KEY) active = raw;
        else if (key === LEGACY_KEY) legacyDeck = raw;
      }
    } catch { return { status: 'unverifiable', reason: 'storage-failed' }; }
    return { status: version === null ? 'absent' : 'present', observation: { source: { db: dbName, dbVersion: version, store }, records, pending, deleted, active, legacyDeck, atomic: false, idbReadAt, lsReadAt: Date.now() } };
  }

  // ---- S-B1 guard (SYNTHETIC copy): truthful refusal. Names below are synthetic/explicit conservative policy, not production names. ----
  // Read-only discovery only: indexedDB.databases() and localStorage reads. It never opens, creates, upgrades, writes or deletes any overlay database or key.
  const GUARD = Object.freeze({
    overlayDbs: ['ai-studio-presentations-motion', 'syn-g', 'synthetic-b-overlay'],
    j1DbPrefix: 'syn-j1-',   // J1 COPIED GUARD: explicit known grouped-workspace namespace (synthetic names). Discovery is read-only; the overlay is never opened.
    overlayDbPrefix: 'ai-studio-presentations-',   // any other sibling of the base DB is treated as an unknown overlay (conservative, includes empty databases)
    extraPendingPrefixes: ['ai-studio:unsaved-edit:v8:', 'synthetic:unsaved-edit:v9:'],
    witnessPrefixes: ['syn:witness:', 'syn:j1:witness:', 'syn:j1:lower:'],
  });
  async function discover(idb, storage) {
    if (!idb || typeof idb.databases !== 'function') return { refuse: 'no-databases-api' };
    let list;
    try { list = await idb.databases(); } catch { return { refuse: 'probe-failed' }; }
    if (!Array.isArray(list)) return { refuse: 'unknown-discovery' };
    const dbs = [];
    for (const d of list) { if (!d || typeof d.name !== 'string' || !d.name) return { refuse: 'unknown-discovery' }; dbs.push([d.name, d.version === undefined ? null : d.version]); }
    dbs.sort((x, y) => cmp(x[0], y[0]));
    const overlayDbs = dbs.filter(([n]) => GUARD.overlayDbs.includes(n) || (n !== DB_NAME && (n.startsWith(GUARD.overlayDbPrefix) || n.startsWith(GUARD.j1DbPrefix)))).map(([n]) => n);
    const hits = [], pending = [], deleted = [];
    let active = null, legacyDeck = null;
    try {
      const keys = [];
      for (let n = 0; n < storage.length; n += 1) keys.push(storage.key(n));
      for (const key of keys) {
        if (typeof key !== 'string') continue;
        if (GUARD.extraPendingPrefixes.some(p => key.startsWith(p)) || GUARD.witnessPrefixes.some(p => key.startsWith(p))) { hits.push(key); continue; }
        const raw = storage.getItem(key);
        if (raw === null) continue;
        if (PENDING_PREFIXES.some(p => key.startsWith(p))) pending.push([key, raw]);
        else if (key.startsWith(DELETED_PREFIX)) deleted.push([key, raw]);
        else if (key === ACTIVE_KEY) active = raw;
        else if (key === LEGACY_KEY) legacyDeck = raw;
      }
    } catch { return { refuse: 'storage-failed' }; }
    return { dbs, overlayDbs, hits: hits.sort(), pending, deleted, active, legacyDeck };
  }
  const refused = (reason, detail) => ({ status: 'unverifiable', reason, ...(detail ? { detail } : {}) });
  const stateOf = d => ({ overlayDbs: d.overlayDbs, hits: d.hits, base: d.dbs.find(x => x[0] === DB_NAME) || null });
  // Bracketing is NOT atomic: it narrows, never closes, the window. A change after the final check, and changes to project records inside the base database during the read, are not detected.
  async function captureObservation(options = {}) {
    const { indexedDB: idb = globalThis.indexedDB, storage = globalThis.localStorage } = options;
    const pre = await discover(idb, storage);
    if (pre.refuse) return refused(pre.refuse);
    if (pre.overlayDbs.length || pre.hits.length) return refused('overlay-present', { overlayDbs: pre.overlayDbs, keys: pre.hits });
    const cap = await captureBase({ indexedDB: idb, storage });
    if (cap.status === 'unverifiable') return cap;
    const post = await discover(idb, storage);
    if (post.refuse) return refused('post-' + post.refuse);
    if (post.overlayDbs.length || post.hits.length) return refused('overlay-appeared-during-capture', { overlayDbs: post.overlayDbs, keys: post.hits });
    if (canon(stateOf(pre)) !== canon(stateOf(post))) return refused('library-changed-during-capture');
    const o = cap.observation;
    if (cap.status === 'present' || cap.status === 'absent') {
      if (canon([o.pending, o.deleted, o.active, o.legacyDeck]) !== canon([post.pending, post.deleted, post.active, post.legacyDeck])) return refused('storage-changed-during-capture');
    }
    return cap;
  }


  // ---- REVERSE GUARD (copied, synthetic names): read-only presence discovery of the grouped J1 namespace for the FLAT writer. Never opens a database, never writes. ----
  const REVERSE = Object.freeze({ dbPrefix: 'syn-j1-', lsPrefixes: ['syn:j1:witness:', 'syn:j1:lower:'] });
  async function discoverPresence({ indexedDB: idb = globalThis.indexedDB, storage = globalThis.localStorage } = {}) {
    // No IndexedDB at all: the flat store cannot open or create a database either, so there is no database to find or protect; its own open-failed path reports that. The localStorage selectors below are still checked.
    const noIdb = typeof idb === 'undefined' || idb === null;
    if (!noIdb && typeof idb.databases !== 'function') return { status: 'unverifiable', reason: 'no-databases-api' };
    let list = []; if (!noIdb) { try { list = await idb.databases(); } catch { return { status: 'unverifiable', reason: 'probe-failed' }; } }
    if (!Array.isArray(list)) return { status: 'unverifiable', reason: 'unknown-discovery' };
    const dbs = [];
    for (const d of list) { if (!d || typeof d.name !== 'string' || !d.name) return { status: 'unverifiable', reason: 'unknown-discovery' }; if (d.name.startsWith(REVERSE.dbPrefix)) dbs.push(d.name); }
    const keys = [];
    try { for (let n = 0; n < storage.length; n += 1) { const k = storage.key(n); if (typeof k === 'string' && REVERSE.lsPrefixes.some(p => k.startsWith(p))) keys.push(k); } } catch { return { status: 'unverifiable', reason: 'storage-failed' }; }
    if (dbs.length || keys.length) return { status: 'present', dbs: dbs.sort(), keys: keys.sort() };
    return { status: 'clear' };
  }

  // ---- build and validate ----
  function checkStructure(a, { forBuild }) {
    const problems = [];
    const budget = { nodes: 0, meta: 0 };
    const faithful = checkFaithful(a, budget);
    if (faithful) { problems.push(faithful); return problems; }
    if (!Array.isArray(a.records)) { problems.push(problem('records-not-array')); return problems; }
    if (a.records.length > LIMITS.records) problems.push(problem('too-many-records', a.records.length));
    const ids = new Set();
    for (const r of a.records) {
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || !r.id || r.id.length > LIMITS.idLength) { problems.push(problem('bad-record-id')); continue; }
      if (ids.has(r.id)) problems.push(problem('duplicate-record-id', r.id.slice(0, 80))); ids.add(r.id);
      budget.meta += r.id.length;
      for (const k of Object.keys(r)) budget.meta += k.length;
    }
    const seen = new Set();
    const entries = (list, name, ok) => {
      if (!Array.isArray(list)) { problems.push(problem(name + '-not-array')); return; }
      for (const e of list) {
        if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || typeof e[1] !== 'string') { problems.push(problem(name + '-bad-entry')); continue; }
        if (!ok(e[0])) problems.push(problem(name + '-unknown-key', e[0].slice(0, 80)));
        if (seen.has(e[0])) problems.push(problem('duplicate-key', e[0].slice(0, 80))); seen.add(e[0]);
        budget.meta += e[0].length;
      }
    };
    entries(a.pending, 'pending', k => PENDING_PREFIXES.some(p => k.startsWith(p)));
    entries(a.deleted, 'deleted', k => k.startsWith(DELETED_PREFIX));
    if (Array.isArray(a.pending)) {
      if (a.pending.length > LIMITS.pendingCount) problems.push(problem('too-many-pending', a.pending.length));
      const bytes = a.pending.reduce((n, e) => n + (Array.isArray(e) && typeof e[1] === 'string' ? utf8Length(e[1]) : 0), 0);
      if (bytes > LIMITS.pendingBytes) problems.push(problem('pending-bytes', bytes));
    }
    for (const k of ['active', 'legacyDeck']) if (a[k] !== null && typeof a[k] !== 'string') problems.push(problem(k + '-not-string-or-null'));
    if (budget.meta > LIMITS.metadataChars) problems.push(problem('metadata-budget'));
    if (!a.source || typeof a.source !== 'object' || a.source.db !== DB_NAME || a.source.store !== STORE || !(a.source.dbVersion === null || Number.isInteger(a.source.dbVersion)) || Object.keys(a.source).length !== 3) problems.push(problem('bad-source'));
    const c = a.counts;
    if (!c || Object.keys(c).length !== 3 || c.records !== a.records.length || c.pending !== (a.pending || []).length || c.deleted !== (a.deleted || []).length) problems.push(problem('counts-mismatch'));
    void forBuild;
    return problems;
  }
  async function buildArchive(observation) {
    // Everything below the next lines works on a private snapshot made before the first await.
    const picked = {};
    for (const k of ['source', 'records', 'pending', 'deleted', 'active', 'legacyDeck']) {
      const d = observation && typeof observation === 'object' ? Object.getOwnPropertyDescriptor(observation, k) : undefined;
      if (!d || !('value' in d)) return { ok: false, problems: [problem('bad-observation', k)] };
      picked[k] = d.value;
    }
    const snap = snapshot(picked);
    if (snap.p) return { ok: false, problems: [snap.p] };
    const o = snap.v;
    if (!Array.isArray(o.records) || !Array.isArray(o.pending) || !Array.isArray(o.deleted)) return { ok: false, problems: [problem('bad-observation')] };
    const a = {
      format: FORMAT, archiveVersion: VERSION,
      source: o.source && typeof o.source === 'object' ? { db: o.source.db, dbVersion: o.source.dbVersion, store: o.source.store } : null,
      records: [...o.records].sort((x, y) => cmp(String(x && x.id), String(y && y.id))),
      pending: [...o.pending].sort((x, y) => cmp(String(x && x[0]), String(y && y[0]))), deleted: [...o.deleted].sort((x, y) => cmp(String(x && x[0]), String(y && y[0]))),
      active: o.active, legacyDeck: o.legacyDeck, counts: { records: o.records.length, pending: o.pending.length, deleted: o.deleted.length },
    };
    const problems = checkStructure(a, { forBuild: true });
    if (problems.length) return { ok: false, problems };
    a.hash = await hashOf(a);
    deepFreeze(a);
    const text = JSON.stringify(a);
    if (utf8Length(text) > LIMITS.totalBytes) return { ok: false, problems: [problem('too-large')] };
    return { ok: true, archive: a, text, fingerprint: a.hash };
  }
  async function validateArchiveText(text) {
    if (typeof text !== 'string') return { ok: false, problems: [problem('not-text')] };
    if (utf8Length(text) > LIMITS.totalBytes) return { ok: false, problems: [problem('too-large')] };
    let a;
    try { a = parseJson(text); } catch (error) { return { ok: false, problems: [error.problem || problem('bad-json')] }; }
    if (!a || typeof a !== 'object' || Array.isArray(a)) return { ok: false, problems: [problem('not-an-object')] };
    const keys = Object.keys(a);
    if (keys.length !== ENVELOPE_KEYS.length || ENVELOPE_KEYS.some(k => !hasOwn(a, k))) return { ok: false, problems: [problem('bad-envelope')] };
    if (a.format !== FORMAT) return { ok: false, problems: [problem('wrong-format')] };
    if (a.archiveVersion !== VERSION) return { ok: false, problems: [problem('unsupported-version', String(a.archiveVersion).slice(0, 40))] };
    const problems = checkStructure(a, { forBuild: false });
    if (problems.length) return { ok: false, problems };
    if (typeof a.hash !== 'string' || a.hash !== await hashOf(a)) return { ok: false, problems: [problem('hash-mismatch')] };
    return { ok: true, archive: deepFreeze(a), fingerprint: a.hash };
  }

  // ---- staging: inert data in a fixed, separately named synthetic database, one creation transaction, add only ----
  const entriesOf = a => [
    ...a.pending.map(([key, raw]) => ({ key, kind: 'pending', raw })), ...a.deleted.map(([key, raw]) => ({ key, kind: 'deleted', raw })),
    ...(a.active === null ? [] : [{ key: ACTIVE_KEY, kind: 'active', raw: a.active }]), ...(a.legacyDeck === null ? [] : [{ key: LEGACY_KEY, kind: 'legacyDeck', raw: a.legacyDeck }]),
  ];
  const expectedMeta = a => ({ k: 'archive', hash: a.hash, counts: a.counts, source: a.source, archiveVersion: a.archiveVersion });
  // Takes archive TEXT only. The text is fully validated (limits, strict reader, hash) and staged from a private frozen copy, so nothing the caller keeps can change what is written.
  // The target database name is fixed; there is no way to point this at another database.
  async function stageArchive(archiveText) {
    const idb = globalThis.indexedDB;
    const checked = await validateArchiveText(archiveText);
    if (!checked.ok) throw Object.assign(new Error('Invalid archive'), { code: 'invalid-archive', problems: checked.problems });
    const archive = deepFreeze(checked.archive), name = STAGING_DB;
    return new Promise((resolve, reject) => {
      const err = (code, message) => reject(Object.assign(new Error(message || code), { code }));
      let request;
      try { request = idb.open(name, 1); } catch { err('stage-failed'); return; }
      let created = false, aborted = null;
      request.onupgradeneeded = event => {
        const tx = request.transaction;
        if (event.oldVersion > 0) { aborted = 'staging-exists'; try { tx.abort(); } catch { /* aborting */ } return; }
        created = true;
        const db = request.result;
        const records = db.createObjectStore('records', { keyPath: 'id' });
        const entries = db.createObjectStore('entries', { keyPath: 'key' });
        const meta = db.createObjectStore('meta', { keyPath: 'k' });
        const fail = e => { aborted = aborted || 'stage-failed'; e?.preventDefault?.(); try { tx.abort(); } catch { /* aborting */ } };
        for (const r of archive.records) { const q = records.add(r); q.onerror = fail; }
        for (const e of entriesOf(archive)) { const q = entries.add(e); q.onerror = fail; }
        const q = meta.add(expectedMeta(archive)); q.onerror = fail;
      };
      request.onerror = event => {
        event.preventDefault?.();
        const e = request.error;
        err(aborted || (e && e.name === 'VersionError' ? 'staging-exists' : 'stage-failed'), e && e.message);
      };
      request.onblocked = () => err('stage-failed', 'blocked');
      request.onsuccess = () => {
        const db = request.result; db.close();
        if (!created) { err('staging-exists'); return; }   // an existing database was opened without a creation: it is somebody else's and untouched
        resolve({ ok: true, fingerprint: archive.hash });
      };
    });
  }
  // Re-read the entire staged payload from the fixed staging database and compare it with the archive text, strictly: exact stores, exact version, every record,
  // every entry (unknown kinds or extra entries fail), and the complete metadata row.
  async function verifyStaged(archiveText) {
    const idb = globalThis.indexedDB;
    const checked = await validateArchiveText(archiveText);
    if (!checked.ok) return { ok: false, problems: [problem('invalid-archive')] };
    const archive = checked.archive, name = STAGING_DB;
    return new Promise(resolve => {
      const bad = code => resolve({ ok: false, problems: [problem(code)] });
      let request;
      try { request = idb.open(name); } catch { bad('stage-unreadable'); return; }
      request.onerror = () => bad('stage-unreadable');
      request.onupgradeneeded = () => { try { request.transaction.abort(); } catch { /* nothing */ } };
      request.onsuccess = () => {
        const db = request.result;
        const names = [...db.objectStoreNames].sort();
        if (db.version !== 1 || names.join(',') !== 'entries,meta,records') { db.close(); bad('staged-mismatch'); return; }
        try {
          const tx = db.transaction(['records', 'entries', 'meta'], 'readonly');
          const out = {};
          for (const s of ['records', 'entries', 'meta']) tx.objectStore(s).getAll().onsuccess = e => { out[s] = e.target.result; };
          tx.oncomplete = () => {
            db.close();
            const expectedEntries = entriesOf(archive);
            const sortE = list => [...list].sort((x, y) => cmp(x.key, y.key));
            const same = canon(sortRecords(out.records)) === canon(sortRecords(archive.records)) &&
              canon(sortE(out.entries)) === canon(sortE(expectedEntries)) &&
              out.meta.length === 1 && canon(out.meta[0]) === canon(expectedMeta(archive));
            resolve(same ? { ok: true } : { ok: false, problems: [problem('staged-mismatch')] });
          };
          tx.onerror = tx.onabort = () => { db.close(); bad('stage-unreadable'); };
        } catch { db.close(); bad('stage-unreadable'); }
      };
    });
  }
  const sortRecords = list => [...list].sort((x, y) => cmp(x.id, y.id));
  // The capture is only evidence for what was observed. A later capture with a different fingerprint invalidates the archive; the same fingerprint does not prove nothing changed in between.
  async function observationChanged(first, second) {
    const [a, b] = await Promise.all([buildArchive(first), buildArchive(second)]);
    return !(a.ok && b.ok && a.fingerprint === b.fingerprint);
  }
  return { discoverPresence, REVERSE, captureObservation, captureBase, GUARD, buildArchive, validateArchiveText, stageArchive, verifyStaged, observationChanged, parseJson, checkFaithful, canon, LIMITS, constants: { FORMAT, VERSION, STAGING_DB, PENDING_PREFIXES, DELETED_PREFIX, ACTIVE_KEY, LEGACY_KEY } };
});
