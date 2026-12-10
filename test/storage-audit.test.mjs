import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStorageAudit } from '../src/host/storage-audit.mjs';

test('storage audit captures baseline, reports added keys and cleans only them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-storage-audit-'));
  let keys = ['client.key', 'config.betterncm.old'];
  const removed = [];
  const audit = createStorageAudit({
    dataDir: dir,
    readKeys: async () => keys.slice(),
    ignoreKey: (key) => key.startsWith('client.'),
    removeKeys: async (list) => {
      const gone = [];
      for (const key of list) {
        if (keys.includes(key)) { keys = keys.filter((k) => k !== key); gone.push(key); removed.push(key); }
      }
      return { ok: true, removed: gone, errors: [] };
    }
  });
  try {
    assert.equal((await audit.capture('demo')).ok, true);
    keys.push('demo.plugin-key', 'demo.another', 'client.new-key');
    const residue = await audit.residue('demo');
    assert.equal(residue.ok, true);
    assert.deepEqual(residue.keys, ['demo.plugin-key', 'demo.another']);
    assert.deepEqual(keys, ['client.key', 'config.betterncm.old', 'demo.plugin-key', 'demo.another', 'client.new-key']);
    const cleaned = await audit.cleanup('demo');
    assert.equal(cleaned.ok, true);
    assert.deepEqual(removed, ['demo.plugin-key', 'demo.another']);
    assert.deepEqual(keys, ['client.key', 'config.betterncm.old', 'client.new-key']);
    assert.equal((await audit.cleanup('demo')).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
