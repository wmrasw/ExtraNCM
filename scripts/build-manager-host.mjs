// 构建 WebView2 管理器宿主：下载 Microsoft.Web.WebView2 NuGet，提取 DLL，用 .NET Framework csc 编译。
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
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
const KRYPTON_VERSION = '110.26.11.334';
const KRYPTON_NUPKG = join(CACHE, 'krypton.toolkit.' + KRYPTON_VERSION + '.nupkg');
const KRYPTON_THEMES_NUPKG = join(CACHE, 'krypton.themes.' + KRYPTON_VERSION + '.nupkg');
const SRE_VERSION = '9.0.10';
const SRE_NUPKG = join(CACHE, 'system.resources.extensions.' + SRE_VERSION + '.nupkg');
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
await download('https://api.nuget.org/v3-flatcontainer/krypton.toolkit/' + KRYPTON_VERSION + '/krypton.toolkit.' + KRYPTON_VERSION + '.nupkg', KRYPTON_NUPKG);
await download('https://api.nuget.org/v3-flatcontainer/krypton.themes/' + KRYPTON_VERSION + '/krypton.themes.' + KRYPTON_VERSION + '.nupkg', KRYPTON_THEMES_NUPKG);
await download('https://api.nuget.org/v3-flatcontainer/system.resources.extensions/' + SRE_VERSION + '/system.resources.extensions.' + SRE_VERSION + '.nupkg', SRE_NUPKG);
const kryptonEntries = unzipSync(new Uint8Array(readFileSync(KRYPTON_NUPKG)));
for (const name of ['Krypton.Toolkit.dll', 'Krypton.Interop.dll', 'Krypton.Resources.dll']) {
  const data = kryptonEntries['lib/net48/' + name];
  if (!data) throw new Error('Krypton 包内缺少 ' + name);
  writeFileSync(join(OUT, name), Buffer.from(data));
}
const themesEntries = unzipSync(new Uint8Array(readFileSync(KRYPTON_THEMES_NUPKG)));
if (!themesEntries['lib/net48/Krypton.Themes.dll']) throw new Error('Krypton.Themes 包内缺少 lib/net48/Krypton.Themes.dll');
writeFileSync(join(OUT, 'Krypton.Themes.dll'), Buffer.from(themesEntries['lib/net48/Krypton.Themes.dll']));
const sreEntries = unzipSync(new Uint8Array(readFileSync(SRE_NUPKG)));
if (!sreEntries['lib/net462/System.Resources.Extensions.dll']) throw new Error('缺少 System.Resources.Extensions.dll');
writeFileSync(join(OUT, 'System.Resources.Extensions.dll'), Buffer.from(sreEntries['lib/net462/System.Resources.Extensions.dll']));
const KRYPTON_EXTRA_DEPS = [
  ['system.memory', '4.5.5', 'lib/net461/System.Memory.dll'],
  ['system.buffers', '4.5.1', 'lib/net461/System.Buffers.dll'],
  ['system.numerics.vectors', '4.5.0', 'lib/net46/System.Numerics.Vectors.dll'],
  ['system.runtime.compilerservices.unsafe', '6.0.0', 'lib/net461/System.Runtime.CompilerServices.Unsafe.dll'],
  ['system.reflection.metadata', '9.0.10', 'lib/net462/System.Reflection.Metadata.dll'],
  ['microsoft.bcl.hashcode', '1.1.1', 'lib/net461/Microsoft.Bcl.HashCode.dll'],
  ['system.valuetuple', '4.5.0', 'lib/net47/System.ValueTuple.dll'],
  ['system.collections.immutable', '9.0.10', 'lib/net462/System.Collections.Immutable.dll']
];
for (const [id, version, entry] of KRYPTON_EXTRA_DEPS) {
  const pkg = join(CACHE, id + '.' + version + '.nupkg');
  await download('https://api.nuget.org/v3-flatcontainer/' + id + '/' + version + '/' + id + '.' + version + '.nupkg', pkg);
  const zip = unzipSync(new Uint8Array(readFileSync(pkg)));
  const data = zip[entry];
  if (!data) throw new Error('Krypton 依赖包内缺少 ' + entry);
  writeFileSync(join(OUT, entry.split('/').pop()), Buffer.from(data));
}

const versionInfo = writeAssemblyInfo(join(ROOT, 'build', 'assembly-info-manager.g.cs'), { title: 'ExtraNCM Manager', description: 'ExtraNCM Manager' });
const args = [
  '/nologo', '/target:winexe', '/platform:x64',
  '/win32icon:' + join(ROOT, 'assets', 'extrancm.ico'),
  '/win32manifest:' + join(ROOT, 'manager-host', 'app.manifest'),
  '/out:' + join(OUT, 'ExtraNCMManager.exe'),
  '/reference:System.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
  '/reference:System.Core.dll',
  '/reference:' + join(OUT, 'Microsoft.Web.WebView2.Core.dll'),
  '/reference:' + join(OUT, 'Microsoft.Web.WebView2.WinForms.dll'),
  '/reference:' + join(OUT, 'Krypton.Toolkit.dll'),
  '/reference:' + join(OUT, 'Krypton.Interop.dll'),
  '/reference:' + join(OUT, 'Krypton.Resources.dll'),
  '/reference:' + join(OUT, 'System.Resources.Extensions.dll'),
  '/reference:' + join(OUT, 'System.Memory.dll'),
  '/reference:' + join(OUT, 'System.Buffers.dll'),
  '/reference:' + join(OUT, 'System.Numerics.Vectors.dll'),
  '/reference:' + join(OUT, 'System.Runtime.CompilerServices.Unsafe.dll'),
  '/reference:' + join(OUT, 'System.Reflection.Metadata.dll'),
  '/reference:' + join(OUT, 'Microsoft.Bcl.HashCode.dll'),
  '/reference:' + join(OUT, 'System.ValueTuple.dll'),
  '/reference:' + join(OUT, 'System.Collections.Immutable.dll'),
  join(ROOT, 'manager-host', 'ManagerHost.cs'),
  versionInfo
];
const r = spawnSync(CSC, args, { cwd: OUT, encoding: 'utf8' });
if (r.stdout) process.stdout.write(r.stdout);
if (r.stderr) process.stderr.write(r.stderr);
if (r.status !== 0) { console.error('csc 编译失败，exit', r.status); process.exit(1); }
copyFileSync(join(ROOT, 'manager-host', 'app.config'), join(OUT, 'ExtraNCMManager.exe.config'));
console.log('构建完成:', join(OUT, 'ExtraNCMManager.exe'));
