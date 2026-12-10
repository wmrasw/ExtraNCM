import { monitorEventLoopDelay } from 'node:perf_hooks';

// HOST 事件循环延迟监控：用于发现同步调用/GC 造成的周期性阻塞。
export function createEventLoopMonitor(options) {
  const opts = options || {};
  const histogram = monitorEventLoopDelay({ resolution: Number(opts.resolution) || 20 });
  histogram.enable();
  const startedAt = Date.now();
  let maxMs = 0;
  let samples = 0;
  const timer = setInterval(function () {
    samples += 1;
    const max = histogram.max / 1e6;
    if (max > maxMs) maxMs = max;
  }, 1000);
  timer.unref();
  function snapshot() {
    return {
      enabled: true,
      startedAt: startedAt,
      samples: samples,
      p50: histogram.percentile(50) / 1e6,
      p95: histogram.percentile(95) / 1e6,
      p99: histogram.percentile(99) / 1e6,
      maxMs: Math.max(maxMs, histogram.max / 1e6),
      at: Date.now()
    };
  }
  function reset() {
    histogram.reset();
    maxMs = 0;
    samples = 0;
  }
  function stop() {
    clearInterval(timer);
    try { histogram.disable(); } catch (e) {}
  }
  return { snapshot: snapshot, reset: reset, stop: stop };
}
