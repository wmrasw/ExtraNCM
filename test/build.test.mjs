import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('页面运行时 bundle 已构建', () => {
  assert.equal(existsSync('build/runtime.js'), true);
  const src = readFileSync('build/runtime.js', 'utf8');
  assert.ok(src.length > 1000);
  assert.ok(src.includes('__EXTRANCM_CONFIG__'));
  assert.ok(src.includes('mountedOnce'));
  // 运行时版本由构建注入 package 版本，避免 getBetterNCMVersion() 与框架版本漂移。
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.ok(src.includes(JSON.stringify(pkg.version)), 'bundle 未注入 package 版本');
  assert.match(readFileSync('src/page/runtime/core.js', 'utf8'), /__EXTRANCM_RUNTIME_VERSION__/);
});
