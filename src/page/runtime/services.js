// 页面运行时 - 客户端托管服务（托盘 / 全局热键 / 系统通知 / 打开管理器）
import { state, log } from './core.js';

function cmder() {
  return (typeof window !== 'undefined' && window.legacyNativeCmder) || null;
}

function callNative(name, args, timeoutMs) {
  return new Promise(function (resolve) {
    var c = cmder();
    if (!c) { resolve({ ok: false, error: 'legacyNativeCmder 不可用' }); return; }
    var done = false;
    var timer = setTimeout(function () { if (done) return; done = true; resolve({ ok: false, timeout: true }); }, timeoutMs || 2500);
    try {
      c.call.apply(c, [name].concat(args || [], [function (v) {
        if (done) return; done = true; clearTimeout(timer); resolve({ ok: true, value: v });
      }]));
    } catch (e) {
      if (done) return; done = true; clearTimeout(timer); resolve({ ok: false, error: String(e) });
    }
  });
}

function subscribe(event, namespace, fn) {
  var c = cmder();
  if (!c) return function () {};
  try { c.appendRegisterCall(event, namespace, fn); } catch (e) { return function () {}; }
  return function () { try { c.removeRegisterCall(event, namespace, fn); } catch (e) {} };
}

export function createServices() {
  var svc = {};
  svc.available = !!cmder();

  svc.openManager = function () {
    return fetch(state.hostUrl + '/api/manager/open', {
      method: 'POST',
      headers: { 'x-extrancm-token': state.token }
    }).then(function (r) { return r.json(); });
  };

  svc.notificationState = function () { return callNative('os.queryUserNotificationState', []); };

  svc.notify = function (opts) {
    var c = cmder();
    if (!c) return Promise.resolve({ ok: false, error: 'legacyNativeCmder 不可用' });
    var payload = Object.assign({ title: 'NCM Core', text: '', icon: 'path', hasSound: false, delayTime: 2500 }, opts || {});
    try { c.call('trayicon.popBalloon', payload); return Promise.resolve({ ok: true }); }
    catch (e) { return Promise.resolve({ ok: false, error: String(e) }); }
  };

  svc.tray = {
    getState: function () {
      return Promise.all([
        callNative('trayicon.wasInstall', []),
        callNative('trayicon.getIcon', []),
        callNative('trayicon.getToolTip', [])
      ]).then(function (r) {
        return { installed: r[0].value === true, icon: r[1].value, tooltip: r[2].value };
      });
    },
    setToolTip: function (text) { return callNative('trayicon.setToolTip', [String(text)]); },
    onClick: function (fn) { return subscribe('click', 'trayicon', fn); },
    onRightClick: function (fn) { return subscribe('rightclick', 'trayicon', fn); }
  };

  svc.hotkey = {
    register: function (opts) {
      var c = cmder();
      if (!c) return Promise.resolve({ ok: false, error: 'legacyNativeCmder 不可用' });
      var name = String(opts.name || '');
      var keyCodes = (opts.keyCodes || []).map(String);
      var isGlobal = opts.isGlobal !== false;
      var id = 'ncm_' + Math.random().toString(36).slice(2);
      return new Promise(function (resolve) {
        var done = false;
        function finish(result) {
          if (done) return; done = true;
          try { c.removeRegisterCall('RegisterHotkeyResult', 'winhelper', onResult); } catch (e) {}
          resolve(result);
        }
        function onResult(n, g, code, extra) {
          if (extra && extra.id && extra.id !== id) return;
          finish({ ok: true, name: n, isGlobal: g, code: code });
        }
        try {
          c.appendRegisterCall('RegisterHotkeyResult', 'winhelper', onResult);
          c.call('winhelper.registerHotkey', name, keyCodes, isGlobal, { id: id });
        } catch (e) { finish({ ok: false, error: String(e) }); }
        setTimeout(function () { finish({ ok: false, timeout: true }); }, 3000);
      });
    },
    unregister: function (name, isGlobal) {
      return callNative('winhelper.unregisterHotkey', [String(name), isGlobal !== false, { id: 'ncm_unreg' }]);
    },
    onPress: function (fn) {
      return subscribe('Hotkey', 'winhelper', function (name, isGlobal) { fn({ name: name, isGlobal: isGlobal }); });
    }
  };

  return svc;
}
