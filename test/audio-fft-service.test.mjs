import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelperOwnership } from '../src/host/helper-ownership.mjs';
import { createAudioFftService } from '../src/host/audio-fft-service.mjs';

const tick = () => new Promise((r) => setImmediate(r));

function makeEnv(opts = {}) {
  const ownership = createHelperOwnership();
  const calls = [];
  const timers = [];
  let failNextStart = false;
  let readSeq = 0;
  let fullBins = opts.fullBins || Array.from({ length: 32 }, (_, i) => (i + 1) / 32);
  const requestHelper = async (method, params) => {
    calls.push([method, params]);
    if (method === 'audio.fft.start') {
      if (opts.startHook) await opts.startHook(params);
      if (failNextStart) { failNextStart = false; throw new Error('start failed'); }
      return { available: true, bins: params.bins, fps: params.fps, sampleRate: 48000, channels: 2, sourceUsed: opts.sourceUsed || params.source, fallback: !!opts.fallback, fallbackReason: opts.fallbackReason || '' };
    }
    if (method === 'audio.fft.read') {
      readSeq++;
      if (opts.readUnavailable) return { available: false, error: 'audio.fft 未启动' };
      if (opts.legacyRead) return { available: true, bins: fullBins, sampleRate: 48000, channels: 2 };
      return { available: true, bins: fullBins, sampleRate: 48000, channels: 2, at: 100000 + readSeq * 100, seq: readSeq };
    }
    if (method === 'audio.fft.stop') return { stopped: true };
    return { available: false, error: 'unknown' };
  };
  const service = createAudioFftService({
    ownership, requestHelper,
    resolveTargetPids: async () => opts.pids || [1234],
    setInterval: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearInterval: (t) => { if (t) t.cleared = true; },
    log: () => {}
  });
  return { service, ownership, calls, timers, setFullBins: (b) => { fullBins = b; }, setFailNextStart: (v) => { failNextStart = v; } };
}

test('audio fft service: 多订阅共用采集，按需升档，每订阅独立 bins/fps 与关闭', async () => {
  const env = makeEnv({ fullBins: Array.from({ length: 32 }, (_, i) => (i + 1) / 32) });
  const a = await env.service.start({ bins: 16, fps: 10, source: 'netease' }, 'alpha');
  assert.equal(a.available, true);
  assert.equal(a.streamId, 1);
  assert.equal(a.bins, 16);
  assert.equal(a.fps, 10);
  const starts0 = env.calls.filter((c) => c[0] === 'audio.fft.start');
  assert.equal(starts0.length, 1);
  assert.deepEqual(starts0[0][1], { bins: 16, fps: 10, source: 'netease', pids: [1234] });

  const b = await env.service.start({ bins: 32, fps: 20, source: 'netease' }, 'beta');
  assert.equal(b.streamId, 2);
  const starts1 = env.calls.filter((c) => c[0] === 'audio.fft.start');
  assert.equal(starts1.length, 2);
  assert.deepEqual(starts1[1][1], { bins: 32, fps: 20, source: 'netease', pids: [1234] });
  await tick();
  const ra = env.service.read({ streamId: 1 }, 'alpha');
  assert.equal(ra.available, true);
  assert.equal(ra.bins.length, 16);
  assert.equal(ra.requestedBins, 16);
  assert.equal(ra.fps, 10);
  assert.equal(ra.streamId, 1);
  assert.equal(ra.sourceUsed, 'netease');
  assert.ok(Number.isInteger(ra.seq) && ra.seq >= 1, 'helper seq 应透传到订阅 read');
  assert.equal(ra.at, 100000 + ra.seq * 100, 'at 应使用 helper 采集时间戳而不是 host 读到时间');
  const rb = env.service.read({ streamId: 2 }, 'beta');
  assert.equal(rb.bins.length, 32);
  assert.equal(rb.fps, 20);

  const c = await env.service.start({ bins: 8, fps: 5, source: 'netease' }, 'gamma');
  assert.equal(c.streamId, 3);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.start').length, 2, '低于当前采集配置的订阅不重启采集');
  await tick();
  assert.equal(env.service.read({ streamId: 3 }, 'gamma').bins.length, 8);

  assert.equal(env.service.read({ streamId: 1 }, 'beta').available, false, '不能读取其它插件的订阅');
  assert.equal((await env.service.stop({ streamId: 1 }, 'beta')).stopped, false, '不能停止其它插件的订阅');
  const s1 = await env.service.stop({ streamId: 1 }, 'alpha');
  assert.equal(s1.stopped, true);
  assert.equal(s1.remaining, 2);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.stop').length, 0, '仍有订阅时不停止 helper 采集');
  assert.equal(env.service.read({ streamId: 1 }, 'alpha').available, false);
  await tick();
  assert.equal(env.service.read({ streamId: 2 }, 'beta').available, true);
  await env.service.stop({ streamId: 2 }, 'beta');
  await env.service.stop({ streamId: 3 }, 'gamma');
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.stop').length, 1, '最后一个订阅关闭才停止采集');
  assert.equal(env.service.status().capture, null);
  assert.equal(env.service.status().subscribers.length, 0);
});

test('audio fft service: source 冲突与 netease→system 回退元数据透传', async () => {
  const env = makeEnv({ sourceUsed: 'system', fallback: true, fallbackReason: 'client not running', fullBins: [0.25, 0.5, 0.75, 1] });
  const a = await env.service.start({ bins: 8, fps: 10, source: 'netease' }, 'a');
  assert.equal(a.available, true);
  assert.equal(a.source, 'netease');
  assert.equal(a.sourceUsed, 'system');
  assert.equal(a.fallback, true);
  assert.equal(a.fallbackReason, 'client not running');
  const b = await env.service.start({ bins: 8, fps: 10, source: 'system' }, 'b');
  assert.equal(b.available, false);
  assert.match(b.error, /正在以 netease 模式采集/);
  assert.equal(b.activeSource, 'netease');
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.start').length, 1);
  await tick();
  const r = env.service.read({ streamId: 1 }, 'a');
  assert.equal(r.source, 'netease');
  assert.equal(r.sourceUsed, 'system');
  assert.equal(r.fallback, true);
  assert.equal(r.fallbackReason, 'client not running');
  assert.equal(env.ownership.fftList().length, 1);
});

test('audio fft service: 升档失败回滚新订阅并恢复原采集', async () => {
  const env = makeEnv({});
  await env.service.start({ bins: 16, fps: 10, source: 'netease' }, 'a');
  await tick();
  env.setFailNextStart(true);
  const b = await env.service.start({ bins: 32, fps: 20, source: 'netease' }, 'b');
  assert.equal(b.available, false);
  assert.match(b.error, /start failed/);
  const starts = env.calls.filter((x) => x[0] === 'audio.fft.start');
  assert.equal(starts.length, 3);
  assert.deepEqual(starts[2][1], { bins: 16, fps: 10, source: 'netease', pids: [1234] });
  await tick();
  const list = env.ownership.fftList();
  assert.equal(list.length, 1);
  assert.equal(list[0].slug, 'a');
  assert.equal(env.service.read({ streamId: 1 }, 'a').available, true);
  assert.equal(env.service.status().capture.bins, 16);
});

test('audio fft service: 卸载释放订阅、仍有订阅保留采集、最后一个离开才停采集', async () => {
  const env = makeEnv({});
  await env.service.start({ bins: 16, fps: 10 }, 'a');
  await tick();
  const b = await env.service.start({ bins: 32, fps: 20 }, 'b');
  await tick();
  const rel1 = env.ownership.releaseUnloaded(['b']);
  assert.deepEqual(rel1.audioFft.removedSlugs, ['a']);
  env.service.afterSubscribersChange(rel1);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.stop').length, 0);
  await tick();
  assert.equal(env.service.read({ streamId: b.streamId }, 'b').available, true);
  assert.equal(env.service.read({ streamId: 1 }, 'a').available, false);
  const rel2 = env.ownership.releaseUnloaded([]);
  assert.equal(rel2.audioFft.shouldStop, true);
  env.service.afterSubscribersChange(rel2);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.stop').length, 1);
  assert.equal(env.service.status().capture, null);
  assert.equal(env.service.status().subscribers.length, 0);
});

test('audio fft service: helper 退出 reset 清理本地订阅状态', async () => {
  const env = makeEnv({});
  await env.service.start({ bins: 16, fps: 10 }, 'a');
  await tick();
  env.ownership.releaseAll();
  env.service.reset('helper exited');
  const st = env.service.status();
  assert.equal(st.capture, null);
  assert.equal(st.subscribers.length, 0);
  assert.equal(st.timer, false);
  assert.equal(env.service.read({ streamId: 1 }, 'a').available, false);
});


function makeGate() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

test('audio fft service: 升档等待期间订阅被全部卸载 → 取消启动、不留下采集/定时器', async () => {
  let gate = null;
  const env = makeEnv({ startHook: async () => { if (gate) await gate.promise; } });
  const a = await env.service.start({ bins: 16, fps: 10, source: 'netease' }, 'a');
  await tick();
  gate = makeGate();
  const pending = env.service.start({ bins: 32, fps: 20, source: 'netease' }, 'b');
  await tick();
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.start').length, 2, '升档已进入 helper start 等待');
  const rel = env.ownership.releaseUnloaded([]);
  env.service.afterSubscribersChange(rel);
  gate.resolve();
  const b = await pending;
  await tick();
  assert.equal(b.available, false);
  assert.match(b.error, /启动已取消/);
  assert.equal(env.ownership.fftList().length, 0);
  const st = env.service.status();
  assert.equal(st.capture, null);
  assert.equal(st.timer, false);
  assert.equal(st.subscribers.length, 0);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.stop').length >= 1, true, '卸载后必须停止 helper 采集');
  assert.equal(env.timers.some((x) => !x.cleared), false, '不得留下轮询定时器');
});

test('audio fft service: helper 退出（reset）打断升档失败回滚 → 不再重启采集/恢复定时器', async () => {
  let gate = null;
  const env = makeEnv({ startHook: async () => { if (gate) await gate.promise; } });
  const a = await env.service.start({ bins: 16, fps: 10, source: 'netease' }, 'a');
  await tick();
  gate = makeGate();
  env.setFailNextStart(true);
  const pending = env.service.start({ bins: 32, fps: 20, source: 'netease' }, 'b');
  await tick();
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.start').length, 2);
  env.ownership.releaseAll();
  env.service.reset('helper exited');
  gate.resolve();
  const b = await pending;
  await tick();
  assert.equal(b.available, false);
  assert.equal(env.calls.filter((x) => x[0] === 'audio.fft.start').length, 2, 'reset 后不得再 rollback 重启采集');
  assert.equal(env.ownership.fftList().length, 0);
  const st = env.service.status();
  assert.equal(st.capture, null);
  assert.equal(st.timer, false);
  assert.equal(env.timers.some((x) => !x.cleared), false);
});

test('audio fft service: 旧 helper 无 at/seq 时回退 host 时间和 null seq', async () => {
  const env = makeEnv({ legacyRead: true });
  await env.service.start({ bins: 8, fps: 10 }, 'a');
  await tick();
  const r = env.service.read({ streamId: 1 }, 'a');
  assert.equal(r.available, true);
  assert.equal(r.seq, null);
  assert.ok(typeof r.at === 'number' && r.at > 0);
  assert.equal(env.service.status().latestSeq, null);
});

test('audio fft service: 采集中断时 read 暴露错误（供 SSE 终态/插件 onError 降级）', async () => {
  const env = makeEnv({ readUnavailable: true });
  await env.service.start({ bins: 8, fps: 10 }, 'a');
  await tick();
  const r = env.service.read({ streamId: 1 }, 'a');
  assert.equal(r.available, false);
  assert.match(r.error, /未启动/);
  assert.ok(env.service.status().latestError);
});
