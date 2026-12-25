// v2 config.schema 全控件示例：读取配置、onConfigChange 热更新、清理 DOM。
plugin.onLoad(function (ctx) {
  var el = document.createElement('div');
  el.id = 'extrancm-schema-showcase';
  el.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483000;padding:7px 12px;border:1px solid #7c9cff;border-radius:6px;background:rgba(23,24,27,.86);color:#e8e8ea;font:12px/1.4 system-ui,sans-serif;pointer-events:none;';
  (document.body || document.documentElement).appendChild(el);

  function apply(cfg) {
    cfg = cfg || {};
    el.style.display = cfg.enabled === false ? 'none' : 'block';
    el.style.borderColor = cfg.accent || '#7c9cff';
    el.style.fontFamily = cfg.fontFamily || '';
    var opacity = Number(cfg.opacity);
    el.style.opacity = Number.isFinite(opacity) ? String(Math.max(0.2, opacity / 100)) : '1';
    var extra = cfg.showExtraDetail ? String(cfg.extraDetail || '').trim() : '';
    el.textContent = 'Schema Showcase · ' + String(cfg.mode === 'off' ? '已关闭' : (cfg.mode || 'auto')) + ' · ' + String(cfg.label || '未命名') + (extra ? ' · ' + extra : '');
    el.title = [cfg.startDate ? '开始日期 ' + cfg.startDate : '', cfg.notes || ''].filter(Boolean).join(' · ');
  }

  function refreshSecret() {
    if (!ctx.secrets || typeof ctx.secrets.get !== 'function') return;
    ctx.secrets.get('apiToken').then(function (value) {
      el.dataset.secret = value ? 'set' : 'unset';
      el.textContent = el.textContent.replace(/ · 🔑$/, '') + (value ? ' · 🔑' : '');
    }).catch(function () {});
  }

  apply(ctx.config || {});
  refreshSecret();
  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); refreshSecret(); });
  ctx.dispose(function () { if (el.parentNode) el.parentNode.removeChild(el); });
});
