// 打开 WebView2 管理器：必要时拉起单例 host，然后启动/聚焦管理器宿主。
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';

const FILE = 'runtime/runtime.json';
const MARKER = join(process.cwd(), 'runtime', 'manager-window.json');
const HOST_EXE = join(process.cwd(), 'build', 'manager-host', 'ExtraNCMManager.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function health(port) {
  try { const r = await fetch('http://127.0.0.1:' + port + '/api/health', { signal: AbortSignal.timeout(900) }); return r.ok; } catch { return false; }
}
async function cdpAlive(port) {
  try { const r = await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(700) }); return r.ok; } catch { return false; }
}
function readRuntime() { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return null; } }
function readMarker() { try { return JSON.parse(readFileSync(MARKER, 'utf8')); } catch { return null; } }
function frameworkPids() {
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/frameworks.ps1'], { encoding: 'utf8', windowsHide: true });
    return ((r && r.stdout) || '').trim().split(/\s+/).filter(Boolean).map(Number).filter((n) => n > 0);
  } catch { return []; }
}
function killFrameworks(keepPid) {
  try {
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/frameworks.ps1', '-Kill'];
    if (keepPid) args.push('-Keep', String(keepPid));
    spawnSync('powershell.exe', args, { encoding: 'utf8', windowsHide: true });
  } catch (e) {}
}
function focusManager() {
  try {
    const out = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/manager-window.ps1', '-Action', 'focus'], { encoding: 'utf8', windowsHide: true });
    return Number.parseInt(String((out && out.stdout) || '').trim(), 10) || 0;
  } catch (e) { return 0; }
}
function closeManager() {
  try { spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/manager-window.ps1', '-Action', 'close'], { encoding: 'utf8', windowsHide: true }); } catch (e) {}
}

// 1) 宿主未构建则先构建（首次运行需要网络下载 WebView2 SDK）
if (!existsSync(HOST_EXE)) {
  console.log('未找到管理器宿主，正在构建…');
  const b = spawnSync(process.execPath, ['scripts/build-manager-host.mjs'], { stdio: 'inherit' });
  if (b.status !== 0 || !existsSync(HOST_EXE)) { console.error('构建管理器宿主失败'); process.exit(1); }
}

// 2) 清理历史多框架（保留活动 host）
let rt = readRuntime();
let running = rt && (await health(rt.hostPort));
const pids = frameworkPids();
if (pids.length > 1) {
  const active = running && rt && rt.pid && pids.indexOf(Number(rt.pid)) >= 0 ? Number(rt.pid) : 0;
  if (active) killFrameworks(active); else { killFrameworks(); running = false; rt = null; }
}

// 3) 启动 host（--no-launch，不自动拉起客户端；有 9223 调试客户端时 attach）
if (!running) {
  const attachAvailable = await cdpAlive(9223);
  console.log(attachAvailable ? '启动框架（attach 9223）…' : '启动框架（无客户端，管理器独立运行）…');
  try { unlinkSync(FILE); } catch {}
  const args = ['src/main.mjs', '--no-launch'];
  if (attachAvailable) args.push('--port=9223');
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
  child.unref();
  for (let i = 0; i < 70; i++) {
    await sleep(300);
    rt = readRuntime();
    if (rt && (await health(rt.hostPort))) { running = true; break; }
  }
  if (!running) { console.error('框架启动失败，请手动运行 npm start 看日志'); process.exit(1); }
}

// 4) 已有同 URL 管理器窗口：置顶；否则关闭旧窗口并启动 WebView2 宿主
const url = 'http://127.0.0.1:' + rt.hostPort + '/ui/?token=' + encodeURIComponent(rt.token);
const marker = readMarker();
if (marker && marker.url === url && focusManager() > 0) {
  console.log('管理器已置于前台：' + url);
  process.exit(0);
}
closeManager();
await sleep(250);
const dataDir = join(process.cwd(), 'runtime', 'webview2');
try { mkdirSync(dataDir, { recursive: true }); } catch (e) {}
const child = spawn(HOST_EXE, ['--url', url, '--data', dataDir], { detached: true, stdio: 'ignore' });
child.unref();
try { writeFileSync(MARKER, JSON.stringify({ url: url, at: new Date().toISOString() }, null, 2)); } catch (e) {}
for (let i = 0; i < 8; i++) { await sleep(350); if (focusManager() > 0) break; }
console.log('已打开管理器：' + url);
