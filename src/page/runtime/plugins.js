// 页面运行时 - 插件加载与生命周期
import { apiGet, hostPost, hostPostCap, hostPostBinary, log, state, pluginStatus, loadedPlugins, runtimeFlags, hooks, RUNTIME_VERSION } from './core.js';
import { buildPluginEnv, PLUGIN_HOST_NCM } from '../../shared/plugin-env.mjs';
import { createCleanupTracker } from './cleanup.js';
import { sortPluginRecords } from './plugin-order.js';
import { closePluginConfigPage } from './config-page.js';
import { onPlaybackEvent } from './store.js';
import { mountLayer, layerZ } from './layers.js';
import { current as pagesCurrent, onChange as pagesOnChange, region as pagesRegion, watchRegion as pagesWatchRegion, back as pagesBack, mountContent as pagesMount } from './pages.js';
import { installThemeApi } from './theme.js';
import { installNativeMenuApi } from './native-menu.js';
import { releaseBootMask, setBootMaskLabel } from './boot-mask.js';
import { createV2CompatGuard } from './v2-compat-guard.js';
import { overlayPositionKey, rememberedOverlayOptions, rememberOverlayPosition } from '../../shared/overlay-position.mjs';

var initialLoadPromises = [];
var libraryExports = new Map();
var libraryWaiters = new Map();

function libraryEntry(slug) {
  return libraryExports.get(String(slug)) || null;
}
function rejectLibraryWaiters(slug, message) {
  var key = String(slug);
  var list = libraryWaiters.get(key);
  if (!list) return;
  libraryWaiters.delete(key);
  list.forEach(function (item) {
    clearTimeout(item.timer);
    try { item.reject(new Error(message || ('依赖库未导出: ' + key))); } catch (e) {}
  });
}
function resolveLibraryWaiters(slug) {
  var key = String(slug);
  var list = libraryWaiters.get(key);
  if (!list) return;
  libraryWaiters.delete(key);
  var entry = libraryEntry(key);
  list.forEach(function (item) {
    clearTimeout(item.timer);
    try { item.resolve(entry.api); } catch (e) {}
  });
}
function assertLibraryDependency(consumerSlug, consumerManifest, libSlug) {
  var deps = consumerManifest && Array.isArray(consumerManifest.requirements) ? consumerManifest.requirements : [];
  if (deps.indexOf(String(libSlug)) < 0) throw new Error('未在 requirements 中声明依赖库: ' + libSlug);
}
function libraryTarget(libSlug) {
  var target = window.loadedPlugins && window.loadedPlugins[String(libSlug)];
  if (!target) throw new Error('依赖库未加载: ' + libSlug);
  if (!target.manifest || target.manifest.type !== 'library') throw new Error('不是 library 插件: ' + libSlug);
  return target;
}

  function createTarget() {
    var et = new EventTarget();
    return {
      addEventListener: function (t, fn, o) { return et.addEventListener(t, fn, o); },
      removeEventListener: function (t, fn, o) { return et.removeEventListener(t, fn, o); },
      dispatchEvent: function (e) { return et.dispatchEvent(e); }
    };
  }

  function readStore(slug) {
    try { return JSON.parse(localStorage.getItem('config.betterncm.' + slug) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeStore(slug, obj) {
    try { localStorage.setItem('config.betterncm.' + slug, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  function readStorageStore(slug) {
    try { return JSON.parse(localStorage.getItem('storage.betterncm.' + slug) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeStorageStore(slug, obj) {
    try { localStorage.setItem('storage.betterncm.' + slug, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }
  // 旧 runtime 把 storage 和 config 存在同一个 key；拆分后把不在 config.schema 里的旧值迁移到独立 key。
  function ensureStorage(rec) {
    try {
      var key = 'storage.betterncm.' + rec.slug;
      if (localStorage.getItem(key) !== null) return;
      var legacy = readStore(rec.slug);
      var props = (rec.configSchema && rec.configSchema.properties) || null;
      var migrated = {};
      Object.keys(legacy || {}).forEach(function (k) {
        if (!props || !Object.prototype.hasOwnProperty.call(props, k)) migrated[k] = legacy[k];
      });
      writeStorageStore(rec.slug, migrated);
    } catch (e) {}
  }

  function makePluginContext(rec) {
    var hooks = { load: [], allLoaded: [], unload: [], uninstall: [], config: null, configChanged: [] };
    var capability = rec.capability || '';
    function ctxPost(path, body) { return hostPostCap(path, body, capability); }
    var ctx = createTarget();
    ctx.slug = rec.slug;
    ctx.apiVersion = rec.apiVersion || 1;
    ctx.env = buildPluginEnv({ frameworkVersion: RUNTIME_VERSION, host: PLUGIN_HOST_NCM, hostVersion: state.clientVersion || null });
    ctx.ctx = ctx;
    var pagePath = String((window.location && location.pathname) || '');
    ctx.target = pagePath.indexOf('/pub/subApp.html') >= 0 ? 'subApp' : (pagePath.indexOf('/pub/app.html') >= 0 ? 'main' : pagePath);
    ctx.logger = {
      debug: function () { try { log.apply(null, ['[' + rec.slug + ']'].concat(Array.prototype.slice.call(arguments))); } catch (e) {} },
      info: function () { try { console.info.apply(console, ['[' + rec.slug + ']'].concat(Array.prototype.slice.call(arguments))); } catch (e) {} },
      warn: function () { try { console.warn.apply(console, ['[' + rec.slug + ']'].concat(Array.prototype.slice.call(arguments))); } catch (e) {} },
      error: function () { try { console.error.apply(console, ['[' + rec.slug + ']'].concat(Array.prototype.slice.call(arguments))); } catch (e) {} }
    };
    ctx.dispose = function (fn) { if (typeof fn === 'function') hooks.unload.push(fn); };
    ctx.manifest = {
      name: rec.name, version: rec.version, author: rec.author, description: rec.description, slug: rec.slug,
      type: rec.type, native_plugin: rec.nativePlugin, 'ncm3-compatible': rec.ncm3Compatible, permissions: rec.permissions || [],
      betterncm_version: rec.betterncmVersion, requirements: rec.requirements || [], library: rec.library || null, injects: rec.injects || undefined,
      slots: rec.slots || [], userVisible: rec.userVisible !== false, incompatibleWith: rec.incompatibleWith || [],
      engines: rec.engines || null, manifest_version: rec.manifestVersion, api_version: rec.apiVersion === 2 ? '2.0' : '1.0'
    };
    var filesRoot = (window.__EXTRANCM_CONFIG__ && window.__EXTRANCM_CONFIG__.pluginFilesDir) || '';
    ctx.pluginPath = (rec.source === 'packed' && filesRoot) ? (filesRoot + '\\' + rec.slug) : (rec.file || rec.slug);
    ctx.path = rec.file || '';
    ctx.mainPlugin = createTarget();
    ctx.onLoad = function (fn) { if (typeof fn === 'function') hooks.load.push(fn); };
    ctx.onAllPluginsLoaded = function (fn) { if (typeof fn === 'function') hooks.allLoaded.push(fn); };
    var v2OnConfigWarned = false;
    // v2 不支持旧版应用内配置页：即使调用 onConfig 也只忽略并给插件开发者一次提醒；v1 保持原样。
    ctx.onConfig = function (fn) {
      if (ctx.apiVersion === 2) {
        if (!v2OnConfigWarned) {
          v2OnConfigWarned = true;
          try { ctx.logger.warn('[v2-compat] 旧版 onConfig 配置页已对 v2 禁用，调用被忽略；请使用 config.schema 或 config.page（仅提醒一次）'); } catch (e) {}
        }
        return;
      }
      if (typeof fn === 'function') hooks.config = fn;
    };
    ctx.onConfigChange = function (fn) { if (typeof fn === 'function') hooks.configChanged.push(fn); };
    ctx.onUninstall = function (fn) { if (typeof fn === 'function') hooks.uninstall.push(fn); };
    ctx.onUnload = function (fn) { if (typeof fn === 'function') hooks.unload.push(fn); };
    ctx.onDisable = ctx.onUnload;
    ctx.getConfig = function (key, def) { var s = readStore(rec.slug); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : def; };
    ctx.setConfig = function (key, val) {
      var s = readStore(rec.slug);
      s[key] = val;
      var ok = writeStore(rec.slug, s);
      try { ctxPost('/api/plugin-config', { slug: rec.slug, config: s, notify: false }).catch(function () {}); } catch (e) {}
      return ok;
    };
    ctx.storage = {
      get: function (key, def) { ensureStorage(rec); var s = readStorageStore(rec.slug); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : def; },
      set: function (key, val) { ensureStorage(rec); var s = readStorageStore(rec.slug); s[key] = val; return writeStorageStore(rec.slug, s); },
      remove: function (key) { ensureStorage(rec); var s = readStorageStore(rec.slug); delete s[key]; return writeStorageStore(rec.slug, s); }
    };
    ctx.saveConfig = function (next) {
      try { writeStore(rec.slug, next || {}); ctxPost('/api/plugin-config', { slug: rec.slug, config: next || {}, notify: false }).catch(function () {}); return true; } catch (e) { return false; }
    };
    try { ctx.config = readStore(rec.slug); } catch (e) { ctx.config = {}; }
    ctx.process = {
      spawn: function (options) {
        var o = options || {};
        return ctxPost('/api/process/spawn', {
          binary: String(o.binary || ''),
          args: Array.isArray(o.args) ? o.args.map(String).slice(0, 32) : []
        }).then(function (result) { return { pid: result && result.pid, binary: result && result.binary, path: result && result.path }; });
      },
      kill: function (pid) { return ctxPost('/api/process/kill', { pid: Number(pid) || 0 }); }
    };
    ctx.assets = {
      url: function (file) { try { return state.hostUrl + '/local/plugins/' + encodeURIComponent(rec.slug) + '/' + String(file || '').replace(/^\/+/, ''); } catch (e) { return ''; } }
    };
    ctx.hasPermission = function (perm) {
      if (ctx.apiVersion === 2) return Promise.resolve((ctx.manifest.permissions || []).indexOf(String(perm)) >= 0);
      return Promise.resolve(true);
    };
    function v2OverlayCall(method, params) { return ctxPost('/api/helper/rpc', { method: method, params: params || {}, slug: rec.slug }); }
    var overlayWindowStates = {};
    function overlayWindowState(id) {
      var key = String(id == null ? '' : id);
      var st = overlayWindowStates[key];
      if (!st) st = overlayWindowStates[key] = { messageListeners: [], messagePending: [], readyListeners: [], ready: false, closedListeners: [], closed: null, errorListeners: [], error: null };
      return st;
    }
    window.__extrancmV2OverlayDispatch = window.__extrancmV2OverlayDispatch || {};
    window.__extrancmV2OverlayDispatch[rec.slug] = function (windowId, data, kind) {
      var st = overlayWindowState(windowId);
      if (kind === 'ready') {
        if (st.ready) return;
        st.ready = true;
        for (var ri = 0; ri < st.readyListeners.length; ri++) { try { st.readyListeners[ri](); } catch (e) {} }
        return;
      }
      if (kind === 'closed') {
        if (st.closed !== null) return;
        st.closed = data && data.reason ? String(data.reason) : String(data || 'host');
        for (var ci = 0; ci < st.closedListeners.length; ci++) { try { st.closedListeners[ci](st.closed); } catch (e) {} }
        return;
      }
      if (kind === 'error') {
        st.error = data || { message: 'error' };
        for (var ei = 0; ei < st.errorListeners.length; ei++) { try { st.errorListeners[ei](st.error); } catch (e) {} }
        return;
      }
      if (st.messageListeners.length) {
        for (var mi = 0; mi < st.messageListeners.length; mi++) { try { st.messageListeners[mi](data); } catch (e) {} }
      } else if (st.messagePending.length < 100) {
        st.messagePending.push(data);
      }
    };
    function makeOverlayPageHandle(initial) {
      var winId = initial && initial.id != null ? String(initial.id) : '';
      var st = overlayWindowState(winId);
      function withId(obj) { var out = Object.assign({}, obj || {}); if (winId) out.id = winId; return out; }
      return {
        state: initial,
        id: winId,
        update: function (data) { return v2OverlayCall('overlay.updatePage', withId({ data: data })); },
        setBounds: function (bounds) { return v2OverlayCall('overlay.setBounds', withId(bounds || {})); },
        setOpacity: function (opacity) { return v2OverlayCall('overlay.setOpacity', withId({ opacity: opacity })); },
        setClickThrough: function (enabled) { return v2OverlayCall('overlay.setClickThrough', withId({ enabled: enabled === true })); },
        hide: function () { return v2OverlayCall('overlay.hide', withId({})); },
        show: function () { return v2OverlayCall('overlay.show', withId({})); },
        close: function () { return v2OverlayCall('overlay.close', withId({ reason: 'plugin' })); },
        onMessage: function (fn) {
          if (typeof fn !== 'function') return function () {};
          st.messageListeners.push(fn);
          if (st.messagePending.length) { var q = st.messagePending.splice(0); for (var i = 0; i < q.length; i++) { try { fn(q[i]); } catch (e) {} } }
          return function () { var i = st.messageListeners.indexOf(fn); if (i >= 0) st.messageListeners.splice(i, 1); };
        },
        onReady: function (fn) {
          if (typeof fn !== 'function') return function () {};
          st.readyListeners.push(fn);
          if (st.ready) { try { fn(); } catch (e) {} }
          return function () { var i = st.readyListeners.indexOf(fn); if (i >= 0) st.readyListeners.splice(i, 1); };
        },
        onClosed: function (fn) {
          if (typeof fn !== 'function') return function () {};
          st.closedListeners.push(fn);
          if (st.closed !== null) { try { fn(st.closed); } catch (e) {} }
          return function () { var i = st.closedListeners.indexOf(fn); if (i >= 0) st.closedListeners.splice(i, 1); };
        },
        onError: function (fn) {
          if (typeof fn !== 'function') return function () {};
          st.errorListeners.push(fn);
          if (st.error !== null) { try { fn(st.error); } catch (e) {} }
          return function () { var i = st.errorListeners.indexOf(fn); if (i >= 0) st.errorListeners.splice(i, 1); };
        }
      };
    }
    ctx.host = {
      overlay: {
        showText: function (text, opts) { return ctxPost('/api/helper/rpc', { method: 'overlay.create', params: Object.assign({ text: String(text == null ? '' : text) }, opts || {}), slug: rec.slug }); },
        update: function (text, opts) { return ctxPost('/api/helper/rpc', { method: 'overlay.update', params: Object.assign({ text: String(text == null ? '' : text) }, opts || {}), slug: rec.slug }); },
        hide: function () { return ctxPost('/api/helper/rpc', { method: 'overlay.hide', params: {}, slug: rec.slug }); },
        close: function () { return ctxPost('/api/helper/rpc', { method: 'overlay.close', params: { reason: 'plugin' }, slug: rec.slug }); },
        showPage: function (options) {
          var opts = rememberedOverlayOptions(ctx.storage, options);
          var posKey = overlayPositionKey(opts);
          return v2OverlayCall('overlay.showPage', opts).then(function (initial) {
            var handle = makeOverlayPageHandle(initial);
            if (posKey) {
              rememberOverlayPosition(ctx.storage, opts, initial);
              var originalSetBounds = handle.setBounds;
              handle.setBounds = function (bounds) {
                return originalSetBounds(bounds).then(function (state) {
                  if (state) rememberOverlayPosition(ctx.storage, opts, state);
                  return state;
                });
              };
            }
            return handle;
          });
        }
      }
    };
    try {
      // ctx.http 是 v1 兼容桥 betterncm.host.net.fetch 的 v2 托管封装（带 slug/权限检查）；
      // 不再额外暴露重复的 ctx.host.netFetch。
      ctx.http = { fetch: function (url, opts) { return ctxPost('/api/net/fetch', Object.assign({}, opts || {}, { url: url, slug: rec.slug })); } };
      ctx.local = { fetch: function (url, opts) { return ctxPost('/api/local/fetch', Object.assign({}, opts || {}, { url: url, slug: rec.slug })); } };
      ctx.ncm = window.betterncm && window.betterncm.ncm ? window.betterncm.ncm : null;
      ctx.services = window.betterncm && window.betterncm.services ? window.betterncm.services : null;
    } catch (e) {}
    ctx.fs = {
      readDir: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'readDir', path: p }); },
      readFileText: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'readFileText', path: p }); },
      writeFileText: function (p, text) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'writeFileText', path: p, content: text }); },
      readFile: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'readFileBase64', path: p }).then(function (b64) { var bin = atob(String(b64 || '')); var bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new Blob([bytes]); }); },
      writeFile: function (p, blob) {
        var isBlob = (typeof Blob !== 'undefined' && blob instanceof Blob);
        var isBuffer = (typeof ArrayBuffer !== 'undefined' && (blob instanceof ArrayBuffer || ArrayBuffer.isView(blob)));
        if (isBlob || isBuffer) {
          var url = '/api/plugin-data/writeFileBinary?slug=' + encodeURIComponent(rec.slug) + '&path=' + encodeURIComponent(p);
          return hostPostBinary(url, blob, capability).then(function () { return true; });
        }
        return Promise.resolve(false);
      },
      exists: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'exists', path: p }); },
      mkdir: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'mkdir', path: p }); },
      remove: function (p) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'remove', path: p }); },
      unzip: function (zip, dest) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'unzip', zip: zip, dest: dest }); },
      rename: function (p, dest) { return ctxPost('/api/plugin-data', { slug: rec.slug, op: 'rename', path: p, dest: dest }); },
      pickFile: function (options) { var o = options || {}; return ctxPost('/api/plugin-data/pick-file', { slug: rec.slug, accept: o.accept, maxBytes: o.maxBytes }); }
    };
    ctx.secrets = {
      get: function (name) { return ctxPost('/api/secrets/get', { key: 'plugin.' + rec.slug + '.' + name, slug: rec.slug }).then(function (r) { return r && r.value; }).catch(function () { return null; }); },
      set: function (name, value) { return ctxPost('/api/secrets/set', { key: 'plugin.' + rec.slug + '.' + name, value: value, slug: rec.slug }).then(function (r) { return !!(r && r.ok); }); },
      remove: function (name) { return ctxPost('/api/secrets/remove', { key: 'plugin.' + rec.slug + '.' + name, slug: rec.slug }).then(function (r) { return !!(r && r.ok); }); }
    };
    if (ctx.apiVersion === 2) {
      var eventOffs = [];
      ctx.events = {
        on: function (type, fn) {
          var off = onPlaybackEvent(String(type), fn);
          eventOffs.push(off);
          return function () {
            try {
              off();
              var i = eventOffs.indexOf(off);
              if (i >= 0) eventOffs.splice(i, 1);
            } catch (e) {}
          };
        },
        once: function (type, fn) {
          var off = null;
          off = ctx.events.on(type, function (payload) {
            try { off(); } catch (e) {}
            fn(payload);
          });
          return off;
        }
      };
      hooks.unload.push(function () {
        var list = eventOffs.splice(0);
        list.forEach(function (off) { try { off(); } catch (e) {} });
      });
    }
    if (ctx.apiVersion === 2) {
      var layerOffs = [];
      ctx.layers = {
        mount: function (name, node) {
          var off = mountLayer(String(name), node);
          layerOffs.push(off);
          return function () {
            try {
              off();
              var i = layerOffs.indexOf(off);
              if (i >= 0) layerOffs.splice(i, 1);
            } catch (e) {}
          };
        },
        z: function (name) { return layerZ(String(name)); }
      };
      hooks.unload.push(function () {
        var list = layerOffs.splice(0);
        list.forEach(function (off) { try { off(); } catch (e) {} });
      });
      var pageOffs = [];
      function trackPageOff(off) {
        pageOffs.push(off);
        return function () {
          try { off(); } catch (e) {}
          var i = pageOffs.indexOf(off);
          if (i >= 0) pageOffs.splice(i, 1);
        };
      }
      ctx.pages = {
        current: pagesCurrent,
        onChange: function (fn) { return trackPageOff(pagesOnChange(fn)); },
        region: pagesRegion,
        watchRegion: function (kind, fn) { return trackPageOff(pagesWatchRegion(kind, fn)); },
        mount: function (node, options) { return trackPageOff(pagesMount(node, options)); },
        back: pagesBack
      };
      hooks.unload.push(function () {
        var list = pageOffs.splice(0);
        list.forEach(function (off) { try { off(); } catch (e) {} });
      });
      installThemeApi(ctx, function (fn) { hooks.unload.push(fn); });
      installNativeMenuApi(ctx, function (fn) { hooks.unload.push(fn); });
    }
    if (ctx.apiVersion === 2) {
      if (rec.type === 'library') {
        ctx.library = {
          export: function (api) {
            if (libraryExports.has(rec.slug)) throw new Error('库已经导出过: ' + rec.slug);
            var entry = { api: api, apiVersion: String((rec.library && rec.library.apiVersion) || '') };
            libraryExports.set(rec.slug, entry);
            resolveLibraryWaiters(rec.slug);
            return true;
          }
        };
        hooks.unload.push(function () {
          libraryExports.delete(rec.slug);
          rejectLibraryWaiters(rec.slug, '依赖库已卸载: ' + rec.slug);
        });
      }
      ctx.libraries = {
        get: function (libSlug) {
          assertLibraryDependency(rec.slug, ctx.manifest, libSlug);
          libraryTarget(libSlug);
          var entry = libraryEntry(libSlug);
          return entry ? entry.api : undefined;
        },
        require: function (libSlug, options) {
          try {
            assertLibraryDependency(rec.slug, ctx.manifest, libSlug);
            var target = libraryTarget(libSlug);
            var wanted = options && options.apiVersion;
            if (wanted && String(target.manifest.library && target.manifest.library.apiVersion) !== String(wanted)) {
              return Promise.reject(new Error('依赖库 API 版本不匹配: ' + libSlug + ' 需要 ' + wanted + '，实际 ' + (target.manifest.library && target.manifest.library.apiVersion)));
            }
            var existing = libraryEntry(libSlug);
            if (existing) return Promise.resolve(existing.api);
            return new Promise(function (resolve, reject) {
              var timer = setTimeout(function () {
                var list = libraryWaiters.get(String(libSlug));
                if (list) {
                  var i = list.findIndex(function (x) { return x.timer === timer; });
                  if (i >= 0) list.splice(i, 1);
                }
                reject(new Error('等待依赖库导出超时: ' + libSlug));
              }, 10000);
              var item = { resolve: resolve, reject: reject, timer: timer, consumer: rec.slug };
              var key = String(libSlug);
              if (!libraryWaiters.has(key)) libraryWaiters.set(key, []);
              libraryWaiters.get(key).push(item);
            });
          } catch (e) { return Promise.reject(e); }
        }
      };
    }
    if (ctx.apiVersion === 2) {
      ctx.audio = {
        openFFT: function (opts) {
          var options = opts || {};
          var bins = Math.max(8, Math.min(256, Number(options.bins) || 64));
          var fps = Math.max(1, Math.min(30, Number(options.fps) || 20));
          var source = options.source == null || options.source === '' ? 'netease' : String(options.source);
          if (source !== 'netease' && source !== 'system') {
            return Promise.reject(new Error('audio.fft source 仅支持 netease 或 system'));
          }
          return ctxPost('/api/audio/fft', {
            action: 'start', slug: rec.slug,
            params: { bins: bins, fps: fps, source: source }
          }).then(function (started) {
            if (!started) throw new Error('audio.fft start failed');
            if (started.available === false) {
              // 保留 host 返回的 error/source 等字段（helper 缺失、source 冲突等由 error 说明）。
              return Object.assign({}, started, {
                available: false,
                error: started.error || 'helper 不可用',
                getSnapshot: function () { return null; },
                close: function () { return Promise.resolve(false); }
              });
            }
            var closed = false;
            var streamId = started.streamId != null ? started.streamId : null;
            var es = null;
            var lastSnapshot = null;
            function emit(name, arg) { try { if (typeof options[name] === 'function') options[name](arg); } catch (e) {} }
            function shutdown(reason, err) {
              if (closed) return false;
              closed = true;
              if (es) { try { es.close(); } catch (e) {} es = null; }
              if (reason !== 'plugin' && streamId != null) {
                try { ctxPost('/api/audio/fft', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () {}); } catch (e) {}
              }
              if (err) emit('onError', err);
              emit('onClosed', reason);
              return true;
            }
            try {
              var esUrl = state.hostUrl + '/api/audio/fft/stream?token=' + encodeURIComponent(state.token) + '&capability=' + encodeURIComponent(capability) + (streamId != null ? '&streamId=' + encodeURIComponent(streamId) : '');
              es = new EventSource(esUrl);
              es.onmessage = function (ev) {
                if (closed) return;
                var r = null;
                try { r = JSON.parse(ev.data); } catch (e) { return; }
                if (r && r.available) {
                  var meta = {
                    at: r.at != null ? r.at : null,
                    sentAt: r.sentAt != null ? r.sentAt : null,
                    receivedAt: Date.now(),
                    streamId: streamId,
                    seq: r.seq != null ? r.seq : null,
                    sampleRate: r.sampleRate != null ? r.sampleRate : null,
                    channels: r.channels != null ? r.channels : null,
                    sourceUsed: r.sourceUsed || null,
                    fallback: r.fallback === true,
                    fallbackReason: r.fallbackReason || ''
                  };
                  lastSnapshot = { bins: Array.isArray(r.bins) ? r.bins.slice() : [], meta: meta };
                  if (typeof options.onData === 'function') {
                    try { options.onData(r.bins || [], meta); } catch (e) {}
                  }
                  return;
                }
                if (r && r.available === false) {
                  shutdown('error', new Error(String(r.error || 'audio.fft 不可用')));
                }
              };
              es.onerror = function () {
                if (closed) return;
                shutdown('error', new Error('audio.fft 流已中断'));
              };
            } catch (e) {
              if (es && es.close) es.close();
              // start 已成功建立订阅；EventSource 构造失败时必须解除该订阅，避免遗留在 host 中。
              try { ctxPost('/api/audio/fft', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () {}); } catch (err) {}
              return { available: false, error: String((e && e.message) || e), getSnapshot: function () { return null; }, close: function () { return Promise.resolve(false); } };
            }
            return Object.assign({}, started, {
              available: true,
              streamId: streamId,
              getSnapshot: function () {
                if (!lastSnapshot) return null;
                return { bins: lastSnapshot.bins.slice(), meta: Object.assign({}, lastSnapshot.meta) };
              },
              close: function () {
                if (closed) return Promise.resolve(false);
                shutdown('plugin', null);
                return ctxPost('/api/audio/fft', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () { return false; });
              }
            });
          });
        },
        openStream: function (opts) {
          var options = opts || {};
          if (options.channels != null && Number(options.channels) !== 1 && Number(options.channels) !== 2) {
            return Promise.reject(new Error('audio.stream channels 仅支持 1 或 2'));
          }
          var channels = Number(options.channels) === 2 ? 2 : 1;
          var chunkMs = Math.max(20, Math.min(250, Math.round(Number(options.chunkMs) || 40)));
          var source = options.source == null || options.source === '' ? 'netease' : String(options.source);
          if (source !== 'netease' && source !== 'system') {
            return Promise.reject(new Error('audio.stream source 仅支持 netease 或 system'));
          }
          function decodePcm(b64) {
            if (typeof b64 !== 'string' || !b64) return new Float32Array(0);
            var bin = atob(b64);
            var usable = bin.length - (bin.length % 4);
            var bytes = new Uint8Array(usable);
            for (var i = 0; i < usable; i++) bytes[i] = bin.charCodeAt(i);
            return new Float32Array(bytes.buffer, 0, usable / 4);
          }
          return ctxPost('/api/audio/stream', {
            action: 'start', slug: rec.slug,
            params: { channels: channels, chunkMs: chunkMs, source: source }
          }).then(function (started) {
            if (!started) throw new Error('audio.stream start failed');
            if (started.available === false) {
              return Object.assign({}, started, {
                available: false,
                error: started.error || 'helper 不可用',
                getSnapshot: function () { return null; },
                close: function () { return Promise.resolve(false); }
              });
            }
            var closed = false;
            var streamId = started.streamId != null ? started.streamId : null;
            var es = null;
            var lastSnapshot = null;
            function emit(name, arg) { try { if (typeof options[name] === 'function') options[name](arg); } catch (e) {} }
            function shutdown(reason, err) {
              if (closed) return false;
              closed = true;
              if (es) { try { es.close(); } catch (e) {} es = null; }
              if (reason !== 'plugin' && streamId != null) {
                try { ctxPost('/api/audio/stream', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () {}); } catch (e) {}
              }
              if (err) emit('onError', err);
              emit('onClosed', reason);
              return true;
            }
            try {
              var esUrl = state.hostUrl + '/api/audio/stream/events?token=' + encodeURIComponent(state.token) + '&capability=' + encodeURIComponent(capability) + (streamId != null ? '&streamId=' + encodeURIComponent(streamId) : '');
              es = new EventSource(esUrl);
              es.onmessage = function (ev) {
                if (closed) return;
                var r = null;
                try { r = JSON.parse(ev.data); } catch (e) { return; }
                if (r && r.available) {
                  var pcm;
                  try { pcm = decodePcm(r.pcm); } catch (e) { pcm = new Float32Array(0); }
                  var meta = {
                    at: r.at != null ? r.at : null,
                    sentAt: r.sentAt != null ? r.sentAt : null,
                    receivedAt: Date.now(),
                    streamId: streamId,
                    seq: r.seq != null ? r.seq : null,
                    sampleRate: r.sampleRate != null ? r.sampleRate : null,
                    channels: r.channels != null ? r.channels : null,
                    frames: r.frames != null ? r.frames : (pcm.length / (Number(r.channels) || 1)),
                    sourceUsed: started.sourceUsed || null,
                    fallback: started.fallback === true
                  };
                  lastSnapshot = { pcm: new Float32Array(pcm), meta: meta };
                  if (typeof options.onData === 'function') {
                    try { options.onData(pcm, meta); } catch (e) {}
                  }
                  return;
                }
                if (r && r.available === false) {
                  shutdown('error', new Error(String(r.error || 'audio.stream 不可用')));
                }
              };
              es.onerror = function () {
                if (closed) return;
                shutdown('error', new Error('audio.stream 流已中断'));
              };
            } catch (e) {
              if (es && es.close) es.close();
              // start 已成功建立订阅；EventSource 构造失败时必须解除该订阅，避免遗留在 host 中。
              try { ctxPost('/api/audio/stream', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () {}); } catch (err) {}
              return { available: false, error: String((e && e.message) || e), getSnapshot: function () { return null; }, close: function () { return Promise.resolve(false); } };
            }
            return Object.assign({}, started, {
              available: true,
              streamId: streamId,
              getSnapshot: function () {
                if (!lastSnapshot) return null;
                return { pcm: new Float32Array(lastSnapshot.pcm), meta: Object.assign({}, lastSnapshot.meta) };
              },
              close: function () {
                if (closed) return Promise.resolve(false);
                shutdown('plugin', null);
                return ctxPost('/api/audio/stream', { action: 'stop', slug: rec.slug, streamId: streamId }).catch(function () { return false; });
              }
            });
          });
        }
      };
    }
    if (ctx.apiVersion === 2) {
      ctx.market = {
        addSource: function (input) {
          var src = input || {};
          return ctxPost('/api/plugin/market-sources', { action: 'add', slug: rec.slug, name: src.name || '', url: src.url || src.baseUrl || '' });
        },
        removeSource: function (id) {
          return ctxPost('/api/plugin/market-sources', { action: 'remove', slug: rec.slug, id: id });
        },
        listOwnSources: function () {
          return ctxPost('/api/plugin/market-sources', { action: 'list', slug: rec.slug });
        }
      };
    }
    ctx.__hooks = hooks;
    return ctx;
  }

  function hydrateConfig(rec) {
    try {
      if (rec && rec.config && typeof rec.config === 'object') {
        localStorage.setItem('config.betterncm.' + rec.slug, JSON.stringify(rec.config));
      }
    } catch (e) {}
  }

  var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  function injectFilesForPage(rec) {
    var path = String((window.location && location.pathname) || '');
    var href = String((window.location && location.href) || '');
    var map = rec.injects && typeof rec.injects === 'object' ? rec.injects : null;
    var isMain = path.indexOf('/pub/app.html') >= 0;
    if (!map) return (isMain && rec.entry) ? [rec.entry] : [];
    var keys = [];
    if (isMain) keys.push('Main', '/pub/app.html');
    keys.push(path, href);
    for (var i = 0; i < keys.length; i++) {
      var list = map[keys[i]];
      if (Array.isArray(list) && list.length) return list.slice();
    }
    var names = Object.keys(map);
    for (var j = 0; j < names.length; j++) {
      var k = names[j];
      if (k && (path.indexOf(k) >= 0 || href.indexOf(k) >= 0)) {
        var files = map[k];
        if (Array.isArray(files) && files.length) return files.slice();
      }
    }
    return [];
  }

  function injectV1Styles(rec) {
    if (rec.apiVersion === 2) return Promise.resolve();
    var candidates = ['index.css', 'style.css', 'styles.css'];
    return candidates.reduce(function (chain, file) {
      return chain.then(function () {
        return apiGet('/api/plugin-source?slug=' + encodeURIComponent(rec.slug) + '&file=' + encodeURIComponent(file)).then(function (src) {
          if (!src || !src.ok || !src.code) return;
          var style = document.createElement('style');
          style.setAttribute('data-extrancm-plugin-style', rec.slug);
          style.textContent = src.code;
          (document.head || document.documentElement).appendChild(style);
        }).catch(function () {});
      });
    }, Promise.resolve());
  }

  function loadOne(rec, done) {
    hydrateConfig(rec);
    var files = injectFilesForPage(rec);
    if (!files.length) { done(); return; }
    var requests = files.map(function (file) {
      return apiGet('/api/plugin-source?slug=' + encodeURIComponent(rec.slug) + '&file=' + encodeURIComponent(file));
    });
    Promise.all(requests).then(function (sources) {
      for (var i = 0; i < sources.length; i++) { if (!sources[i] || !sources[i].ok) throw new Error((sources[i] && sources[i].error) || 'no source: ' + files[i]); }
      // 运行时 theme 槽守卫：即使 host 因竞态同时启用两个主题，也只允许最新加载的一个生效。
      if (Array.isArray(rec.slots) && rec.slots.indexOf('theme') >= 0) {
        Object.keys(window.loadedPlugins || {}).forEach(function (otherSlug) {
          if (otherSlug === rec.slug) return;
          var otherCtx = window.loadedPlugins[otherSlug];
          var otherSlots = otherCtx && otherCtx.manifest && Array.isArray(otherCtx.manifest.slots) ? otherCtx.manifest.slots : [];
          if (otherSlots.indexOf('theme') >= 0) {
            log('theme slot guard: unload', otherSlug, 'before loading', rec.slug);
            unloadPlugin(otherSlug);
          }
        });
      }
      var ctx = makePluginContext(rec);
      var tracker = createCleanupTracker(rec.slug);
      ctx.__cleanup = tracker;
      try {
        // v2 走兼容桥守卫：安全/通用 v1 能力照常可用，高风险或已有托管替代的 v1 能力被拦截/提醒；
        // v1 保持原始全局对象与旧调用方式不变。
        var v2Guard = rec.apiVersion === 2 ? createV2CompatGuard({
          rawBetterncm: window.betterncm,
          rawNative: window.betterncm_native,
          logger: ctx.logger
        }) : null;
        var requireFn = function (name) {
          if (name === 'betterncm') return v2Guard ? v2Guard.betterncm : window.betterncm;
          throw new Error('require 只支持 betterncm: ' + name);
        };
        tracker.begin();
        var stylesReady = injectV1Styles(rec);
        var chain = Promise.resolve();
        sources.forEach(function (src) {
          chain = chain.then(function () {
            if (v2Guard) {
              // 词法遮蔽 v2 的 v1 兼容入口；直接访问 window.betterncm 仍属绕过（审查兜底）。
              var v2Fn = new AsyncFunction('plugin', 'require', 'betterncm', 'betterncm_native', 'betterncmFetch', src.code);
              return v2Fn(ctx, requireFn, v2Guard.betterncm, v2Guard.betterncm_native, v2Guard.betterncmFetch);
            }
            var fn = new AsyncFunction('plugin', 'require', 'betterncm', src.code);
            return fn(ctx, requireFn, window.betterncm);
          });
        });
        return stylesReady.then(function () { return chain; }).then(function () {
          try {
            Object.defineProperty(window.loadedPlugins, rec.slug, { value: ctx, configurable: true, enumerable: true, writable: true });
          } catch (e) { window.loadedPlugins[rec.slug] = ctx; }
          pluginStatus[rec.slug] = { state: 'loaded', error: null };
          ctx.__hooks.load.forEach(function (cb) {
            try {
              var r = cb.call(ctx, ctx);
              if (r && typeof r.then === 'function') initialLoadPromises.push(Promise.resolve(r).catch(function (e) { pluginStatus[rec.slug] = { state: 'error', error: 'onLoad: ' + String((e && e.message) || e) }; }));
            } catch (e) { pluginStatus[rec.slug] = { state: 'error', error: 'onLoad: ' + String((e && e.message) || e) }; }
          });
          tracker.end();
          scheduleRuntimeStatus();
          try {
            if (rec.apiVersion === 2) hostPost('/api/plugin-capabilities', { slug: rec.slug, capabilities: { hasConfigPage: false } }).catch(function () {});
            else if (ctx.__hooks && typeof ctx.__hooks.config === 'function') hostPost('/api/plugin-capabilities', { slug: rec.slug, capabilities: { hasConfigPage: true } }).catch(function () {});
          } catch (e) {}
        }).catch(function (e) {
          tracker.end();
          pluginStatus[rec.slug] = { state: 'error', error: String((e && e.message) || e) };
          log('plugin load failed:', rec.slug, pluginStatus[rec.slug].error);
          scheduleRuntimeStatus();
        });
      } catch (e) {
        tracker.end();
        pluginStatus[rec.slug] = { state: 'error', error: String((e && e.message) || e) };
        log('plugin load failed:', rec.slug, pluginStatus[rec.slug].error);
        scheduleRuntimeStatus();
      }
    }).catch(function (e) {
      pluginStatus[rec.slug] = { state: 'error', error: String((e && e.message) || e) };
      log('plugin source load failed:', rec.slug, pluginStatus[rec.slug].error);
      scheduleRuntimeStatus();
    }).then(function () { done(); });
  }

export var runtimeStatusTimer = null;
function scheduleRuntimeStatus() {
  if (runtimeStatusTimer) return;
  runtimeStatusTimer = setTimeout(function () {
    runtimeStatusTimer = null;
    try {
      var statuses = {};
      Object.keys(pluginStatus).forEach(function (k) { statuses[k] = pluginStatus[k]; });
      hostPost('/api/runtime/plugin-status', { loaded: Object.keys(window.loadedPlugins), statuses: statuses }).catch(function () {});
    } catch (e) {}
  }, 200);
}

function unloadPlugin(slug) {
    var ctx = window.loadedPlugins[slug];
    if (!ctx) return false;
    try {
      (ctx.__hooks && ctx.__hooks.unload ? ctx.__hooks.unload : []).forEach(function (cb) {
        try { cb.call(ctx, ctx); } catch (e) { log('onUnload 失败', slug, e); }
      });
    } catch (e) {}
    try { if (ctx.__cleanup) ctx.__cleanup.run(); } catch (e) {}
    delete window.loadedPlugins[slug];
    delete pluginStatus[slug];
    try { closePluginConfigPage(slug); } catch (e) {}
    log('plugin unloaded:', slug);
    scheduleRuntimeStatus();
    return true;
  }

  function finishPlugins() {
    Object.keys(window.loadedPlugins).forEach(function (slug) {
      var ctx = window.loadedPlugins[slug];
      (ctx.__hooks.allLoaded || []).forEach(function (cb) {
        try { var r = cb.call(ctx, ctx); if (r && r.catch) r.catch(function () {}); } catch (e) {}
      });
    });
    runtimeFlags.pluginsLoading = false;
    state.pluginsLoaded = true;
    var errors = Object.keys(pluginStatus).filter(function (k) { return pluginStatus[k] && pluginStatus[k].state === 'error'; });
    if (errors.length) errors.forEach(function (k) { log('plugin error:', k, pluginStatus[k].error); });
    log('plugins loaded:', Object.keys(window.loadedPlugins).length);
    scheduleRuntimeStatus();
    if (hooks.onPluginsLoaded) hooks.onPluginsLoaded();
    startPluginWatcher();
    var waitForPlugins = initialLoadPromises.length ? Promise.allSettled(initialLoadPromises) : Promise.resolve();
    Promise.race([waitForPlugins, new Promise(function (resolve) { setTimeout(resolve, 3000); })]).then(function () {
      setTimeout(function () { releaseBootMask('plugins'); }, 250);
    }).catch(function () { releaseBootMask('plugins'); });
  }

  var watcherTimer = null;
  var watcherBusy = false;

  function shouldLoad(p) {
    if (!p || !p.ok || p.disabled || p.nativePlugin || p.engineError) return false;
    return injectFilesForPage(p).length > 0;
  }

  function watcherTick() {
    if (watcherBusy || !state.pluginsLoaded) return;
    watcherBusy = true;
    apiGet('/api/plugins').then(function (res) {
      var safe = !!res.safeMode;
      if (safe !== state.safeMode) { state.safeMode = safe; }
      var all = res.plugins || [];
      var should = {};
      all.forEach(function (p) { if (!safe && shouldLoad(p)) should[p.slug] = p; });
      var changed = false;
      Object.keys(window.loadedPlugins).forEach(function (slug) {
        if (!should[slug]) { if (unloadPlugin(slug)) changed = true; }
      });
      var pending = all.filter(function (p) { return should[p.slug] && !window.loadedPlugins[p.slug]; });
      var pendingSorted = sortPluginRecords(pending);
      if (pendingSorted.cyclic.length) log('动态加载插件依赖成环，按原始顺序加载:', pendingSorted.cyclic);
      pending = pendingSorted.order;
      var batchLoaded = [];
      var i = 0;
      function next() {
        if (i >= pending.length) {
          batchLoaded.forEach(function (slug) {
            var ctx = window.loadedPlugins[slug];
            if (!ctx) return;
            (ctx.__hooks && ctx.__hooks.allLoaded ? ctx.__hooks.allLoaded : []).forEach(function (cb) {
              try { var r = cb.call(ctx, ctx); if (r && r.catch) r.catch(function () {}); } catch (e) {}
            });
          });
          watcherBusy = false;
          if (changed && hooks.onPluginsLoaded) hooks.onPluginsLoaded();
          return;
        }
        var rec = pending[i++];
        loadOne(rec, function () { changed = true; batchLoaded.push(rec.slug); next(); });
      }
      next();
    }).catch(function () { watcherBusy = false; });
  }

  export function startPluginWatcher() {
    if (watcherTimer) return;
    watcherTimer = setInterval(watcherTick, 4000);
  }

export function loadPlugins() {
    if (runtimeFlags.pluginsLoading || state.pluginsLoaded) { releaseBootMask('plugins'); return; }
    runtimeFlags.pluginsLoading = true;
    apiGet('/api/plugins').then(function (res) {
      // 页面冷启动/外部 reload：旧页面 loaded 上报有 200ms 防抖；先发空列表让 host 立即释放旧 helper owner/窗口，
      // 否则同 slug 的新页 showPage 会和旧窗口叠加（甚至撞 4 窗上限）。
      // 必须等 host 确认清理完成再执行插件 onLoad：否则插件的首批 overlay/FFT 请求会与清空并发，
      // 被 host 当作旧页资源关闭或丢弃（启动期首窗消失）。
      return hostPost('/api/runtime/plugin-status', { loaded: [], statuses: {} }).catch(function () {}).then(function () {
        state.safeMode = !!res.safeMode;
        var list = state.safeMode ? [] : (res.plugins || []).filter(shouldLoad);
        var sorted = sortPluginRecords(list);
        if (sorted.cyclic.length) log('插件加载依赖成环，按原始顺序加载:', sorted.cyclic);
        list = sorted.order;
        var i = 0;
        var bootLoaded = 0;
        var bootTotal = list.length;
        try { setBootMaskLabel(bootTotal ? '正在加载插件 0/' + bootTotal + '…' : '正在加载插件…'); } catch (e) {}
        function next() {
          if (i >= list.length) { finishPlugins(); return; }
          loadOne(list[i++], function () {
            bootLoaded += 1;
            try { setBootMaskLabel('正在加载插件 ' + bootLoaded + '/' + bootTotal + '…'); } catch (e) {}
            next();
          });
        }
        next();
      });
    }).catch(function (e) {
      runtimeFlags.pluginsLoading = false;
      pluginStatus.__load_error = String((e && e.message) || e);
      releaseBootMask('plugins');
    });
  }
