import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { listLicenses, readLicense } from '../src/host/licenses.mjs';

test('license list exposes whitelist entries', () => {
  const list = listLicenses();
  assert.ok(list.some((x) => x.id === 'project' && x.license === 'Apache-2.0'));
  assert.ok(list.some((x) => x.id === 'node' && x.license === 'MIT'));
  assert.equal(list.some((x) => x.id === '../LICENSE'), false);
});

test('readLicense only reads whitelisted files', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-license-'));
  try {
    mkdirSync(join(root, 'licenses'), { recursive: true });
    writeFileSync(join(root, 'licenses', 'node-LICENSE'), 'Node license text');
    assert.equal(readLicense(root, 'node').text, 'Node license text');
    assert.equal(readLicense(root, '../LICENSE'), null);
    assert.equal(readLicense(root, 'missing'), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
