import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cleanupOldAppVersions } from '../src/host/app-cleanup.mjs';

test('cleanup keeps current and removes old versions/staging dirs', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-clean-'));
  try {
    for (const name of ['0.7.4', '0.7.5-test', '0.7.4.update-abc', '0.7.4.old-def', 'notes']) mkdirSync(join(root, 'app', name), { recursive: true });
    writeFileSync(join(root, 'app', '0.7.4', 'x'), 'x');
    const removed = cleanupOldAppVersions(root, '0.7.5-test');
    assert.deepEqual(removed.sort(), ['0.7.4', '0.7.4.old-def', '0.7.4.update-abc']);
    assert.equal(existsSync(join(root, 'app', '0.7.5-test')), true);
    assert.equal(existsSync(join(root, 'app', 'notes')), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
