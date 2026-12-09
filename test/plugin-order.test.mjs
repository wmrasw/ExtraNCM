import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sortPluginRecords } from '../src/page/runtime/plugin-order.js';
import { scanPlugins } from '../src/host/plugins.mjs';

test('plugin-order: requirements/loadAfter 稳定排序', () => {
  const list = [
    { slug: 'b', requirements: ['a'] },
    { slug: 'a' },
    { slug: 'c', loadAfter: ['b'] },
    { slug: 'd' }
  ];
  const r = sortPluginRecords(list);
  assert.deepEqual(r.order.map((p) => p.slug), ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.cyclic, []);
});

test('plugin-order: loadBefore 反向约束', () => {
  const list = [{ slug: 'alpha' }, { slug: 'beta', loadBefore: ['alpha'] }];
  const r = sortPluginRecords(list);
  assert.deepEqual(r.order.map((p) => p.slug), ['beta', 'alpha']);
});

test('plugin-order: 缺失依赖忽略、无依赖保持原顺序', () => {
  const list = [{ slug: 'x', requirements: ['missing'] }, { slug: 'y' }, { slug: 'z' }];
  const r = sortPluginRecords(list);
  assert.deepEqual(r.order.map((p) => p.slug), ['x', 'y', 'z']);
});

test('plugin-order: 成环不丢插件并报告 cyclic', () => {
  const list = [{ slug: 'a', loadAfter: ['b'] }, { slug: 'b', loadAfter: ['a'] }];
  const r = sortPluginRecords(list);
  assert.equal(r.order.length, 2);
  assert.deepEqual(r.cyclic.sort(), ['a', 'b']);
});

test('scanPlugins: 透传 requirements/loadAfter/loadBefore', () => {
  const root = mkdtempSync(join(tmpdir(), 'ncm-order-'));
  const dir = join(root, 'plugins_dev');
  const one = join(dir, 'One');
  mkdirSync(one, { recursive: true });
  writeFileSync(join(one, 'manifest.json'), JSON.stringify({
    manifest_version: 1, name: 'One', slug: 'one', version: '1.0.0',
    requirements: ['dep'], loadAfter: ['a'], loadBefore: ['b'],
    injects: { Main: [{ file: 'main.js' }] }
  }));
  writeFileSync(join(one, 'main.js'), 'console.log(1)');
  try {
    const out = scanPlugins(join(root, 'plugins'), dir);
    const rec = out.plugins.find((p) => p.slug === 'one');
    assert.deepEqual(rec.requirements, ['dep']);
    assert.deepEqual(rec.loadAfter, ['a']);
    assert.deepEqual(rec.loadBefore, ['b']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
