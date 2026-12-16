/* Presentation Studio PDF import: local, staged, bounded. No network, no deck mutation.
   pdf.js runs in a REAL dedicated worker built from a Blob of the vendored classic worker bundle (works from file://).
   There is no fake-worker fallback: if a worker cannot start, the import is refused. Cancel, the deadline and a newer import
   terminate the worker; a generation fence drops any late result. Results are returned as a deck object only; the caller applies it. */
(function () {
  'use strict';
  const LIMITS = Object.freeze({ fileBytes: 20 * 1024 * 1024, pages: 40, textItemsPerPage: 2500, linesPerPage: 120, deadlineMs: 30000, pictureChars: 24 * 1024 * 1024, canvasW: 1280, canvasH: 720, maxImagePixels: 4000000 });
  const W = 1280, H = 720;
  let generation = 0;
  let active = null;
  let loading = null;
  let lastCleanup = null; // evidence for tests: what the last cleanup released

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('load failed: ' + src));
      document.head.append(s);
    });
  }
  function load() {
    if (!loading) {
      loading = (async () => {
        if (!window.pdfjsLib) await addScript('./vendor/pdfjs/pdf.iife.js');
        if (!window.__AIS_PDF_WORKER_TEXT) await addScript('./vendor/pdfjs/pdf-worker-text.js');
        if (!window.pdfjsLib || !window.__AIS_PDF_WORKER_TEXT) throw new Error('pdf library missing');
      })().catch((e) => { loading = null; throw e; });
    }
    return loading;
  }

  const rtlChar = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  function buildLines(items, view, pageNo, report) {
    const s = Math.min(W / view.width, H / view.height);
    const ox = (W - view.width * s) / 2, oy = (H - view.height * s) / 2;
    const rows = [];
    for (const it of items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      const [a, b, , , e, f] = it.transform;
      const size = Math.hypot(a, b) || it.height || 12;
      const row = rows.find((r) => Math.abs(r.y - f) < size * 0.5);
      const rec = { str: it.str, x: e, w: it.width || 0, size, rtl: it.dir === 'rtl' || rtlChar.test(it.str) };
      if (row) row.items.push(rec); else rows.push({ y: f, items: [rec] });
    }
    rows.sort((p, q) => q.y - p.y);
    const objects = [];
    for (const row of rows) {
      if (objects.length >= LIMITS.linesPerPage) { report.truncatedLines += 1; continue; }
      const rtl = row.items.some((i) => i.rtl);
      if (rtl) report.rtlLines += 1;
      row.items.sort((p, q) => (rtl ? q.x - p.x : p.x - q.x));
      let text = '';
      let prev = null;
      for (const it of row.items) {
        if (prev) {
          const gap = rtl ? prev.x - (it.x + it.w) : it.x - (prev.x + prev.w);
          if (gap > it.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
        }
        text += it.str;
        prev = it;
      }
      text = text.replace(/\s+$/, '');
      if (!text) continue;
      const minX = Math.min(...row.items.map((i) => i.x));
      const maxX = Math.max(...row.items.map((i) => i.x + i.w));
      const size = Math.max(...row.items.map((i) => i.size));
      const fontSize = Math.min(120, Math.max(12, Math.round(size * s)));
      if (fontSize !== Math.round(size * s)) report.fontSizeClamped += 1;
      const x = Math.max(0, Math.min(W - 40, ox + minX * s - 4));
      const y = Math.max(0, Math.min(H - 20, oy + (view.height - row.y - size * 0.85) * s));
      const w = Math.max(40, Math.min(W - x, (maxX - minX) * s + 16));
      objects.push({ id: 'p' + pageNo + 'l' + objects.length, type: 'text', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(fontSize * 1.4), fontSize, color: '#111111', fontFamily: 'Arial', bold: false, text, dir: /[\u0590-\u08FF]/.test(text) ? 'rtl' : 'ltr', align: rtl ? 'right' : 'left' });
    }
    return objects;
  }

  // start(file, {mode:'text'|'picture', onProgress}) -> {promise, cancel}. promise resolves {deck, report} or rejects Error with .code.
  function start(file, opts) {
    const mode = opts && opts.mode === 'picture' ? 'picture' : 'text';
    const onProgressRaw = (opts && opts.onProgress) || (() => {});
    const deadlineMs = Math.max(50, Math.min(LIMITS.deadlineMs, (opts && opts.deadlineMs) || LIMITS.deadlineMs));
    if (active) active.cancel('replaced');
    const myGen = ++generation;
    const state = { cancelled: false, timedOut: false, worker: null, url: null, task: null, renderTask: null, canvas: null, timer: null, why: '' };
    let killRej;
    const dead = new Promise((_, rej) => { killRej = rej; });
    dead.catch(() => {});
    const fail = (code, message) => Object.assign(new Error(message || code), { code, ours: true });
    function cleanup() {
      clearTimeout(state.timer); state.timer = null;
      const hadRender = !!state.renderTask, hadCanvas = !!state.canvas;
      try { state.renderTask && state.renderTask.cancel(); } catch {}
      if (state.canvas) { try { state.canvas.width = 0; state.canvas.height = 0; } catch {} }
      if (!state.cleaned) lastCleanup = { renderTaskCancelled: hadRender, canvasReleased: hadCanvas, workerTerminated: !!state.worker, urlRevoked: !!state.url, why: state.timedOut ? 'timeout' : state.why || 'done' };
      state.cleaned = true;
      state.renderTask = null; state.canvas = null;
      try { state.worker && state.worker.terminate(); } catch {}
      try { state.url && URL.revokeObjectURL(state.url); } catch {}
      try { state.task && state.task.destroy().catch(() => {}); } catch {}
      state.worker = null; state.url = null; state.task = null;
      if (active === handle) active = null;
    }
    const cancel = (why) => { if (state.cancelled || state.timedOut) return; state.cancelled = true; state.why = why || 'cancel'; cleanup(); killRej(fail('cancelled')); };
    const handle = { cancel };
    active = handle;
    const alive = () => { if (state.timedOut) throw fail('timeout'); if (state.cancelled || myGen !== generation) throw fail('cancelled'); };
    // every async stage is raced against cancel/deadline, so a stuck pdf.js promise can never hold the import open
    const step = (p) => Promise.race([Promise.resolve(p), dead]).then((v) => { alive(); return v; }, (e) => { alive(); throw e; });
    const onProgress = (v) => { if (!state.cancelled && !state.timedOut && myGen === generation) onProgressRaw(v); };
    state.timer = setTimeout(() => { if (state.cancelled) return; state.timedOut = true; cleanup(); killRej(fail('timeout')); }, deadlineMs);

    const promise = (async () => {
      try {
        if (!file) throw fail('nofile');
        if (file.size > LIMITS.fileBytes) throw fail('toobig');   // checked before the file is read
        if (file.size === 0) throw fail('empty');
        await step(load());
        const buf = new Uint8Array(await step(file.arrayBuffer()));
        if (!(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) && !String.fromCharCode(...buf.subarray(0, 1024)).includes('%PDF-')) throw fail('notpdf');
        // (must run before getDocument: pdf.js takes ownership of the buffer) pdf.js silently leaves out images above maxImageSize, so count them from the file bytes (lower bound: images inside compressed object streams are not seen)
        let bigImages = 0;
        const hdr = (() => { let t = ''; for (let i = 0; i < buf.length; i += 1 << 16) t += String.fromCharCode.apply(null, buf.subarray(i, Math.min(buf.length, i + (1 << 16)))); return t; })();
        for (const m of hdr.matchAll(/\/Subtype\s*\/Image\b[^>]{0,400}/g)) {
          const wd = /\/Width\s+(\d+)/.exec(m[0]), ht = /\/Height\s+(\d+)/.exec(m[0]);
          if (wd && ht && Number(wd[1]) * Number(ht[1]) > LIMITS.maxImagePixels) bigImages += 1;
        }
        try {
          // Served over http(s) (server.py): a same-origin worker script, allowed by the existing script-src 'self' (no blob/worker CSP relaxation).
          // file:// (the double-click bundle) cannot start a worker from a file URL, so it keeps the blob of the identical vendored text.
          if (/^https?:$/.test(location.protocol)) state.worker = new Worker('./vendor/pdfjs/pdf.worker.classic.js');
          else {
            state.url = URL.createObjectURL(new Blob([window.__AIS_PDF_WORKER_TEXT], { type: 'text/javascript' }));
            state.worker = new Worker(state.url);
          }
        } catch { throw fail('noworker'); }
        const pw = new window.pdfjsLib.PDFWorker({ port: state.worker });
        state.task = window.pdfjsLib.getDocument({ data: buf, worker: pw, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, disableRange: true, disableStream: true, disableAutoFetch: true, stopAtErrors: false, maxImageSize: LIMITS.maxImagePixels, canvasMaxAreaInBytes: 4 * W * H, enableXfa: false, useWasm: false, verbosity: 0 });
        let pdf;
        try { pdf = await step(state.task.promise); } catch (e) {
          if (e && e.ours) throw e;
          if (e && e.name === 'PasswordException') throw fail('encrypted');
          throw fail('invalid', e && e.message);
        }
        alive();
        const total = pdf.numPages;
        // Optional page selection ("2-5,8", 1-based). Invalid or out of range = refuse before reading anything; never a partial guess.
        let list = [];
        const spec = opts && typeof opts.pagesSpec === 'string' ? opts.pagesSpec.trim() : '';
        if (!spec) { for (let q = 1; q <= total; q += 1) list.push(q); }
        else {
          const seen = new Set();
          for (const part of spec.split(/[,\s]+/).filter(Boolean)) {
            const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part);
            if (!m) throw fail('badpages');
            const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
            if (a < 1 || b < a || b > total) throw fail('badpages');
            for (let q = a; q <= b; q += 1) seen.add(q);
          }
          list = [...seen].sort((x, y) => x - y);
          if (!list.length) throw fail('badpages');
        }
        const take = Math.min(list.length, LIMITS.pages);
        const report = { mode, pagesTotal: total, pagesImported: 0, pagesTruncated: list.length - take, omittedPages: omittedFrom(list, take), pagesSelected: spec ? list.length : null, textLines: 0, rtlLines: 0, truncatedLines: 0, truncatedItems: 0, fontSizeClamped: 0, pagesWithImages: 0, pagesWithDrawings: 0, emptyPages: 0, pictureStopped: false, imagesTooLarge: bigImages, fontsSubstituted: 0, opListUnavailable: 0 };
        const slides = [];
        let pictureChars = 0;
        const OPS = window.pdfjsLib.OPS;
        const imgOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintJpegXObject].filter((v) => v !== undefined));
        const drawOps = new Set([OPS.constructPath, OPS.stroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.shadingFill].filter((v) => v !== undefined));
        const analyze = (ol, page, wantFonts) => {
          let img = false, draw = false;
          for (let k = 0; k < ol.fnArray.length; k += 1) {
            const f = ol.fnArray[k];
            if (imgOps.has(f)) img = true;
            else if (drawOps.has(f)) draw = true;
            else if (wantFonts && f === OPS.setFont && Array.isArray(ol.argsArray[k])) {
              try { const o = page.commonObjs.has(ol.argsArray[k][0]) && page.commonObjs.get(ol.argsArray[k][0]); if (o && o.missingFile && !seenFonts.has(ol.argsArray[k][0])) { seenFonts.add(ol.argsArray[k][0]); report.fontsSubstituted += 1; } } catch {}
            }
          }
          return { img, draw };
        };
        const seenFonts = new Set();
        for (let idx = 0; idx < take; idx += 1) {
          const n = list[idx];
          onProgress({ page: idx + 1, total: take });
          let page;
          try { page = await step(pdf.getPage(n)); } catch (e) { throw e && e.ours ? e : fail('invalid'); }
          const view = page.getViewport({ scale: 1 });
          if (!(view.width > 0 && view.height > 0) || view.width > 20000 || view.height > 20000) throw fail('invalid', 'page size');
          let objects = [];
          if (mode === 'text') {
            const tc = await step(page.getTextContent()).catch((e) => { throw e && e.ours ? e : fail('invalid'); });
            let items = tc.items;
            if (items.length > LIMITS.textItemsPerPage) { report.truncatedItems += items.length - LIMITS.textItemsPerPage; items = items.slice(0, LIMITS.textItemsPerPage); }
            objects = buildLines(items, view, n, report);
            if (!objects.length) report.emptyPages += 1;
            report.textLines += objects.length;
            // timeout/cancel are fatal; only a genuine pdf.js error on the operator list degrades to "unknown" (counted, never silent)
            const ol = await step(page.getOperatorList()).catch((e) => { if (e && e.ours) throw e; report.opListUnavailable += 1; return null; });
            if (ol) {
              const { img, draw } = analyze(ol, page, false);
              if (img) report.pagesWithImages += 1;
              if (draw) report.pagesWithDrawings += 1;
            }
          } else {
            const s = Math.min(W / view.width, H / view.height);
            const vp = page.getViewport({ scale: s });
            const canvas = document.createElement('canvas');
            // operator list first: it tells us about images over the decode cap and fonts that are not embedded (rendered with a substitute)
            const pol = await step(page.getOperatorList()).catch((e) => { if (e && e.ours) throw e; report.opListUnavailable += 1; return null; });
            if (pol) analyze(pol, page, true);
            state.canvas = canvas;
            canvas.width = Math.max(1, Math.min(W, Math.ceil(vp.width)));
            canvas.height = Math.max(1, Math.min(H, Math.ceil(vp.height)));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            onProgress({ page: idx + 1, total: take, stage: 'render' });
            const rt = page.render({ canvasContext: ctx, viewport: vp, annotationMode: 0 });
            state.renderTask = rt;
            try { await step(rt.promise); } catch (e) { try { rt.cancel(); } catch {} throw e && e.ours ? e : fail('invalid'); }
            state.renderTask = null;
            const src = canvas.toDataURL('image/jpeg', 0.85);
            canvas.width = 0; canvas.height = 0; state.canvas = null;
            if (pictureChars + src.length > LIMITS.pictureChars) { report.pictureStopped = true; report.pagesTruncated += take - idx; report.omittedPages = omittedFrom(list, idx); break; }
            pictureChars += src.length;
            objects = [{ id: 'p' + n + 'img', type: 'image', x: Math.round((W - vp.width) / 2), y: Math.round((H - vp.height) / 2), w: Math.round(vp.width), h: Math.round(vp.height), src }];
          }
          slides.push({ title: (opts && opts.pageWord ? opts.pageWord : 'Page') + ' ' + n, background: '#FFFFFF', notes: '', objects });
          report.pagesImported += 1;
          page.cleanup();
        }
        alive();
        if (!slides.length) throw fail('empty');
        const rtlVotes = report.rtlLines, ltrVotes = report.textLines - report.rtlLines;
        const locale = (opts && opts.locale) || (rtlVotes > ltrVotes ? 'he-IL' : 'en-US');
        const title = String(file.name || 'PDF').replace(/\.pdf$/i, '').slice(0, 90) || 'PDF';
        const deck = { schemaVersion: 3, title, locale, slides };
        alive();
        cleanup();
        return { deck, report };
      } catch (e) {
        const err = e && e.ours ? e : fail(state.timedOut ? 'timeout' : 'invalid', e && e.message);
        cleanup();
        throw err;
      }
    })();
    return { promise, cancel };
  }

  // identities of selected pages that were NOT imported: everything from position `from` of the selection on (capped for display)
  const omittedFrom = (list, from) => list.slice(from, from + 200);
  window.AIStudioPdfImport = { omittedFrom, start, cancel: () => active && active.cancel('cancel'), limits: LIMITS, isActive: () => !!active, lastCleanup: () => lastCleanup };
})();
