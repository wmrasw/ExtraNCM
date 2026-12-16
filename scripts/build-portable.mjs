// 构建便携版：app/<version> 版本化目录 + ExtraNCM.exe 启动器 + zip
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync, copyFileSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { resolveBuildCommit } from './build-info.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VERSION = String(pkg.version || '0.0.0');
const DIST = join(ROOT, 'dist', 'portable');
const NAME = 'ExtraNCM-' + VERSION + '-win-x64';
const OUT = join(DIST, NAME);
const APP = join(OUT, 'app', VERSION);
const CSC = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
const NO_ZIP = process.argv.includes('--no-zip');

function must(rel, hint) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) throw new Error('缺少构建产物: ' + rel + (hint ? '（' + hint + '）' : ''));
  return p;
}
function runNode(rel) {
  const r = spawnSync(process.execPath, [join(ROOT, rel)], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('构建失败: ' + rel);
}
function ensureBuild() {
  const infoPath = join(ROOT, 'build', 'build-info.json');
  const wanted = resolveBuildCommit(process.env, ROOT);
  let needRuntime = !existsSync(join(ROOT, 'build', 'runtime.js')) || !existsSync(join(ROOT, 'ui', 'dist', 'index.html')) || !existsSync(infoPath);
  if (!needRuntime && wanted) {
    try { const cur = JSON.parse(readFileSync(infoPath, 'utf8')); if (cur.commit !== wanted) needRuntime = true; } catch (e) { needRuntime = true; }
  }
  if (needRuntime) runNode('scripts/build.mjs');
  if (!existsSync(join(ROOT, 'build', 'manager-host', 'ExtraNCMManager.exe'))) runNode('scripts/build-manager-host.mjs');
  if (!existsSync(join(ROOT, 'helper', 'bin', 'extrancm-helper.exe'))) runNode('scripts/build-helper.mjs');
}
function copyDir(src, dest) {
  if (!existsSync(src)) throw new Error('缺少目录: ' + src);
  cpSync(src, dest, { recursive: true });
}
function copyFile(src, dest) {
  if (!existsSync(src)) throw new Error('缺少文件: ' + src);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}
function compileLauncher() {
  const out = join(OUT, 'ExtraNCM.exe');
  const source = join(ROOT, 'launcher', 'ExtraNCMLauncher.cs');
  const args = [
    '/nologo', '/target:winexe', '/platform:anycpu',
    '/out:' + out,
    '/win32icon:' + join(ROOT, 'assets', 'extrancm.ico'),
    '/reference:System.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
    source
  ];
  const r = spawnSync(CSC, args, { cwd: ROOT, encoding: 'utf8' });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) throw new Error('launcher 编译失败，exit ' + r.status);
}
function portableReadme() {
  return [
    'ExtraNCM 便携版 ' + VERSION,
    '',
    '运行：双击 ExtraNCM.exe',
    '数据：%LOCALAPPDATA%\\ExtraNCM',
    '管理器：全局热键 Ctrl+Alt+Shift+M，或 ExtraNCM.exe --manager',
    '',
    '程序结构：',
    '  ExtraNCM.exe          启动器',
    '  current.txt           当前版本',
    '  app/<version>/        框架、Node、UI、管理器',
    '',
    '升级：替换 app/<version> 并修改 current.txt，或直接使用新版本完整包。',
    '卸载：删除整个 ExtraNCM 目录；如不再需要配置，再删除 %LOCALAPPDATA%\\ExtraNCM。',
    '',
    '注意：未做代码签名，首次运行 Windows SmartScreen 可能提示。',
    '需要 Microsoft Edge WebView2 Runtime（Win10/11 通常已安装）。',
    '第三方许可证见 app/<version>/licenses/ 与 THIRD-PARTY-NOTICES.md。',
    ''
  ].join('\r\n');
}

ensureBuild();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
console.log('打包', NAME);

copyDir(join(ROOT, 'src'), join(APP, 'src'));
copyDir(join(ROOT, 'data'), join(APP, 'data'));
copyDir(join(ROOT, 'types'), join(APP, 'types'));
copyDir(join(ROOT, 'docs'), join(APP, 'docs'));
copyDir(join(ROOT, 'assets'), join(APP, 'assets'));
copyDir(join(ROOT, 'build', 'manager-host'), join(APP, 'build', 'manager-host'));
copyDir(join(ROOT, 'helper', 'bin'), join(APP, 'helper', 'bin'));
copyDir(join(ROOT, 'ui', 'dist'), join(APP, 'ui', 'dist'));
copyFile(join(ROOT, 'build', 'runtime.js'), join(APP, 'build', 'runtime.js'));
copyFile(join(ROOT, 'build', 'build-info.json'), join(APP, 'build', 'build-info.json'));
for (const f of ['README.md', 'CHANGELOG.md', 'COMPATIBILITY.md', 'LICENSE', 'LICENSE-DOCS', 'NOTICE', 'THIRD-PARTY-NOTICES.md', 'package.json']) {
  copyFile(join(ROOT, f), join(APP, f));
}
copyDir(join(ROOT, 'node_modules', 'fflate'), join(APP, 'node_modules', 'fflate'));
copyFile(process.execPath, join(APP, 'node.exe'));
const LICENSE_FILES = [
  ['node/LICENSE', 'node-LICENSE'],
  ['node/README.md', 'node-README.md'],
  ['fflate/LICENSE', 'fflate-LICENSE'],
  ['react/LICENSE', 'react-LICENSE'],
  ['react-dom/LICENSE', 'react-dom-LICENSE'],
  ['arco/LICENSE', 'arco-LICENSE'],
  ['webview2/LICENSE.txt', 'webview2-LICENSE.txt'],
  ['webview2/NOTICE.txt', 'webview2-NOTICE.txt'],
  ['naudio/LICENSE', 'naudio-LICENSE']
];
for (const [src, dest] of LICENSE_FILES) {
  copyFile(join(ROOT, 'third_party', src), join(APP, 'licenses', dest));
}
writeFileSync(join(OUT, 'current.txt'), VERSION + '\r\n', 'utf8');
writeFileSync(join(OUT, 'README-便携版.txt'), portableReadme(), 'utf8');
compileLauncher();
const size = (p) => { let n = 0; for (const name of readdirSync(p)) { const f = join(p, name); const s = statSync(f); n += s.isDirectory() ? size(f) : s.size; } return n; };
console.log('目录:', OUT, (size(OUT) / 1048576).toFixed(1) + ' MB');
if (!NO_ZIP) {
  const zip = join(ROOT, 'dist', NAME + '.zip');
  rmSync(zip, { force: true });
  const ps = 'Compress-Archive -Path ' + JSON.stringify(OUT) + ' -DestinationPath ' + JSON.stringify(zip) + ' -Force -CompressionLevel Optimal';
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('zip 失败: ' + (r.stderr || r.stdout));
  console.log('ZIP:', zip, (statSync(zip).size / 1048576).toFixed(1) + ' MB');
}
