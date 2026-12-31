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

test('host server: FFT SSE 按 streamId + capability 隔离订阅并推送降采样结果', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-fft-sse-'));
  const token = 'test-token';
  const calls = [];
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: (ticket) => ticket === 'ticket-a' ? { slug: 'alpha' } : ticket === 'ticket-b' ? { slug: 'beta' } : null,
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); },
    audioFft: (action, params, ctx) => {
      calls.push([action, params, ctx && ctx.slug]);
      if (action === 'read') {
        if (Number(params.streamId) === 1 && ctx.slug === 'alpha') return { available: true, bins: [0.1, 0.2], requestedBins: 2, fps: 20, at: 111, seq: 7, streamId: 1, sampleRate: 48000, channels: 2, source: 'netease', sourceUsed: 'system', fallback: true, fallbackReason: 'process unsupported' };
        return { available: false, error: 'audio.fft 订阅不存在或已关闭' };
      }
      return { available: true, streamId: 1 };
    },
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const missing = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a').then((r) => r.json());
    assert.equal(missing.ok, false);
    assert.match(missing.error, /streamId/);

    const denied = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a&streamId=2').then((r) => r.json());
    assert.equal(denied.ok, false);
    assert.match(denied.error, /订阅不存在/);

    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a&streamId=1', { signal: controller.signal });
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
    assert.equal(payload.streamId, 1);
    assert.deepEqual(payload.bins, [0.1, 0.2]);
    assert.equal(payload.sourceUsed, 'system');
    assert.equal(payload.fallback, true);
    assert.equal(payload.seq, 7);
    assert.equal(payload.at, 111);
    assert.equal(payload.sampleRate, 48000);
    assert.equal(payload.channels, 2);
    assert.ok(payload.sentAt > 0);
    await reader.cancel();
    controller.abort();
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('host server: FFT SSE 订阅中途失效时发送终态错误帧并结束流', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-fft-sse-end-'));
  const token = 'test-token';
  let reads = 0;
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: (ticket) => ticket === 'ticket-a' ? { slug: 'alpha' } : null,
    requirePermission: () => {},
    audioFft: (action, params, ctx) => {
      if (action === 'read') {
        reads++;
        if (reads <= 2) return { available: true, bins: [0.5], requestedBins: 1, fps: 20, at: 100, streamId: 7, source: 'netease', sourceUsed: 'netease', fallback: false, fallbackReason: '' };
        return { available: false, error: 'audio.fft 订阅不存在或已关闭' };
      }
      return { available: true };
    },
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a&streamId=7', { signal: controller.signal });
    assert.equal(resp.status, 200);
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let ended = false;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const step = await readWithTimeout(reader, 1500);
      if (step.timeout || step.error) break;
      if (step.done) { ended = true; break; }
      text += decoder.decode(step.value, { stream: true });
    }
    assert.ok(reads >= 3, '应至少读取三次（预检查成功、首帧成功、随后订阅失效）');
    assert.ok(text.includes('订阅不存在'), '应收到终态错误帧: ' + text.slice(0, 300));
    assert.equal(ended, true, '终态错误后 SSE 流应结束');
    const frames = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
    assert.equal(frames[0].available, true);
    assert.equal(frames[frames.length - 1].available, false);
    assert.match(frames[frames.length - 1].error, /订阅不存在/);
    controller.abort();
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('host server: FFT SSE 按订阅 fps 节流而不是固定 25ms 节拍', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-fft-sse-fps-'));
  const token = 'test-token';
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: () => ({ slug: 'alpha' }),
    requirePermission: () => {},
    audioFft: (action) => {
      if (action === 'read') return { available: true, bins: [0.25], requestedBins: 1, fps: 10, at: Date.now(), streamId: 3, source: 'netease', sourceUsed: 'netease', fallback: false, fallbackReason: '' };
      return { available: true };
    },
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a&streamId=3', { signal: controller.signal });
    assert.equal(resp.status, 200);
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let count = 0;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && count < 3) {
      const step = await readWithTimeout(reader, 2500);
      if (step.timeout || step.error || step.done) break;
      text += decoder.decode(step.value, { stream: true });
      count = text.split('\n').filter((l) => l.startsWith('data: ')).length;
    }
    const sent = text.split('\n').filter((l) => l.startsWith('data: ')).slice(0, 3).map((l) => JSON.parse(l.slice(6)).sentAt);
    assert.equal(sent.length, 3, '应至少收到 3 帧: ' + text.slice(0, 200));
    assert.ok(sent[2] - sent[0] >= 150, 'fps=10 时 3 帧跨度应接近 200ms（旧 25ms 固定节拍只有约 50ms）: ' + (sent[2] - sent[0]) + 'ms');
    assert.ok(sent[2] - sent[0] < 3000, '帧间隔不应异常拉长: ' + (sent[2] - sent[0]) + 'ms');
    await reader.cancel();
    controller.abort();
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('host server: FFT SSE 同一 seq 不重复推送，seq 变化才推新帧', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-fft-sse-seq-'));
  const token = 'test-token';
  let reads = 0;
  const host = await startHost({
    token, localDir: root, uiDir: root,
    resolveCapability: () => ({ slug: 'alpha' }),
    requirePermission: () => {},
    audioFft: (action) => {
      if (action === 'read') {
        reads++;
        return { available: true, bins: [0.5], requestedBins: 1, fps: 10, at: 5000, seq: reads < 3 ? 1 : 2, streamId: 5, sampleRate: 48000, channels: 2, source: 'netease', sourceUsed: 'netease', fallback: false, fallbackReason: '' };
      }
      return { available: true };
    },
    close: () => host.close()
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const controller = new AbortController();
    const resp = await fetch(base + '/api/audio/fft/stream?token=' + token + '&capability=ticket-a&streamId=5', { signal: controller.signal });
    assert.equal(resp.status, 200);
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const step = await readWithTimeout(reader, 1500);
      if (step.timeout || step.error || step.done) break;
      text += decoder.decode(step.value, { stream: true });
      const lines = text.split('\n').filter((l) => l.startsWith('data: '));
      if (lines.length >= 2) break;
    }
    const frames = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
    assert.equal(frames.length, 2, '同一 seq 不应重复推送: ' + text.slice(0, 300));
    assert.equal(frames[0].seq, 1);
    assert.equal(frames[1].seq, 2);
    await reader.cancel();
    controller.abort();
  } finally {
    await host.close();
    rmSync(root, { recursive: true, force: true });
  }
});
