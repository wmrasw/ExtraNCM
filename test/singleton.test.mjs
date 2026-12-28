import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireHostLock, releaseHostLock, pidAlive, legacyHostLockCandidates } from '../src/host/singleton.mjs';

function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), 'ncm-lock-'));
  return { dir: dir, file: join(dir, 'host.lock') };
}

test('singleton: 首次获取成功并写入 pid', async () => {
  const t = tempFile();
  try {
    const r = await acquireHostLock({ file: t.file, isHealthy: async () => false, waitMs: 300 });
    assert.equal(r.acquired, true);
    const lock = JSON.parse(readFileSync(t.file, 'utf8'));
    assert.equal(lock.pid, process.pid);
    releaseHostLock(t.file);
    assert.equal(existsSync(t.file), false);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
});

test('singleton: 已有存活 host 时复用', async () => {
  const t = tempFile();
  try {
    writeFileSync(t.file, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
    const r = await acquireHostLock({ file: t.file, isHealthy: async () => true, waitMs: 500 });
    assert.equal(r.acquired, false);
    assert.equal(r.unhealthy, false);
    assert.equal(r.existing.pid, process.pid);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
});

test('singleton: 失效锁会被清理并重新获取', async () => {
  const t = tempFile();
  try {
    writeFileSync(t.file, JSON.stringify({ pid: 999999999 }));
    assert.equal(pidAlive(999999999), false);
    const r = await acquireHostLock({ file: t.file, isHealthy: async () => false, waitMs: 1000 });
    assert.equal(r.acquired, true);
    releaseHostLock(t.file);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
});

test('singleton: 启动中的 host 健康超时不会被接管', async () => {
  const t = tempFile();
  try {
    writeFileSync(t.file, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
    const r = await acquireHostLock({ file: t.file, isHealthy: async () => false, waitMs: 300, staleMs: 120000 });
    assert.equal(r.acquired, false);
    assert.equal(r.unhealthy, true);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
});

test('singleton: 明显过期的存活 PID 锁会被接管', async () => {
  const t = tempFile();
  try {
    writeFileSync(t.file, JSON.stringify({ pid: process.pid, startedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString() }));
    const r = await acquireHostLock({ file: t.file, isHealthy: async () => false, waitMs: 300, staleMs: 1000 });
    assert.equal(r.acquired, true);
    releaseHostLock(t.file);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
});

test('singleton: 共享 user-data host.lock 携带锁主 runtimeFile 供跨版本健康检查', async () => {
  const t = tempFile();
  try {
    const runtimeFile = join(t.dir, 'runtime.json');
    const r = await acquireHostLock({ file: t.file, info: { runtimeFile: runtimeFile, coreVersion: '1.1.29' } });
    assert.equal(r.acquired, true);
    const lock = JSON.parse(readFileSync(t.file, 'utf8'));
    assert.equal(lock.runtimeFile, runtimeFile);
    assert.equal(lock.coreVersion, '1.1.29');
    releaseHostLock(t.file);
  } finally { rmSync(t.dir, { recursive: true, force: true }); }
  const source = readFileSync('src/main.mjs', 'utf8');
  assert.match(source, /const LOCK_FILE = join\(DATA_DIR, 'host\.lock'\)/);
  assert.ok(!source.includes("const LOCK_FILE = join(RUNTIME_DIR, 'host.lock')"));
});

test('singleton: 旧版 per-root host.lock candidates 覆盖本 root、同安装 app 目录与 LOCALAPPDATA 安装目录', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ncm-legacy-lock-'));
  try {
    const runtimeDir = join(dir, 'src-root', 'runtime');
    mkdirSync(runtimeDir, { recursive: true });
    const sameRoot = join(runtimeDir, 'host.lock'); writeFileSync(sameRoot, '{}');
    const packageBase = join(dir, 'pkg');
    const pkgApp = join(packageBase, 'app', '1.1.28', 'runtime'); mkdirSync(pkgApp, { recursive: true });
    const pkgLock = join(pkgApp, 'host.lock'); writeFileSync(pkgLock, '{}');
    const localBase = join(dir, 'local');
    const localApp = join(localBase, 'Programs', 'ExtraNCM', 'app', '1.1.27', 'runtime'); mkdirSync(localApp, { recursive: true });
    const localLock = join(localApp, 'host.lock'); writeFileSync(localLock, '{}');
    const got = legacyHostLockCandidates({ runtimeDir: runtimeDir, packageBaseDir: packageBase, localAppData: localBase }).slice().sort();
    assert.deepEqual(got, [sameRoot, pkgLock, localLock].sort());
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
