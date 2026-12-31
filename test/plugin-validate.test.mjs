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
    permissions: ['storage', 'files', 'client.launch', 'audio.fft', 'audio.stream', 'market.sources'],
    client: { launchArgs: ['--force-device-scale-factor=1.1'] },
    slots: ['theme', 'player'],
    userVisible: false,
    engines: { ncm: '>=3.1.41', extrancm: '>=0.2.0', api: '>=2.0' }
  };
  assert.deepEqual(validateV2Manifest(manifest, fileExists), []);
  manifest.engines.custom = '>=1.0.0';
  assert.ok(validateV2Manifest(manifest, fileExists).some((e) => e.indexOf('engines') >= 0));
});

test('v2 validator: 主入口支持 entry.main、injects.Main 与 /pub/app.html 键', () => {
  const base = { manifest_version: 2, slug: 'entry-test', version: '1.0.0' };
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { entry: { main: 'main.js' } }), fileExists), []);
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { injects: { Main: [{ file: 'main.js' }] } }), fileExists), []);
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { injects: { '/pub/app.html': [{ file: 'main.js' }] } }), fileExists), []);
  // injects 首项为字符串时与 plugins.mjs normalize() 的 firstEntry 兼容
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { injects: { '/pub/app.html': ['main.js'] } }), fileExists), []);
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { injects: { Main: ['main.js'] } }), fileExists), []);

  // /pub/app.html 文件缺失或入口为空仍必须拒绝
  const missing = validateV2Manifest(Object.assign({}, base, { injects: { '/pub/app.html': [{ file: 'missing.js' }] } }), fileExists);
  assert.ok(missing.some((e) => e.includes('入口文件不存在: missing.js')), missing.join('; '));
  assert.ok(missing.some((e) => e.includes('injects 文件不存在: missing.js')), missing.join('; '));
  assert.ok(validateV2Manifest(Object.assign({}, base, { injects: { '/pub/app.html': [] } }), fileExists).some((e) => e.includes('必须声明 entry.main')));
  // 只有非主页面 injects 时仍要求主入口
  assert.ok(validateV2Manifest(Object.assign({}, base, { injects: { subApp: [{ file: 'main.js' }] } }), fileExists).some((e) => e.includes('必须声明 entry.main')));
  // entry.main 优先作为主入口，但其它 injects 仍会逐一校验
  const both = validateV2Manifest(Object.assign({}, base, { entry: { main: 'main.js' }, injects: { Main: [{ file: 'missing.js' }] } }), fileExists);
  assert.ok(both.some((e) => e.includes('injects 文件不存在: missing.js')), both.join('; '));
});
