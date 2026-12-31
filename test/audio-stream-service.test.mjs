import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelperOwnership } from '../src/host/helper-ownership.mjs';
import { createAudioStreamService } from '../src/host/audio-stream-service.mjs';

const tick = () => new Promise((r) => setImmediate(r));

function floatChunk(seq, frames, channels, value, at) {
  const f = new Float32Array(frames * channels);
  for (let i = 0; i < f.length; i++) f[i] = value == null ? 0.25 : value;
  const b = Buffer.alloc(f.length * 4);
  for (let i = 0; i < f.length; i++) b.writeFloatLE(f[i], i * 4);
  return { seq: seq, at: at || (1000 + seq * 20), frames: frames, sampleRate: 48000, channels: channels, pcm: b.toString('base64') };
}

function decodePcm(pcm) {
  const b = Buffer.from(pcm, 'base64');
  const f = new Float32Array(b.length / 4);
  for (let i = 0; i < f.length; i++) f[i] = b.readFloatLE(i * 4);
  return f;
}

function makeEnv(opts = {}) {
  const ownership = createHelperOwnership();
  const calls = [];
  const timers = [];
  let queue = [];
  let failNextStart = false;
  const requestHelper = async (method, params) => {
    calls.push([method, params]);
    if (method === 'audio.pcm.start') {
      if (opts.startHook) await opts.startHook(params);
      if (failNextStart) { failNextStart = false; throw new Error('start failed'); }
      return { available: true, channels: params.channels, chunkMs: params.chunkMs, format: 'f32le', sampleRate: 48000, captureChannels: 2, sourceUsed: opts.sourceUsed || params.source, fallback: !!opts.fallback, fallbackReason: opts.fallbackReason || '' };
    }
    if (method === 'audio.pcm.read') {
      if (opts.readUnavailable) return { available: false, error: 'audio.pcm 未启动' };
      const after = Number(params && params.afterSeq) || 0;
      const out = queue.filter((c) => c.seq > after);
      queue = queue.filter((c) => c.seq <= after);
      return { available: true, chunks: out, sampleRate: 48000, channels: 2 };
    }
    if (method === 'audio.pcm.stop') return { stopped: true };
    return { available: false, error: 'unknown' };
  };
  const service = createAudioStreamService({
    ownership, requestHelper,
    resolveTargetPids: async () => opts.pids || [1234],
    setTimeout: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.cleared = true; },
    log: () => {}
  });
  async function tickTimer() {
    const list = timers.splice(0);
    for (const t of list) { if (!t.cleared) { t.cleared = true; try { t.fn(); } catch (e) {} } }
    await tick(); await tick(); await tick();
  }
  return {
    service, ownership, calls, timers,
    pushChunks: (chunks) => { queue.push.apply(queue, chunks); },
    pending: () => queue.length,
    setFailNextStart: (v) => { failNextStart = v; },
    tickTimer
  };
}

test('audio stream service: 多订阅共享采集，按 channels/chunkMs 升档与适配，最后订阅停止', async () => {
  const env = makeEnv({});
  const a = await env.service.start({ channels: 1, chunkMs: 40, source: 'netease' }, 'a');
  assert.equal(a.available, true);
  assert.equal(a.streamId, 1);
  assert.equal(a.channels, 1);
  assert.equal(a.chunkMs, 40);
  assert.equal(a.format, 'f32le');
  assert.equal(a.sourceUsed, 'netease');
  let starts = env.calls.filter((c) => c[0] === 'audio.pcm.start');
  assert.equal(starts.length, 1);
  assert.deepEqual(starts[0][1], { channels: 1, chunkMs: 40, source: 'netease', pids: [1234] });

  const b = await env.service.start({ channels: 2, chunkMs: 20, source: 'netease' }, 'b');
  assert.equal(b.available, true);
  assert.equal(b.streamId, 2);
  starts = env.calls.filter((c) => c[0] === 'audio.pcm.start');
  assert.equal(starts.length, 2, '需要更高声道/更细分块时重新配置 helper');
  assert.deepEqual(starts[1][1], { channels: 2, chunkMs: 20, source: 'netease', pids: [1234] });

  const c = await env.service.start({ channels: 1, chunkMs: 80, source: 'netease' }, 'c');
  assert.equal(c.available, true);
  assert.equal(c.streamId, 3);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.start').length, 2, '已有采集覆盖时不再重启');

  env.pushChunks([floatChunk(1, 960, 2), floatChunk(2, 960, 2), floatChunk(3, 960, 2)]);
  await env.tickTimer();
  await env.tickTimer();

  const ra = env.service.read({ streamId: 1 }, 'a');
  assert.equal(ra.available, true);
  assert.equal(ra.frames, 1920, 'chunkMs=40 @48k → 1920 帧');
  assert.equal(ra.channels, 1);
  assert.equal(ra.sampleRate, 48000);
  assert.equal(decodePcm(ra.pcm).length, 1920);
  assert.ok(Number(ra.seq) >= 1);
  assert.ok(ra.at >= 1000);
  assert.deepEqual(env.service.read({ streamId: 1 }, 'a'), { available: true, streamId: 1, pending: true });

  const rb1 = env.service.read({ streamId: 2 }, 'b');
  const rb2 = env.service.read({ streamId: 2 }, 'b');
  const rb3 = env.service.read({ streamId: 2 }, 'b');
  assert.equal(rb1.frames, 960);
  assert.equal(rb1.channels, 2);
  assert.equal(decodePcm(rb1.pcm).length, 1920, 'stereo 交错：960 帧 × 2 声道');
  assert.equal(rb2.frames, 960);
  assert.equal(rb3.frames, 960);
  assert.equal(env.service.read({ streamId: 2 }, 'b').pending, true);
  assert.equal(env.service.read({ streamId: 3 }, 'c').pending, true, '80ms 订阅尚未凑满');

  env.pushChunks([floatChunk(4, 960, 2)]);
  await env.tickTimer();
  await env.tickTimer();
  const rc = env.service.read({ streamId: 3 }, 'c');
  assert.equal(rc.available, true);
  assert.equal(rc.frames, 3840);
  assert.equal(rc.channels, 1);
  assert.equal(decodePcm(rc.pcm).length, 3840);

  assert.equal(env.service.read({ streamId: 2 }, 'a').available, false, '不能读取其它插件的订阅');
  assert.equal((await env.service.stop({ streamId: 1 }, 'b')).stopped, false, '不能停止其它插件的订阅');
  const sA = await env.service.stop({ streamId: 1 }, 'a');
  assert.equal(sA.stopped, true);
  assert.equal(sA.remaining, 2);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.stop').length, 0, '仍有订阅时不停止 helper 采集');
  await env.service.stop({ streamId: 2 }, 'b');
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.stop').length, 0);
  const sC = await env.service.stop({ streamId: 3 }, 'c');
  assert.equal(sC.stopped, true);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.stop').length, 1, '最后订阅关闭才停止 PCM 输出');
  assert.equal(env.service.status().capture, null);
  assert.equal(env.service.status().subscribers.length, 0);
});

test('audio stream service: 与 FFT 的 source 冲突统一仲裁', async () => {
  const env = makeEnv({});
  const f = env.ownership.fftAdd({ slug: 'f', bins: 8, fps: 5, source: 'system' });
  assert.equal(f.ok, true);
  const s = await env.service.start({ channels: 1, chunkMs: 40, source: 'netease' }, 's');
  assert.equal(s.available, false);
  assert.match(s.error, /audio\.stream 正在以 system 模式采集/);
  assert.equal(s.activeSource, 'system');
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.start').length, 0);
  env.ownership.fftClear();
  const s2 = await env.service.start({ channels: 1, chunkMs: 40, source: 'netease' }, 's');
  assert.equal(s2.available, true);
  const badFft = env.ownership.fftAdd({ slug: 'f2', bins: 8, fps: 5, source: 'system' });
  assert.equal(badFft.ok, false);
  assert.match(badFft.error, /audio\.fft 正在以 netease 模式采集/);
  assert.equal(badFft.activeSource, 'netease');
  await env.service.stop({ streamId: s2.streamId }, 's');
});

test('audio stream service: 升档失败回滚新订阅并恢复原 PCM 采集', async () => {
  const env = makeEnv({});
  await env.service.start({ channels: 1, chunkMs: 40, source: 'netease' }, 'a');
  env.setFailNextStart(true);
  const b = await env.service.start({ channels: 2, chunkMs: 20, source: 'netease' }, 'b');
  assert.equal(b.available, false);
  assert.match(b.error, /start failed/);
  const starts = env.calls.filter((c) => c[0] === 'audio.pcm.start');
  assert.equal(starts.length, 3);
  assert.deepEqual(starts[2][1], { channels: 1, chunkMs: 40, source: 'netease', pids: [1234] });
  const list = env.ownership.pcmList();
  assert.equal(list.length, 1);
  assert.equal(list[0].slug, 'a');
  assert.equal(env.service.status().capture.channels, 1);
  assert.equal(env.service.status().capture.chunkMs, 40);
  assert.equal(env.service.read({ streamId: 1 }, 'a').available, true);
  await env.service.stop({ streamId: 1 }, 'a');
});

test('audio stream service: 卸载释放、helper 退出 reset 清理本地状态', async () => {
  const env = makeEnv({});
  const a = await env.service.start({ channels: 1, chunkMs: 40 }, 'a');
  const b = await env.service.start({ channels: 2, chunkMs: 20 }, 'b');
  const rel1 = env.ownership.pcmReleaseUnloaded(new Set(['b']));
  assert.deepEqual(rel1.removedSlugs, ['a']);
  assert.equal(rel1.shouldStop, false);
  env.service.afterSubscribersChange(rel1);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.stop').length, 0);
  assert.equal(env.service.read({ streamId: 1 }, 'a').available, false);
  assert.equal(env.service.read({ streamId: 2 }, 'b').available, true);
  const rel2 = env.ownership.pcmReleaseUnloaded(new Set());
  assert.equal(rel2.shouldStop, true);
  env.service.afterSubscribersChange(rel2);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.pcm.stop').length, 1);
  assert.equal(env.service.status().capture, null);
  assert.equal(env.service.status().subscribers.length, 0);
  env.ownership.pcmClear();
  env.service.reset('helper exited');
  assert.equal(env.service.status().capture, null);
  assert.equal(env.service.status().timer, false);
  assert.equal(env.service.read({ streamId: 2 }, 'b').available, false);
  assert.equal(a.streamId, 1); assert.equal(b.streamId, 2);
});

test('audio stream service: 采集中断时 read 暴露错误（供 SSE 终态/插件 onError 降级）', async () => {
  const env = makeEnv({ readUnavailable: true });
  await env.service.start({ channels: 1, chunkMs: 40 }, 'a');
  await env.tickTimer();
  const r = env.service.read({ streamId: 1 }, 'a');
  assert.equal(r.available, false);
  assert.match(r.error, /未启动/);
  assert.ok(env.service.status().latestError);
  await env.service.stop({ streamId: 1 }, 'a');
});
