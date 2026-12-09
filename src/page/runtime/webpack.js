// 页面运行时 - webpack 探测与 findApiFunction

export function captureRequire() {
    if (window.__NCM_REQUIRE__) return true;
    try {
      var wj = window.webpackJsonp;
      if (!wj || typeof wj.push !== 'function' || !Array.isArray(wj)) return false;
      var fake = 900000000 + Math.floor(Math.random() * 1000000);
      var mods = {};
      mods[fake] = function (module, exports, require) { window.__NCM_REQUIRE__ = require; };
      wj.push([[fake], mods, [[fake]]]);
      return !!window.__NCM_REQUIRE__;
    } catch (e) {
      return false;
    }
  }

export function tryCaptureRequireAsync() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (window.__NCM_REQUIRE__ || tries > 8) { clearInterval(timer); return; }
      captureRequire();
    }, 400);
  }

export function findApiFunctionImpl(nameOrFinder) {
    var deadline = Date.now() + 40;
    var checked = 0;
    var found = null;
    function overLimit() { return checked > 2500 || Date.now() > deadline; }
    function testFn(fn, container) {
      if (typeof fn !== 'function') return false;
      checked++;
      if (overLimit()) return false;
      if (typeof nameOrFinder === 'string') {
        var nm = '';
        try { nm = fn.name || ''; } catch (e) {}
        if (nm === nameOrFinder) { found = [fn, container]; return true; }
        return false;
      }
      try { if (nameOrFinder(fn)) { found = [fn, container]; return true; } } catch (e) {}
      return false;
    }
    function scanOneLevel(obj, cap) {
      if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return;
      var keys;
      try { keys = Object.keys(obj); } catch (e) { return; }
      if (keys.length > cap) keys = keys.slice(0, cap);
      for (var i = 0; i < keys.length; i++) {
        if (found || overLimit()) return;
        var k = keys[i];
        if (k === 'betterncm' || k === 'betterncm_native') continue;
        var v;
        try { v = obj[k]; } catch (e) { continue; }
        if (typeof v !== 'function') continue;
        if (typeof nameOrFinder === 'string' && k === nameOrFinder) { found = [v, obj]; return; }
        if (testFn(v, obj)) return;
      }
    }
    scanOneLevel(window, 2000);
    var req = window.__NCM_REQUIRE__;
    if (!found && req && req.c) {
      var ids;
      try { ids = Object.keys(req.c); } catch (e) { ids = []; }
      for (var j = 0; j < ids.length; j++) {
        if (found || overLimit()) break;
        var mod = null;
        try { mod = req.c[ids[j]]; } catch (e) { continue; }
        if (!mod) continue;
        var exp = null;
        try { exp = mod.exports; } catch (e) { continue; }
        if (typeof exp === 'function') { testFn(exp, mod); continue; }
        if (exp && typeof exp === 'object') scanOneLevel(exp, 80);
      }
    }
    return found;
  }

