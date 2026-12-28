import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SLUG_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const TEMPLATES = ['extension', 'theme', 'player', 'combo', 'page', 'pickfile', 'library'];

function lines(...items) { return items.join('\n'); }

const extensionMain = lines(
  "plugin.onLoad(async function (ctx) {",
  "  var el = document.createElement('div');",
  "  el.style.cssText = 'position:fixed;left:12px;bottom:12px;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff;font:12px sans-serif;pointer-events:none;';",
  "  (document.body || document.documentElement).appendChild(el);",
  "  function apply(cfg) {",
  "    cfg = cfg || {};",
  "    el.style.display = cfg.enabled === false ? 'none' : 'block';",
  "    el.textContent = String(cfg.message || 'Hello ExtraNCM');",
  "  }",
  "  apply(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });",
  "  ctx.dispose(function () { if (el.parentNode) el.parentNode.removeChild(el); });",
  "});",
  "",
  "plugin.onAllPluginsLoaded(function (ctx) { ctx.logger.info('all plugins loaded'); });",
  ""
);

const themeMain = lines(
  "// theme 模板：用 ctx.theme.registerStyle 托管样式、ctx.theme.onOwnerChange 管理主题根类；不注入自建 DOM，也不写超大 z-index。",
  "plugin.onLoad(function (ctx) {",
  "  if (!ctx.theme || typeof ctx.theme.registerStyle !== 'function') {",
  "    ctx.logger.error('theme: 当前运行时未提供 ctx.theme.registerStyle（需要 ExtraNCM 1.0+）');",
  "    return;",
  "  }",
  "  var DEFAULTS = { enabled: true, accent: '#6ea8fe', intensity: 0.18 };",
  "  var ROOT_CLASS = 'extrancm-template-theme-active';",
  "  var STYLE_ID = 'main';",
  "  var config = Object.assign({}, DEFAULTS, ctx.config || {});",
  "  var handle = null;",
  "  var ownerOff = null;",
  "  function sanitizeColor(value, fallback) {",
  "    var s = String(value == null ? '' : value).trim();",
  "    return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(s) ? s : fallback;",
  "  }",
  "  function rgba(hex, alpha) {",
  "    var h = sanitizeColor(hex, DEFAULTS.accent).slice(1);",
  "    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];",
  "    var n = parseInt(h, 16);",
  "    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';",
  "  }",
  "  function clamp(v, min, max) { var n = Number(v); return isFinite(n) ? Math.max(min, Math.min(max, n)) : min; }",
  "  function buildCss(cfg) {",
  "    var accent = sanitizeColor(cfg.accent, DEFAULTS.accent);",
  "    var intensity = cfg.enabled === false ? 0 : clamp(cfg.intensity, 0, 0.4);",
  "    return [",
  "      'html.' + ROOT_CLASS + '{--extrancm-template-accent:' + accent + ';}',",
  "      'html.' + ROOT_CLASS + ' body{background-color:#0c0e16 !important;background-image:radial-gradient(120% 90% at 20% 0%,' + rgba(accent, intensity) + ' 0%,rgba(12,14,22,0) 70%) !important;background-attachment:fixed !important;}'",
  "    ].join('\\n');",
  "  }",
  "  function syncOwner() {",
  "    var active = (typeof ctx.theme.isActive === 'function' ? !!ctx.theme.isActive() : true) && config.enabled !== false;",
  "    try { document.documentElement.classList.toggle(ROOT_CLASS, active); } catch (e) {}",
  "  }",
  "  function apply(next) {",
  "    config = Object.assign({}, DEFAULTS, next || {});",
  "    var css = buildCss(config);",
  "    if (handle) handle.update(css);",
  "    else handle = ctx.theme.registerStyle(css, { id: STYLE_ID });",
  "    syncOwner();",
  "  }",
  "  if (typeof ctx.theme.onOwnerChange === 'function') {",
  "    ownerOff = ctx.theme.onOwnerChange(function (info) {",
  "      var active = !!(info && info.active) && config.enabled !== false;",
  "      try { document.documentElement.classList.toggle(ROOT_CLASS, active); } catch (e) {}",
  "    });",
  "  }",
  "  apply(config);",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });",
  "  ctx.dispose(function () {",
  "    if (ownerOff) { try { ownerOff(); } catch (e) {} ownerOff = null; }",
  "    try { document.documentElement.classList.remove(ROOT_CLASS); } catch (e) {}",
  "    if (handle) { try { handle.remove(); } catch (e) {} handle = null; }",
  "  });",
  "});",
  ""
);
const playerMain = lines(
  "// player 模板：用 ctx.pages 状态与 mount(layer:'takeover') 自动避让原生 chrome；播放数据来自 ctx.ncm + ctx.events。",
  "// 整页自管布局/原生 chrome 的完整方案见 ExtraNCM 仓库 docs/plugin/examples/player-takeover。",
  "plugin.onLoad(function (ctx) {",
  "  if (!ctx.pages || !ctx.ncm) {",
  "    ctx.logger.error('player: 当前运行时未提供 ctx.pages / ctx.ncm（需要 ExtraNCM 1.0+）');",
  "    return;",
  "  }",
  "  var DEFAULTS = { enabled: true, showProgress: true, showAlbum: true, accent: '#6ea8fe' };",
  "  var ROOT_ID = 'extrancm-template-player-page';",
  "  var config = Object.assign({}, DEFAULTS, ctx.config || {});",
  "  var mounted = null;",
  "  var offs = [];",
  "  var enabled = true;",
  "  function sanitizeColor(value, fallback) {",
  "    var s = String(value == null ? '' : value).trim();",
  "    return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(s) ? s : fallback;",
  "  }",
  "  var root = document.createElement('div');",
  "  root.id = ROOT_ID;",
  "  root.style.cssText = 'box-sizing:border-box;overflow:hidden;border-radius:12px;background-color:#0c0e16;background-image:radial-gradient(circle at 25% 20%, rgba(110,168,254,.36), rgba(12,14,22,0) 62%);color:#eef2ff;font:14px/1.5 Segoe UI,sans-serif;border:1px solid rgba(255,255,255,.12);pointer-events:auto;';",
  "  var inner = document.createElement('div');",
  "  inner.style.cssText = 'display:flex;align-items:center;gap:32px;width:100%;height:100%;padding:8%;box-sizing:border-box;';",
  "  var cover = document.createElement('img');",
  "  cover.alt = '';",
  "  cover.style.cssText = 'width:38%;max-width:260px;aspect-ratio:1/1;border-radius:14px;object-fit:cover;box-shadow:0 20px 60px rgba(0,0,0,.45);background:rgba(255,255,255,.06);';",
  "  var info = document.createElement('div'); info.style.cssText = 'flex:1;min-width:0;';",
  "  var title = document.createElement('div'); title.style.cssText = 'font-size:26px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var artist = document.createElement('div'); artist.style.cssText = 'font-size:14px;opacity:.7;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var album = document.createElement('div'); album.style.cssText = 'font-size:12px;opacity:.45;margin-top:4px;';",
  "  var progress = document.createElement('div'); progress.style.cssText = 'height:5px;background:rgba(255,255,255,.14);border-radius:3px;margin:22px 0 8px;overflow:hidden;';",
  "  var fill = document.createElement('div'); fill.style.cssText = 'height:100%;width:0;background:var(--extrancm-template-accent,#6ea8fe);border-radius:3px;';",
  "  progress.appendChild(fill);",
  "  var times = document.createElement('div'); times.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;opacity:.55;';",
  "  var controls = document.createElement('div'); controls.style.cssText = 'display:flex;gap:10px;margin-top:20px;flex-wrap:wrap;';",
  "  function button(text, titleText, onClick) {",
  "    var b = document.createElement('button');",
  "    b.type = 'button'; b.textContent = text; b.title = titleText;",
  "    b.style.cssText = 'cursor:pointer;border:1px solid rgba(255,255,255,.16);border-radius:7px;background:rgba(255,255,255,.07);color:inherit;padding:7px 14px;font:inherit;';",
  "    b.addEventListener('click', function () { try { onClick(); } catch (e) {} });",
  "    return b;",
  "  }",
  "  function act(fn) { try { var r = fn(); if (r && typeof r.then === 'function') r.then(refresh, function () {}); else if (r !== false) setTimeout(refresh, 150); } catch (e) {} }",
  "  function closePage() { try { var r = ctx.pages.back(); if (r && typeof r.catch === 'function') r.catch(function () {}); } catch (e) {} }",
  "  controls.appendChild(button('⏮', '上一首', function () { act(function () { return ctx.ncm.prev(); }); }));",
  "  controls.appendChild(button('⏯', '播放/暂停', function () { act(function () { return ctx.ncm.togglePlay(); }); }));",
  "  controls.appendChild(button('⏭', '下一首', function () { act(function () { return ctx.ncm.next(); }); }));",
  "  controls.appendChild(button('退出播放页', '退出播放页', closePage));",
  "  info.appendChild(title); info.appendChild(artist); info.appendChild(album);",
  "  info.appendChild(progress); info.appendChild(times);",
  "  info.appendChild(controls);",
  "  inner.appendChild(cover); inner.appendChild(info); root.appendChild(inner);",
  "  function renderSong(song) {",
  "    var d = song && song.data || song || {};",
  "    title.textContent = d.name || '未在播放';",
  "    var artists = Array.isArray(d.artists) ? d.artists.map(function (a) { return a.name; }).filter(Boolean).join(' / ') : '';",
  "    artist.textContent = artists || '';",
  "    album.textContent = d.album && (d.album.name || d.album.albumName) ? (d.album.name || d.album.albumName) : '';",
  "    var src = d.album && (d.album.picUrl || d.album.cover);",
  "    if (src && cover.src !== src) cover.src = src;",
  "  }",
  "  function renderProgress(p) {",
  "    if (!p) return;",
  "    var ratio = Number(p.ratio);",
  "    fill.style.width = (Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) * 100 : 0) + '%';",
  "    var cur = Math.max(0, Number(p.current != null ? p.current : p.position) || 0);",
  "    var dur = Math.max(0, Number(p.duration) || 0);",
  "    function fmt(n) { var m = Math.floor(n / 60); var s = Math.floor(n % 60); return m + ':' + (s < 10 ? '0' : '') + s; }",
  "    times.textContent = '';",
  "    var a = document.createElement('span'); a.textContent = fmt(cur);",
  "    var b = document.createElement('span'); b.textContent = fmt(dur);",
  "    times.appendChild(a); times.appendChild(b);",
  "  }",
  "  function readValue(fn, render) { try { var v = fn(); if (v && typeof v.then === 'function') v.then(render, function () {}); else render(v); } catch (e) {} }",
  "  function refresh() {",
  "    readValue(function () { return ctx.ncm.getPlayingSong(); }, renderSong);",
  "    readValue(function () { return ctx.ncm.getPlayingProgress(); }, renderProgress);",
  "  }",
  "  function sync() {",
  "    var page = null;",
  "    try { page = ctx.pages.current(); } catch (e) {}",
  "    var open = !!(page && page.player && page.player.open) && enabled;",
  "    if (open && !mounted) {",
  "      try { mounted = ctx.pages.mount(root, { area: 'content', layer: 'takeover' }); } catch (e) { mounted = null; return; }",
  "    } else if (!open && mounted) {",
  "      try { mounted(); } catch (e) {}",
  "      mounted = null;",
  "      return;",
  "    }",
  "    if (open) refresh();",
  "  }",
  "  function apply(next) {",
  "    config = Object.assign({}, DEFAULTS, next || {});",
  "    enabled = config.enabled !== false;",
  "    var accent = sanitizeColor(config.accent, DEFAULTS.accent);",
  "    root.style.setProperty('--extrancm-template-accent', accent);",
  "    root.style.backgroundImage = 'radial-gradient(circle at 25% 20%, ' + accent + '55, rgba(12,14,22,0) 62%)';",
  "    album.style.display = config.showAlbum === false ? 'none' : 'block';",
  "    progress.style.display = config.showProgress === false ? 'none' : 'block';",
  "    times.style.display = config.showProgress === false ? 'none' : 'flex';",
  "    sync();",
  "  }",
  "  if (typeof ctx.pages.onChange === 'function') offs.push(ctx.pages.onChange(function () { sync(); }));",
  "  if (ctx.events && typeof ctx.events.on === 'function') {",
  "    offs.push(ctx.events.on('song-changed', function (song) { renderSong(song); }));",
  "    offs.push(ctx.events.on('playback-state', function () { refresh(); }));",
  "    offs.push(ctx.events.on('progress', function (p) { if (p) renderProgress({ ratio: p.ratio, current: p.position, duration: p.duration }); }));",
  "  }",
  "  apply(config);",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });",
  "  ctx.dispose(function () {",
  "    offs.forEach(function (off) { try { off(); } catch (e) {} });",
  "    offs = [];",
  "    if (mounted) { try { mounted(); } catch (e) {} mounted = null; }",
  "    if (root.parentNode) root.parentNode.removeChild(root);",
  "  });",
  "  sync();",
  "});",
  ""
);

const pageMain = lines(
  "// 自定义配置页模板：设置页是 config.page 指定的 settings.html，通过 postMessage 与管理器通信。",
  "plugin.onLoad(function (ctx) {",
  "  var DEFAULTS = { enabled: true, title: '自定义配置页', accent: '#6ea8fe' };",
  "  var el = document.createElement('div');",
  "  el.id = 'extrancm-template-page-badge';",
  "  el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483640;padding:6px 10px;border-radius:8px;background:rgba(16,18,26,.88);color:#fff;font:12px/1.4 Segoe UI,Microsoft YaHei,sans-serif;border:1px solid rgba(255,255,255,.14);pointer-events:none;';",
  "  function apply(cfg) {",
  "    cfg = Object.assign({}, DEFAULTS, cfg || {});",
  "    el.style.display = cfg.enabled === false ? 'none' : 'block';",
  "    el.style.borderColor = String(cfg.accent || DEFAULTS.accent);",
  "    el.textContent = String(cfg.title || DEFAULTS.title);",
  "  }",
  "  (document.body || document.documentElement).appendChild(el);",
  "  apply(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });",
  "  ctx.dispose(function () { if (el.parentNode) el.parentNode.removeChild(el); });",
  "});",
  ""
);

const pickfileMain = lines(
  "// pickFile 模板：声明 files 权限，选择本地图片副本并用 ctx.storage 记住路径。",
  "plugin.onLoad(function (ctx) {",
  "  var KEY_PATH = 'pickfile.path';",
  "  var DEFAULTS = { enabled: true, maxMb: 20 };",
  "  var HARD_CAP = 64 * 1024 * 1024;",
  "  var config = Object.assign({}, DEFAULTS, ctx.config || {});",
  "  var previewUrl = null;",
  "  var panel = document.createElement('div');",
  "  panel.id = 'extrancm-template-pickfile';",
  "  panel.style.cssText = 'position:fixed;right:18px;bottom:140px;z-index:2147483640;width:240px;padding:12px;border-radius:12px;background:rgba(16,18,26,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.35);color:#eef1f7;font:12px/1.5 Segoe UI,Microsoft YaHei,sans-serif;backdrop-filter:blur(10px);';",
  "  var title = document.createElement('div');",
  "  title.textContent = '本地图片（pickFile）';",
  "  title.style.cssText = 'font-weight:600;font-size:13px;margin-bottom:8px;';",
  "  var preview = document.createElement('img');",
  "  preview.alt = '';",
  "  preview.style.cssText = 'display:none;width:100%;height:110px;object-fit:cover;border-radius:8px;background:rgba(255,255,255,.06);margin-bottom:8px;';",
  "  var pick = document.createElement('button'); pick.type = 'button'; pick.textContent = '选择图片'; pick.style.cssText = 'width:100%;padding:7px 10px;border:0;border-radius:8px;background:#6c8cff;color:#fff;cursor:pointer;';",
  "  var clear = document.createElement('button'); clear.type = 'button'; clear.textContent = '清除'; clear.style.cssText = 'width:100%;padding:7px 10px;margin-top:6px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:transparent;color:inherit;cursor:pointer;';",
  "  var status = document.createElement('div'); status.style.cssText = 'margin-top:8px;color:#aeb4c2;min-height:16px;word-break:break-all;'; status.textContent = '等待选择图片';",
  "  panel.appendChild(title); panel.appendChild(preview); panel.appendChild(pick); panel.appendChild(clear); panel.appendChild(status);",
  "  function setStatus(text) { status.textContent = String(text || ''); }",
  "  function maxBytes() { var n = Number(config.maxMb); if (!isFinite(n)) n = DEFAULTS.maxMb; return Math.min(HARD_CAP, Math.max(1, Math.round(n)) * 1024 * 1024); }",
  "  function applyConfig(next) { config = Object.assign({}, DEFAULTS, next || {}); panel.style.display = config.enabled === false ? 'none' : 'block'; }",
  "  function setPreview(blob) {",
  "    if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch (e) {} previewUrl = null; }",
  "    if (blob) { previewUrl = URL.createObjectURL(blob); preview.src = previewUrl; preview.style.display = 'block'; }",
  "    else { preview.removeAttribute('src'); preview.style.display = 'none'; }",
  "  }",
  "  function removeFile(path) { if (!path) return; try { ctx.fs.remove(path).catch(function () {}); } catch (e) {} }",
  "  async function restore() {",
  "    var path = ctx.storage.get(KEY_PATH, '');",
  "    if (!path) return;",
  "    try { var blob = await ctx.fs.readFile(path); setPreview(blob); setStatus('已恢复上次选择'); }",
  "    catch (e) { ctx.storage.remove(KEY_PATH); setStatus('上次文件已不存在，请重新选择'); }",
  "  }",
  "  async function choose() {",
  "    var pickedPath = '';",
  "    setStatus('正在打开文件选择框…');",
  "    try {",
  "      var picked = await ctx.fs.pickFile({ accept: ['image/*', '.png', '.jpg', '.jpeg', '.webp'], maxBytes: maxBytes() });",
  "      pickedPath = picked.path;",
  "      var blob = await ctx.fs.readFile(picked.path);",
  "      var oldPath = ctx.storage.get(KEY_PATH, '');",
  "      setPreview(blob);",
  "      ctx.storage.set(KEY_PATH, picked.path);",
  "      if (oldPath && oldPath !== picked.path) removeFile(oldPath);",
  "      setStatus('已选择 ' + picked.name + '（' + Math.max(1, Math.round(picked.size / 1024)) + ' KB）');",
  "      ctx.logger.info('pickfile selected', picked.path);",
  "    } catch (e) {",
  "      var msg = String((e && e.message) || e);",
  "      if (/未选择文件|取消/.test(msg)) { setStatus('已取消'); return; }",
  "      if (pickedPath) removeFile(pickedPath);",
  "      setStatus('未选择：' + msg);",
  "    }",
  "  }",
  "  pick.addEventListener('click', choose);",
  "  clear.addEventListener('click', function () {",
  "    var oldPath = ctx.storage.get(KEY_PATH, '');",
  "    setPreview(null); ctx.storage.remove(KEY_PATH); removeFile(oldPath); setStatus('已清除');",
  "  });",
  "  var offPanel = ctx.layers.mount('floating', panel);",
  "  applyConfig(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { applyConfig(next || {}); });",
  "  ctx.onUninstall(function () {",
  "    var path = ctx.storage.get(KEY_PATH, '');",
  "    ctx.storage.remove(KEY_PATH);",
  "    removeFile(path);",
  "  });",
  "  restore();",
  "  ctx.dispose(function () {",
  "    if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch (e) {} previewUrl = null; }",
  "    try { offPanel(); } catch (e) {}",
  "  });",
  "});",
  ""
);

const pageSettingsHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>自定义配置页</title>
<style>
  :root{color-scheme:dark;--bg:#15171e;--card:#1d2029;--text:#eef1f7;--muted:#9aa2b4;--line:rgba(255,255,255,.12);--accent:#6ea8fe;}
  *{box-sizing:border-box;}
  html,body{height:100%;margin:0;}
  body{background:var(--bg);color:var(--text);font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;}
  main{height:100%;overflow:auto;padding:28px 32px;}
  h1{margin:0 0 6px;font-size:20px;}
  p.lead{margin:0 0 22px;color:var(--muted);font-size:12px;}
  section{max-width:680px;padding:18px;border:1px solid var(--line);border-radius:12px;background:var(--card);}
  label.row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--line);}
  label.row:last-of-type{border-bottom:0;}
  input[type="text"]{width:260px;max-width:60vw;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:transparent;color:inherit;}
  input[type="color"]{width:44px;height:28px;padding:0;border:0;background:transparent;}
  .actions{display:flex;align-items:center;gap:12px;margin-top:18px;}
  button{padding:8px 16px;border:0;border-radius:8px;background:var(--accent);color:#0b1020;font-weight:600;cursor:pointer;}
  #status{color:var(--muted);font-size:12px;}
  @media (prefers-color-scheme: light){:root{color-scheme:light;--bg:#f5f6f9;--card:#fff;--text:#1b1f2a;--muted:#667085;--line:rgba(16,24,40,.12);}}
</style>
</head>
<body>
<main>
  <h1>自定义配置页</h1>
  <p class="lead">config.page 示例：管理器提供右侧区域，页面通过 postMessage 收发 init / ready / save / notify。</p>
  <section>
    <label class="row"><span>显示角标</span><input id="enabled" type="checkbox" checked></label>
    <label class="row"><span>角标文字</span><input id="title" type="text" maxlength="40" value="自定义配置页"></label>
    <label class="row"><span>强调色</span><input id="accent" type="color" value="#6ea8fe"></label>
    <div class="actions"><button id="save" type="button">保存</button><span id="status">等待管理器初始化…</span></div>
  </section>
</main>
<script>
(function () {
  var DEFAULTS = { enabled: true, title: '自定义配置页', accent: '#6ea8fe' };
  var config = Object.assign({}, DEFAULTS);
  var ready = false;
  var status = document.getElementById('status');
  var enabled = document.getElementById('enabled');
  var title = document.getElementById('title');
  var accent = document.getElementById('accent');
  function fill() { enabled.checked = config.enabled !== false; title.value = String(config.title || DEFAULTS.title); accent.value = String(config.accent || DEFAULTS.accent); }
  function setStatus(text) { status.textContent = String(text || ''); }
  function send(type, payload) { window.parent.postMessage(payload === undefined ? { type: type } : { type: type, payload: payload }, '*'); }
  window.addEventListener('message', function (ev) {
    var msg = ev.data || {};
    if (msg.type === 'extrancm:init') {
      var payload = msg.payload || {};
      config = Object.assign({}, DEFAULTS, payload.config || {});
      fill();
      if (payload.colorScheme === 'light') document.documentElement.style.colorScheme = 'light';
      if (!ready) { ready = true; send('extrancm:ready'); }
      setStatus('已加载；修改后点击保存');
    }
  });
  document.getElementById('save').addEventListener('click', function () {
    var next = { enabled: enabled.checked, title: title.value.trim() || DEFAULTS.title, accent: accent.value || DEFAULTS.accent };
    send('extrancm:save', { config: next });
    setStatus('已提交保存…');
    setTimeout(function () { setStatus('已保存'); send('extrancm:notify', { level: 'success', text: '配置已保存' }); }, 120);
  });
  fill();
})();
</script>
</body>
</html>
`;

const comboMain = themeMain + playerMain;
const libraryMain = lines(
  "// 纯库插件：依赖方在 requirements 中声明，通过 ctx.libraries.require 获取。",
  "plugin.onLoad(function (ctx) {",
  "  ctx.library.export({",
  "    version: '0.1.0',",
  "    greet: function (name) { return 'Hello ' + String(name || 'ExtraNCM'); }",
  "  });",
  "  ctx.logger.info('library exported');",
  "});",
  ""
);

function mainFor(template) {
  if (template === 'theme') return themeMain;
  if (template === 'player') return playerMain;
  if (template === 'page') return pageMain;
  if (template === 'pickfile') return pickfileMain;
  if (template === 'combo') return comboMain;
  if (template === 'library') return libraryMain;
  return extensionMain;
}

function manifestFor(template, slug, name, author, description) {
  const m = {
    manifest_version: 2,
    api_version: '2.0',
    slug,
    name,
    version: '0.1.0',
    author,
    description,
    type: template === 'theme' ? 'theme' : template === 'library' ? 'library' : 'extension',
    'ncm3-compatible': true,
    injects: { Main: [{ file: 'main.js' }] },
    engines: { ncm: '>=3.1.41', extrancm: '>=1.0.0', api: '>=2.0' }
  };
  if (template === 'theme') {
    m.slots = ['theme'];
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '启用', default: true },
      accent: { type: 'string', title: '强调色', default: '#6ea8fe' },
      intensity: { type: 'number', title: '强度', default: 0.18 }
    } } };
  }
  if (template === 'player') {
    m.slots = ['player'];
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '启用', default: true },
      showProgress: { type: 'boolean', title: '显示进度', default: true },
      showAlbum: { type: 'boolean', title: '显示专辑名', default: true },
      accent: { type: 'string', title: '强调色', default: '#6ea8fe' }
    } } };
  }
  if (template === 'combo') {
    m.slots = ['theme', 'player'];
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '启用', default: true },
      accent: { type: 'string', title: '强调色', default: '#6ea8fe' },
      intensity: { type: 'number', title: '强度', default: 0.18 },
      showProgress: { type: 'boolean', title: '显示进度', default: true },
      showAlbum: { type: 'boolean', title: '显示专辑名', default: true }
    } } };
  }
  if (template === 'page') {
    m.config = { page: 'settings.html' };
  }
  if (template === 'pickfile') {
    m.permissions = ['files'];
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '显示面板', default: true },
      maxMb: { type: 'integer', title: '单文件上限（MB）', minimum: 1, maximum: 64, default: 20 }
    } } };
  }
  if (template === 'library') { m.userVisible = false; m.slots = []; m.library = { apiVersion: '1' }; }
  if (template === 'extension') {
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '启用', default: true },
      message: { type: 'string', title: '消息', default: 'Hello ExtraNCM' }
    } } };
  }
  return m;
}

export function createPlugin(options) {
  const opts = options || {};
  const slug = String(opts.slug || '').trim();
  const template = String(opts.template || 'extension');
  if (!slug || !SLUG_RE.test(slug)) throw new Error('slug 必须小写字母或数字开头，至少 2 个字符，只包含 a-z0-9._-');
  if (!TEMPLATES.includes(template)) throw new Error('template 必须是: ' + TEMPLATES.join(', '));
  const name = String(opts.name || slug).trim();
  const author = String(opts.author || 'you').trim();
  const description = String(opts.description || (template === 'library' ? 'Shared library for ExtraNCM plugins.' : 'An ExtraNCM plugin.')).trim();
  const dir = resolve(String(opts.dir || slug));
  if (existsSync(dir) && readdirSync(dir).length && !opts.force) throw new Error('目录已存在且非空: ' + dir + '（使用 --force 覆盖）');
  mkdirSync(join(dir, 'types'), { recursive: true });
  const manifest = manifestFor(template, slug, name, author, description);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  writeFileSync(join(dir, 'main.js'), mainFor(template), 'utf8');
  if (template === 'page') writeFileSync(join(dir, 'settings.html'), pageSettingsHtml, 'utf8');
  writeFileSync(join(dir, 'types', 'extrancm-plugin.d.ts'), readFileSync(join(ROOT, 'types', 'extrancm-plugin.d.ts'), 'utf8'), 'utf8');
  writeFileSync(join(dir, 'jsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', lib: ['DOM', 'ES2022'], checkJs: false, allowJs: true }, include: ['main.js', 'types/**/*.d.ts'] }, null, 2) + '\n', 'utf8');
  const readme = [
    '# ' + name,
    '',
    'ExtraNCM v2 插件脚手架（' + template + '）。',
    '',
    '## 开发',
    '',
    '在 ExtraNCM 仓库根目录或安装 create-extrancm-plugin 后：',
    '',
    'npm run create:plugin -- --slug ' + slug + ' --name "' + name + '" --template ' + template + ' --dir "' + dir + '"',
    '',
    '把目录放入 ExtraNCM 的 plugins_dev/，或在管理器安装打包后的 .plugin。',
    '',
    '## 配置',
    '',
    template === 'library'
      ? '纯库插件通过 ctx.library.export() 导出；依赖方在 requirements 中声明后使用 ctx.libraries.require()。'
      : template === 'page'
        ? '配置页是 config.page 指定的 settings.html：监听 extrancm:init 后填充并发送 extrancm:ready；保存时发送 extrancm:save（完整配置对象），可再用 extrancm:notify 提示。main.js 读取 ctx.config 并用 ctx.onConfigChange(function (_ctx, next) { ... }) 热更新。'
        : template === 'pickfile'
          ? 'manifest 声明 files 权限；main.js 用 ctx.fs.pickFile({ accept, maxBytes }) 让用户选择图片，再用 ctx.fs.readFile 读取副本、ctx.storage 记住路径；替换/清除/卸载时删除旧副本。上限由 config.schema 的 maxMb 控制（模板自限 64MB；宿主硬上限 256MB）。'
          : template === 'theme'
            ? '编辑 manifest.json 的 config.schema；main.js 用 ctx.theme.registerStyle 托管主题 CSS、ctx.theme.onOwnerChange 管理主题根类，并用 ctx.onConfigChange(function (_ctx, next) { ... }) 热更新；不注入自建 DOM，也不写超大 z-index。'
            : template === 'player'
              ? '编辑 manifest.json 的 config.schema；main.js 用 ctx.pages.current()/onChange 判断播放页、ctx.pages.mount(root, { area: "content", layer: "takeover" }) 自动放入内容区，用 ctx.ncm / ctx.events 读取播放数据与进度，并通过 ctx.pages.back() 退出；无需手写 fixed 几何或原生关闭按钮选择器。整页自管 chrome 的完整方案见 docs/plugin/examples/player-takeover。'
              : template === 'combo'
                ? '组合插件同时使用 ctx.theme.registerStyle 托管主题样式，以及 ctx.pages + ctx.ncm + ctx.events 接管播放页；配置由 config.schema 提供并热更新。'
                : '编辑 manifest.json 的 config.schema；main.js 可在 onLoad 读取 ctx.config，并用 ctx.onConfigChange(function (_ctx, next) { ... }) 热更新。',
    '',
    '当前模板是最小骨架（theme/player/combo 使用 1.0 稳定 API：ctx.theme.registerStyle / ctx.pages / ctx.ncm / ctx.events）；不是完整主题/播放页实现；真实示例见 ExtraNCM 仓库 docs/plugin/examples/。',
    '',
    '## 权限',
    '',
    '只声明实际使用的能力；v2 未声明的 host API 会被拒绝。',
    '',
    '## 打包',
    '',
    'npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack "' + dir + '"',
    '',
    '输出 .plugin 后可安装。',
    ''
  ].join('\n');
  writeFileSync(join(dir, 'README.md'), readme, 'utf8');
  writeFileSync(join(dir, '.gitignore'), 'node_modules/\ndist/\n*.plugin\n', 'utf8');
  return { dir, slug, template, manifest };
}

export function parseCliArgs(argv) {
  const args = argv || [];
  const out = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const key = a.slice(2);
    if (key === 'force' || key === 'help') { out[key] = true; continue; }
    out[key] = args[++i];
  }
  if (!out.dir && positional[0]) out.dir = positional[0];
  if (!out.slug && out.dir) out.slug = basename(String(out.dir));
  return out;
}

export function runCli(argv) {
  const opts = parseCliArgs(argv);
  if (opts.help || !opts.slug) {
    console.error('用法: create-extrancm-plugin <目录> [--slug slug] [--name 名称] [--template ' + TEMPLATES.join('|') + '] [--force]');
    return 2;
  }
  try {
    const r = createPlugin(opts);
    console.log('created ' + r.dir + ' (template: ' + r.template + ')');
    return 0;
  } catch (e) {
    console.error(String(e && e.message || e));
    return 1;
  }
}
