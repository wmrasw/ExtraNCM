import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSecretStore } from '../src/host/secrets.mjs';

test('secret store: set/get/remove/list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ncm-secrets-'));
  const s = createSecretStore(dir);
  assert.equal(s.get('a'), null);
  s.set('plugin.demo.token', 'abc123');
  assert.equal(s.get('plugin.demo.token'), 'abc123');
  assert.deepEqual(s.list('plugin.demo.'), ['plugin.demo.token']);
  s.set('plugin.other.x', 'y');
  assert.equal(s.list('plugin.demo.').length, 1);
  s.remove('plugin.demo.token');
  assert.equal(s.get('plugin.demo.token'), null);
  s.set('k', null);
  assert.equal(s.get('k'), null);
  rmSync(dir, { recursive: true, force: true });
});
