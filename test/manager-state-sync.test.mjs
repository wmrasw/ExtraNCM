import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSnapshot, parseSnapshotMessage, createSnapshotGate, snapshotStamp, snapshotTick, applyPendingPluginToggles } from '../ui/src/state-sync.js';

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

test('detached snapshots clear stale runtime loaded state (host + UI)', () => {
  const detached = normalizeSnapshot({ ...sample, context: { ...sample.context, attached: false } });
  assert.deepEqual(detached.runtime, { loaded: [], statuses: {} });
  assert.equal(detached.plugins[0].slug, 'p1');
  assert.equal(normalizeSnapshot(sample).runtime.loaded[0], 'p1');
  const mainSource = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
  assert.ok(mainSource.includes('function snapshotRuntimeStatus()'));
  assert.ok(mainSource.includes('runtime: snapshotRuntimeStatus()'));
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
  assert.match(app, /apiGet\(hostMode === 'open-orpheus' \? '\/api\/open-orpheus\/snapshot' : '\/api\/snapshot'\)/);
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

test('normalizeSnapshot reads ordering fields from context (bootId + eventLoop samples/at)', () => {
  const ctx = Object.assign({}, sample.context, { bootId: 'boot-x', eventLoop: { at: 1700000000123, samples: 4 } });
  const withStamp = Object.assign({}, sample, { context: ctx });
  const snap = normalizeSnapshot(withStamp);
  assert.equal(snap.stamp, 1700000000123);
  assert.equal(snap.tick, 4);
  assert.equal(snap.session, 'boot-x');
  assert.equal(normalizeSnapshot(sample).stamp, 0);
  assert.equal(normalizeSnapshot(sample).tick, 0);
  assert.equal(normalizeSnapshot(sample).session, '');
  assert.equal(snapshotStamp({ context: { eventLoop: { at: 'bad' } } }), 0);
  assert.equal(snapshotTick({ context: { eventLoop: { samples: -1 } } }), 0);
  assert.equal(parseSnapshotMessage('snapshot:' + JSON.stringify(withStamp)).stamp, 1700000000123);
});

test('eventLoop samples tick orders snapshots even if the wall clock rolls back', () => {
  const gate = createSnapshotGate();
  assert.equal(gate.shouldApply({ revision: 'A', tick: 10, stamp: 1000 }), true);
  assert.equal(gate.shouldApply({ revision: 'B', tick: 10, stamp: 500 }), false); // 同一 tick 内时钟回拨：拒绝
  assert.equal(gate.shouldApply({ revision: 'B', tick: 11, stamp: 600 }), true); // 下一 tick：恢复接受
  assert.equal(gate.shouldApply({ revision: 'A', tick: 10, stamp: 1000 }), false); // 旧 tick 迟到拒绝
});

test('host bootId change resets ordering; late snapshots from an old bootId are rejected', () => {
  const gate = createSnapshotGate();
  assert.equal(gate.shouldApply({ revision: 'A', tick: 100, stamp: 1000, session: 'boot-1' }), true);
  assert.equal(gate.shouldApply({ revision: 'B', tick: 101, stamp: 1100, session: 'boot-1' }), true);
  assert.equal(gate.shouldApply({ revision: 'C', tick: 1, stamp: 100, session: 'boot-2' }), true); // host 重启
  assert.equal(gate.shouldApply({ revision: 'B', tick: 102, stamp: 1200, session: 'boot-1' }), false); // 旧会话迟到
});

test('snapshot gate rejects out-of-order stale snapshots but accepts a genuine R1 -> R2 -> R1', () => {
  const gate = createSnapshotGate();
  assert.equal(gate.shouldApply({ revision: 'R1', stamp: 100 }), true);
  assert.equal(gate.shouldApply({ revision: 'R2', stamp: 200 }), true);
  // 旧快照乱序到达：revision 不同也不能把已应用的 R2 回退（原缺陷：R1 !== R2 会被接受）。
  assert.equal(gate.shouldApply({ revision: 'R1', stamp: 150 }), false);
  assert.equal(gate.revision, 'R2');
  assert.equal(gate.stamp, 200);
  // 真正的新快照回到旧内容：生成时间更新，必须接受。
  assert.equal(gate.shouldApply({ revision: 'R1', stamp: 300 }), true);
  assert.equal(gate.revision, 'R1');
  assert.equal(gate.shouldApply({ revision: 'R2', stamp: 250 }), false);
});

test('same-revision snapshot is deduped but advances the stamp; older different content is rejected', () => {
  const gate = createSnapshotGate();
  assert.equal(gate.shouldApply({ revision: 'A', stamp: 10 }), true);
  assert.equal(gate.shouldApply({ revision: 'A', stamp: 20 }), false); // 同内容不重复应用
  assert.equal(gate.stamp, 20); // 但仍记住更新的生成时间
  assert.equal(gate.shouldApply({ revision: 'A', stamp: 15 }), false);
  assert.equal(gate.shouldApply({ revision: 'B', stamp: 15 }), false);
  assert.equal(gate.shouldApply({ revision: 'B', stamp: 21 }), true);
});

test('load sequence: concurrent load responses only the latest token may apply', () => {
  const gate = createSnapshotGate();
  const first = gate.beginLoad();
  const second = gate.beginLoad();
  assert.equal(gate.isLatestLoad(first), false);
  assert.equal(gate.isLatestLoad(second), true);
  // second 先返回 R2 并应用；first 后到的旧 R1 既非最新，也被 stamp 拒绝。
  assert.equal(gate.shouldApply({ revision: 'R2', stamp: 200 }), true);
  assert.equal(gate.isLatestLoad(first), false);
  assert.equal(gate.shouldApply({ revision: 'R1', stamp: 150 }), false);
  assert.equal(gate.revision, 'R2');
  // 最新 load 之后仍能正常接受更新的快照/新一轮 load。
  const third = gate.beginLoad();
  assert.equal(gate.isLatestLoad(second), false);
  assert.equal(gate.isLatestLoad(third), true);
  assert.equal(gate.shouldApply({ revision: 'R3', stamp: 400 }), true);
});

test('App load uses gate load tokens and stamped ordering, without the old epoch ref', () => {
  assert.match(app, /gate\.beginLoad\(\)/);
  assert.match(app, /gate\.isLatestLoad\(loadToken\)/);
  assert.doesNotMatch(app, /loadEpochRef/);
  assert.match(app, /value=\{q\} onChange=\{\(v\) => setQ\(v\)\}/);
  assert.match(app, /const marketReqRef = useRef\(0\)/);
  assert.match(app, /const token = \+\+marketReqRef\.current/);
});


test('OO hostmode message suspends ManagerHost official snapshot polling', () => {
  assert.ok(app.includes("webview.postMessage('hostmode:' + hostMode)"));
  assert.ok(app.includes('if (!hostMode) return;'));
  assert.ok(host.includes('private volatile bool snapshotSuspended = false;'));
  assert.ok(host.includes('SetSnapshotSuspended(bool suspended)'));
  assert.ok(host.includes('text.StartsWith("hostmode:", StringComparison.Ordinal)'));
  assert.ok(host.includes('SetSnapshotSuspended(suspend)'));
  assert.ok(host.includes('if (snapshotSuspended) return;'));
});

test('pending OO toggles override stale snapshot until confirmed or expired', () => {
  const pending = new Map([['p1', { disabled: true, at: 1000 }]]);
  const old = [{ slug: 'p1', disabled: false }, { slug: 'p2', disabled: false }];
  const merged = applyPendingPluginToggles(old, pending, 1500, 30000);
  assert.equal(merged[0].disabled, true);
  assert.equal(old[0].disabled, false);
  assert.equal(pending.size, 1);
  const confirmed = [{ slug: 'p1', disabled: true }, { slug: 'p2', disabled: false }];
  assert.equal(applyPendingPluginToggles(confirmed, pending, 2000, 30000)[0].disabled, true);
  assert.equal(pending.size, 0);
  const pending2 = new Map([['p1', { disabled: true, at: 1000 }]]);
  assert.equal(applyPendingPluginToggles(old, pending2, 31001, 30000)[0].disabled, false);
  assert.equal(pending2.size, 0);
  assert.ok(app.includes('applyPendingPluginToggles(snap.plugins, ooTogglePendingRef.current)'));
  assert.ok(app.includes('ooTogglePendingRef.current.set(p.slug, { disabled: next, at: Date.now() })'));
});
