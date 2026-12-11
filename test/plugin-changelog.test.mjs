import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { zipSync } from 'fflate';
import { scanPlugins, readPluginChangelog } from '../src/host/plugins.mjs';

function pack(pluginsDir, slug, extra) {
  const manifest = Object.assign({
    manifest_version: 2,
    api_version: '2.0',
    slug,
    name: 'Test ' + slug,
    version: '1.2.0',
    author: 'Tester',
    homepage: 'https://example.com/home',
    repository: 'https://example.com/repo',
    injects: { Main: [{ file: 'main.js' }] }
  }, extra || {});
  const files = {
    'manifest.json': Buffer.from(JSON.stringify(manifest)),
    'main.js': Buffer.from('plugin.onLoad(function(){});')
  };
  if (extra && extra.changelog !== undefined) files['CHANGELOG.md'] = Buffer.from(extra.changelog);
  const buf = zipSync(files, { mtime: new Date('1980-01-01T00:00:00Z') });
  writeFileSync(join(pluginsDir, slug + '.plugin'), Buffer.from(buf));
}

test('manifest homepage/repository and CHANGELOG are exposed', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-changelog-'));
  const plugins = join(root, 'plugins');
  const dev = join(root, 'dev');
  mkdirSync(plugins);
  mkdirSync(dev);
  try {
    pack(plugins, 'changelog-demo', { changelog: '# 1.2.0\n\n- hello\n' });
    const scan = scanPlugins(plugins, dev);
    const rec = scan.plugins.find((p) => p.slug === 'changelog-demo');
    assert.equal(rec.ok, true);
    assert.equal(rec.homepage, 'https://example.com/home');
    assert.equal(rec.repository, 'https://example.com/repo');
    const log = readPluginChangelog(plugins, dev, 'changelog-demo');
    assert.equal(log.filename, 'CHANGELOG.md');
    assert.match(log.text, /hello/);
    assert.equal(log.truncated, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('invalid homepage/repository are ignored and missing CHANGELOG returns null', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-changelog-'));
  const plugins = join(root, 'plugins');
  const dev = join(root, 'dev');
  mkdirSync(plugins);
  mkdirSync(dev);
  try {
    pack(plugins, 'no-log', { homepage: 'javascript:alert(1)', repository: 'file:///tmp/x' });
    const rec = scanPlugins(plugins, dev).plugins.find((p) => p.slug === 'no-log');
    assert.equal(rec.homepage, null);
    assert.equal(rec.repository, null);
    assert.equal(readPluginChangelog(plugins, dev, 'no-log'), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
