import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SLUG_RE = /^[a-z][a-z0-9._-]{0,63}$/;
const TEMPLATES = ['extension', 'theme', 'player', 'combo', 'library'];

function lines(...items) { return items.join('\n'); }

const extensionMain = lines(
  "plugin.onLoad(async function (ctx) {",
  "  if (!ctx.getConfig('enabled', true)) return;",
  "  const message = ctx.getConfig('message', 'Hello ExtraNCM');",
  "  const el = document.createElement('div');",
  "  el.textContent = message;",
  "  el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483646;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff;font:12px sans-serif;pointer-events:none;';",
  "  (document.body || document.documentElement).appendChild(el);",
  "  ctx.onConfigChange(function (next) {",
  "    el.textContent = String(next.message || 'Hello ExtraNCM');",
  "    el.style.display = next.enabled === false ? 'none' : 'block';",
  "  });",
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
  "  var DEFAULTS = { enabled: true, showProgress: true };",
  "  var card = document.createElement('div');",
  "  card.id = 'extrancm-template-player-card';",
  "  card.style.cssText = 'position:fixed;right:16px;bottom:18px;z-index:2147483641;width:280px;box-sizing:border-box;padding:12px 14px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:rgba(18,20,28,.88);color:#eef2ff;font:12px/1.5 Segoe UI,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.32);backdrop-filter:blur(12px);';",
  "  var title = document.createElement('div');",
  "  title.style.cssText = 'font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var artist = document.createElement('div');",
  "  artist.style.cssText = 'opacity:.65;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var bar = document.createElement('div');",
  "  bar.style.cssText = 'height:3px;margin:8px 0 6px;background:rgba(255,255,255,.12);border-radius:2px;overflow:hidden;';",
  "  var fill = document.createElement('div');",
  "  fill.style.cssText = 'height:100%;width:0;background:#6ea8fe;border-radius:2px;';",
  "  bar.appendChild(fill);",
  "  var controls = document.createElement('div');",
  "  controls.style.cssText = 'display:flex;gap:8px;margin-top:8px;';",
  "  function button(text, titleText, onClick) {",
  "    var b = document.createElement('button');",
  "    b.type = 'button';",
  "    b.textContent = text;",
  "    b.title = titleText;",
  "    b.style.cssText = 'flex:1;cursor:pointer;border:1px solid rgba(255,255,255,.14);border-radius:6px;background:rgba(255,255,255,.06);color:inherit;padding:5px 0;font:inherit;';",
  "    b.addEventListener('click', function () { try { onClick(); } catch (e) {} });",
  "    return b;",
  "  }",
  "  controls.appendChild(button('⏮', '上一首', function () { ctx.ncm.prev(); }));",
  "  controls.appendChild(button('⏯', '播放/暂停', function () { ctx.ncm.togglePlay(); }));",
  "  controls.appendChild(button('⏭', '下一首', function () { ctx.ncm.next(); }));",
  "  card.appendChild(title); card.appendChild(artist); card.appendChild(bar); card.appendChild(controls);",
  "  (document.body || document.documentElement).appendChild(card);",
  "  var timer = null;",
  "  function apply(cfg) {",
  "    cfg = Object.assign({}, DEFAULTS, cfg || {});",
  "    card.style.display = cfg.enabled === false ? 'none' : 'block';",
  "    bar.style.display = cfg.showProgress === false ? 'none' : 'block';",
  "  }",
  "  function tick() {",
  "    try {",
  "      var p = ctx.ncm.getPlayingProgress && ctx.ncm.getPlayingProgress();",
  "      if (p && typeof p.then === 'function') p.then(render).catch(function () {}); else render(p);",
  "    } catch (e) {}",
  "    try {",
  "      var s = ctx.ncm.getPlayingSong && ctx.ncm.getPlayingSong();",
  "      if (s && typeof s.then === 'function') s.then(renderSong).catch(function () {}); else renderSong(s);",
  "    } catch (e) {}",
  "  }",
  "  function renderSong(song) {",
  "    var d = song && song.data || song || {};",
  "    if (d.name) title.textContent = d.name;",
  "    var artists = Array.isArray(d.artists) ? d.artists.map(function (a) { return a.name; }).filter(Boolean).join(' / ') : '';",
  "    artist.textContent = artists || 'ExtraNCM player template';",
  "  }",
  "  function render(progress) {",
  "    if (!progress) return;",
  "    var ratio = Number(progress.ratio);",
  "    fill.style.width = (Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) * 100 : 0) + '%';",
  "    fill.title = Math.round(Number(progress.current) || 0) + 's / ' + Math.round(Number(progress.duration) || 0) + 's';",
  "  }",
  "  apply(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { apply(next); });",
  "  ctx.dispose(function () {",
  "    if (timer) clearInterval(timer);",
  "    if (card.parentNode) card.parentNode.removeChild(card);",
  "  });",
  "  tick();",
  "  timer = setInterval(tick, 1000);",
  "});",
  ""
);
const comboMain = lines(
  "plugin.onLoad(function (ctx) {",
  "  var tint = document.createElement('div');",
  "  tint.id = 'extrancm-template-theme-tint';",
  "  tint.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640;transition:opacity .2s;';",
  "  function applyTheme(cfg) {",
  "    cfg = Object.assign({ enabled: true, accent: '#6ea8fe', intensity: 0.18 }, cfg || {});",
  "    var opacity = cfg.enabled === false ? 0 : Math.max(0, Math.min(0.4, Number(cfg.intensity) || 0));",
  "    tint.style.opacity = String(opacity);",
  "    tint.style.background = 'radial-gradient(120% 90% at 20% 0%, ' + String(cfg.accent || '#6ea8fe') + ' 0%, transparent 70%)';",
  "  }",
  "  (document.body || document.documentElement).appendChild(tint);",
  "  applyTheme(ctx.config || {});",
  "  ctx.dispose(function () { if (tint.parentNode) tint.parentNode.removeChild(tint); });",
  "  if (!ctx.ncm || !ctx.ncm.getPlayingSong) return;",
  "  var card = document.createElement('div');",
  "  card.id = 'extrancm-template-player-card';",
  "  card.style.cssText = 'position:fixed;right:16px;bottom:18px;z-index:2147483641;width:280px;box-sizing:border-box;padding:12px 14px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:rgba(18,20,28,.88);color:#eef2ff;font:12px/1.5 Segoe UI,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.32);backdrop-filter:blur(12px);';",
  "  var title = document.createElement('div'); title.style.cssText = 'font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var artist = document.createElement('div'); artist.style.cssText = 'opacity:.65;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';",
  "  var bar = document.createElement('div'); bar.style.cssText = 'height:3px;margin:8px 0 6px;background:rgba(255,255,255,.12);border-radius:2px;overflow:hidden;';",
  "  var fill = document.createElement('div'); fill.style.cssText = 'height:100%;width:0;background:#6ea8fe;border-radius:2px;';",
  "  bar.appendChild(fill);",
  "  var controls = document.createElement('div'); controls.style.cssText = 'display:flex;gap:8px;margin-top:8px;';",
  "  function button(text, titleText, onClick) { var b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.title = titleText; b.style.cssText = 'flex:1;cursor:pointer;border:1px solid rgba(255,255,255,.14);border-radius:6px;background:rgba(255,255,255,.06);color:inherit;padding:5px 0;font:inherit;'; b.addEventListener('click', function () { try { onClick(); } catch (e) {} }); return b; }",
  "  controls.appendChild(button('⏮', '上一首', function () { ctx.ncm.prev(); }));",
  "  controls.appendChild(button('⏯', '播放/暂停', function () { ctx.ncm.togglePlay(); }));",
  "  controls.appendChild(button('⏭', '下一首', function () { ctx.ncm.next(); }));",
  "  card.appendChild(title); card.appendChild(artist); card.appendChild(bar); card.appendChild(controls);",
  "  (document.body || document.documentElement).appendChild(card);",
  "  var timer = null;",
  "  function applyPlayer(cfg) { card.style.display = cfg && cfg.enabled === false ? 'none' : 'block'; }",
  "  function tick() { try { var p = ctx.ncm.getPlayingProgress && ctx.ncm.getPlayingProgress(); if (p && typeof p.then === 'function') p.then(renderProgress).catch(function () {}); else renderProgress(p); } catch (e) {} try { var s = ctx.ncm.getPlayingSong && ctx.ncm.getPlayingSong(); if (s && typeof s.then === 'function') s.then(renderSong).catch(function () {}); else renderSong(s); } catch (e) {} }",
  "  function renderSong(song) { var d = song && song.data || song || {}; if (d.name) title.textContent = d.name; var artists = Array.isArray(d.artists) ? d.artists.map(function (a) { return a.name; }).filter(Boolean).join(' / ') : ''; artist.textContent = artists || 'ExtraNCM combo template'; }",
  "  function renderProgress(p) { if (!p) return; var ratio = Number(p.ratio); fill.style.width = (Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) * 100 : 0) + '%'; }",
  "  applyPlayer(ctx.config || {});",
  "  ctx.onConfigChange(function (_ctx, next) { applyTheme(next || {}); applyPlayer(next || {}); });",
  "  ctx.dispose(function () { if (timer) clearInterval(timer); if (card.parentNode) card.parentNode.removeChild(card); });",
  "  tick();",
  "  timer = setInterval(tick, 1000);",
  "});",
  ""
);
const libraryMain = lines(
  "// 纯库插件：通过其他插件的 requirements 引入，不提供独立 UI。",
  "plugin.onLoad(function (ctx) {",
  "  ctx.logger.info('library loaded');",
  "});",
  "",
  "// globalThis.MyLibrary = { version: '0.0.1' };",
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
      showProgress: { type: 'boolean', title: '显示进度', default: true }
    } } };
  }
  if (template === 'combo') {
    m.slots = ['theme', 'player'];
    m.config = { schema: { type: 'object', properties: {
      enabled: { type: 'boolean', title: '启用', default: true },
      accent: { type: 'string', title: '强调色', default: '#6ea8fe' },
      intensity: { type: 'number', title: '强度', default: 0.18 },
      showProgress: { type: 'boolean', title: '显示进度', default: true }
    } } };
  }
  if (template === 'library') { m.userVisible = false; m.slots = []; }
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
  if (!slug || !SLUG_RE.test(slug)) throw new Error('slug 必须小写字母开头，只包含 a-z0-9._-');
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
    '编辑 manifest.json 的 config.schema；main.js 用 ctx.getConfig() 读取。',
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
