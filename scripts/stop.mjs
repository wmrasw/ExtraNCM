// 停止后台框架：清理所有 node src/main.mjs 进程（含遗留进程）
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

function killAll() {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/frameworks.ps1', '-Kill'], { encoding: 'utf8', windowsHide: true });
  return ((r && r.stdout) || '').trim();
}

const FILE = 'runtime/runtime.json';
let pid = 0;
if (existsSync(FILE)) {
  try { pid = JSON.parse(readFileSync(FILE, 'utf8')).pid || 0; } catch {}
}
const out = process.platform === 'win32' ? killAll() : '';
if (out) { console.log('已停止框架：'); console.log(out); process.exit(0); }
if (pid) {
  if (process.platform === 'win32') {
    const r = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'inherit' });
    console.log(r.status === 0 ? '已停止框架 (pid ' + pid + ')' : '停止失败，可能已经退出');
  } else {
    try { process.kill(pid); console.log('已停止框架 (pid ' + pid + ')'); } catch { console.log('停止失败，可能已经退出'); }
  }
} else {
  console.log('没有运行中的框架');
}
