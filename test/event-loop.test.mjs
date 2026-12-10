import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventLoopMonitor } from '../src/host/event-loop.mjs';

test('event loop monitor: snapshot fields', async () => {
  const monitor = createEventLoopMonitor({ resolution: 5 });
  await new Promise((r) => setTimeout(r, 120));
  const s = monitor.snapshot();
  assert.equal(s.enabled, true);
  assert.ok(Number.isFinite(s.p50));
  assert.ok(Number.isFinite(s.p95));
  assert.ok(Number.isFinite(s.p99));
  assert.ok(Number.isFinite(s.maxMs));
  assert.ok(s.maxMs >= 0);
  monitor.stop();
});
