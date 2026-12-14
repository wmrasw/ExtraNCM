import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(root, 'docs', 'plugin', 'examples');

test('examples: 示例 manifest 均通过校验并声明互斥', () => {
  for (const name of ['hello-v2', 'permission-demo', 'wooden-fish', 'wooden-fish-page', 'background-picker']) {
    const dir = join(examples, name);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    const errors = validateV2Manifest(manifest, (rel) => existsSync(join(dir, rel)));
    assert.deepEqual(errors, [], name + ': ' + errors.join('; '));
  }
  const fish = JSON.parse(readFileSync(join(examples, 'wooden-fish', 'manifest.json'), 'utf8'));
  const page = JSON.parse(readFileSync(join(examples, 'wooden-fish-page', 'manifest.json'), 'utf8'));
  assert.deepEqual(fish.incompatibleWith, ['wooden-fish-page']);
  assert.deepEqual(page.incompatibleWith, ['wooden-fish']);
  const bg = JSON.parse(readFileSync(join(examples, 'background-picker', 'manifest.json'), 'utf8'));
  assert.deepEqual(bg.permissions, ['files']);
  assert.ok(bg.engines && bg.engines.extrancm);
});

test('examples: config.page 协议校验来源并消费主题', () => {
  const html = readFileSync(join(examples, 'wooden-fish-page', 'settings.html'), 'utf8');
  assert.match(html, /e\.source !== window\.parent/);
  assert.match(html, /extrancm:ready/);
  assert.match(html, /payload\.theme/);
});

test('examples: background-picker 使用 layers/onUninstall/取消处理', () => {
  const src = readFileSync(join(examples, 'background-picker', 'main.js'), 'utf8');
  assert.match(src, /ctx\.layers\.mount\('floating'/);
  assert.match(src, /ctx\.onUninstall/);
  assert.match(src, /已取消/);
  assert.match(src, /decodeImage/);
});

test('v2 hijacks 必须声明 client.hijack 权限', () => {
  const baseManifest = { manifest_version: 2, api_version: '2.0', slug: 'hijack-demo', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] }, hijacks: { '>=3.1.41': { 'module:x': { type: 'replace', rule: 'builtin:x' } } } };
  const files = () => true;
  const denied = validateV2Manifest(baseManifest, files);
  assert.ok(denied.some((e) => e.includes('client.hijack')), denied.join('; '));
  const allowed = validateV2Manifest(Object.assign({}, baseManifest, { permissions: ['client.hijack'] }), files);
  assert.deepEqual(allowed, []);
});
