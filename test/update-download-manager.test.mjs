import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createUpdateDownloadManager } from '../src/host/update-download-manager.mjs';

const pkg = {
  installer: { url: 'https://example.com/setup.exe', sha256: 'a'.repeat(64), size: 10 },
  portable: { url: 'https://example.com/portable.zip', sha256: 'b'.repeat(64), size: 20 }
};

test('update download manager: check 等待期间并发 start 只允许一个', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-dlm-'));
  try {
    let releaseCheck;
    let downloads = 0;
    const check = () => new Promise((resolve) => {
      releaseCheck = () => resolve({ updateAvailable: true, latestVersion: '9.9.9', packages: pkg });
    });
    const manager = createUpdateDownloadManager({
      dataDir: root,
      check,
      download: async (opts) => {
        downloads += 1;
        opts.onProgress({ downloaded: 20, total: 20 });
        return { file: opts.file, size: 20, sha256: opts.sha256 };
      }
    });
    const first = manager.start('portable');
    const second = manager.start('portable');
    await assert.rejects(second, /已有更新包正在下载/);
    assert.equal(downloads, 0, 'check 未完成时不应开始任何下载');
    releaseCheck();
    const started = await first;
    assert.equal(started.status, 'downloading');
    const done = await manager.wait();
    assert.equal(done.status, 'done');
    assert.equal(done.verified, true);
    assert.equal(downloads, 1, '只允许一次下载（旧实现会并发写同一个文件）');
    // 完成后可再次 start
    releaseCheck = null;
    const again = manager.start('portable');
    // 第二次 check 仍由延迟 Promise 控制：等它注册完后释放
    await new Promise((r) => setTimeout(r, 10));
    releaseCheck();
    await again;
    const done2 = await manager.wait();
    assert.equal(done2.status, 'done');
    assert.equal(downloads, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('update download manager: check 失败后互斥标记必须释放', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-dlm2-'));
  try {
    let fail = true;
    const manager = createUpdateDownloadManager({
      dataDir: root,
      check: async () => {
        if (fail) throw new Error('offline');
        return { updateAvailable: true, latestVersion: '9.9.9', packages: pkg };
      },
      download: async (opts) => ({ file: opts.file, size: 20, sha256: opts.sha256 })
    });
    await assert.rejects(manager.start('portable'), /offline/);
    fail = false;
    const started = await manager.start('portable');
    assert.equal(started.status, 'downloading');
    const done = await manager.wait();
    assert.equal(done.status, 'done');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
