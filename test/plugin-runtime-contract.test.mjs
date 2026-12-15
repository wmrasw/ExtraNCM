import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const plugins = readFileSync('src/page/runtime/plugins.js', 'utf8');

test('runtime hooks: onAllPluginsLoaded 回调收到 ctx（首次与热加载路径）', () => {
  assert.doesNotMatch(plugins, /var r = cb\.call\(ctx\);/, 'allLoaded 回调不能漏传 ctx');
  const calls = plugins.match(/var r = cb\.call\(ctx, ctx\)/g) || [];
  assert.ok(calls.length >= 2, '应覆盖 finishPlugins 与 watcher 两处 allLoaded 调用: ' + calls.length);
});

test('runtime audio.fft: 保留 host 的 busy/owner 字段', () => {
  assert.match(plugins, /return Object\.assign\(\{\}, started, \{/);
  assert.match(plugins, /busy\/owner|busy\/owner 等字段/);
});

test('runtime market.addSource: 不发送会被忽略的输入 id', () => {
  assert.doesNotMatch(plugins, /action: 'add'[^\n]*id: src\.id/);
});
