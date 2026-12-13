import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, satisfiesRange, applyHijackRules } from '../src/loader/hijack.mjs';

test('hijack: 版本比较与区间', () => {
  assert.equal(compareVersions('3.1.41', '3.1.9'), 1);
  assert.equal(compareVersions('3.1.41.205564', '3.1.41'), 1);
  assert.equal(satisfiesRange('3.1.41.205564', '>= 3.1.0'), true);
  assert.equal(satisfiesRange('3.0.9', '>= 3.1.0'), false);
  assert.equal(satisfiesRange('2.10.4', '> 2.10.0 <= 2.10.6'), true);
  assert.equal(satisfiesRange('2.10.7', '> 2.10.0 <= 2.10.6'), false);
  assert.equal(satisfiesRange('3.1.41', ''), true);
  assert.equal(satisfiesRange(null, '>= 3.1.0'), false);
});

test('hijack: replace / regex / append / prepend', () => {
  const rules = [
    { slug: 'p', name: 'RefinedNowPlayingNext', id: 'r1', range: '>= 3.1.0', url: 'orpheus://orpheus/pub/hybrid/app.chunk', type: 'replace', from: 'FOO', to: 'BAR' },
    { slug: 'p', id: 'r2', range: '>= 3.1.0', url: 'orpheus://orpheus/pub/hybrid/app.chunk', type: 'regex', from: 'X(\\d+)', to: 'Y$1' },
    { slug: 'p', id: 'r3', range: '>= 3.1.0', url: 'orpheus://orpheus/pub/hybrid/app.chunk', type: 'prepend', code: 'window.A=1;' },
    { slug: 'p', id: 'r4', range: '>= 3.1.0', url: 'orpheus://orpheus/pub/hybrid/app.chunk', type: 'append', code: 'window.B=2;' }
  ];
  const res = applyHijackRules('FOO X12\n//# sourceMappingURL=x.map', 'orpheus://orpheus/pub/hybrid/app.chunk.83304b1.js', '3.1.41.205564', rules);
  assert.match(res.code, /^window\.A=1;/);
  assert.match(res.code, /BAR Y12/);
  assert.ok(res.code.indexOf('window.B=2;') < res.code.indexOf('//# sourceMappingURL='));
  assert.deepEqual(res.applied.map((a) => a.id), ['r1', 'r2', 'r3', 'r4']);
  assert.equal(res.applied[0].name, 'RefinedNowPlayingNext');
  assert.deepEqual(res.errors, []);
});

test('hijack: 版本不匹配 / URL 不匹配不应用', () => {
  const rules = [{ slug: 'p', id: 'x', range: '>= 4.0.0', url: 'orpheus://orpheus/pub/hybrid/app.chunk', type: 'replace', from: 'A', to: 'B' }];
  const res = applyHijackRules('A', 'orpheus://orpheus/pub/hybrid/app.chunk.js', '3.1.41', rules);
  assert.equal(res.code, 'A');
  assert.deepEqual(res.applied, []);
  const res2 = applyHijackRules('A', 'https://other/x.js', '3.1.41', [{ slug: 'p', id: 'x', range: '', url: 'orpheus://', type: 'replace', from: 'A', to: 'B' }]);
  assert.equal(res2.code, 'A');
});
