import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('页面运行时 bundle 已构建', () => {
  assert.equal(existsSync('build/runtime.js'), true);
  const src = readFileSync('build/runtime.js', 'utf8');
  assert.ok(src.length > 1000);
  assert.ok(src.includes('__EXTRANCM_CONFIG__'));
  assert.ok(src.includes('mountedOnce'));
});
