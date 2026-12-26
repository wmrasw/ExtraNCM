// 页面运行时 - betterncm API 兼容层
import { state, RUNTIME_VERSION, log, hostGet, hostPost, hostPostBinary, syncNative, clientVersion, loadedPlugins } from './core.js';
import { buildPluginEnv, PLUGIN_HOST_NCM } from '../../shared/plugin-env.mjs';
import { findApiFunctionImpl } from './webpack.js';
import { createServices } from './services.js';
import { getPlayingSnapshot, getProgressSnapshot, dispatchPlaying, noteSeek } from './store.js';

  function makeDom() {
    return function dom(tag, settings) {
      var node = document.createElement(tag);
      if (settings) {
        Object.keys(settings).forEach(function (k) {
          if (k === 'class' && Array.isArray(settings[k])) node.className = settings[k].join(' ');
          else if (k === 'innerText') node.innerText = settings[k];
          else if (k === 'style' && typeof settings[k] === 'object') Object.assign(node.style, settings[k]);
          else node.setAttribute(k, settings[k]);
        });
      }
      for (var i = 2; i < arguments.length; i++) {
        var child = arguments[i];
        if (child === null || child === undefined) continue;
        node.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
      }
      return node;
    };
  }

  function makeNcmPluginEnv() {
    return buildPluginEnv({ frameworkVersion: RUNTIME_VERSION, host: PLUGIN_HOST_NCM, hostVersion: state.clientVersion || clientVersion() || null });
  }

  function makeBetterncm() {
    var bt = { version: RUNTIME_VERSION };
    bt.services = createServices();
    function arrayBufferToBase64(buf) {
      try {
        var bytes = new Uint8Array(buf);
        var bin = '';
        for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(bin);
      } catch (e) { return ''; }
    }
    function base64ToBytes(base64) {
      var bin = atob(String(base64 || ''));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }

    function b64url(str) {
      try { return btoa(unescape(encodeURIComponent(String(str)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
      catch (e) { return ''; }
    }
    function helperRpc(method, params) {
      return hostPost('/api/helper/rpc', { method: method, params: params || {} }).catch(function () { return null; });
    }

    bt.fs = {
      readDir: function (p) { return hostPost('/api/fs/readDir', { path: p }); },
      readFileText: function (p) { return hostPost('/api/fs/readFileText', { path: p }); },
      readFile: function (p) {
        return hostPost('/api/fs/readFileBase64', { path: p }).then(function (r) {
          return new Blob([base64ToBytes(r)]);
        });
      },
      writeFileText: function (p, t) { return hostPost('/api/fs/writeFileText', { path: p, content: t }); },
      writeFile: function (p, c) {
        if (typeof c === 'string') return hostPost('/api/fs/writeFileText', { path: p, content: c });
        try {
          var isBlob = (typeof Blob !== 'undefined' && c instanceof Blob);
          var isBuffer = (typeof ArrayBuffer !== 'undefined' && (c instanceof ArrayBuffer || ArrayBuffer.isView(c)));
          if (isBlob || isBuffer) {
            return hostPostBinary('/api/fs/writeFileBinary?path=' + encodeURIComponent(p), c).then(function () { return true; });
          }
          if (c && typeof c.arrayBuffer === 'function') {
            return c.arrayBuffer().then(function (buf) { return hostPostBinary('/api/fs/writeFileBinary?path=' + encodeURIComponent(p), buf).then(function () { return true; }); });
          }
        } catch (e) {}
        return Promise.resolve(false);
      },
      mkdir: function (p) { return hostPost('/api/fs/mkdir', { path: p }); },
      exists: function (p) { return hostPost('/api/fs/exists', { path: p }); },
      remove: function (p) { return hostPost('/api/fs/remove', { path: p }); },
      unzip: function (zip, dest) { return hostPost('/api/fs/unzip', { zip: zip, dest: dest || (String(zip) + '_extracted/') }); },
      rename: function (p, dest) { return hostPost('/api/fs/rename', { path: p, dest: dest }); },
      mountFile: function (p) {
        var b = b64url(p);
        if (!b) { console.warn('[ncm-ui] mountFile 路径编码失败', p); return ''; }
        return state.hostUrl + '/mount/' + state.token + '/f/' + b;
      },
      mountDir: function (p) {
        var b = b64url(p);
        if (!b) { console.warn('[ncm-ui] mountDir 路径编码失败', p); return ''; }
        return state.hostUrl + '/mount/' + state.token + '/d/' + b + '/';
      }
    };
    bt.app = {
      getBetterNCMVersion: function () { return Promise.resolve(RUNTIME_VERSION); },
      getDataPath: function () { return hostGet('/api/app/info').then(function (j) { return j.info.dataPath; }); },
      getNCMPath: function () { return hostGet('/api/app/info').then(function (j) { return ncmInstallDir(j.info.ncmPath); }); },
      getNCMWinPos: function () {
        function fallback() { try { return { x: Math.round(window.screenX || 0), y: Math.round(window.screenY || 0), width: Math.round(window.outerWidth || window.innerWidth || 0), height: Math.round(window.outerHeight || window.innerHeight || 0) }; } catch (e) { return { x: 0, y: 0 }; } }
        return helperRpc('app.windowRect').then(function (r) { return r && typeof r.x === 'number' ? { x: r.x, y: r.y, width: r.width, height: r.height } : fallback(); }).catch(fallback);
      },
      reloadPlugins: function () { setTimeout(function () { location.reload(); }, 400); return Promise.resolve(true); },
      restart: function () { try { hostPost('/api/client/start', {}).catch(function () {}); } catch (e) {} return true; },
      crash: function () { return false; },
      readConfig: function (k, d) { return hostPost('/api/app/config', { op: 'read', key: k, def: d }); },
      writeConfig: function (k, v) { return hostPost('/api/app/config', { op: 'write', key: k, value: v }); },
      exec: function (cmd, elevate, showWindow) { return hostPost('/api/app/exec', { command: String(cmd || ''), elevate: !!elevate, showWindow: !!showWindow }).then(function (r) { return r === true || !!r; }).catch(function () { return false; }); },
      setRoundedCorner: function (enable) {
        // 兼容占位：网易云 3.x 自绘窗口圆角，DWM 设置无效，不做实际操作。
        return Promise.resolve(true);
      },
      takeBackgroundScreenshot: function () {
        return helperRpc('app.captureScreen', { maxWidth: 1920 }).then(function (r) {
          if (!r || !r.base64) return null;
          try { var bytes = base64ToBytes(r.base64); return new Blob([bytes], { type: r.mime || 'image/png' }); } catch (e) { return null; }
        }).catch(function () { return null; });
      },
      showConsole: function (show) { if (show === false) return Promise.resolve(false); return hostPost('/api/app/show-console', { show: true }).then(function (r) { return !!r; }).catch(function () { return false; }); },
      openFileDialog: function (filter, initialDir) {
        return helperRpc('app.openFileDialog', { filter: filter == null ? '' : String(filter), initialDir: initialDir == null ? '' : String(initialDir) }).then(function (r) { return r && typeof r.path === 'string' ? r.path : ''; }).catch(function () { return ''; });
      },
      isLightTheme: function () { try { return matchMedia('(prefers-color-scheme: light)').matches; } catch (e) { return false; } },
      getSucceededHijacks: function () { return hostGet('/api/hijacks').then(function (j) { return (j && j.applied) || []; }).catch(function () { return []; }); }
    };
    function resumePlaying() {
      return dispatchPlaying('playing/resume', { triggerScene: 'unknown' });
    }
    bt.ncm = {
      getNCMPackageVersion: function () { var v = clientVersion(); return v ? v.split('.').slice(0, 3).join('.') : null; },
      getNCMFullVersion: function () { return clientVersion(); },
      getNCMVersion: function () { return clientVersion(); },
      getNCMBuild: function () { var v = clientVersion(); return v ? v.split('.').slice(-1)[0] : null; },
      findNativeFunction: function (obj, identifiers) {
        try {
          var ids = String(identifiers || '').split(' ').filter(Boolean);
          for (var k in obj) {
            try {
              if (typeof obj[k] !== 'function') continue;
              var src = String(obj[k]);
              var ok = ids.every(function (id) { return src.indexOf(id) >= 0; });
              if (ok) return k;
            } catch (e) {}
          }
        } catch (e) {}
        return undefined;
      },
      findApiFunction: function (nameOrFinder) {
        try { return findApiFunctionImpl(nameOrFinder); } catch (e) { return null; }
      },
      searchApiFunction: function (nameOrFinder) {
        var r = bt.ncm.findApiFunction(nameOrFinder);
        return r ? [r] : [];
      },
      searchForData: function () { return null; },
      getPlayingSong: function () {
        var s = getPlayingSnapshot();
        return s.song || null;
      },
      getPlaying: function () {
        var s = getPlayingSnapshot();
        if (!s.song || !s.song.data) return null;
        return { id: s.song.data.id, title: s.song.data.name, type: 'normal' };
      },
      getPlayingProgress: function () {
        var s = getPlayingSnapshot();
        if (!s.song) return null;
        var p = getProgressSnapshot();
        var durationMs = (s.song.data && s.song.data.duration) || 0;
        return {
          playId: p.playId || s.song.playId || null,
          current: p.current,
          position: p.current,
          duration: durationMs / 1000,
          ratio: p.ratio,
          updatedAt: p.updatedAt
        };
      },
      getPlaybackState: function () {
        var s = getPlayingSnapshot();
        var p = s.playing || {};
        var n = s.song ? Number(p.playingState) : null;
        var name = n === 2 ? 'playing' : n === 1 ? 'paused' : n === 0 ? 'stopped' : n === -1 ? 'ended' : 'unknown';
        return { state: name, playingState: isFinite(n) ? n : null, volume: p.playingVolume != null ? p.playingVolume : null, playId: p.playId || (s.song && s.song.playId) || null };
      },
      seek: function (seconds) {
        var s = getPlayingSnapshot();
        var duration = s.song && s.song.data && Number(s.song.data.duration) ? Number(s.song.data.duration) / 1000 : 0;
        var sec = Number(seconds);
        if (!isFinite(sec)) return Promise.resolve(false);
        sec = Math.max(0, duration > 0 ? Math.min(duration, sec) : sec);
        var ret = dispatchPlaying('playing/setPlayingPosition', { duration: sec });
        if (ret && typeof ret.then === 'function') ret.then(function (ok) { if (ok !== false) noteSeek(sec); });
        else if (ret !== false) noteSeek(sec);
        return ret;
      },
      // 原生 playing/resume saga 在 playId 为空（如客户端页面重载后）时会走 nativePlay 回退，并读取
      // payload.triggerScene；不传 payload 会在 saga 内抛异常，导致首次播放/恢复静默无效。
      // 原生 UI 与桌面歌词都会传 triggerScene；API 调用用合法的 'unknown' 场景。
      play: function () { return resumePlaying(); },
      pause: function () { return dispatchPlaying('playing/pause'); },
      togglePlay: function () {
        var s = getPlayingSnapshot();
        var state = s.playing ? s.playing.playingState : null;
        return state === 2 ? dispatchPlaying('playing/pause') : resumePlaying();
      },
      next: function () { return dispatchPlaying('playingList/jump2Track', { flag: 1, type: 'call', triggerScene: 'unknown' }); },
      prev: function () { return dispatchPlaying('playingList/jump2Track', { flag: -1, type: 'call', triggerScene: 'unknown' }); },
      dispatch: function (type, payload) { return dispatchPlaying(type, payload); },
      openUrl: function (u) { try { if (window.channel && window.channel.call) window.channel.call('os.navigateExternal', u); } catch (e) {} return true; },
      call: function () { try { if (window.channel && window.channel.call) return window.channel.call.apply(window.channel, arguments); } catch (e) {} return undefined; }
    };
    bt.utils = {
      waitForElement: function (sel, interval, parent) {
        if (interval && typeof interval.querySelector === 'function') { parent = interval; interval = 100; }
        var ms = Number(interval) > 0 ? Number(interval) : 100;
        var root = parent || document;
        return new Promise(function (resolve) { var t = setInterval(function () { try { var el = root.querySelector(sel); if (el) { clearInterval(t); resolve(el); } } catch (e) {} }, ms); });
      },
      waitForFunction: function (fn, interval) {
        var ms = Number(interval) > 0 ? Number(interval) : 100;
        return new Promise(function (resolve) { var t = setInterval(function () { try { var v = fn(); if (v) { clearInterval(t); resolve(v); } } catch (e) {} }, ms); });
      },
      debounce: function (fn, ms) { var t = null; return function () { var args = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, args); }, ms || 200); }; },
      delay: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    };
    bt.plugin = {
      getAll: function () { return Object.keys(loadedPlugins).map(function (k) { return loadedPlugins[k]; }); },
      get: function (slug) { return loadedPlugins[slug] || null; }
    };
    function nativeCall(name, args) {
      return new Promise(function (resolve) {
        var done = false;
        var cb = function (v) { if (!done) { done = true; resolve(v); } };
        try {
          var c = window.legacyNativeCmder;
          if (!c || typeof c.call !== 'function') { resolve(undefined); return; }
          c.call.apply(c, [name].concat(Array.isArray(args) ? args : [args]).concat([cb]));
        } catch (e) { resolve(undefined); return; }
        setTimeout(function () { if (!done) { done = true; resolve(undefined); } }, 1500);
      });
    }
    function spread(v) { return Array.isArray(v) ? v : [v]; }
    function subscribe(event, ns, cb) {
      try { window.legacyNativeCmder.appendRegisterCall(event, ns, cb); } catch (e) {}
      return function () { try { window.legacyNativeCmder.removeRegisterCall(event, ns, cb); } catch (e) {} };
    }
    bt.ncm.lyrics = {
      call: function (name, args) { return nativeCall(name, args || []); },
      setLyrics: function (data) { return nativeCall('player.setLyrics', [data]); },
      setInfo: function (data) { return nativeCall('player.setInfo', [data]); },
      setOffset: function (sec) { return nativeCall('player.setOffset', [Number(sec) || 0]); },
      setSlogan: function (text) { return nativeCall('player.setLRCSlogan', [String(text == null ? '' : text)]); },
      setTotalTime: function (sec) { return nativeCall('player.setTotalTime', [Number(sec) || 0]); },
      setColor: function (value) { return nativeCall('player.setLRCColor', spread(value)); },
      setOutlineColor: function (value) { return nativeCall('player.setOutlineColor', spread(value)); },
      setOutlineShadow: function (value) { return nativeCall('player.setOutlineShadow', spread(value)); },
      setFont: function (value) { return nativeCall('player.setLRCFont', spread(value)); },
      setTextAlign: function (value) { return nativeCall('player.setTextAlign', spread(value)); },
      setTopMost: function (on) { return nativeCall('player.setDesktopLyricTopMost', [!!on]); },
      setLineMode: function (on) { return nativeCall('player.setLineMode', [!!on]); },
      showHorizontal: function (on) { return nativeCall('player.showHorizontalLyric', [!!on]); },
      setTranslateMode: function (mode) { return nativeCall('player.showTranslateLyric', [String(mode || 'none')]); },
      setLock: function (on) { return nativeCall('player.setLock', [!!on]); },
      setStatus: function (status) {
        var map = { empty: 'player.setLRCEmpty', lyric: 'player.setMusicOnly', audio: 'player.setLRCDJ' };
        var cmd = map[status];
        return cmd ? nativeCall(cmd, []) : Promise.resolve(undefined);
      },
      renderPreview: function (font, imagePath) {
        return new Promise(function (resolve) {
          var off = subscribe('RenderLRCImageResult', 'player', function (payload) { off(); resolve(payload); });
          nativeCall('player.renderLRCImage', [font, imagePath]).then(function (r) { if (r === undefined) { setTimeout(function () { off(); resolve(null); }, 1500); } });
        });
      },
      onAction: function (cb) { return subscribe('desktoplyricaction', 'player', cb); },
      onMousewheel: function (cb) { return subscribe('desktopmousewheel', 'player', cb); },
      onFontSize: function (cb) { return subscribe('FontSize', 'player', cb); }
    };

    bt.host = {
      helperStatus: function () { return hostGet('/api/helper/status'); },
      rpc: function (method, params) { return hostPost('/api/helper/rpc', { method: method, params: params || {} }); },
      capabilities: function () { return bt.host.rpc('capabilities'); },
      net: {
        fetch: function (url, opts) {
          return hostPost('/api/net/fetch', Object.assign({}, opts || {}, { url: url }));
        }
      },
      secrets: {
        get: function (key) { return hostPost('/api/secrets/get', { key: key }).then(function (r) { return r && r.value; }); },
        set: function (key, value) { return hostPost('/api/secrets/set', { key: key, value: value }); },
        remove: function (key) { return hostPost('/api/secrets/remove', { key: key }); },
        list: function (prefix) { return hostGet('/api/secrets/list?prefix=' + encodeURIComponent(prefix || '')).then(function (r) { return (r && r.keys) || []; }); }
      },
      overlay: {
        showText: function (text, opts) { return bt.host.rpc('overlay.create', Object.assign({ text: String(text == null ? '' : text) }, opts || {})); },
        update: function (text, opts) { return bt.host.rpc('overlay.update', Object.assign({ text: String(text == null ? '' : text) }, opts || {})); },
        hide: function () { return bt.host.rpc('overlay.hide'); },
        close: function () { return bt.host.rpc('overlay.close'); },
        setClickThrough: function (enabled) { return bt.host.rpc('overlay.setClickThrough', { enabled: !!enabled }); }
      }
    };
    bt.env = makeNcmPluginEnv();
    bt.reload = function () { location.reload(); };
    return bt;
  }

export function installBetterncm() {
    if (window.betterncm) {
      try { window.betterncm.env = makeNcmPluginEnv(); } catch (e) {}
      return window.betterncm;
    }
    var bt = makeBetterncm();
    window.betterncm = bt;
    // 兼容旧插件：客户端初始化早期可能还没有全局 APP_CONF，补一个基础版本对象
    if (!window.APP_CONF) {
      try {
        var ver = clientVersion() || '3.0.0';
        window.APP_CONF = { appver: ver, version: ver, buildver: String(ver).split('.').slice(-1)[0] || '' };
      } catch (e) {}
    }
    try {
      window.BETTERNCM_FILES_PATH = state.hostUrl + '/local/';
      window.BETTERNCM_API_PATH = state.hostUrl + '/api';
      window.BETTERNCM_API_KEY = state.token;
      window.BETTERNCM_API_PORT = Number((new URL(state.hostUrl)).port) || 0;
    } catch (e) {}
    window.dom = window.dom || makeDom();
    window.betterncmFetch = function (url, opts) {
      opts = opts || {};
      opts.headers = Object.assign({}, opts.headers || {}, { 'x-extrancm-token': state.token });
      return fetch(state.hostUrl + url, opts);
    };
    return bt;
  }

var nativeWatchTimers = {};

export function installNative() {
    if (window.betterncm_native) return;
    window.betterncm_native = {
      fs: {
        readFileText: function (p) { return syncNative('/api/fs/readFileText', { path: p }); },
        readFileTextAsync: function (p, callback) {
          hostPost('/api/fs/readFileText', { path: p }).then(function (v) { try { callback(v); } catch (e) {} }).catch(function () { try { callback(undefined); } catch (e) {} });
        },
        readDir: function (p) { return syncNative('/api/fs/readDir', { path: p }); },
        watchDirectory: function (p, callback) {
          var key = String(p || '');
          if (!key || nativeWatchTimers[key]) return;
          var last = null;
          function tick() {
            hostPost('/api/fs/watchSnapshot', { path: p }).then(function (entries) {
              var next = {};
              (entries || []).forEach(function (e) { next[e.name] = e; });
              try {
                if (last) {
                  Object.keys(next).forEach(function (name) {
                    var a = last[name], b = next[name];
                    if (!a || a.mtimeMs !== b.mtimeMs || a.size !== b.size) callback(String(p), name);
                  });
                  Object.keys(last).forEach(function (name) { if (!next[name]) callback(String(p), name); });
                }
              } catch (e2) {}
              last = next;
            }).catch(function () {});
          }
          nativeWatchTimers[key] = setInterval(tick, 600);
          tick();
        },
        unzip: function (p, dest) { return syncNative('/api/fs/unzip', { zip: p, dest: dest }); },
        rename: function (p, dest) { return syncNative('/api/fs/rename', { path: p, dest: dest }); },
        writeFileText: function (p, text) { return syncNative('/api/fs/writeFileText', { path: p, content: text }); },
        remove: function (p) { return syncNative('/api/fs/remove', { path: p }); },
        exists: function (p) { return syncNative('/api/fs/exists', { path: p }); }
      },
      app: {
        version: function () { return RUNTIME_VERSION; },
        datapath: function () { return window.betterncm_native.app.__datapath || ''; },
        ncmpath: function () { return window.betterncm_native.app.__ncmpath || ''; },
        reloadIgnoreCache: function () { location.reload(); return true; },
        restart: function () {
          try { hostPost('/api/client/start', {}).catch(function () {}); } catch (e) {}
          return true;
        },
        crash: function () { return false; }
      }
    };
    hostGet('/api/app/info').then(function (j) {
      window.betterncm_native.app.__datapath = j.info.dataPath;
      window.betterncm_native.app.__ncmpath = ncmInstallDir(j.info.ncmPath);
    }).catch(function () {});
  }

function ncmInstallDir(value) {
  var s = String(value || '').replace(/[\\/]+$/, '');
  if (!s) return '';
  return s.replace(/[\\/][^\\/]+$/, '');
}

export function waitForReact(timeoutMs) {
    return new Promise(function (resolve) {
      var start = Date.now();
      var timer = setInterval(function () {
        try {
          if (window.React) {
            window.h = window.React.createElement;
            window.f = window.React.Fragment;
            clearInterval(timer);
            resolve(true);
            return;
          }
        } catch (e) {}
        if (Date.now() - start > timeoutMs) { clearInterval(timer); resolve(false); }
      }, 100);
    });
  }
