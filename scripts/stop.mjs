// 停止后台框架：优先 /api/host/shutdown 优雅退出（释放 host.lock），再兜底清理所有 node src/main.mjs 进程
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pidAlive } from '../src/host/singleton.mjs';

function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
function readJSON(file) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { return null; } }
function killAll() {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/frameworks.ps1', '-Kill'], { encoding: 'utf8', windowsHide: true });
  return ((r && r.stdout) || '').trim();
}

const FILE = 'runtime/runtime.json';
const localAppData = process.env.LOCALAPPDATA || join(process.cwd(), 'runtime');
const sharedLock = readJSON(join(localAppData, 'ExtraNCM', 'host.lock'));
const runtimeFiles = Array.from(new Set([sharedLock && sharedLock.runtimeFile, join(process.cwd(), FILE)].filter(Boolean)));
let graceful = false;
for (const runtimeFile of runtimeFiles) {
  const rt = readJSON(runtimeFile);
  if (!rt || !rt.pid || !rt.hostPort || !rt.token || !pidAlive(rt.pid)) continue;
  try {
    const r = await fetch('http://127.0.0.1:' + rt.hostPort + '/api/host/shutdown', {
      method: 'POST', headers: { 'x-extrancm-token': rt.token }, signal: AbortSignal.timeout(1000)
    });
    if (r.ok) {
      const end = Date.now() + 3000;
      while (Date.now() < end && pidAlive(rt.pid)) await sleep(100);
      if (!pidAlive(rt.pid)) { console.log('已优雅停止框架 (pid ' + rt.pid + ')'); graceful = true; break; }
    }
  } catch (e) {}
}

const out = process.platform === 'win32' ? killAll() : '';
if (out) { console.log('已停止框架：'); console.log(out); process.exit(0); }
if (graceful) process.exit(0);

let pid = 0;
if (existsSync(FILE)) {
  try { pid = JSON.parse(readFileSync(FILE, 'utf8')).pid || 0; } catch (e) {}
}
if (pid) {
  if (process.platform === 'win32') {
    const r = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'inherit' });
    console.log(r.status === 0 ? '已停止框架 (pid ' + pid + ')' : '停止失败，可能已经退出');
  } else {
    try { process.kill(pid); console.log('已停止框架 (pid ' + pid + ')'); } catch (e) { console.log('停止失败，可能已经退出'); }
  }
} else {
  console.log('没有运行中的框架');
}
