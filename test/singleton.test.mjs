import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireHostLock, releaseHostLock, pidAlive } from '../src/host/singleton.mjs';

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
