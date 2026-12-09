// 稳定性 soak：轮询 host/注入/页面/插件运行状态，异常时记录并可触发恢复。
// 用法:
//   node scripts/soak.mjs --hours 24 --interval 30
//   node scripts/soak.mjs --minutes 2 --interval 5
import { readFileSync, appendFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const RUNTIME_FILE = join(process.cwd(), 'runtime', 'runtime.json');
const LOG_FILE = join(process.cwd(), 'runtime', 'soak.log');
const REPORT_FILE = join(process.cwd(), 'runtime', 'soak-last.json');

const args = process.argv.slice(2);
function arg(name, def) { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] ? args[i + 1] : def; }
function flag(name) { return args.indexOf('--' + name) >= 0; }
const minutes = Number(arg('minutes', '0')) || 0;
const hours = Number(arg('hours', minutes ? '0' : '24')) || 0;
const durationMs = (minutes ? minutes : hours * 60) * 60 * 1000;
const intervalMs = Math.max(2000, Number(arg('interval', '30')) * 1000);
const autoRecover = !flag('no-recover');

mkdirSync(join(process.cwd(), 'runtime'), { recursive: true });
function stamp() { return new Date().toISOString(); }
function log(line) {
  const msg = '[' + stamp() + '] ' + line;
  console.log(msg);
  try { appendFileSync(LOG_FILE, msg + '\n', 'utf8'); } catch {}
}
function readRuntime() { return JSON.parse(readFileSync(RUNTIME_FILE, 'utf8')); }

async function host(path, opts) {
  const rt = readRuntime();
  const r = await fetch('http://127.0.0.1:' + rt.hostPort + path, Object.assign({ headers: { 'x-extrancm-token': rt.token, 'content-type': 'application/json' } }, opts || {}));
  const j = await r.json();
  if (!j) throw new Error('empty response');
  if (j.ok === false) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}
function unwrap(j) { return j && Object.prototype.hasOwnProperty.call(j, 'result') ? j.result : j; }

async function pageState(port) {
  const list = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(5000) })).json();
  const page = (list || []).find((t) => t.type === 'page' && String(t.url || '').includes('/pub/app.html')) || (list || []).find((t) => t.type === 'page');
  if (!page || !page.webSocketDebuggerUrl) throw new Error('找不到 app.html target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('websocket failed')); });
  const out = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CDP timeout')), 8000);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (!m.id) return;
      clearTimeout(timer);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: "JSON.stringify({root:(document.getElementById('root')||{}).children?document.getElementById('root').children.length:-1,mask:!!document.getElementById('__extrancm_boot_mask__'),plugins:Object.keys(window.loadedPlugins||{})})", returnByValue: true } }));
  });
  try { ws.close(); } catch {}
  return JSON.parse(out.result.value);
}

const startedAt = Date.now();
const failures = [];
const warnings = [];
let checks = 0;
let attachFailures = 0;
let bootFailures = 0;
let missingFailures = 0;
let lastCtx = null;

async function check() {
  checks++;
  let ctx = null;
  let plugins = null;
  try { ctx = unwrap(await host('/api/context')) || null; lastCtx = ctx; }
  catch (e) { failures.push({ at: stamp(), type: 'host-unavailable', error: String(e.message || e) }); log('FAIL host-unavailable: ' + (e.message || e)); return; }
  const running = !!(ctx && (ctx.clientRunning || (ctx.client && ctx.client.running)));
  if (!running) { warnings.push(stamp() + ' client-not-running'); log('WARN 客户端未运行（soak 继续）'); return; }
  if (!ctx.attached) {
    attachFailures++;
    log('FAIL 客户端运行但未注入 (' + attachFailures + ')');
    if (attachFailures >= 3) failures.push({ at: stamp(), type: 'not-attached', count: attachFailures });
    return;
  }
  attachFailures = 0;
  try { plugins = unwrap(await host('/api/plugins')) || null; } catch (e) { failures.push({ at: stamp(), type: 'plugins-api', error: String(e.message || e) }); log('FAIL plugins-api: ' + (e.message || e)); return; }
  const all = (plugins && plugins.plugins) || [];
  const expected = all.filter((p) => p.ok && p.entry && !p.disabled && !p.nativePlugin).map((p) => p.slug);
  const runtimeLoaded = (plugins && plugins.runtime && plugins.runtime.loaded) || [];
  const missing = expected.filter((slug) => runtimeLoaded.indexOf(slug) < 0);
  let ps = null;
  try { ps = await pageState(ctx.cdpPort); } catch (e) { log('WARN page-state: ' + (e.message || e)); }
  if (ps) {
    if (ps.mask) log('WARN boot mask present');
    if (ps.root < 1) {
      bootFailures++;
      log('FAIL 页面 root 为空 (' + bootFailures + ')');
      if (bootFailures >= 2 && autoRecover) {
        try { await host('/api/runtime/recover', { method: 'POST', body: '{}' }); log('RECOVER 已请求 host 恢复'); } catch (e) { log('RECOVER 请求失败: ' + (e.message || e)); }
      }
    } else { bootFailures = 0; }
    if (ps.plugins && ps.plugins.length) {
      const pageMissing = expected.filter((slug) => ps.plugins.indexOf(slug) < 0);
      if (pageMissing.length) log('WARN 页面未加载: ' + pageMissing.join(','));
    }
  }
  if (missing.length) {
    missingFailures++;
    log('WARN runtime 未上报 loaded: ' + missing.join(',') + ' (' + missingFailures + ')');
    if (missingFailures >= 3) failures.push({ at: stamp(), type: 'plugins-not-loaded', missing });
  } else { missingFailures = 0; }
  let hij = null;
  try { hij = unwrap(await host('/api/hijacks')) || null; } catch (e) { log('WARN hijacks-api: ' + (e.message || e)); }
  if (hij && Array.isArray(hij.errors) && hij.errors.length) {
    failures.push({ at: stamp(), type: 'hijack-errors', errors: hij.errors });
    log('FAIL hijack errors: ' + JSON.stringify(hij.errors));
  }
  log('OK check=' + checks + ' attached root=' + (ps ? ps.root : '?') + ' plugins=' + runtimeLoaded.length + '/' + expected.length);
}

log('soak 开始: duration=' + (durationMs / 60000) + 'min interval=' + (intervalMs / 1000) + 's recover=' + autoRecover);
while (Date.now() - startedAt < durationMs) {
  await check();
  const left = durationMs - (Date.now() - startedAt);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, left)));
}
const report = { startedAt: new Date(startedAt).toISOString(), endedAt: stamp(), checks, failures, warnings: warnings.slice(0, 50), autoRecover };
writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2) + '\n', 'utf8');
log('soak 结束: checks=' + checks + ' failures=' + failures.length + ' report=' + REPORT_FILE);
if (failures.length) process.exitCode = 1;
