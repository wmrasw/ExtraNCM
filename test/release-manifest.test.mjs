import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRelease } from '../scripts/check-release.mjs';

test('release: package/iss/update 版本与资产一致', () => {
  const r = checkRelease();
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.match(r.version, /^\d+\.\d+\.\d+$/);
});
