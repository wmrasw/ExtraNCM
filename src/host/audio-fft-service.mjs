// host 侧 FFT 共享采集协调器：多订阅共用一路 helper 采集，按需提升 bins/fps 配置；
// 每个订阅独立 streamId、按需降采样与节流；最后一个订阅离开才停止 helper 采集。
import { downsampleFftBins } from './helper-ownership.mjs';

const MIN_BINS = 8;
const MAX_BINS = 256;
const MIN_FPS = 1;
const MAX_FPS = 30;

function clampBins(v) { return Math.max(MIN_BINS, Math.min(MAX_BINS, Math.round(Number(v) || 64))); }
function clampFps(v) { return Math.max(MIN_FPS, Math.min(MAX_FPS, Math.round(Number(v) || 20))); }
function normalizeSource(v) { return v === 'system' ? 'system' : 'netease'; }

function captureMetaFromStart(config, started, nowMs) {
  const s = started || {};
  const sourceUsed = s.sourceUsed === 'netease' || s.sourceUsed === 'system' ? s.sourceUsed : config.source;
  return {
    bins: Number(s.bins) > 0 ? Number(s.bins) : config.bins,
    fps: Number(s.fps) > 0 ? Number(s.fps) : config.fps,
    source: config.source,
    sourceUsed: sourceUsed,
    fallback: s.fallback === true || (config.source === 'netease' && sourceUsed === 'system'),
    fallbackReason: String(s.fallbackReason || ''),
    sampleRate: Number(s.sampleRate) || 0,
    channels: Number(s.channels) || 0,
    startedAt: nowMs
  };
}

export function createAudioFftService(options = {}) {
  const ownership = options.ownership;
  if (!ownership) throw new Error('createAudioFftService 需要 ownership');
  const requestHelper = options.requestHelper;
  if (typeof requestHelper !== 'function') throw new Error('createAudioFftService 需要 requestHelper');
  const resolveTargetPids = typeof options.resolveTargetPids === 'function' ? options.resolveTargetPids : async function () { return []; };
  const log = typeof options.log === 'function' ? options.log : function () {};
  const setIntervalFn = typeof options.setInterval === 'function' ? options.setInterval : setInterval;
  const clearIntervalFn = typeof options.clearInterval === 'function' ? options.clearInterval : clearInterval;
  const now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };

  let timer = null;
  let latest = null;
  let latestError = null;
  let busy = false;
  let generation = 0;
  let capture = null;
  let chain = Promise.resolve();

  function lock(fn) {
    const run = chain.then(fn, fn);
    chain = run.then(function () {}, function () {});
    return run;
  }

  function stopPoll(reason) {
    if (timer) { clearIntervalFn(timer); timer = null; }
    latest = null;
    latestError = null;
    busy = false;
    generation += 1;
    if (reason) log('audio.fft stop:', reason);
  }

  function startPoll(gen, fps) {
    if (timer) { clearIntervalFn(timer); timer = null; }
    const intervalMs = Math.max(20, Math.floor(1000 / Math.max(MIN_FPS, Number(fps) || 20)));
    const poll = function () {
      if (gen !== generation || busy) return;
      busy = true;
      Promise.resolve().then(function () { return requestHelper('audio.fft.read', {}, 4000); }).then(function (r) {
        if (gen !== generation) return;
        if (r && r.available) {
          const rawAt = r.at != null ? Number(r.at) : NaN;
          const rawSeq = r.seq != null ? Number(r.seq) : NaN;
          latest = Object.assign({}, r, {
            at: Number.isFinite(rawAt) && rawAt > 0 ? rawAt : now(),
            seq: Number.isFinite(rawSeq) ? rawSeq : null,
            source: r.source || (capture && capture.source) || '',
            sourceUsed: r.sourceUsed || (capture && capture.sourceUsed) || '',
            fallback: r.fallback != null ? !!r.fallback : !!(capture && capture.fallback),
            fallbackReason: r.fallbackReason || (capture && capture.fallbackReason) || ''
          });
          latestError = null;
        } else {
          latestError = { available: false, error: (r && r.error) || 'audio.fft 不可用', at: now() };
        }
      }).catch(function (e) {
        if (gen !== generation) return;
        latestError = { available: false, error: String((e && e.message) || e), at: now() };
      }).finally(function () { busy = false; });
    };
    timer = setIntervalFn(poll, intervalMs);
    poll();
  }

  async function startHelper(config) {
    const params = { bins: config.bins, fps: config.fps, source: config.source };
    if (config.source === 'netease') {
      let pids = [];
      try { pids = await resolveTargetPids(); } catch (e) { pids = []; }
      pids = (Array.isArray(pids) ? pids : []).map(Number).filter(function (n) { return Number.isInteger(n) && n > 0; }).slice(0, 16);
      if (pids.length) params.pids = pids;
    }
    return requestHelper('audio.fft.start', params, 10000);
  }

  function captureCovers(active, desired) {
    return !!active && !!desired && active.bins >= desired.bins && active.fps >= desired.fps && active.source === desired.source;
  }

  function primeLatest() {
    latestError = null;
    if (!capture) { latest = null; return; }
    latest = { available: true, bins: new Array(capture.bins).fill(0), at: now(), seq: 0, sampleRate: capture.sampleRate, channels: capture.channels, source: capture.source, sourceUsed: capture.sourceUsed, fallback: capture.fallback, fallbackReason: capture.fallbackReason };
  }

  async function start(params, slug) {
    const who = String(slug || '');
    const bins = clampBins(params && params.bins);
    const fps = clampFps(params && params.fps);
    const source = normalizeSource(params && params.source);
    return lock(async function () {
      const add = ownership.fftAdd({ slug: who, bins: bins, fps: fps, source: source });
      if (!add.ok) return Object.assign({ available: false, busy: false, error: add.error }, add.activeSource ? { activeSource: add.activeSource } : {});
      const subscriber = add.subscriber;
      const desired = add.capture;
      if (!captureCovers(capture, desired)) {
        const previous = capture;
        stopPoll('reconfigure');
        const startGen = generation;
        const stale = function () { return startGen !== generation; };
        const stopIfNoSubscribers = function () {
          if (ownership.fftList().length === 0) requestHelper('audio.fft.stop', {}, 2500).catch(function () {});
        };
        let started;
        try { started = await startHelper(desired); } catch (e) { started = { available: false, error: String((e && e.message) || e) }; }
        if (stale()) {
          // await 期间订阅被卸载 / helper 退出：撤销本订阅，绝不把采集/轮询写回。
          ownership.fftRemove(subscriber.streamId, who);
          stopIfNoSubscribers();
          return { available: false, busy: false, error: 'audio.fft 启动已取消（订阅或 helper 状态已变化）' };
        }
        if (!started || started.available === false) {
          ownership.fftRemove(subscriber.streamId, who);
          const err = (started && started.error) || 'audio.fft start failed';
          const remainingNow = ownership.fftList().length;
          if (remainingNow > 0 && previous) {
            let restored;
            try { restored = await startHelper(previous); } catch (e) { restored = { available: false, error: String((e && e.message) || e) }; }
            if (stale()) {
              stopIfNoSubscribers();
              return { available: false, busy: false, error: err + '（恢复原采集被取消）' };
            }
            if (restored && restored.available !== false) {
              capture = captureMetaFromStart(previous, restored, now());
              primeLatest();
              startPoll(generation, previous.fps);
              return { available: false, busy: false, error: err };
            }
            ownership.fftClear();
            capture = null;
            latest = null;
            latestError = { available: false, error: err, at: now() };
            return { available: false, busy: false, error: err + '；恢复原采集失败: ' + ((restored && restored.error) || 'unknown') };
          }
          capture = null;
          latest = null;
          return { available: false, busy: false, error: err };
        }
        if (!ownership.fftGet(subscriber.streamId)) {
          // 升档等待期间本订阅被释放；若还有其它订阅，保留新采集继续服务它们。
          if (ownership.fftList().length === 0) {
            requestHelper('audio.fft.stop', {}, 2500).catch(function () {});
            capture = null;
            latest = null;
            return { available: false, busy: false, error: 'audio.fft 订阅已释放' };
          }
          capture = captureMetaFromStart(desired, started, now());
          primeLatest();
          startPoll(generation, desired.fps);
          return { available: false, busy: false, error: 'audio.fft 订阅已释放（其它订阅继续使用采集）' };
        }
        capture = captureMetaFromStart(desired, started, now());
        primeLatest();
        startPoll(generation, desired.fps);
      }
      const meta = capture || { bins: desired.bins, fps: desired.fps, source: source, sourceUsed: source, fallback: false, fallbackReason: '', sampleRate: 0, channels: 0 };
      return Object.assign({}, meta, {
        available: true,
        streamId: subscriber.streamId,
        bins: subscriber.bins,
        fps: subscriber.fps,
        source: subscriber.source,
        sourceUsed: meta.sourceUsed || source,
        fallback: !!meta.fallback,
        fallbackReason: meta.fallbackReason || ''
      });
    });
  }

  function getSubscriber(streamId, slug) {
    let sub = null;
    if (streamId != null && Number.isFinite(Number(streamId))) sub = ownership.fftGet(Number(streamId));
    else {
      const list = ownership.fftList().filter(function (s) { return s.slug === String(slug || ''); });
      if (list.length === 1) sub = list[0];
    }
    if (!sub) return { error: streamId != null ? 'audio.fft 订阅不存在或已关闭' : 'audio.fft 未订阅' };
    if (slug && sub.slug !== String(slug)) return { error: 'audio.fft 订阅不属于当前插件' };
    return { subscriber: sub };
  }

  function read(params, slug) {
    const rawId = params && params.streamId != null ? Number(params.streamId) : null;
    const streamId = rawId != null && Number.isFinite(rawId) ? rawId : null;
    const found = getSubscriber(streamId, slug);
    if (found.error) return { available: false, error: found.error };
    const sub = found.subscriber;
    if (latestError) return Object.assign({}, latestError, { streamId: sub.streamId, fps: sub.fps });
    if (!latest || latest.available === false) return { available: false, error: (latest && latest.error) || 'audio.fft 未启动', streamId: sub.streamId, fps: sub.fps };
    const full = Array.isArray(latest.bins) ? latest.bins : [];
    return {
      available: true,
      bins: downsampleFftBins(full, sub.bins),
      requestedBins: sub.bins,
      fps: sub.fps,
      streamId: sub.streamId,
      at: latest.at,
      seq: latest.seq != null ? latest.seq : null,
      sampleRate: latest.sampleRate,
      channels: latest.channels,
      source: sub.source,
      sourceUsed: latest.sourceUsed || (capture && capture.sourceUsed) || sub.source,
      fallback: latest.fallback != null ? !!latest.fallback : !!(capture && capture.fallback),
      fallbackReason: latest.fallbackReason || (capture && capture.fallbackReason) || ''
    };
  }

  async function stop(params, slug) {
    const who = String(slug || '');
    const rawId = params && params.streamId != null ? Number(params.streamId) : null;
    return lock(async function () {
      let removed = [];
      if (rawId != null && Number.isFinite(rawId)) {
        const r = ownership.fftRemove(rawId, who);
        if (r.removed) removed = [r.subscriber];
        else if (r.error) return { stopped: false, error: r.error, remaining: r.remaining };
        else return { stopped: false, stale: true, remaining: r.remaining };
      } else {
        const r = ownership.fftRemoveBySlug(who);
        removed = r.removed;
        if (!removed.length) return { stopped: false, stale: true, remaining: r.remaining };
      }
      const remaining = ownership.fftList().length;
      if (remaining > 0) return { stopped: true, remaining: remaining };
      stopPoll('client stop');
      capture = null;
      try { await requestHelper('audio.fft.stop', {}, 4000); }
      catch (e) { return { stopped: true, remaining: 0, error: String((e && e.message) || e) }; }
      return { stopped: true, remaining: 0 };
    });
  }

  function action(actionName, params, context) {
    const p = params || {};
    const slug = context && context.slug ? String(context.slug) : '';
    if (actionName === 'start') return start(p, slug);
    if (actionName === 'read') return read(p, slug);
    if (actionName === 'stop') return stop(p, slug);
    return Promise.resolve({ available: false, error: 'unknown action: ' + actionName });
  }

  function status() {
    return {
      capture: capture ? Object.assign({}, capture) : null,
      subscribers: ownership.fftList(),
      timer: !!timer,
      busy: busy,
      latestAt: latest && latest.at || null,
      latestSeq: latest && latest.seq != null ? latest.seq : null,
      latestAge: latest && latest.at ? Math.max(0, now() - latest.at) : null,
      latestError: latestError ? Object.assign({}, latestError) : null
    };
  }

  // ownership.releaseUnloaded / releaseAll 已移除订阅后的收尾；仍有订阅时保留当前采集配置（不降档）。
  function afterSubscribersChange(released) {
    const info = released && released.audioFft ? released.audioFft : null;
    if (!info) return;
    if (info.shouldStop) {
      stopPoll('subscribers released');
      capture = null;
      requestHelper('audio.fft.stop', {}, 2500).catch(function () {});
    }
  }

  function reset(reason) {
    stopPoll(reason || 'reset');
    capture = null;
    latestError = null;
  }

  return { action, start, read, stop, status, afterSubscribersChange, reset };
}
