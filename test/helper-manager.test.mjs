import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHelperManager } from '../src/host/helper.mjs';
import { notifyOverlayClosedOnHelperExit } from '../src/host/helper-exit.mjs';

function makeFakeChild() {
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.killed = false;
  child.kill = function () { child.killed = true; return true; };
  return child;
}

function tempRoot() {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-helper-mgr-'));
  mkdirSync(join(dir, 'helper', 'bin'), { recursive: true });
  writeFileSync(join(dir, 'helper', 'bin', 'extrancm-helper.exe'), '');
  return dir;
}

test('helper manager: helper 退出后 stdin EPIPE 不让 host 崩溃，等待请求被拒绝并触发 onExit', async () => {
  const root = tempRoot();
  const child = makeFakeChild();
  const exits = [];
  const mgr = createHelperManager({ rootDir: root, spawnFn: () => child, onExit: (info) => exits.push(info) });
  try {
    const req = mgr.request('audio.fft.stop', {}, 2000);
    const pending = assert.rejects(req, /helper stdin error|EPIPE/);
    assert.equal(mgr.status().running, true);
    child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    await pending;
    assert.match(mgr.status().lastError, /helper stdin error/);
    assert.equal(child.killed, true, 'stdin 断开后应尝试结束 helper');
    assert.equal(exits.length, 0, 'exit 事件前不调用 onExit');
    child.emit('exit', 1, null);
    assert.equal(mgr.status().running, false);
    assert.equal(exits.length, 1);
    assert.equal(exits[0].code, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('helper manager: child spawn error 拒绝等待请求并释放状态，迟到 exit 不重复 onExit', async () => {
  const root = tempRoot();
  const child = makeFakeChild();
  const exits = [];
  const mgr = createHelperManager({ rootDir: root, spawnFn: () => child, onExit: (info) => exits.push(info) });
  try {
    const req = mgr.request('overlay.hide', {}, 2000);
    const pending = assert.rejects(req, /helper 启动\/运行错误|ENOENT/);
    child.emit('error', new Error('spawn ENOENT'));
    await pending;
    assert.equal(mgr.status().running, false);
    assert.equal(exits.length, 1);
    assert.match(String(exits[0].error), /ENOENT/);
    child.emit('exit', 1, null);
    assert.equal(exits.length, 1, '迟到 exit 不应重复触发 onExit');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('helper manager: stop() 拒绝等待请求并清理状态', async () => {
  const root = tempRoot();
  const child = makeFakeChild();
  const mgr = createHelperManager({ rootDir: root, spawnFn: () => child });
  try {
    const req = mgr.request('overlay.hide', {}, 2000);
    const pending = assert.rejects(req, /helper stopped/);
    mgr.stop();
    await pending;
    assert.equal(mgr.status().running, false);
    assert.equal(child.killed, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('helper exit: 向仍存活的 page handle 补发 closed(host)，loader 不可达时只记录不抛错', async () => {
  const calls = [];
  const logs = [];
  const loader = { evalPage: async (expr) => { calls.push(expr); return { ok: true }; } };
  const sent = notifyOverlayClosedOnHelperExit(loader, [
    { windowId: 'w1', slug: 'alpha' },
    { windowId: 'w2', slug: 'beta' },
    { windowId: '', slug: 'ignored' },
    { windowId: 'w3', slug: '' }
  ], (...args) => logs.push(args.join(' ')));
  assert.equal(sent, 2);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.length, 2);
  assert.match(calls[0], /__extrancmV2OverlayDispatch/);
  assert.match(calls[0], /"alpha"/);
  assert.match(calls[0], /"w1"/);
  assert.ok(calls[0].includes('"reason":"host"'));
  assert.ok(calls[0].includes('"closed"'));
  assert.match(calls[1], /"beta"/);
  assert.match(calls[1], /"w2"/);
  assert.ok(logs.some((l) => l.includes('helper.overlay synthetic closed events: 2')));

  // loader 未就绪：不抛错、不派发
  assert.equal(notifyOverlayClosedOnHelperExit(null, [{ windowId: 'w1', slug: 'alpha' }], () => {}), 0);
  // loader 返回 not attached：记录 skipped，不影响 host
  const logs2 = [];
  const sent2 = notifyOverlayClosedOnHelperExit({ evalPage: () => ({ ok: false, error: 'not attached' }) }, [{ windowId: 'w1', slug: 'alpha' }], (...args) => logs2.push(args.join(' ')));
  assert.equal(sent2, 1);
  await new Promise((r) => setImmediate(r));
  assert.ok(logs2.some((l) => l.includes('overlay closed on helper exit skipped')));
});
