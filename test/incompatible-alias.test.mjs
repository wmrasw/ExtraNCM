import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { incompatibleSlugs, mergeIncompatible } from '../src/shared/plugin-incompatible.mjs';
import { normalizeIndex } from '../src/host/market.mjs';
import { scanPlugins } from '../src/host/plugins.mjs';

test('incompatible 兼容别名：manifest/manifestIndex 两字段合并去重、过滤非法项、上限 16', () => {
  assert.deepEqual(incompatibleSlugs({ incompatibleWith: ['a-slug'], incompatible: ['b-slug', 'a-slug'] }), ['a-slug', 'b-slug']);
  assert.deepEqual(incompatibleSlugs({ incompatible: ['../bad', 'ok-slug', 42, 'ok-slug'] }), ['ok-slug']);
  assert.equal(incompatibleSlugs({ incompatible: Array.from({ length: 20 }, (_, i) => 's' + i) }).length, 16);
  assert.deepEqual(mergeIncompatible({ incompatible: ['a-slug'] }, { incompatibleWith: ['b-slug'], incompatible: ['a-slug'] }), ['a-slug', 'b-slug']);
});

test('市场索引：incompatible 归一化为 incompatibleWith；安装计划合并索引与 manifest', () => {
  const [e] = normalizeIndex([{ slug: 'legacy', name: 'Legacy', version: '1.0.0', incompatible: ['conflict-one'] }]);
  assert.deepEqual(e.incompatibleWith, ['conflict-one']);
  const [e2] = normalizeIndex([{ slug: 'combo', name: 'Combo', version: '1.0.0', incompatibleWith: ['y-slug'], incompatible: ['x-slug'] }]);
  assert.deepEqual(e2.incompatibleWith, ['y-slug', 'x-slug']);
  assert.match(readFileSync('src/host/market.mjs', 'utf8'), /mergeIncompatible\(e, pkg\.manifest\)/);
});

test('已安装 v1 插件：manifest.incompatible 读成 incompatibleWith', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-incompat-'));
  try {
    const manifest = { manifest_version: 1, slug: 'legacy-conflict', name: 'Legacy Conflict', version: '1.0.0', author: 'x', injects: { Main: [{ file: 'main.js' }] }, incompatible: ['conflict-a'], incompatibleWith: ['conflict-b'] };
    writeFileSync(join(dir, 'legacy-conflict.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest)), 'main.js': strToU8('// noop') })));
    const scan = scanPlugins(dir, join(dir, 'dev'));
    const rec = scan.plugins.find((p) => p.slug === 'legacy-conflict');
    assert.ok(rec, JSON.stringify(scan));
    assert.equal(rec.ok, true, JSON.stringify(rec));
    assert.deepEqual(rec.incompatibleWith, ['conflict-b', 'conflict-a']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
