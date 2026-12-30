// 构建便携版：app/<version> 版本化目录 + ExtraNCM.exe 启动器 + zip
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync, copyFileSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { resolveBuildCommit } from './build-info.mjs';
import { writeAssemblyInfo } from './assembly-info.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VERSION = String(pkg.version || '0.0.0');
const DIST = join(ROOT, 'dist', 'portable');
const NAME = 'ExtraNCM-' + VERSION + '-win-x64';
const OUT = join(DIST, NAME);
const APP = join(OUT, 'app', VERSION);
const CSC = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
// host 运行时直接调用的 PowerShell 脚本；便携/安装包必须与 src 一起打包。
export const RUNTIME_SCRIPTS = ['focus-client.ps1', 'manager-window.ps1', 'open-folder.ps1'];
// 发行包只保留运行与合规文件：
// - src/page/ 已内建进 build/runtime.js；
// - 下列 shared 源文件宿主 main.mjs 不可达（仅构建期/页面运行时使用）；
// - data/selectors.json 仅开发期兼容脚本使用。
export const PORTABLE_SRC_EXCLUDES = ['page', 'shared/native-menu.mjs', 'shared/overlay-position.mjs', 'shared/plugin-env.mjs'];
export const PORTABLE_DATA_EXCLUDES = ['selectors.json'];
// 根目录仅保留运行所需与合规文件；README/CHANGELOG/COMPATIBILITY 等说明文档留在仓库与发布页。
export const PACKAGE_ROOT_FILES = ['LICENSE', 'LICENSE-DOCS', 'NOTICE', 'THIRD-PARTY-NOTICES.md', 'package.json'];
// Node ESM 只解析 exports 的 node.import 入口；esm/index.mjs 无本地依赖。
export const FFLATE_RUNTIME_FILES = ['package.json', 'esm/index.mjs', 'LICENSE'];
// 合规必需：许可证弹窗与 THIRD-PARTY-NOTICES 列出的第三方许可证。
export const LICENSE_FILES = [
  ['node/LICENSE', 'node-LICENSE'],
  ['node/README.md', 'node-README.md'],
  ['fflate/LICENSE', 'fflate-LICENSE'],
  ['react/LICENSE', 'react-LICENSE'],
  ['react-dom/LICENSE', 'react-dom-LICENSE'],
  ['arco/LICENSE', 'arco-LICENSE'],
  ['webview2/LICENSE.txt', 'webview2-LICENSE.txt'],
  ['webview2/NOTICE.txt', 'webview2-NOTICE.txt'],
  ['antdui/LICENSE', 'antdui-LICENSE'],
  ['naudio/LICENSE', 'naudio-LICENSE']
];

function must(rel, hint) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) throw new Error('缺少构建产物: ' + rel + (hint ? '（' + hint + '）' : ''));
  return p;
}
function runNode(rel, args) {
  const file = join(ROOT, rel);
  if (!existsSync(file)) throw new Error('缺少构建脚本/工具: ' + rel + '（请先执行 npm ci）');
  const r = spawnSync(process.execPath, [file].concat(args || []), { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('构建失败: ' + rel);
}

function listFiles(target) {
  if (!existsSync(target)) return [];
  let st;
  try { st = statSync(target); } catch (e) { return []; }
  if (!st.isDirectory()) return [target];
  const out = [];
  for (const name of readdirSync(target)) out.push(...listFiles(join(target, name)));
  return out;
}

export function latestMtime(targets) {
  let latest = 0;
  for (const target of targets) {
    for (const file of listFiles(target)) {
      try { const st = statSync(file); if (st.mtimeMs > latest) latest = st.mtimeMs; } catch (e) {}
    }
  }
  return latest;
}

// 产物缺失或任一输入文件比产物新，都视为过期。目录按递归文件比较。
export function isStale(target, sources) {
  if (!existsSync(target)) return true;
  let targetMtime = 0;
  try { targetMtime = statSync(target).mtimeMs; } catch (e) { return true; }
  return latestMtime(sources || []) > targetMtime;
}

export function runtimeInputs(rootDir = ROOT) {
  return [
    join(rootDir, 'src', 'page', 'runtime'),
    join(rootDir, 'scripts', 'build.mjs'),
    join(rootDir, 'scripts', 'build-info.mjs'),
    join(rootDir, 'package.json')
  ];
}

export function uiInputs(rootDir = ROOT) {
  return [
    join(rootDir, 'ui', 'src'),
    join(rootDir, 'ui', 'public'),
    join(rootDir, 'ui', 'index.html'),
    join(rootDir, 'ui', 'vite.config.mjs'),
    join(rootDir, 'package.json'),
    join(rootDir, 'package-lock.json')
  ];
}

export function readBuildInfoCommit(rootDir = ROOT) {
  try {
    const info = JSON.parse(readFileSync(join(rootDir, 'build', 'build-info.json'), 'utf8'));
    return String(info.commit || '').toLowerCase();
  } catch (e) { return ''; }
}

// 规划 build:portable 需要重建哪些产物。runtime 与 UI 独立判断：
// UI 缺失/过期时构建 UI（vite build），不会因为 UI 缺失只重建 runtime 后直接打包失败。
export function planPortableBuilds(options = {}) {
  const rootDir = options.rootDir || ROOT;
  const env = options.env || process.env;
  const wantedCommit = resolveBuildCommit(env, rootDir);
  const runtimeFile = join(rootDir, 'build', 'runtime.js');
  const infoFile = join(rootDir, 'build', 'build-info.json');
  const uiIndex = join(rootDir, 'ui', 'dist', 'index.html');
  let needRuntime = isStale(runtimeFile, runtimeInputs(rootDir)) || !existsSync(infoFile);
  if (!needRuntime && wantedCommit && readBuildInfoCommit(rootDir) !== wantedCommit) needRuntime = true;
  return {
    wantedCommit: wantedCommit,
    needRuntime: needRuntime,
    needUi: isStale(uiIndex, uiInputs(rootDir)),
    needManagerHost: !existsSync(join(rootDir, 'build', 'manager-host', 'ExtraNCMManager.exe')),
    needHelper: !existsSync(join(rootDir, 'helper', 'bin', 'extrancm-helper.exe'))
  };
}

function ensureBuild() {
  const plan = planPortableBuilds({ rootDir: ROOT, env: process.env });
  if (plan.needRuntime) runNode('scripts/build.mjs');
  if (plan.needUi) runNode('node_modules/vite/bin/vite.js', ['build', '--config', 'ui/vite.config.mjs']);
  if (plan.needManagerHost) runNode('scripts/build-manager-host.mjs');
  if (plan.needHelper) runNode('scripts/build-helper.mjs');
}
export function copyDir(src, dest, options = {}) {
  if (!existsSync(src)) throw new Error('缺少目录: ' + src);
  const exclude = new Set((options.exclude || []).map((p) => resolve(src, p)));
  cpSync(src, dest, { recursive: true, filter: (source) => !exclude.has(resolve(source)) });
}
// 便携版根目录使用说明：方便首次运行/升级/卸载；不写死版本号，管理器内更新后仍适用。
export function portableReadme() {
  return [
    'ExtraNCM 便携版',
    '',
    '运行：双击 ExtraNCM.exe',
    '数据：%LOCALAPPDATA%\\ExtraNCM',
    '管理器：全局热键 Ctrl+Alt+Shift+M，或运行 ExtraNCM.exe --manager',
    '',
    '常用参数：',
    '  ExtraNCM.exe --no-launch       只启动宿主，不启动客户端',
    '  ExtraNCM.exe --set-host-mode extrancm|open-orpheus  切换宿主',
    '  ExtraNCM.exe --stop            停止宿主',
    '',
    '目录：',
    '  ExtraNCM.exe          启动器',
    '  current.txt           当前版本',
    '  app/<version>/        框架、Node、UI、管理器与许可文件',
    '',
    '升级：替换 app/<version> 并修改 current.txt，或直接使用新版本完整包/管理器内更新。',
    '卸载：关闭 ExtraNCM 后删除整个目录；如不再需要配置和插件，再删除 %LOCALAPPDATA%\\ExtraNCM。',
    '文档与插件开发：https://github.com/wmrasw/ExtraNCM',
    '许可：见 app/<version>/LICENSE、THIRD-PARTY-NOTICES.md 与 app/<version>/licenses/；管理器「关于」中也可查看。',
    '',
    '注意：未做代码签名，首次运行 Windows SmartScreen 可能提示。',
    '需要 Microsoft Edge WebView2 Runtime（Windows 10/11 通常已安装）。',
    ''
  ].join('\r\n');
}
function copyFile(src, dest) {
  if (!existsSync(src)) throw new Error('缺少文件: ' + src);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}
function compileLauncher() {
  const out = join(OUT, 'ExtraNCM.exe');
  const source = join(ROOT, 'launcher', 'ExtraNCMLauncher.cs');
  const versionInfo = writeAssemblyInfo(join(ROOT, 'build', 'assembly-info-launcher.g.cs'), { title: 'ExtraNCM Launcher', description: 'ExtraNCM Launcher', version: VERSION });
  const args = [
    '/nologo', '/target:winexe', '/platform:anycpu',
    '/out:' + out,
    '/win32icon:' + join(ROOT, 'assets', 'extrancm.ico'),
    '/win32manifest:' + join(ROOT, 'launcher', 'app.manifest'),
    '/reference:System.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
    source, versionInfo
  ];
  const r = spawnSync(CSC, args, { cwd: ROOT, encoding: 'utf8' });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) throw new Error('launcher 编译失败，exit ' + r.status);
}
function main() {
  const NO_ZIP = process.argv.includes('--no-zip');
  ensureBuild();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(APP, { recursive: true });
  console.log('打包', NAME);

  copyDir(join(ROOT, 'src'), join(APP, 'src'), { exclude: PORTABLE_SRC_EXCLUDES });
  for (const f of RUNTIME_SCRIPTS) copyFile(join(ROOT, 'scripts', f), join(APP, 'scripts', f));
  copyDir(join(ROOT, 'data'), join(APP, 'data'), { exclude: PORTABLE_DATA_EXCLUDES });
  copyDir(join(ROOT, 'build', 'manager-host'), join(APP, 'build', 'manager-host'));
  copyDir(join(ROOT, 'helper', 'bin'), join(APP, 'helper', 'bin'));
  copyDir(join(ROOT, 'ui', 'dist'), join(APP, 'ui', 'dist'));
  copyFile(join(ROOT, 'build', 'runtime.js'), join(APP, 'build', 'runtime.js'));
  copyFile(join(ROOT, 'build', 'build-info.json'), join(APP, 'build', 'build-info.json'));
  for (const f of PACKAGE_ROOT_FILES) copyFile(join(ROOT, f), join(APP, f));
  for (const f of FFLATE_RUNTIME_FILES) copyFile(join(ROOT, 'node_modules', 'fflate', f), join(APP, 'node_modules', 'fflate', f));
  copyFile(process.execPath, join(APP, 'node.exe'));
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
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
