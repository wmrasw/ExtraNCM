import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPluginDataStore } from '../src/host/plugin-data.mjs';

test('plugin-data: 按 slug 隔离且阻止越界', () => {
  const root = mkdtempSync(join(tmpdir(), 'ncm-pdata-'));
  const store = createPluginDataStore(root);
  store.writeFileText('demo', { path: 'a.txt', content: 'hello' });
  assert.equal(store.readFileText('demo', { path: 'a.txt' }), 'hello');
  assert.deepEqual(store.readDir('demo', { path: '.' }), ['a.txt']);
  assert.equal(store.exists('demo', { path: 'a.txt' }), true);
  store.writeFileText('other', { path: 'a.txt', content: 'other' });
  assert.equal(store.readFileText('other', { path: 'a.txt' }), 'other');
  assert.throws(() => store.readFileText('demo', { path: '../other/a.txt' }));
  assert.throws(() => store.readFileText('demo', { path: join(root, 'outside.txt') }));
  assert.throws(() => store.readFileText('../escape', { path: 'a.txt' }));
  rmSync(root, { recursive: true, force: true });
});
