(async function () {
  "use strict";
  var input = __BNM_POC_INPUT__;
  var out = window.__BNM_POC_RESULTS__ = window.__BNM_POC_RESULTS__ || { steps: [] };
  out.runtimeErrors = out.runtimeErrors || [];
  try { window.addEventListener('error', function (e) { try { out.runtimeErrors.push(String(e.message || e.error || e)); } catch (_) {} }); window.addEventListener('unhandledrejection', function (e) { try { out.runtimeErrors.push('unhandledrejection: ' + String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); } catch (_) {} }); } catch (_) {}
  try { document.addEventListener('securitypolicyviolation', function (e) { try { out.spv = out.spv || []; out.spv.push({ blockedURI: String(e.blockedURI || '').slice(0, 300), violatedDirective: e.violatedDirective, effectiveDirective: e.effectiveDirective, sourceFile: String(e.sourceFile || '').slice(0, 200), lineNumber: e.lineNumber }); } catch (_) {} }); } catch (_) {}
  function mark(name, data) { out.steps.push(Object.assign({ t: Date.now(), name: name }, data || {})); }
  try {
    out.startedAt = Date.now();
    out.clientVersion = input.clientVersion || null;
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
    var loadedPlugins = window.loadedPlugins = window.loadedPlugins || Object.create(null);
    out.loadedPluginsBefore = Object.keys(loadedPlugins);
    function readStore(prefix) { try { return JSON.parse(localStorage.getItem(prefix + input.slug) || '{}') || {}; } catch (e) { return {}; } }
    function writeStore(prefix, obj) { try { localStorage.setItem(prefix + input.slug, JSON.stringify(obj)); return true; } catch (e) { return false; } }
    var hooks = { load: [], allLoaded: [], unload: [], uninstall: [], config: null, configChanged: [] };
    var plugin = new EventTarget();
    plugin.slug = input.slug;
    plugin.name = input.name;
    plugin.version = input.version;
    plugin.apiVersion = 1;
    plugin.manifest = Object.assign({}, input.manifest, { name: input.name, version: input.version, slug: input.slug, manifest_version: 1, api_version: '1.0' });
    plugin.mainPlugin = plugin;
    plugin.path = input.pluginPath || '';
    plugin.pluginPath = input.pluginPath || '';
    plugin.config = readStore('config.betterncm.');
    plugin.logger = { debug: function () { console.debug.apply(console, ['[' + input.slug + ']'].concat(Array.prototype.slice.call(arguments))); }, info: function () { console.info.apply(console, ['[' + input.slug + ']'].concat(Array.prototype.slice.call(arguments))); }, warn: function () { console.warn.apply(console, ['[' + input.slug + ']'].concat(Array.prototype.slice.call(arguments))); }, error: function () { console.error.apply(console, ['[' + input.slug + ']'].concat(Array.prototype.slice.call(arguments))); } };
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
    window.plugin = plugin;
    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    out.sourceLength = input.code.length;
    try {
      await new AsyncFunction('plugin', 'require', 'betterncm', input.code).call(plugin, plugin, function (name) { if (name === 'betterncm') return betterncm; throw new Error('require only supports betterncm in this PoC: ' + name); }, betterncm);
      out.sourceEvaluated = true;
      mark('source-evaluated');
    } catch (e) { out.sourceError = String(e && e.stack || e); }
    if (out.sourceEvaluated) {
      try { loadedPlugins[input.slug] = plugin; } catch (e) { try { Object.defineProperty(loadedPlugins, input.slug, { value: plugin, configurable: true, enumerable: true, writable: true }); } catch (e2) { out.loadedPluginsAssignError = String(e2 && e2.message || e2); } }
      out.loadedPluginsAfter = Object.keys(loadedPlugins);
      for (var i = 0; i < hooks.load.length; i++) {
        try {
          await hooks.load[i].call(plugin, plugin);
          out.onLoadInvoked = true;
          mark('onLoad');
        } catch (e) { out.onLoadError = String(e && e.stack || e); }
      }
      for (var j = 0; j < hooks.allLoaded.length; j++) {
        try { await hooks.allLoaded[j].call(plugin, plugin); } catch (e) { out.onAllLoadedError = String(e && e.stack || e); }
      }
      if (hooks.config) {
        try {
          var configResult = await hooks.config.call(plugin, plugin);
          out.onConfigInvoked = true;
          mark('onConfig');
          if (configResult && typeof configResult === 'object') {
            out.configElementTag = configResult.tagName || null;
            out.configElementId = configResult.id || null;
            out.configHtml = String(configResult.outerHTML || '').slice(0, 1200);
            var btn = configResult.querySelector ? configResult.querySelector('#bnm-compat-poc-button') : null;
            if (btn) { btn.click(); await new Promise(function (r) { setTimeout(r, 500); }); }
            try {
              var allButtons = configResult.querySelectorAll ? Array.prototype.slice.call(configResult.querySelectorAll('button')) : [];
              out.configButtons = allButtons.map(function (b) { return String(b.textContent || b.innerText || '').trim().slice(0, 80); }).slice(0, 20);
              var exportButton = allButtons.filter(function (b) { return /导出/.test(String(b.textContent || '')); })[0];
              if (exportButton) {
                exportButton.click();
                out.exportClicked = true;
                await new Promise(function (r) { setTimeout(r, 1200); });
                var pathNode = configResult.querySelector ? configResult.querySelector('.dh-export-path') : null;
                out.exportText = pathNode ? String(pathNode.textContent || '') : null;
                if (out.exportText && out.exportText.indexOf('已导出：') === 0) { out.exportFileExists = await bridgeRequest('exists', [out.exportText.slice(4)]); }
              }
            } catch (e) { out.exportClickError = String(e && e.stack || e); }
          } else { out.configReturnValue = String(configResult); }
        } catch (e) { out.onConfigError = String(e && e.stack || e); }
      } else { out.onConfigInvoked = false; }
      try {
        var appleLaunch = document.getElementById('apple-now-playing-launch');
        out.appleLaunchBefore = !!appleLaunch;
        if (appleLaunch) { appleLaunch.click(); out.appleClicked = true; await new Promise(function (r) { setTimeout(r, 2200); }); out.applePageAfter = !!document.getElementById('apple-now-playing-page'); }
      } catch (e) { out.appleClickError = String(e && e.stack || e); }
      try {
        var lyricURL = null; for (var fi = 0; fi < (out.fetchLog || []).length; fi++) { if (String(out.fetchLog[fi].url || '').indexOf('/api/song/lyric/v1') >= 0) { lyricURL = out.fetchLog[fi].url; break; } }
        if (lyricURL) {
          try { var nc = await origFetch(lyricURL, { mode: 'no-cors' }); out.noCorsProbe = { ok: true, type: nc.type, status: nc.status }; } catch (e) { out.noCorsProbe = { error: String(e && e.name || '') + ': ' + String(e && e.message || e) }; }
          try { var nf = await callRaw('network.fetch', { url: lyricURL, method: 'GET', headers: {}, retryCount: 0 }); var nfr = Array.isArray(nf) ? nf[0] : nf; out.networkFetchProbe = { isArray: Array.isArray(nf), keys: nfr && typeof nfr === 'object' ? Object.keys(nfr) : null, status: nfr && nfr.status, code: nfr && nfr.code, blobLen: nfr && typeof nfr.blob === 'string' ? nfr.blob.length : null, blobHead: nfr && typeof nfr.blob === 'string' ? nfr.blob.slice(0, 120) : null }; } catch (e) { out.networkFetchProbe = { error: String(e && e.stack || e) }; }
          try { var pr = await proxyFetchViaNetwork(lyricURL, { method: 'GET' }); out.proxyDirectTest = { ok: true, status: pr.status, type: pr.type }; } catch (e) { out.proxyDirectTest = { error: String(e && e.stack || e).slice(0, 800) }; }
        }
      } catch (e) { out.fetchProbeError = String(e && e.stack || e); }
      try { await new Promise(function (r) { setTimeout(r, 2000); }); } catch (e) {}
      try {
        out.domAfter = {
          readyState: document.readyState,
          title: document.title,
          bodyClass: document.body && document.body.className || '',
          htmlClass: document.documentElement && document.documentElement.className || '',
          styleCount: document.querySelectorAll('style').length,
          mdTokenOverride: !!document.getElementById('md-token-override'),
          mdThemeType: window.mdThemeType == null ? null : String(window.mdThemeType),
          mdScheme: window.mdScheme == null ? null : String(window.mdScheme),
          styleIds: Array.prototype.map.call(document.querySelectorAll('style[id]'), function (s) { return s.id; }).slice(0, 30),
          advancedPlayBar: !!window.__advancedPlayBar,
          bgEnhancedBody: document.body.classList.contains('BGEnhanced'),
          bgEnhancedDom: !!document.querySelector('.BGEnhanced-BackgoundDom'),
          bgEnhancedStyleCount: document.querySelectorAll('.BGEnhanced-BackgoundDom').length,
          appleLaunch: !!document.getElementById('apple-now-playing-launch'),
          applePage: !!document.getElementById('apple-now-playing-page'),
          applePageClass: document.getElementById('apple-now-playing-page') ? String(document.getElementById('apple-now-playing-page').className || '').slice(0, 200) : null,
          globalKeys: Object.keys(window).filter(function (k) { return /^(__advancedPlayBar|TinyNCM|tinyncm|BGEnhanced|__BG|ncmCommentFilter)/i.test(k); }).slice(0, 30),
          appleStatusText: (function () { var e = document.querySelector('.apple-now-playing-status'); return e ? String(e.textContent || '').trim().slice(0, 300) : null; })(),
          appleLyricLineCount: document.querySelectorAll('.apple-now-playing-line').length
        };
      } catch (e) { out.domAfterError = String(e); }
      try { plugin.dispatchEvent(new Event('load')); } catch (e) {}
      try {
        out.lyricAdvanceTrials = [];
        for (var li = 0; li < 0; li++) {
          if (document.querySelectorAll('.apple-now-playing-line').length > 0) break;
          var sng0 = betterncm.ncm.getPlayingSong();
          var nr = betterncm.ncm.next();
          var lines = 0; var sttxt = null;
          for (var wj = 0; wj < 24; wj++) {
            await new Promise(function (r) { setTimeout(r, 500); });
            lines = document.querySelectorAll('.apple-now-playing-line').length;
            var se = document.querySelector('.apple-now-playing-status'); sttxt = se ? String(se.textContent || '').trim().slice(0, 120) : null;
            if (lines > 0) break;
            if (wj >= 4 && sttxt && sttxt !== '正在加载歌词…') break;
          }
          var sng = betterncm.ncm.getPlayingSong();
          out.lyricAdvanceTrials.push({ i: li, from: sng0 && sng0.data && sng0.data.name || null, next: nr, song: sng && sng.data && sng.data.name || null, id: sng && sng.data && sng.data.id || null, status: sttxt, lineCount: lines, waitedMs: (wj + 1) * 500 });
          if (lines > 0) break;
        }
        try { out.pausedAfterTest = betterncm.ncm.pause(); } catch (e) { out.pauseAfterTestError = String(e); }
        await new Promise(function (r) { setTimeout(r, 600); });
        out.finalPlaybackState = betterncm.ncm.getPlaybackState();
        out.appleFinal = { song: (function () { var s = betterncm.ncm.getPlayingSong(); return s && s.data && s.data.name || null; })(), status: (function () { var e = document.querySelector('.apple-now-playing-status'); return e ? String(e.textContent || '').trim().slice(0, 120) : null; })(), lineCount: document.querySelectorAll('.apple-now-playing-line').length, text: (document.querySelector('#apple-now-playing-page') ? String(document.querySelector('#apple-now-playing-page').innerText || '') : '').slice(0, 500) };
      } catch (e) { out.lyricAdvanceError = String(e && e.stack || e); }
    }
    out.completedAt = Date.now();
    return JSON.stringify(out);
  } catch (e) {
    out.fatal = String(e && e.stack || e);
    return JSON.stringify(out);
  }
})()
