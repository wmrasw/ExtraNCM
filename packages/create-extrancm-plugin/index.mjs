import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SLUG_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const TEMPLATES = ['extension', 'theme', 'player', 'combo', 'library'];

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
  "plugin.onLoad(function (ctx) {",
  "  var DEFAULTS = { enabled: true, accent: '#6ea8fe', intensity: 0.18 };",
  "  var el = document.createElement('div');",
  "  el.id = 'extrancm-template-theme-tint';",
  "  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640;transition:opacity .2s;';",
  "  function apply(cfg) {",
  "    cfg = Object.assign({}, DEFAULTS, cfg || {});",
  "    var opacity = cfg.enabled === false ? 0 : Math.max(0, Math.min(0.4, Number(cfg.intensity) || 0));",
  "    el.style.opacity = String(opacity);",
  "    el.style.background = 'radial-gradient(120% 90% at 20% 0%, ' + String(cfg.accent || DEFAULTS.accent) + ' 0%, transparent 70%)';",
  "  }",
  "  (document.body || document.documentElement).appendChild(el);",
  "  apply(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next); });",
  "  ctx.dispose(function () { if (el.parentNode) el.parentNode.removeChild(el); });",
  "});",
  ""
);
const playerMain = lines(
  "plugin.onLoad(function (ctx) {",
  "  if (!ctx.ncm || !ctx.ncm.getPlayingSong) return;",
  "  var DEFAULTS = { enabled: true, showProgress: true, showAlbum: true, accent: '#6ea8fe' };",
  "  var enabled = true;",
  "  function vinylPage() {",
  "    var el = document.getElementById('vinyl-page-container');",
  "    if (!el) return null;",
  "    var style = getComputedStyle(el);",
  "    if (style.display === 'none' || style.visibility === 'hidden') return null;",
  "    var rect = el.getBoundingClientRect();",
  "    if (rect.width < 100 || rect.height < 100) return null;",
  "    return { el: el, rect: rect };",
  "  }",
  "  var root = document.createElement('div');",
  "  root.id = 'extrancm-template-player-page';",
  "  root.style.cssText = 'position:fixed;left:0;top:0;display:none;z-index:2147483642;box-sizing:border-box;overflow:hidden;border-radius:12px;background-color:#0c0e16;background-image:radial-gradient(circle at 25% 20%, rgba(110,168,254,.36), rgba(12,14,22,0) 62%);color:#eef2ff;font:14px/1.5 Segoe UI,sans-serif;border:1px solid rgba(255,255,255,.12);';",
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
  "  var fill = document.createElement('div'); fill.style.cssText = 'height:100%;width:0;background:var(--extrancm-accent,#6ea8fe);border-radius:3px;';",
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
  "  function act(fn) { try { var r = fn(); if (r && typeof r.catch === 'function') r.catch(function () {}); } catch (e) {} setTimeout(refresh, 300); }",
  "  var dismissed = false;",
  "  function closePage() {",
  "    dismissed = true;",
  "    root.style.display = 'none';",
  "    var closeBtn = document.querySelector('#vinyl-page-container .close-btn');",
  "    if (closeBtn) { try { closeBtn.click(); } catch (e) {} }",
  "    var titles = document.querySelectorAll('[title]');",
  "    for (var i = 0; i < titles.length; i++) {",
  "      var t = titles[i].getAttribute('title') || '';",
  "      if (t === '关闭正在播放页' || t === '收起播放页') { try { titles[i].click(); } catch (e) {} break; }",
  "    }",
  "    try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); } catch (e) {}",
  "  }",

  "  controls.appendChild(button('⏮', '上一首', function () { act(function () { return ctx.ncm.prev(); }); }));",
  "  controls.appendChild(button('⏯', '播放/暂停', function () { act(function () { return ctx.ncm.togglePlay(); }); }));",
  "  controls.appendChild(button('⏭', '下一首', function () { act(function () { return ctx.ncm.next(); }); }));",
  "  controls.appendChild(button('收起播放页', '收起播放页', closePage));",
  "  info.appendChild(title); info.appendChild(artist); info.appendChild(album);",
  "  if (DEFAULTS.showProgress) { info.appendChild(progress); info.appendChild(times); }",
  "  info.appendChild(controls);",
  "  inner.appendChild(cover); inner.appendChild(info); root.appendChild(inner);",
  "  (document.body || document.documentElement).appendChild(root);",
  "  var active = false;",
  "  function layout() {",
  "    var v = vinylPage();",
  "    if (!v) { dismissed = false; root.style.display = 'none'; active = false; return; }",
  "    if (dismissed || !enabled) { root.style.display = 'none'; active = false; return; }",

  "    var r = v.rect;",
  "    root.style.display = 'block';",
  "    root.style.left = r.left + 'px';",
  "    root.style.top = r.top + 'px';",
  "    root.style.width = r.width + 'px';",
  "    root.style.height = r.height + 'px';",
  "    active = true;",
  "  }",
  "  function apply(cfg) {",
  "    cfg = Object.assign({}, DEFAULTS, cfg || {});",
  "    enabled = cfg.enabled !== false;",
  "    var accent = String(cfg.accent || DEFAULTS.accent);",
  "    root.style.setProperty('--extrancm-accent', accent);",
  "    root.style.backgroundImage = 'radial-gradient(circle at 25% 20%, ' + accent + '55, rgba(12,14,22,0) 62%)';",
  "    album.style.display = cfg.showAlbum === false ? 'none' : 'block';",
  "    progress.style.display = cfg.showProgress === false ? 'none' : 'block';",
  "    times.style.display = cfg.showProgress === false ? 'none' : 'flex';",
  "    layout();",
  "  }",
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
  "    var cur = Math.max(0, Number(p.current) || 0);",
  "    var dur = Math.max(0, Number(p.duration) || 0);",
  "    function fmt(n) { var m = Math.floor(n / 60); var s = Math.floor(n % 60); return m + ':' + (s < 10 ? '0' : '') + s; }",
  "    times.innerHTML = '';",
  "    var a = document.createElement('span'); a.textContent = fmt(cur);",
  "    var b = document.createElement('span'); b.textContent = fmt(dur);",
  "    times.appendChild(a); times.appendChild(b);",
  "  }",
  "  function refresh() {",
  "    if (!active) return;",
  "    try { var p = ctx.ncm.getPlayingProgress && ctx.ncm.getPlayingProgress(); if (p && typeof p.then === 'function') p.then(renderProgress).catch(function () {}); else renderProgress(p); } catch (e) {}",
  "    try { var s = ctx.ncm.getPlayingSong && ctx.ncm.getPlayingSong(); if (s && typeof s.then === 'function') s.then(renderSong).catch(function () {}); else renderSong(s); } catch (e) {}",
  "  }",
  "  function tick() { layout(); refresh(); }",
  "  apply(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next || {}); });",
  "  var offs = [];",
  "  if (ctx.events && typeof ctx.events.on === 'function') {",
  "    offs.push(ctx.events.on('song-changed', function (song) { renderSong(song); layout(); }));",
  "    offs.push(ctx.events.on('playback-state', function () { refresh(); }));",
  "    offs.push(ctx.events.on('progress', function (p) { if (p) renderProgress({ ratio: p.ratio, current: p.position, duration: p.duration }); }));",
  "  }",
  "  var timer = setInterval(tick, 2000);",
  "  ctx.dispose(function () { clearInterval(timer); offs.forEach(function (off) { try { off(); } catch (e) {} }); if (root.parentNode) root.parentNode.removeChild(root); window.removeEventListener('resize', layout); });",
  "  window.addEventListener('resize', layout);",
  "  tick();",
  "});",
  ""
);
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
    engines: { ncm: '>=3.1.41', extrancm: '>=0.3.0', api: '>=2.0' }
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
      : (template === 'theme' || template === 'player' || template === 'combo')
        ? '编辑 manifest.json 的 config.schema；main.js 用 ctx.config 初始化，并用 ctx.onConfigChange(function (_ctx, next) { ... }) 热更新。'
        : '编辑 manifest.json 的 config.schema；main.js 可在 onLoad 读取 ctx.config，并用 ctx.onConfigChange(function (_ctx, next) { ... }) 热更新。',
    '',
    '当前模板是最小骨架，不是完整主题/播放页实现；真实示例见 ExtraNCM 仓库 docs/plugin/examples/。',
    '',
    '## 权限',
    '',
    '只声明实际使用的能力；v2 未声明的 host API 会被拒绝。',
    '',
    '## 打包',
    '',
    'npx extrancm-pack "' + dir + '"',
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
    console.error('用法: create-extrancm-plugin <目录> [--slug slug] [--name 名称] [--template extension|theme|player|combo|library] [--force]');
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
