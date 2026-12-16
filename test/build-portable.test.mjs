import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isStale, latestMtime, planPortableBuilds, readBuildInfoCommit, runtimeInputs, uiInputs } from '../scripts/build-portable.mjs';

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
  const runtimeBuild = readFileSync(join(ROOT, 'scripts', 'build.mjs'), 'utf8');
  assert.doesNotMatch(runtimeBuild, /vite|ui\/dist|build:ui/, 'scripts/build.mjs 只构建 runtime/build-info，不构建 UI');

  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.build, 'npm run build:runtime && npm run build:ui');
  assert.equal(pkg.scripts['build:ui'], 'vite build --config ui/vite.config.mjs');
  const vitePkg = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'vite', 'package.json'), 'utf8'));
  assert.equal(vitePkg.bin && vitePkg.bin.vite, 'bin/vite.js');
  assert.ok(existsSync(join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')), 'build-portable 使用的 Vite CLI 路径必须存在');
});
