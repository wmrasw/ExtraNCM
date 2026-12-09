import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';

const EXE = 'C:\\Program Files\\Netease\\CloudMusic\\cloudmusic.exe';
const PORT = 9223;
const OUT = path.join(import.meta.dirname, 'artifacts');
const KEEP = process.argv.includes('--keep');
fs.mkdirSync(OUT, { recursive: true });

const json = (o) => JSON.stringify(o, null, 2);
let childPid = null;

async function httpJSON(url, timeoutMs = 2000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    const pending = new Map();
    const listeners = [];
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result);
        return;
      }
      listeners.forEach((fn) => { try { fn(m); } catch {} });
    };
    ws.onerror = () => reject(new Error('websocket error'));
    ws.onopen = () => {
      const send = (method, params) => new Promise((res, rej) => {
        const id = ++seq; pending.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id, method, params: params || {} }));
      });
      resolve({ ws, send, on: (fn) => listeners.push(fn), close: () => ws.close() });
    };
  });
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result ? r.result.value : undefined;
}

async function main() {
  const report = { startedAt: new Date().toISOString(), steps: {}, checks: {} };

  // 1. launch
  console.log('[poc] launching client with --remote-debugging-port=' + PORT);
  const child = spawn(EXE, ['--remote-debugging-port=' + PORT], { detached: true, stdio: 'ignore' });
  childPid = child.pid; child.unref();
  report.steps.launch = { pid: childPid, exe: EXE, port: PORT };

  // 2. wait for CDP
  let version = null;
  for (let i = 0; i < 60 && !version; i++) { await sleep(500); version = await httpJSON('http://127.0.0.1:' + PORT + '/json/version'); }
  report.checks.cdpAvailable = !!version;
  report.steps.cdpVersion = version || null;
  if (!version) { console.log('[poc] FAIL: CDP endpoint not available'); console.log(json(report)); process.exitCode = 1; return; }

  // 3. targets
  let targets = null;
  for (let i = 0; i < 30 && !(targets && targets.length); i++) { await sleep(500); targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list'); }
  const page = (targets || []).find((t) => t.type === 'page');
  report.steps.targets = (targets || []).map((t) => ({ type: t.type, url: t.url, title: t.title }));
  report.checks.pageTarget = !!page;
  if (!page) { console.log('[poc] FAIL: no page target'); console.log(json(report)); process.exitCode = 1; return; }

  // 4. connect + baseline
  const cdp = await connect(page.webSocketDebuggerUrl);
  await cdp.send('Runtime.enable').catch(() => {});
  await cdp.send('Page.enable').catch(() => {});
  const baselineExpr = '(() => { const q = (s) => { try { return document.querySelector(s) ? 1 : 0; } catch (e) { return -1; } };'
    + ' return { url: location.href, title: document.title, readyState: document.readyState, body: !!document.body,'
    + ' w: innerWidth, h: innerHeight, appver: (window.APP_CONF && window.APP_CONF.appver) || null,'
    + ' appConf: typeof window.APP_CONF, ua: navigator.userAgent,'
    + ' channel: window.channel ? Object.keys(window.channel) : null, dbg: typeof window.dbg,'
    + ' dbgCommands: window.dbg && window.dbg.Command ? Object.keys(window.dbg.Command).length : 0,'
    + ' react: window.React ? window.React.version : null, webpackJsonp: !!window.webpackJsonp,'
    + ' sel: { oldSettingIcon: q(".cmd-icon-setting"), oldMainPlayer: q("#main-player"),'
    + '   leftScroll: q("[class^=LeftScrollContainer_]"), rightContainer: q("[class^=RightContainer_]"),'
    + '   appScroll: q("[class^=AppScrollContainer_]"), playerContainer: q("[class^=DefaultPlayerContainer_]"),'
    + '   miniModeBar: q("[class^=MiniModeIconBar_]") } }; })()';
  report.steps.baseline = await evaluate(cdp, baselineExpr);

  // 5. document-start injection test
  const knockSrc = '(function(){ window.__KNOCK__ = { at: Date.now(), perf: performance.now(), ready: document.readyState, hasBody: !!document.body, hasDocumentElement: !!document.documentElement, url: location.href }; })();';
  const inj = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: knockSrc });
  report.steps.addScript = inj;
  await cdp.send('Page.reload', { ignoreCache: false });
  let knock = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try {
      const r = await evaluate(cdp, '({ ready: document.readyState, knock: window.__KNOCK__ || null, navStart: performance.timing ? performance.timing.navigationStart : null, domLoading: performance.timing ? performance.timing.domLoading : null })');
      if (r && r.knock && r.ready === 'complete') { knock = r; break; }
      if (r && r.knock) knock = r;
    } catch {}
  }
  report.steps.knock = knock;
  report.checks.documentStartInjection = !!(knock && knock.knock);
  if (knock && knock.knock && knock.navStart) {
    report.checks.injectedBeforePageScripts = knock.knock.at >= knock.navStart;
    report.checks.injectedBeforeDomLoading = knock.domLoading ? knock.knock.at <= knock.domLoading : null;
    report.checks.bodyAtInjection = knock.knock.hasBody;
  }

  // 6. DOM injection + screenshot
  const domInject = await evaluate(cdp, '(() => { let el = document.getElementById("__knock_badge__"); if (!el) { el = document.createElement("div"); el.id = "__knock_badge__"; el.textContent = "KNOCK OK"; el.style.cssText = "position:fixed;left:12px;top:12px;z-index:2147483647;background:#1db954;color:#000;font:bold 12px/1.4 sans-serif;padding:6px 10px;border-radius:6px;"; document.body.appendChild(el); } return !!el.isConnected; })()');
  report.checks.domInjection = domInject;
  try {
    const shot = await Promise.race([
      cdp.send('Page.captureScreenshot', { format: 'png' }),
      sleep(8000).then(() => { throw new Error('screenshot timeout'); }),
    ]);
    fs.writeFileSync(path.join(OUT, 'after-inject.png'), Buffer.from(shot.data, 'base64'));
    report.checks.screenshot = true;
  } catch (e) { report.checks.screenshot = false; report.steps.screenshotError = String(e.message || e); }

  fs.writeFileSync(path.join(OUT, 'poc-report.json'), json(report));
  console.log(json(report));
  cdp.close();
  if (!KEEP) console.log('[poc] client left running on purpose (pid ' + childPid + '), use --keep to suppress this note');
}

main().catch((e) => { console.error('[poc] ERROR', e); process.exitCode = 1; });
