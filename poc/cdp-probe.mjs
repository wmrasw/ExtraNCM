#!/usr/bin/env node
/**
 * poc/cdp-probe.mjs — Phase-0 可行性探针（只读，不改客户端任何文件）
 *
 * 目的：验证本机网易云客户端是否接受 --remote-debugging-port，并读取：
 *   - 客户端版本（window.APP_CONF.appver / UA）
 *   - 页面原生桥 window.channel 的函数清单
 *   - dbg.Command、body 是否就绪、视口大小等注入前提
 *
 * 用法：
 *   node poc/cdp-probe.mjs                 # 客户端未运行时：带调试端口启动并探测（不关闭它）
 *   node poc/cdp-probe.mjs --restart       # 客户端正在运行时：经你确认后关闭并重启（会中断播放）
 *   node poc/cdp-probe.mjs --port 9223     # 指定端口
 *
 * 说明：不写 Program Files、不改任何签名文件、不注入持久脚本；仅通过 CDP 执行一次表达式。
 */
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const portArg = args.find((a) => a.startsWith('--port=')) || args[args.indexOf('--port') + 1];
const port = Number(portArg || 9223);
const restart = args.includes('--restart');
const EXE = 'C:\\Program Files\\Netease\\CloudMusic\\cloudmusic.exe';

function processes() {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process | Where-Object {$_.Name -eq 'cloudmusic.exe'} | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress"
    ], { encoding: 'utf8' });
    const j = JSON.parse(out || '[]');
    return Array.isArray(j) ? j : [j];
  } catch { return []; }
}
async function httpJson(url, timeoutMs = 1500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}
function rpc(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    const send = (method, params = {}) => new Promise((res, rej) => {
      const mid = ++id; pending.set(mid, { res, rej });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id).res(m); pending.delete(m.id); }
      else if (m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged') { /* ignore */ }
    };
    ws.onerror = (e) => reject(e);
    ws.onopen = async () => {
      try {
        await send('Runtime.enable').catch(() => {});
        const expr = `(() => {
          const out = { url: location.href, title: document.title, readyState: document.readyState,
            body: !!document.body, w: innerWidth, h: innerHeight,
            appver: (window.APP_CONF && window.APP_CONF.appver) || null,
            ua: navigator.userAgent,
            hasChannel: typeof window.channel,
            channelKeys: window.channel ? Object.keys(window.channel) : [],
            hasDbg: typeof window.dbg,
            hasBetterncm: typeof window.betterncm };
          try { out.commands = window.dbg && window.dbg.Command ? Object.keys(window.dbg.Command).slice(0, 40) : []; } catch (e) { out.commandsError = String(e); }
          return JSON.stringify(out);
        })()`;
        const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
        resolve(r.result && r.result.result ? r.result.result.value : r);
      } catch (e) { reject(e); } finally { ws.close(); }
    };
  });
}

const main = async () => {
  const before = processes();
  if (before.length) {
    if (!restart) {
      console.log('[poc] 网易云正在运行（PID: ' + before.map((p) => p.ProcessId).join(', ') + '）。');
      console.log('[poc] 带 CDP 的注入要求客户端以 --remote-debugging-port 启动；请先退出网易云，或加 --restart 让本脚本重启它（会中断播放）。');
      process.exitCode = 2; return;
    }
    console.log('[poc] --restart：关闭现有客户端…');
    try { execFileSync('powershell.exe', ['-NoProfile', '-Command', "Get-Process cloudmusic -ErrorAction SilentlyContinue | Stop-Process -Force"], { stdio: 'ignore' }); } catch {}
    await sleep(2500);
  }
  console.log('[poc] 启动: ' + EXE + ' --remote-debugging-port=' + port);
  const child = spawn(EXE, ['--remote-debugging-port=' + port], { detached: true, stdio: 'ignore' });
  child.unref();

  let version = null;
  for (let i = 0; i < 40 && !version; i++) {
    await sleep(500);
    version = await httpJson('http://127.0.0.1:' + port + '/json/version');
  }
  if (!version) { console.log('[poc] ✗ 调试端口未就绪（客户端可能拦截了该开关，或启动失败）。'); process.exitCode = 1; return; }
  console.log('[poc] ✓ CDP 可用: ' + JSON.stringify(version));

  let targets = null;
  for (let i = 0; i < 20 && !targets?.length; i++) {
    await sleep(500);
    targets = await httpJson('http://127.0.0.1:' + port + '/json/list');
  }
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) { console.log('[poc] ✗ 没有 page target: ' + JSON.stringify(targets)); process.exitCode = 1; return; }
  console.log('[poc] page target: ' + page.url + ' | ' + page.title);
  const result = await rpc(page.webSocketDebuggerUrl);
  console.log('[poc] 页面信息: ' + result);
  console.log('[poc] 完成（客户端保持运行）。');
};
main().catch((e) => { console.error('[poc] 失败:', e); process.exitCode = 1; });
