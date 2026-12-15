import test from 'node:test';
import assert from 'node:assert/strict';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

function fileExists(rel) { return ['main.js', 'startup.js', 'settings.html'].includes(rel); }

test('v2 validator: 拒绝非法 slug/版本/入口/权限/路径', () => {
  const base = { manifest_version: 2, version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } };
  for (const mv of [undefined, 1, 3, '2x']) {
    const errs = validateV2Manifest(Object.assign({}, base, { slug: 'ok', manifest_version: mv }), fileExists);
    assert.ok(errs.some((e) => e.indexOf('manifest_version') >= 0), 'manifest_version=' + String(mv) + ' 应被拒绝');
  }
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'Bad Slug' }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', version: '1.0' }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', injects: {} }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', permissions: ['unknown'] }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', injects: { Main: [{ file: '../escape.js' }] } }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', injects: { Main: [{ file: 'missing.js' }] } }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', slots: ['theme', 'theme'] }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', slots: ['bad'] }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', slots: 'theme' }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', userVisible: 'no' }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', permissions: [], client: { launchArgs: ['--force-device-scale-factor=1'] } }), fileExists).length > 0);
  assert.ok(validateV2Manifest(Object.assign({}, base, { slug: 'ok', permissions: ['client.launch'], client: { launchArgs: ['--evil'] } }), fileExists).length > 0);
});

test('v2 validator: 接受合法 injects/schema/page', () => {
  const manifest = {
    manifest_version: 2, slug: 'ok', version: '1.0.0', api_version: '2.0',
    injects: { Main: [{ file: 'main.js' }] },
    config: { page: 'settings.html' },
    permissions: ['storage', 'files', 'client.launch', 'audio.fft', 'market.sources'],
    client: { launchArgs: ['--force-device-scale-factor=1.1'] },
    slots: ['theme', 'player'],
    userVisible: false,
    engines: { ncm: '>=3.1.41', extrancm: '>=0.2.0', api: '>=2.0' }
  };
  assert.deepEqual(validateV2Manifest(manifest, fileExists), []);
  manifest.engines.custom = '>=1.0.0';
  assert.ok(validateV2Manifest(manifest, fileExists).some((e) => e.indexOf('engines') >= 0));
});
