// v2 兼容桥守卫：v2 是 v1 的扩展，安全/通用的 v1 能力仍可直接使用；
// 高风险、或已有 v2 托管替代的 v1 能力，对 v2 词法作用域内的兼容桥默认拦截或首次调用提醒。
// 约束范围：仅 v2 插件通过参数拿到的 betterncm / betterncm_native / betterncmFetch / require；
// 直接访问 window.betterncm、window.__EXTRANCM_CONFIG__、DOM 等仍可绕过（共享页面上下文不是沙箱），
// 由安装信任、来源审查与静态检查兜底。v1 插件完全不走这里，行为不变。
// 提醒只输出到插件开发者控制台（ctx.logger.warn / console.warn），不进入用户界面。

export const V2_COMPAT_BLOCKED = {
  'betterncm.app.exec': 'v2 不提供任意命令执行；请使用 ctx.process.spawn + manifest binaries（未声明二进制会被校验拒绝），确需 v1 行为请使用 manifest_version 1',
  'betterncm.app.openFileDialog': 'v2 请使用 ctx.fs.pickFile（系统选择框 + 复制到 plugin-data），不要直接拿用户任意路径',
  'betterncm.fs': 'v2 不开放旧版任意路径文件 API；请使用 ctx.fs（plugin-data/<slug>）、ctx.fs.pickFile 或 ctx.assets.url',
  'betterncm.host': 'v2 不开放原始 host 通道（会绕过托管权限检查）；请使用 ctx.http.fetch、ctx.secrets、ctx.host.overlay 等',
  'betterncm.plugin': 'v2 不提供直接读取其他插件上下文；请使用 ctx.library / libraries 与事件',
  'betterncm_native.fs': 'v2 不开放旧版同步文件桥；请使用 ctx.fs（plugin-data/<slug>）',
  'betterncmFetch': 'v2 不开放带 host token 的原始 fetch；请使用 ctx.http.fetch、ctx.assets.url 或 ctx.fs'
};

export const V2_COMPAT_WARNED = {
  'betterncm.app.readConfig': 'v2 请使用 ctx.config / ctx.storage；旧全局配置键仅作兼容',
  'betterncm.app.writeConfig': 'v2 请使用 ctx.saveConfig / ctx.storage；旧全局配置键仅作兼容',
  'betterncm.app.restart': '重启客户端建议由管理器/用户操作；插件请谨慎调用',
  'betterncm.app.reloadPlugins': '整页重载会中断当前页面；建议由用户显式触发',
  'betterncm.app.takeBackgroundScreenshot': '后台截图属于敏感能力；请确认用户知情并自行清理',
  'betterncm.ncm.dispatch': '低层 store dispatch 不保证跨版本；请优先 ctx.ncm / ctx.events',
  'betterncm.ncm.call': '原始原生 channel.call 不受 v2 托管封装；请确认必要性',
  'betterncm.ncm.findApiFunction': '内部模块探测不保证跨版本；请优先正式 ctx API',
  'betterncm.ncm.searchApiFunction': '内部模块探测不保证跨版本；请优先正式 ctx API',
  'betterncm.ncm.findNativeFunction': '内部函数探测不保证跨版本；请优先正式 ctx API',
  'betterncm.ncm.searchForData': '内部数据探测不保证跨版本；请优先正式 ctx API',
  'betterncm_native.app.restart': '重启客户端建议由管理器/用户操作；插件请谨慎调用',
  'betterncm_native.app.reloadIgnoreCache': '整页重载会中断当前页面；建议由用户显式触发'
};

const BLOCKED_APP_METHODS = { exec: true, openFileDialog: true };

function has(obj, key) { return !!obj && Object.prototype.hasOwnProperty.call(obj, key); }

export function createV2CompatGuard(options) {
  var opts = options || {};
  var rawRoot = opts.rawBetterncm || {};
  var rawNative = opts.rawNative || {};
  var logger = opts.logger || null;
  var warnHook = typeof opts.warn === 'function' ? opts.warn : null;
  var warned = {};

  function reportWarn(key, reason) {
    if (warned[key]) return;
    warned[key] = true;
    var message = '[v2-compat] 调用了 ' + key + '：' + reason + '（仅首次提醒，后续同类调用不再提示）';
    if (warnHook) { try { warnHook(key, reason, message); return; } catch (e) {} }
    if (logger && typeof logger.warn === 'function') { try { logger.warn(message); return; } catch (e) {} }
    try { console.warn(message); } catch (e) {}
  }

  function blockedError(key, reason) {
    var err = new Error('[v2-compat] 已拦截 ' + key + '：' + reason);
    err.code = 'EXTRANCM_V2_COMPAT_BLOCKED';
    err.capability = key;
    return err;
  }

  function blockedCall(key, reason) {
    return function () { throw blockedError(key, reason); };
  }

  // 整段命名空间被拦截：支持任意深度的属性读取与调用，错误里保留完整路径。
  function blockedProxy(baseKey, reason, path) {
    var at = path || baseKey;
    function denied() { throw blockedError(at, reason); }
    return new Proxy(denied, {
      get: function (target, prop) {
        if (prop === 'then') return undefined;
        if (prop === 'toString' || prop === 'valueOf') return function () { return '[blocked ' + at + ']'; };
        if (typeof prop === 'symbol') return Reflect.get(target, prop);
        if (prop === 'prototype' || prop === 'length' || prop === 'name') return Reflect.get(target, prop);
        return blockedProxy(baseKey, reason, at + '.' + String(prop));
      },
      apply: denied,
      construct: denied
    });
  }

  function wrapWarn(target, prop, key, reason) {
    var rawFn = target[prop];
    if (typeof rawFn !== 'function') return rawFn;
    return function () {
      reportWarn(key, reason);
      return rawFn.apply(target, arguments);
    };
  }

  function guardApp(rawApp) {
    if (!rawApp || typeof rawApp !== 'object') return rawApp;
    var cache = {};
    return new Proxy(rawApp, {
      get: function (target, prop) {
        if (typeof prop !== 'string') return Reflect.get(target, prop, target);
        if (has(cache, prop)) return cache[prop];
        var key = 'betterncm.app.' + prop;
        if (has(BLOCKED_APP_METHODS, prop)) { cache[prop] = blockedCall(key, V2_COMPAT_BLOCKED[key] || '该 v1 能力不对 v2 开放'); return cache[prop]; }
        if (has(V2_COMPAT_WARNED, key) && typeof target[prop] === 'function') { cache[prop] = wrapWarn(target, prop, key, V2_COMPAT_WARNED[key]); return cache[prop]; }
        var value = target[prop];
        if (typeof value === 'function') { cache[prop] = value.bind(target); return cache[prop]; }
        return value;
      }
    });
  }

  function guardNcm(rawNcm) {
    if (!rawNcm || typeof rawNcm !== 'object') return rawNcm;
    var cache = {};
    return new Proxy(rawNcm, {
      get: function (target, prop) {
        if (typeof prop !== 'string') return Reflect.get(target, prop, target);
        if (has(cache, prop)) return cache[prop];
        var key = 'betterncm.ncm.' + prop;
        if (has(V2_COMPAT_WARNED, key) && typeof target[prop] === 'function') { cache[prop] = wrapWarn(target, prop, key, V2_COMPAT_WARNED[key]); return cache[prop]; }
        var value = target[prop];
        if (typeof value === 'function') { cache[prop] = value.bind(target); return cache[prop]; }
        return value;
      }
    });
  }

  function guardNativeApp(rawApp) {
    if (!rawApp || typeof rawApp !== 'object') return rawApp;
    var cache = {};
    return new Proxy(rawApp, {
      get: function (target, prop) {
        if (typeof prop !== 'string') return Reflect.get(target, prop, target);
        if (has(cache, prop)) return cache[prop];
        var key = 'betterncm_native.app.' + prop;
        if (has(V2_COMPAT_WARNED, key) && typeof target[prop] === 'function') { cache[prop] = wrapWarn(target, prop, key, V2_COMPAT_WARNED[key]); return cache[prop]; }
        var value = target[prop];
        if (typeof value === 'function') { cache[prop] = value.bind(target); return cache[prop]; }
        return value;
      }
    });
  }

  function guardNative(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    var cache = {};
    return new Proxy(raw, {
      get: function (target, prop) {
        if (typeof prop !== 'string') return Reflect.get(target, prop, target);
        if (has(cache, prop)) return cache[prop];
        if (prop === 'fs') { cache[prop] = blockedProxy('betterncm_native.fs', V2_COMPAT_BLOCKED['betterncm_native.fs']); return cache[prop]; }
        if (prop === 'app') { cache[prop] = guardNativeApp(target.app); return cache[prop]; }
        var value = target[prop];
        if (typeof value === 'function') { cache[prop] = value.bind(target); return cache[prop]; }
        return value;
      }
    });
  }

  function guardRoot(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    var cache = {};
    return new Proxy(raw, {
      get: function (target, prop) {
        if (typeof prop !== 'string') return Reflect.get(target, prop, target);
        if (has(cache, prop)) return cache[prop];
        if (prop === 'app') { cache[prop] = guardApp(target.app); return cache[prop]; }
        if (prop === 'ncm') { cache[prop] = guardNcm(target.ncm); return cache[prop]; }
        if (prop === 'fs') { cache[prop] = blockedProxy('betterncm.fs', V2_COMPAT_BLOCKED['betterncm.fs']); return cache[prop]; }
        if (prop === 'host') { cache[prop] = blockedProxy('betterncm.host', V2_COMPAT_BLOCKED['betterncm.host']); return cache[prop]; }
        if (prop === 'plugin') { cache[prop] = blockedProxy('betterncm.plugin', V2_COMPAT_BLOCKED['betterncm.plugin']); return cache[prop]; }
        var value = target[prop];
        if (typeof value === 'function') { cache[prop] = value.bind(target); return cache[prop]; }
        return value;
      }
    });
  }

  return {
    betterncm: guardRoot(rawRoot),
    betterncm_native: guardNative(rawNative),
    betterncmFetch: blockedCall('betterncmFetch', V2_COMPAT_BLOCKED['betterncmFetch']),
    /** 仅供诊断/测试：已提醒过的 v1 能力。 */
    warnedKeys: function () { return Object.keys(warned); }
  };
}
