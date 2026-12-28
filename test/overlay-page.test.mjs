import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { resolveOverlayPage, overlayMessageDispatchExpression } from '../src/shared/overlay-page.mjs';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-overlay-page-'));
  const plugin = join(root, 'local', 'plugins', 'demo');
  mkdirSync(join(plugin, 'sub'), { recursive: true });
  writeFileSync(join(plugin, 'overlay.html'), '<!doctype html><title>overlay</title>');
  writeFileSync(join(plugin, 'sub', 'x.html'), '<!doctype html>');
  writeFileSync(join(plugin, 'not.txt'), 'x');
  return { root, plugin };
}

test('overlay page: resolves only plugin-local HTML to a loopback URL', () => {
  const { root } = setup();
  try {
    const opts = { dataDir: root, hostPort: 45000, ensurePluginFiles: () => true };
    assert.deepEqual(resolveOverlayPage('demo', 'overlay.html', opts), { page: 'overlay.html', url: 'http://127.0.0.1:45000/local/plugins/demo/overlay.html' });
    assert.deepEqual(resolveOverlayPage('demo', 'sub\\x.html', opts), { page: 'sub/x.html', url: 'http://127.0.0.1:45000/local/plugins/demo/sub/x.html' });
    assert.throws(() => resolveOverlayPage('demo', '../x.html', opts), /非法 overlay 页面路径/);
    assert.throws(() => resolveOverlayPage('demo', '/etc/x.html', opts), /非法 overlay 页面路径/);
    assert.throws(() => resolveOverlayPage('demo', 'C:\\x.html', opts), /非法 overlay 页面路径/);
    assert.throws(() => resolveOverlayPage('demo', 'not.txt', opts), /必须是 HTML/);
    assert.throws(() => resolveOverlayPage('demo', 'missing.html', opts), /不存在/);
    assert.throws(() => resolveOverlayPage('bad slug', 'overlay.html', opts), /非法插件 slug/);
    assert.throws(() => resolveOverlayPage('demo', 'overlay.html', Object.assign({}, opts, { ensurePluginFiles: () => false })), /无法准备插件文件/);
    assert.throws(() => resolveOverlayPage('demo', 'overlay.html', Object.assign({}, opts, { hostPort: 0 })), /端口未就绪/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('overlay message expression: invokes the page dispatch map for the right slug', () => {
  const seen = [];
  const expr = overlayMessageDispatchExpression('demo', 'w1', { hello: 'world', n: 1 });
  vm.runInNewContext(expr, { window: { __extrancmV2OverlayDispatch: { demo: (...a) => seen.push(a), other: () => seen.push('wrong') } } });
  assert.deepEqual(JSON.parse(JSON.stringify(seen)), [['w1', { hello: 'world', n: 1 }]]);
});

test('overlay message expression: optional lifecycle kind is passed as the second argument', () => {
  const seen = [];
  const expr = overlayMessageDispatchExpression('demo', 'w1', { reason: 'page' }, 'closed');
  vm.runInNewContext(expr, { window: { __extrancmV2OverlayDispatch: { demo: (...args) => seen.push(args) } } });
  assert.deepEqual(JSON.parse(JSON.stringify(seen)), [['w1', { reason: 'page' }, 'closed']]);
});
