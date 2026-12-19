// 旧插件 onConfig 配置页：在客户端页面内以普通 DOM 浮层渲染（让插件自身 CSS 生效）
import { loadedPlugins, log, hostPost } from './core.js';

var hostEl = null;
var currentSlug = null;
var addedLightClass = false;

function close() {
  try { if (addedLightClass && document.body) document.body.classList.remove('ncm-light-theme'); } catch (e) {}
  addedLightClass = false;
  try { if (hostEl && hostEl.parentNode) hostEl.parentNode.removeChild(hostEl); } catch (e) {}
  hostEl = null;
  currentSlug = null;
  try { document.removeEventListener('keydown', onKey); } catch (e) {}
}

function onKey(e) { if (e && e.key === 'Escape') close(); }

function colorLuma(value) {
  try {
    var m = String(value || '').match(/rgba?\((\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?/);
    if (!m) return null;
    var a = m[4] == null ? 1 : Number(m[4]);
    if (!(a > 0)) return null;
    return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
  } catch (e) { return null; }
}
export function clientTheme() {
  var prefersDark = null;
  try { prefersDark = matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {}
  // 旧版 onConfig 样式通常跟随 prefers-color-scheme；面板也按同一偏好取色，
  // 不能只看网易云 body（系统深色 + 客户端浅色主题会白底白字）。
  if (prefersDark === true) return { bg: '#1b1c21', fg: '#e8e8ea', light: false };
  if (prefersDark === false) return { bg: '#f7f9fc', fg: '#283248', light: true };
  var bg = '#1b1c21';
  var fg = '#e8e8ea';
  var bodyBg = '';
  try {
    var bs = getComputedStyle(document.body);
    bodyBg = bs.backgroundColor || '';
    if (bs.color) fg = bs.color;
  } catch (e) {}
  var bgLuma = colorLuma(bodyBg);
  var fgLuma = colorLuma(fg);
  var light = false;
  if (bgLuma != null) {
    // 不透明背景：按背景亮度判断。
    bg = bodyBg;
    light = bgLuma > 150;
  } else if (fgLuma != null) {
    // 玻璃/透明背景：正文是深色说明是浅色主题，反之是深色主题。
    light = fgLuma < 120;
    bg = light ? '#f7f9fc' : '#1b1c21';
  }
  if (light && fgLuma != null && fgLuma < 20) fg = '#283248';
  if (!light && fgLuma != null && fgLuma > 220) fg = '#e8e8ea';
  return { bg: bg, fg: fg, light: light };
}

function ensureHost() {
  if (hostEl) return hostEl;
  hostEl = document.createElement('div');
  hostEl.id = '__ncm_core_config_page__';
  hostEl.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;';

  var theme = clientTheme();
  hostEl.style.colorScheme = theme.light ? 'light' : 'dark';
  try {
    if (theme.light && document.body && !document.body.classList.contains('ncm-light-theme')) {
      document.body.classList.add('ncm-light-theme');
      addedLightClass = true;
    }
  } catch (e) {}
  var panel = document.createElement('div');
  panel.style.cssText = 'width:640px;max-width:calc(100vw - 60px);max-height:calc(100vh - 90px);display:flex;flex-direction:column;background:' + theme.bg + ';color:' + theme.fg + ';border:1px solid rgba(127,127,127,.28);border-radius:8px;box-shadow:0 12px 48px rgba(0,0,0,.5);font-family:"Microsoft YaHei UI",system-ui,sans-serif;';
  panel.style.colorScheme = theme.light ? 'light' : 'dark';

  var head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(127,127,127,.28);font-size:14px;font-weight:600;flex-shrink:0;';
  var title = document.createElement('span');
  title.textContent = '插件设置';
  var btn = document.createElement('button');
  btn.textContent = '×';
  btn.style.cssText = 'cursor:pointer;border:none;background:transparent;color:inherit;opacity:.65;font-size:20px;line-height:1;padding:0 4px;';
  btn.addEventListener('click', close);
  head.appendChild(title);
  head.appendChild(btn);

  var body = document.createElement('div');
  body.style.cssText = 'padding:16px;overflow:auto;font-size:13px;color:inherit;';

  panel.appendChild(head);
  panel.appendChild(body);
  hostEl.appendChild(panel);
  hostEl.__body = body;
  hostEl.__title = title;
  (document.body || document.documentElement).appendChild(hostEl);
  try { document.addEventListener('keydown', onKey); } catch (e) {}
  return hostEl;
}

function render(slug, ctx, content) {
  var host = ensureHost();
  currentSlug = slug;
  var name = (ctx.manifest && ctx.manifest.name) || slug;
  host.__title.textContent = name + ' · 设置';
  var body = host.__body;
  body.innerHTML = '';
  if (content && content.nodeType === 1) body.appendChild(content);
  else if (typeof content === 'string') { var d = document.createElement('div'); d.textContent = content; body.appendChild(d); }
  else { var e = document.createElement('div'); e.style.cssText = 'color:#9aa0a6;padding:24px 0;text-align:center;'; e.textContent = '该插件没有返回配置页面内容。'; body.appendChild(e); }
}

export function openPluginConfigPage(slug) {
  currentSlug = slug;
  try { hostPost('/api/client/focus', {}).catch(function () {}); } catch (e) {}
  var ctx = loadedPlugins[slug];
  if (!ctx) { log('插件未加载，无法打开设置:', slug); return false; }
  if (ctx.apiVersion === 2) {
    // v2 禁用旧版应用内配置页：即使收到 config-page 动作也拒绝渲染，避免旧 v1 配置契约回流。
    var v2Host = ensureHost();
    v2Host.__title.textContent = ((ctx.manifest && ctx.manifest.name) || slug) + ' · 设置';
    v2Host.__body.innerHTML = '';
    var v2Msg = document.createElement('div');
    v2Msg.style.cssText = 'color:#f59e0b;padding:24px 0;text-align:center;';
    v2Msg.textContent = '该插件为 v2，旧版应用内配置页（onConfig）已禁用；请使用 config.schema 或 config.page。';
    v2Host.__body.appendChild(v2Msg);
    log('已拒绝为 v2 插件打开旧版配置页:', slug);
    return false;
  }
  var hook = ctx.__hooks && ctx.__hooks.config;
  if (typeof hook !== 'function') {
    var host = ensureHost();
    host.__title.textContent = ((ctx.manifest && ctx.manifest.name) || slug) + ' · 设置';
    host.__body.innerHTML = '';
    var e = document.createElement('div');
    e.style.cssText = 'opacity:.65;padding:24px 0;text-align:center;';
    e.textContent = '该插件没有提供 onConfig 配置页。';
    host.__body.appendChild(e);
    return false;
  }
  try {
    var result = hook.call(ctx);
    if (result && typeof result.then === 'function') {
      result.then(function (content) { render(slug, ctx, content); }).catch(function (e) { log('onConfig 失败:', slug, e); });
    } else {
      render(slug, ctx, result);
    }
    return true;
  } catch (e) {
    log('onConfig 失败:', slug, e);
    return false;
  }
}

export function closePluginConfigPage(slug) {
  if (slug && currentSlug && slug !== currentSlug) return false;
  close();
  return true;
}
