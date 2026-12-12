import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createUpdateChecker, normalizeUpdateManifest } from '../src/host/update.mjs';

const sha = 'a'.repeat(64);

function manifest(version, extra) {
  return Object.assign({
    version,
    channel: 'stable',
    releasedAt: '2026-12-12',
    notes: 'test notes',
    installer: { url: 'https://example.com/setup.exe', sha256: sha, size: 123 },
    portable: { url: 'https://example.com/portable.zip', sha256: sha, size: 456 }
  }, extra || {});
}

test('update checker detects a newer version and keeps packages', async () => {
  const checker = createUpdateChecker({
    currentVersion: '0.7.4',
    netFetch: async () => ({ ok: true, json: manifest('0.8.0') })
  });
  const result = await checker.check(true);
  assert.equal(result.currentVersion, '0.7.4');
  assert.equal(result.latestVersion, '0.8.0');
  assert.equal(result.updateAvailable, true);
  assert.equal(result.packages.installer.size, 123);
});

test('update checker reports latest version', async () => {
  const checker = createUpdateChecker({
    currentVersion: '0.7.4',
    netFetch: async () => ({ ok: true, json: manifest('0.7.4') })
  });
  assert.equal((await checker.check(true)).updateAvailable, false);
});

test('update checker rejects invalid manifest version', async () => {
  const checker = createUpdateChecker({
    currentVersion: '0.7.4',
    netFetch: async () => ({ ok: true, json: manifest('not-semver') })
  });
  await assert.rejects(() => checker.check(true), /严格 semver/);
});

test('update checker can read a local file for development', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-update-'));
  try {
    const file = join(root, 'update.json');
    writeFileSync(file, JSON.stringify(manifest('0.8.0')));
    const checker = createUpdateChecker({ currentVersion: '0.7.4', file, netFetch: null });
    const result = await checker.check(true);
    assert.equal(result.updateAvailable, true);
    assert.equal(normalizeUpdateManifest(manifest('0.8.0')).version, '0.8.0');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
