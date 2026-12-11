import test from 'node:test';
import assert from 'node:assert/strict';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const base = {
  manifest_version: 2,
  api_version: '2.0',
  slug: 'demo',
  name: 'Demo',
  version: '1.0.0',
  injects: { Main: [{ file: 'main.js' }] }
};
const exists = (file) => file === 'main.js';

test('v2 incompatibleWith accepts valid other slugs', () => {
  const errors = validateV2Manifest(Object.assign({}, base, { incompatibleWith: ['other', 'another-plugin'] }), exists);
  assert.deepEqual(errors, []);
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { incompatibleWith: ['AppleNowPlaying', 'FuriganaapifixedJanpaneseFonts'] }), exists), []);
});

test('v2 incompatibleWith rejects self and duplicates', () => {
  const errors = validateV2Manifest(Object.assign({}, base, { incompatibleWith: ['demo', 'other', 'other'] }), exists);
  assert.ok(errors.some((e) => /不能包含自己/.test(e)));
  assert.ok(errors.some((e) => /重复/.test(e)));
});

test('v2 incompatibleWith rejects non-array', () => {
  const errors = validateV2Manifest(Object.assign({}, base, { incompatibleWith: 'other' }), exists);
  assert.ok(errors.some((e) => /必须是数组/.test(e)));
});
