// 用 .NET Framework 自带 csc 编译 helper（无需 SDK）
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAssemblyInfo } from './assembly-info.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const csc = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
if (!existsSync(csc)) { console.error('找不到 csc.exe，无法构建 helper'); process.exit(1); }
mkdirSync(join(ROOT, 'helper', 'bin'), { recursive: true });
mkdirSync(join(ROOT, 'helper', 'lib'), { recursive: true });
const cacheDir = join(ROOT, '.cache');
mkdirSync(cacheDir, { recursive: true });
const nupkg = join(cacheDir, 'naudio.1.10.0.nupkg');
if (!existsSync(nupkg)) {
  const url = 'https://api.nuget.org/v3-flatcontainer/naudio/1.10.0/naudio.1.10.0.nupkg';
  console.log('下载', url);
  const res = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!res.ok) { console.error('NAudio 下载失败: ' + res.status); process.exit(1); }
  writeFileSync(nupkg, Buffer.from(await res.arrayBuffer()));
}
const pkg = unzipSync(new Uint8Array(readFileSync(nupkg)));
if (!pkg['lib/net35/NAudio.dll']) { console.error('NAudio 包缺少 lib/net35/NAudio.dll'); process.exit(1); }
writeFileSync(join(ROOT, 'helper', 'lib', 'NAudio.dll'), Buffer.from(pkg['lib/net35/NAudio.dll']));
writeFileSync(join(ROOT, 'helper', 'bin', 'NAudio.dll'), Buffer.from(pkg['lib/net35/NAudio.dll']));
// WebView2 给 helper 的自定义页面 overlay 用：与 manager-host 同版本 NuGet，DLL 随 helper/bin 打包。
const WEBVIEW2_VERSION = process.env.WEBVIEW2_VERSION || '1.0.4370.26';
const wv2Nupkg = join(cacheDir, 'microsoft.web.webview2.' + WEBVIEW2_VERSION + '.nupkg');
if (!existsSync(wv2Nupkg)) {
  const url = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/' + WEBVIEW2_VERSION + '/microsoft.web.webview2.' + WEBVIEW2_VERSION + '.nupkg';
  console.log('下载', url);
  const res = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!res.ok) { console.error('WebView2 NuGet 下载失败: ' + res.status); process.exit(1); }
  writeFileSync(wv2Nupkg, Buffer.from(await res.arrayBuffer()));
}
const wv2Pkg = unzipSync(new Uint8Array(readFileSync(wv2Nupkg)));
const wv2Files = [
  ['lib/net462/Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.Core.dll', true],
  ['lib/net462/Microsoft.Web.WebView2.WinForms.dll', 'Microsoft.Web.WebView2.WinForms.dll', true],
  ['build/native/x64/WebView2Loader.dll', 'WebView2Loader.dll', false]
];
for (const [entry, name, alsoLib] of wv2Files) {
  if (!wv2Pkg[entry]) { console.error('WebView2 包缺少 ' + entry); process.exit(1); }
  const data = Buffer.from(wv2Pkg[entry]);
  writeFileSync(join(ROOT, 'helper', 'bin', name), data);
  if (alsoLib) writeFileSync(join(ROOT, 'helper', 'lib', name), data);
}

const out = join(ROOT, 'helper', 'bin', 'extrancm-helper.exe');
const versionInfo = writeAssemblyInfo(join(ROOT, 'build', 'assembly-info-helper.g.cs'), { title: 'ExtraNCM Helper', description: 'ExtraNCM Helper' });
const args = [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+',
  '/out:' + out,
  '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll', '/r:System.Core.dll', '/r:' + join(ROOT, 'helper', 'lib', 'NAudio.dll'),
  '/r:' + join(ROOT, 'helper', 'lib', 'Microsoft.Web.WebView2.Core.dll'), '/r:' + join(ROOT, 'helper', 'lib', 'Microsoft.Web.WebView2.WinForms.dll'),
  join(ROOT, 'helper', 'ExtraNCMHelper.cs'),
  join(ROOT, 'helper', 'ProcessLoopbackCapture.cs'),
  join(ROOT, 'helper', 'WebOverlayForm.cs'),
  join(ROOT, 'helper', 'OverlayGeometry.cs'),
  versionInfo
];
const r = spawnSync(csc, args, { stdio: 'inherit' });
if (r.status !== 0) { console.error('helper 构建失败, exit=' + r.status); process.exit(r.status || 1); }
console.log('[build] helper -> ' + out);
