import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createUpdateDownloadManager } from '../src/host/update-download-manager.mjs';

const pkg = {
  installer: { url: 'https://example.com/setup.exe', sha256: 'a'.repeat(64), size: 10 },
  portable: { url: 'https://example.com/portable.zip', sha256: 'b'.repeat(64), size: 20 }
};

function checker() {
  return async () => ({ updateAvailable: true, latestVersion: '0.8.0', packages: pkg });
}

test('update download manager records progress and completion', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-download-'));
  try {
    const manager = createUpdateDownloadManager({
      dataDir: root,
      check: checker(),
      download: async (opts) => {
        opts.onProgress({ downloaded: 5, total: 20 });
        opts.onProgress({ downloaded: 20, total: 20 });
        return { file: opts.file, size: 20, sha256: 'b'.repeat(64) };
      }
    });
    const started = await manager.start('portable');
    assert.equal(started.status, 'downloading');
    const done = await manager.wait();
    assert.equal(done.status, 'done');
    assert.equal(done.percent, 100);
    assert.equal(done.verified, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('update download manager rejects unknown kind', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-download-'));
  try {
    const manager = createUpdateDownloadManager({ dataDir: root, check: checker(), download: async () => ({ file: 'x', size: 1, sha256: 'a'.repeat(64) }) });
    await assert.rejects(() => manager.start('nope'), /未知更新包类型/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
