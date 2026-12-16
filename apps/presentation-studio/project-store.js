/* Local project library. IndexedDB; no external services, SDKs or model quota. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioProjects = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const DB_NAME = 'ai-studio-presentations';
  // The version change closes older connections and prevents them from reopening the library.
  const DB_VERSION = 5;
  const STORE = 'projects';
  const LEGACY_KEY = 'ai-studio:presentations:v1';
  const LEGACY_RECEIPT_PREFIX = 'ai-studio:legacy-imported:v1:';
  const LEGACY_TOMBSTONE_PREFIX = 'ai-studio:legacy-deleted:v1:';
  const LEGACY_DECISION_PREFIX = 'ai-studio:legacy-decision:v1:';
  const LEGACY_LOCK = 'ai-studio:legacy-recovery:v1';
  const ACTIVE_KEY = 'ai-studio:active-project:v1';
  // One synchronous slot for the newest edit whose IndexedDB save has not landed (IndexedDB cannot finish while a page unloads).
  // Same-origin localStorage, this browser only, no network. It is bound to the saved version it was based on (updatedAt string identity, never a clock comparison).
  // v4 slots hold schema 2 documents. Builds that only know schema 1 read only the v3 prefix, so they can never see, rewrite or remove a v4 slot.
  // v5 slots hold schema 3 documents (rich text runs). Builds that know only schema 1 read v3 slots and builds that know up to schema 2 read v3 and v4 slots, so none of them can see, rewrite or remove a v5 slot.
  // v6 isolates new pending edits from builds that only understand schemas 1 through 3.
  // v7 isolates pending edits from builds that cannot read list paragraphs.
  // v8 holds ONLY schema 6 documents (motion). Builds that stop at schema 5 never scan v8, so they cannot see, rewrite or remove such a slot.
  // v10 holds ONLY schema 8 documents (click-start entrances). Builds that stop at schema 7 never scan v10.
  const PENDING_V10_PREFIX = 'ai-studio:unsaved-edit:v10:';
  const PENDING_V9_PREFIX = 'ai-studio:unsaved-edit:v9:';
  const PENDING_V8_PREFIX = 'ai-studio:unsaved-edit:v8:';
  const PENDING_PREFIX = 'ai-studio:unsaved-edit:v7:';
  const V6_PENDING_PREFIX = 'ai-studio:unsaved-edit:v6:';
  const V5_PENDING_PREFIX = 'ai-studio:unsaved-edit:v5:';
  const LEGACY_PENDING_PREFIX = 'ai-studio:unsaved-edit:v3:';
  const V4_PENDING_PREFIX = 'ai-studio:unsaved-edit:v4:';
  const PENDING_PREFIXES = [PENDING_V10_PREFIX, PENDING_V9_PREFIX, PENDING_V8_PREFIX, PENDING_PREFIX, V6_PENDING_PREFIX, V5_PENDING_PREFIX, V4_PENDING_PREFIX, LEGACY_PENDING_PREFIX];
  const SNAPSHOT_FIELDS = ['legacy', 'previous', 'priorSchema3', 'priorSchema4'];
  // Deleting a project leaves only its id (no content) so a stale tab cannot silently recreate it by autosaving.
  const DELETED_PREFIX = 'ai-studio:deleted-project:v1:';
  // RG1 (copied): optional guard wrapping the DEFAULT storage too, so internal paths that omit the storage argument (save/remove deletion marker, clearPending) are guarded, not only explicitly passed storage.
  let storageGuard = null;
  function setStorageGuard(fn) { storageGuard = typeof fn === 'function' ? fn : null; }
  const defaultStorage = () => (typeof localStorage === 'undefined' ? null : (storageGuard ? storageGuard(localStorage) : localStorage));
  function isDeleted(projectId, storage = defaultStorage()) {
    try { return storage?.getItem(DELETED_PREFIX + projectId) === '1'; } catch { return false; }
  }
  const deletedError = () => Object.assign(new Error('This project was deleted in another tab'), { code: 'deleted' });
  let cachedDatabase = null;

  const validDocument = value =>
    value && typeof value === 'object' && [1, 2, 3, 4, 5, 6, 7, 8].includes(value.schemaVersion) &&
    typeof value.title === 'string' && Array.isArray(value.slides) &&
    value.slides.length > 0 && value.slides.length <= 100;

  function id() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'deck-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  }

  // Held-library inspection. This build never upgrades an existing older library: opening at DB_VERSION would lock older builds out, so open() refuses it and
  // the upgrade transaction aborts on any existing store. The inventory below only supports read-only inspection and backup verification; verification
  // approves nothing and enables no upgrade.
  function canon(value) {
    if (Array.isArray(value)) return '[' + value.map(canon).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canon(value[k])).join(',') + '}';
    return JSON.stringify(value === undefined ? null : value);
  }
  async function installedVersion() {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return { status: 'unknown' };
    try {
      const hit = (await indexedDB.databases()).find(item => item && item.name === DB_NAME);
      return hit && Number.isInteger(hit.version) ? { status: 'present', version: hit.version } : { status: hit ? 'unknown' : 'absent' };
    } catch { return { status: 'unknown' }; }
  }
  // Everything a future upgrade must not lose track of: every stored record exactly as saved, every pending slot as raw bytes, every deletion marker.
  function localInventory(storage, version, records) {
    const pending = [];
    const deleted = [];
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (typeof key !== 'string') continue;
        if (PENDING_PREFIXES.some(prefix => key.startsWith(prefix))) pending.push([key, storage.getItem(key)]);
        else if (key.startsWith(DELETED_PREFIX)) deleted.push([key, storage.getItem(key)]);
      }
    } catch { return null; }
    pending.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    deleted.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const sorted = records.slice().sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
    return { version, records: sorted, pending, deleted, key: canon({ version, records: sorted, pending, deleted }) };
  }
  // Read the existing library without upgrading it. Never creates a database.
  async function inspectLibrary(storage = defaultStorage()) {
    const found = await installedVersion();
    if (found.status === 'unknown') return { status: 'unverifiable' };
    if (found.status === 'absent') return { status: 'absent' };
    if (found.version >= DB_VERSION) return { status: 'current', version: found.version };
    return new Promise(resolve => {
      let request;
      try { request = indexedDB.open(DB_NAME, found.version); } catch { resolve({ status: 'unverifiable' }); return; }
      request.onupgradeneeded = () => { try { request.transaction.abort(); } catch { /* nothing to undo */ } };
      request.onerror = () => resolve({ status: 'unverifiable' });
      request.onblocked = () => resolve({ status: 'unverifiable' });
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        if (!db.objectStoreNames.contains(STORE)) { db.close(); resolve({ status: 'unverifiable' }); return; }
        const all = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
        all.onsuccess = () => {
          db.close();
          const inventory = localInventory(storage, found.version, all.result);
          resolve(inventory ? { status: 'older', inventory } : { status: 'unverifiable' });
        };
        all.onerror = () => { db.close(); resolve({ status: 'unverifiable' }); };
      };
    });
  }
  // What stops an upgrade until a supported archive exists: history snapshots, pending edits and anything an old build could not read back from a per-project file.
  const HISTORY_FIELDS = ['legacy', 'previous', 'priorSchema3', 'priorSchema4'];
  function protectedState(inventory) {
    const history = inventory.records.filter(r => HISTORY_FIELDS.some(f => r[f] !== undefined)).map(r => r.id);
    const unreadable = inventory.records.filter(r => !r.document || !Number.isInteger(r.document.schemaVersion) || r.document.schemaVersion > 4).map(r => r.id);
    return { history, pending: inventory.pending.map(item => item[0]), unreadable, blocked: history.length > 0 || inventory.pending.length > 0 || unreadable.length > 0 };
  }
  // Text of the per-project backup file: the stored document exactly, in the format every older build can import.
  const backupText = record => JSON.stringify(record.document, null, 2);
  // Compare selected files against the frozen inventory. Every project needs exactly one matching file; extras, repeats and changed content are refused.
  function verifyBackups(inventory, files) {
    const problems = [];
    const unmatched = inventory.records.map(r => ({ id: r.id, title: r.document && r.document.title, form: canon(r.document) }));
    const parsed = [];
    for (const file of files) {
      let doc;
      try { doc = JSON.parse(file.text); } catch { problems.push({ file: file.name, reason: 'unreadable' }); continue; }
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) { problems.push({ file: file.name, reason: 'unreadable' }); continue; }
      parsed.push({ name: file.name, form: canon(doc) });
    }
    for (const item of parsed) {
      const at = unmatched.findIndex(u => u.form === item.form);
      if (at < 0) problems.push({ file: item.name, reason: 'no-matching-project' });
      else unmatched.splice(at, 1);
    }
    for (const missing of unmatched) problems.push({ project: missing.id, title: missing.title, reason: 'missing' });
    return { ok: problems.length === 0 && files.length === inventory.records.length, problems };
  }
  let opening = null;
  function open() {
    if (cachedDatabase) return Promise.resolve(cachedDatabase);
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable in this browser'));
    if (!opening) opening = openChecked().finally(() => { opening = null; });
    return opening;
  }
  // This build never upgrades an existing older library. A library at a lower version is refused before the open, and if one appears between the
  // version probe and the open (an older tab creating it), the upgrade transaction itself aborts before any change.
  async function openChecked() {
    const found = await installedVersion();
    if (found.status === 'unknown') throw Object.assign(new Error('Cannot read the installed project library version, so it was not opened'), { code: 'upgrade-unverifiable' });
    if (found.status === 'present' && found.version < DB_VERSION) throw Object.assign(new Error('The project library is in an older format; this build does not upgrade it'), { code: 'upgrade-required' });
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      let refused = false;
      request.onupgradeneeded = event => {
        if (event.oldVersion > 0) { refused = true; try { request.transaction.abort(); } catch { /* already aborting */ } return; }
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      request.onerror = () => {
        const error = request.error || new Error('Cannot open project library');
        // A library written by a newer build (higher DB version) cannot be opened by this one: say so, never reset or recreate it.
        reject(Object.assign(new Error(error.message || 'Cannot open project library'), { code: refused ? 'upgrade-required' : error.name === 'VersionError' ? 'newer-library' : 'open-failed' }));
      };
      let blocked = false;
      request.onblocked = () => { blocked = true; reject(Object.assign(new Error('Close other AI Studio tabs and reload this page'), { code: 'blocked' })); };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) { db.close(); return; }
        db.onversionchange = () => { db.close(); cachedDatabase = null; };
        cachedDatabase = db;
        resolve(db);
      };
    });
  }

  // RG1 (copied): optional async gate awaited before EVERY library/motion transaction (each can create the database), so an internal await->write inside resolvePending/migrate/remove/restore is re-checked, not only the outer call.
  let writeGate = null;
  function setWriteGate(fn) { writeGate = typeof fn === 'function' ? fn : null; }
  async function operate(mode, action, onResult = value => value) {
    if (writeGate) await writeGate(mode);
    const db = await open();
    return new Promise((resolve, reject) => {
      let result;
      let tx;
      try { tx = db.transaction(STORE, mode); }
      catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Project transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Project transaction aborted'));
      try {
        const objects = tx.objectStore(STORE);
        const request = action(objects);
        request.onsuccess = () => {
          try { result = onResult(request.result, objects); }
          catch (error) { reject(error); tx.abort(); }
        };
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  function requireDocument(document) {
    if (!validDocument(document)) throw new TypeError('Project must contain a version 1, 2, 3, 4, 5 or 6 editable slide document');
  }

  // One transaction: read the stored record, then write the new one. Keep the exact stored documents when crossing schema versions.
  async function putKeepingLegacy(entry) {
    if (writeGate) await writeGate('readwrite');
    const db = await open();
    await new Promise((resolve, reject) => {
      let tx;
      try { tx = db.transaction(STORE, 'readwrite'); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Project transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Project transaction aborted'));
      const objects = tx.objectStore(STORE);
      const read = objects.get(entry.id);
      read.onsuccess = () => {
        const previous = read.result;
        const oldVersion = previous?.document?.schemaVersion;
        for (const [index, field] of SNAPSHOT_FIELDS.entries()) {
          const version = index + 1;
          if (previous?.[field] !== undefined) entry[field] = previous[field];
          else if (oldVersion === version && entry.document.schemaVersion > version) entry[field] = previous.document;
        }
        if (previous?.legacyImport) entry.legacyImport = previous.legacyImport;
        if (previous?.createdInLibrary) entry.createdInLibrary = true;
        objects.put(entry);
      };
    });
  }

  // The schema 1 document a record held before its first save at schema 2 or later, or null. Returned as a fresh copy.
  async function restoreLegacy(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    const entry = await operate('readonly', store => store.get(projectId));
    return entry && entry.legacy !== undefined ? structuredClone(entry.legacy) : null;
  }

  // The schema 2 document a record held before its first save at schema 3 or later, or null. Returned as a fresh copy.
  async function restorePrevious(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    const entry = await operate('readonly', store => store.get(projectId));
    return entry && entry.previous !== undefined ? structuredClone(entry.previous) : null;
  }

  async function restorePriorSchema3(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    const entry = await operate('readonly', store => store.get(projectId));
    return entry && entry.priorSchema3 !== undefined ? structuredClone(entry.priorSchema3) : null;
  }

  async function restorePriorSchema4(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    const entry = await operate('readonly', store => store.get(projectId));
    return entry && entry.priorSchema4 !== undefined ? structuredClone(entry.priorSchema4) : null;
  }

  // Schema 6 (motion) decks live in their OWN IndexedDB database, never in the project library. A cached older tab still holds the library at version 5 and
  // would overwrite a schema 6 head written to the same record with its stale schema 1 to 5 copy. Older builds do not know this database at all, so they cannot
  // see, rewrite or remove its records, and the library record of the same id stays exactly as the older build last wrote it. While a motion record exists for an
  // id it IS the head; saving the deck without motion writes the library record and then removes the motion record. The database is created only by the first
  // schema 6 save, and nothing here opens or changes the library database, its version or its held-state checks.
  const MOTION_DB = 'ai-studio-presentations-motion';
  const MOTION_STORE = 'projects';
  let motionPromise = null;
  async function motionExists() {
    if (motionPromise) return true;
    try { return typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).some(d => d && d.name === MOTION_DB) : false; }
    catch { return false; }
  }
  function openMotion() {
    if (!motionPromise) motionPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(MOTION_DB, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(MOTION_STORE)) request.result.createObjectStore(MOTION_STORE, { keyPath: 'id' }); };
      request.onerror = () => { motionPromise = null; reject(request.error || new Error('Motion library could not be opened')); };
      request.onblocked = () => { motionPromise = null; reject(new Error('Motion library is blocked by another tab')); };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); motionPromise = null; }; resolve(request.result); };
    });
    return motionPromise;
  }
  async function motionOperate(mode, action) {
    if (writeGate) await writeGate(mode);
    const db = await openMotion();
    return new Promise((resolve, reject) => {
      let result, tx;
      try { tx = db.transaction(MOTION_STORE, mode); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Motion transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Motion transaction aborted'));
      const request = action(tx.objectStore(MOTION_STORE));
      request.onsuccess = () => { result = request.result; };
    });
  }
  const motionGet = id => motionOperate('readonly', store => store.get(id));
  const motionDelete = id => motionOperate('readwrite', store => store.delete(id));
  // LAB ONLY: schema7 heads isolated from every older library/motion writer. New readers prefer them.
  const INSETS_DB = 'ai-studio-presentations-insets-schema7';
  const INSETS_STORE = 'projects';
  let insetsPromise = null;
  async function insetsExists() {
    if (insetsPromise) return true;
    if(typeof indexedDB==='undefined')return false;
    if(typeof indexedDB.databases!=='function')throw recoveryError('schema7-discovery-unavailable','Cannot determine whether a schema7 head exists');
    try {return (await indexedDB.databases()).some(d=>d&&d.name===INSETS_DB)}
    catch {throw recoveryError('schema7-discovery-unavailable','Cannot determine whether a schema7 head exists') }
  }
  function openInsets() {
    if (!insetsPromise) insetsPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(INSETS_DB, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(INSETS_STORE)) request.result.createObjectStore(INSETS_STORE, { keyPath: 'id' }); };
      request.onerror = () => { insetsPromise = null; reject(request.error || new Error('Insets library could not be opened')); };
      request.onblocked = () => { insetsPromise = null; reject(new Error('Insets library is blocked by another tab')); };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); insetsPromise = null; }; resolve(request.result); };
    });
    return insetsPromise;
  }
  async function insetsOperate(mode, action) {
    if (writeGate) await writeGate(mode);
    const db = await openInsets();
    return new Promise((resolve, reject) => {
      let result, tx;
      try { tx = db.transaction(INSETS_STORE, mode); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Insets transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Insets transaction aborted'));
      const request = action(tx.objectStore(INSETS_STORE));
      request.onsuccess = () => { result = request.result; };
    });
  }
  const insetsGet = id => insetsOperate('readonly', store => store.get(id));
  const insetsDelete = id => insetsOperate('readwrite', store => store.delete(id));
  const CLICKS_DB = 'ai-studio-presentations-clicks-schema8';
  const CLICKS_STORE = 'projects';
  let clicksPromise = null;
  async function clicksExists() {
    if (clicksPromise) return true;
    if(typeof indexedDB==='undefined')return false;
    if(typeof indexedDB.databases!=='function')throw recoveryError('schema8-discovery-unavailable','Cannot determine whether a schema8 head exists');
    try {return (await indexedDB.databases()).some(d=>d&&d.name===CLICKS_DB)}
    catch {throw recoveryError('schema8-discovery-unavailable','Cannot determine whether a schema8 head exists') }
  }
  function openClicks() {
    if (!clicksPromise) clicksPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(CLICKS_DB, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(CLICKS_STORE)) request.result.createObjectStore(CLICKS_STORE, { keyPath: 'id' }); };
      request.onerror = () => { clicksPromise = null; reject(request.error || new Error('Click-start library could not be opened')); };
      request.onblocked = () => { clicksPromise = null; reject(new Error('Click-start library is blocked by another tab')); };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); clicksPromise = null; }; resolve(request.result); };
    });
    return clicksPromise;
  }
  async function clicksOperate(mode, action) {
    if (writeGate) await writeGate(mode);
    const db = await openClicks();
    return new Promise((resolve, reject) => {
      let result, tx;
      try { tx = db.transaction(CLICKS_STORE, mode); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Click-start transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Click-start transaction aborted'));
      const request = action(tx.objectStore(CLICKS_STORE));
      request.onsuccess = () => { result = request.result; };
    });
  }
  const clicksGet = id => clicksOperate('readonly', store => store.get(id));
  const clicksDelete = id => clicksOperate('readwrite', store => store.delete(id));
  // The library record of an id that has a motion head: the deck as the last older build saved it (null when the deck was created with motion).
  async function restorePriorSchema5(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    const entry = await operate('readonly', store => store.get(projectId));
    return entry && entry.document ? structuredClone(entry.document) : null;
  }

  // Every lower record a downgrade save can overwrite or delete (schema 7 insets, schema 6 motion, the library record). One combined hash covers them all; '' when none exist.
  async function lowerHashOf(projectId, insetsDb) {
    const parts = [];
    parts.push(insetsDb ? await insetsGet(projectId) : null);
    parts.push((await motionExists()) ? await motionGet(projectId) : null);
    parts.push(await operate('readonly', store => store.get(projectId)));
    if (parts.every(r => !r)) return '';
    return docHash(parts.map(r => (r && r.document ? docHash(r.document) : '')));
  }
  // A lower-schema save first marks the schema 8 head superseded IN the head record (so no older writer's later save can revive it), then writes the lower record, then deletes the head (best effort). A failed lower write puts the head back unmarked.
  async function liveClicksHead(projectId) {
    if (!(await clicksExists())) return null;
    const head = await clicksGet(projectId);
    return head && !head.superseded ? head : null;
  }
  let clicksDropFailureCount = 0;
  async function dropClicksHead(projectId) {
    try { await clicksDelete(projectId); }
    catch (error) {
      clicksDropFailureCount += 1;
      try { console.warn('ai-studio: superseded schema 8 head could not be deleted (' + clicksDropFailureCount + ' failures this session); it stays hidden by its marker', error && error.message); } catch { /* no console */ }
    }
  }

  async function save(document,projectId,storage=defaultStorage(),options={}) {
    if(!locksAvailable())throw recoveryError('schema7-lock-unavailable','This browser cannot safely coordinate schema7 saves');
    return globalThis.navigator.locks.request('ai-studio:schema7-save:'+projectId,()=>saveLocked(document,projectId,storage,options));
  }
  async function saveLocked(document, projectId, storage, options) {
    requireDocument(document);
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    if (isDeleted(projectId, storage)) throw deletedError();
    const explicit=(h)=>!!(options&&options.explicitDowngrade===true&&typeof options.expectedHead==='string'&&options.expectedHead===docHash(h.document));
    const insetsDb=await insetsExists(); // schema 7 discovery first: its failure code is unchanged
    const head8=await liveClicksHead(projectId);
    const hadStale=!head8&&(await clicksExists())&&!!(await clicksGet(projectId));
    if(head8&&document.schemaVersion<8){
      const lowerHash=await lowerHashOf(projectId,insetsDb);
      const bothMatch=explicit(head8)&&(lowerHash===''||options.expectedLower===lowerHash);
      if(!bothMatch)
        throw Object.assign(recoveryError('schema8-downgrade-conflict','A schema8 head exists. Reload it or explicitly downgrade the matching heads'),{headHash:docHash(head8.document),lowerHash,headDocument:head8.document});
    }
    const head=insetsDb?await insetsGet(projectId):null;
    // An explicit downgrade confirmed against the schema 8 head also covers the older schema 7 head it sits on.
    if(head&&document.schemaVersion<7&&!(head8&&explicit(head8))&&!explicit(head))
      throw Object.assign(recoveryError('schema7-downgrade-conflict','A schema7 head exists. Reload it or explicitly downgrade the matching head'),{headHash:docHash(head.document)});
    const entry = projectRecord(projectId, document);
    const restoreHead=async()=>{try{await clicksOperate('readwrite',store=>store.put(head8))}catch{/* the head stays marked; the next load shows the lower record */}};
    if(head8&&document.schemaVersion<8)await clicksOperate('readwrite',store=>store.put({...head8,superseded:true}));
    if (document.schemaVersion === 8) {
      await clicksOperate('readwrite', store => store.put(entry));
      if (isDeleted(projectId, storage)) { await clicksDelete(projectId); throw deletedError(); }
      return entry;
    }
    try {
    if (document.schemaVersion === 7) {
      await insetsOperate('readwrite', store => store.put(entry));
      if (isDeleted(projectId, storage)) { await insetsDelete(projectId); throw deletedError(); }
      if (head8||hadStale) await dropClicksHead(projectId);
      return entry;
    }
    if (document.schemaVersion === 6) {
      await motionOperate('readwrite', store => store.put(entry));
      if (isDeleted(projectId, storage)) { await motionDelete(projectId); throw deletedError(); }
      if (await insetsExists()) await insetsDelete(projectId);
      if (head8||hadStale) await dropClicksHead(projectId);
      return entry;
    }
    await putKeepingLegacy(entry);
    if (await motionExists()) await motionDelete(projectId);
    if (await insetsExists()) await insetsDelete(projectId);
    if (head8||hadStale) await dropClicksHead(projectId);
    // A delete in another tab may land between the check and the write: undo our write so the deletion stands.
    if (isDeleted(projectId, storage)) { await operate('readwrite', store => store.delete(projectId)); throw deletedError(); }
    return entry;
    } catch (error) {
      if (head8 && document.schemaVersion < 8 && !(error && error.code === 'deleted')) await restoreHead();
      throw error;
    }
  }

  // K180: library titles are cleaned and capped here too, independent of the editor (the store never trusts its caller).
  const richText = () => { try { if (typeof require === 'function') return require('./richtext.js'); } catch (e) { /* fall through */ } return typeof window !== 'undefined' ? window.AIStudioRich : null; };
  // Same rules as richtext.js cleanText, kept here so the store cleans titles even when richtext.js is not loaded (a test asserts both agree).
  const fallbackClean = t => t.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').normalize('NFC');
  const cleanTitle = value => { const t = typeof value === 'string' ? value : ''; const R = richText(); const c = R ? R.cutText(t, 90) : fallbackClean(t).slice(0, 90); return c.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, ''); };
  function projectRecord(projectId, document) {
    return { id: projectId, title: cleanTitle(document.title), locale: document.locale,
      updatedAt: new Date().toISOString(), document };
  }

  async function create(document) {
    requireDocument(document);
    const entry = { ...projectRecord(id(), document), createdInLibrary: true };
    if (document.schemaVersion === 8) await clicksOperate('readwrite', store => store.put(entry));
    else if (document.schemaVersion === 7) await insetsOperate('readwrite', store => store.put(entry));
    else if (document.schemaVersion === 6) await motionOperate('readwrite', store => store.put(entry));
    else await operate('readwrite', objects => objects.put(entry));
    return entry.id;
  }

  async function load(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    // Discovery of the older schema 7 database runs first so its failure code and fail-closed behavior are unchanged.
    const insetsDb = await insetsExists();
    { const head = await liveClicksHead(projectId); if (head) return head; }
    if (insetsDb) { const head = await insetsGet(projectId); if (head) return head; }
    if (await motionExists()) { const head = await motionGet(projectId); if (head) return head; }
    const entry = await operate('readonly', store => store.get(projectId));
    return entry || null;
  }

  async function listWithoutInsets() {
    const entries = await operate('readonly', store => store.getAll());
    const summaries = projectSummaries(entries);
    if (!(await motionExists())) return summaries;
    const heads = await motionOperate('readonly', store => store.getAll());
    if (!heads.length) return summaries;
    const inLibrary = new Set(entries.map(e => e.id));
    const merged = new Map(summaries.map(x => [x.id, x]));
    for (const x of projectSummaries(heads)) merged.set(x.id, { ...x, hasPriorSchema5: inLibrary.has(x.id) });
    return [...merged.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async function listWithoutClicks() {
    const summaries=await listWithoutInsets();
    if(!(await insetsExists()))return summaries;
    const heads=await insetsOperate('readonly',store=>store.getAll());
    const merged=new Map(summaries.map(x=>[x.id,x]));
    for(const x of projectSummaries(heads))merged.set(x.id,x);
    return [...merged.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }
  async function list() {
    const summaries=await listWithoutClicks();
    if(!(await clicksExists()))return summaries;
    const all=await clicksOperate('readonly',store=>store.getAll());
    const heads=[];
    for(const h of all){if(!h.superseded)heads.push(h)}
    const merged=new Map(summaries.map(x=>[x.id,x]));
    for(const x of projectSummaries(heads))merged.set(x.id,x);
    return [...merged.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }

  function projectSummaries(entries) {
    return entries.filter(entry => !entry.legacyReview).map(({ id, title, locale, updatedAt, legacy, previous, priorSchema3, priorSchema4 }) => ({ id, title: cleanTitle(title), locale, updatedAt, hasLegacy: legacy !== undefined, hasPrevious: previous !== undefined, hasPriorSchema3: priorSchema3 !== undefined, hasPriorSchema4: priorSchema4 !== undefined, hasPriorSchema5: false }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async function remove(projectId, storage = defaultStorage()) {
    if (typeof projectId !== 'string' || !projectId) throw new TypeError('Project ID is required');
    return await withLegacyLock(async () => {
      // The motion head is only destroyed AFTER the durable deletion marker exists for this id, so a refused marker keeps everything and a stale writer cannot resurrect it.
      const hasMotionHead=(await motionExists())&&!!(await motionGet(projectId));
      const hasInsetsHead=(await insetsExists())&&!!(await insetsGet(projectId));
      const hasClicksHead=(await clicksExists())&&!!(await clicksGet(projectId));
      const hasHead=hasMotionHead||hasInsetsHead||hasClicksHead;
      const fallback = await readLegacyFallback(storage);
      const deletionKey = DELETED_PREFIX + projectId;
      let previousMarker;
      let guardWritten = false;
      let libraryRemoved = false, motionRemoved = false, insetsRemoved=false, clicksRemoved=false, deletedInTx = false;
      // Typed outcome for failures AFTER something was really removed: exact id, what was removed, which stage failed, and how many validated unsaved-edit payloads for this id are still kept. Never inferred from the marker.
      const tagOutcome = (err, stage) => {
        if (err && typeof err === 'object') {
          err.removedId = projectId; err.stage = stage; err.libraryRemoved = libraryRemoved; err.motionRemoved = motionRemoved;
          err.insetsRemoved=insetsRemoved;err.clicksRemoved=clicksRemoved;err.committed = libraryRemoved || motionRemoved || insetsRemoved || clicksRemoved; err.motionPending = hasMotionHead && !motionRemoved;err.insetsPending=hasInsetsHead&&!insetsRemoved;err.clicksPending=hasClicksHead&&!clicksRemoved;
          try { err.pendingPayloads = listPending(storage).filter(item => item.slot && item.slot.id === projectId).length; } catch { err.pendingPayloads = null; }
        }
        return err;
      };
      try {
        await operate('readwrite', objects => objects.get(projectId), (entry, objects) => {
          if (!entry) return;
          ensureCurrentFallback(storage, fallback);
          if (fallback) {
            const related = hasFallbackProvenance(entry, fallback);
            if (related || (!entry.legacyImport && !entry.createdInLibrary)) {
              const decision = readDecision(storage, fallback);
              const reason = related ? 'deleted-project' : 'unprovenanced-deletion';
              if (!related && decision?.intendedId) {
                writeDecision(storage, fallback, reason, decision.operation, decision.intendedId);
              } else {
                writeDecision(storage, fallback, reason, 'review');
              }
            }
          }
          try {
            previousMarker = storage.getItem(deletionKey);
            storage.setItem(deletionKey, '1');
            guardWritten = true;
          } catch {
            throw recoveryError('delete-guard-failed', 'Browser storage refused the deletion marker. The project was kept');
          }
          objects.delete(projectId);
          deletedInTx = true;
        });
        libraryRemoved = deletedInTx;
      } catch (error) {
        if (guardWritten && previousMarker !== '1') {
          try {
            if (previousMarker == null) storage.removeItem(deletionKey);
            else storage.setItem(deletionKey, previousMarker);
          } catch { /* The recovery decision and fallback remain available. */ }
        }
        throw error;
      }
      if (hasHead && !guardWritten) {
        // Motion-only id: no library record ran the guard above, so write the marker here, before the head is deleted.
        try { previousMarker = storage.getItem(deletionKey); storage.setItem(deletionKey, '1'); guardWritten = true; }
        catch { throw recoveryError('delete-guard-failed', 'Browser storage refused the deletion marker. The project was kept'); }
      }
      if(hasMotionHead){
        try {await motionDelete(projectId);motionRemoved=true}
        catch {throw tagOutcome(recoveryError('delete-incomplete','A retained animation copy could not be removed. Try deleting again'),'motion-cleanup')}
      }
      if(hasInsetsHead){
        try {await insetsDelete(projectId);insetsRemoved=true}
        catch {throw tagOutcome(recoveryError('delete-incomplete','A retained schema7 copy could not be removed. Try deleting again'),'insets-cleanup')}
      }
      if(hasClicksHead){
        try {await clicksDelete(projectId);clicksRemoved=true}
        catch {throw tagOutcome(recoveryError('delete-incomplete','A retained schema8 copy could not be removed. Try deleting again'),'clicks-cleanup')}
      }
      if (writeGate) { try { await writeGate('cleanup'); } catch (gateError) { throw tagOutcome(gateError, 'post-commit-cleanup'); } } // fresh probe after the delete awaits, before the backup cleanup (the admitted delete is not undone; the backup is kept if presence arrived)
      for (const { page, prefix, slot } of listPending(storage)) if (slot && slot.id === projectId) clearPending(storage, page, prefix);
      return { removedId: projectId, libraryRemoved, motionRemoved, insetsRemoved, clicksRemoved };
    });
  }

  function docHash(document) {
    const text = JSON.stringify(document);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16) + ':' + text.length;
  }
  // Called just before a save starts: remember which document that save is writing, so a save that lands during unload is not mistaken for a foreign edit.
  function markInflight(storage, id, page, document) {
    const slot = readPending(storage, page);
    if (!slot || slot.id !== id) return;
    keepPending(storage, { ...slot, inflight: docHash(document) });
  }

  const PAGE_RE = /^[a-z0-9]{4,32}$/;
  const validSlot = slot =>
    !!slot && typeof slot === 'object' &&
    typeof slot.id === 'string' && slot.id.length > 0 && slot.id.length <= 128 &&
    typeof slot.baseline === 'string' && slot.baseline.length > 0 && slot.baseline.length <= 64 &&
    typeof slot.page === 'string' && PAGE_RE.test(slot.page) &&
    Number.isSafeInteger(slot.seq) && slot.seq >= 0 &&
    (slot.inflight == null || (typeof slot.inflight === 'string' && slot.inflight.length <= 40)) &&
    validDocument(slot.document);
  const slotKey = (page, prefix = PENDING_PREFIX) => prefix + page;
  // One independent slot per page. A page only ever writes, rewrites or removes its own key, so two tabs
  // can never replace each other's backup (no shared map, no read-modify-write across tabs).
  function readPending(storage, page, prefix) {
    if (prefix === undefined) { return [PENDING_PREFIX,PENDING_V8_PREFIX,PENDING_V9_PREFIX,PENDING_V10_PREFIX].map(p=>readPending(storage,page,p)).filter(Boolean).sort((a,b)=>b.seq-a.seq)[0]||null; }
    try {
      const slot = JSON.parse(storage?.getItem(slotKey(page, prefix)) || 'null');
      return validSlot(slot) && slot.page === page ? slot : null;
    } catch { return null; }
  }
  function clearPending(storage, page, prefix) {
    if (prefix === undefined) { clearPending(storage, page, PENDING_PREFIX); clearPending(storage, page, PENDING_V8_PREFIX);clearPending(storage,page,PENDING_V9_PREFIX);clearPending(storage,page,PENDING_V10_PREFIX); return; }
    try { storage?.removeItem(slotKey(page, prefix)); } catch { /* nothing to clear */ }
  }
  // Returns false when the browser refuses the write (quota, blocked storage): the caller must say recovery is unavailable.
  function keepPending(storage, slot) {
    // A page owns one slot: schema 6 documents go to the v8 key, everything else to v7, and the other key is cleared only after the write landed.
    const chosen=slot.document?.schemaVersion===8?PENDING_V10_PREFIX:slot.document?.schemaVersion===7?PENDING_V9_PREFIX:slot.document?.schemaVersion===6?PENDING_V8_PREFIX:PENDING_PREFIX;
    try { storage.setItem(slotKey(slot.page,chosen),JSON.stringify(slot)); } catch { return false; }
    for(const prefix of [PENDING_PREFIX,PENDING_V8_PREFIX,PENDING_V9_PREFIX,PENDING_V10_PREFIX])if(prefix!==chosen){try{storage.removeItem(slotKey(slot.page,prefix))}catch{}}
    return true;
  }
  // All slot keys currently in storage under any supported prefix: [{ page, prefix, slot|null }]. slot is null for a corrupt or invalid value.
  function listPending(storage) {
    const out = [];
    try {
      const keys = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        const prefix = typeof k === 'string' ? PENDING_PREFIXES.find(p => k.startsWith(p)) : undefined;
        if (prefix) keys.push({ k, prefix });
      }
      for (const { k, prefix } of keys) { const page = k.slice(prefix.length); out.push({ page, prefix, slot: readPending(storage, page, prefix) }); }
    } catch { /* storage unavailable: nothing to list */ }
    return out;
  }
  // After a successful save: drop this page's slot if it holds nothing newer than that save; if a newer edit arrived while the save was in flight, keep it and rebase it on the version just written.
  function settlePending(storage, { id, page, seq, baseline }) {
    const slot = readPending(storage, page);
    if (!slot || slot.id !== id) return;
    if (slot.seq <= seq) clearPending(storage, page);
    else keepPending(storage, { ...slot, baseline, inflight: null });
  }
  // 'newer-version' | 'invalid-document' when the raw value is a real backup envelope this build cannot use, otherwise null (garbage).
  function classifyUnreadable(storage, page, prefix) {
    let raw;
    try { raw = storage.getItem(slotKey(page, prefix)); } catch { return 'invalid-document'; }   // cannot even read: keep, do not guess
    let slot;
    try { slot = JSON.parse(raw || 'null'); } catch { return null; }
    const envelope = !!slot && typeof slot === 'object' && typeof slot.id === 'string' && slot.id.length > 0 && typeof slot.baseline === 'string' &&
      typeof slot.page === 'string' && Number.isSafeInteger(slot.seq) && slot.document && typeof slot.document === 'object';
    if (!envelope) return null;
    return Number.isInteger(slot.document.schemaVersion) && slot.document.schemaVersion > 8 ? 'newer-version' : 'invalid-document';
  }
  // Startup: apply or preserve slots left by an unload, a crash or a failed save, in any page that is no longer open.
  // livePages: page ids whose tab still holds its liveness lock; those slots are left untouched. Never overwrites a saved version a slot was not based on.
  async function resolvePending(storage, { ownPage = '', livePages = [], locksSupported = true } = {}) {
    const live = new Set(livePages);
    const results = [];
    const foreign = listPending(storage).filter(({ page, prefix }) => !((prefix === PENDING_PREFIX || prefix === PENDING_V8_PREFIX || prefix === PENDING_V9_PREFIX || prefix === PENDING_V10_PREFIX) && page === ownPage) && !live.has(page));
    // Without Web Locks a tab cannot tell a closed tab from an open one, so it must not consume any foreign backup.
    if (!locksSupported) return foreign.length ? [{ status: 'unsupported', count: foreign.length }] : [];
    const slots = foreign;
    // Oldest edit first so a later slot of the same project meets the version the earlier one just wrote and is kept separate, never overwritten.
    slots.sort((x, y) => (x.slot?.seq ?? 0) - (y.slot?.seq ?? 0));
    for (const { page, prefix, slot } of slots) {
      if (!slot) {
        // A well-formed backup whose document this build cannot read (newer schema, or a malformed document) is NEVER deleted:
        // it may be the only copy of someone's edit, written by a newer build. Only a value with no recognisable backup envelope is dropped.
        const kind = classifyUnreadable(storage, page, prefix);
        if (kind) { results.push({ status: 'unrecoverable-kept', reason: kind, page }); continue; }
        await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix); results.push({ status: 'invalid-removed' }); continue;
      }
    const entry = await load(slot.id);
    if (isDeleted(slot.id, storage)) { await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix); results.push({ status: 'orphan-removed' }); continue; }
    if (!entry) { await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix); results.push({ status: 'orphan-removed' }); continue; }
    // Another tab already applied this same slot (restore) or its recovery copy exists: nothing more to write, never a duplicate.
    const slotHash = docHash(slot.document);
    const recoveryId = 'recovered-' + page;
    if (docHash(entry.document) === slotHash || await load(recoveryId)) { await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix); results.push({ status: 'already-applied' }); continue; }
    const landed = typeof slot.inflight === 'string' && docHash(entry.document) === slot.inflight;
    const olderWriter = (entry.document.schemaVersion===8&&slot.document.schemaVersion<8)||(entry.document.schemaVersion===7&&slot.document.schemaVersion<7)||(prefix !== PENDING_PREFIX && prefix !== PENDING_V8_PREFIX && prefix !== PENDING_V9_PREFIX && prefix !== PENDING_V10_PREFIX && entry.document.schemaVersion === 5);
    if (!olderWriter && (entry.updatedAt === slot.baseline || landed)) {
      await save(slot.document, slot.id, storage);
      await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix);
      results.push({ status: 'restored', id: slot.id }); continue;
    }
    const copy = { ...slot.document, title: cleanTitle(slot.document.title + ' (unsaved recovery)') };
    const newId = recoveryId;
    await save(copy, newId, storage);
    await (writeGate && writeGate('cleanup')); clearPending(storage, page, prefix);
    results.push({ status: 'kept-separate', id: newId, projectId: slot.id });
    }
    return results;
  }

  // Canonical JSON is used only to fingerprint the fallback itself. No stored
  // project document participates in a provenance or identity decision.
  function canonicalJSON(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonicalJSON).join(',') + ']';
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJSON(value[key])).join(',') + '}';
  }

  function recoveryError(code, message) {
    return Object.assign(new Error(message), { code });
  }

  const legacyChangedError = () => recoveryError('legacy-fallback-changed', 'The fallback or its recovery state changed');
  const locksAvailable = () => typeof globalThis.navigator?.locks?.request === 'function';

  function withLegacyLock(action, readOnly = false) {
    if (locksAvailable()) return globalThis.navigator.locks.request(LEGACY_LOCK, action);
    if (readOnly) return action();
    throw recoveryError('legacy-lock-unavailable', 'This browser requires Web Locks to safely change recovery or delete projects');
  }

  async function fingerprintOf(text) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return 'sha256:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function readLegacyFallback(storage) {
    const raw = storage?.getItem(LEGACY_KEY);
    if (raw == null) return null;
    let document;
    try { document = JSON.parse(raw); } catch { /* The retained text can still be exported. */ }
    if (!validDocument(document)) document = null;
    const fingerprint = document
      ? await fingerprintOf(canonicalJSON(document))
      : 'raw:' + await fingerprintOf(raw);
    return { raw, document, fingerprint };
  }

  function ensureCurrentFallback(storage, fallback) {
    if ((storage?.getItem(LEGACY_KEY) ?? null) !== (fallback?.raw ?? null)) throw legacyChangedError();
  }

  function readDecision(storage, fallback) {
    const raw = storage.getItem(LEGACY_DECISION_PREFIX + fallback.fingerprint);
    let decision;
    try { decision = JSON.parse(raw); } catch { return null; }
    if (decision?.version !== 1 || typeof decision.reason !== 'string' ||
        !['review', 'hidden', 'restore-prepared', 'restore-committed'].includes(decision.operation) ||
        (decision.intendedId !== null && (typeof decision.intendedId !== 'string' || !decision.intendedId))) return null;
    const { version, reason, operation, intendedId } = decision;
    return { version, reason, operation, intendedId };
  }

  function writeDecision(storage, fallback, reason, operation, intendedId = null) {
    ensureCurrentFallback(storage, fallback);
    try {
      storage.setItem(LEGACY_DECISION_PREFIX + fallback.fingerprint,
        JSON.stringify({ version: 1, reason, operation, intendedId }));
    } catch {
      throw recoveryError('legacy-decision-write-failed', 'Browser storage refused the recovery decision');
    }
  }

  function hasFallbackProvenance(entry, fallback) {
    const provenance = entry?.legacyImport;
    if (!provenance) return false;
    return provenance.version === 2 ? provenance.fingerprint === fallback.fingerprint :
      provenance.version === undefined && !!fallback.document && provenance.fingerprint === fallback.fingerprint;
  }

  function recoveryDescriptor(storage, fallback, decision, entries) {
    const { fingerprint, document } = fallback;
    const existing = entries.find(entry => hasFallbackProvenance(entry, fallback));
    const state = existing ? 'recognized' : decision?.operation === 'hidden' ? 'hidden' : 'needs-review';
    const draftMissing = document && (
      storage.getItem(LEGACY_TOMBSTONE_PREFIX + fingerprint) === '1' ||
      storage.getItem(LEGACY_RECEIPT_PREFIX + fingerprint) === '1');
    const reason = !document ? 'invalid-fallback' :
      !existing && (decision?.operation === 'restore-committed' || draftMissing) ? 'missing-project' :
      decision?.reason || 'unknown-history';
    return { fingerprint, title: document?.title ?? null, schemaVersion: document?.schemaVersion ?? null,
      state, reason, projectId: existing?.id ?? null, writable: locksAvailable(), revision: JSON.stringify(decision) };
  }

  // Discovery is read-only, including first migration. In participating tabs the
  // lock also makes storage-event refreshes wait for the corresponding IDB commit.
  async function migrateLegacy(storage = defaultStorage()) {
    return withLegacyLock(async () => {
      const fallback = await readLegacyFallback(storage);
      const entries = await operate('readonly', objects => objects.getAll());
      const projects = projectSummaries(entries);
      ensureCurrentFallback(storage, fallback);
      if (!fallback) return { imported: false, projects, recovery: null };
      const decision = readDecision(storage, fallback);
      return { imported: false, projects, recovery: recoveryDescriptor(storage, fallback, decision, entries) };
    }, true);
  }

  async function requireLegacyFallback(storage, fingerprint) {
    const fallback = await readLegacyFallback(storage);
    if (!fallback || fallback.fingerprint !== fingerprint) throw legacyChangedError();
    ensureCurrentFallback(storage, fallback);
    return fallback;
  }

  async function exportLegacyFallback(storage, fingerprint) {
    return (await requireLegacyFallback(storage, fingerprint)).raw;
  }

  function requireCurrentReview(expected, current) {
    if (expected.state !== current.state || expected.revision !== current.revision) throw legacyChangedError();
  }

  async function restoreLegacyFallback(storage, expected) {
    return withLegacyLock(async () => {
      const fallback = await requireLegacyFallback(storage, expected.fingerprint);
      const decision = readDecision(storage, fallback);
      const entries = await operate('readonly', objects => objects.getAll());
      ensureCurrentFallback(storage, fallback);
      const current = recoveryDescriptor(storage, fallback, decision, entries);
      // Two clicks on the same snapshot, and a retry after a lost receipt,
      // converge on the committed record without writing a second copy.
      if (current.projectId && current.projectId === decision?.intendedId &&
          ['restore-prepared', 'restore-committed'].includes(decision.operation)) {
        return { imported: false, projectId: current.projectId };
      }
      requireCurrentReview(expected, current);
      if (current.projectId) throw legacyChangedError();
      if (!fallback.document) throw recoveryError('invalid-fallback', 'This backup can be exported but cannot be opened as a deck');

      const intendedId = decision?.intendedId && decision.operation !== 'restore-committed' &&
        !isDeleted(decision.intendedId, storage) ? decision.intendedId : id();
      if (writeGate) await writeGate('cleanup');
      writeDecision(storage, fallback, current.reason, 'restore-prepared', intendedId);
      const entry = { ...projectRecord(intendedId, fallback.document),
        legacyImport: { version: 2, fingerprint: fallback.fingerprint } };
      await operate('readwrite', objects => objects.get(intendedId), (existing, objects) => {
        ensureCurrentFallback(storage, fallback);
        if (existing) {
          if (!hasFallbackProvenance(existing, fallback)) {
            throw recoveryError('legacy-id-conflict', 'The recovery project ID is occupied. The existing project was kept');
          }
        } else {
          objects.add(entry);
        }
      });

      let receiptSaved = true;
      try { if (writeGate) await writeGate('cleanup'); writeDecision(storage, fallback, current.reason, 'restore-committed', intendedId); }
      catch { receiptSaved = false; }
      return { imported: true, projectId: intendedId, receiptSaved };
    });
  }

  async function hideLegacyReminder(storage, expected) {
    return withLegacyLock(async () => {
      const fallback = await requireLegacyFallback(storage, expected.fingerprint);
      const decision = readDecision(storage, fallback);
      const entries = await operate('readonly', objects => objects.getAll());
      const current = recoveryDescriptor(storage, fallback, decision, entries);
      requireCurrentReview(expected, current);
      if (current.state !== 'needs-review') throw legacyChangedError();
      if (writeGate) await writeGate('cleanup');
      writeDecision(storage, fallback, current.reason, 'hidden',
        decision?.operation === 'restore-prepared' ? decision.intendedId : null);
    });
  }

  function getActive(storage) {
    try { return storage?.getItem(ACTIVE_KEY) || null; } catch { return null; }
  }
  function setActive(storage, projectId) {
    try { storage?.setItem(ACTIVE_KEY, projectId); } catch { /* best-effort only */ }
  }
  return { setWriteGate, setStorageGuard, open, inspectLibrary, protectedState, backupText, verifyBackups, canon, create, save, load, list, remove, restoreLegacy, restorePrevious, restorePriorSchema3, restorePriorSchema4, restorePriorSchema5, migrateLegacy, getActive, setActive, validDocument,
    readPending, keepPending, settlePending, markInflight, docHash, resolvePending, clearPending, listPending,
    isDeleted, exportLegacyFallback, restoreLegacyFallback, hideLegacyReminder,
    clicksDropFailures: () => clicksDropFailureCount,
    constants: { DB_NAME, DB_VERSION, STORE, LEGACY_KEY, ACTIVE_KEY, PENDING_PREFIX, PENDING_V8_PREFIX, PENDING_V9_PREFIX, PENDING_V10_PREFIX, V6_PENDING_PREFIX, V5_PENDING_PREFIX, V4_PENDING_PREFIX, LEGACY_PENDING_PREFIX, DELETED_PREFIX, LEGACY_DECISION_PREFIX, LEGACY_LOCK } };
});
