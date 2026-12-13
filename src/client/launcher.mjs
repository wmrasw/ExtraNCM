// 网易云客户端启动与探测（Windows）
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import { dirname } from 'node:path';

const CANDIDATES = [
  process.env.NCM_PATH,
  'C:/Program Files/Netease/CloudMusic/cloudmusic.exe',
  'C:/Program Files (x86)/Netease/CloudMusic/cloudmusic.exe',
  'D:/CloudMusic/cloudmusic.exe',
  'E:/CloudMusic/cloudmusic.exe'
].filter(Boolean);

function registryClientPaths() {
  if (process.platform !== 'win32') return [];
  const keys = [
    'HKLM\\Software\\WOW6432Node\\Netease\\cloudmusic',
    'HKLM\\Software\\Netease\\cloudmusic',
    'HKCU\\Software\\Netease\\cloudmusic'
  ];
  const out = [];
  keys.forEach(function (key) {
    try {
      const text = execFileSync('reg', ['query', key, '/v', 'install_dir'], { encoding: 'utf8', windowsHide: true });
      const line = String(text || '').split(/\r?\n/).find(function (l) { return /\binstall_dir\b/i.test(l); });
      if (!line) return;
      const parts = line.trim().split(/\s{2,}/);
      const dir = parts[parts.length - 1];
      if (dir) out.push(dir.replace(/[\\/]+$/, '') + '\\cloudmusic.exe');
    } catch (e) {}
  });
  return out;
}

export function findClientPath(configuredPath) {
  const candidates = [];
  if (configuredPath) candidates.push(String(configuredPath));
  candidates.push(...CANDIDATES);
  candidates.push(...registryClientPaths());
  const seen = new Set();
  for (const p of candidates) {
    const key = String(p || '').trim();
    if (!key || seen.has(key.toLowerCase())) continue;
    seen.add(key.toLowerCase());
    if (existsSync(key)) return key.replace(/\\/g, '/');
  }
  return null;
}

let processCache = { at: 0, running: false, pids: [] };

function parsePids(out) {
  return String(out || '').split(/\r?\n/).map((line) => {
    const m = line.match(/^"[^"]+","(\d+)"/);
    return m ? Number(m[1]) : null;
  }).filter((x) => Number.isInteger(x) && x > 0);
}

export function getClientProcessCache() { return processCache; }

export async function refreshClientProcess() {
  if (process.platform !== 'win32') {
    processCache = { at: Date.now(), running: false, pids: [] };
    return processCache;
  }
  return new Promise(function (resolve) {
    execFile('tasklist', ['/FI', 'IMAGENAME eq cloudmusic.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }, function (err, stdout) {
      const out = String(stdout || '');
      const running = !err && /cloudmusic\.exe/i.test(out);
      processCache = { at: Date.now(), running: running, pids: running ? parsePids(out) : [] };
      resolve(processCache);
    });
  });
}

export function isClientRunningAsync() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise(function (resolve) {
    execFile('tasklist', ['/FI', 'IMAGENAME eq cloudmusic.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }, function (err, stdout) {
      resolve(!err && /cloudmusic\.exe/i.test(String(stdout || '')));
    });
  });
}

export function isClientRunning() {
  if (process.platform !== 'win32') return false;
  if (processCache.at) return processCache.running;
  try {
    const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq cloudmusic.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
    const running = /cloudmusic\.exe/i.test(out);
    processCache = { at: Date.now(), running: running, pids: running ? parsePids(out) : [] };
    return running;
  } catch { return false; }
}

export function killClient() {
  if (process.platform !== 'win32') return false;
  try {
    execFileSync('taskkill', ['/IM', 'cloudmusic.exe', '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    return true;
  } catch { return false; }
}

export function listClientPids() {
  if (process.platform !== 'win32') return [];
  if (processCache.at) return processCache.pids;
  try {
    const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq cloudmusic.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
    const pids = parsePids(out);
    processCache = { at: Date.now(), running: pids.length > 0, pids: pids };
    return pids;
  } catch { return []; }
}

export function pickPort() {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => resolve(9223));
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

export function startClientInjected({ exe, port, extraArgs }) {
  const args = ['--remote-debugging-port=' + port].concat(Array.isArray(extraArgs) ? extraArgs : []);
  // 不要继承 host 的 app\<version> 工作目录；否则客户端内嵌 Chromium 会把 debug.log 写进版本目录。
  const child = spawn(exe, args, { detached: true, stdio: 'ignore', cwd: dirname(exe) });
  child.unref();
  return child.pid;
}

export function findClientDebugPort() {
  if (process.platform !== 'win32') return Promise.resolve(null);
  return new Promise(function (resolve) {
    execFile('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='cloudmusic.exe'\" | Select-Object -ExpandProperty CommandLine"], { windowsHide: true, timeout: 3000 }, function (err, stdout) {
      if (err) { resolve(null); return; }
      const m = String(stdout || '').match(/--remote-debugging-port=(\d+)/);
      if (!m) { resolve(null); return; }
      const port = Number(m[1]);
      if (!port) { resolve(null); return; }
      cdpAlive(port).then(function (alive) { resolve(alive ? port : null); }).catch(function () { resolve(null); });
    });
  });
}

export async function cdpAlive(port, timeoutMs = 1500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/json/version', { signal: ac.signal });
    return r.ok;
  } catch { return false; } finally { clearTimeout(t); }
}
