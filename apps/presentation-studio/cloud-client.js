/* Presentation Studio cloud client (experimental, test mode). Browser-side wrapper over the project API.
   Plain fetch, no storage of its own, no automatic retry, no background sync, no upload unless a caller asks. Every mutating call carries a caller-chosen
   Idempotency-Key, so a retry after a lost reply is safe. It never touches local projects: callers decide what to do with a result. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioCloud = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const BASE = '/api/v1/projects';

  function newOperationId() {
    const a = new Uint8Array(12);
    (typeof crypto !== 'undefined' ? crypto : require('node:crypto').webcrypto).getRandomValues(a);
    return 'op-' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic id: the same target, expected revision and content always give the same key (SHA-256, first 40 hex digits).
  async function contentOperationId(parts) {
    const bytes = new TextEncoder().encode(JSON.stringify(parts));
    const c = typeof crypto !== 'undefined' && crypto.subtle ? crypto : require('node:crypto').webcrypto;
    const d = new Uint8Array(await c.subtle.digest('SHA-256', bytes));
    return 'op-' + Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  }
  function kindOf(status, body) {
    if (status === 401) return 'unauthenticated';
    if (status === 409 && body && body.error === 'conflict') return 'conflict';
    if (status === 413) return 'too-large';
    if (status === 404) return 'not-found';
    if (status === 503) return 'unavailable';
    if (status >= 400 && status < 500) return 'rejected';
    return 'server';
  }
  function createCloudClient(options) {
    const f = (options && options.fetchImpl) || ((...a) => fetch(...a));
    async function call(method, path, body, opId) {
      let res;
      try {
        res = await f(path, {
          method, credentials: 'same-origin',
          headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(opId ? { 'idempotency-key': opId } : {}) },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch { return { ok: false, kind: 'network' }; } // outcome unknown for a write: the caller retries with the SAME operation id
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.ok && data) return { ok: true, data };
      if (res.ok) return { ok: false, kind: 'network' };
      return { ok: false, kind: kindOf(res.status, data), status: res.status, headRevision: data && Number.isInteger(data.headRevision) ? data.headRevision : undefined };
    }
    return {
      session: () => call('GET', '/api/v1/session'),
      list: () => call('GET', BASE),
      open: (id) => call('GET', BASE + '/' + encodeURIComponent(id)),
      create: (document, opId) => call('POST', BASE, { document }, opId),
      save: (id, expectedRevision, document, opId) => call('PUT', BASE + '/' + encodeURIComponent(id), { expectedRevision, document }, opId),
    };
  }
  return { createCloudClient, newOperationId, contentOperationId };
});
