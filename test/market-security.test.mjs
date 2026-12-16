import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { normalizeIndex, createMarket } from '../src/host/market.mjs';

function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }

function makePluginZip(slug, version) {
  return Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: slug, slug: slug, version: version || '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8('')
  }));
}

function makeFixture(entries, packagesByUrl) {
  const root = mkdtempSync(join(tmpdir(), 'ncm-market-security-'));
  const dataDir = join(root, 'data');
  const pluginsDir = join(root, 'plugins');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(pluginsDir, { recursive: true });
  const netFetch = async (req) => {
    if (req.url.endsWith('/plugins.json')) return { ok: true, status: 200, json: entries };
    const found = Object.keys(packagesByUrl).find((k) => req.url.endsWith(k));
    if (found) return { ok: true, status: 200, bodyBase64: packagesByUrl[found].toString('base64'), size: packagesByUrl[found].length };
    throw new Error('unexpected url ' + req.url);
  };
  const market = createMarket({ dataDir, pluginsDir, netFetch, pluginState: { setDisabled() {} } });
  return { root, dataDir, pluginsDir, market };
}

test('market security: 索引只接受安全 slug（拒绝 ../、点段、分隔符、超长）', () => {
  const entries = normalizeIndex([
    { slug: 'good-1', name: 'Good' },
    { slug: 'a', name: 'One' },
    { slug: 'NoSlug', name: 'Upper' },
    { slug: 'a.b_c-d', name: 'Punct' },
    { slug: 'a'.repeat(64), name: 'Max' },
    { slug: '../evil', name: 'Traversal' },
    { slug: '..', name: 'DotDot' },
    { slug: '.', name: 'Dot' },
    { slug: '.hidden', name: 'Hidden' },
    { slug: 'a/b', name: 'Slash' },
    { slug: 'a\\b', name: 'Backslash' },
    { slug: 'a'.repeat(65), name: 'TooLong' },
    { slug: '-leading', name: 'Dash' },
    { slug: 'with space', name: 'Space' }
  ]);
  assert.deepEqual(entries.map((e) => e.slug), ['good-1', 'a', 'NoSlug', 'a.b_c-d', 'a'.repeat(64)]);
});

test('market security: requirements 中的 ../evil 依赖被拒，且不写任何文件', async () => {
  const evil = makePluginZip('../evil', '1.0.0');
  const demo = makePluginZip('demo', '1.0.0');
  const entries = [
    { slug: '../evil', name: 'Evil', version: '1.0.0', file: 'evil.plugin', 'file-url': 'plugins/evil.plugin', sha256: sha256(evil), size: evil.length },
    { slug: 'demo', name: 'Demo', version: '1.0.0', file: 'demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length, requirements: ['../evil'] }
  ];
  const f = makeFixture(entries, { 'plugins/evil.plugin': evil, 'plugins/demo.plugin': demo });
  try {
    await assert.rejects(() => f.market.install('demo', 'https://example.com/base/'), /依赖|非法/);
    assert.deepEqual(readdirSync(f.pluginsDir), []);
    assert.equal(existsSync(join(f.root, 'evil.plugin')), false);
    assert.equal(existsSync(join(f.root, '..', 'evil.plugin')), false);
    assert.equal(existsSync(join(f.root, 'data', 'downloads')), false);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('market security: 非法根 slug 被拒（点段/分隔符）', async () => {
  const f = makeFixture([], {});
  try {
    for (const s of ['../evil', '..', '.', 'a/b', 'a\\b', '.hidden']) {
      await assert.rejects(() => f.market.install(s, 'https://example.com/base/'), /非法 slug/, s);
      await assert.rejects(() => f.market.planInstall(s, 'https://example.com/base/'), /非法 slug/, s);
    }
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('market security: 索引 entry.file 的路径穿越被忽略并回落到 slug.plugin（仍在 pluginsDir）', async () => {
  const demo = makePluginZip('demo', '1.0.0');
  const entries = [
    { slug: 'demo', name: 'Demo', version: '1.0.0', file: '../demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length }
  ];
  const f = makeFixture(entries, { 'plugins/demo.plugin': demo });
  try {
    const r = await f.market.install('demo', 'https://example.com/base/');
    assert.equal(r.ok, true);
    assert.ok(existsSync(join(f.pluginsDir, 'demo.plugin')));
    assert.equal(existsSync(join(f.root, 'demo.plugin')), false);
    assert.deepEqual(readdirSync(f.pluginsDir), ['demo.plugin']);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});
