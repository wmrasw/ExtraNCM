import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { scanPlugins, readPluginCode } from '../src/host/plugins.mjs';

function makeRoot() { return mkdtempSync(join(tmpdir(), 'ncm-plugins-')); }

test('scanPlugins: packed / dev / broken', () => {
  const root = makeRoot();
  const pluginsDir = join(root, 'plugins');
  const devDir = join(root, 'plugins_dev');
  mkdirSync(pluginsDir, { recursive: true });
  mkdirSync(devDir, { recursive: true });
  const manifest = { manifest_version: 1, name: 'Demo', slug: 'demo', version: '1.0.0', author: 't', injects: { Main: [{ file: 'main.js' }] } };
  writeFileSync(join(pluginsDir, 'Demo.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'main.js': strToU8("console.log('demo')")
  })));
  writeFileSync(join(pluginsDir, 'Broken.plugin'), Buffer.from('not a zip'));
  const devPlugin = join(devDir, 'DevDemo');
  mkdirSync(devPlugin, { recursive: true });
  writeFileSync(join(devPlugin, 'manifest.json'), JSON.stringify(Object.assign({}, manifest, { slug: 'dev-demo', name: 'DevDemo', noDevReload: true, author_link: 'https://example.com/dev', fork_of: 'demo' })));
  writeFileSync(join(devPlugin, 'main.js'), 'console.log("dev")');
  const out = scanPlugins(pluginsDir, devDir);
  assert.equal(out.plugins.length, 3);
  const packed = out.plugins.find((p) => p.slug === 'demo');
  assert.equal(packed.ok, true);
  assert.equal(packed.source, 'packed');
  const broken = out.plugins.find((p) => p.slug === 'Broken');
  assert.equal(broken.ok, false);
  const dev = out.plugins.find((p) => p.slug === 'dev-demo');
  assert.equal(dev.ok, true);
  assert.equal(dev.source, 'dev');
  assert.equal(dev.noDevReload, true);
  assert.equal(dev.authorLink, 'https://example.com/dev');
  assert.equal(dev.forkOf, 'demo');
  assert.deepEqual(dev.injects, { Main: ['main.js'] });
  const code = readPluginCode(pluginsDir, devDir, 'demo');
  assert.match(code.code, /demo/);
  assert.throws(() => readPluginCode(pluginsDir, devDir, 'missing'));
  rmSync(root, { recursive: true, force: true });
});

test('scanPlugins: config schema 与 startup_script 字段', () => {
  const root = makeRoot();
  const pluginsDir = join(root, 'plugins');
  mkdirSync(pluginsDir, { recursive: true });
  const manifest = {
    manifest_version: 1,
    name: 'Cfg',
    slug: 'cfg',
    version: '1.0.0',
    injects: { Main: [{ file: 'main.js' }] },
    config: { schema: { type: 'object', properties: { enabled: { type: 'boolean', title: '启用' } } } },
    permissions: ['net.fetch', 'secrets', 'net.fetch']
  };
  writeFileSync(join(pluginsDir, 'Cfg.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'main.js': strToU8('')
  })));
  const out = scanPlugins(pluginsDir, join(root, 'dev'));
  const rec = out.plugins.find((p) => p.slug === 'cfg');
  assert.equal(rec.configSchema.properties.enabled.type, 'boolean');
  assert.deepEqual(rec.permissions, ['net.fetch', 'secrets']);
  assert.equal(rec.startupScript, 'startup_script.js');
  rmSync(root, { recursive: true, force: true });
});

test('readPluginCode: 兼容 ./dist/main.js 入口路径', () => {
  const root = makeRoot();
  const pluginsDir = join(root, 'plugins');
  const devDir = join(root, 'plugins_dev');
  mkdirSync(pluginsDir, { recursive: true });
  mkdirSync(devDir, { recursive: true });
  const manifest = { manifest_version: 1, name: 'TinyDemo', slug: 'tiny-demo', version: '1.0.0', injects: { Main: [{ file: './dist/main.js' }] } };
  writeFileSync(join(pluginsDir, 'TinyDemo.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'dist/main.js': strToU8('globalThis.__tiny_demo__ = true')
  })));
  try {
    const rec = scanPlugins(pluginsDir, devDir).plugins.find((p) => p.slug === 'tiny-demo');
    assert.equal(rec.entry, 'dist/main.js');
    const src = readPluginCode(pluginsDir, devDir, 'tiny-demo');
    assert.match(src.code, /__tiny_demo__/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('scanPlugins: 接受 manifest_version 2 新规范', () => {
  const root = makeRoot();
  const pluginsDir = join(root, 'plugins');
  const devDir = join(root, 'plugins_dev');
  mkdirSync(pluginsDir, { recursive: true });
  mkdirSync(devDir, { recursive: true });
  const manifest = { manifest_version: 2, slug: 'modern-demo', name: 'ModernDemo', version: '2.0.0', type: 'extension', entry: { main: 'main.js', startup: 'startup.js' }, permissions: ['storage'] };
  writeFileSync(join(pluginsDir, 'modern-demo.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'main.js': strToU8('export default {}'),
    'startup.js': strToU8('')
  })));
  try {
    const rec = scanPlugins(pluginsDir, devDir).plugins.find((p) => p.slug === 'modern-demo');
    assert.ok(rec);
    assert.equal(rec.ok, true);
    assert.equal(rec.apiVersion, 2);
    assert.equal(rec.entry, 'main.js');
    assert.equal(rec.startupScript, 'startup.js');
    assert.deepEqual(rec.permissions, ['storage']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('scanPlugins: v2 可用 injects.Main + schema 配置', () => {
  const root = makeRoot();
  const pluginsDir = join(root, 'plugins');
  const devDir = join(root, 'plugins_dev');
  mkdirSync(pluginsDir, { recursive: true });
  mkdirSync(devDir, { recursive: true });
  const manifest = {
    manifest_version: 2, slug: 'v2-injects', name: 'V2Injects', version: '1.0.0',
    injects: { Main: [{ file: 'main.js' }] },
    config: { schema: { type: 'object', properties: { enabled: { type: 'boolean', default: true } } } },
    permissions: ['storage']
  };
  writeFileSync(join(pluginsDir, 'v2-injects.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'main.js': strToU8('plugin.onLoad(function (ctx) {});')
  })));
  try {
    const rec = scanPlugins(pluginsDir, devDir).plugins.find((p) => p.slug === 'v2-injects');
    assert.ok(rec);
    assert.equal(rec.ok, true);
    assert.equal(rec.apiVersion, 2);
    assert.equal(rec.entry, 'main.js');
    assert.equal(rec.configSchema.properties.enabled.type, 'boolean');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

