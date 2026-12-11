// 构建 Inno Setup 安装器：先准备便携版 source，再调用 ISCC。
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VERSION = String(pkg.version || '0.0.0');
const SOURCE = join(ROOT, 'dist', 'portable', 'ExtraNCM-' + VERSION + '-win-x64');
const OUT = join(ROOT, 'dist', 'installer');
const ISS = join(ROOT, 'packaging', 'ExtraNCM.iss');
const BOOTSTRAPPER_URL = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';
const BOOTSTRAPPER = join(ROOT, 'dist', 'webview2', 'MicrosoftEdgeWebview2Setup.exe');

async function ensureBootstrapper() {
  if (existsSync(BOOTSTRAPPER) && statSync(BOOTSTRAPPER).size > 500 * 1024) return;
  mkdirSync(join(ROOT, 'dist', 'webview2'), { recursive: true });
  console.log('下载 WebView2 Evergreen Bootstrapper…');
  const res = await fetch(BOOTSTRAPPER_URL, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error('WebView2 Bootstrapper 下载失败: HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500 * 1024 || buf[0] !== 0x4d || buf[1] !== 0x5a) throw new Error('WebView2 Bootstrapper 文件无效');
  writeFileSync(BOOTSTRAPPER, buf);
  console.log('WebView2 Bootstrapper:', (buf.length / 1048576).toFixed(1) + ' MB');
}

function findIscc() {
  const candidates = [
    process.env.ISCC,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe'),
    process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Inno Setup 6', 'ISCC.exe'),
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'Inno Setup 6', 'ISCC.exe')
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}
if (!existsSync(SOURCE)) {
  console.log('便携版不存在，先构建…');
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-portable.mjs'), '--no-zip'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
}
const iscc = findIscc();
if (!iscc) {
  console.error('未找到 Inno Setup ISCC.exe。请安装 Inno Setup 6，或设置 ISCC 环境变量。');
  process.exit(1);
}
await ensureBootstrapper();
mkdirSync(OUT, { recursive: true });
const args = [
  '/Qp',
  '/DAppVersion=' + VERSION,
  '/DSourceDir=' + SOURCE,
  '/DOutputDir=' + OUT,
  '/DWebView2Bootstrapper=' + BOOTSTRAPPER,
  ISS
];
const r = spawnSync(iscc, args, { cwd: ROOT, stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status || 1);
console.log('安装器:', join(OUT, 'ExtraNCM-Setup-' + VERSION + '.exe'));
