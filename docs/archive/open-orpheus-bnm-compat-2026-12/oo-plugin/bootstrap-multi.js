(async function () {
  "use strict";
  var input = __BNM_POC_INPUT__;
  var out = window.__BNM_POC_RESULTS__ = window.__BNM_POC_RESULTS__ || { steps: [] };
  out.runtimeErrors = out.runtimeErrors || [];
  try { window.addEventListener('error', function (e) { try { out.runtimeErrorDetails = out.runtimeErrorDetails || []; out.runtimeErrorDetails.push({ t: Date.now(), message: String(e.message || '').slice(0, 300), stack: String(e.error && e.error.stack || '').slice(0, 1200), filename: String(e.filename || '').slice(0, 200), lineno: e.lineno || null, colno: e.colno || null }); } catch (_) {} }); } catch (_) {}
  try { window.addEventListener('error', function (e) { try { out.runtimeErrors.push(String(e.message || e.error || e)); } catch (_) {} }); window.addEventListener('unhandledrejection', function (e) { try { out.runtimeErrors.push('unhandledrejection: ' + String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); } catch (_) {} }); } catch (_) {}
  try { document.addEventListener('securitypolicyviolation', function (e) { try { out.spv = out.spv || []; out.spv.push({ blockedURI: String(e.blockedURI || '').slice(0, 300), violatedDirective: e.violatedDirective, effectiveDirective: e.effectiveDirective, sourceFile: String(e.sourceFile || '').slice(0, 200), lineNumber: e.lineNumber }); } catch (_) {} }); } catch (_) {}
  function mark(name, data) { out.steps.push(Object.assign({ t: Date.now(), name: name }, data || {})); }
  try {
    out.startedAt = Date.now();
    out.clientVersion = input.clientVersion || null;
    out.hijackProbe = window.__OO_HIJACK_PROBE__ === undefined ? null : window.__OO_HIJACK_PROBE__;
    out.startupProbe = window.__OO_STARTUP_PROBE__ === undefined ? null : window.__OO_STARTUP_PROBE__;
    out.startupReadyState = window.__OO_STARTUP_READYSTATE__ === undefined ? null : window.__OO_STARTUP_READYSTATE__;
    out.hijackModuleProbe = window.__OO_HIJACK_MODULE_PROBE__ === undefined ? null : window.__OO_HIJACK_MODULE_PROBE__;
    out.hijackModuleWrapped = window.__OO_HIJACK_MODULE_WRAPPED__ === undefined ? null : window.__OO_HIJACK_MODULE_WRAPPED__;
    out.hijackModuleLast = window.__OO_HIJACK_MODULE_LAST__ === undefined ? null : window.__OO_HIJACK_MODULE_LAST__;
    out.hijackRuleApplied = window.__OO_HIJACK_RULE_APPLIED__ === undefined ? null : window.__OO_HIJACK_RULE_APPLIED__;
    out.hijackRulesSelected = window.__OO_HIJACK_RULES_SELECTED__ === undefined ? null : window.__OO_HIJACK_RULES_SELECTED__;
    out.hijackRuleStats = window.__OO_HIJACK_RULE_STATS__ === undefined ? null : window.__OO_HIJACK_RULE_STATS__;
    out.webpackPushUrls = window.__OO_WEBPACK_PUSH_URLS__ === undefined ? null : window.__OO_WEBPACK_PUSH_URLS__;
    out.hijackRuleKey = window.__OO_HIJACK_RULE_KEY__ === undefined ? null : window.__OO_HIJACK_RULE_KEY__;
    out.hijackRuleId = window.__OO_HIJACK_RULE_ID__ === undefined ? null : window.__OO_HIJACK_RULE_ID__;
    out.hijackRuleModule = window.__OO_HIJACK_RULE_MODULE__ === undefined ? null : window.__OO_HIJACK_RULE_MODULE__;
    out.hijackRuleDelta = window.__OO_HIJACK_RULE_DELTA__ === undefined ? null : window.__OO_HIJACK_RULE_DELTA__;
    out.hijackRuleError = window.__OO_HIJACK_RULE_ERROR__ === undefined ? null : window.__OO_HIJACK_RULE_ERROR__;
    out.rnpDispatchHookCalls = window.__OO_HIJACK_RNP_HOOK_CALLS__ === undefined ? null : window.__OO_HIJACK_RNP_HOOK_CALLS__;
    out.rnpDispatchHookFirst = window.__OO_HIJACK_RNP_HOOK_FIRST__ === undefined ? null : window.__OO_HIJACK_RNP_HOOK_FIRST__;
    out.onProcessLyricsCalls = window.__OO_ON_PROCESS_LYRICS_CALLS__ === undefined ? null : window.__OO_ON_PROCESS_LYRICS_CALLS__;
    out.hijackActionFlags = { prepend: window.__OO_ACTION_PREPEND__ === undefined ? null : window.__OO_ACTION_PREPEND__, append: window.__OO_ACTION_APPEND__ === undefined ? null : window.__OO_ACTION_APPEND__, regex: window.__OO_ACTION_REGEX__ === undefined ? null : window.__OO_ACTION_REGEX__, replace: window.__OO_ACTION_REPLACE__ === undefined ? null : window.__OO_ACTION_REPLACE__ };
    out.webpackPushLog = window.__OO_WEBPACK_PUSH_LOG__ === undefined ? null : window.__OO_WEBPACK_PUSH_LOG__;
    out.webpackPushCount = window.__OO_WEBPACK_PUSH_LOG__ ? window.__OO_WEBPACK_PUSH_LOG__.length : null;
    out.webpackHookError = window.__OO_WEBPACK_HOOK_ERR__ === undefined ? null : window.__OO_WEBPACK_HOOK_ERR__;
    out.webpackRuntimePushCaptured = window.__OO_WEBPACK_RUNTIME_PUSH_CAPTURED__ === undefined ? null : window.__OO_WEBPACK_RUNTIME_PUSH_CAPTURED__;
    out.webpackPreRuntimeCount = window.__OO_WEBPACK_PRE_RUNTIME_COUNT__ === undefined ? null : window.__OO_WEBPACK_PRE_RUNTIME_COUNT__;
    out.webpackJsonpLength = window.webpackJsonp ? window.webpackJsonp.length : null;
    out.reactGlobals = { React: typeof window.React, ReactDOM: typeof window.ReactDOM };
  try { out.resources = performance.getEntriesByType('resource').map(function (e) { return e.name; }).filter(function (n) { return n.indexOf('orpheus:') === 0; }).slice(0, 200); out.scriptSrcs = Array.prototype.map.call(document.scripts || [], function (s) { return s.src || ''; }).filter(Boolean).slice(0, 100); } catch (e) {}
    out.channelPresent = !!(window.channel && typeof window.channel.call === 'function');
    function findDvaStore() {
      try {
        var rootEl = document.querySelector('#root') || document.body;
        if (!rootEl) return null;
        var rootFiber = null;
        try { rootFiber = rootEl._reactRootContainer && rootEl._reactRootContainer._internalRoot && rootEl._reactRootContainer._internalRoot.current; } catch (e) {}
        if (!rootFiber) {
          var keys = Object.keys(rootEl);
          for (var ki = 0; ki < keys.length; ki++) {
            if (keys[ki].indexOf('__reactContainer$') !== 0) continue;
            var r = rootEl[keys[ki]];
            rootFiber = r && r.stateNode && r.stateNode.current ? r.stateNode.current : r;
            if (rootFiber) break;
          }
        }
        if (!rootFiber) return null;
        var stack = [rootFiber]; var seen = 0;
        while (stack.length && seen < 5000) {
          var f = stack.pop(); seen++; if (!f) continue;
          try {
            var mp = f.memoizedProps;
            if (mp) {
              var cands = [mp.store, mp.value, mp.app && mp.app._store, f.stateNode && f.stateNode.store];
              for (var ci = 0; ci < cands.length; ci++) { var c = cands[ci]; if (c && typeof c.getState === 'function' && typeof c.dispatch === 'function' && c.getState() && c.getState().playing) return c; }
            }
          } catch (e) {}
          try { if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling); } catch (e) {}
        }
      } catch (e) {}
      return null;
    }
    try {
      var probeStore = findDvaStore();
      if (probeStore) {
        var pstate = probeStore.getState();
        var pplaying = pstate.playing || {};
        out.storeProbe = { found: true, stateKeys: Object.keys(pstate).slice(0, 30), playingKeys: Object.keys(pplaying).slice(0, 60), playingState: pplaying.playingState, playId: pplaying.playId || null, curTrackType: typeof pplaying.curTrack, resourceTrackId: pplaying.resourceTrackId || null, hasCurPlaying: !!pplaying.curPlaying, volume: pplaying.playingVolume };
      } else { out.storeProbe = { found: false }; }
    } catch (e) { out.storeProbe = { error: String(e && e.stack || e) }; }
    out.legacyNativeCmderType = typeof window.legacyNativeCmder;
    out.webpackJsonpPresent = !!(window.webpackJsonp && Array.isArray(window.webpackJsonp));
    out.fetchLog = [];
    var origFetch = window.fetch;
    function headersPlain(input) {
      var h = {};
      try {
        if (!input) return h;
        if (typeof input.forEach === 'function' && !Array.isArray(input)) input.forEach(function (v, k) { h[String(k)] = String(v); });
        else if (Array.isArray(input)) input.forEach(function (p) { if (p && p.length === 2) h[String(p[0])] = String(p[1]); });
        else Object.keys(input).forEach(function (k) { h[String(k)] = String(input[k]); });
      } catch (e) {}
      return h;
    }
    function networkFetchViaChannel(req) {
      return new Promise(function (resolve, reject) {
        var done = false;
        var timer = setTimeout(function () { if (done) return; done = true; out.networkFetchTimeouts = (out.networkFetchTimeouts || []).concat([String(req.url).slice(0, 200)]); reject(new TypeError('Failed to fetch')); }, 15000);
        try {
          window.channel.call('network.fetch', function () {
            if (done) return; done = true; clearTimeout(timer);
            var a = Array.prototype.slice.call(arguments);
            var r = a.length && Array.isArray(a[0]) ? a[0][0] : a[0];
            if (r && typeof r.status === 'number' && typeof r.blob === 'string') { if (r.status === 0) out.networkFetchZero = (out.networkFetchZero || []).concat([{ url: String(req.url).slice(0, 200), code: r.code, error: String(r.error || '').slice(0, 300), blobLen: r.blob.length }]); resolve(r); } else { out.networkFetchBadShape = (out.networkFetchBadShape || []).concat([String(req.url).slice(0, 200)]); reject(new TypeError('Failed to fetch')); }
          }, [req]);
        } catch (e) { done = true; clearTimeout(timer); reject(e); }
      });
    }
    function proxyFetchViaNetwork(input, init) {
      out.proxyStart = (out.proxyStart || 0) + 1;
      var u = typeof input === 'string' ? input : (input && input.url) || String(input);
      var parsed = null; try { parsed = new URL(u, location.href); } catch (e) {}
      if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return Promise.reject(new TypeError('Failed to fetch'));
      if (init && init.mode === 'no-cors') return Promise.reject(new TypeError('Failed to fetch'));
      if (init && init.signal && init.signal.aborted) return Promise.reject(new DOMException('The user aborted a request.', 'AbortError'));
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var hs = {};
      if (input && input.headers) Object.assign(hs, headersPlain(input.headers));
      if (init && init.headers) Object.assign(hs, headersPlain(init.headers));
      var body = init && init.body;
      if (body != null && typeof body !== 'string') { try { body = JSON.stringify(body); } catch (e) {} }
      var req = { url: parsed.href, method: method, headers: hs, retryCount: 0 };
      if (body != null && method !== 'GET' && method !== 'HEAD') req.body = byteStringOrString(body);
      var promise = networkFetchViaChannel(req).then(function (r) {
        var status = Number(r.status) || 0; if (!status) throw new TypeError('Failed to fetch');
        var hd = new Headers();
        if (r.headers && typeof r.headers === 'object') Object.keys(r.headers).forEach(function (k) { if (/^(content-length|content-encoding|transfer-encoding)$/i.test(k)) return; try { hd.set(String(k), String(r.headers[k])); } catch (e) {} });
        if (!hd.has('content-type') && r.blob && /^\s*[\[{]/.test(r.blob)) { try { hd.set('content-type', 'application/json'); } catch (e) {} }
        return new Response(String(r.blob == null ? '' : r.blob), { status: status, headers: hd });
      });
      if (init && init.signal) { var sig = init.signal; promise = Promise.race([promise, new Promise(function (_, reject) { if (sig.aborted) reject(new DOMException('The user aborted a request.', 'AbortError')); else sig.addEventListener('abort', function () { reject(new DOMException('The user aborted a request.', 'AbortError')); }, { once: true }); })]); }
      return promise;
    }
    function byteStringOrString(v) { return typeof v === 'string' ? v : String(v); }
    function hostNetFetch(url, opts) {
      opts = opts || {};
      var method = String(opts.method || 'GET').toUpperCase();
      var hs = headersPlain(opts.headers || {});
      var body = opts.body; if (body != null && typeof body !== 'string') { try { body = JSON.stringify(body); } catch (e) {} }
      var req = { url: String(url), method: method, headers: hs, retryCount: 0 };
      if (body != null && method !== 'GET' && method !== 'HEAD') req.body = body;
      return networkFetchViaChannel(req).then(function (r) {
        var status = Number(r.status) || 0;
        if (!status) throw new Error(r.error || 'network.fetch failed');
        var blob = typeof r.blob === 'string' ? r.blob : '';
        var text = blob.slice(0, 200000);
        var hdr = r.headers && typeof r.headers === 'object' ? r.headers : {};
        var ct = hdr['content-type'] || hdr['Content-Type'] || '';
        var out = { ok: status >= 200 && status < 300, status: status, contentType: ct, size: (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(blob).length : blob.length), text: text, bodyBase64: null, json: null };
        if (opts.responseType === 'json') { try { out.json = JSON.parse(blob); } catch (e) {} }
        if (opts.responseType === 'base64') { try { out.bodyBase64 = btoa(unescape(encodeURIComponent(blob))); out.text = ''; } catch (e) {} }
        return out;
      });
    }
    try {
      window.fetch = function (input, init) {
        var u = typeof input === 'string' ? input : (input && input.url) || String(input);
        return origFetch.apply(window, arguments).then(function (resp) {
          if (out.fetchLog.length < 500) out.fetchLog.push({ url: String(u).slice(0, 300), status: resp.status, ok: resp.ok });
          return resp;
        }, function (err) {
          if (out.fetchLog.length < 500) out.fetchLog.push({ url: String(u).slice(0, 300), error: String(err && err.name || '') + ': ' + String(err && err.message || err) });
          return proxyFetchViaNetwork(input, init).then(function (resp) {
            if (out.fetchLog.length < 500) out.fetchLog.push({ url: String(u).slice(0, 300), via: 'network.fetch', status: resp.status, ok: resp.ok });
            return resp;
          }).catch(function (proxyErr) {
            if (out.fetchLog.length < 500) out.fetchLog.push({ url: String(u).slice(0, 300), proxyError: String(proxyErr && proxyErr.name || '') + ': ' + String(proxyErr && proxyErr.message || proxyErr), proxyStack: String(proxyErr && proxyErr.stack || '').slice(0, 800) });
            out.proxyFailedInit = out.proxyFailedInit || []; out.proxyFailedInit.push({ url: String(u).slice(0, 200), hasInit: !!init, initKeys: init ? Object.keys(init) : null, mode: init && init.mode || null, method: init && init.method || null, signal: !!(init && init.signal), aborted: !!(init && init.signal && init.signal.aborted), stack: String(proxyErr && proxyErr.stack || '').slice(0, 800) });
            throw err;
          });
        });
      };
    } catch (e) { out.fetchWrapError = String(e); }
    try { var origWarn = console.warn; console.warn = function () { try { out.consoleWarnings = out.consoleWarnings || []; out.consoleWarnings.push(Array.prototype.slice.call(arguments).map(String).join(' ').slice(0, 1000)); } catch (_) {} return origWarn.apply(console, arguments); }; } catch (e) {}
    try { out.cspMeta = Array.prototype.map.call(document.querySelectorAll('meta[http-equiv]'), function (m) { return m.getAttribute('http-equiv') + '=' + String(m.content).slice(0, 500); }).join(' | ').slice(0, 2000); } catch (e) {}
    try { out.appConf = window.APP_CONF ? JSON.stringify(window.APP_CONF).slice(0, 500) : null; } catch (e) {}
    out.locationAtProbe = location.href;
    try {
      var probeStore2 = findDvaStore();
      if (probeStore2) {
        var ps2 = probeStore2.getState(); var pl2 = ps2.playing || {}; var ct2 = pl2.curTrack; var cp2 = pl2.curPlaying;
        out.storeProbe2 = { curTrackPreview: ct2 && typeof ct2 === 'object' ? { id: ct2.id, name: ct2.name, duration: ct2.duration, arCount: ct2.ar && ct2.ar.length, alName: ct2.al && ct2.al.name } : ct2, curTrackKeys: ct2 && typeof ct2 === 'object' ? Object.keys(ct2).slice(0, 20) : null, curPlayingKeys: cp2 && typeof cp2 === 'object' ? Object.keys(cp2).slice(0, 20) : null, curPlayingTrackId: cp2 && cp2.resourceTrackId || null, playingListKeys: ps2.playingList ? Object.keys(ps2.playingList).slice(0, 20) : null };
      }
    } catch (e) { out.storeProbe2Error = String(e && e.stack || e); }
    try {
      var ln = window.legacyNativeCmder;
      out.legacyProbe = { keys: Object.keys(ln).slice(0, 40), callType: typeof ln.call, appendType: typeof ln.appendRegisterCall, adapter: !!ln._envAdapter, adapterCall: !!(ln._envAdapter && typeof ln._envAdapter.callAdapter === 'function') };
      if (ln && typeof ln.call === 'function') {
        await new Promise(function (resolve) { var done = false; var fin = function (v) { if (done) return; done = true; out.legacyGetPlayedTime = v; resolve(); }; try { ln.call('audioplayer.getPlayedTime', { playId: (probeStore2 && probeStore2.getState().playing && probeStore2.getState().playing.playId) || '' }, fin); } catch (e) { out.legacyGetPlayedTimeError = String(e && e.stack || e); resolve(); } setTimeout(function () { if (!done) { done = true; out.legacyGetPlayedTimeTimeout = true; resolve(); } }, 2000); });
      }
    } catch (e) { out.legacyProbeError = String(e && e.stack || e); }
    try {
      var pg = probeStore2 && probeStore2.getState().playing || {};
      var chpt = await callRaw('audioplayer.getPlayedTime', { playId: pg.playId || '' });
      out.channelGetPlayedTime = chpt;
    } catch (e) { out.channelGetPlayedTimeError = String(e && e.stack || e); }
    var originalConsoleError = console.error;
    console.error = function () { try { out.consoleErrors = out.consoleErrors || []; out.consoleErrors.push(Array.prototype.slice.call(arguments).map(String).join(' ').slice(0, 2000)); } catch (_) {} return originalConsoleError.apply(console, arguments); };
    out.channelCalls = [];
    try {
      var originalChannelCall = window.channel.call;
      window.channel.call = function (cmd) { if (out.channelCalls.length < 200) out.channelCalls.push(String(cmd)); return originalChannelCall.apply(window.channel, arguments); };
    } catch (e) { out.channelPatchError = String(e && e.stack || e); }
    function callRaw() {
      var cmd = arguments[0];
      var args = Array.prototype.slice.call(arguments, 1);
      return new Promise(function (resolve, reject) {
        var done = false;
        var timer = setTimeout(function () {
          if (done) return;
          done = true;
          reject(new Error('channel.call timeout: ' + cmd));
        }, 10000);
        try {
          window.channel.call(cmd, function () {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(Array.prototype.slice.call(arguments));
          }, args);
        } catch (e) { done = true; clearTimeout(timer); reject(e); }
      });
    }
    var ncm = {
      version: input.clientVersion || null,
      call: function () { return callRaw.apply(null, arguments).then(function (r) { return r.length > 1 ? r : r[0]; }); },
      callRaw: callRaw,
      on: function (event, handler) { try { window.channel.registerCall(event, handler); return function () {}; } catch (e) { return function () {}; } },
      getNCMVersion: function () { return input.clientVersion || null; },
      openUrl: function (u) { try { window.channel.call('os.navigateExternal', function () {}, [String(u || '')]); return true; } catch (e) { return false; } }
    };
    function getPlaybackSnapshot() {
      try {
        var st = findDvaStore(); if (!st) return null;
        var state = st.getState(); var playing = state && state.playing ? state.playing : null;
        if (!playing) return null;
        return { store: st, state: state, playing: playing };
      } catch (e) { return null; }
    }
    function parseMaybe(v) { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return null; } }
    function buildPlayingSong(playing) {
      if (!playing) return null;
      var track = parseMaybe(playing.curTrack);
      if (!track && playing.resourceTrackId) track = { id: playing.resourceTrackId, name: playing.resourceName, duration: (playing.resourceDuration || 0) * 1000 };
      if (!track || typeof track !== 'object' || !track.id) return null;
      var artists = parseMaybe(playing.resourceArtists);
      return { data: track, from: { fm: false }, artists: Array.isArray(artists) ? artists : (track.artists || null), playId: playing.playId || null, state: playing.playingState, volume: playing.playingVolume };
    }
    var playbackProgress = { playId: null, current: 0, duration: 0, ratio: 0, updatedAt: 0 };
    function refreshPlaybackProgress() {
      try {
        var snap = getPlaybackSnapshot(); if (!snap || !snap.playing.curTrack) return;
        var p = snap.playing; var pid = String(p.playId || '');
        var song = buildPlayingSong(p); var durMs = song && song.data && song.data.duration ? Number(song.data.duration) : 0;
        callRaw('audioplayer.getPlayedTime', { playId: pid }).then(function (r) {
          var v = Array.isArray(r) ? r[0] : r;
          if (v && typeof v.playedTime === 'number') { var cur = Math.max(0, Number(v.playedTime) || 0); playbackProgress = { playId: pid || null, current: cur, duration: durMs / 1000, ratio: durMs > 0 ? Math.min(1, cur / (durMs / 1000)) : 0, updatedAt: Date.now() }; }
        }).catch(function () {});
      } catch (e) {}
    }
    setInterval(function () { refreshPlaybackProgress(); }, 1000);
    ncm.getPlayingSong = function () { var snap = getPlaybackSnapshot(); return snap ? buildPlayingSong(snap.playing) : null; };
    ncm.getPlaying = function () { var song = ncm.getPlayingSong(); if (!song || !song.data) return null; return { id: song.data.id, title: song.data.name, type: 'normal' }; };
    ncm.getPlayingProgress = function () {
      var snap = getPlaybackSnapshot(); if (!snap) return null;
      var song = buildPlayingSong(snap.playing); if (!song) return null;
      var pid = String(snap.playing.playId || '');
      if (playbackProgress.playId !== pid) { playbackProgress = { playId: pid || null, current: 0, duration: 0, ratio: 0, updatedAt: 0 }; refreshPlaybackProgress(); }
      var durMs = song.data && song.data.duration ? Number(song.data.duration) : 0;
      return { playId: pid || null, current: playbackProgress.current, position: playbackProgress.current, duration: durMs / 1000, ratio: durMs > 0 ? Math.min(1, playbackProgress.current / (durMs / 1000)) : playbackProgress.ratio, updatedAt: playbackProgress.updatedAt };
    };
    ncm.getPlaybackState = function () {
      var snap = getPlaybackSnapshot(); if (!snap) return { state: 'unknown', playingState: null, volume: null, playId: null };
      var p = snap.playing || {}; var n = p.curTrack ? Number(p.playingState) : null;
      var name = n === 2 ? 'playing' : n === 1 ? 'paused' : n === 0 ? 'stopped' : n === -1 ? 'ended' : 'unknown';
      return { state: name, playingState: isFinite(n) ? n : null, volume: p.playingVolume != null ? p.playingVolume : null, playId: p.playId || null };
    };
    function dispatchPlayback(type, payload) {
      var snap = getPlaybackSnapshot(); if (!snap) return false;
      try { snap.store.dispatch(payload === undefined ? { type: type } : { type: type, payload: payload }); return true; } catch (e) { return false; }
    }
    ncm.play = function () { return dispatchPlayback('playing/resume', { triggerScene: 'unknown' }); };
    ncm.pause = function () { return dispatchPlayback('playing/pause'); };
    ncm.togglePlay = function () { var snap = getPlaybackSnapshot(); var n = snap ? Number(snap.playing.playingState) : null; return n === 2 ? ncm.pause() : ncm.play(); };
    ncm.next = function () { return dispatchPlayback('playingList/jump2Track', { flag: 1, type: 'call', triggerScene: 'unknown' }); };
    ncm.prev = function () { return dispatchPlayback('playingList/jump2Track', { flag: -1, type: 'call', triggerScene: 'unknown' }); };
    ncm.dispatch = function (type, payload) { return dispatchPlayback(type, payload); };
    ncm.seek = function (seconds) {
      var snap = getPlaybackSnapshot(); if (!snap) return false;
      var song = buildPlayingSong(snap.playing); var durMs = song && song.data && song.data.duration ? Number(song.data.duration) : 0;
      var sec = Number(seconds); if (!isFinite(sec) || sec < 0) return false;
      if (durMs > 0) sec = Math.min(durMs / 1000, sec);
      if (!dispatchPlayback('playing/setPlayingPosition', { duration: sec })) return false;
      playbackProgress.current = sec; playbackProgress.updatedAt = Date.now(); playbackProgress.playId = snap.playing.playId || playbackProgress.playId;
      setTimeout(function () { refreshPlaybackProgress(); }, 300);
      return true;
    };
    var app = {
      getDataPath: function () { return Promise.resolve(input.dataPath || ''); },
      getNCMVersion: ncm.getNCMVersion,
      getVersion: function () { return input.clientVersion || null; },
      getSucceededHijacks: function () { try { var st = window.__OO_HIJACK_RULE_STATS__ || {}; return Object.keys(st).filter(function (k) { return st[k] && st[k].applied > 0; }); } catch (e) { return []; } },
      openFileDialog: function (filter, initialDir) { return bridgeRequest('openFileDialog', [filter == null ? '' : String(filter), initialDir == null ? '' : String(initialDir)]); },
      reloadPlugins: function () { return true; }
    };
    var utils = {
      delay: function (ms) { return new Promise(function (r) { setTimeout(r, ms || 0); }); },
      waitForElement: function (sel, interval, parent) {
        var ms = Number(interval) > 0 ? Number(interval) : 100;
        var root = parent || document;
        return new Promise(function (resolve) {
          var t = setInterval(function () { try { var el = root.querySelector(sel); if (el) { clearInterval(t); resolve(el); } } catch (e) {} }, ms);
        });
      },
      waitForFunction: function (fn, interval) {
        var ms = Number(interval) > 0 ? Number(interval) : 100;
        return new Promise(function (resolve) {
          var t = setInterval(function () { try { var v = fn(); if (v) { clearInterval(t); resolve(v); } } catch (e) {} }, ms);
        });
      },
      debounce: function (fn, ms) { var t = null; return function () { var args = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, args); }, ms || 200); }; }
    };
    var bridgeApi = window.__bnmCompatBridge;
    out.bridgePresent = !!(bridgeApi && typeof bridgeApi.request === 'function');
    out.syncBridgePresent = !!(bridgeApi && typeof bridgeApi.requestSync === 'function');
    out.nativeReads = [];
    function bridgeRequestSync(op, args) {
      if (!out.syncBridgePresent) throw new Error('__bnmCompatBridge.requestSync is not available');
      return bridgeApi.requestSync(op, args || []);
    }
    function bridgeRequest(op, args) {
      if (!out.bridgePresent) return Promise.reject(new Error('__bnmCompatBridge is not available'));
      return Promise.resolve(bridgeApi.request(op, args || []));
    }
    var fileSystem = {
      exists: function (p) { return bridgeRequest('exists', [String(p)]); },
      mkdir: function (p) { return bridgeRequest('mkdir', [String(p)]); },
      writeFileText: function (p, t) { return bridgeRequest('writeFileText', [String(p), t == null ? '' : String(t)]); },
      readFileText: function (p) { return bridgeRequest('readFileText', [String(p)]); },
      readDir: function (p) { return bridgeRequest('readDir', [String(p)]); },
      remove: function (p) { return bridgeRequest('remove', [String(p)]); },
      rename: function (p, d) { return bridgeRequest('rename', [String(p), String(d)]); },
      mountFile: function (p) { return bridgeRequest('mountFile', [String(p)]); }
    };
    function makeDom(tag, settings) {
      var node = document.createElement(tag);
      if (settings) {
        Object.keys(settings).forEach(function (k) {
          if (k === 'class' && Array.isArray(settings[k])) node.className = settings[k].join(' ');
          else if (k === 'innerText') node.innerText = settings[k];
          else if (k === 'style' && typeof settings[k] === 'object') Object.assign(node.style, settings[k]);
          else node.setAttribute(k, settings[k]);
        });
      }
      for (var i = 2; i < arguments.length; i++) { var child = arguments[i]; if (child === null || child === undefined) continue; node.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child))); }
      return node;
    }
    window.dom = window.dom || makeDom;
    out.reactInfoBefore = { ReactVersion: window.React && window.React.version || null, ReactDOMVersion: window.ReactDOM && window.ReactDOM.version || null, hType: typeof window.h, hIsReactCreate: !!(window.React && window.h === window.React.createElement), fIsReactFragment: !!(window.React && window.f === window.React.Fragment) };
    try { if (window.React) { window.h = window.React.createElement; window.f = window.React.Fragment; } } catch (e) { out.hfSetError = String(e); }
    out.reactInfoAfter = { hIsReactCreate: !!(window.React && window.h === window.React.createElement), fIsReactFragment: !!(window.React && window.f === window.React.Fragment) };
    try {
      var pe = window.React.createElement('div', null, 'x');
      out.reactElemProbe = { keys: Object.keys(pe), types: Object.keys(pe).map(function (k) { return k + ':' + typeof pe[k]; }), symForType: typeof Symbol.for, symVal: String(Symbol.for('react.element')), elemType: typeof pe.$$typeof, elemTypeStr: String(pe.$$typeof), eq: pe.$$typeof === Symbol.for('react.element'), json: JSON.stringify(pe).slice(0, 200), tag: Object.prototype.toString.call(pe) };
    } catch (e) { out.reactElemProbeError = String(e && e.stack || e); }
    try {
      var origReactCreate = window.React.createElement;
      window.h = function (type) {
        for (var ai = 2; ai < arguments.length; ai++) {
          var c = arguments[ai];
          if (c && typeof c === 'object' && !Array.isArray(c)) {
            var accepted = c.$$typeof === Symbol.for('react.element') || c.$$typeof === Symbol.for('react.portal');
            if (!accepted) (out.badHChildren = out.badHChildren || []).push({ t: typeof c.$$typeof, ts: String(c.$$typeof).slice(0, 80), keys: Object.keys(c).slice(0, 12), ctype: typeof c.type, stack: (new Error()).stack.split('\n').slice(0, 8).join(' | ').slice(0, 800) });
          }
        }
        return origReactCreate.apply(window.React, arguments);
      };
      window.f = window.React.Fragment;
    } catch (e) { out.hSpyError = String(e); }
    try {
      var rtRoot = document.createElement('div');
      var rtPortalHost = document.createElement('div');
      var rtEl = window.h(window.f, null, 'a', window.h('span', null, 'b'), window.ReactDOM.createPortal(window.h('div', null, 'portal'), rtPortalHost));
      window.ReactDOM.render(rtEl, rtRoot);
      out.reactRenderTest = { ok: true, html: rtRoot.innerHTML.slice(0, 300) };
    } catch (e) { out.reactRenderTest = { error: String(e && e.stack || e).slice(0, 1500) }; }
    if (!window.APP_CONF) { try { window.APP_CONF = { appver: input.clientVersion || '3.1.44.205670', version: input.clientVersion || '3.1.44.205670', buildver: String(input.clientVersion || '').split('.').slice(-1)[0] || '' }; } catch (e) {} }
    var betterncm = { version: 'bnm-compat-poc', ncm: ncm, app: app, utils: utils };
    betterncm.fs = fileSystem;
    betterncm.host = { net: { fetch: hostNetFetch } };
    window.betterncm = betterncm;
    try {
      window.betterncm_native = {
        fs: {
          readFileText: function (p) { var t = bridgeRequestSync('readFileText', [String(p)]); out.nativeReads.push({ path: String(p), length: typeof t === 'string' ? t.length : 0 }); return t; },
          exists: function (p) { return bridgeRequestSync('exists', [String(p)]); },
          readDir: function (p) { return bridgeRequestSync('readDir', [String(p)]); },
          writeFileText: function (p, t) { return bridgeRequestSync('writeFileText', [String(p), t == null ? '' : String(t)]); },
          mkdir: function (p) { return bridgeRequestSync('mkdir', [String(p)]); },
          remove: function (p) { return bridgeRequestSync('remove', [String(p)]); },
          rename: function (p, d) { return bridgeRequestSync('rename', [String(p), String(d)]); }
        },
        app: { version: function () { return 'bnm-compat-poc'; }, datapath: function () { return input.dataPath || ''; }, ncmpath: function () { return ''; } }
      };
      out.betterncmNativeInstalled = true;
    } catch (e) { out.betterncmNativeError = String(e && e.stack || e); }
    window.betterncmFetch = window.betterncmFetch || function () { return window.fetch.apply(window, arguments); };
    out.betterncmInstalled = true;
    try {
      if (!out.bridgePresent) throw new Error('__bnmCompatBridge missing');
      var stDir = String(input.dataPath || '').replace(/[\\/]+$/, '') + '/bnm-compat-selftest-' + Date.now();
      var stFile = stDir + '/probe.txt';
      var stBefore = await bridgeRequest('exists', [stDir]);
      await bridgeRequest('mkdir', [stDir]);
      await bridgeRequest('writeFileText', [stFile, 'hello-from-bridge']);
      var stAfter = await bridgeRequest('exists', [stDir]);
      var stText = await bridgeRequest('readFileText', [stFile]);
      await bridgeRequest('remove', [stDir]);
      out.fsBridgeSelfTest = { before: stBefore, after: stAfter, text: stText, removed: !(await bridgeRequest('exists', [stDir])) };
    } catch (e) { out.fsBridgeSelfTestError = String(e && e.stack || e); }
    try {
      var mf = await bridgeRequest('mountFile', [String(input.pluginPath || '') + '/index.css']);
      out.mountFileTest = { isString: typeof mf === 'string', prefix: String(mf).slice(0, 60), length: String(mf).length };
    } catch (e) { out.mountFileTestError = String(e && e.stack || e); }
    var pluginInputs = Array.isArray(input.plugins) ? input.plugins : (input.slug ? [input] : []);
    out.pluginCount = pluginInputs.length;
    out.preloadErrors = input.loadErrors || [];
    out.loadOrderInfo = input.loadOrderInfo || null;
    var loadedPlugins = window.loadedPlugins = window.loadedPlugins || Object.create(null);
    out.loadedPluginsBefore = Object.keys(loadedPlugins);
    out.styleCountBefore = document.querySelectorAll('style').length;
    var compat = window.__bnmCompat = window.__bnmCompat || {};
    compat.version = 'bnm-compat-poc-multi-1';
    compat.loadedPlugins = loadedPlugins;
    compat.loadOrder = [];
    compat.records = {};
    var disabledKey = 'bnm-compat.disabledPlugins.v1';
    function disabledList() { try { var v = JSON.parse(localStorage.getItem(disabledKey) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
    function setDisabledState(slug, disabled) { var v = disabledList(); var i = v.indexOf(slug); if (disabled && i < 0) v.push(slug); if (!disabled && i >= 0) v.splice(i, 1); try { localStorage.setItem(disabledKey, JSON.stringify(v)); } catch (e) {} return v; }
    out.disabledPluginsAtStart = disabledList();

    function createCleanupTracker(slug) {
      var timers = [], intervals = [], rafs = [], listeners = [], nativeSubs = [], nodes = new Set();
      var active = false, ran = false, observer = null, saved = {};
      function captureRecords(ms) { if (!ms) return; ms.forEach(function (m) { for (var i = 0; i < m.addedNodes.length; i++) { var n = m.addedNodes[i]; if (n && n.nodeType === 1 && nodes.size < 500) nodes.add(n); } }); }
      function begin() {
        if (active) return;
        active = true;
        try {
          saved.setTimeout = window.setTimeout; saved.setInterval = window.setInterval;
          saved.clearTimeout = window.clearTimeout; saved.clearInterval = window.clearInterval; saved.cancelAnimationFrame = window.cancelAnimationFrame;
          window.setTimeout = function (fn, ms) { var id = saved.setTimeout.apply(window, arguments); try { if (active) timers.push(id); } catch (e) {} return id; };
          window.setInterval = function (fn, ms) { var id = saved.setInterval.apply(window, arguments); try { if (active) intervals.push(id); } catch (e) {} return id; };
          if (typeof window.requestAnimationFrame === 'function') { saved.requestAnimationFrame = window.requestAnimationFrame; window.requestAnimationFrame = function (fn) { var id = saved.requestAnimationFrame.apply(window, arguments); try { if (active) rafs.push(id); } catch (e) {} return id; }; }
        } catch (e) {}
        try {
          var proto = window.EventTarget && window.EventTarget.prototype;
          if (proto && proto.addEventListener) { if (!saved.addEventListener) saved.addEventListener = proto.addEventListener; proto.addEventListener = function (type, fn, opts) { try { if (active) listeners.push([this, type, fn, opts]); } catch (e) {} return saved.addEventListener.call(this, type, fn, opts); }; }
        } catch (e) {}
        try {
          var c = window.legacyNativeCmder;
          if (c && typeof c.appendRegisterCall === 'function') { if (!saved.appendRegisterCall) saved.appendRegisterCall = c.appendRegisterCall; c.appendRegisterCall = function (ev, ns, cb) { var r = saved.appendRegisterCall.apply(c, arguments); try { if (active) nativeSubs.push([ev, ns, cb]); } catch (e) {} return r; }; }
        } catch (e) {}
        try {
          if (window.MutationObserver) {
            observer = new MutationObserver(function (ms) { if (active) captureRecords(ms); });
            observer.observe(document.head || document.documentElement, { childList: true, subtree: true });
          }
        } catch (e) { observer = null; }
      }
      function end() {
        if (!active) return;
        active = false;
        try { if (saved.setTimeout) window.setTimeout = saved.setTimeout; } catch (e) {}
        try { if (saved.setInterval) window.setInterval = saved.setInterval; } catch (e) {}
        try { if (saved.requestAnimationFrame) window.requestAnimationFrame = saved.requestAnimationFrame; } catch (e) {}
        try { var proto = window.EventTarget && window.EventTarget.prototype; if (proto && saved.addEventListener) proto.addEventListener = saved.addEventListener; } catch (e) {}
        try { var c = window.legacyNativeCmder; if (c && saved.appendRegisterCall) c.appendRegisterCall = saved.appendRegisterCall; } catch (e) {}
        try { if (observer) { captureRecords(observer.takeRecords()); observer.disconnect(); } } catch (e) {}
        observer = null;
      }
      function stats() { return { ran: ran, timers: timers.length, intervals: intervals.length, rafs: rafs.length, listeners: listeners.length, nativeSubs: nativeSubs.length, nodes: nodes.size }; }
      function run() {
        if (ran) return stats();
        ran = true;
        var result = stats();
        try { if (observer) observer.disconnect(); } catch (e) {} observer = null;
        timers.forEach(function (id) { try { (saved.clearTimeout || window.clearTimeout)(id); } catch (e) {} });
        intervals.forEach(function (id) { try { (saved.clearInterval || window.clearInterval)(id); } catch (e) {} });
        rafs.forEach(function (id) { try { (saved.cancelAnimationFrame || window.cancelAnimationFrame)(id); } catch (e) {} });
        listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} });
        nativeSubs.forEach(function (n) { try { var c = window.legacyNativeCmder; if (c && typeof c.removeRegisterCall === 'function') c.removeRegisterCall(n[0], n[1], n[2]); } catch (e) {} });
        nodes.forEach(function (n) { try { if (n.parentNode) n.parentNode.removeChild(n); } catch (e) {} });
        timers.length = 0; intervals.length = 0; rafs.length = 0; listeners.length = 0; nativeSubs.length = 0; nodes.clear();
        return result;
      }
      return { begin: begin, end: end, run: run, stats: stats, slug: slug };
    }

    function makePluginRecord(pinput, index) {
      var slug = String(pinput.slug || ('plugin-' + index));
      var hooks = { load: [], allLoaded: [], unload: [], uninstall: [], config: null, configChanged: [] };
      var plugin = new EventTarget();
      plugin.slug = slug;
      plugin.name = pinput.name || slug;
      plugin.version = pinput.version;
      plugin.apiVersion = 1;
      plugin.manifest = Object.assign({}, pinput.manifest || {}, { name: plugin.name, version: plugin.version, slug: slug, manifest_version: 1, api_version: '1.0' });
      plugin.mainPlugin = plugin;
      plugin.path = pinput.pluginPath || '';
      plugin.pluginPath = pinput.pluginPath || '';
      function readStore(prefix) { try { return JSON.parse(localStorage.getItem(prefix + slug) || '{}') || {}; } catch (e) { return {}; } }
      function writeStore(prefix, obj) { try { localStorage.setItem(prefix + slug, JSON.stringify(obj)); return true; } catch (e) { return false; } }
      plugin.config = readStore('config.betterncm.');
      plugin.logger = { debug: function () { console.debug.apply(console, ['[' + slug + ']'].concat(Array.prototype.slice.call(arguments))); }, info: function () { console.info.apply(console, ['[' + slug + ']'].concat(Array.prototype.slice.call(arguments))); }, warn: function () { console.warn.apply(console, ['[' + slug + ']'].concat(Array.prototype.slice.call(arguments))); }, error: function () { console.error.apply(console, ['[' + slug + ']'].concat(Array.prototype.slice.call(arguments))); } };
      plugin.onLoad = function (fn) { if (typeof fn === 'function') hooks.load.push(fn); };
      plugin.onAllPluginsLoaded = function (fn) { if (typeof fn === 'function') hooks.allLoaded.push(fn); };
      plugin.onConfig = function (fn) { if (typeof fn === 'function') hooks.config = fn; };
      plugin.onConfigChange = function (fn) { if (typeof fn === 'function') hooks.configChanged.push(fn); };
      plugin.onUnload = function (fn) { if (typeof fn === 'function') hooks.unload.push(fn); };
      plugin.onDisable = plugin.onUnload;
      plugin.onUninstall = function (fn) { if (typeof fn === 'function') hooks.uninstall.push(fn); };
      plugin.dispose = function (fn) { if (typeof fn === 'function') hooks.unload.push(fn); };
      plugin.getConfig = function (key, def) { var s = readStore('config.betterncm.'); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : def; };
      plugin.setConfig = function (key, val) { var s = readStore('config.betterncm.'); s[key] = val; return writeStore('config.betterncm.', s); };
      plugin.saveConfig = function (next) { return writeStore('config.betterncm.', next || {}); };
      plugin.storage = { get: function (key, def) { var s = readStore('storage.betterncm.'); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : def; }, set: function (key, val) { var s = readStore('storage.betterncm.'); s[key] = val; return writeStore('storage.betterncm.', s); }, remove: function (key) { var s = readStore('storage.betterncm.'); delete s[key]; return writeStore('storage.betterncm.', s); } };
      plugin.unload = function () { return compat.unloadPlugin(slug); };
      var summary = { index: index, slug: slug, name: plugin.name, version: plugin.version, sourceEvaluated: false, onLoadInvoked: false, onLoadCount: 0, onAllLoadedInvoked: false, onConfigInvoked: false };
      return { slug: slug, index: index, plugin: plugin, hooks: hooks, summary: summary, input: pinput };
    }

    var records = [];
    var summaries = out.pluginResults = [];
    var disabledNow = disabledList();
    for (var pi = 0; pi < pluginInputs.length; pi++) {
      var pinput = pluginInputs[pi];
      var pslug = String(pinput.slug || ('plugin-' + pi));
      if (disabledNow.indexOf(pslug) >= 0) { summaries.push({ index: pi, slug: pslug, name: pinput.name || pslug, version: pinput.version, skipped: 'disabled' }); continue; }
      if (Object.prototype.hasOwnProperty.call(loadedPlugins, pslug)) { summaries.push({ index: pi, slug: pslug, name: pinput.name || pslug, version: pinput.version, skipped: 'duplicate-slug' }); continue; }
      var rec = makePluginRecord(pinput, pi); rec.tracker = createCleanupTracker(pslug);
      records.push(rec); summaries.push(rec.summary); compat.records[pslug] = rec;
      try {
        var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
        var requireFn = function (name) { if (name === 'betterncm') return betterncm; throw new Error('require only supports betterncm in this PoC: ' + name); };
        window.plugin = rec.plugin;
        rec.tracker.begin();
        try { await new AsyncFunction('plugin', 'require', 'betterncm', pinput.code).call(rec.plugin, rec.plugin, requireFn, betterncm); } finally { rec.tracker.end(); }
        rec.summary.sourceEvaluated = true;
        try { loadedPlugins[pslug] = rec.plugin; } catch (regErr) { try { Object.defineProperty(loadedPlugins, pslug, { value: rec.plugin, configurable: true, enumerable: true, writable: true }); rec.summary.loadedPluginsRedefine = true; } catch (regErr2) { rec.summary.loadedPluginsError = String(regErr2 && regErr2.stack || regErr2); } }
        rec.summary.loadedPluginsRegistered = loadedPlugins[pslug] === rec.plugin;
        if (rec.summary.loadedPluginsRegistered) compat.loadOrder.push(pslug);
        mark('source-evaluated', { slug: pslug });
      } catch (e) { rec.summary.sourceError = String(e && e.stack || e); }
    }

    var loadPromises = [];
    for (var ri = 0; ri < records.length; ri++) {
      var rec = records[ri]; if (!rec.summary.sourceEvaluated) continue;
      window.plugin = rec.plugin;
      for (var hi = 0; hi < rec.hooks.load.length; hi++) {
        rec.tracker.begin();
        try {
          var loadRet = rec.hooks.load[hi].call(rec.plugin, rec.plugin);
          rec.summary.onLoadInvoked = true; rec.summary.onLoadCount++;
          mark('onLoad', { slug: rec.slug });
          if (loadRet && typeof loadRet.then === 'function') loadPromises.push(loadRet.then(function () {}, function (err) { rec.summary.onLoadErrors = (rec.summary.onLoadErrors || []).concat([String(err && err.stack || err)]); }));
        } catch (e) { rec.summary.onLoadError = String(e && e.stack || e); } finally { rec.tracker.end(); }
      }
    }
    for (var rai = 0; rai < records.length; rai++) {
      var reca = records[rai]; if (!reca.summary.sourceEvaluated) continue;
      window.plugin = reca.plugin;
      for (var ahi = 0; ahi < reca.hooks.allLoaded.length; ahi++) {
        reca.tracker.begin();
        try {
          var alRet = reca.hooks.allLoaded[ahi].call(reca.plugin, reca.plugin);
          reca.summary.onAllLoadedInvoked = true;
          mark('onAllPluginsLoaded', { slug: reca.slug });
          if (alRet && typeof alRet.then === 'function') alRet.then(function () {}, function (err) { reca.summary.onAllLoadedError = String(err && err.stack || err); });
        } catch (e2) { reca.summary.onAllLoadedError = String(e2 && e2.stack || e2); } finally { reca.tracker.end(); }
      }
    }
    try { await Promise.race([Promise.all(loadPromises), new Promise(function (r) { setTimeout(r, 3000); })]); } catch (e3) {}
    for (var ci = 0; ci < records.length; ci++) {
      var recc = records[ci]; if (!recc.summary.sourceEvaluated) continue;
      recc.summary.onConfigDeclared = !!recc.hooks.config;
    }
    for (var di = 0; di < records.length; di++) {
      var recd = records[di]; if (!recd.summary.sourceEvaluated) continue;
      window.plugin = recd.plugin;
      try { recd.plugin.dispatchEvent(new Event('load')); recd.summary.loadEventDispatched = true; } catch (e6) { recd.summary.loadEventError = String(e6 && e6.stack || e6); }
    }
    out.loadedPluginsAfter = Object.keys(loadedPlugins);
    out.multiLoadOrder = compat.loadOrder.slice();
    try { out.orderProbe = window.__bnmOrderProbe || null; } catch (e) {}
    out.lastLoadedPlugin = window.plugin && window.plugin.slug || null;

    function summarizeDom() {
      return {
        styleCount: document.querySelectorAll('style').length,
        bodyClass: document.body && document.body.className || '',
        htmlClass: document.documentElement && document.documentElement.className || '',
        mdTokenOverride: !!document.getElementById('md-token-override'),
        mdThemeType: window.mdThemeType == null ? null : String(window.mdThemeType),
        mdScheme: window.mdScheme == null ? null : String(window.mdScheme),
        styleIds: Array.prototype.map.call(document.querySelectorAll('style[id]'), function (s) { return s.id; }).slice(0, 40),
        advancedPlayBar: !!window.__advancedPlayBar,
        advancedPlayBarStyle: !!document.getElementById('apb-style'),
        commentFilterStyle: !!document.getElementById('ncmcf-comment-filter-style'),
        commentFilterGlobal: !!window.NCMCommentFilter,
        materialYouBody: document.body.classList.contains('material-you-theme'),
        bgEnhancedBody: document.body.classList.contains('BGEnhanced'),
        bgEnhancedDom: !!document.querySelector('.BGEnhanced-BackgoundDom'),
        bgEnhancedStyleCount: document.querySelectorAll('.BGEnhanced-BackgoundDom').length,
        appleReplaceNativeBody: document.body.classList.contains('apple-now-playing-replace-native'),
        appleLaunch: !!document.getElementById('apple-now-playing-launch'),
        applePage: !!document.getElementById('apple-now-playing-page'),
        applePageClass: document.getElementById('apple-now-playing-page') ? String(document.getElementById('apple-now-playing-page').className || '').slice(0, 200) : null,
        dailyHistoryNote: !!document.getElementById('bncm-daily-history-note'),
        globalKeys: Object.keys(window).filter(function (k) { return /^(__advancedPlayBar|TinyNCM|tinyncm|BGEnhanced|__BG|ncmCommentFilter|NCMCommentFilter|__bnm)/i.test(k); }).slice(0, 30)
      };
    }
    try { out.domAfter = summarizeDom(); } catch (e7) { out.domAfterError = String(e7 && e7.stack || e7); }

    compat.unloadPlugin = async function (slug) {
      var r = compat.records[slug]; if (!r || r.summary.unloaded) return { ok: false, slug: slug, reason: !r ? 'not-found' : 'already-unloaded' };
      var results = [];
      var cleanupBefore = null; try { cleanupBefore = r.tracker ? r.tracker.stats() : null; } catch (e7) {}
      try { r.plugin.dispatchEvent(new Event('unload')); } catch (e8) {}
      for (var ui = 0; ui < r.hooks.unload.length; ui++) {
        try { await r.hooks.unload[ui].call(r.plugin, r.plugin); results.push({ ok: true }); } catch (e9) { results.push({ ok: false, error: String(e9 && e9.message || e9) }); }
      }
      var cleanupResult = null; try { cleanupResult = r.tracker ? r.tracker.run() : null; } catch (e12) {}
      try { delete loadedPlugins[slug]; } catch (e10) { try { loadedPlugins[slug] = undefined; } catch (e11) {} }
      for (var li = compat.loadOrder.length - 1; li >= 0; li--) { if (compat.loadOrder[li] === slug) compat.loadOrder.splice(li, 1); }
      r.summary.unloaded = true; r.summary.unloadInvoked = r.hooks.unload.length > 0; r.summary.unloadHookCount = r.hooks.unload.length; r.summary.unloadResults = results; r.summary.cleanupBeforeUnload = cleanupBefore; r.summary.cleanup = cleanupResult;
      return { ok: true, slug: slug, unloadHookCount: r.hooks.unload.length, unloadResults: results, cleanupBefore: cleanupBefore, cleanup: cleanupResult, remaining: Object.keys(loadedPlugins) };
    };
    compat.disablePlugin = async function (slug) {
      var u = await compat.unloadPlugin(slug); setDisabledState(slug, true); return { ok: u.ok, slug: slug, unload: u, disabled: disabledList() };
    };
    compat.enablePlugin = function (slug) { return setDisabledState(slug, false); };
    compat.getDisabledPlugins = disabledList;
    compat.reload = function () { try { location.reload(); return true; } catch (e12) { return false; } };

    var lifecycleTest = input.lifecycleTest || null;
    var reloadDoneKey = 'bnm-compat.lifecycle-reload-done';
    if (lifecycleTest) {
      try {
        if (localStorage.getItem(reloadDoneKey) === '1') {
          var postDisabled = disabledList();
          out.lifecycleTest = { postReload: true, loadedPlugins: Object.keys(loadedPlugins), disabled: postDisabled, skipped: (out.pluginResults || []).filter(function (x) { return x.skipped; }), dom: summarizeDom(), probe: window.__lifecycleProbe ? JSON.parse(JSON.stringify(window.__lifecycleProbe)) : null, expectedLoaded: (input.plugins || []).filter(function (x) { return postDisabled.indexOf(x.slug) < 0; }).map(function (x) { return x.slug; }) };
          try { localStorage.removeItem(reloadDoneKey); localStorage.removeItem('bnm-compat.reload-test'); } catch (e0) {}
          for (var rdi = 0; rdi < postDisabled.length; rdi++) setDisabledState(postDisabled[rdi], false);
          out.lifecycleTest.disabledCleared = true;
        } else {
          out.lifecycleTest = { unload: [], disable: [], reload: false, before: { loadedPlugins: Object.keys(loadedPlugins), probe: window.__lifecycleProbe ? JSON.parse(JSON.stringify(window.__lifecycleProbe)) : null, probeDom: !!document.getElementById('bnm-lifecycle-probe') } };
          if (Array.isArray(lifecycleTest.unload)) {
            for (var lu = 0; lu < lifecycleTest.unload.length; lu++) {
              var uslug = lifecycleTest.unload[lu];
              var before = Object.keys(loadedPlugins);
              var ures = await compat.unloadPlugin(uslug);
              out.lifecycleTest.unload.push({ slug: uslug, result: ures, before: before, after: Object.keys(loadedPlugins), afterDom: summarizeDom(), probe: window.__lifecycleProbe ? JSON.parse(JSON.stringify(window.__lifecycleProbe)) : null, probeDom: !!document.getElementById('bnm-lifecycle-probe'), cleanupProbe: window.__bnmCleanupProbe ? JSON.parse(JSON.stringify(window.__bnmCleanupProbe)) : null, cleanupProbeDom: { sync: !!document.getElementById('bnm-cleanup-sync-style'), async: !!document.getElementById('bnm-cleanup-async-style') } });
              if (window.__bnmCleanupProbe) {
                var cpBefore = JSON.parse(JSON.stringify(window.__bnmCleanupProbe));
                try { window.dispatchEvent(new Event('bnm-cleanup-probe-event')); } catch (cpErr) {}
                await new Promise(function (r) { setTimeout(r, 300); });
                out.lifecycleTest.cleanupProbeAfterUnload = { beforeDispatch: cpBefore, afterEvent: JSON.parse(JSON.stringify(window.__bnmCleanupProbe)), syncStylePresent: !!document.getElementById('bnm-cleanup-sync-style'), asyncStylePresent: !!document.getElementById('bnm-cleanup-async-style'), styleIds: summarizeDom().styleIds };
              }
            }
          }
          if (Array.isArray(lifecycleTest.disable)) {
            for (var ld = 0; ld < lifecycleTest.disable.length; ld++) {
              var dslug = lifecycleTest.disable[ld];
              var dres = await compat.disablePlugin(dslug);
              out.lifecycleTest.disable.push({ slug: dslug, result: dres, loadedAfter: Object.keys(loadedPlugins) });
            }
          }
          out.afterLifecycle = { loadedPlugins: Object.keys(loadedPlugins), disabled: disabledList(), dom: summarizeDom() };
          if (lifecycleTest.reload) {
            try { localStorage.setItem(reloadDoneKey, '1'); localStorage.setItem('bnm-compat.reload-test', JSON.stringify({ at: Date.now(), attempted: true })); } catch (e13) {}
            out.lifecycleTest.reload = true;
            out.lifecycleTest.reloadScheduledAt = Date.now();
            setTimeout(function () { try { location.reload(); } catch (e14) {} }, 800);
          }
        }
      } catch (e15) { out.lifecycleTestError = String(e15 && e15.stack || e15); }
    }

    /* ---------- visible config host + enable/disable panel ---------- */
    var hostUi = null;
    var hostState = { open: false, selected: null, theme: null, configToken: 0, configPromise: null, addedLightClass: false };
    function colorLuma(value) {
      try { var m = String(value || '').match(/rgba?\((\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?\)/); if (!m) return null; var a = m[4] == null ? 1 : Number(m[4]); if (!(a > 0)) return null; return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]); } catch (e) { return null; }
    }
    function clientTheme() {
      var bg = '#1b1c21', fg = '#e8e8ea', bodyBg = '';
      try { var bs = getComputedStyle(document.body); bodyBg = bs.backgroundColor || ''; if (bs.color) fg = bs.color; } catch (e) {}
      var bgLuma = colorLuma(bodyBg), fgLuma = colorLuma(fg), light = false;
      if (bgLuma != null) { bg = bodyBg; light = bgLuma > 150; }
      else if (fgLuma != null) { light = fgLuma < 120; bg = light ? '#f7f9fc' : '#1b1c21'; }
      if (light && fgLuma != null && fgLuma < 20) fg = '#283248';
      if (!light && fgLuma != null && fgLuma > 220) fg = '#e8e8ea';
      return { bg: bg, fg: fg, light: light };
    }
    function applyHostTheme() {
      if (!hostUi) return null;
      var t = clientTheme(); hostState.theme = t;
      hostUi.overlay.setAttribute('data-theme', t.light ? 'light' : 'dark');
      try {
        if (t.light) { if (!document.body.classList.contains('ncm-light-theme')) { document.body.classList.add('ncm-light-theme'); hostState.addedLightClass = true; } }
        else if (hostState.addedLightClass) { document.body.classList.remove('ncm-light-theme'); hostState.addedLightClass = false; }
      } catch (e) {}
      return t;
    }
    function sleepMs(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
    function getUiItems() {
      var dis = disabledList();
      return pluginInputs.map(function (pi) {
        var slug = String(pi.slug || '');
        var rec = compat.records[slug] || null;
        var sum = rec ? rec.summary : ((out.pluginResults || []).filter(function (x) { return x.slug === slug; })[0] || {});
        return { slug: slug, name: sum.name || (rec && rec.plugin && rec.plugin.name) || pi.name || slug, version: sum.version || pi.version || '', loaded: !!loadedPlugins[slug], disabled: dis.indexOf(slug) >= 0, rec: rec, hasConfig: !!(rec && rec.hooks && typeof rec.hooks.config === 'function') };
      });
    }
    function installConfigHost() {
      if (hostUi) return hostUi;
      if (!document.getElementById('bnm-compat-config-host-style')) {
        var cst = document.createElement('style'); cst.id = 'bnm-compat-config-host-style'; cst.textContent = input.configHostCss || ''; document.head.appendChild(cst);
      }
      var launcher = document.createElement('button');
      launcher.id = 'bnm-compat-open-config'; launcher.type = 'button'; launcher.title = 'BetterNCM 兼容层设置'; launcher.setAttribute('aria-label', 'BetterNCM 兼容层设置'); launcher.setAttribute('aria-haspopup', 'dialog');
      launcher.innerHTML = '<span class="bnmc-launcher-icon" aria-hidden="true">⚙</span><span>BNM</span>';
      document.body.appendChild(launcher);
      var overlay = document.createElement('div'); overlay.id = 'bnm-compat-config-overlay'; overlay.className = 'bnmc-overlay'; overlay.hidden = true;
      overlay.innerHTML = [
        '<div class="bnmc-modal" id="bnm-compat-config-modal" role="dialog" aria-modal="true" aria-labelledby="bnmc-title" tabindex="-1">',
        '  <div class="bnmc-header">',
        '    <div class="bnmc-header-main"><div class="bnmc-brand-mark">BN</div><div><div id="bnmc-title" class="bnmc-title">BetterNCM 兼容层</div><div class="bnmc-subtitle">插件设置 · Open Orpheus</div></div></div>',
        '    <button type="button" class="bnmc-icon-btn bnmc-close" aria-label="关闭设置" title="关闭">×</button>',
        '  </div>',
        '  <div class="bnmc-body">',
        '    <aside class="bnmc-sider"><div class="bnmc-sider-head">插件 <span class="bnmc-count">0</span></div><div class="bnmc-nav" role="listbox" aria-label="已加载插件"></div></aside>',
        '    <section class="bnmc-main">',
        '      <div class="bnmc-plugin-head"><div><div class="bnmc-plugin-title"></div><div class="bnmc-plugin-meta"></div></div><span class="bnmc-selected-state"></span></div>',
        '      <div class="bnmc-config-scroll"><div class="bnmc-config-host"></div><div class="bnmc-empty" hidden></div></div>',
        '      <div class="bnmc-footer"><div class="bnmc-status" role="status" aria-live="polite"></div><div class="bnmc-footer-actions"><button type="button" class="bnmc-btn bnmc-btn-default bnmc-reload">重载页面</button></div></div>',
        '    </section>',
        '  </div>',
        '</div>'
      ].join('\n');
      document.body.appendChild(overlay);
      hostUi = { launcher: launcher, overlay: overlay, modal: overlay.querySelector('.bnmc-modal'), list: overlay.querySelector('.bnmc-nav'), count: overlay.querySelector('.bnmc-count'), pluginTitle: overlay.querySelector('.bnmc-plugin-title'), pluginMeta: overlay.querySelector('.bnmc-plugin-meta'), selectedState: overlay.querySelector('.bnmc-selected-state'), configHost: overlay.querySelector('.bnmc-config-host'), empty: overlay.querySelector('.bnmc-empty'), status: overlay.querySelector('.bnmc-status'), close: overlay.querySelector('.bnmc-close'), reloadBtn: overlay.querySelector('.bnmc-reload') };
      launcher.addEventListener('click', function () { compat.configHost.open(); });
      hostUi.close.addEventListener('click', function () { compat.configHost.close(); });
      hostUi.reloadBtn.addEventListener('click', function () { try { location.reload(); } catch (e) {} });
      overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) compat.configHost.close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && hostState.open) compat.configHost.close(); }, true);
      return hostUi;
    }
    function renderHostList() {
      if (!hostUi) return;
      var items = getUiItems();
      hostUi.list.textContent = ''; hostUi.count.textContent = String(items.length);
      items.forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'bnmc-nav-item' + (hostState.selected === it.slug ? ' is-active' : '') + (it.disabled ? ' is-disabled' : '');
        row.setAttribute('data-bnmc-slug', it.slug); row.setAttribute('role', 'option'); row.setAttribute('aria-selected', hostState.selected === it.slug ? 'true' : 'false'); row.tabIndex = 0; row.title = it.name;
        var dot = document.createElement('span'); dot.className = 'bnmc-dot';
        var main = document.createElement('div'); main.className = 'bnmc-nav-main';
        var nm = document.createElement('div'); nm.className = 'bnmc-nav-name'; nm.textContent = it.name;
        var meta = document.createElement('div'); meta.className = 'bnmc-nav-meta'; meta.textContent = (it.version ? 'v' + String(it.version).replace(/^v/i, '') + ' · ' : '') + (it.disabled ? '已禁用' : (it.loaded ? '已加载' : '未加载'));
        main.appendChild(nm); main.appendChild(meta);
        var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bnmc-nav-toggle'; btn.setAttribute('data-bnmc-toggle', it.slug); btn.setAttribute('aria-label', (it.disabled ? '启用 ' : '禁用 ') + it.name); btn.textContent = it.disabled ? '启用' : '禁用';
        btn.addEventListener('click', function (e) { e.stopPropagation(); toggleHostPlugin(it.slug); });
        row.appendChild(dot); row.appendChild(main); row.appendChild(btn);
        row.addEventListener('click', function () { hostSelect(it.slug); });
        row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hostSelect(it.slug); } });
        hostUi.list.appendChild(row);
      });
    }
    async function hostSelect(slug) {
      if (!hostUi) return false;
      var all = getUiItems(); var it = null; for (var i = 0; i < all.length; i++) { if (all[i].slug === slug) { it = all[i]; break; } }
      if (!it) return false;
      hostState.selected = slug;
      var token = hostState.configToken = (hostState.configToken || 0) + 1;
      hostUi.configHost.textContent = ''; hostUi.empty.hidden = true;
      hostUi.pluginTitle.textContent = it.name;
      hostUi.pluginMeta.textContent = (it.version ? 'v' + String(it.version).replace(/^v/i, '') + ' · ' : '') + it.slug;
      hostUi.selectedState.textContent = it.disabled ? '已禁用' : (it.loaded ? '已加载' : '未加载');
      hostUi.selectedState.className = 'bnmc-selected-state' + (it.disabled || !it.loaded ? ' is-off' : '');
      renderHostList();
      function showEmpty(msg) { hostUi.empty.textContent = msg; hostUi.empty.hidden = false; }
      if (it.disabled) { hostUi.status.textContent = '已禁用；重新启用并重载后可恢复。'; showEmpty('此插件已禁用。点击「启用」并重载页面后可查看配置。'); return true; }
      if (!it.loaded) { hostUi.status.textContent = '未加载'; showEmpty('插件尚未加载。'); return true; }
      var rec = it.rec;
      if (!rec || typeof rec.hooks.config !== 'function') { hostUi.status.textContent = '已加载 · 无 onConfig'; showEmpty('该插件没有提供 onConfig 配置页。'); return true; }
      hostUi.status.textContent = '正在加载配置…'; showEmpty('正在加载配置…');
      rec.configElement = null;
      var loadPromise = (async function () {
        try {
          rec.summary.onConfigInvoked = true; rec.summary.onConfigCount = (rec.summary.onConfigCount || 0) + 1;
          window.plugin = rec.plugin;
          rec.tracker.begin();
          var result;
          try { result = await rec.hooks.config.call(rec.plugin, rec.plugin); } finally { rec.tracker.end(); }
          if (token !== hostState.configToken || hostState.selected !== slug || !hostState.open) return false;
          hostUi.configHost.textContent = ''; hostUi.empty.hidden = true;
          if (result != null && typeof result === 'object' && result.nodeType) {
            if (result.nodeType === 1) { rec.configElement = result; rec.summary.configElementTag = result.tagName || null; rec.summary.configElementId = result.id || null; rec.summary.configHtml = String(result.outerHTML || '').slice(0, 1200); try { rec.summary.configButtons = Array.prototype.slice.call(result.querySelectorAll ? result.querySelectorAll('button') : []).map(function (b) { return String(b.textContent || b.innerText || '').trim().slice(0, 80); }).slice(0, 20); } catch (e4) {} }
            hostUi.configHost.appendChild(result);
          } else if (typeof result === 'string') { var sd = document.createElement('div'); sd.textContent = result; hostUi.configHost.appendChild(sd); rec.summary.configReturnValue = result.slice(0, 500); }
          else if (result == null) { showEmpty('该插件没有返回配置页面内容。'); hostUi.status.textContent = '已加载 · onConfig 返回空'; mark('onConfigEmpty', { slug: slug }); return true; }
          else { var td = document.createElement('div'); td.textContent = String(result); hostUi.configHost.appendChild(td); }
          rec.summary.onConfigError = undefined;
          hostUi.status.textContent = '已加载 · 配置界面已挂载';
          mark('onConfigUi', { slug: slug });
          return true;
        } catch (e5) {
          if (token !== hostState.configToken || hostState.selected !== slug || !hostState.open) return false;
          rec.summary.onConfigError = String(e5 && e5.stack || e5);
          hostUi.configHost.textContent = '';
          showEmpty('onConfig 执行失败：' + String(e5 && e5.message || e5));
          hostUi.status.textContent = 'onConfig 失败';
          return false;
        }
      })();
      hostState.configPromise = loadPromise;
      await loadPromise;
      return true;
    }
    function openConfigHost(slug) {
      installConfigHost();
      hostState.open = true; hostUi.overlay.hidden = false; document.body.classList.add('bnmc-host-open');
      applyHostTheme();
      var wanted = slug || hostState.selected; var items = getUiItems();
      if (!wanted) { var withCfg = items.filter(function (x) { return x.loaded && x.hasConfig; }); wanted = (withCfg[0] || items[0] || {}).slug || null; }
      renderHostList();
      if (wanted) hostSelect(wanted);
      return true;
    }
    function closeConfigHost() { if (!hostUi) return false; hostState.open = false; hostState.configToken = (hostState.configToken || 0) + 1; hostUi.overlay.hidden = true; document.body.classList.remove('bnmc-host-open'); try { if (hostState.addedLightClass) { document.body.classList.remove('ncm-light-theme'); hostState.addedLightClass = false; } } catch (e) {} return true; }
    function toggleHostPlugin(slug) {
      installConfigHost();
      var items = getUiItems(); var it = null; for (var i = 0; i < items.length; i++) { if (items[i].slug === slug) { it = items[i]; break; } }
      if (!it) return Promise.resolve(false);
      if (it.disabled) { compat.enablePlugin(slug); hostUi.status.textContent = '正在启用 ' + it.name + '，即将重载页面…'; setTimeout(function () { try { location.reload(); } catch (e) {} }, 250); return Promise.resolve(true); }
      return Promise.resolve(compat.disablePlugin(slug)).then(function (res) { hostUi.status.textContent = res.ok ? '已禁用 ' + it.name + '；如有残留请点「重载页面」。' : '禁用失败'; renderHostList(); if (hostState.selected === slug) hostSelect(slug); return res; });
    }
    function configHostSnapshot() {
      if (!hostUi) return { installed: false, open: false };
      var rect = hostUi.modal.getBoundingClientRect();
      return { installed: true, open: hostState.open, selected: hostState.selected, title: hostUi.pluginTitle.textContent || '', meta: hostUi.pluginMeta.textContent || '', state: hostUi.selectedState.textContent || '', status: hostUi.status.textContent || '', modal: { width: Math.round(rect.width), height: Math.round(rect.height) }, navCount: hostUi.list.children.length, navNames: Array.prototype.slice.call(hostUi.list.querySelectorAll('.bnmc-nav-name')).map(function (e) { return e.textContent || ''; }), navMeta: Array.prototype.slice.call(hostUi.list.querySelectorAll('.bnmc-nav-meta')).map(function (e) { return e.textContent || ''; }), configChildCount: hostUi.configHost.children.length, configHtmlLen: hostUi.configHost.innerHTML.length, emptyHidden: hostUi.empty.hidden, theme: hostState.theme ? { light: !!hostState.theme.light, bg: hostState.theme.bg, fg: hostState.theme.fg } : null, bodyLightClass: document.body.classList.contains('ncm-light-theme') };
    }
    compat.configHost = { open: openConfigHost, close: closeConfigHost, select: hostSelect, isOpen: function () { return hostState.open; }, getSnapshot: configHostSnapshot };
    installConfigHost();
    out.configHostInstalled = true;

    var uiEnableDoneKey = 'bnm-compat.ui-enable-reload-done';
    if (input.uiTest && input.uiTest.enable && localStorage.getItem(uiEnableDoneKey) === '1') {
      try {
        localStorage.removeItem(uiEnableDoneKey);
        out.uiTest = { postEnableReload: true, loadedPlugins: Object.keys(loadedPlugins), disabled: disabledList(), pluginResults: out.pluginResults, dom: summarizeDom(), snapshot: configHostSnapshot() };
        try { var wj = window.webpackJsonp || []; var wrSeen = 0, wmSeen = 0, wex = []; for (var wi = 0; wi < wj.length; wi++) { var mm = wj[wi] && wj[wi][1]; if (mm && typeof mm === 'object') { var kk = Object.keys(mm); wmSeen += kk.length; for (var wj2 = 0; wj2 < kk.length; wj2++) { if (mm[kk[wj2]] && mm[kk[wj2]].__ooWrapped) { wrSeen++; if (wex.length < 8) wex.push([wi, kk[wj2]]); } } } } out.webpackWrappedRemaining = wrSeen; out.webpackModulesRemaining = wmSeen; out.webpackWrappedExamples = wex; out.hijackModuleProbeEnd = window.__OO_HIJACK_MODULE_PROBE__ === undefined ? null : window.__OO_HIJACK_MODULE_PROBE__; out.hijackRuleAppliedEnd = window.__OO_HIJACK_RULE_APPLIED__ === undefined ? null : window.__OO_HIJACK_RULE_APPLIED__; out.hijackActionFlagsEnd = { prepend: window.__OO_ACTION_PREPEND__ === undefined ? null : window.__OO_ACTION_PREPEND__, append: window.__OO_ACTION_APPEND__ === undefined ? null : window.__OO_ACTION_APPEND__, regex: window.__OO_ACTION_REGEX__ === undefined ? null : window.__OO_ACTION_REGEX__, replace: window.__OO_ACTION_REPLACE__ === undefined ? null : window.__OO_ACTION_REPLACE__ }; } catch (e) { out.webpackInspectError = String(e && e.stack || e); }
    out.completedAt = Date.now();
        return JSON.stringify(out);
      } catch (e17) { out.uiTestError = String(e17 && e17.stack || e17); }
    }

    var uiTest = input.uiTest || null;
    if (uiTest) {
      try {
        out.uiTest = {};
        var ut = out.uiTest;
        ut.onConfigInvokedBeforeOpen = (out.pluginResults || []).map(function (p) { return { slug: p.slug, invoked: !!p.onConfigInvoked, count: p.onConfigCount || 0 }; });
        ut.arcoProbe = { globalArco: typeof window.arco, arcoClassNodes: document.querySelectorAll('[class*="arco-"]').length };
        var launcherEl = document.getElementById('bnm-compat-open-config'); ut.launcherFound = !!launcherEl;
        if (launcherEl) launcherEl.click();
        await sleepMs(50);
        if (hostState.configPromise) await hostState.configPromise;
        await sleepMs(50);
        ut.theme = hostState.theme ? { light: !!hostState.theme.light, bg: hostState.theme.bg, fg: hostState.theme.fg } : null;
        ut.openedByLauncher = hostState.open;
        ut.opened = hostState.open && !document.getElementById('bnm-compat-config-overlay').hidden;
        ut.modalBox = (function () { var m = document.getElementById('bnm-compat-config-modal'); if (!m) return null; var b = m.getBoundingClientRect(); return { width: Math.round(b.width), height: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top) }; })();
        ut.initialSnapshot = configHostSnapshot();
        ut.configs = [];
        var checkSlugs = Array.isArray(uiTest.checkSlugs) ? uiTest.checkSlugs.slice() : ['MaterialYouTheme', 'advanced-playbar', 'ncm-comment-filter'];
        for (var ui = 0; ui < checkSlugs.length; ui++) {
          var cslug = checkSlugs[ui];
          var crow = document.querySelector('.bnmc-nav-item[data-bnmc-slug="' + cslug + '"]'); if (crow) crow.click();
          await sleepMs(20);
          if (hostState.configPromise) await hostState.configPromise;
          await sleepMs(40);
          var chost = document.querySelector('.bnmc-config-host'); var fchild = chost && chost.firstElementChild;
          ut.configs.push({ slug: cslug, selected: hostState.selected, title: (document.querySelector('.bnmc-plugin-title') || {}).textContent || '', childCount: chost ? chost.children.length : 0, htmlLen: chost ? chost.innerHTML.length : 0, firstClass: fchild ? String(fchild.className || '') : null, hasApbPanel: !!(chost && chost.querySelector('.apb-panel')), hasNcmcfSettings: !!(chost && chost.querySelector('.ncmcf-settings')), hasMaterialYouOpenButton: !!(chost && Array.prototype.slice.call(chost.querySelectorAll('button')).filter(function (b) { return /打开/.test(String(b.textContent || '')); }).length), onConfigCount: (compat.records[cslug] && compat.records[cslug].summary.onConfigCount) || 0, status: (document.querySelector('.bnmc-status') || {}).textContent || '' });
        }
        ut.onConfigInvokedAfterConfigs = (out.pluginResults || []).map(function (p) { return { slug: p.slug, invoked: !!p.onConfigInvoked, count: p.onConfigCount || 0 }; });
        var closeBtn = document.querySelector('.bnmc-close'); if (closeBtn) closeBtn.click();
        ut.closedByButton = hostState.open === false; if (launcherEl) launcherEl.click(); await sleepMs(50); if (hostState.configPromise) await hostState.configPromise; await sleepMs(40); ut.reopenedByLauncher = hostState.open === true;
        ut.reopenSnapshot = configHostSnapshot();
        ut.onConfigInvokedAfterReopen = (out.pluginResults || []).map(function (p) { return { slug: p.slug, invoked: !!p.onConfigInvoked, count: p.onConfigCount || 0 }; });
        if (uiTest.disable) {
          var dslug = uiTest.disable;
          var beforeLoad = Object.keys(loadedPlugins);
          var beforeDisableDom = summarizeDom();
          var dbtn = document.querySelector('[data-bnmc-toggle="' + dslug + '"]'); ut.disableButtonFound = !!dbtn;
          if (dbtn) dbtn.click();
          await sleepMs(1000);
          ut.afterDisable = { before: beforeLoad, loaded: Object.keys(loadedPlugins), disabled: disabledList(), navMeta: configHostSnapshot().navMeta, status: (document.querySelector('.bnmc-status') || {}).textContent || '', snapshot: configHostSnapshot(), beforeDom: beforeDisableDom, dom: summarizeDom(), cleanupBefore: (compat.records[dslug] && compat.records[dslug].summary.cleanupBeforeUnload) || null, cleanup: (compat.records[dslug] && compat.records[dslug].summary.cleanup) || null };
          var arow = document.querySelector('.bnmc-nav-item[data-bnmc-slug="advanced-playbar"]'); if (arow) arow.click(); await sleepMs(20); if (hostState.configPromise) await hostState.configPromise; await sleepMs(40);
        }
        if (uiTest.enable) {
          var eslug = uiTest.enable;
          var ebtn = document.querySelector('[data-bnmc-toggle="' + eslug + '"]');
          ut.enableButtonFound = !!ebtn;
          ut.beforeEnable = { loaded: Object.keys(loadedPlugins), disabled: disabledList(), buttonText: ebtn ? ebtn.textContent : null };
          if (ebtn) { localStorage.setItem(uiEnableDoneKey, '1'); ebtn.click(); await sleepMs(2000); }
          ut.enableAfterWait = { loaded: Object.keys(loadedPlugins), disabled: disabledList() };
        }
        if (uiTest.spotCheck) {
          var sc = out.uiTest.spotCheck = {};
          try {
            var bgrow = document.querySelector('.bnmc-nav-item[data-bnmc-slug="BGEnhanced"]'); sc.bgRowFound = !!bgrow; if (bgrow) bgrow.click();
            await sleepMs(20); if (hostState.configPromise) await hostState.configPromise; await sleepMs(80);
            var bgchost = document.querySelector('.bnmc-config-host');
            sc.bgConfigChildCount = bgchost ? bgchost.children.length : 0;
            var cssBtns = bgchost ? Array.prototype.slice.call(bgchost.querySelectorAll('.btn')).filter(function (b) { return String(b.textContent || '').trim() === 'CSS'; }) : [];
            sc.cssButtonFound = cssBtns.length;
            var bgPrevLC = null; try { bgPrevLC = localStorage.getItem('cc.microblock.bgenhanced.backgroundlist'); } catch (e) {}
            sc.bgPreviousLC = bgPrevLC;
            if (cssBtns.length) cssBtns[0].click();
            await sleepMs(350);
            var swIn = document.querySelector('.swal2-input'); sc.swalInputFound = !!swIn;
            if (swIn) { swIn.value = 'linear-gradient(45deg, #ff3b30, #34c759)'; try { swIn.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
            var swOK = document.querySelector('.swal2-confirm'); sc.swalConfirmFound = !!swOK; if (swOK) swOK.click();
            await sleepMs(1000);
            var bglist = window.loadedPlugins.BGEnhanced && window.loadedPlugins.BGEnhanced.backgroundList;
            sc.bgListLength = bglist ? bglist.length : -1;
            sc.bgList = bglist ? bglist.map(function (b) { return { type: b.constructor && b.constructor.name || null, id: b.id || null, current: !!b.current, css: b.css || null }; }).slice(0, 5) : null;
            sc.bgListAfterAdd = sc.bgList;
            var bblocks = bgchost ? bgchost.querySelectorAll('.backgrounds .bg-block') : []; sc.bgBlockCount = bblocks.length;
            if (bblocks.length) { var bblock = bblocks[bblocks.length - 1]; var bbuttons = bblock.querySelectorAll('.buttons .btn'); sc.bgBlockButtonCount = bbuttons.length; if (bbuttons.length) bbuttons[bbuttons.length - 1].click(); }
            await sleepMs(1000);
            var bglist2 = window.loadedPlugins.BGEnhanced && window.loadedPlugins.BGEnhanced.backgroundList;
            sc.bgListAfterSelect = bglist2 ? bglist2.map(function (b) { return { type: b.constructor && b.constructor.name || null, id: b.id || null, current: !!b.current, css: b.css || null }; }).slice(0, 5) : null;
            try { sc.bgLocalStorage = (localStorage.getItem('cc.microblock.bgenhanced.backgroundlist') || '').slice(0, 1000); } catch (e) {}
            var bgroot = document.querySelector('.BGEnhanced-BackgoundDom'); sc.bgDomChildCount = bgroot ? bgroot.children.length : 0;
            var bgfirst = bgroot && bgroot.firstElementChild;
            sc.bgFirstStyle = bgfirst ? String(bgfirst.getAttribute('style') || '').slice(0, 500) : null;
            try { sc.bgComputed = bgfirst ? String(getComputedStyle(bgfirst).backgroundImage || '').slice(0, 300) : null; } catch (e) {}
            var bgmatches = bgroot ? Array.prototype.filter.call(bgroot.querySelectorAll('*'), function (el) { return /linear-gradient|rgb\(/i.test(String(el.getAttribute('style') || '')); }) : [];
            sc.bgGradientElCount = bgmatches.length;
            sc.bgGradientStyle = bgmatches.length ? String(bgmatches[0].getAttribute('style') || '').slice(0, 500) : null;
            try { sc.bgGradientComputed = bgmatches.length ? String(getComputedStyle(bgmatches[0]).backgroundImage || '').slice(0, 300) : null; } catch (e) {}
            if (bgPrevLC == null) { try { localStorage.removeItem('cc.microblock.bgenhanced.backgroundlist'); } catch (e) {} } else { try { localStorage.setItem('cc.microblock.bgenhanced.backgroundlist', bgPrevLC); } catch (e) {} }
            sc.bgLocalStorageRestored = true;
          } catch (eBg) { sc.bgError = String(eBg && eBg.stack || eBg); }
          try {
            var drow = document.querySelector('.bnmc-nav-item[data-bnmc-slug="daily-recommend-history-30"]'); sc.dailyRowFound = !!drow; if (drow) drow.click();
            await sleepMs(20); if (hostState.configPromise) await hostState.configPromise; await sleepMs(80);
            var dchost = document.querySelector('.bnmc-config-host');
            sc.dailyConfigChildCount = dchost ? dchost.children.length : 0;
            var exBtn = dchost ? Array.prototype.slice.call(dchost.querySelectorAll('button')).filter(function (b) { return /导出/.test(String(b.textContent || '')); })[0] : null;
            sc.exportButtonFound = !!exBtn; if (exBtn) exBtn.click();
            await sleepMs(1500);
            var exPathEl = document.querySelector('.bnmc-config-host .dh-export-path');
            sc.exportText = exPathEl ? String(exPathEl.textContent || '') : null;
            var exFile = sc.exportText && sc.exportText.indexOf('已导出：') === 0 ? sc.exportText.slice(4) : null; sc.exportFile = exFile;
            if (exFile) { sc.exportFileExists = await bridgeRequest('exists', [exFile]); if (sc.exportFileExists) { try { await bridgeRequest('remove', [exFile]); sc.exportFileCleaned = !(await bridgeRequest('exists', [exFile])); } catch (eEx) { sc.exportCleanError = String(eEx); } } }
          } catch (eDaily) { sc.dailyError = String(eDaily && eDaily.stack || eDaily); }
        }
        if (uiTest.rnpTest) {
          try {
            var rt = out.uiTest.rnpTest = {};
            try { rt.succeededHijacks = window.betterncm && window.betterncm.app && typeof window.betterncm.app.getSucceededHijacks === 'function' ? window.betterncm.app.getSucceededHijacks() : null; } catch (eSh) { rt.succeededHijacksError = String(eSh && eSh.stack || eSh); }
            try { compat.configHost.close(); } catch (e) {}
            await sleepMs(400);
            var rstore = findDvaStore(); rt.storeFound = !!rstore;
            var rnpSnap = function () { var sp = document.getElementById('page_pc_songplay'); var ss = sp ? sp.getBoundingClientRect() : null; var vw = document.querySelectorAll('#rnp-view, .rnp-view'); var rvEl = document.getElementById('rnp-view'); var rrv = rvEl ? rvEl.getBoundingClientRect() : null; var ls = document.querySelectorAll('.rnp-lyrics'); var lls = document.querySelectorAll('.rnp-lyrics-line'); var nodes = document.querySelectorAll('[class*="rnp-"]'); var bt = document.body.innerText || ''; return { bodyClass: document.body.className || '', failureNotice: !!document.querySelector('#refined-now-playing-hijack-failure-notice'), rnpView: vw.length, rnpViewId: !!rvEl, rnpViewRect: rrv ? { x: Math.round(rrv.x), y: Math.round(rrv.y), w: Math.round(rrv.width), h: Math.round(rrv.height) } : null, rnpViewText: rvEl ? String(rvEl.innerText || '').slice(0, 500) : null, rnpLyrics: ls.length, rnpLyricsLines: lls.length, rnpNodes: nodes.length, songplayExists: !!sp, songplayRect: ss ? { x: Math.round(ss.x), y: Math.round(ss.y), w: Math.round(ss.width), h: Math.round(ss.height) } : null, bodyTextLen: bt.length, bodyTextSample: bt.slice(0, 1500), hookType: typeof window.rnpDispatchHook, onProcessLyricsType: typeof window.onProcessLyrics, onProcessLyricsCalls: window.__OO_ON_PROCESS_LYRICS_CALLS__ || 0 }; };
            rt.before = rnpSnap();
            for (var mw = 0; mw < 20 && !document.querySelector('.miniVinylWrapper'); mw++) await sleepMs(200);
            var mv = document.querySelector('.miniVinylWrapper'); rt.miniVinylFound = !!mv;
            if (mv) {
              var mr = mv.getBoundingClientRect(); rt.miniVinylRect = { x: Math.round(mr.x), y: Math.round(mr.y), w: Math.round(mr.width), h: Math.round(mr.height) };
              try { mv.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: Math.round(mr.x + Math.min(40, Math.max(1, mr.width / 2))), clientY: Math.round(mr.y + Math.min(30, Math.max(1, mr.height / 2))) })); rt.miniVinylClicked = true; } catch (eMv) { rt.miniVinylClickError = String(eMv && eMv.stack || eMv); }
              await sleepMs(1200);
              rt.afterMiniVinylClick = rnpSnap();
              if (rt.afterMiniVinylClick && rt.afterMiniVinylClick.rnpViewId) { var wbtn = Array.prototype.slice.call(document.querySelectorAll('#rnp-view button')).filter(function (b) { return String(b.innerText || '').trim() === '关闭'; })[0] || null; rt.welcomeCloseFound = !!wbtn; if (wbtn) wbtn.click(); await sleepMs(1000); rt.afterWelcomeClose = rnpSnap(); }
              if (rt.afterMiniVinylClick && rt.afterMiniVinylClick.rnpViewId) { try { rt.ncmPlayResult = ncm.play(); rt.ncmPlayCalled = true; } catch (eNcmPlay) { rt.ncmPlayError = String(eNcmPlay && eNcmPlay.stack || eNcmPlay); } await sleepMs(2500); rt.afterPlay = rnpSnap(); try { var psa = rstore ? rstore.getState().playing : null; rt.playingStateAfter = psa ? psa.playingState : null; } catch (ePsa) {} }
              try { var pv2 = rstore ? rstore.getState()['page:vinylPage'] : null; rt.pageStateAfterClick = pv2 && pv2.pageState !== undefined ? pv2.pageState : null; } catch (ePv2) {}
            }
            if (!rt.afterMiniVinylClick || !rt.afterMiniVinylClick.rnpViewId) {
              if (rstore) {
                try { rstore.dispatch({ type: 'playing/openVinylPage', payload: {} }); rt.dispatched = true; } catch (eDisp) { rt.dispatchError = String(eDisp && eDisp.stack || eDisp); }
                await sleepMs(1800);
                rt.after = rnpSnap();
                try { var pv = rstore.getState()['page:vinylPage']; rt.pageStateAfter = pv && pv.pageState !== undefined ? pv.pageState : null; } catch (ePv) {}
              }
            }
          } catch (eRnp) { out.uiTest.rnpTestError = String(eRnp && eRnp.stack || eRnp); }
        }
        if (uiTest.openApple) {
          try { compat.configHost.close(); } catch (e) {}
          var appleBtn = document.getElementById('apple-now-playing-launch'); ut.appleLauncherFound = !!appleBtn;
          if (appleBtn) appleBtn.click();
          await sleepMs(2000);
          var applePageEl = document.getElementById('apple-now-playing-page');
          var appleText = applePageEl ? String(applePageEl.innerText || '') : '';
          for (var aw = 0; aw < 6 && appleText.indexOf('正在加载歌词') >= 0; aw++) { await sleepMs(500); applePageEl = document.getElementById('apple-now-playing-page'); appleText = applePageEl ? String(applePageEl.innerText || '') : ''; }
          ut.appleAfterOpen = { bodyClass: document.body.className || '', page: !!applePageEl, pageClass: applePageEl ? String(applePageEl.className || '').slice(0, 200) : null, styleCount: document.querySelectorAll('style').length, dom: summarizeDom(), textLen: appleText.length, textSample: appleText.slice(0, 500), hasLyricError: appleText.indexOf('歌词获取失败') >= 0, hasPureMusic: appleText.indexOf('纯音乐') >= 0, hasLoading: appleText.indexOf('正在加载歌词') >= 0 };
        }
        ut.final = configHostSnapshot();
        ut.finalDom = summarizeDom();
      } catch (e16) { out.uiTestError = String(e16 && e16.stack || e16); }
    }
    try { var wj = window.webpackJsonp || []; var wrSeen = 0, wmSeen = 0, wex = []; for (var wi = 0; wi < wj.length; wi++) { var mm = wj[wi] && wj[wi][1]; if (mm && typeof mm === 'object') { var kk = Object.keys(mm); wmSeen += kk.length; for (var wj2 = 0; wj2 < kk.length; wj2++) { if (mm[kk[wj2]] && mm[kk[wj2]].__ooWrapped) { wrSeen++; if (wex.length < 8) wex.push([wi, kk[wj2]]); } } } } out.webpackWrappedRemaining = wrSeen; out.webpackModulesRemaining = wmSeen; out.webpackWrappedExamples = wex; out.hijackModuleProbeEnd = window.__OO_HIJACK_MODULE_PROBE__ === undefined ? null : window.__OO_HIJACK_MODULE_PROBE__; out.hijackRuleAppliedEnd = window.__OO_HIJACK_RULE_APPLIED__ === undefined ? null : window.__OO_HIJACK_RULE_APPLIED__; out.hijackActionFlagsEnd = { prepend: window.__OO_ACTION_PREPEND__ === undefined ? null : window.__OO_ACTION_PREPEND__, append: window.__OO_ACTION_APPEND__ === undefined ? null : window.__OO_ACTION_APPEND__, regex: window.__OO_ACTION_REGEX__ === undefined ? null : window.__OO_ACTION_REGEX__, replace: window.__OO_ACTION_REPLACE__ === undefined ? null : window.__OO_ACTION_REPLACE__ }; } catch (e) { out.webpackInspectError = String(e && e.stack || e); }
    await sleepMs(1500);
    try { var mb = document.querySelector('#page_pc_mini_bar'); out.minibarFound = !!mb; out.minibarHtml = mb ? String(mb.outerHTML || '').slice(0, 10000) : null; var ept = document.elementsFromPoint(55, window.innerHeight - 70) || []; out.elementsAtBottomLeft = ept.slice(0, 15).map(function (x) { var r2 = x.getBoundingClientRect(); return { tag: x.tagName, id: x.id || '', cls: String(x.className || '').slice(0, 100), text: String(x.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80), x: Math.round(r2.x), y: Math.round(r2.y), w: Math.round(r2.width), h: Math.round(r2.height) }; }); } catch (eMb) { out.minibarError = String(eMb && eMb.stack || eMb); }
    try { var qtxt = 'Love (Nu Jazz Mix)'; var thits = []; var tha = document.querySelectorAll('body *'); for (var ti = 0; ti < tha.length; ti++) { var tel = tha[ti]; var tt = String(tel.innerText || ''); if (tt.indexOf(qtxt) >= 0 && tt.length < 650) { var tr = tel.getBoundingClientRect(); thits.push({ tag: tel.tagName, id: tel.id || '', cls: String(tel.className || '').slice(0, 120), textLen: tt.length, text: tt.replace(/\s+/g, ' ').trim().slice(0, 80), testid: tel.getAttribute('data-testid') || '', x: Math.round(tr.x), y: Math.round(tr.y), w: Math.round(tr.width), h: Math.round(tr.height) }); } } thits.sort(function (a, b) { return (a.w * a.h) - (b.w * b.h); }); out.trackTextHits = thits.slice(0, 40); out.apbClassSample = Array.prototype.map.call(document.querySelectorAll('[class*=apb], [class*=APB]'), function (x) { return String(x.className || '').slice(0, 80); }).slice(0, 20); } catch (eTh) { out.trackTextHitsError = String(eTh && eTh.stack || eTh); }
    try { var fr = []; for (var fi = 0; fi < window.frames.length; fi++) { try { fr.push(String(window.frames[fi].location.href).slice(0, 200)); } catch (eFr) { fr.push('blocked'); } } var sh = []; var sa = document.querySelectorAll('*'); for (var si = 0; si < sa.length; si++) { if (sa[si].shadowRoot) { sh.push({ tag: sa[si].tagName, id: sa[si].id || '', cls: String(sa[si].className || '').slice(0, 80), len: String(sa[si].shadowRoot.innerText || '').length, sample: String(sa[si].shadowRoot.innerText || '').replace(/\s+/g, ' ').slice(0, 200) }); } } out.frameInfo = { frameCount: window.frames.length, frames: fr, iframeCount: document.querySelectorAll('iframe').length, webviewCount: document.querySelectorAll('webview').length, shadowCount: sh.length, shadowHosts: sh.slice(0, 20), htmlLength: document.documentElement.outerHTML.length, bodyChildTags: Array.prototype.map.call(document.body.children, function (x) { return x.tagName + '#' + (x.id || '') + '.' + String(x.className || '').slice(0, 60); }).slice(0, 30) }; } catch (eFr) { out.frameInfoError = String(eFr && eFr.stack || eFr); }
    try {
      var rnpEls = document.querySelectorAll('[class*="rnp-"], [id^="refined-now-playing"]');
      var rc = {}; for (var ri = 0; ri < rnpEls.length && ri < 30; ri++) { var rk = rnpEls[ri].tagName + '.' + String(rnpEls[ri].className || '').slice(0, 60); rc[rk] = (rc[rk] || 0) + 1; }
      var clickables = []; var ccs = document.querySelectorAll('button, a, [role="button"], [class*="player"], [class*="Player"], [class*="cover"], [class*="Cover"]');
      for (var ci = 0; ci < ccs.length && clickables.length < 80; ci++) { var cel = ccs[ci]; var ctxt = String((cel.innerText || cel.getAttribute('aria-label') || cel.getAttribute('title') || '')).replace(/\s+/g, ' ').trim(); if (ctxt.length > 80) ctxt = ctxt.slice(0, 80); clickables.push({ tag: cel.tagName, cls: String(cel.className || '').slice(0, 80), text: ctxt, title: cel.getAttribute('title') || '', aria: cel.getAttribute('aria-label') || '' }); }
      out.rnpDiag = { rnpNodeCount: rnpEls.length, rnpView: document.querySelectorAll('.rnp-view').length, rnpLyrics: document.querySelectorAll('.rnp-lyrics').length, wizard: !!document.querySelector('#refined-now-playing-wizard'), failure: !!document.querySelector('#refined-now-playing-hijack-failure-notice'), hookType: typeof window.rnpDispatchHook, hookLen: String(window.rnpDispatchHook).length, onProcessLyricsType: typeof window.onProcessLyrics, bodyClass: document.body.className, bodyTextLen: document.body.innerText.length, bodyTextSample: document.body.innerText.slice(0, 1200), clickables: clickables, rnpClassTop: rc };
      out.rnpViewport = { width: window.innerWidth, height: window.innerHeight };
      out.rnpBodyTail = document.body.innerText.slice(-1200);
      var rnpBottom = []; var allEl = document.querySelectorAll('body *');
      for (var bi2 = 0; bi2 < allEl.length && rnpBottom.length < 80; bi2++) { var bel = allEl[bi2]; var bbr = bel.getBoundingClientRect(); if (bbr.width > 0 && bbr.height > 0 && bbr.bottom > window.innerHeight - 230 && bbr.top < window.innerHeight + 5) { rnpBottom.push({ tag: bel.tagName, id: bel.id || '', cls: String(bel.className || '').slice(0, 100), text: String(bel.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120), title: bel.getAttribute('title') || '', aria: bel.getAttribute('aria-label') || '', x: Math.round(bbr.x), y: Math.round(bbr.y), w: Math.round(bbr.width), h: Math.round(bbr.height) }); } }
      out.rnpBottom = rnpBottom;
      var playish = []; var piEls = document.querySelectorAll('[title*="播放"], [aria-label*="播放"], [title*="正在"], [aria-label*="正在"], [class*="now-playing"], [class*="nowPlaying"], [class*="NowPlaying"]'); for (var pi2 = 0; pi2 < piEls.length && playish.length < 60; pi2++) { var pel = piEls[pi2]; var pbr = pel.getBoundingClientRect(); playish.push({ tag: pel.tagName, cls: String(pel.className || '').slice(0, 100), text: String(pel.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 180), title: pel.getAttribute('title') || '', aria: pel.getAttribute('aria-label') || '', x: Math.round(pbr.x), y: Math.round(pbr.y), w: Math.round(pbr.width), h: Math.round(pbr.height) }); }
      out.rnpPlayish = playish;
    } catch (eDiag) { out.rnpDiagError = String(eDiag && eDiag.stack || eDiag); }
    out.completedAt = Date.now();
    return JSON.stringify(out);
  } catch (e) {
    out.fatal = String(e && e.stack || e);
    return JSON.stringify(out);
  }
})()
