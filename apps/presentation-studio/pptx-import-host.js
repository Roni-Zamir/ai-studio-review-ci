/* Presentation Studio PPTX import host. Two stages, both disposable:
   1. vendor/pptx-import/guard.js in a Worker checks the exact bytes (zip limits, entry inventory). The host keeps the verified bytes.
   2. Only those bytes go to a sandboxed iframe (allow-scripts only: no same-origin, forms, popups, navigation or downloads, CSP default-src none)
      that parses and serializes the model and replies once with a nonce. The host validates the reply, maps it, and removes the frame.
   Nothing here touches a project or storage. Every failure returns {ok:false,code}. Not a CPU or memory guarantee: a stalled frame is removed after the watchdog,
   but the browser may still spend time on it. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioPptxImport = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULTS = { maxInputBytes: 32 * 1024 * 1024, guardTimeoutMs: 30000, runTimeoutMs: 30000, maxSerBytes: 16 * 1024 * 1024, maxMediaChars: 34 * 1024 * 1024, maxSlides: 300, maxNodes: 20000, maxDepth: 12, maxParas: 2000, maxRuns: 20000, maxTextChars: 200000, base: 'vendor/pptx-import/' };
  const refuse = (code, detail) => ({ ok: false, code, detail: String(detail == null ? '' : detail).slice(0, 200) });

  async function readBounded(blob, max, signal) {
    if (blob.size > max) return { over: true };
    const reader = blob.stream().getReader(); const parts = []; let n = 0;
    // Abort cancels the reader at once, so a read stuck on a slow source ends now instead of at the next chunk.
    let stop; const aborted = new Promise((res) => { stop = res; });
    const onAbort = () => { try { reader.cancel(); } catch (e) { /* gone */ } stop({ aborted: true }); };
    if (signal) { if (signal.aborted) { onAbort(); return { aborted: true }; } signal.addEventListener('abort', onAbort); }
    for (;;) {
      if (signal && signal.aborted) { await reader.cancel(); return { aborted: true }; }
      const got = await Promise.race([reader.read(), aborted]); if (got.aborted) { if (signal) signal.removeEventListener('abort', onAbort); return { aborted: true }; }
      if (signal && signal.aborted) { signal.removeEventListener('abort', onAbort); return { aborted: true }; }
      const { value, done } = got; if (done) break;
      n += value.length; if (n > max) { await reader.cancel(); return { over: true }; }
      parts.push(value);
    }
    if (signal) signal.removeEventListener('abort', onAbort);
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return { bytes: out };
  }

  function guardStage(bytes, o) {
    return new Promise((resolve) => {
      let w; let done = false;
      const finish = (v) => { if (done) return; done = true; clearTimeout(t); if (o.signal) o.signal.removeEventListener('abort', onAbort); try { w && w.terminate(); } catch (e) { /* gone */ } resolve(v); };
      const onAbort = () => finish(refuse('aborted', 'guard'));
      if (o.signal) { if (o.signal.aborted) return resolve(refuse('aborted', 'guard')); o.signal.addEventListener('abort', onAbort); }
      const t = setTimeout(() => finish(refuse('guard-timeout', o.guardTimeoutMs)), o.guardTimeoutMs);
      try { w = new Worker(o.base + 'guard.js'); } catch (e) { return finish(refuse('guard-start-failed', e && e.message)); }
      w.onmessage = (e) => finish(e.data && typeof e.data === 'object' ? e.data : refuse('guard-bad-message', ''));
      w.onerror = (e) => finish(refuse('guard-error', e && e.message));
      w.onmessageerror = () => finish(refuse('guard-message-error', ''));
      w.postMessage({ bytes: bytes.buffer, limits: { maxInputBytes: o.maxInputBytes } }, [bytes.buffer]);
    });
  }

  function frameStage(verified, o) {
    return new Promise((resolve) => {
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts'); // deliberately no allow-same-origin, allow-forms, allow-popups, allow-downloads, top-navigation
      frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
      let done = false; let sent = false; let loads = 0;
      const finish = (v) => { if (done) return; done = true; clearTimeout(t); if (o.signal) o.signal.removeEventListener('abort', onAbort); removeEventListener('message', onMsg); frame.remove(); resolve(v); };
      const onAbort = () => finish(refuse('aborted', 'frame'));
      if (o.signal && o.signal.aborted) return resolve(refuse('aborted', 'frame'));
      if (o.signal) o.signal.addEventListener('abort', onAbort);
      const t = setTimeout(() => finish(refuse('run-timeout', o.runTimeoutMs)), o.runTimeoutMs);
      function onMsg(e) {
        if (e.source !== frame.contentWindow) return; // stale or foreign sender
        const d = e.data;
        if (d && d.ready === true && !sent) { sent = true; frame.contentWindow.postMessage({ nonce, bytes: verified.buffer }, '*', [verified.buffer]); return; }
        if (!d || typeof d !== 'object' || d.nonce !== nonce) return; // wrong nonce: ignore, keep waiting for the real reply or the watchdog
        if (d.ok !== true) return finish(refuse('render-failed', d.error));
        if (typeof d.ser !== 'string' || d.ser.length > o.maxSerBytes || new TextEncoder().encode(d.ser).length > o.maxSerBytes) return finish(refuse('dto-too-large', ''));
        finish({ ok: true, ser: d.ser, media: d.media, mediaSkipped: d.mediaSkipped });
      }
      addEventListener('message', onMsg);
      // Navigation guard: the runner loads exactly once. A second load event (the frame navigated itself or was pointed elsewhere) aborts the run
      // and removes the frame. Best effort: the sandbox has no top-navigation permission,
      // but a frame cannot be stopped from navigating itself by CSP, so this is detection and removal, not prevention.
      frame.addEventListener('load', () => { if (++loads > 1) finish(refuse('frame-navigated', '')); });
      frame.src = o.base + 'runner.html';
      document.body.appendChild(frame);
    });
  }

  // Supported contract, fail closed. The mapper only ever sees a bounded tree of plain JSON: finite geometry, string ids/types, bounded depth, counts and text.
  const KNOWN_TYPES = ['shape', 'picture', 'table', 'chart', 'group', 'unknown'];
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
  const chartStr = (v) => typeof v === 'string' && v.length <= 200;
  const chartOk = (c) => {
    if (!plain(c) || c.v !== 1) return false;
    if (c.status === 'refused') {
      return onlyKeys(c, ['v', 'status', 'reason', 'detail']) && ['no-plot', 'unsupported-plot', 'no-series', 'cacheless', 'non-finite-value', 'malformed-cache', 'over-limit', 'unsafe-markup'].includes(c.reason) && (c.detail === undefined || (typeof c.detail === 'string' && c.detail.length <= 100));
    }
    if (c.status !== 'ok' || !onlyKeys(c, ['v', 'status', 'plots', 'flags', 'blockers'])) return false;
    if (!Array.isArray(c.plots) || c.plots.length < 1 || c.plots.length > 4) return false;
    if (!Array.isArray(c.flags) || c.flags.length > 4 || !c.flags.every((f) => f === 'external-data-ignored')) return false;
    if (!Array.isArray(c.blockers) || c.blockers.length > 4 || !c.blockers.every((f) => ['multiple-value-axes', 'combo-plots', 'view3d-ignored'].includes(f))) return false;
    return c.plots.every((p) => {
      if (!plain(p) || !onlyKeys(p, ['kind', 'barDir', 'grouping', 'series']) || !['bar', 'line', 'pie'].includes(p.kind)) return false;
      if (p.kind === 'bar' ? !['col', 'bar'].includes(p.barDir) : p.barDir !== undefined) return false;
      if (p.grouping !== undefined && !['clustered', 'stacked', 'percentStacked', 'standard'].includes(p.grouping)) return false;
      if (!Array.isArray(p.series) || p.series.length < 1 || p.series.length > 12) return false;
      return p.series.every((s) => {
        if (!plain(s) || !onlyKeys(s, ['idx', 'order', 'name', 'categories', 'values'])) return false;
        for (const k of ['idx', 'order']) if (s[k] !== undefined && !(Number.isInteger(s[k]) && s[k] >= 0 && s[k] <= 999999999)) return false;
        if (s.name !== undefined && !chartStr(s.name)) return false;
        if (!Array.isArray(s.values) || s.values.length > 200 || !s.values.every((v) => v === null || num(v))) return false;
        if (s.categories !== undefined) {
          const k = s.categories;
          if (!plain(k) || !onlyKeys(k, ['kind', 'pts']) || !['str', 'num'].includes(k.kind) || !Array.isArray(k.pts) || k.pts.length > 200) return false;
          if (!k.pts.every((v) => v === null || (k.kind === 'str' ? chartStr(v) : num(v)))) return false;
        }
        return true;
      });
    });
  };
  function checkDto(text, o) {
    o = { ...DEFAULTS, ...(o || {}) };
    const bad = (why) => refuse('dto-malformed', why);
    if (typeof text !== 'string') return bad('not text');
    let ser;
    try { ser = JSON.parse(text); } catch (e) { return bad('not JSON'); }
    if (!plain(ser)) return bad('root');
    if (!(num(ser.width) && ser.width > 0 && ser.width <= 1e5 && num(ser.height) && ser.height > 0 && ser.height <= 1e5)) return bad('size');
    if (!Array.isArray(ser.slides) || ser.slides.length === 0 || ser.slides.length > o.maxSlides) return bad('slides');
    if(ser.defaultTextStyles!==undefined){
      const a=ser.defaultTextStyles;if(!Array.isArray(a)||a.length>9)return bad('document-default-levels');
      const seen=new Set();for(const v of a){
        if(!plain(v)||!Number.isInteger(v.level)||v.level<1||v.level>9||seen.has(v.level))return bad('document-default-level');seen.add(v.level);
        if(v.algn!==undefined&&(typeof v.algn!=='string'||v.algn.length>20))return bad('document-default-align');
        if(v.rtl!==undefined&&typeof v.rtl!=='boolean')return bad('document-default-rtl');
        if(v.sizeHundredthsPt!==undefined&&(!num(v.sizeHundredthsPt)||v.sizeHundredthsPt<=0||v.sizeHundredthsPt>400000))return bad('document-default-size');
      }
    }
    if(ser.runFormatDtoVersion!==undefined&&ser.runFormatDtoVersion!==1)return bad('run-format-dto-version');
    const runFmt=(r,where)=>{
      const has=['underline','underlineDegraded','strike','strikeDegraded','hyperlinkPresent'].some(k=>r[k]!==undefined);
      if(has&&ser.runFormatDtoVersion!==1)return where+'-format-version';
      for(const k of ['underline','underlineDegraded','strike','strikeDegraded','hyperlinkPresent'])if(r[k]!==undefined&&typeof r[k]!=='boolean')return where+'-format-type';
      if(r.underlineDegraded!==undefined&&r.underline!==true)return where+'-underline-contradiction';
      if(r.strikeDegraded!==undefined&&r.strike!==true)return where+'-strike-contradiction';
      if(r.unresolved!==undefined&&(!Array.isArray(r.unresolved)||r.unresolved.length>20||r.unresolved.some(x=>typeof x!=='string'||x.length>40)))return where+'-unresolved';
      if(Array.isArray(r.unresolved)&&((r.unresolved.includes('u')&&r.underline!==undefined)||(r.unresolved.includes('strike')&&r.strike!==undefined)))return where+'-unresolved-contradiction';
      return null;
    };
    const budget = { nodes: 0, paras: 0, runs: 0, chars: 0 };
    const idOk = (v) => (typeof v === 'string' && v.length <= 200) || (num(v) && Number.isSafeInteger(v));
    function node(n, depth) {
      if (!plain(n) || depth > o.maxDepth || ++budget.nodes > o.maxNodes) return 'node';
      if (!idOk(n.id)) return 'id';
      if (typeof n.nodeType !== 'string' || !KNOWN_TYPES.includes(n.nodeType)) return 'nodeType';
      if (n.name !== undefined && (typeof n.name !== 'string' || n.name.length > 500)) return 'name';
      if (!plain(n.position) || !num(n.position.x) || !num(n.position.y) || Math.abs(n.position.x) > 1e6 || Math.abs(n.position.y) > 1e6) return 'position';
      if (!plain(n.size) || !num(n.size.w) || !num(n.size.h) || n.size.w < 0 || n.size.h < 0 || n.size.w > 1e6 || n.size.h > 1e6) return 'size';
      if (n.rotation !== undefined && !num(n.rotation)) return 'rotation';
      if ((n.fill !== undefined && !plain(n.fill)) || (n.line !== undefined && !plain(n.line))) return 'fill-line';
      if (n.presetGeometry !== undefined && (typeof n.presetGeometry !== 'string' || n.presetGeometry.length > 80)) return 'geometry';
      if (n.textBody !== undefined) {
        const tb = n.textBody;
        if (!plain(tb) || !Array.isArray(tb.paragraphs) || typeof tb.totalText !== 'string') return 'textBody';
        if (tb.anchor !== undefined && typeof tb.anchor !== 'string') return 'anchor';
        if(tb.frameGeometryUnsupported!==undefined&&typeof tb.frameGeometryUnsupported!=='boolean')return 'text-frame-mode';
        for(const k of ['insets','layoutInsets'])if(tb[k]!==undefined){if(!plain(tb[k]))return 'text-insets';for(const side of ['lIns','tIns','rIns','bIns'])if(tb[k][side]!==undefined&&(typeof tb[k][side]!=='string'||tb[k][side].length>32))return 'text-inset-value';}
        if(tb.layoutAnchor!==undefined&&(typeof tb.layoutAnchor!=='string'||tb.layoutAnchor.length>20))return 'layout-anchor';
        if(tb.inheritCandidates!==undefined){
          const c=tb.inheritCandidates;if(!plain(c))return 'inherit-candidates';
          for(const k of ['own','layout','master','masterTxStyle'])if(c[k]!==undefined){
            if(!Array.isArray(c[k])||c[k].length>9)return 'inherit-levels';
            const seen=new Set();for(const v of c[k]){
              if(!plain(v)||!Number.isInteger(v.level)||v.level<1||v.level>9||seen.has(v.level))return 'inherit-level';seen.add(v.level);
              if(v.algn!==undefined&&(typeof v.algn!=='string'||v.algn.length>20))return 'inherit-align';
              if(v.rtl!==undefined&&typeof v.rtl!=='boolean')return 'inherit-rtl';
              if(v.sizeHundredthsPt!==undefined&&(!num(v.sizeHundredthsPt)||v.sizeHundredthsPt<=0||v.sizeHundredthsPt>400000))return 'inherit-size';
            }
          }
        }
        if ((budget.chars += tb.totalText.length) > o.maxTextChars) return 'text-size';
        for (const p of tb.paragraphs) {
          if (!plain(p) || !Array.isArray(p.runs) || ++budget.paras > o.maxParas) return 'paragraph';
          if(p.level!==undefined&&(!Number.isInteger(p.level)||p.level<0||p.level>8))return 'paragraph-level';
          if(p.defaultSizeHundredthsPt!==undefined&&(!num(p.defaultSizeHundredthsPt)||p.defaultSizeHundredthsPt<=0||p.defaultSizeHundredthsPt>400000))return 'paragraph-default-size';
          if(p.rtl!==undefined&&typeof p.rtl!=='boolean')return 'paragraph-rtl';
          if(p.algn!==undefined&&(typeof p.algn!=='string'||p.algn.length>20))return 'paragraph-align';
          if(p.spacing!==undefined){if(!plain(p.spacing))return 'paragraph-spacing';for(const k of Object.keys(p.spacing))if(!['spcBef_spcPts','spcBef_spcPct','spcAft_spcPts','spcAft_spcPct','lnSpc_spcPts','lnSpc_spcPct'].includes(k)||typeof p.spacing[k]!=='string'||p.spacing[k].length>32)return 'paragraph-spacing-value';}
          if(p.defaultRun!==undefined){
            const r=p.defaultRun;if(!plain(r)||r.text!=='')return 'paragraph-default-run';
            for(const k of ['bold','italic'])if(r[k]!==undefined&&typeof r[k]!=='boolean')return 'default-run-boolean';
            for(const k of ['latin','ea','cs'])if(r[k]!==undefined&&(typeof r[k]!=='string'||r[k].length>200))return 'default-run-font';
            if(r.sizeHundredthsPt!==undefined&&(!num(r.sizeHundredthsPt)||r.sizeHundredthsPt<=0||r.sizeHundredthsPt>400000))return 'default-run-size';
            {const e=runFmt(r,'default-run');if(e)return e}
            if(r.color!==undefined){const c=r.color;if(!plain(c)||!['srgb','scheme','sys','other'].includes(c.kind)||(c.val!==undefined&&(typeof c.val!=='string'||c.val.length>100))||!Array.isArray(c.mods)||c.mods.length>20)return 'default-run-color';for(const m of c.mods)if(!plain(m)||typeof m.name!=='string'||m.name.length>60||(m.val!==undefined&&(typeof m.val!=='string'||m.val.length>100)))return 'default-run-color-mod';if(c.lastClr!==undefined&&(typeof c.lastClr!=='string'||c.lastClr.length>20))return 'default-run-color';}
          }
          for (const r of p.runs) {
            if (!plain(r) || typeof r.text !== 'string' || ++budget.runs > o.maxRuns) return 'run';
            if (r.sizeHundredthsPt !== undefined && !num(r.sizeHundredthsPt)) return 'run-size';
            {const e=runFmt(r,'run');if(e)return e}
          }
        }
      }
      if (n.hidden !== undefined && typeof n.hidden !== 'boolean') return 'hidden';
      if (n.blipRel !== undefined) {
        if (!plain(n.blipRel) || typeof n.blipRel.partPath !== 'string' || n.blipRel.partPath.length > 300) return 'blipRel';
      }
      if (n.crop !== undefined) {
        if (!plain(n.crop)) return 'crop';
        for (const k of ['left', 'right', 'top', 'bottom']) if (n.crop[k] !== undefined && (!num(n.crop[k]) || Math.abs(n.crop[k]) > 10)) return 'crop';
      }
      if (n.chartPath !== undefined && (typeof n.chartPath !== 'string' || n.chartPath.length > 300)) return 'chartPath';
      // Chart DTO v1 (candidate): strict allowlist, caps match the renderer's CHART_LIMITS; anything else fails closed.
      if (n.chart !== undefined) { if (n.nodeType !== 'chart' || !chartOk(n.chart)) return 'chart'; }
      if (n.tableStyleId !== undefined && (typeof n.tableStyleId !== 'string' || n.tableStyleId.length > 200)) return 'tableStyleId';
      if (n.shape3d !== undefined && !plain(n.shape3d)) return 'shape3d';
      if (n.nodeType === 'table') {
        // Strict grid: the mapper lowers tables to cell objects, so dimensions and spans drive object expansion.
        if (!Array.isArray(n.columns) || n.columns.length === 0 || n.columns.length > 64) return 'table-columns';
        for (const c of n.columns) if (!num(c) || c <= 0 || c > 1e5) return 'table-columns';
        if (n.columns.reduce((a,b)=>a+b,0)>1e5) return 'table-width';
        if (!Array.isArray(n.rows) || n.rows.length === 0 || n.rows.length > 200) return 'table-rows';
        if (n.rows.reduce((a,r)=>a+(r&&num(r.height)?r.height:0),0)>1e5) return 'table-height';
        for (const row of n.rows) {
          if (!plain(row) || !num(row.height) || row.height < 0 || row.height > 1e5 || !Array.isArray(row.cells) || row.cells.length > 64) return 'table-rows';
          for (const cell of row.cells) {
            if (!plain(cell) || typeof cell.text !== 'string') return 'table-cell';
            if ((budget.chars += cell.text.length) > o.maxTextChars) return 'text-size';
            for (const sp of ['gridSpan', 'rowSpan']) if (cell[sp] !== undefined && (!Number.isSafeInteger(cell[sp]) || cell[sp] < 1 || cell[sp] > 64)) return 'table-span';
          }
        }
      }
      if (n.children !== undefined) {
        if (!Array.isArray(n.children)) return 'children';
        for (const c of n.children) { const e = node(c, depth + 1); if (e) return e; }
      }
      return null;
    }
    for (const sl of ser.slides) {
      if (!plain(sl) || !Array.isArray(sl.nodes)) return bad('nodes');
      for(const k of ['layoutPath','masterPath'])if(sl[k]!==undefined&&(typeof sl[k]!=='string'||sl[k].length>300))return bad('template-path');
      if(sl.showMasterSp!==undefined&&typeof sl.showMasterSp!=='boolean')return bad('template-flag');
      for (const n of sl.nodes) { const e = node(n, 0); if (e) return bad(e); }
    }
    // Templates the mapper composes into slides: same contract, same shared budgets.
    for (const list of [ser.layouts, ser.masters]) {
      if (list === undefined) continue;
      if (!Array.isArray(list) || list.length > 100) return bad('templates');
      for (const t of list) {
        if (!plain(t) || typeof t.path !== 'string' || t.path.length > 300 || !Array.isArray(t.nodes)) return bad('template');
        if (t.showMasterSp !== undefined && typeof t.showMasterSp !== 'boolean') return bad('template');
        for (const n of t.nodes) { const e = node(n, 0); if (e) return bad(e); }
      }
    }
    // Budget the actual expanded work before the mapper clones templates or lowers table cells.
    const expanded={nodes:0,chars:0};
    const cost=ns=>{for(const n of ns){expanded.nodes+=n.nodeType==='table'?n.rows.reduce((a,r)=>a+2*r.cells.length,0):2;
      if(n.textBody)expanded.chars+=n.textBody.totalText.length;
      if(n.rows)for(const r of n.rows)for(const c of r.cells)expanded.chars+=c.text.length;
      if(n.children)cost(n.children);
    }};
    const lm=new Map((ser.layouts||[]).map(t=>[t.path,t])),mm=new Map((ser.masters||[]).map(t=>[t.path,t]));
    for(const sl of ser.slides){cost(sl.nodes);if(sl.showMasterSp!==false){const l=lm.get(sl.layoutPath),m=mm.get(sl.masterPath);
      if(l)cost(l.nodes);if(m&&(!l||l.showMasterSp!==false))cost(m.nodes)}
      if(expanded.nodes>o.maxNodes||expanded.chars>o.maxTextChars)return bad('expanded-budget');
    }
    if(ser.speakerNotes!==undefined){
      if(!Array.isArray(ser.speakerNotes)||ser.speakerNotes.length!==ser.slides.length)return bad('notes');
      for(const n of ser.speakerNotes){
        if(!plain(n)||!['read','none','unresolved'].includes(n.status))return bad('notes');
        if(n.status==='read'&&(typeof n.text!=='string'||n.text.length>20000))return bad('notes-text');
        if(n.text&&(budget.chars+=n.text.length)>o.maxTextChars)return bad('notes-budget');
        if(n.why!==undefined&&(typeof n.why!=='string'||n.why.length>200))return bad('notes-reason');
        if(n.dropped!==undefined&&(!Array.isArray(n.dropped)||n.dropped.length>100||n.dropped.some(x=>typeof x!=='string'||x.length>160)))return bad('notes-dropped');
      }
    }
    // Bounded extras from the runner's platform-DOMParser extraction. Strictly shaped; anything else is refused, never trusted.
    const HEX6 = /^#[0-9A-F]{6}$/;
    if (ser.backgrounds !== undefined) {
      if (!Array.isArray(ser.backgrounds) || ser.backgrounds.length !== ser.slides.length) return bad('backgrounds');
      for (const b of ser.backgrounds) {
        if (b === null) continue;
        if (!plain(b) || typeof b.kind !== 'string') return bad('background');
        if (b.kind === 'solid' && !HEX6.test(b.color || '')) return bad('background');
        if (b.kind === 'scheme' && (typeof b.scheme !== 'string' || b.scheme.length > 40)) return bad('background');
        if ((b.kind === 'unsupported' || b.kind === 'unresolved') && (typeof b.why !== 'string' || b.why.length > 200)) return bad('background');
        if (!['solid', 'scheme', 'unsupported', 'unresolved'].includes(b.kind)) return bad('background');
      }
    }
    // Inherited run colour/typeface per slide and shape (runner-src extractRunStyles). Exact key sets; anything else is refused.
    if (ser.runStyles !== undefined) {
      if (!Array.isArray(ser.runStyles) || ser.runStyles.length !== ser.slides.length) return bad('runStyles');
      const STR = (v, n) => typeof v === 'string' && v.length <= n;
      const KEYS = ['i', 'level', 'color', 'colorSrc', 'colorWhy', 'latin', 'latinSrc', 'latinWhy'];
      for (const slide of ser.runStyles) {
        if (!plain(slide)) return bad('runStyles');
        const ids = Object.keys(slide);
        if (ids.length > 2000) return bad('runStyles');
        for (const id of ids) {
          const e = slide[id];
          if (id.length > 40 || !plain(e)) return bad('runStyles');
          if (e.unsupported !== undefined) { if (!STR(e.unsupported, 200) || Object.keys(e).length !== 1) return bad('runStyles'); continue; }
          if (Object.keys(e).length !== 1 || !Array.isArray(e.paragraphs) || e.paragraphs.length > 500) return bad('runStyles');
          for (const q of e.paragraphs) {
            if (!plain(q) || Object.keys(q).some((k) => !KEYS.includes(k))) return bad('runStyles');
            if (!Number.isInteger(q.i) || q.i < 0 || q.i > 499 || q.i !== e.paragraphs.indexOf(q)) return bad('runStyles');
            if (q.level !== null && !(Number.isInteger(q.level) && q.level >= 0 && q.level <= 8)) return bad('runStyles');
            if (q.color !== undefined) {
              if (!plain(q.color) || Object.keys(q.color).length !== 2) return bad('runStyles');
              if (typeof q.color.val !== 'string') return bad('runStyles');
              if (q.color.kind === 'srgb' ? !/^[0-9A-F]{6}$/.test(q.color.val) : (q.color.kind !== 'scheme' || !/^[A-Za-z0-9]{2,10}$/.test(q.color.val))) return bad('runStyles');
            }
            if (q.latin !== undefined && (!STR(q.latin, 200) || q.latin === '')) return bad('runStyles');
            for (const k of ['colorSrc', 'colorWhy', 'latinSrc', 'latinWhy']) if (q[k] !== undefined && !STR(q[k], 300)) return bad('runStyles');
          }
        }
      }
    }
    if (ser.themes !== undefined) {
      if (!plain(ser.themes) || Object.keys(ser.themes).length > 200) return bad('themes');
      for (const [mp, t] of Object.entries(ser.themes)) {
        if (typeof mp !== 'string' || mp.length > 300 || !plain(t)) return bad('theme');
        if (t.theme !== null && t.theme !== undefined) {
          if (!plain(t.theme) || !plain(t.theme.colors) || Object.keys(t.theme.colors).length > 40) return bad('theme');
          if(t.theme.skipped!==undefined&&(!Array.isArray(t.theme.skipped)||t.theme.skipped.length>40||t.theme.skipped.some(x=>typeof x!=='string'||x.length>160)))return bad('theme-skipped');
          for (const v of Object.values(t.theme.colors)) if (!HEX6.test(v)) return bad('theme');
          for (const f of ['majorFont', 'minorFont']) if (t.theme[f] !== null && t.theme[f] !== undefined && (typeof t.theme[f] !== 'string' || t.theme[f].length > 120)) return bad('theme');
        }
        if (t.clrMap !== null && t.clrMap !== undefined) {
          if (!plain(t.clrMap) || Object.keys(t.clrMap).length > 20) return bad('theme');
          for (const v of Object.values(t.clrMap)) if (typeof v !== 'string' || v.length > 20) return bad('theme');
        }
      }
    }
    return { ok: true, ser };
  }

  // Picture bytes from the runner: only validated PNG/JPEG/WEBP data URLs within the caps reach the mapper. Anything else is dropped here and the mapper refuses that picture.
  const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  function checkMedia(media, skipped, o) {
    const out = { ok: true, media: {}, skipped: {} };
    if (media === undefined || media === null) return out;
    if (!plain(media) || Object.keys(media).length > 2000) return refuse('media-malformed', 'media');
    let total = 0;
    for (const [k, v] of Object.entries(media)) {
      if (typeof k !== 'string' || k.length > 300 || typeof v !== 'string' || v.length > 5500000 || (total += v.length) > o.maxMediaChars || !DATA_URL.test(v)) return refuse('media-malformed', 'entry');
      out.media[k] = v;
    }
    if (plain(skipped)) for (const [k, v] of Object.entries(skipped).slice(0, 2000)) if (typeof k === 'string' && k.length <= 300 && typeof v === 'string') out.skipped[k] = v.slice(0, 120);
    return out;
  }

  async function run(file, mapDraft, opts) {
    const o = { ...DEFAULTS, ...(opts || {}) };
    if (!(typeof Blob !== 'undefined' && file instanceof Blob)) return refuse('unsupported-source', typeof file);
    let rb; try { rb = await readBounded(file, o.maxInputBytes, o.signal); } catch (e) { return refuse('read-failed', e && e.message); }
    if (rb.aborted) return refuse('aborted', 'read');
    if (rb.over) return refuse('input-too-large', o.maxInputBytes);
    const verified = rb.bytes.slice();
    const g = await guardStage(rb.bytes, o);
    if (!g || g.ok !== true) return g && g.code ? refuse(g.code, g.detail) : refuse('guard-refused', '');
    if (o.signal && o.signal.aborted) return refuse('aborted', 'after-guard');
    const f = await frameStage(verified, o);
    if (!f.ok) return f;
    const c = checkDto(f.ser, o);
    if (!c.ok) return c;
    const mc = checkMedia(f.media, f.mediaSkipped, o);
    if (!mc.ok) return mc;
    if (o.signal && o.signal.aborted) return refuse('aborted', 'before-map');
    try { return { ok: true, map: mapDraft(c.ser, mc.media, mc.skipped) }; } catch (e) { return refuse('map-failed', e && e.message); }
  }

  // The staging path is only supported where the runner page is served with the isolating headers (the local server.py).
  // Anywhere else (static host with X-Frame-Options DENY, file:// from the ZIP) this returns false and the import stays unavailable.
  async function supported(opts, fetchFn) {
    const o = { ...DEFAULTS, ...(opts || {}) };
    try {
      const r = await (fetchFn || fetch)(o.base + 'runner.html', { cache: 'no-store' });
      if (!r || !r.ok) return false;
      const csp = String(r.headers.get('content-security-policy') || ''); const xfo = String(r.headers.get('x-frame-options') || '').toUpperCase();
      return csp.includes("default-src 'none'") && csp.includes("frame-ancestors 'self'") && csp.includes("connect-src 'none'") && xfo === 'SAMEORIGIN';
    } catch (e) { return false; }
  }

  return { run, checkDto, supported, DEFAULTS };
});
