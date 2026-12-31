import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost } from '../src/host/server.mjs';

function readWithTimeout(reader, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ timeout: true }), ms);
    reader.read().then((step) => { clearTimeout(timer); resolve(step); }, (err) => { clearTimeout(timer); resolve({ error: err }); });
  });
}
function pcmBase64(values) {
  const f = new Float32Array(values);
  const b = Buffer.alloc(f.length * 4);
  for (let i = 0; i < f.length; i++) b.writeFloatLE(f[i], i * 4);
  return b.toString('base64');
}

test('host server: PCM stream SSE 按 capability + streamId 隔离并推送 meta/pcm', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-stream-sse-'));
  const token = 'test-token';
  const calls = [];
  let reads = 0;
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: (ticket) => ticket === 'ticket-a' ? { slug: 'alpha' } : ticket === 'ticket-b' ? { slug: 'beta' } : null,
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); },
    audioStream: (action, params, ctx) => {
      calls.push([action, params, ctx && ctx.slug]);
      if (action === 'peek') {
        if (Number(params.streamId) === 4 && ctx.slug === 'alpha') return { available: true, streamId: 4, channels: 1, chunkMs: 40 };
        return { available: false, error: 'audio.stream 订阅不存在或已关闭' };
      }
      if (action === 'read') {
        reads++;
        if (reads === 1) return { available: true, streamId: 4, seq: 1, at: 111, frames: 2, sampleRate: 48000, channels: 1, pcm: pcmBase64([0.25, -0.5]) };
        return { available: true, streamId: 4, pending: true };
      }
      return { available: false, error: 'unexpected' };
    },
    audioStreamStatus: () => ({ capture: null, subscribers: [] }),
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const missing = await fetch(base + '/api/audio/stream/events?token=' + token + '&capability=ticket-a').then((r) => r.json());
    assert.equal(missing.ok, false);
    assert.match(missing.error, /streamId/);
    const denied = await fetch(base + '/api/audio/stream/events?token=' + token + '&capability=ticket-b&streamId=4').then((r) => r.json());
    assert.equal(denied.ok, false);
    assert.match(denied.error, /订阅不存在/);

    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/stream/events?token=' + token + '&capability=ticket-a&streamId=4', { signal: controller.signal });
    assert.equal(resp.status, 200);
    assert.match(resp.headers.get('content-type') || '', /text\/event-stream/);
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline && !text.includes('data: ')) {
      const step = await reader.read();
      if (step.done) break;
      text += decoder.decode(step.value, { stream: true });
      if (text.includes('data: ')) break;
    }
    const line = text.split('\n').find((l) => l.startsWith('data: '));
    assert.ok(line, 'SSE 必须收到 data 帧: ' + text.slice(0, 200));
    const payload = JSON.parse(line.slice(6));
    assert.equal(payload.available, true);
    assert.equal(payload.streamId, 4);
    assert.equal(payload.seq, 1);
    assert.equal(payload.at, 111);
    assert.equal(payload.frames, 2);
    assert.equal(payload.sampleRate, 48000);
    assert.equal(payload.channels, 1);
    assert.ok(payload.sentAt > 0);
    const raw = Buffer.from(payload.pcm, 'base64');
    assert.equal(raw.length, 8);
    assert.equal(raw.readFloatLE(0), 0.25);
    assert.equal(raw.readFloatLE(4), -0.5);
    assert.ok(calls.some((c) => c[0] === 'perm' && c[1] === 'alpha' && c[2] === 'audio.stream'), '必须校验 audio.stream 权限');
    await reader.cancel();
    controller.abort();
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('host server: PCM stream SSE 订阅失效发送终态错误并结束；POST 路由校验 audio.stream', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-stream-sse-end-'));
  const token = 'test-token';
  const calls = [];
  let startResult = null;
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: () => ({ slug: 'alpha' }),
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); },
    audioStream: (action, params, ctx) => {
      calls.push([action, params, ctx && ctx.slug]);
      if (action === 'peek') return { available: true, streamId: 7, channels: 1, chunkMs: 40 };
      if (action === 'read') return { available: false, error: 'audio.stream 订阅不存在或已关闭' };
      if (action === 'start') return { available: true, streamId: 7, channels: 1, chunkMs: 40, format: 'f32le', sampleRate: 48000, source: 'system', sourceUsed: 'system', fallback: false };
      return { available: false, error: 'unknown' };
    },
    audioStreamStatus: () => ({ capture: null, subscribers: [] }),
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/stream/events?token=' + token + '&capability=ticket-a&streamId=7', { signal: controller.signal });
    assert.equal(resp.status, 200);
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const step = await readWithTimeout(reader, 1500);
      if (step.timeout || step.error || step.done) break;
      text += decoder.decode(step.value, { stream: true });
      if (text.includes('data: ')) break;
    }
    const line = text.split('\n').find((l) => l.startsWith('data: '));
    assert.ok(line, '应收到终态错误帧: ' + text.slice(0, 200));
    const payload = JSON.parse(line.slice(6));
    assert.equal(payload.available, false);
    assert.match(payload.error, /订阅不存在/);
    await reader.cancel();
    controller.abort();

    const postResp = await fetch(base + '/api/audio/stream', { method: 'POST', headers: { 'content-type': 'application/json', 'x-extrancm-token': token }, body: JSON.stringify({ action: 'start', slug: 'alpha', params: { channels: 1, chunkMs: 40, source: 'system' } }) });
    const postJson = await postResp.json();
    assert.equal(postJson.ok, true);
    assert.equal(postJson.result.streamId, 7);
    assert.ok(calls.some((c) => c[0] === 'perm' && c[2] === 'audio.stream'));
    assert.equal(startResult, null);
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});
