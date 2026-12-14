// 隔离兼容性复测：每个插件使用独立数据目录、独立 host/client，逐插件检查安装/加载/页面健康。
// 用法：
//   node scripts/compat-isolated.mjs --plugins jp-furigana,StyleSnippet,TinyNCM
// 可选：
//   --source <plugins.json 根 URL>
//   --timeout <每个插件等待毫秒，默认 60000>
//   --keep                   保留每个插件的临时数据目录
//   --strict                 有失败项时以非 0 退出
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNTIME = join(ROOT, 'runtime', 'runtime.json');
const DEFAULT_SOURCE = 'https://raw.githubusercontent.com/BetterNCM/BetterNCM-Packed-Plugins/master/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
function has(name) { return process.argv.includes('--' + name); }
function killProcesses() {
  spawnSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process cloudmusic,extrancm-helper -ErrorAction SilentlyContinue | Stop-Process -Force'], { windowsHide: true });
  spawnSync(process.execPath, [join(ROOT, 'scripts', 'stop.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true });
}
function readRuntime() {
  try { return JSON.parse(readFileSync(RUNTIME, 'utf8')); } catch { return null; }
}
async function fetchJson(port, path, token, opts) {
  const headers = Object.assign({}, (opts && opts.headers) || {});
  if (token) headers['x-extrancm-token'] = token;
  if (opts && opts.body) headers['content-type'] = 'application/json';
  const res = await fetch('http://127.0.0.1:' + port + path, Object.assign({}, opts || {}, { headers, signal: AbortSignal.timeout((opts && opts.timeout) || 30000) }));
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
async function waitFor(fn, timeoutMs, intervalMs) {
  const end = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = null; }
    await sleep(intervalMs || 500);
  }
  return last;
}
function startHost(dataDir, logPath) {
  const out = openSync(logPath, 'w');
  const child = spawn(process.execPath, [join(ROOT, 'src', 'main.mjs')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { LOCALAPPDATA: dataDir }),
    stdio: ['ignore', out, out],
    windowsHide: true
  });
  closeSync(out);
  return child;
}
function stopHost(child) {
  try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch (e) {}
}
function cdpEval(wsUrl, expression) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(wsUrl); } catch (e) { return reject(e); }
    const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('CDP timeout')); }, 8000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    ws.onmessage = (ev) => {
      let msg; try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (msg.id !== 1) return;
      clearTimeout(timer); try { ws.close(); } catch {}
      if (msg.result && msg.result.exceptionDetails) return reject(new Error('page exception'));
      resolve(msg.result && msg.result.result ? msg.result.result.value : undefined);
    };
    ws.onerror = () => { clearTimeout(timer); reject(new Error('CDP connect failed')); };
  });
}
async function pageState(cdpPort) {
  try {
    const list = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/list', { signal: AbortSignal.timeout(3000) })).json();
    const page = list.find((t) => t.type === 'page' && String(t.url).includes('/pub/app.html'));
    if (!page) return { page: false, error: 'app.html target not found' };
    const value = await cdpEval(page.webSocketDebuggerUrl, "JSON.stringify({root:(document.getElementById('root')||{children:[]}).children.length,mask:!!document.getElementById('__extrancm_boot_mask__'),loaded:Object.keys(window.loadedPlugins||{})})");
    return Object.assign({ page: true }, JSON.parse(value));
  } catch (e) { return { page: false, error: String((e && e.message) || e) }; }
}

async function runOne(slug, source, timeoutMs, keep, reportDir) {
  const started = Date.now();
  const dataDir = mkdtempSync(join(tmpdir(), 'extrancm-compat-'));
  const safeSlug = slug.replace(/[^a-zA-Z0-9._-]/g, '_');
  const logPath = join(reportDir, safeSlug + '.host.log');
  const result = { slug, source, ok: false, install: false, attached: false, loaded: false, status: null, page: null, error: null, durationMs: 0, dataDir, logPath };
  let child = null;
  try {
    killProcesses();
    await sleep(1500);
    child = startHost(dataDir, logPath);
    const rt = await waitFor(() => {
      const cur = readRuntime();
      return cur && cur.pid === child.pid && cur.hostPort ? cur : null;
    }, 20000, 300);
    if (!rt) throw new Error('host 未就绪');
    const health = await fetchJson(rt.hostPort, '/api/health', '', {});
    if (health.status !== 200) throw new Error('host health 失败');
    const ctx = await waitFor(async () => {
      const x = await fetchJson(rt.hostPort, '/api/context', rt.token, {});
      return x.json && x.json.attached ? x.json : null;
    }, timeoutMs, 500);
    if (!ctx) throw new Error('客户端未注入');
    result.attached = true;

    const plan = await fetchJson(rt.hostPort, '/api/market/plan?slug=' + encodeURIComponent(slug) + '&source=' + encodeURIComponent(source), rt.token, {});
    if (!plan.json || !plan.json.ok) throw new Error('解析安装计划失败: ' + (plan.json && plan.json.error || plan.text.slice(0, 120)));
    if (plan.json.result && plan.json.result.blocked) throw new Error(plan.json.result.blockedReason || '安装计划被阻断');

    const installed = await fetchJson(rt.hostPort, '/api/market/install', rt.token, { method: 'POST', body: JSON.stringify({ slug, source }), timeout: 180000 });
    if (!installed.json || !installed.json.ok) throw new Error('安装失败: ' + (installed.json && installed.json.error || installed.text.slice(0, 120)));
    result.install = true;

    const waitLoaded = async () => {
      const p = await fetchJson(rt.hostPort, '/api/plugins', rt.token, {});
      if (!p.json || !p.json.ok) return null;
      const rec = (p.json.plugins || []).find((x) => x.slug === slug);
      const loaded = (p.json.runtime && p.json.runtime.loaded || []).includes(slug);
      const status = p.json.runtime && p.json.runtime.statuses && p.json.runtime.statuses[slug] || null;
      return rec && loaded ? { rec, loaded, status, plugins: p.json } : null;
    };
    let got = await waitFor(waitLoaded, Math.min(35000, timeoutMs), 500);
    if (!got) {
      // require_restart 插件可能不触发页面 reload；按插件声明处理，必要时重启客户端再等一次。
      const p = await fetchJson(rt.hostPort, '/api/plugins', rt.token, {});
      const rec = p.json && (p.json.plugins || []).find((x) => x.slug === slug);
      if (rec && rec.requireRestart) {
        result.requireRestart = true;
        await fetchJson(rt.hostPort, '/api/client/start', rt.token, { method: 'POST', body: '{}', timeout: 60000 });
        const reattached = await waitFor(async () => {
          const c = await fetchJson(rt.hostPort, '/api/context', rt.token, {});
          return c.json && c.json.attached ? c.json : null;
        }, timeoutMs, 500);
        if (!reattached) throw new Error('require_restart 插件重启客户端后未重新注入');
        got = await waitFor(waitLoaded, timeoutMs, 500);
      }
    }
    const p = await fetchJson(rt.hostPort, '/api/plugins', rt.token, {});
    const rec = p.json && (p.json.plugins || []).find((x) => x.slug === slug);
    if (!rec) throw new Error('插件记录不存在');
    result.version = rec.version;
    result.status = p.json.runtime && p.json.runtime.statuses && p.json.runtime.statuses[slug] || null;
    result.loaded = !!(p.json.runtime && (p.json.runtime.loaded || []).includes(slug));
    if (!result.loaded) throw new Error('插件未加载');
    const ctx2 = await fetchJson(rt.hostPort, '/api/context', rt.token, {});
    if (!ctx2.json || !ctx2.json.attached) throw new Error('页面检查前客户端未注入');
    result.clientVersion = ctx2.json.clientVersion || null;
    result.page = await pageState(ctx2.json.cdpPort);
    if (!result.page || !result.page.page) throw new Error('页面检查失败: ' + (result.page && result.page.error || '未知'));
    if (!(result.page.root > 0)) throw new Error('页面 root 为空');
    if (result.page.mask) throw new Error('启动遮罩未消失');
    result.ok = true;
  } catch (e) {
    result.error = String((e && e.message) || e);
  } finally {
    result.durationMs = Date.now() - started;
    try { if (child) stopHost(child); } catch {}
    try { killProcesses(); } catch {}
    if (!keep) { try { rmSync(dataDir, { recursive: true, force: true }); } catch {} }
  }
  return result;
}

async function main() {
  const plugins = String(arg('plugins', '')).split(',').map((s) => s.trim()).filter(Boolean);
  if (!plugins.length) {
    console.error('用法: node scripts/compat-isolated.mjs --plugins slug1,slug2 [--source URL] [--timeout 60000] [--keep] [--strict]');
    process.exit(2);
  }
  const source = arg('source', DEFAULT_SOURCE);
  const timeoutMs = Number(arg('timeout', '60000')) || 60000;
  const keep = has('keep');
  const strict = has('strict');
  const reportDir = join(ROOT, 'runtime', 'compat-isolated', new Date().toISOString().replace(/[:.]/g, '-'));
  mkdirSync(reportDir, { recursive: true });
  const results = [];
  console.log('隔离兼容性复测：' + plugins.length + ' 个插件');
  for (const slug of plugins) {
    process.stdout.write('  ' + slug + ' ... ');
    const r = await runOne(slug, source, timeoutMs, keep, reportDir);
    results.push(r);
    console.log((r.ok ? 'PASS' : 'FAIL') + (r.error ? ' (' + r.error + ')' : ''));
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  let gitCommit = '';
  try { const g = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }); gitCommit = String(g.stdout || '').trim(); } catch (e) {}
  const clientVersion = results.map((r) => r.clientVersion).find(Boolean) || String(arg('client-version', '').trim()) || null;
  const summary = {
    generatedAt: new Date().toISOString(),
    frameworkVersion: pkg.version,
    gitCommit: gitCommit,
    clientVersion: clientVersion,
    source,
    total: results.length,
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results
  };
  writeFileSync(join(reportDir, 'report.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  const lines = ['# 隔离兼容性复测', '', '- 时间: ' + summary.generatedAt, '- 框架: ' + summary.frameworkVersion + '（' + (summary.gitCommit || '-') + '）', '- 客户端: ' + (summary.clientVersion || '-'), '- 源: ' + source, '- 结果: ' + summary.passed + ' / ' + summary.total + ' 通过', '', '| 插件 | 结果 | 版本 | 备注 |', '|---|---|---|---|'];
  for (const r of results) lines.push('| ' + r.slug + ' | ' + (r.ok ? '✅' : '❌') + ' | ' + (r.version || '-') + ' | ' + (r.error || (r.loaded ? 'loaded' : '-')) + ' |');
  writeFileSync(join(reportDir, 'report.md'), lines.join('\n') + '\n', 'utf8');
  console.log('\n报告: ' + join(reportDir, 'report.md'));
  if (strict && summary.failed) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
