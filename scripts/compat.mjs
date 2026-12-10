// 兼容巡检：连到已开调试端口的客户端，采集版本/全局/选择器命中数。
// 用法：npm run compat   （需要先 poc/restart-debug.ps1）
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

const PORT = Number(process.env.CDP_PORT || 9223);
const OUT_DIR = 'docs/compatibility';

async function httpJSON(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 2000);
  try { const r = await fetch(url, { signal: ac.signal }); return r.ok ? r.json() : null; } catch { return null; } finally { clearTimeout(t); }
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(String(m.id))) {
        const p = pending.get(String(m.id)); pending.delete(String(m.id));
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(String(id), { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }),
      close: () => ws.close()
    });
  });
}

async function main() {
  const selectors = JSON.parse(readFileSync('data/selectors.json', 'utf8'));
  const targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) { console.error('无法连接客户端：请先用 poc/restart-debug.ps1 启动调试端口'); process.exit(2); }
  const cdp = await connect(page.webSocketDebuggerUrl);
  const expr = '(function(){'
    + ' var q = function(s){ try { return document.querySelectorAll(s).length; } catch(e) { return -1; } };'
    + ' return { appver: (window.APP_CONF && window.APP_CONF.appver) || null,'
    + '   packageVersion: (window.APP_CONF && window.APP_CONF.packageVersion) || null,'
    + '   ua: navigator.userAgent, react: window.React ? window.React.version : null,'
    + '   channelKeys: window.channel ? Object.keys(window.channel).length : 0,'
    + '   dbgCommands: window.dbg && window.dbg.Command ? Object.keys(window.dbg.Command).length : 0,'
    + '   webpackJsonp: !!window.webpackJsonp, ready: document.readyState, w: innerWidth, h: innerHeight,'
    + '   selectors: ' + JSON.stringify(selectors.probes) + '.reduce(function(acc, s){ acc[s] = q(s); return acc; }, {})'
    + ' }; })()';
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  cdp.close();
  const data = r.result.value;
  data.cef = (await httpJSON('http://127.0.0.1:' + PORT + '/json/version') || {}).Browser || null;
  data.capturedAt = new Date().toISOString();
  data.port = PORT;
  mkdirSync(OUT_DIR, { recursive: true });
  const file = OUT_DIR + '/snapshot-' + String(data.appver || 'unknown').replace(/[^0-9A-Za-z._-]/g, '_') + '.json';
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log('appver :', data.appver, '| CEF:', data.cef);
  console.log('react  :', data.react, '| channel:', data.channelKeys, '| dbg.Command:', data.dbgCommands);
  console.log('selectors:');
  for (const [s, n] of Object.entries(data.selectors)) console.log('  ' + (n > 0 ? 'OK ' : '-- ') + n + '  ' + s);
  console.log('snapshot:', file);
}

main().catch((e) => { console.error('compat failed:', e); process.exit(1); });
