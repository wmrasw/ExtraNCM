import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSnapshot, parseSnapshotMessage, createSnapshotGate } from '../ui/src/state-sync.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');

const sample = {
  ok: true,
  revision: 'rev-1',
  context: { runtimeVersion: '1.0.2', attached: true },
  plugins: { plugins: [{ slug: 'p1' }], runtime: { loaded: ['p1'], statuses: {} }, pluginCount: 1 },
  hijacks: { enabled: true, applied: [], errors: [], rules: 0 }
};

test('normalizeSnapshot accepts /api/snapshot payload and defaults runtime', () => {
  const snap = normalizeSnapshot(sample);
  assert.equal(snap.revision, 'rev-1');
  assert.deepEqual(snap.context, sample.context);
  assert.deepEqual(snap.plugins, [{ slug: 'p1' }]);
  assert.deepEqual(snap.runtime, { loaded: ['p1'], statuses: {} });
  assert.equal(snap.hijacks.enabled, true);
  const noRuntime = normalizeSnapshot({ ok: true, plugins: { plugins: [] } });
  assert.deepEqual(noRuntime.runtime, { loaded: [], statuses: {} });
  assert.equal(normalizeSnapshot({ ok: false, error: 'x' }), null);
  assert.equal(normalizeSnapshot(null), null);
});

test('parseSnapshotMessage handles host web message prefix and invalid payloads', () => {
  const snap = parseSnapshotMessage('snapshot:' + JSON.stringify(sample));
  assert.equal(snap.revision, 'rev-1');
  assert.equal(snap.plugins.length, 1);
  assert.equal(parseSnapshotMessage('other:' + JSON.stringify(sample)), null);
  assert.equal(parseSnapshotMessage('snapshot:{bad json'), null);
  assert.equal(parseSnapshotMessage(null), null);
});

test('snapshot gate dedupes equal revisions and accepts changes/empty revisions', () => {
  const gate = createSnapshotGate();
  assert.equal(gate.shouldApply({ revision: 'a' }), true);
  assert.equal(gate.shouldApply({ revision: 'a' }), false);
  assert.equal(gate.shouldApply({ revision: 'b' }), true);
  assert.equal(gate.shouldApply({ revision: '' }), true);
  assert.equal(gate.shouldApply(null), false);
  gate.mark('c');
  assert.equal(gate.shouldApply({ revision: 'c' }), false);
  assert.equal(gate.shouldApply({ revision: 'd' }), true);
});

test('manager state sync uses snapshot for load + push and removes duplicate page heartbeat', () => {
  assert.match(app, /apiGet\('\/api\/snapshot'\)/);
  assert.match(app, /parseSnapshotMessage\(event\.data\)/);
  assert.match(app, /createSnapshotGate\(\)/);
  assert.doesNotMatch(app, /apiGet\('\/api\/context'\)/);
  assert.doesNotMatch(app, /apiGet\('\/api\/hijacks'\)/);
  assert.doesNotMatch(app, /apiPost\('\/api\/manager\/presence'/);
  // 宿主仍独立发送 presence 心跳（后台/最小化时不依赖 WebView 计时器）。
  assert.match(host, /\/api\/manager\/presence/);
  assert.match(host, /presenceTimer/);
  assert.match(host, /StartSnapshotPolling\(\)/);
});
