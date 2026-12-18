import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readOpenOrpheusOverview, openOrpheusPaths, OPEN_ORPHEUS_ADAPTER_ID } from '../src/host/open-orpheus-host.mjs';
import { startHost } from '../src/host/server.mjs';

function makeDataDir() {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-provider-'));
  const p = openOrpheusPaths({ dataDir: root });
  mkdirSync(p.adapterDir, { recursive: true });
  mkdirSync(p.userPluginsDir, { recursive: true });
  writeFileSync(p.metadataFile, JSON.stringify({ id: OPEN_ORPHEUS_ADAPTER_ID, name: 'ExtraNCM OpenOrpheus', version: '0.1.0-alpha.3' }));
  writeFileSync(p.guardFile, JSON.stringify({ ok: true, actual: { hostVersion: '0.22.3', electronVersion: '45.7.0', clientVersion: '3.1.44.205670' }, errors: [] }));
  writeFileSync(p.resultsFile, JSON.stringify({
    startedAt: 1000, clientVersion: '3.1.44.205670', pluginCount: 2, loadedPluginsAfter: ['ok'], multiLoadOrder: ['ok', 'bad'],
    runtimeErrors: ['runtime boom'],
    pluginResults: [
      { slug: 'ok', name: 'OK Plugin', version: '1.0.0', sourceEvaluated: true },
      { slug: 'bad', name: 'Bad Plugin', version: '2.0.0', sourceEvaluated: false, sourceError: 'source boom' },
    ],
  }));
  writeFileSync(join(p.userPluginsDir, 'ok-1.0.0.plugin'), 'x');
  writeFileSync(join(p.userPluginsDir, 'bad-2.0.0.plugin'), 'x');
  writeFileSync(join(p.userPluginsDir, 'ignore.txt'), 'x');
  writeFileSync(p.logFile, 'line1\nline2\n');
  return { root, p };
}

test('open orpheus provider: unavailable shapes do not throw', () => {
  const root = makeDataDir().root;
  const missing = join(root, 'does-not-exist');
  const o = readOpenOrpheusOverview({ dataDir: missing, now: 5 });
  assert.equal(o.ok, true);
  assert.equal(o.available, false);
  assert.equal(o.reason, 'data-dir-missing');
  assert.equal(o.host.id, 'open-orpheus');
  assert.equal(o.host.mode, 'read-only');
  assert.equal(o.adapter.installed, false);
  assert.deepEqual(o.plugins, []);
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: builds read-only overview from adapter snapshots', () => {
  const { root, p } = makeDataDir();
  const o = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
  assert.equal(o.available, true);
  assert.equal(o.reason, 'ok');
  assert.equal(o.adapter.installed, true);
  assert.equal(o.adapter.version, '0.1.0-alpha.3');
  assert.equal(o.environment.guardOk, true);
  assert.equal(o.environment.clientVersion, '3.1.44.205670');
  assert.equal(o.injection.hasResults, true);
  assert.equal(o.injection.pluginCount, 2);
  assert.equal(o.injection.loadedCount, 1);
  assert.deepEqual(o.injection.loaded, ['ok']);
  assert.equal(o.injection.errorCount, 2);
  assert.equal(o.injection.errors.find((e) => e.scope === 'runtime').message, 'runtime boom');
  assert.deepEqual(o.plugins.map((x) => x.slug), ['ok', 'bad']);
  assert.equal(o.plugins[0].loaded, true);
  assert.equal(o.plugins[1].loaded, false);
  assert.equal(o.plugins[1].errors[0].kind, 'source');
  assert.deepEqual(o.pluginFiles, ['bad-2.0.0.plugin', 'ok-1.0.0.plugin']);
  assert.equal(o.paths.adapterDir, p.adapterDir);
  assert.deepEqual(o.logTail, ['line1', 'line2']);
  assert.equal(o.injection.at, new Date(1000).toISOString());
  assert.equal(o.generatedAt, new Date(2000).toISOString());
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: adapter installed without results is unavailable but keeps metadata', () => {
  const { root, p } = makeDataDir();
  rmSync(p.resultsFile, { force: true });
  const o = readOpenOrpheusOverview({ dataDir: root });
  assert.equal(o.available, false);
  assert.equal(o.reason, 'adapter-results-missing');
  assert.equal(o.adapter.version, '0.1.0-alpha.3');
  assert.equal(o.injection.hasResults, false);
  rmSync(root, { recursive: true, force: true });
});

test('host server: GET /api/open-orpheus/overview uses the injected provider and token auth', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-route-'));
  const token = 'test-token';
  const host = await startHost({ token, uiDir: root, localDir: root, getOpenOrpheusOverview: () => ({ ok: true, available: true, reason: 'ok', marker: 42 }) });
  const url = 'http://127.0.0.1:' + host.port + '/api/open-orpheus/overview';
  try {
    const denied = await fetch(url);
    assert.equal(denied.status, 401);
    const ok = await fetch(url, { headers: { 'x-extrancm-token': token } }).then((r) => r.json());
    assert.equal(ok.ok, true);
    assert.equal(ok.available, true);
    assert.equal(ok.marker, 42);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});
