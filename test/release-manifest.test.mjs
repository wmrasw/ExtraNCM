import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRelease } from '../scripts/check-release.mjs';

test('release: source 版本与 package/iss 一致', () => {
  const r = checkRelease(undefined, { mode: 'source' });
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.match(r.version, /^\d+\.\d+\.\d+$/);
});

test('release: source 模式允许 update.json 落后，但版本必须匹配', () => {
  const source = checkRelease(undefined, { mode: 'source' });
  const ok = checkRelease(undefined, { mode: 'source', expectVersion: source.version });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  const bad = checkRelease(undefined, { mode: 'source', expectVersion: '9.9.9' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.indexOf('期望版本') >= 0));
});
