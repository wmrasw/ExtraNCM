import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVersion, compareVersions, satisfies } from '../src/shared/semver.mjs';

test('semver: parse/compare/satisfies', () => {
  assert.equal(parseVersion('v3.1.41').patch, 41);
  assert.equal(parseVersion('3.1.41.205564').patch, 41);
  assert.equal(compareVersions('3.1.41', '3.1.42'), -1);
  assert.equal(compareVersions('0.9.1', '0.10.0'), -1);
  assert.equal(compareVersions('0.10.0', '0.9.1'), 1);
  assert.equal(compareVersions('0.10.0', '0.9.99'), 1);
  assert.equal(compareVersions('0.10.0', '0.10.0'), 0);
  assert.equal(compareVersions('0.1.0-alpha.15', '0.1.0-alpha.9'), 1);
  assert.equal(compareVersions('0.1.0-alpha.9', '0.1.0-alpha.15'), -1);
  assert.equal(compareVersions('1.0.0-alpha.1', '1.0.0-alpha.beta'), -1);
  assert.equal(compareVersions('1.0.0-alpha', '1.0.0-alpha.1'), -1);
  assert.equal(compareVersions('1.0.0-rc.1', '1.0.0-beta.11'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0-rc.1'), 1);
  assert.equal(satisfies('3.1.41', '>=3.1.41'), true);
  assert.equal(satisfies('3.1.40', '>=3.1.41'), false);
  assert.equal(satisfies('3.2.0', '>=3.1.41 <4.0.0'), true);
  assert.equal(satisfies('4.0.0', '>=3.1.41 <4.0.0'), false);
  assert.equal(satisfies('2.0.5', '^2.0.0'), true);
  assert.equal(satisfies('1.9.9', '~1.9.0'), true);
  assert.equal(satisfies('1.10.0', '~1.9.0'), false);
});
