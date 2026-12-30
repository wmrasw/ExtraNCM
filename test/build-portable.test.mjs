import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { copyDir, FFLATE_RUNTIME_FILES, isStale, latestMtime, LICENSE_FILES, PACKAGE_ROOT_FILES, planPortableBuilds, PORTABLE_DATA_EXCLUDES, PORTABLE_SRC_EXCLUDES, portableReadme, readBuildInfoCommit, runtimeInputs, uiInputs } from '../scripts/build-portable.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const SOURCE_TIME = '2026-01-01T00:00:00.000Z';
const BUILT_TIME = '2026-06-01T00:00:00.000Z';
const NEWER_TIME = '2026-12-01T00:00:00.000Z';

function touch(file, time) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'x');
  const d = new Date(time);
  utimesSync(file, d, d);
}

function writeBuildInfo(root, commit, time = BUILT_TIME) {
  const file = join(root, 'build', 'build-info.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ commit: commit, shortCommit: commit.slice(0, 7), builtAt: time }));
  const d = new Date(time);
  utimesSync(file, d, d);
}

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-portable-'));
  for (const f of [
    'package.json', 'package-lock.json', 'ui/index.html', 'ui/vite.config.mjs',
    'ui/src/App.jsx', 'ui/src/main.jsx', 'ui/src/style.css', 'ui/public/favicon.png',
    'src/page/runtime/index.js', 'scripts/build.mjs', 'scripts/build-info.mjs'
  ]) touch(join(root, f), SOURCE_TIME);
  touch(join(root, 'build', 'runtime.js'), BUILT_TIME);
  touch(join(root, 'ui', 'dist', 'index.html'), BUILT_TIME);
  touch(join(root, 'ui', 'dist', 'assets', 'index.js'), BUILT_TIME);
  touch(join(root, 'build', 'manager-host', 'ExtraNCMManager.exe'), BUILT_TIME);
  touch(join(root, 'helper', 'bin', 'extrancm-helper.exe'), BUILT_TIME);
  writeBuildInfo(root, COMMIT);
  return root;
}

function plan(root) {
  return planPortableBuilds({ rootDir: root, env: { EXTRANCM_BUILD_COMMIT: COMMIT } });
}

function withRoot(fn) {
  const root = makeRoot();
  try { fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

function walkFiles(dir, exts) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walkFiles(p, exts));
    else if (!exts || exts.some((ext) => name.endsWith(ext))) out.push(p);
  }
  return out;
}

function isInsideDir(file, dir) {
  const rel = relative(dir, file);
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel);
}

// 宿主 main.mjs 的静态相对导入闭包；用于回归“包内 src 只含运行时代码”。
function srcReachableFiles() {
  const srcRoot = join(ROOT, 'src');
  const seen = new Set();
  const stack = [join(srcRoot, 'main.mjs')];
  const re = /(?:from\s+|import\s*\(|import\s+)['"]([^'"]+)['"]/g;
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(re)) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;
      const base = resolve(dirname(file), spec);
      for (const cand of [base, base + '.mjs', base + '.js']) {
        if (existsSync(cand) && statSync(cand).isFile() && isInsideDir(cand, srcRoot)) { stack.push(cand); break; }
      }
    }
  }
  return seen;
}

test('build-portable: 全部最新时不重建；UI 源文件或 package-lock 更新会触发 UI 重建', () => {
  withRoot((root) => {
    assert.deepEqual(plan(root), { wantedCommit: COMMIT, needRuntime: false, needUi: false, needManagerHost: false, needHelper: false });
    touch(join(root, 'ui', 'src', 'App.jsx'), NEWER_TIME);
    assert.equal(plan(root).needUi, true, 'ui/src 文件比 ui/dist/index.html 新时应重建 UI');
    assert.equal(plan(root).needRuntime, false, '仅 UI 变更不应重建 runtime');
    touch(join(root, 'ui', 'src', 'App.jsx'), SOURCE_TIME);
    touch(join(root, 'ui', 'public', 'favicon.png'), NEWER_TIME);
    assert.equal(plan(root).needUi, true, 'ui/public 嵌套文件更新也应重建 UI');
    touch(join(root, 'ui', 'public', 'favicon.png'), SOURCE_TIME);
    touch(join(root, 'package-lock.json'), NEWER_TIME);
    assert.equal(plan(root).needUi, true, '依赖锁文件变化应重建 UI');
  });
});

test('build-portable: UI 缺失时独立重建 UI，不会只重建 runtime；runtime 缺失/commit 不匹配只重建 runtime', () => {
  withRoot((root) => {
    rmSync(join(root, 'ui', 'dist', 'index.html'));
    let p = plan(root);
    assert.equal(p.needUi, true, 'UI 缺失必须触发 UI 构建');
    assert.equal(p.needRuntime, false, 'runtime 仍新鲜时不应误触发 runtime 重建');

    rmSync(join(root, 'build', 'runtime.js'));
    p = plan(root);
    assert.equal(p.needRuntime, true, 'runtime 缺失应重建 runtime');
    assert.equal(p.needUi, true, 'UI 缺失与 runtime 缺失互相独立');

    touch(join(root, 'build', 'runtime.js'), BUILT_TIME);
    touch(join(root, 'ui', 'dist', 'index.html'), BUILT_TIME);
    p = plan(root);
    assert.equal(p.needRuntime, false);
    assert.equal(p.needUi, false);

    writeBuildInfo(root, 'f'.repeat(40));
    p = plan(root);
    assert.equal(p.needRuntime, true, 'build-info commit 与期望不一致应重建 runtime');
    assert.equal(p.needUi, false, '仅 commit 不一致不应重建 UI');

    rmSync(join(root, 'build', 'build-info.json'));
    p = plan(root);
    assert.equal(p.needRuntime, true, '缺少 build-info.json 应重建 runtime');
  });
});

test('build-portable: 管理器宿主/helper 缺失仍沿用存在性检查', () => {
  withRoot((root) => {
    rmSync(join(root, 'build', 'manager-host', 'ExtraNCMManager.exe'));
    rmSync(join(root, 'helper', 'bin', 'extrancm-helper.exe'));
    const p = plan(root);
    assert.equal(p.needManagerHost, true);
    assert.equal(p.needHelper, true);
    assert.equal(p.needRuntime, false);
    assert.equal(p.needUi, false);
  });
});

test('build-portable: 复制 src 时跳过页面运行时与宿主不可达源码，保留可达宿主代码', () => {
  const base = mkdtempSync(join(tmpdir(), 'extrancm-portable-src-'));
  try {
    const src = join(base, 'src');
    touch(join(src, 'main.mjs'), SOURCE_TIME);
    touch(join(src, 'host', 'server.mjs'), SOURCE_TIME);
    touch(join(src, 'shared', 'keep.mjs'), SOURCE_TIME);
    touch(join(src, 'shared', 'native-menu.mjs'), SOURCE_TIME);
    touch(join(src, 'shared', 'overlay-position.mjs'), SOURCE_TIME);
    touch(join(src, 'shared', 'plugin-env.mjs'), SOURCE_TIME);
    touch(join(src, 'page', 'runtime', 'core.js'), SOURCE_TIME);
    const dest = join(base, 'out');
    copyDir(src, dest, { exclude: PORTABLE_SRC_EXCLUDES });
    assert.ok(existsSync(join(dest, 'main.mjs')), '宿主入口应被复制');
    assert.ok(existsSync(join(dest, 'host', 'server.mjs')), '宿主模块应被复制');
    assert.ok(existsSync(join(dest, 'shared', 'keep.mjs')), '其他 shared 模块应被复制');
    assert.equal(existsSync(join(dest, 'page')), false, '页面运行时源码不应复制进便携包');
    for (const f of ['native-menu.mjs', 'overlay-position.mjs', 'plugin-env.mjs']) {
      assert.equal(existsSync(join(dest, 'shared', f)), false, '宿主不可达源码不应复制: ' + f);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('build-portable: 包内 src 恰为 main.mjs 可达的宿主源码', () => {
  const srcRoot = join(ROOT, 'src');
  const all = walkFiles(srcRoot, ['.mjs', '.js']);
  const isExcluded = (file) => {
    const rel = relative(srcRoot, file).split(sep).join('/');
    return PORTABLE_SRC_EXCLUDES.some((entry) => {
      const norm = entry.replace(/\/+$/, '');
      return rel === norm || rel.startsWith(norm + '/');
    });
  };
  const packaged = all.filter((f) => !isExcluded(f)).sort();
  const reachable = [...srcReachableFiles()].sort();
  assert.ok(existsSync(join(srcRoot, 'page')), '仓库继续保留页面运行时源码供构建/测试');
  assert.ok(packaged.length > 0 && reachable.length > 0);
  assert.deepEqual(packaged, reachable, '便携包不应包含 main.mjs 不可达的 src 文件');
});

test('build-portable: 仅打包运行与合规文件，文档/类型/图标源不进包', () => {
  assert.deepEqual(PACKAGE_ROOT_FILES, ['LICENSE', 'LICENSE-DOCS', 'NOTICE', 'THIRD-PARTY-NOTICES.md', 'package.json']);
  for (const f of PACKAGE_ROOT_FILES) assert.ok(existsSync(join(ROOT, f)), '缺少根文件: ' + f);
  assert.deepEqual(PORTABLE_DATA_EXCLUDES, ['selectors.json']);
  const main = readFileSync(join(ROOT, 'src', 'main.mjs'), 'utf8');
  assert.match(main, /hijack-builtins\.json/);
  assert.match(main, /client-matrix\.json/);
  assert.doesNotMatch(main, /selectors\.json/);
  const script = readFileSync(join(ROOT, 'scripts', 'build-portable.mjs'), 'utf8');
  assert.match(script, /copyDir\(join\(ROOT, 'data'\), join\(APP, 'data'\), \{ exclude: PORTABLE_DATA_EXCLUDES \}\)/);
  assert.doesNotMatch(script, /copyDir\(join\(ROOT, '(?:docs|types|assets)'\)/);
  assert.match(script, /writeFileSync\(join\(OUT, 'README-便携版\.txt'\), portableReadme\(\), 'utf8'\)/);
  assert.doesNotMatch(script, /'CHANGELOG\.md'/);
  assert.match(script, /for \(const f of PACKAGE_ROOT_FILES\) copyFile/);
  assert.match(script, /for \(const \[src, dest\] of LICENSE_FILES\)/);
});

test('build-portable: 合规文件覆盖许可证弹窗与第三方声明', () => {
  const licenseSrc = readFileSync(join(ROOT, 'src', 'host', 'licenses.mjs'), 'utf8');
  const dests = new Set(LICENSE_FILES.map(([, dest]) => dest));
  const required = [...licenseSrc.matchAll(/'licenses\/([^']+)'/g)].map((m) => m[1]);
  assert.ok(required.length >= 9);
  for (const f of required) assert.ok(dests.has(f), '许可证弹窗文件未打包: ' + f);
  for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) {
    assert.ok(PACKAGE_ROOT_FILES.includes(f), '许可证弹窗读取的根文件必须打包: ' + f);
    assert.ok(licenseSrc.includes("'" + f + "'"), '许可证弹窗应读取根文件: ' + f);
  }
  const notices = readFileSync(join(ROOT, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  const listed = [...new Set([...notices.matchAll(/licenses\/([^`\s]+)/g)].map((m) => m[1]))];
  assert.ok(listed.length >= 9);
  for (const f of listed) assert.ok(dests.has(f), 'THIRD-PARTY-NOTICES 引用的许可证未打包: ' + f);
});

test('build-portable: 便携包根目录附带精简 README，帮助使用且不写死版本号', () => {
  const text = portableReadme();
  assert.ok(text.startsWith('ExtraNCM 便携版\r\n'));
  for (const needle of ['--manager', 'LOCALAPPDATA', 'current.txt', 'app/<version>', '升级：', '卸载：', 'THIRD-PARTY-NOTICES.md', 'licenses/', 'github.com/wmrasw/ExtraNCM']) {
    assert.ok(text.includes(needle), 'README 应包含: ' + needle);
  }
  const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
  assert.equal(text.includes(version), false, 'README 不写死版本号，管理器内更新后仍适用');
  assert.ok(text.length < 3000, 'README 保持精简，不替代完整文档');
});

test('build-portable: fflate 仅保留 Node ESM 运行时文件且可独立解压', () => {
  assert.deepEqual(FFLATE_RUNTIME_FILES, ['package.json', 'esm/index.mjs', 'LICENSE']);
  const fflateRoot = join(ROOT, 'node_modules', 'fflate');
  const fflatePkg = JSON.parse(readFileSync(join(fflateRoot, 'package.json'), 'utf8'));
  assert.equal(fflatePkg.exports['.'].node.import.default, './esm/index.mjs', 'Node ESM 解析入口应与打包清单一致');
  const base = mkdtempSync(join(tmpdir(), 'extrancm-portable-fflate-'));
  try {
    const pkgDir = join(base, 'node_modules', 'fflate');
    for (const f of FFLATE_RUNTIME_FILES) {
      mkdirSync(dirname(join(pkgDir, f)), { recursive: true });
      copyFileSync(join(fflateRoot, f), join(pkgDir, f));
    }
    const probe = join(base, 'probe.mjs');
    writeFileSync(probe, [
      "import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';",
      "const zipped = zipSync({ 'a.txt': strToU8('ok') });",
      "process.stdout.write(strFromU8(unzipSync(zipped)['a.txt']));"
    ].join('\n'));
    const r = spawnSync(process.execPath, [probe], { cwd: base, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'ok');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('build-portable: isStale/latestMtime 基于 mtime 与目录递归，读取 build-info commit', () => {
  withRoot((root) => {
    assert.equal(isStale(join(root, 'ui', 'dist', 'index.html'), uiInputs(root)), false);
    touch(join(root, 'ui', 'src', 'nested', 'deep.js'), NEWER_TIME);
    assert.equal(isStale(join(root, 'ui', 'dist', 'index.html'), uiInputs(root)), true, '递归子目录新文件应判为过期');
    assert.equal(isStale(join(root, 'does', 'not', 'exist'), uiInputs(root)), true, '目标缺失视为过期');
    assert.equal(latestMtime([join(root, 'ui', 'src')]), new Date(NEWER_TIME).getTime());
    assert.equal(readBuildInfoCommit(root), COMMIT);
    assert.equal(readBuildInfoCommit(join(root, 'missing-root')), '');
    assert.ok(runtimeInputs(root).some((p) => p.endsWith(join('src', 'page', 'runtime'))));
    assert.ok(uiInputs(root).some((p) => p.endsWith(join('ui', 'src'))));
  });
});

test('build-portable: 脚本真实接入 Vite 构建 UI，且 runtime build 不负责 UI', () => {
  const script = readFileSync(join(ROOT, 'scripts', 'build-portable.mjs'), 'utf8');
  assert.match(script, /planPortableBuilds\(/);
  assert.match(script, /if \(plan\.needRuntime\) runNode\('scripts\/build\.mjs'\)/);
  assert.match(script, /if \(plan\.needUi\) runNode\('node_modules\/vite\/bin\/vite\.js', \['build', '--config', 'ui\/vite\.config\.mjs'\]\)/);
  assert.doesNotMatch(script, /if \(needRuntime\) runNode\('scripts\/build\.mjs'\)/, '旧逻辑：仅按 needRuntime 统一构建');
  assert.match(script, /copyDir\(join\(ROOT, 'src'\), join\(APP, 'src'\), \{ exclude: PORTABLE_SRC_EXCLUDES \}\)/);
  assert.match(script, /for \(const f of FFLATE_RUNTIME_FILES\) copyFile\(/);
  assert.doesNotMatch(script, /copyDir\(join\(ROOT, 'node_modules', 'fflate'\)/, 'fflate 不应整目录复制');
  const runtimeBuild = readFileSync(join(ROOT, 'scripts', 'build.mjs'), 'utf8');
  assert.doesNotMatch(runtimeBuild, /vite|ui\/dist|build:ui/, 'scripts/build.mjs 只构建 runtime/build-info，不构建 UI');

  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.build, 'npm run build:runtime && npm run build:ui');
  assert.equal(pkg.scripts['build:ui'], 'vite build --config ui/vite.config.mjs');
  const vitePkg = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'vite', 'package.json'), 'utf8'));
  assert.equal(vitePkg.bin && vitePkg.bin.vite, 'bin/vite.js');
  assert.ok(existsSync(join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')), 'build-portable 使用的 Vite CLI 路径必须存在');
});
