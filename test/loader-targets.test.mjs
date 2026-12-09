import test from 'node:test';
import assert from 'node:assert/strict';
import { isExtraTarget } from '../src/loader/index.mjs';

test('loader: 多 target 过滤', () => {
  const base = { type: 'page', webSocketDebuggerUrl: 'ws://x' };
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/app.html' })), true);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/app.html#/desktop-lyrics' })), true);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/subApp.html?route=desktopLyric' })), true);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/settings.html' })), true);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://native/start.html' })), false);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/app.html?crashrestore=true' })), false);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'https://example.com' })), false);
  assert.equal(isExtraTarget({ type: 'page', url: 'orpheus://orpheus/pub/app.html' }), false);
});
