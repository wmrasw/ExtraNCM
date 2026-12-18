(function () {
  window.__OO_STARTUP_PROBE__ = (window.__OO_STARTUP_PROBE__ || 0) + 1;
  window.__OO_STARTUP_READYSTATE__ = document.readyState;
  window.__OO_WEBPACK_PUSH_LOG__ = [];
  window.__OO_WEBPACK_PUSH_URLS__ = [];
  window.__OO_WEBPACK_RUNTIME_PUSH_CAPTURED__ = false;
  window.__OO_HIJACK_RULE_APPLIED__ = 0;
  window.__OO_HIJACK_RULES_SELECTED__ = 0;
  window.__OO_HIJACK_RULE_STATS__ = {};
  window.__OO_HIJACK_RNP_HOOK_CALLS__ = 0;
  window.__OO_ON_PROCESS_LYRICS_CALLS__ = 0;
  window.onProcessLyrics = function (payload) { try { window.__OO_ON_PROCESS_LYRICS_CALLS__ = (window.__OO_ON_PROCESS_LYRICS_CALLS__ || 0) + 1; } catch (e) {} return payload; };
  window.rnpDispatchHook = function (action) { try { window.__OO_HIJACK_RNP_HOOK_CALLS__ = (window.__OO_HIJACK_RNP_HOOK_CALLS__ || 0) + 1; if (window.__OO_HIJACK_RNP_HOOK_FIRST__ === undefined) window.__OO_HIJACK_RNP_HOOK_FIRST__ = action && (action.type || action.name) || null; } catch (e) {} return action; };
  var HIJACK_RULES = __OO_HIJACK_RULES_JSON__;
  window.__OO_HIJACK_RULES_SELECTED__ = HIJACK_RULES.length;
  for (var rh = 0; rh < HIJACK_RULES.length; rh++) { var rhk = HIJACK_RULES[rh].key || HIJACK_RULES[rh].id || ('rule-' + rh); window.__OO_HIJACK_RULE_STATS__[rhk] = { urlSeen: false, fromMatched: 0, applied: 0, error: null }; }
  function currentUrl() {
    try { if (document.currentScript && document.currentScript.src) return String(document.currentScript.src); } catch (e) {}
    try { var st = String((new Error()).stack || ''); var ix = st.indexOf('orpheus://'); if (ix >= 0) { var tail = st.slice(ix).split('\n')[0].split(' ')[0].split(')')[0]; var parts = tail.split(':'); if (parts.length >= 4) tail = parts.slice(0, parts.length - 2).join(':'); return tail; } } catch (e) {}
    return '';
  }
  function rememberUrl(url) { try { if (url && window.__OO_WEBPACK_PUSH_URLS__.indexOf(url) < 0) window.__OO_WEBPACK_PUSH_URLS__.push(url); } catch (e) {} }
  try {
    var t = window.webpackJsonp = window.webpackJsonp || [];
    var nativePush = Array.prototype.push;
    function logArg(arg, url) {
      if (!Array.isArray(arg)) return;
      var mods = arg[1];
      window.__OO_WEBPACK_PUSH_LOG__.push({ ids: Array.isArray(arg[0]) ? arg[0].slice(0, 8) : arg[0], modCount: mods && typeof mods === 'object' ? Object.keys(mods).length : 0, url: String(url || '').slice(0, 300) });
    }
    function patchChunk(arg, url) {
      if (!Array.isArray(arg)) return;
      var mods = arg[1];
      if (!mods || typeof mods !== 'object') return;
      var keys = Object.keys(mods);
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j]; var orig = mods[k];
        if (typeof orig !== 'function' || orig.__ooWrapped) continue;
        var src = null;
        try { src = Function.prototype.toString.call(orig); } catch (eSrc) {}
        if (src) {
          for (var r = 0; r < HIJACK_RULES.length; r++) {
            var rule = HIJACK_RULES[r];
            if (rule.type !== 'replace' && rule.type !== 'regex') continue;
            var stt = window.__OO_HIJACK_RULE_STATS__[rule.key || rule.id || ('rule-' + r)];
            if (!stt) continue;
            if (rule.urlPrefix) { if (!url || url.indexOf(rule.urlPrefix) !== 0) continue; }
            stt.urlSeen = true;
            if (!rule.from) continue;
            var regexMatch = false;
            if (rule.type === 'regex') { try { regexMatch = new RegExp(rule.from).test(src); } catch (eRe) { stt.error = String(eRe && eRe.stack || eRe); continue; } } else { regexMatch = src.indexOf(rule.from) >= 0; }
            if (!regexMatch) continue;
            stt.fromMatched++;
            try {
              var patchedSrc = rule.type === 'regex' ? src.replace(new RegExp(rule.from, 'g'), rule.to || '') : src.split(rule.from).join(rule.to || '');
              if (patchedSrc === src) continue;
              var patchedFn = (new Function('return (' + patchedSrc + ')'))();
              orig = patchedFn; src = patchedSrc;
              stt.applied++;
              window.__OO_HIJACK_RULE_APPLIED__ = (window.__OO_HIJACK_RULE_APPLIED__ || 0) + 1;
              window.__OO_HIJACK_RULE_ID__ = rule.id || rule.key || null;
              window.__OO_HIJACK_RULE_KEY__ = rule.key || null;
              window.__OO_HIJACK_RULE_MODULE__ = k;
              window.__OO_HIJACK_RULE_DELTA__ = patchedSrc.length - src.length;
            } catch (eRule) { stt.error = String(eRule && eRule.stack || eRule); window.__OO_HIJACK_RULE_ERROR__ = stt.error; }
          }
        }
        var wrapped = (function (origFn, modId) { return function () { try { window.__OO_HIJACK_MODULE_PROBE__ = (window.__OO_HIJACK_MODULE_PROBE__ || 0) + 1; window.__OO_HIJACK_MODULE_LAST__ = modId; } catch (e) {} return origFn.apply(this, arguments); }; })(orig, k);
        wrapped.__ooWrapped = true;
        mods[k] = wrapped;
        window.__OO_HIJACK_MODULE_WRAPPED__ = (window.__OO_HIJACK_MODULE_WRAPPED__ || 0) + 1;
      }
    }
    function applyChunkActions(url) {
      if (!url) return;
      for (var ai = 0; ai < HIJACK_RULES.length; ai++) {
        var ar = HIJACK_RULES[ai];
        if (ar.type !== 'prepend' && ar.type !== 'append') continue;
        if (ar.urlPrefix && url.indexOf(ar.urlPrefix) !== 0) continue;
        var ast = window.__OO_HIJACK_RULE_STATS__[ar.key || ar.id || ('rule-' + ai)];
        if (!ast) continue;
        ast.urlSeen = true;
        if (ast.applied || ast.queued) continue;
        if (ar.type === 'prepend') {
          try { (0, eval)(ar.code || ''); ast.applied++; window.__OO_HIJACK_RULE_APPLIED__ = (window.__OO_HIJACK_RULE_APPLIED__ || 0) + 1; window.__OO_HIJACK_RULE_ID__ = ar.id || ar.key || null; window.__OO_HIJACK_RULE_KEY__ = ar.key || null; window.__OO_HIJACK_RULE_MODULE__ = null; window.__OO_HIJACK_RULE_DELTA__ = null; } catch (ePre) { ast.error = String(ePre && ePre.stack || ePre); window.__OO_HIJACK_RULE_ERROR__ = ast.error; }
        } else {
          ast.queued = true;
          (function (rule2, st2) {
            setTimeout(function () {
              try { (0, eval)(rule2.code || ''); st2.applied++; window.__OO_HIJACK_RULE_APPLIED__ = (window.__OO_HIJACK_RULE_APPLIED__ || 0) + 1; window.__OO_HIJACK_RULE_ID__ = rule2.id || rule2.key || null; window.__OO_HIJACK_RULE_KEY__ = rule2.key || null; window.__OO_HIJACK_RULE_MODULE__ = null; window.__OO_HIJACK_RULE_DELTA__ = null; } catch (eApp) { st2.error = String(eApp && eApp.stack || eApp); window.__OO_HIJACK_RULE_ERROR__ = st2.error; }
            }, 0);
          })(ar, ast);
        }
      }
    }
    var currentPush = function () { return nativePush.apply(t, arguments); };
    Object.defineProperty(t, 'push', {
      configurable: true,
      get: function () { return currentPush; },
      set: function (fn) {
        if (typeof fn !== 'function' || fn === currentPush) return;
        window.__OO_WEBPACK_RUNTIME_PUSH_CAPTURED__ = true;
        window.__OO_WEBPACK_PRE_RUNTIME_COUNT__ = t.length;
        try { var preUrl = currentUrl(); for (var q = 0; q < t.length; q++) patchChunk(t[q], preUrl); } catch (e) { window.__OO_WEBPACK_HOOK_ERR__ = String(e && e.stack || e); }
        var original = fn;
        currentPush = function () {
          var curl = currentUrl(); rememberUrl(curl);
          try { applyChunkActions(curl); } catch (eChunk) { window.__OO_WEBPACK_HOOK_ERR__ = String(eChunk && eChunk.stack || eChunk); }
          try { for (var i = 0; i < arguments.length; i++) { logArg(arguments[i], curl); patchChunk(arguments[i], curl); } } catch (e) { window.__OO_WEBPACK_HOOK_ERR__ = String(e && e.stack || e); }
          return original.apply(this, arguments);
        };
      }
    });
  } catch (e) { window.__OO_WEBPACK_HOOK_ERR__ = String(e && e.stack || e); }
})();