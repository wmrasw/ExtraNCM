import test from 'node:test';
import assert from 'node:assert/strict';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const base = {
  manifest_version: 2,
  api_version: '2.0',
  slug: 'shared-lib',
  name: 'Shared Lib',
  version: '1.0.0',
  type: 'library',
  userVisible: false,
  injects: { Main: [{ file: 'main.js' }] }
};
const exists = (file) => file === 'main.js';

test('v2 library requires library.apiVersion', () => {
  const errors = validateV2Manifest(Object.assign({}, base), exists);
  assert.ok(errors.some((e) => /library\.apiVersion/.test(e)));
  assert.deepEqual(validateV2Manifest(Object.assign({}, base, { library: { apiVersion: '1' } }), exists), []);
});

test('v2 non-library cannot declare library field', () => {
  const errors = validateV2Manifest(Object.assign({}, base, { type: 'extension', library: { apiVersion: '1' } }), exists);
  assert.ok(errors.some((e) => /只有 type: library/.test(e)));
});
