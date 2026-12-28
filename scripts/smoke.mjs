// ExtraNCM 冒烟回归：host / 注入 / hijack / 页面 / 插件 / 管理器
// 用法：npm run smoke
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNTIME_FILE = join(ROOT, 'runtime', 'runtime.json');
const MANAGER_EXE = join(ROOT, 'build', 'manager-host', 'ExtraNCMManager.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let failed = 0;
let skipped = 0;
let warned = 0;

function pass(name, detail) { results.push({ kind: 'pass', name, detail }); }
function fail(name, detail) { results.push({ kind: 'fail', name, detail }); failed++; }
function skip(name, detail) { results.push({ kind: 'skip', name, detail }); skipped++; }
function warn(name, detail) { results.push({ kind: 'warn', name, detail }); warned++; }

async function httpJson(path, opts) {
  const rt = JSON.parse(readFileSync(RUNTIME_FILE, 'utf8'));
  const headers = Object.assign({ 'x-extrancm-token': rt.token }, (opts && opts.headers) || {});
  const res = await fetch('http://127.0.0.1:' + rt.hostPort + path, Object.assign({}, opts || {}, { headers, signal: AbortSignal.timeout(10000) }));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path);
  return res.json();
}

async function ensureHost() {
  try {
    const rt = JSON.parse(readFileSync(RUNTIME_FILE, 'utf8'));
    const res = await fetch('http://127.0.0.1:' + rt.hostPort + '/api/health', { signal: AbortSignal.timeout(2000) });
    if (res.ok) return 'existing';
  } catch (e) {}
  const child = spawn(process.execPath, [join(ROOT, 'src', 'main.mjs'), '--no-launch'], {
    cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true
  });
  child.unref();
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    try {
      const rt = JSON.parse(readFileSync(RUNTIME_FILE, 'utf8'));
      const res = await fetch('http://127.0.0.1:' + rt.hostPort + '/api/health', { signal: AbortSignal.timeout(1500) });
      if (res.ok) return 'started';
    } catch (e) {}
  }
  throw new Error('host 未就绪');
}

async function cdpEval(wsUrl, expression) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} reject(new Error('CDP 超时')); }, 10000);
    ws.onopen = () => {
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id !== 1) return;
      clearTimeout(timer);
      try { ws.close(); } catch (e) {}
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else if (msg.result && msg.result.exceptionDetails) reject(new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 300)));
      else resolve(msg.result && msg.result.result ? msg.result.result.value : undefined);
    };
    ws.onerror = () => { clearTimeout(timer); reject(new Error('CDP 连接失败')); };
  });
}

async function main() {
  let mode = '';
  try { mode = await ensureHost(); pass('host', mode === 'existing' ? '复用现有 host' : '已启动 host'); }
  catch (e) { fail('host', String(e.message || e)); return finish(); }

  let ctx = null;
  try {
    ctx = await httpJson('/api/context');
    pass('context', 'client ' + (ctx.clientVersion || '?') + ' / ' + (ctx.plugins || []).length + ' plugins');
  } catch (e) { fail('context', String(e.message || e)); return finish(); }

  for (let i = 0; i < 30 && !ctx.attached; i++) { await sleep(1000); try { ctx = await httpJson('/api/context'); } catch (e) {} }
  if (!ctx.attached) fail('attach', '客户端未注入（请启动客户端或检查调试端口）');
  else pass('attach', 'cdp ' + ctx.cdpPort + ' / ' + (ctx.target || ''));
  if (!ctx.attached) return finish();

  let hj = null;
  for (let i = 0; i < 20; i++) {
    try { hj = await httpJson('/api/hijacks'); } catch (e) {}
    if (hj && hj.applied && hj.applied.length > 0) break;
    await sleep(1000);
  }
  if (!hj || !hj.applied || hj.applied.length === 0) fail('hijack', '没有已应用的规则 ' + (hj && hj.errors ? JSON.stringify(hj.errors).slice(0, 160) : ''));
  else pass('hijack', hj.applied.length + ' 规则 / ' + (hj.errors ? hj.errors.length : 0) + ' 错误');

  try {
    const pr = await httpJson('/api/plugins');
    const loadedRuntime = pr && pr.runtime && Array.isArray(pr.runtime.loaded) ? pr.runtime.loaded : [];
    if (loadedRuntime.length > 0) pass('runtime-report', loadedRuntime.length + ' plugins reported');
    else fail('runtime-report', '页面 runtime 未上报 loaded 状态');
  } catch (e) { fail('runtime-report', String(e.message || e)); }

  try {
    const ui = await fetch('http://127.0.0.1:' + JSON.parse(readFileSync(RUNTIME_FILE, 'utf8')).hostPort + '/ui/', { signal: AbortSignal.timeout(5000) });
    const text = await ui.text();
    if (!ui.ok || text.indexOf('ExtraNCM') < 0) throw new Error('UI 响应异常');
    pass('manager-ui', 'HTTP ' + ui.status);
  } catch (e) { fail('manager-ui', String(e.message || e)); }
  if (existsSync(MANAGER_EXE)) pass('manager-host', MANAGER_EXE);
  else warn('manager-host', '未构建（不计通过）');

  try {
    const list = await (await fetch('http://127.0.0.1:' + ctx.cdpPort + '/json/list', { signal: AbortSignal.timeout(3000) })).json();
    const page = list.find((t) => t.type === 'page' && String(t.url).includes('/pub/app.html'));
    if (!page) throw new Error('找不到 app.html target');
    let state = null;
    for (let i = 0; i < 30; i++) {
      try {
        state = await cdpEval(page.webSocketDebuggerUrl, "JSON.stringify({ready:document.readyState,root:(document.getElementById('root')||{}).children?document.getElementById('root').children.length:-1,plugins:Object.keys(window.loadedPlugins||{}),mask:!!document.getElementById('__extrancm_boot_mask__'),runtime:!!(window.__EXTRANCM__&&window.__EXTRANCM__.mountedOnce),bodyClass:(document.body&&document.body.className)||'',themeStyle:!!document.getElementById('md-token-override'),lyricBars:document.querySelectorAll('.lyric-bar').length})");
        state = JSON.parse(state);
      } catch (e) { state = null; }
      if (state && state.root > 0 && state.plugins.length > 0) break;
      await sleep(1000);
    }
    if (!state || state.root < 1) fail('page', 'root 未渲染' + (state ? ' / mask=' + state.mask : ''));
    else {
      pass('page', 'root ' + state.root + ' / ' + state.plugins.length + ' plugins');
      if (state.mask) fail('boot-mask', '遮罩未消失');
      else pass('boot-mask', '已消失');
      if (!state.runtime) fail('runtime', '页面内 runtime 未挂载');
      else pass('runtime', '页面内 runtime 已挂载');
      try {
        const api = JSON.parse(await cdpEval(page.webSocketDebuggerUrl, "JSON.stringify({nf:['readFileText','readFileTextAsync','readDir','unzip','rename','writeFileText','remove','exists'].every(function(k){return typeof betterncm_native.fs[k]==='function';}),na:['version','datapath','ncmpath','reloadIgnoreCache','restart','crash'].every(function(k){return typeof betterncm_native.app[k]==='function';}),utils:typeof betterncm.utils.waitForElement==='function'&&typeof betterncm.utils.waitForFunction==='function',app:['getNCMWinPos','setRoundedCorner','takeBackgroundScreenshot','openFileDialog','showConsole','restart'].every(function(k){return typeof betterncm.app[k]==='function';})})"));
        if (api.nf && api.na && api.utils && api.app) pass('api-surface', 'native fs/app + utils + helper app API 已就绪');
        else fail('api-surface', JSON.stringify(api));
      } catch (e) { fail('api-surface', String(e.message || e)); }
      const disk = (ctx.plugins || []).length;
      const minimum = Math.min(6, disk);
      if (state.plugins.length < minimum) fail('plugins', '页面加载 ' + state.plugins.length + ' / 至少应 ' + minimum);
      else pass('plugins', '页面加载 ' + state.plugins.length + ' / 磁盘 ' + disk);
      if (state.plugins.includes('LyricBar')) {
        if (state.lyricBars > 0) pass('lyric-bar', '.lyric-bar 已挂载');
        else fail('lyric-bar', 'LyricBar 已加载但没有 .lyric-bar');
      } else skip('lyric-bar', '未加载，跳过');
      const themeSlug = state.plugins.includes('MaterialYouTheme') ? 'MaterialYouTheme' : (state.plugins.includes('material-u-theme-ncmv3') ? 'material-u-theme-ncmv3' : null);
      if (themeSlug) {
        if (/material-you-theme/.test(state.bodyClass) && state.themeStyle) pass('theme', 'MaterialYou body class + token style 生效');
        else fail('theme', 'MaterialYou 样式未生效');
      } else skip('theme', '未加载，跳过');
      const rnpSlug = state.plugins.find((s) => /^refinednowplaying(next)?$/i.test(s)) || null;
      if (rnpSlug) {
        const rnpHijack = hj && hj.applied && hj.applied.some((x) => String(x).toLowerCase().indexOf(rnpSlug.toLowerCase() + '::') === 0);
        if (rnpHijack && /refined-now-playing|rnp-/.test(state.bodyClass)) pass('rnp', 'hijack + body class 生效');
        else fail('rnp', 'RNP 未完全生效（hijack=' + rnpHijack + ', body=' + String(state.bodyClass).slice(0, 40) + '）');
      } else skip('rnp', '未加载，跳过');
    }
  } catch (e) { fail('page', String(e.message || e)); }

  // v2 端到端：临时 dev 插件验证 ctx / schema / v2 禁用旧配置页
  try {
    const devRoot = join(JSON.parse(readFileSync(RUNTIME_FILE, 'utf8')).pluginsDevDir, 'v2-smoke');
    mkdirSync(devRoot, { recursive: true });
    writeFileSync(join(devRoot, 'manifest.json'), JSON.stringify({
      manifest_version: 2, api_version: '2.0', slug: 'v2-smoke', name: 'V2 Smoke', version: '1.0.0',
      author: 'smoke', description: 'v2 smoke fixture',
      injects: { Main: [{ file: 'main.js' }] },
      config: { schema: { type: 'object', properties: { enabled: { type: 'boolean', title: '启用', default: true } } } },
      permissions: ['storage']
    }, null, 2));
    writeFileSync(join(devRoot, 'main.js'), [
      "plugin.onConfig(function () { return document.createElement('div'); });",
      'plugin.onLoad(function (ctx) {',
      "  window.__v2Smoke = { apiVersion: ctx.apiVersion, target: ctx.target, logger: !!ctx.logger, storage: !!ctx.storage, dispose: !!ctx.dispose };",
      "  ctx.storage.set('smoke', true);",
      "  ctx.dispose(function () { window.__v2SmokeDisposed = true; });",
      '});',
      ''
    ].join('\n'));
    await sleep(2500);
    let rec = null;
    for (let i = 0; i < 15; i++) {
      try {
        const pr = await httpJson('/api/plugins');
        rec = (pr.plugins || []).find((p) => p.slug === 'v2-smoke') || null;
        if (rec) break;
      } catch (e) {}
      await sleep(1000);
    }
    let probe = null;
    let targetPage = null;
    for (let i = 0; i < 20; i++) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + ctx.cdpPort + '/json/list', { signal: AbortSignal.timeout(3000) })).json();
        targetPage = list.find((t) => t.type === 'page' && String(t.url).includes('/pub/app.html'));
        if (targetPage) {
          const raw = await cdpEval(targetPage.webSocketDebuggerUrl, "JSON.stringify({probe:window.__v2Smoke||null,loaded:Object.keys(window.loadedPlugins||{}).includes('v2-smoke')})");
          probe = JSON.parse(raw);
        }
      } catch (e) {}
      if (probe && probe.loaded && probe.probe) break;
      try { const pr = await httpJson('/api/plugins'); rec = (pr.plugins || []).find((p) => p.slug === 'v2-smoke') || rec; } catch (e) {}
      await sleep(1000);
    }
    if (!rec) throw new Error('v2 插件未出现在插件列表');
    if (rec.ok !== true) throw new Error('v2 插件校验失败: ' + (rec.error || ''));
    if (rec.apiVersion !== 2) throw new Error('apiVersion != 2');
    if (!rec.configSchema || !rec.configSchema.properties) throw new Error('schema 未解析');
    if (rec.hasConfigPage !== false) throw new Error('v2 旧配置页未被禁用');
    if (!probe || !probe.loaded || !probe.probe) throw new Error('v2 runtime 未加载');
    if (probe.probe.apiVersion !== 2 || !probe.probe.logger || !probe.probe.storage || !probe.probe.dispose) throw new Error('ctx 字段不完整: ' + JSON.stringify(probe.probe));
    pass('v2', 'ctx + schema + 旧配置页禁用');
  } catch (e) { fail('v2', String(e.message || e)); }
  finally {
    try { rmSync(join(JSON.parse(readFileSync(RUNTIME_FILE, 'utf8')).pluginsDevDir, 'v2-smoke'), { recursive: true, force: true }); } catch (e) {}
    await sleep(1500);
  }

  try {
    const diag = await httpJson('/api/diagnostics');
    if (!diag || !diag.runtime) throw new Error('诊断数据缺失');
    pass('diagnostics', 'uptime ' + diag.runtime.uptimeSeconds + 's');
  } catch (e) { fail('diagnostics', String(e.message || e)); }

  finish();
}

function finish() {
  for (const r of results) console.log((r.kind === 'pass' ? 'PASS ' : r.kind === 'fail' ? 'FAIL ' : r.kind === 'skip' ? 'SKIP ' : 'WARN ') + r.name.padEnd(12) + (r.detail || ''));
  console.log('');
  const passed = results.filter((r) => r.kind === 'pass').length;
  const notes = [];
  if (skipped) notes.push('跳过 ' + skipped + ' 项');
  if (warned) notes.push('警告 ' + warned + ' 项');
  console.log(failed ? '冒烟失败: ' + failed + ' 项' + (notes.length ? ' / ' + notes.join(' / ') : '') : '冒烟通过: ' + passed + ' 项' + (notes.length ? ' / ' + notes.join(' / ') : ''));
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error('smoke error:', e); process.exitCode = 1; });
