/* Presentation Studio cloud journal (experimental, cloud mode only). A SEPARATE tiny IndexedDB database, never the project library:
   it does not touch ai-studio-presentations, its version, project-store, localStorage keys or any document. It records, per
   (origin, account namespace, local project): the confirmed cloud link and at most one pending request (exact payload, target, expected revision,
   operation id). No session secret is ever stored here. The account namespace is an opaque hash the server returns for the authenticated session.
   The journal is opened only after the user presses a cloud button. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioCloudJournal = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DB_NAME = 'ai-studio-cloud-journal', STORE = 'entries';
  const entryKey = (origin, ns, localProjectId) => [origin, ns, localProjectId].join('|');
  function open(idb) {
    const factory = idb || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    return new Promise((resolve, reject) => {
      if (!factory) { reject(new Error('journal-unavailable')); return; }
      let req;
      try { req = factory.open(DB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'key' }); };
      req.onerror = () => reject(req.error || new Error('journal-unavailable'));
      req.onblocked = () => reject(new Error('journal-blocked'));
      req.onsuccess = () => {
        const db = req.result;
        const run = (mode, fn) => new Promise((res, rej) => {
          let tx; try { tx = db.transaction(STORE, mode); } catch (e) { rej(e); return; }
          const out = fn(tx.objectStore(STORE));
          tx.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
          tx.onerror = () => rej(tx.error || new Error('journal-write-failed'));
          tx.onabort = () => rej(tx.error || new Error('journal-write-failed'));
        });
        resolve({
          get: (key) => run('readonly', (s) => s.get(key)),
          // put resolves only after the transaction committed, so a caller can rely on "durable before network send"
          put: (entry) => run('readwrite', (s) => s.put(entry)),
          del: (key) => run('readwrite', (s) => s.delete(key)),
          all: () => run('readonly', (s) => s.getAll()),
          close: () => db.close(),
        });
      };
    });
  }
  return { open, entryKey, DB_NAME };
});
