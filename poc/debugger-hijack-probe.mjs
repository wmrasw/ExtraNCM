// 可行性实验：CDP Debugger 在 chunk 执行前改写脚本（无需 webpackJsonp hook）
import { writeFileSync } from 'node:fs';
const PORT = Number(process.argv[2] || 0);
const MODE = String(process.argv[3] || 'noop');
const MARKER = '\n;try{window.__HIJACK_TEST__=(window.__HIJACK_TEST__||0)+1;}catch(e){};';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function httpJSON(url) { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); return r.ok ? r.json() : null; }
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map(); const listeners = [];
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(String(m.id))) { const p = pending.get(String(m.id)); pending.delete(String(m.id)); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; } listeners.forEach((fn) => { try { fn(m); } catch (e) {} }); };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({ send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(String(id), { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }), on: (fn) => listeners.push(fn), close: () => ws.close() });
  });
}
async function main() {
  const targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) throw new Error('no page');
  const cdp = await connect(page.webSocketDebuggerUrl);
  const stats = { mode: MODE, paused: 0, applied: 0, failed: 0, urls: [], sourceBytes: 0, errors: [], pageErrors: 0, marker: null, rootChildren: null, readyState: null };
  const scripts = new Map();
  cdp.on((m) => {
    if (m.method === 'Debugger.scriptParsed') scripts.set(m.params.scriptId, m.params.url || '');
    if (m.method === 'Runtime.exceptionThrown') stats.pageErrors++;
    if (m.method === 'Debugger.paused') {
      stats.paused++;
      stats.pauseLines = stats.pauseLines || [];
      if (stats.pauseLines.length < 8) stats.pauseLines.push((((m.params.callFrames || [])[0] || {}).location || {}).lineNumber);
      (async () => {
        const frame = (m.params.callFrames || [])[0] || {};
        const scriptId = frame.location && frame.location.scriptId;
        const url = (frame.url || (scriptId && scripts.get(scriptId)) || '');
        try {
          const src = await cdp.send('Debugger.getScriptSource', { scriptId: scriptId });
          let code = src.scriptSource || '';
          stats.sourceBytes += code.length;
          if (MODE === 'append') code = code + MARKER;
          if (MODE === 'prepend') code = MARKER + '\n' + code;
          if (MODE === 'noop') code = code;
          const setRes = await cdp.send('Debugger.setScriptSource', { scriptId: scriptId, scriptSource: code });
          stats.setResKeys = stats.setResKeys || Object.keys(setRes || {});
          stats.setResSample = stats.setResSample || JSON.stringify(setRes || {}).slice(0, 200);
          stats.statuses = stats.statuses || {};
          const st = (setRes && setRes.status) || 'unknown';
          stats.statuses[st] = (stats.statuses[st] || 0) + 1;
          if (st !== 'Ok') { stats.failed++; if (stats.errors.length < 8) stats.errors.push('status ' + st + ' @ ' + url.slice(0, 60)); }
          else stats.applied++;
          if (stats.urls.length < 12) stats.urls.push({ url: url.slice(0, 140), len: code.length });
        } catch (e) {
          stats.failed++;
          if (stats.errors.length < 8) stats.errors.push(String(e.message || e).slice(0, 180));
        } finally {
          try { await cdp.send('Debugger.resume'); } catch (e) {}
        }
      })();
    }
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Debugger.enable');
  const bp = await cdp.send('Debugger.setBreakpointByUrl', { lineNumber: 0, columnNumber: 0, urlRegex: '^orpheus://orpheus/pub/hybrid/.*\\.js$' });
  console.log('breakpoint:', JSON.stringify(bp));
  await cdp.send('Page.reload', { ignoreCache: false });
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    try {
      const r = await cdp.send('Runtime.evaluate', { expression: 'JSON.stringify({ready:document.readyState,root:(document.getElementById("root")||{}).children?document.getElementById("root").children.length:-1})', returnByValue: true });
      const v = JSON.parse(r.result.value);
      if (v.ready === 'complete' && v.root > 0) { stats.readyState = v.ready; stats.rootChildren = v.root; break; }
      stats.readyState = v.ready; stats.rootChildren = v.root;
    } catch (e) {}
  }
  await sleep(2000);
  try {
    const r = await cdp.send('Runtime.evaluate', { expression: 'JSON.stringify({marker:window.__HIJACK_TEST__||0, root:(document.getElementById("root")||{}).children?document.getElementById("root").children.length:-1, ready:document.readyState})', returnByValue: true });
    const v = JSON.parse(r.result.value);
    stats.marker = v.marker; stats.rootChildren = v.root; stats.readyState = v.ready;
  } catch (e) {}
  try { await cdp.send('Debugger.disable'); } catch (e) {}
  cdp.close();
  writeFileSync('poc/artifacts/debugger-hijack-' + MODE + '.json', JSON.stringify(stats, null, 2));
  console.log(JSON.stringify(stats, null, 2).slice(0, 5000));
}
main().catch((e) => { console.error('probe failed:', e); process.exit(1); });
