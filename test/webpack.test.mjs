import test from 'node:test';
import assert from 'node:assert/strict';
import { findApiFunctionImpl } from '../src/page/runtime/webpack.js';

test('findApiFunction: window 字符串与谓词模式', () => {
  function testFn() {}
  globalThis.window = { testFn };
  const byKey = findApiFunctionImpl('testFn');
  assert.equal(byKey[0], testFn);
  assert.equal(byKey[1], globalThis.window);
  const byPredicate = findApiFunctionImpl((f) => f.name === 'testFn');
  assert.equal(byPredicate[0], testFn);
  delete globalThis.window;
});

test('findApiFunction: webpack 模块缓存', () => {
  function cachedTarget() {}
  globalThis.window = { __NCM_REQUIRE__: { c: { '1': { exports: { cachedTarget } } } } };
  const hit = findApiFunctionImpl((f) => f.name === 'cachedTarget');
  assert.equal(hit[0], cachedTarget);
  assert.equal(typeof hit[1], 'object');
  delete globalThis.window;
});

test('findApiFunction: 非法输入返回 null', () => {
  globalThis.window = {};
  assert.equal(findApiFunctionImpl(null), null);
  delete globalThis.window;
});
