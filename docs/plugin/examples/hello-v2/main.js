// 最小 v2 插件：读取 config.schema、热更新、清理 DOM
plugin.onLoad(function (ctx) {
  var el = document.createElement('div');
  el.id = 'ncm-hello-v2';
  el.style.cssText = 'position:fixed;left:12px;bottom:12px;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.62);color:#fff;font:12px sans-serif;pointer-events:none;';
  (document.body || document.documentElement).appendChild(el);
  function apply(cfg) {
    cfg = cfg || {};
    el.style.display = cfg.enabled === false ? 'none' : 'block';
    el.textContent = String(cfg.message || 'Hello ExtraNCM');
  }
  apply(ctx.config || {});
  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });
  ctx.dispose(function () { if (el.parentNode) el.parentNode.removeChild(el); });
});
