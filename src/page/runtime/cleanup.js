// 插件资源追踪与清理：监听器/定时器/原生事件订阅/head 节点
export function createCleanupTracker(slug) {
  var timers = [];
  var intervals = [];
  var listeners = [];
  var nativeSubs = [];
  var nodes = new Set();
  var observer = null;
  var active = false;
  var saved = {};

  function begin() {
    if (active) return;
    active = true;
    try {
      saved.setTimeout = window.setTimeout;
      saved.setInterval = window.setInterval;
      saved.clearTimeout = window.clearTimeout;
      saved.clearInterval = window.clearInterval;
      window.setTimeout = function (fn, ms) {
        var id = saved.setTimeout.apply(window, arguments);
        try { timers.push(id); } catch (e) {}
        return id;
      };
      window.setInterval = function (fn, ms) {
        var id = saved.setInterval.apply(window, arguments);
        try { intervals.push(id); } catch (e) {}
        return id;
      };
    } catch (e) {}
    try {
      var proto = window.EventTarget && window.EventTarget.prototype;
      if (proto && proto.addEventListener && !saved.addEventListener) {
        saved.addEventListener = proto.addEventListener;
        proto.addEventListener = function (type, fn, opts) {
          try { listeners.push([this, type, fn, opts]); } catch (e) {}
          return saved.addEventListener.call(this, type, fn, opts);
        };
      }
    } catch (e) {}
    try {
      var c = window.legacyNativeCmder;
      if (c && typeof c.appendRegisterCall === 'function' && !saved.appendRegisterCall) {
        saved.appendRegisterCall = c.appendRegisterCall;
        c.appendRegisterCall = function (ev, ns, cb) {
          var r = saved.appendRegisterCall.apply(c, arguments);
          try { nativeSubs.push([ev, ns, cb]); } catch (e) {}
          return r;
        };
      }
    } catch (e) {}
    try {
      if (window.MutationObserver) {
        observer = new MutationObserver(function (ms) {
          ms.forEach(function (m) {
            for (var i = 0; i < m.addedNodes.length; i++) {
              var n = m.addedNodes[i];
              if (n && n.nodeType === 1 && nodes.size < 500) nodes.add(n);
            }
          });
        });
        observer.observe(document.head || document.documentElement, { childList: true, subtree: true });
      }
    } catch (e) { observer = null; }
  }

  function end() {
    if (!active) return;
    active = false;
    try { if (saved.setTimeout) window.setTimeout = saved.setTimeout; } catch (e) {}
    try { if (saved.setInterval) window.setInterval = saved.setInterval; } catch (e) {}
    try { if (saved.clearTimeout) window.clearTimeout = saved.clearTimeout; } catch (e) {}
    try { if (saved.clearInterval) window.clearInterval = saved.clearInterval; } catch (e) {}
    try {
      var proto = window.EventTarget && window.EventTarget.prototype;
      if (proto && saved.addEventListener) proto.addEventListener = saved.addEventListener;
    } catch (e) {}
    try {
      var c = window.legacyNativeCmder;
      if (c && saved.appendRegisterCall) c.appendRegisterCall = saved.appendRegisterCall;
    } catch (e) {}
  }

  function run() {
    try { if (observer) observer.disconnect(); } catch (e) {}
    observer = null;
    timers.forEach(function (id) { try { saved.clearTimeout(id); } catch (e) {} });
    intervals.forEach(function (id) { try { saved.clearInterval(id); } catch (e) {} });
    listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} });
    nativeSubs.forEach(function (n) { try { window.legacyNativeCmder.removeRegisterCall(n[0], n[1], n[2]); } catch (e) {} });
    nodes.forEach(function (n) { try { if (n.parentNode) n.parentNode.removeChild(n); } catch (e) {} });
    timers.length = 0; intervals.length = 0; listeners.length = 0; nativeSubs.length = 0; nodes.clear();
  }

  return { begin: begin, end: end, run: run };
}
