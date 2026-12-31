// host 侧 PCM 音频流协调器：多订阅共享 helper 采集，按订阅分块/声道适配并排队交给 SSE。
// 与 audio-fft-service 共享 helper 采集（helper 内 FFT/PCM 输出共存）与 ownership 的逻辑 source 仲裁。

const MIN_CHUNK_MS = 20;
const MAX_CHUNK_MS = 250;
const DEFAULT_CHUNK_MS = 40;
const MAX_SUB_QUEUE = 24;

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function normalizeSource(v) { return v === 'system' ? 'system' : 'netease'; }
function normalizeChannels(v) { return Number(v) === 2 ? 2 : 1; }

export function createAudioStreamService(options = {}) {
  const ownership = options.ownership;
  if (!ownership) throw new Error('createAudioStreamService 需要 ownership');
  const requestHelper = options.requestHelper;
  if (typeof requestHelper !== 'function') throw new Error('createAudioStreamService 需要 requestHelper');
  const resolveTargetPids = typeof options.resolveTargetPids === 'function' ? options.resolveTargetPids : async function () { return []; };
  const log = typeof options.log === 'function' ? options.log : function () {};
  const setTimeoutFn = typeof options.setTimeout === 'function' ? options.setTimeout : setTimeout;
  const clearTimeoutFn = typeof options.clearTimeout === 'function' ? options.clearTimeout : clearTimeout;
  const now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };

  let timer = null;
  let busy = false;
  let generation = 0;
  let capture = null;
  let lastSeq = 0;
  let latestError = null;
  let chain = Promise.resolve();
  const states = new Map();

  function lock(fn) {
    const run = chain.then(fn, fn);
    chain = run.then(function () {}, function () {});
    return run;
  }

  function stopPoll(reason) {
    if (timer) { try { clearTimeoutFn(timer); } catch (e) {} timer = null; }
    busy = false;
    latestError = null;
    generation += 1;
    if (reason) log('audio.stream stop:', reason);
  }

  function stateOf(streamId) {
    const key = Number(streamId);
    let st = states.get(key);
    if (!st) {
      st = { buf: [], queue: [], nextSeq: 1 };
      states.set(key, st);
    }
    return st;
  }

  function cleanupStates() {
    const live = new Set(ownership.pcmList().map(function (s) { return s.streamId; }));
    Array.from(states.keys()).forEach(function (id) { if (!live.has(id)) states.delete(id); });
  }

  function encodeFloat32Base64(samples) {
    const f = samples instanceof Float32Array ? samples : new Float32Array(samples);
    const b = Buffer.allocUnsafe(f.length * 4);
    for (let i = 0; i < f.length; i++) b.writeFloatLE(f[i], i * 4);
    return b.toString('base64');
  }

  function appendForSubscriber(sub, st, samples, inCh, frames, sampleRate, at) {
    const outCh = sub.channels;
    const targetFrames = Math.max(1, Math.round(sampleRate * sub.chunkMs / 1000));
    for (let i = 0; i < frames; i++) {
      if (outCh === 1) {
        let sum = 0;
        if (inCh === 1) sum = samples[i];
        else { for (let c = 0; c < inCh; c++) sum += samples[i * inCh + c]; sum /= inCh; }
        st.buf.push(sum);
      } else {
        if (inCh === 1) { const m = samples[i]; st.buf.push(m, m); }
        else {
          const l = samples[i * inCh];
          const r = inCh > 1 ? samples[i * inCh + 1] : l;
          st.buf.push(l, r);
        }
      }
    }
    while (st.buf.length >= targetFrames * outCh) {
      const chunk = st.buf.splice(0, targetFrames * outCh);
      const seq = st.nextSeq++;
      const item = { seq: seq, at: at, frames: targetFrames, sampleRate: sampleRate, channels: outCh, pcm: encodeFloat32Base64(chunk) };
      st.queue.push(item);
      if (st.queue.length > MAX_SUB_QUEUE) st.queue.shift();
    }
  }

  function distribute(chunk, gen) {
    if (gen !== generation) return;
    if (!chunk || typeof chunk.pcm !== 'string') return;
    let raw = null;
    try { raw = Buffer.from(chunk.pcm, 'base64'); } catch (e) { return; }
    const count = Math.floor(raw.length / 4);
    if (count <= 0) return;
    const samples = new Float32Array(count);
    for (let i = 0; i < count; i++) samples[i] = raw.readFloatLE(i * 4);
    const inCh = Math.max(1, Number(chunk.channels) || (capture && capture.captureChannels) || 1);
    const frames = Math.floor(count / inCh);
    if (frames <= 0) return;
    const sampleRate = Number(chunk.sampleRate) || (capture && capture.sampleRate) || 44100;
    const at = Number(chunk.at) > 0 ? Number(chunk.at) : now();
    const subs = ownership.pcmList();
    for (const sub of subs) {
      const st = stateOf(sub.streamId);
      appendForSubscriber(sub, st, samples, inCh, frames, sampleRate, at);
    }
    cleanupStates();
  }

  function startPoll(gen, chunkMs) {
    if (timer) { try { clearTimeoutFn(timer); } catch (e) {} timer = null; }
    const intervalMs = Math.max(10, Math.min(50, Math.floor(Number(chunkMs) / 2) || DEFAULT_CHUNK_MS / 2));
    const poll = function () {
      if (gen !== generation) return;
      if (busy) { timer = setTimeoutFn(poll, intervalMs); return; }
      busy = true;
      Promise.resolve().then(function () { return requestHelper('audio.pcm.read', { afterSeq: lastSeq }, 4000); }).then(function (r) {
        if (gen !== generation) return;
        if (r && r.available) {
          if (Number(r.sampleRate) > 0) capture.sampleRate = Number(r.sampleRate);
          if (r.sourceUsed) capture.sourceUsed = r.sourceUsed;
          capture.fallback = r.fallback != null ? !!r.fallback : !!(capture && capture.fallback);
          capture.fallbackReason = r.fallbackReason || (capture && capture.fallbackReason) || '';
          const chunks = Array.isArray(r.chunks) ? r.chunks : [];
          for (const c of chunks) {
            const seq = Number(c && c.seq) || 0;
            if (seq <= lastSeq) continue;
            lastSeq = seq;
            distribute(c, gen);
          }
          latestError = null;
        } else {
          latestError = { available: false, error: (r && r.error) || 'audio.stream 不可用', at: now() };
        }
      }).catch(function (e) {
        if (gen !== generation) return;
        latestError = { available: false, error: String((e && e.message) || e), at: now() };
      }).finally(function () {
        busy = false;
        if (gen === generation && ownership.pcmList().length > 0) timer = setTimeoutFn(poll, intervalMs);
      });
    };
    timer = setTimeoutFn(poll, intervalMs);
  }

  async function startHelper(desired) {
    const params = { channels: desired.channels, chunkMs: desired.chunkMs, source: desired.source };
    if (desired.source === 'netease') {
      let pids = [];
      try { pids = await resolveTargetPids(); } catch (e) { pids = []; }
      pids = (Array.isArray(pids) ? pids : []).map(Number).filter(function (n) { return Number.isInteger(n) && n > 0; }).slice(0, 16);
      if (pids.length) params.pids = pids;
    }
    return requestHelper('audio.pcm.start', params, 6000);
  }

  function captureCovers(active, desired) {
    return !!active && !!desired && active.source === desired.source && active.channels >= desired.channels && active.chunkMs <= desired.chunkMs;
  }

  function captureMetaFromStart(desired, started, nowMs) {
    const s = started || {};
    const sourceUsed = s.sourceUsed === 'netease' || s.sourceUsed === 'system' ? s.sourceUsed : desired.source;
    return {
      channels: desired.channels,
      chunkMs: desired.chunkMs,
      source: desired.source,
      sourceUsed: sourceUsed,
      fallback: s.fallback === true || (desired.source === 'netease' && sourceUsed === 'system'),
      fallbackReason: String(s.fallbackReason || ''),
      sampleRate: Number(s.sampleRate) || 0,
      captureChannels: Number(s.captureChannels) || Number(s.channels) || 2,
      startedAt: nowMs
    };
  }

  function okResult(subscriber, cap) {
    return {
      available: true,
      streamId: subscriber.streamId,
      channels: subscriber.channels,
      chunkMs: subscriber.chunkMs,
      format: 'f32le',
      sampleRate: cap.sampleRate,
      captureChannels: cap.captureChannels,
      source: subscriber.source,
      sourceUsed: cap.sourceUsed || subscriber.source,
      fallback: !!cap.fallback,
      fallbackReason: cap.fallbackReason || ''
    };
  }

  async function start(params, slug) {
    const who = String(slug || '');
    const channels = normalizeChannels(params && params.channels);
    const chunkMs = clampInt(params && params.chunkMs, MIN_CHUNK_MS, MAX_CHUNK_MS, DEFAULT_CHUNK_MS);
    const source = normalizeSource(params && params.source);
    return lock(async function () {
      const prevDesired = ownership.pcmCapture();
      const add = ownership.pcmAdd({ slug: who, channels: channels, chunkMs: chunkMs, source: source });
      if (!add.ok) return Object.assign({ available: false, busy: false, error: add.error }, add.activeSource ? { activeSource: add.activeSource } : {});
      const subscriber = add.subscriber;
      const desired = add.capture;
      if (captureCovers(capture, desired)) return okResult(subscriber, capture);
      stopPoll('reconfigure');
      const startGen = generation;
      const stale = function () { return startGen !== generation; };
      let started;
      try { started = await startHelper(desired); } catch (e) { started = { available: false, error: String((e && e.message) || e) }; }
      if (stale()) {
        ownership.pcmRemove(subscriber.streamId, who);
        if (ownership.pcmList().length === 0) requestHelper('audio.pcm.stop', {}, 2500).catch(function () {});
        return { available: false, busy: false, error: 'audio.stream 启动已取消（订阅或 helper 状态已变化）' };
      }
      if (!started || started.available === false) {
        ownership.pcmRemove(subscriber.streamId, who);
        const err = (started && started.error) || 'audio.stream start failed';
        const remainingNow = ownership.pcmList().length;
        if (remainingNow > 0 && prevDesired) {
          let restored;
          try { restored = await startHelper(prevDesired); } catch (e) { restored = { available: false, error: String((e && e.message) || e) }; }
          if (stale()) {
            if (ownership.pcmList().length === 0) requestHelper('audio.pcm.stop', {}, 2500).catch(function () {});
            return { available: false, busy: false, error: err + '（恢复原采集被取消）' };
          }
          if (restored && restored.available !== false) {
            capture = captureMetaFromStart(prevDesired, restored, now());
            lastSeq = 0;
            stopPoll('restored');
            startPoll(generation, capture.chunkMs);
            return { available: false, busy: false, error: err };
          }
          ownership.pcmClear();
          states.clear();
          capture = null;
          return { available: false, busy: false, error: err + '；恢复原采集失败: ' + ((restored && restored.error) || 'unknown') };
        }
        capture = null;
        lastSeq = 0;
        return { available: false, busy: false, error: err };
      }
      if (!ownership.pcmGet(subscriber.streamId)) {
        if (ownership.pcmList().length === 0) {
          requestHelper('audio.pcm.stop', {}, 2500).catch(function () {});
          capture = null;
          return { available: false, busy: false, error: 'audio.stream 订阅已释放' };
        }
        capture = captureMetaFromStart(desired, started, now());
        startPoll(generation, desired.chunkMs);
        return { available: false, busy: false, error: 'audio.stream 订阅已释放（其它订阅继续使用采集）' };
      }
      capture = captureMetaFromStart(desired, started, now());
      startPoll(generation, desired.chunkMs);
      return okResult(subscriber, capture);
    });
  }

  function getSubscriber(streamId, slug) {
    let sub = null;
    if (streamId != null && Number.isFinite(Number(streamId))) sub = ownership.pcmGet(Number(streamId));
    if (!sub) return { error: 'audio.stream 订阅不存在或已关闭' };
    if (slug && sub.slug !== String(slug)) return { error: 'audio.stream 订阅不属于当前插件' };
    return { subscriber: sub };
  }

  function peek(params, slug) {
    const rawId = params && params.streamId != null ? Number(params.streamId) : null;
    const found = getSubscriber(rawId, slug);
    if (found.error) return { available: false, error: found.error };
    const sub = found.subscriber;
    return { available: true, streamId: sub.streamId, channels: sub.channels, chunkMs: sub.chunkMs, format: 'f32le' };
  }

  function read(params, slug) {
    const rawId = params && params.streamId != null ? Number(params.streamId) : null;
    const found = getSubscriber(rawId, slug);
    if (found.error) return { available: false, error: found.error };
    const sub = found.subscriber;
    if (latestError) return Object.assign({}, latestError, { streamId: sub.streamId });
    const st = states.get(sub.streamId);
    if (!st || st.queue.length === 0) return { available: true, streamId: sub.streamId, pending: true };
    const item = st.queue.shift();
    return { available: true, streamId: sub.streamId, seq: item.seq, at: item.at, frames: item.frames, sampleRate: item.sampleRate, channels: item.channels, pcm: item.pcm };
  }

  async function stop(params, slug) {
    const who = String(slug || '');
    const rawId = params && params.streamId != null ? Number(params.streamId) : null;
    return lock(async function () {
      const r = ownership.pcmRemove(rawId, who);
      if (!r.removed) {
        if (r.error) return { stopped: false, error: r.error, remaining: r.remaining };
        return { stopped: false, stale: true, remaining: r.remaining };
      }
      states.delete(r.subscriber.streamId);
      const remaining = ownership.pcmList().length;
      if (remaining > 0) return { stopped: true, remaining: remaining };
      stopPoll('client stop');
      states.clear();
      capture = null;
      lastSeq = 0;
      try { await requestHelper('audio.pcm.stop', {}, 4000); }
      catch (e) { return { stopped: true, remaining: 0, error: String((e && e.message) || e) }; }
      return { stopped: true, remaining: 0 };
    });
  }

  function action(actionName, params, context) {
    const p = params || {};
    const slug = context && context.slug ? String(context.slug) : '';
    if (actionName === 'start') return start(p, slug);
    if (actionName === 'stop') return stop(p, slug);
    if (actionName === 'read') return Promise.resolve(read(p, slug));
    if (actionName === 'peek') return Promise.resolve(peek(p, slug));
    return Promise.resolve({ available: false, error: 'unknown action: ' + actionName });
  }

  function status() {
    return {
      capture: capture ? Object.assign({}, capture) : null,
      subscribers: ownership.pcmList(),
      timer: !!timer,
      busy: busy,
      latestSeq: lastSeq,
      latestError: latestError ? Object.assign({}, latestError) : null
    };
  }

  function afterSubscribersChange(info) {
    if (!info) return;
    if (Array.isArray(info.removedStreamIds)) { for (const id of info.removedStreamIds) states.delete(Number(id)); }
    if (info.shouldStop) {
      stopPoll('subscribers released');
      states.clear();
      capture = null;
      lastSeq = 0;
      requestHelper('audio.pcm.stop', {}, 2500).catch(function () {});
    }
  }

  function reset(reason) {
    stopPoll(reason || 'reset');
    states.clear();
    capture = null;
    lastSeq = 0;
    latestError = null;
  }

  return { action, start, stop, peek, read, status, afterSubscribersChange, reset };
}
