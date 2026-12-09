// 管理器入口：在客户端页面内捕获快捷键（DOM keydown），然后调用 host 打开管理器。
// 注意：不再注册系统级全局热键——之前 Windows 热键会吞掉按键但事件无法送达页面，导致快捷键完全没反应。
import { state, log } from './core.js';

var HOTKEY_NAME = 'extrancm-manager';

function readHotkeyConfig() {
  return fetch(state.hostUrl + '/api/app/config', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-extrancm-token': state.token },
    body: JSON.stringify({ op: 'read', key: 'app.managerHotkey', def: 'Ctrl+Alt+Shift+M' })
  }).then(function (r) { return r.json(); }).then(function (j) { return j && j.ok ? (j.result || '') : ''; }).catch(function () { return ''; });
}

function openManager() {
  return fetch(state.hostUrl + '/api/manager/open', { method: 'POST', headers: { 'x-extrancm-token': state.token } })
    .then(function (r) { return r.json(); })
    .catch(function () { return { ok: false }; });
}

function parseAcceleratorInfo(acc) {
  var parts = String(acc || '').split('+').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
  if (!parts.length) return null;
  var key = parts.pop();
  return {
    ctrl: parts.indexOf('ctrl') >= 0 || parts.indexOf('control') >= 0,
    alt: parts.indexOf('alt') >= 0,
    shift: parts.indexOf('shift') >= 0,
    meta: parts.indexOf('meta') >= 0 || parts.indexOf('win') >= 0,
    key: key.toUpperCase()
  };
}

function installDomHotkey(acc, onMatch) {
  var info = parseAcceleratorInfo(acc);
  if (!info) return null;
  function handler(e) {
    try {
      var key = String(e.key || '').toUpperCase();
      if (key !== info.key) return;
      if (!!e.ctrlKey !== info.ctrl || !!e.altKey !== info.alt || !!e.shiftKey !== info.shift || !!e.metaKey !== info.meta) return;
      e.preventDefault(); e.stopPropagation();
      onMatch();
    } catch (err) {}
  }
  window.addEventListener('keydown', handler, true);
  return function () { try { window.removeEventListener('keydown', handler, true); } catch (e) {} };
}

export function setupManagerEntry() {
  var dbg = window.__NCM_HOTKEY__ = { name: HOTKEY_NAME, acc: null, mode: 'dom', presses: 0, registered: false };
  var services = window.betterncm && window.betterncm.services;
  var applied = null;
  var domOff = null;
  var poll = null;

  function clearNativeHotkey() {
    try { if (services && services.hotkey) services.hotkey.unregister(HOTKEY_NAME, true); } catch (e) {}
  }

  function apply(acc) {
    if (acc === applied) return;
    if (domOff) { try { domOff(); } catch (e) {} domOff = null; }
    clearNativeHotkey();
    domOff = installDomHotkey(acc, function () {
      dbg.presses++;
      try { console.log('[ncm-ui] hotkey captured, opening manager'); } catch (e) {}
      openManager();
    });
    if (!domOff) { log('管理器快捷键格式无效，已跳过:', acc); return; }
    applied = acc;
    dbg.acc = acc;
    dbg.registered = true;
    log('管理器快捷键已就绪（客户端内捕获）:', acc);
  }

  function refresh() {
    readHotkeyConfig().then(function (acc) {
      if (typeof acc === 'string' && acc.trim()) apply(acc.trim());
    });
  }

  // 立即生效默认值，然后再读取配置；同时清理旧版本可能残留的系统热键注册。
  apply('Ctrl+Alt+Shift+M');
  clearNativeHotkey();
  refresh();
  var clearCount = 0;
  poll = setInterval(function () {
    if (clearCount < 3) { clearCount++; clearNativeHotkey(); }
    refresh();
  }, 5000);
  return function () { if (poll) clearInterval(poll); if (domOff) { try { domOff(); } catch (e) {} } clearNativeHotkey(); };
}
