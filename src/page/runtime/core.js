// 页面运行时 - 共享状态与基础工具
const CFG = window.__EXTRANCM_CONFIG__ || {};
// 构建时由 scripts/build.mjs 注入 package.json 版本，保证 getBetterNCMVersion()/runtime 与框架版本一致。
export const RUNTIME_VERSION = (typeof __EXTRANCM_RUNTIME_VERSION__ !== 'undefined' ? __EXTRANCM_RUNTIME_VERSION__ : '0.0.0');

function createState() {
  return {
    runtimeVersion: RUNTIME_VERSION,
    hostUrl: CFG.hostUrl || '',
    token: CFG.token || '',
    bootId: CFG.bootId || '',
    mounted: false,
    mountedOnce: false,
    clientVersion: null,
    lastError: null
  };
}

const existing = window.__EXTRANCM__;
export const state = existing && existing.mountedOnce ? existing : createState();
if (!existing || !existing.mountedOnce) window.__EXTRANCM__ = state;

export const pluginStatus = {};
export const loadedPlugins = window.loadedPlugins || (window.loadedPlugins = {});
export const runtimeFlags = { pluginsLoading: false };
export const hooks = { onPluginsLoaded: null };

export function log() {
    var args = Array.prototype.slice.call(arguments);
    args.unshift('[ncm-ui]');
    try { console.log.apply(console, args); } catch (e) {}
  }

export function apiGet(path) {
    if (!state.hostUrl) return Promise.reject(new Error('no host'));
    return fetch(state.hostUrl + path, { headers: { 'x-extrancm-token': state.token } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

export function clientVersion() {
    try { if (window.APP_CONF && window.APP_CONF.appver) return String(window.APP_CONF.appver); } catch (e) {}
    var m = String(navigator.userAgent || '').match(/NeteaseMusicDesktop\/([0-9.]+)/);
    return m ? m[1] : null;
  }


export function hostGet(path) { return apiGet(path); }

export function hostPost(path, body) {
    return fetch(state.hostUrl + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-extrancm-token': state.token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || 'host error');
      return j.result;
    });
  }

export function hostPostBinary(path, body, capability) {
    var headers = { 'content-type': 'application/octet-stream', 'x-extrancm-token': state.token };
    if (capability) headers['x-extrancm-capability'] = String(capability);
    return fetch(state.hostUrl + path, {
      method: 'POST',
      headers: headers,
      body: body
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || 'host error');
      return j.result;
    });
  }

export function hostPostCap(path, body, capability) {
    return fetch(state.hostUrl + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-extrancm-token': state.token, 'x-extrancm-capability': String(capability || '') },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || 'host error');
      return j.result;
    });
  }

export function syncNative(path, body) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', state.hostUrl + path, false);
      xhr.setRequestHeader('content-type', 'application/json');
      xhr.setRequestHeader('x-extrancm-token', state.token);
      xhr.send(JSON.stringify(body || {}));
      var j = JSON.parse(xhr.responseText || '{}');
      return j.ok ? j.result : undefined;
    } catch (e) {
      return undefined;
    }
  }

