// 构建 WebView2 管理器宿主：下载 Microsoft.Web.WebView2 NuGet，提取 DLL，用 .NET Framework csc 编译。
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { writeAssemblyInfo } from './assembly-info.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'build', 'manager-host');
const CACHE = join(ROOT, '.cache');
const VERSION = process.env.WEBVIEW2_VERSION || '1.0.4370.26';
const NUPKG = join(CACHE, 'microsoft.web.webview2.' + VERSION + '.nupkg');
const ANTDUI_VERSION = '2.5.2';
const ANTDUI_NUPKG = join(CACHE, 'antdui.' + ANTDUI_VERSION + '.nupkg');
const CSC = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';

async function download(url, dest) {
  if (existsSync(dest)) return;
  console.log('下载', url);
  mkdirSync(dirname(dest), { recursive: true });
  const r = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error('下载失败 ' + r.status + ' ' + url);
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(dest, buf);
  console.log('已下载', (buf.length / 1048576).toFixed(1) + ' MB');
}

spawnSync('taskkill', ['/IM', 'ExtraNCMManager.exe', '/T', '/F'], { stdio: 'ignore' });
// 只结束 ExtraNCM 管理器自己的 WebView2，不能误杀其他应用的 WebView2。
const wv2 = "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -like '*--webview-exe-name=ExtraNCMManager.exe*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
spawnSync('powershell.exe', ['-NoProfile', '-Command', wv2], { stdio: 'ignore' });
// 清空旧产物，避免从旧版本（如 Krypton 构建）切回后残留 DLL/EXE 被打进便携包或安装器。
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
await download('https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/' + VERSION + '/microsoft.web.webview2.' + VERSION + '.nupkg', NUPKG);
const entries = unzipSync(new Uint8Array(readFileSync(NUPKG)));
function extract(name, outName) {
  const data = entries[name];
  if (!data) throw new Error('包内缺少 ' + name);
  writeFileSync(join(OUT, outName), Buffer.from(data));
}
extract('lib/net462/Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.Core.dll');
extract('lib/net462/Microsoft.Web.WebView2.WinForms.dll', 'Microsoft.Web.WebView2.WinForms.dll');
extract('build/native/x64/WebView2Loader.dll', 'WebView2Loader.dll');
await download('https://api.nuget.org/v3-flatcontainer/antdui/' + ANTDUI_VERSION + '/antdui.' + ANTDUI_VERSION + '.nupkg', ANTDUI_NUPKG);
const antduiEntries = unzipSync(new Uint8Array(readFileSync(ANTDUI_NUPKG)));
const antduiDll = antduiEntries['lib/net48/AntdUI.dll'];
if (!antduiDll) throw new Error('AntdUI 包内缺少 lib/net48/AntdUI.dll');
writeFileSync(join(OUT, 'AntdUI.dll'), Buffer.from(antduiDll));

const versionInfo = writeAssemblyInfo(join(ROOT, 'build', 'assembly-info-manager.g.cs'), { title: 'ExtraNCM Manager', description: 'ExtraNCM Manager' });
const args = [
  '/nologo', '/target:winexe', '/platform:x64',
  '/win32icon:' + join(ROOT, 'assets', 'extrancm.ico'),
  '/win32manifest:' + join(ROOT, 'manager-host', 'app.manifest'),
  '/resource:' + join(ROOT, 'assets', 'extrancm-256.png') + ',ExtraNCM.AppIcon.png',
  '/out:' + join(OUT, 'ExtraNCMManager.exe'),
  '/reference:System.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
  '/reference:System.Core.dll', '/reference:System.Design.dll',
  '/reference:' + join(OUT, 'Microsoft.Web.WebView2.Core.dll'),
  '/reference:' + join(OUT, 'Microsoft.Web.WebView2.WinForms.dll'),
  '/reference:' + join(OUT, 'AntdUI.dll'),
  join(ROOT, 'manager-host', 'ManagerHost.cs'),
  versionInfo
];
const r = spawnSync(CSC, args, { cwd: OUT, encoding: 'utf8' });
if (r.stdout) process.stdout.write(r.stdout);
if (r.stderr) process.stderr.write(r.stderr);
if (r.status !== 0) { console.error('csc 编译失败，exit', r.status); process.exit(1); }
copyFileSync(join(ROOT, 'manager-host', 'app.config'), join(OUT, 'ExtraNCMManager.exe.config'));
console.log('构建完成:', join(OUT, 'ExtraNCMManager.exe'));
