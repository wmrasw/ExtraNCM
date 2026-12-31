import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const plugins = readFileSync('src/page/runtime/plugins.js', 'utf8');
const betterncm = readFileSync('src/page/runtime/betterncm.js', 'utf8');
const core = readFileSync('src/page/runtime/core.js', 'utf8');

test('runtime hooks: onAllPluginsLoaded 回调收到 ctx（首次与热加载路径）', () => {
  assert.doesNotMatch(plugins, /var r = cb\.call\(ctx\);/, 'allLoaded 回调不能漏传 ctx');
  const calls = plugins.match(/var r = cb\.call\(ctx, ctx\)/g) || [];
  assert.ok(calls.length >= 2, '应覆盖 finishPlugins 与 watcher 两处 allLoaded 调用: ' + calls.length);
});

test('runtime audio.fft: 多订阅 streamId 透传与回退元数据保留', () => {
  assert.match(plugins, /return Object\.assign\(\{\}, started, \{/);
  assert.match(plugins, /'&streamId=' \+ encodeURIComponent\(streamId\)/);
  assert.match(plugins, /action: 'stop', slug: rec\.slug, streamId: streamId/);
  assert.match(plugins, /EventSource 构造失败时必须解除该订阅[\s\S]{0,200}action: 'stop', slug: rec\.slug, streamId: streamId/);
  assert.doesNotMatch(plugins, /busy\/owner/);
  assert.match(plugins, /audio\.fft source 仅支持 netease 或 system/);
  assert.match(plugins, /function shutdown\(reason, err\)/);
  assert.match(plugins, /emit\('onError', err\)/);
  assert.match(plugins, /emit\('onClosed', reason\)/);
  assert.match(plugins, /getSnapshot: function \(\)/);
  assert.match(plugins, /seq: r\.seq != null \? r\.seq : null/);
  assert.match(plugins, /sampleRate: r\.sampleRate != null \? r\.sampleRate : null/);
});

test('runtime audio.stream: PCM 事件解码、回调、快照与 source/channels 校验', () => {
  assert.match(plugins, /openStream: function \(opts\)/);
  assert.match(plugins, /audio\.stream source 仅支持 netease 或 system/);
  assert.match(plugins, /audio\.stream channels 仅支持 1 或 2/);
  assert.match(plugins, /function decodePcm\(b64\)/);
  assert.match(plugins, /new Float32Array\(bytes\.buffer, 0, usable \/ 4\)/);
  assert.match(plugins, /\/api\/audio\/stream\/events\?token=/);
  assert.match(plugins, /action: 'stop', slug: rec\.slug, streamId: streamId/);
  assert.match(plugins, /getSnapshot: function \(\) \{[\s\S]{0,160}lastSnapshot\.pcm/);
  assert.match(plugins, /options\.onData\(pcm, meta\)/);
});

test('runtime market.addSource: 不发送会被忽略的输入 id', () => {
  assert.doesNotMatch(plugins, /action: 'add'[^\n]*id: src\.id/);
});

test('runtime secrets 包络: hostPost/hostPostCap 解包 result，v1/v2 均读取 value/ok', () => {
  // hostPost / hostPostCap 都固定 return j.result（server 必须提供 {ok:true, result:{...}}）
  const unwraps = core.match(/return j\.result;/g) || [];
  assert.ok(unwraps.length >= 2, 'hostPost 与 hostPostCap 都应返回 j.result');
  assert.match(plugins, /ctxPost\('\/api\/secrets\/get'[^\n]*\.then\(function \(r\) \{ return r && r\.value; \}\)/);
  assert.match(plugins, /ctxPost\('\/api\/secrets\/set'[^\n]*\.then\(function \(r\) \{ return !!\(r && r\.ok\); \}\)/);
  assert.match(plugins, /ctxPost\('\/api\/secrets\/remove'[^\n]*\.then\(function \(r\) \{ return !!\(r && r\.ok\); \}\)/);
  assert.match(betterncm, /hostPost\('\/api\/secrets\/get'[^\n]*\.then\(function \(r\) \{ return r && r\.value; \}\)/);
  assert.match(betterncm, /hostPost\('\/api\/secrets\/set'/);
  assert.match(betterncm, /hostPost\('\/api\/secrets\/remove'/);
  assert.match(betterncm, /hostGet\('\/api\/secrets\/list\?prefix='[^\n]*\.keys/);
});
