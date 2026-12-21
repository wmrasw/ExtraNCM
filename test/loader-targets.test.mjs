import test from 'node:test';
import assert from 'node:assert/strict';
import { isExtraTarget, isPetDesktopTarget } from '../src/loader/index.mjs';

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

test('loader: pet-desktop is excluded from extra targets (one-shot modalReady handshake)', () => {
  const base = { type: 'page', webSocketDebuggerUrl: 'ws://x' };
  const pet = 'orpheus://orpheus/pub/subApp.html?route=pet-desktop&uuid=TT2KU1&main=YYK880&width=260&height=379&x=200&y=200&path=';
  assert.equal(isPetDesktopTarget(Object.assign({}, base, { url: pet })), true);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: pet })), false);
  assert.equal(isPetDesktopTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/subApp.html?route=login&path=phone' })), false);
  assert.equal(isExtraTarget(Object.assign({}, base, { url: 'orpheus://orpheus/pub/subApp.html?route=desktopLyric' })), true);
});
