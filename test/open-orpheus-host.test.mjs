import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { zipSync, strToU8 } from 'fflate';
import { readOpenOrpheusOverview, getOpenOrpheusOverview, runOpenOrpheusAction, buildOpenOrpheusManagerSnapshot, openOrpheusPaths, resolveOpenOrpheusFolder, inspectOpenOrpheusPluginBuffer, installOpenOrpheusPluginBuffer, uninstallOpenOrpheusPlugin, cleanupOpenOrpheusPluginStorage, OPEN_ORPHEUS_ADAPTER_ID } from '../src/host/open-orpheus-host.mjs';
import { startHost } from '../src/host/server.mjs';
import { normalizeSnapshot, createSnapshotGate } from '../ui/src/state-sync.js';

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
    hijackRulesSelected: 2,
    hijackRuleStats: {
      'ok::rule-a': { urlSeen: true, fromMatched: 1, applied: 1, error: null },
      'ok::rule-b': { urlSeen: true, fromMatched: 0, applied: 0, error: null },
    },
    pluginResults: [
      { slug: 'ok', name: 'OK Plugin', version: '1.0.0', sourceEvaluated: true, onConfigDeclared: true },
      { slug: 'bad', name: 'Bad Plugin', version: '2.0.0', sourceEvaluated: false, sourceError: 'source boom' },
    ],
  }));
  writeFileSync(join(p.userPluginsDir, 'ok-1.0.0.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify({ name: 'OK Plugin', slug: 'ok', version: '1.0.0', author: 'OK Author', type: 'theme', description: 'Theme for tests', author_links: ['https://example.test/a'], repo: 'https://example.test/repo', injects: { Main: [{ file: 'main.js' }] }, require_restart: true, betterncm_version: '>=1.3.4', 'ncm-version-req': '>=3.1.41', incompatibleWith: ['bad', 'missing'], incompatible: ['bad', 'legacy'], hijacks: { '>= 2.0.0': { 'orpheus://orpheus/pub/core': { type: 'replace', from: 'a', to: 'b' } }, '>= 3.0.0': { 'orpheus://orpheus/pub/hybrid/vendors': { id: 'hook', type: 'replace', from: 'c', to: 'd' } } } })), 'main.js': strToU8('') })));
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

function listenControl(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('open orpheus provider: live control desk enriches overview and gates capabilities', async () => {
  const { root, p } = makeDataDir();
  const calls = [];
  const control = await listenControl((req, res) => {
    if (req.headers['x-open-orpheus-control'] !== 'tok') { res.writeHead(401, {'content-type':'application/json'}); res.end(JSON.stringify({ok:false,error:'unauthorized'})); return; }
    if (req.url === '/v1/health') { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({ ok:true, startedAt:'2026-12-19T00:00:00.000Z', capabilities:{ reload:true, pluginToggle:true, pluginConfig:true, pluginConfigSave:true, pluginSecrets:true, pluginAssets:true, pluginUninstall:true, pluginStorageCleanup:true, restart:true }, state:{ active:true, injected:true, tickCount:7, mainPageUrl:'orpheus://orpheus/pub/app.html' } })); return; }
    let body = ''; req.on('data', (c) => body += c); req.on('end', () => {
      calls.push([req.url, JSON.parse(body || '{}')]);
      res.writeHead(200, {'content-type':'application/json'});
      res.end(JSON.stringify({ ok:true, action: JSON.parse(body || '{}').action || 'relay' }));
    });
  });
  try {
    writeFileSync(join(p.adapterDir, 'control.json'), JSON.stringify({ schemaVersion:1, service:'extrancm-openorpheus-control', port: control.address().port, token:'tok', startedAt:'2026-12-19T00:00:00.000Z' }));
    const view = await getOpenOrpheusOverview({ dataDir: root });
    assert.equal(view.available, true);
    assert.equal(view.control.available, true);
    assert.equal(view.control.state.injected, true);
    assert.equal(view.control.state.tickCount, 7);
    assert.equal(view.host.mode, 'controlled');
    assert.equal(view.host.capabilities.pluginToggle, true);
    assert.equal(view.host.capabilities.reload, true);
    assert.equal(view.host.capabilities.pluginConfig, true);
    assert.equal(view.host.capabilities.pluginConfigSave, true);
    assert.equal(view.host.capabilities.pluginSecrets, true);
    assert.equal(view.host.capabilities.pluginAssets, true);
    assert.equal(view.host.capabilities.restart, true);
    assert.equal(view.host.capabilities.pluginUninstall, true);
    assert.equal(view.host.capabilities.pluginStorageCleanup, true);
    assert.equal(view.host.capabilities.pluginInstall, true);
    assert.ok(!JSON.stringify(view).includes('tok'), 'overview must not expose the control token');

    const r = await runOpenOrpheusAction({ action:'reload' }, { dataDir: root });
    assert.equal(r.ok, true);
    assert.equal(calls[0][0], '/v1/actions/reload');
    const t = await runOpenOrpheusAction({ action:'set-plugin-enabled', slug:'ok', enabled:false }, { dataDir: root });
    assert.equal(t.ok, true);
    assert.deepEqual(calls[1], ['/v1/actions/plugin-enabled', { slug:'ok', enabled:false }]);
    const c = await runOpenOrpheusAction({ action:'open-config', slug:'ok' }, { dataDir: root });
    assert.equal(c.ok, true);
    assert.deepEqual(calls[2], ['/v1/actions/open-config', { slug:'ok' }]);
    const rs = await runOpenOrpheusAction({ action:'restart' }, { dataDir: root });
    assert.equal(rs.ok, true);
    assert.deepEqual(calls[3], ['/v1/actions/restart', {}]);
    const uc = await runOpenOrpheusAction({ action:'uninstall-plugin', slug:'ok' }, { dataDir: root });
    assert.equal(uc.ok, true);
    assert.deepEqual(calls[4], ['/v1/actions/uninstall-plugin', { slug:'ok', keepData:false }]);
    const ck = await runOpenOrpheusAction({ action:'cleanup-storage-keys', slug:'ok', keys:['a','b'] }, { dataDir: root });
    assert.equal(ck.ok, true);
    assert.deepEqual(calls[5], ['/v1/actions/cleanup-storage-keys', { slug:'ok', keys:['a','b'] }]);
    const sc = await runOpenOrpheusAction({ action:'set-plugin-config', slug:'hello-v2', config:{ message:'x' } }, { dataDir: root });
    assert.equal(sc.ok, true);
    assert.deepEqual(calls[6], ['/v1/actions/plugin-config', { slug:'hello-v2', config:{ message:'x' } }]);
    const ls = await runOpenOrpheusAction({ action:'list-plugin-secrets', slug:'hello-v2' }, { dataDir: root });
    assert.equal(ls.ok, true);
    assert.deepEqual(calls[7], ['/v1/actions/plugin-secrets', { slug:'hello-v2', op:'list' }]);
    const ss = await runOpenOrpheusAction({ action:'set-plugin-secret', slug:'hello-v2', name:'token', value:'abc' }, { dataDir: root });
    assert.equal(ss.ok, true);
    assert.deepEqual(calls[8], ['/v1/actions/plugin-secrets', { slug:'hello-v2', op:'set', name:'token', value:'abc' }]);
    const sr = await runOpenOrpheusAction({ action:'remove-plugin-secret', slug:'hello-v2', name:'token' }, { dataDir: root });
    assert.equal(sr.ok, true);
    assert.deepEqual(calls[9], ['/v1/actions/plugin-secrets', { slug:'hello-v2', op:'remove', name:'token' }]);

    await assert.rejects(() => runOpenOrpheusAction({ action:'set-plugin-enabled', slug:'bad slug', enabled:true }, { dataDir: root }), /slug 无效/);
    await assert.rejects(() => runOpenOrpheusAction({ action:'open-config', slug:'bad slug' }, { dataDir: root }), /slug 无效/);
    await assert.rejects(() => runOpenOrpheusAction({ action:'set-plugin-config', slug:'bad slug', config:{} }, { dataDir: root }), /slug 无效/);
    await assert.rejects(() => runOpenOrpheusAction({ action:'set-plugin-config', slug:'ok', config:[] }, { dataDir: root }), /config 必须是对象/);
    await assert.rejects(() => runOpenOrpheusAction({ action:'set-plugin-secret', slug:'hello-v2', name:'' , value:'x' }, { dataDir: root }), /密钥名无效/);
    await assert.rejects(() => runOpenOrpheusAction({ action:'market-install' }, { dataDir: root }), /不支持的 Open Orpheus 操作/);
  } finally { await new Promise((r) => control.close(r)); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: missing or dead control falls back to read-only capabilities', async () => {
  const { root, p } = makeDataDir();
  try {
    let view = await getOpenOrpheusOverview({ dataDir: root });
    assert.equal(view.available, true);
    assert.equal(view.control.available, false);
    assert.equal(view.control.reason, 'no-control-file');
    assert.equal(view.host.capabilities.reload, false);
    assert.equal(view.host.capabilities.pluginToggle, false);
    assert.equal(view.host.capabilities.pluginConfig, false);
    assert.equal(view.host.capabilities.restart, false);
    assert.equal(view.host.capabilities.pluginUninstall, false);
    assert.equal(view.host.capabilities.pluginStorageCleanup, false);
    await assert.rejects(() => runOpenOrpheusAction({ action:'reload' }, { dataDir: root }), /控制通道尚未启动/);

    writeFileSync(join(p.adapterDir, 'control.json'), JSON.stringify({ schemaVersion:1, service:'extrancm-openorpheus-control', port: 1, token:'x', startedAt:'2026-12-19T00:00:00.000Z' }));
    view = await getOpenOrpheusOverview({ dataDir: root });
    assert.equal(view.available, true);
    assert.equal(view.control.available, false);
    assert.equal(view.host.capabilities.reload, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('host server: POST /api/open-orpheus/action forwards the action body to the provider', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-action-route-'));
  const token = 'test-token';
  const seen = [];
  const host = await startHost({ token, uiDir: root, localDir: root, runOpenOrpheusAction: async (body) => { seen.push(body); return { ok: true, echo: body }; } });
  try {
    const url = 'http://127.0.0.1:' + host.port + '/api/open-orpheus/action';
    const denied = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'reload' }) });
    assert.equal(denied.status, 401);
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-extrancm-token': token }, body: JSON.stringify({ action: 'set-plugin-enabled', slug: 'ok', enabled: false }) }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(r.result, { ok: true, echo: { action: 'set-plugin-enabled', slug: 'ok', enabled: false } });
    assert.deepEqual(seen, [{ action: 'set-plugin-enabled', slug: 'ok', enabled: false }]);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: builds an ExtraNCM-compatible manager snapshot from v1 data', () => {
  const { root } = makeDataDir();
  const o = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
  const snap = buildOpenOrpheusManagerSnapshot(o);
  assert.equal(snap.ok, true);
  assert.equal(snap.context.hostMode, 'open-orpheus');
  assert.equal(snap.context.hostName, 'Open Orpheus');
  assert.equal(snap.context.attached, false);
  assert.equal(snap.context.clientPathConfigured, true);
  assert.equal(snap.context.pluginsDir, o.paths.userPluginsDir);
  assert.equal(snap.context.openOrpheus.available, true);
  assert.equal(snap.context.openOrpheus.environment.hostVersion, '0.22.3');
  assert.equal(snap.context.openOrpheus.paths.userPluginsDir, o.paths.userPluginsDir);
  assert.ok(Array.isArray(snap.context.openOrpheus.logTail));
  assert.ok(snap.context.openOrpheus.control && typeof snap.context.openOrpheus.control === 'object');
  assert.equal(snap.plugins.plugins.length, 2);
  const ok = snap.plugins.plugins.find((p) => p.slug === 'ok');
  assert.equal(ok.ok, true);
  assert.equal(ok.author, 'OK Author');
  assert.equal(ok.type, 'theme');
  assert.deepEqual(ok.slots, ['theme']);
  assert.equal(ok.hasConfigPage, true);
  assert.equal(snap.plugins.plugins.find((p) => p.slug === 'bad').hasConfigPage, false);
  assert.equal(ok.description, 'Theme for tests');
  assert.equal(ok.authorLink, 'https://example.test/a');
  assert.equal(ok.repository, 'https://example.test/repo');
  assert.equal(ok.entry, 'main.js');
  assert.equal(ok.file, join(root, 'extrancm-openorheus', 'plugins', 'ok-1.0.0.plugin'));
  assert.ok(ok.fileSize > 0);
  assert.equal(ok.requireRestart, true);
  assert.equal(ok.betterNcmVersion, '>=1.3.4');
  assert.equal(ok.ncmVersionReq, '>=3.1.41');
  assert.equal(ok.hijackCount, 2);
  assert.deepEqual(ok.hijackRanges, ['>= 2.0.0', '>= 3.0.0']);
  assert.deepEqual(o.plugins[0].incompatibleWith, ['bad', 'missing', 'legacy']);
  assert.deepEqual(ok.incompatibleWith, ['bad', 'missing', 'legacy']);
  assert.deepEqual(o.hijack.applied, ['ok::rule-a']);
  assert.deepEqual(o.hijack.selected, ['ok::rule-a', 'ok::rule-b']);
  assert.equal(ok.nativePlugin, false);
  // Without a live control channel, old alpha-results are history only: the manager snapshot must
  // not claim plugins are loaded or turn every unloaded plugin into a load error.
  assert.equal(snap.context.attached, false);
  assert.deepEqual(snap.plugins.runtime.loaded, []);
  assert.deepEqual(snap.plugins.runtime.statuses, {});
  assert.equal(snap.plugins.plugins.find((p) => p.slug === 'ok').loaded, false);
  assert.equal(snap.hijacks.applied.length, 0);

  const activeOverview = Object.assign({}, o, {
    generatedAt: new Date(3000).toISOString(),
    control: { available: true, startedAt: '2026-12-19T00:00:07.000Z', state: { active: true, injected: true, tickCount: 7 } },
  });
  const activeSnap = buildOpenOrpheusManagerSnapshot(activeOverview);
  assert.equal(activeSnap.context.attached, true);
  assert.equal(activeSnap.context.bootId, snap.context.bootId);
  assert.equal(activeSnap.context.bootId, 'open-orpheus:' + o.injection.at);
  assert.deepEqual(activeSnap.plugins.runtime.loaded, ['ok']);
  assert.deepEqual(activeSnap.hijacks.applied, ['ok::rule-a']);
  assert.equal(activeSnap.hijacks.errors.length, 0);
  assert.deepEqual(activeSnap.hijacks.selected, ['ok::rule-a', 'ok::rule-b']);
  assert.equal(activeSnap.plugins.plugins.find((p) => p.slug === 'ok').hijackRestartRequired, false);
  const pendingHijackSnap = buildOpenOrpheusManagerSnapshot(Object.assign({}, activeOverview, { hijack: Object.assign({}, activeOverview.hijack, { selected: [] }) }));
  assert.equal(pendingHijackSnap.plugins.plugins.find((p) => p.slug === 'ok').hijackRestartRequired, true);
  assert.equal(activeSnap.plugins.plugins.find((p) => p.slug === 'ok').hijackCount, 2);
  assert.equal(activeSnap.plugins.runtime.statuses.ok, undefined);
  assert.ok(activeSnap.plugins.runtime.statuses.bad);
  assert.equal(activeSnap.plugins.runtime.statuses.bad.state, 'error');
  assert.ok(snap.revision.startsWith('oo:'));
  assert.ok(snap.context.eventLoop.at > 0);
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus snapshot: deactivated adapter does not get rejected as a seen host session', () => {
  const { root } = makeDataDir();
  try {
    const base = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
    const withState = (generatedAt, control) => buildOpenOrpheusManagerSnapshot(Object.assign({}, base, { generatedAt, control }));
    const active1 = withState(new Date(3000).toISOString(), { available: true, startedAt: '2026-12-19T00:00:07.000Z', state: { active: true, injected: true, tickCount: 7 } });
    const detached1 = withState(new Date(4000).toISOString(), { available: false, startedAt: null, state: null });
    const active2 = withState(new Date(5000).toISOString(), { available: true, startedAt: '2026-12-19T00:00:07.000Z', state: { active: true, injected: true, tickCount: 8 } });
    const detached2 = withState(new Date(6000).toISOString(), { available: false, startedAt: null, state: null });
    assert.equal(detached1.context.attached, false);
    assert.deepEqual(detached1.plugins.runtime.loaded, []);
    // Same session id across the active/detached transition (latest injection), so the gate does
    // not treat a later disconnect as an old seen bootId and reject it.
    assert.equal(detached2.context.bootId, active2.context.bootId);
    const gate = createSnapshotGate();
    for (const snap of [active1, detached1, active2, detached2]) {
      const normalized = normalizeSnapshot(snap);
      assert.ok(normalized);
      assert.equal(gate.shouldApply(normalized), true);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('host server: GET /api/open-orpheus/snapshot uses the injected snapshot provider and token auth', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-snap-route-'));
  const token = 'test-token';
  const host = await startHost({ token, uiDir: root, localDir: root, getOpenOrpheusSnapshot: async () => ({ ok: true, context: { hostMode: 'open-orpheus' }, plugins: { plugins: [], runtime: { loaded: [], statuses: {} } }, hijacks: { applied: [], errors: [] }, marker: 7 }) });
  try {
    const url = 'http://127.0.0.1:' + host.port + '/api/open-orpheus/snapshot';
    const denied = await fetch(url);
    assert.equal(denied.status, 401);
    const j = await fetch(url, { headers: { 'x-extrancm-token': token } }).then((r) => r.json());
    assert.equal(j.ok, true);
    assert.equal(j.context.hostMode, 'open-orpheus');
    assert.equal(j.marker, 7);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus folder resolver only returns the allowlisted client directories', () => {
  const root = 'C:/Users/test/AppData/Roaming/open-orpheus';
  const paths = openOrpheusPaths({ dataDir: root });
  assert.equal(resolveOpenOrpheusFolder('plugins', { dataDir: root }), paths.userPluginsDir);
  assert.equal(resolveOpenOrpheusFolder('data', { dataDir: root }), paths.dataDir);
  assert.equal(resolveOpenOrpheusFolder('adapter', { dataDir: root }), paths.adapterDir);
  assert.equal(resolveOpenOrpheusFolder('logs', { dataDir: root }), paths.adapterDir);
  assert.equal(resolveOpenOrpheusFolder('manager', { dataDir: root }), null);
  assert.equal(resolveOpenOrpheusFolder('../plugins', { dataDir: root }), null);
  assert.equal(resolveOpenOrpheusFolder('', { dataDir: root }), null);
});

function testV1PluginZip(manifest, extra) {
  return Buffer.from(zipSync(Object.assign({ 'manifest.json': strToU8(JSON.stringify(manifest)) }, extra || { 'main.js': strToU8('') })));
}

test('open orpheus provider: validates, installs (including replace) and uninstalls local v1 .plugin files', async () => {
  const { root } = makeDataDir();
  const dir = openOrpheusPaths({ dataDir: root }).userPluginsDir;
  const buf = testV1PluginZip({ manifest_version: 1, name: 'Local Test', slug: 'local-test', version: '1.2.3', author: 'Tester', description: 'local plugin', type: 'extension', incompatibleWith: ['some-plugin'], incompatible: ['legacy-plugin'] });
  const info = inspectOpenOrpheusPluginBuffer(buf, 'Local-Test-1.2.3.plugin', { dataDir: root });
  assert.equal(info.name, 'Local Test');
  assert.equal(info.slug, 'local-test');
  assert.equal(info.version, '1.2.3');
  assert.equal(info.author, 'Tester');
  assert.equal(info.description, 'local plugin');
  assert.deepEqual(info.incompatibleWith, ['some-plugin', 'legacy-plugin']);
  assert.equal(info.manifestVersion, 1);
  assert.equal(info.file, 'Local-Test-1.2.3.plugin');
  assert.ok(info.fileSize > 0);
  assert.equal(info.existing, null);
  const installed = installOpenOrpheusPluginBuffer(buf, 'Local-Test-1.2.3.plugin', { dataDir: root });
  assert.equal(installed.ok, true);
  assert.equal(installed.slug, 'local-test');
  assert.equal(installed.filePath, join(dir, 'Local-Test-1.2.3.plugin'));
  assert.ok(existsSync(installed.filePath));
  const second = inspectOpenOrpheusPluginBuffer(buf, 'Local-Test-1.2.3.plugin', { dataDir: root });
  assert.equal(second.existing.file, 'Local-Test-1.2.3.plugin');
  const buf2 = testV1PluginZip({ manifest_version: 1, name: 'Local Test', slug: 'local-test', version: '1.2.4' });
  const replaced = installOpenOrpheusPluginBuffer(buf2, 'Local-Test-1.2.4.plugin', { dataDir: root });
  assert.ok(replaced.removed.includes('Local-Test-1.2.3.plugin'));
  assert.equal(existsSync(join(dir, 'Local-Test-1.2.3.plugin')), false);
  assert.ok(existsSync(join(dir, 'Local-Test-1.2.4.plugin')));
  const uninstalled = await uninstallOpenOrpheusPlugin('local-test', { dataDir: root, keepBackup: true });
  assert.deepEqual(uninstalled.removed, ['Local-Test-1.2.4.plugin']);
  assert.equal(existsSync(join(dir, 'Local-Test-1.2.4.plugin')), false);
  assert.equal(uninstalled.backedUp.length, 1);
  assert.equal(uninstalled.backedUp[0], join(root, 'extrancm-openorheus', '_uninstalled', 'Local-Test-1.2.4.plugin'));
  assert.ok(existsSync(uninstalled.backedUp[0]));
  await assert.rejects(() => uninstallOpenOrpheusPlugin('local-test', { dataDir: root }), /未找到已安装的插件/);
  assert.throws(() => inspectOpenOrpheusPluginBuffer(buf, '../escape.plugin', { dataDir: root }), /路径分隔符/);
  assert.throws(() => inspectOpenOrpheusPluginBuffer(testV1PluginZip({ manifest_version: 2, name: 'Bad', slug: 'bad2', version: '1.0.0' }), 'bad2.plugin', { dataDir: root }), /v2 manifest 无效/);
  assert.throws(() => inspectOpenOrpheusPluginBuffer(testV1PluginZip({ manifest_version: 3, name: 'Bad', slug: 'bad3', version: '1.0.0' }), 'bad3.plugin', { dataDir: root }), /仅支持 manifest_version: 1 或 2/);
  assert.throws(() => inspectOpenOrpheusPluginBuffer(Buffer.from('not a zip'), 'bad3.plugin', { dataDir: root }), /插件包无效/);
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: validates and installs local v2 .plugin files with v2 slots/permissions', () => {
  const { root } = makeDataDir();
  const dir = openOrpheusPaths({ dataDir: root }).userPluginsDir;
  const manifest = { manifest_version: 2, api_version: '2.0', name: 'V2 Theme Local', slug: 'v2-theme-local', version: '2.0.0', author: 'V2', description: 'v2 local', type: 'theme', slots: ['theme'], permissions: [], injects: { Main: [{ file: 'main.js' }] }, engines: { extrancm: '>=1.0.0', api: '>=2.0' } };
  const buf = testV1PluginZip(manifest);
  const info = inspectOpenOrpheusPluginBuffer(buf, 'V2-Theme-2.0.0.plugin', { dataDir: root });
  assert.equal(info.name, 'V2 Theme Local');
  assert.equal(info.slug, 'v2-theme-local');
  assert.equal(info.version, '2.0.0');
  assert.equal(info.manifestVersion, 2);
  assert.equal(info.apiVersion, 2);
  assert.equal(info.type, 'theme');
  assert.deepEqual(info.slots, ['theme']);
  assert.deepEqual(info.permissions, []);
  const installed = installOpenOrpheusPluginBuffer(buf, 'V2-Theme-2.0.0.plugin', { dataDir: root });
  assert.equal(installed.ok, true);
  assert.ok(existsSync(join(dir, 'V2-Theme-2.0.0.plugin')));
  const bad = testV1PluginZip({ ...manifest, permissions: ['unknown'] });
  assert.throws(() => inspectOpenOrpheusPluginBuffer(bad, 'bad-v2.plugin', { dataDir: root }), /v2 manifest 无效:.*未知权限/);
  rmSync(root, { recursive: true, force: true });
});

test('host server: Open Orpheus plugin inspect/install/uninstall routes are token protected and call providers', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-plugin-routes-'));
  const token = 'test-token';
  const calls = [];
  const host = await startHost({ token, uiDir: root, localDir: root,
    inspectOpenOrpheusPlugin: (buf, fileName) => { calls.push(['inspect', buf.length, fileName]); return { ok: true, slug: 'x' }; },
    installOpenOrpheusPlugin: (buf, fileName) => { calls.push(['install', buf.length, fileName]); return { ok: true, slug: 'x' }; },
    uninstallOpenOrpheusPlugin: (slug) => { calls.push(['uninstall', slug]); return { ok: true, slug, removed: [] }; },
  });
  try {
    const base = 'http://127.0.0.1:' + host.port;
    const denied = await fetch(base + '/api/open-orpheus/plugins/uninstall', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: 'x' }) });
    assert.equal(denied.status, 401);
    const auth = { 'x-extrancm-token': token };
    const insp = await fetch(base + '/api/open-orpheus/plugins/inspect-local-binary?filename=a.plugin', { method: 'POST', headers: auth, body: Buffer.from('abc') }).then((r) => r.json());
    assert.equal(insp.ok, true);
    assert.equal(insp.result.slug, 'x');
    const inst = await fetch(base + '/api/open-orpheus/plugins/install-local-binary?filename=a.plugin', { method: 'POST', headers: auth, body: Buffer.from('abcd') }).then((r) => r.json());
    assert.equal(inst.ok, true);
    const un = await fetch(base + '/api/open-orpheus/plugins/uninstall', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, auth), body: JSON.stringify({ slug: 'x' }) }).then((r) => r.json());
    assert.equal(un.ok, true);
    assert.equal(un.result.slug, 'x');
    assert.deepEqual(calls.map((x) => x[0]), ['inspect', 'install', 'uninstall']);
    assert.equal(calls[0][1], 3);
    assert.equal(calls[1][1], 4);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: uninstall runs adapter cleanup first and removes matching unpacked dirs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-uninstall-cleanup-'));
  const p = openOrpheusPaths({ dataDir: root });
  mkdirSync(p.adapterDir, { recursive: true });
  mkdirSync(p.unpackedDir, { recursive: true });
  mkdirSync(join(p.unpackedDir, '03-cleanup-me'), { recursive: true });
  writeFileSync(join(p.unpackedDir, '03-cleanup-me', 'main.js'), 'x');
  mkdirSync(join(p.unpackedDir, '04-keep-other'), { recursive: true });
  const buf = testV1PluginZip({ manifest_version: 1, name: 'Uninstall Me', slug: 'cleanup-me', version: '1.0.0' });
  installOpenOrpheusPluginBuffer(buf, 'cleanup-me-1.0.0.plugin', { dataDir: root });
  const calls = [];
  const control = await listenControl((req, res) => {
    if (req.headers['x-open-orpheus-control'] !== 'tok') { res.writeHead(401, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'unauthorized' })); return; }
    if (req.url === '/v1/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, capabilities: { pluginUninstall: true } })); return; }
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
      calls.push([req.url, JSON.parse(body || '{}')]);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, action: 'uninstall-plugin', slug: 'cleanup-me', result: { ok: true, uninstallHookCount: 2, uninstallHookResults: [{ ok: true }, { ok: true }], unloaded: true, removedKeys: ['storage.betterncm.cleanup-me'], residueKeys: [] } }));
    });
  });
  try {
    writeFileSync(join(p.adapterDir, 'control.json'), JSON.stringify({ schemaVersion: 1, service: 'extrancm-openorpheus-control', port: control.address().port, token: 'tok', startedAt: '2026-12-19T00:00:00.000Z' }));
    const out = await uninstallOpenOrpheusPlugin('cleanup-me', { dataDir: root });
    assert.equal(out.ok, true);
    assert.equal(out.cleanup.ok, true, JSON.stringify(out.cleanup));
    assert.equal(out.cleanup.unloaded, true);
    assert.equal(out.cleanup.hooks, 2);
    assert.deepEqual(out.cleanup.removedKeys, ['storage.betterncm.cleanup-me']);
    assert.equal(out.dataCleaned, true);
    assert.equal(out.runtimeCleanup, true);
    assert.equal(out.fileAction, 'deleted');
    assert.deepEqual(out.storageResidue, { ok: true, keys: [], baselineKnown: false });
    assert.deepEqual(calls, [['/v1/actions/uninstall-plugin', { slug: 'cleanup-me', keepData: false }]]);
    assert.deepEqual(out.unpackedRemoved, ['03-cleanup-me']);
    assert.equal(existsSync(join(p.unpackedDir, '04-keep-other')), true);
    assert.equal(existsSync(join(p.userPluginsDir, 'cleanup-me-1.0.0.plugin')), false);
  } finally { await new Promise((r) => control.close(r)); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: keepData skips OO uninstall hooks/storage cleanup and reports kept data', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-keepdata-'));
  const p = openOrpheusPaths({ dataDir: root });
  mkdirSync(p.adapterDir, { recursive: true });
  const buf = testV1PluginZip({ manifest_version: 1, name: 'Keep Me', slug: 'keep-me', version: '1.0.0' });
  installOpenOrpheusPluginBuffer(buf, 'keep-me-1.0.0.plugin', { dataDir: root });
  let seen = null;
  const control = await listenControl((req, res) => {
    if (req.headers['x-open-orpheus-control'] !== 'tok') { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{}'); return; }
    if (req.url === '/v1/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, capabilities: { pluginUninstall: true } })); return; }
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
      seen = JSON.parse(body || '{}');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, action: 'uninstall-plugin', slug: 'keep-me', result: { ok: true, uninstallHookCount: 0, uninstallHookResults: [], unloaded: true, removedKeys: [], residueKeys: ['cleanup-me.ignored'], baselineKnown: true } }));
    });
  });
  try {
    writeFileSync(join(p.adapterDir, 'control.json'), JSON.stringify({ schemaVersion: 1, service: 'extrancm-openorpheus-control', port: control.address().port, token: 'tok' }));
    const out = await uninstallOpenOrpheusPlugin('keep-me', { dataDir: root, keepData: true });
    assert.deepEqual(seen, { slug: 'keep-me', keepData: true });
    assert.equal(out.dataCleaned, false);
    assert.equal(out.runtimeCleanup, null);
    assert.equal(out.storageResidue, null);
    assert.deepEqual(out.cleanup.removedKeys, []);
    assert.deepEqual(out.cleanup.residueKeys, []);
    assert.equal(out.cleanup.ok, true);
    assert.equal(existsSync(join(p.userPluginsDir, 'keep-me-1.0.0.plugin')), false);
  } finally { await new Promise((r) => control.close(r)); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: OO uninstall rejects a plugin other installed plugins require', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-deps-'));
  const p = openOrpheusPaths({ dataDir: root });
  installOpenOrpheusPluginBuffer(testV1PluginZip({ manifest_version: 1, name: 'Guard Target', slug: 'guard-target', version: '1.0.0' }), 'guard-target-1.0.0.plugin', { dataDir: root });
  installOpenOrpheusPluginBuffer(testV1PluginZip({ manifest_version: 1, name: 'Guard User', slug: 'guard-user', version: '1.0.0', requirements: ['guard-target'] }), 'guard-user-1.0.0.plugin', { dataDir: root });
  try {
    await assert.rejects(() => uninstallOpenOrpheusPlugin('guard-target', { dataDir: root }), /该插件被依赖，无法直接卸载：guard-user/);
    assert.equal(existsSync(join(p.userPluginsDir, 'guard-target-1.0.0.plugin')), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: OO uninstall returns residue keys and pending cleanup removes them via control', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-residue-'));
  const p = openOrpheusPaths({ dataDir: root });
  mkdirSync(p.adapterDir, { recursive: true });
  installOpenOrpheusPluginBuffer(testV1PluginZip({ manifest_version: 1, name: 'Residue Me', slug: 'residue-me', version: '1.0.0' }), 'residue-me-1.0.0.plugin', { dataDir: root });
  const residue = ['residue-me.alpha', 'residue-me.beta'];
  const calls = [];
  const control = await listenControl((req, res) => {
    if (req.headers['x-open-orpheus-control'] !== 'tok') { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{}'); return; }
    if (req.url === '/v1/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, capabilities: { pluginUninstall: true, pluginStorageCleanup: true } })); return; }
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
      const parsed = JSON.parse(body || '{}'); calls.push([req.url, parsed]);
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.url === '/v1/actions/uninstall-plugin') res.end(JSON.stringify({ ok: true, action: 'uninstall-plugin', slug: 'residue-me', result: { ok: true, uninstallHookCount: 0, uninstallHookResults: [], unloaded: true, removedKeys: [], residueKeys: residue, baselineKnown: true } }));
      else res.end(JSON.stringify({ ok: true, action: 'cleanup-storage-keys', slug: 'residue-me', result: { ok: true, removed: parsed.keys, errors: [] } }));
    });
  });
  try {
    writeFileSync(join(p.adapterDir, 'control.json'), JSON.stringify({ schemaVersion: 1, service: 'extrancm-openorpheus-control', port: control.address().port, token: 'tok' }));
    const out = await uninstallOpenOrpheusPlugin('residue-me', { dataDir: root });
    assert.deepEqual(out.storageResidue, { ok: true, keys: residue, baselineKnown: true });
    assert.deepEqual(out.cleanup.residueKeys, residue);
    assert.equal(out.runtimeCleanup, true);
    const cleaned = await cleanupOpenOrpheusPluginStorage('residue-me', { dataDir: root });
    assert.equal(cleaned.ok, true);
    assert.deepEqual(cleaned.removed, residue);
    assert.deepEqual(calls[1], ['/v1/actions/cleanup-storage-keys', { slug: 'residue-me', keys: residue }]);
    const again = await cleanupOpenOrpheusPluginStorage('residue-me', { dataDir: root });
    assert.equal(again.ok, false);
    assert.match(again.error, /没有待清理的残留/);
  } finally { await new Promise((r) => control.close(r)); rmSync(root, { recursive: true, force: true }); }
});


test('open orpheus provider: merges alpha-results-v2 into overview and manager snapshot', () => {
  const { root, p } = makeDataDir();
  writeFileSync(p.resultsV2File, JSON.stringify({
    startedAt: 1500, clientVersion: '3.1.44.205670', pluginCount: 1, loadedPluginsAfter: ['hello-v2'], runtimeErrors: [],
    pluginResults: [{ slug: 'hello-v2', name: 'Hello V2', version: '1.0.0', apiVersion: 2, manifestVersion: 2, type: 'theme', slots: ['theme'], permissions: [], author: 'Example', description: 'v2 hello', configSchema: { type: 'object', properties: { enabled: { type: 'boolean', default: true } } }, configPage: 'settings.html', configPageUrl: 'http://127.0.0.1:9/v1/assets/cap/settings.html', config: { enabled: true }, state: 'loaded', domAdded: 1 }],
  }));
  writeFileSync(join(p.userPluginsDir, 'Hello-V2-1.0.0.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify({ manifest_version: 2, api_version: '2.0', name: 'Hello V2', slug: 'hello-v2', version: '1.0.0', author: 'Example', description: 'v2 hello', type: 'theme', slots: ['theme'], permissions: [], injects: { Main: [{ file: 'main.js' }] } })), 'main.js': strToU8('module.exports = {};') })));
  const o = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
  assert.equal(o.injection.pluginCount, 3);
  assert.equal(o.injection.loadedCount, 2);
  assert.deepEqual(o.injection.loaded, ['ok', 'hello-v2']);
  assert.equal(o.injection.v2.loadedCount, 1);
  assert.equal(o.injection.v2.pluginCount, 1);
  assert.deepEqual(o.plugins.map((x) => x.slug), ['ok', 'bad', 'hello-v2']);
  const v2 = o.plugins.find((x) => x.slug === 'hello-v2');
  assert.equal(v2.apiVersion, 2);
  assert.equal(v2.manifestVersion, 2);
  assert.equal(v2.loaded, true);
  assert.equal(v2.author, 'Example');
  assert.equal(v2.description, 'v2 hello');
  assert.equal(v2.file, 'Hello-V2-1.0.0.plugin');
  assert.ok(v2.fileSize > 0);
  const snap = buildOpenOrpheusManagerSnapshot(Object.assign({}, o, { control: { available: true, state: { active: true, injected: true, tickCount: 1 } } }));
  const row = snap.plugins.plugins.find((x) => x.slug === 'hello-v2');
  assert.equal(row.apiVersion, 2);
  assert.equal(row.manifestVersion, 2);
  assert.equal(row.loaded, true);
  assert.equal(row.configSchema.properties.enabled.default, true);
  assert.deepEqual(row.config, { enabled: true });
  assert.equal(row.hasConfigPage, true);
  assert.equal(row.configPage, 'settings.html');
  assert.equal(row.configPageUrl, 'http://127.0.0.1:9/v1/assets/cap/settings.html');
  assert.equal(row.file, 'Hello-V2-1.0.0.plugin');
  assert.equal(row.fileSize, v2.fileSize);
  assert.deepEqual(row.slots, ['theme']);
  assert.equal(row.type, 'theme');
  assert.ok(snap.plugins.runtime.loaded.includes('hello-v2'));
  assert.equal(snap.plugins.runtime.statuses['hello-v2'], undefined);
  rmSync(root, { recursive: true, force: true });
});



test('open orpheus provider: a v2 theme disabled by conflict stays off while the v1 winner remains loaded', () => {
  const { root, p } = makeDataDir();
  writeFileSync(p.resultsV2File, JSON.stringify({
    startedAt: 1500, pluginCount: 1, loadedPluginsAfter: [], themesDisabled: [], runtimeErrors: [],
    pluginResults: [{ slug: 'new-theme', name: 'New Theme', version: '1.0.0', apiVersion: 2, manifestVersion: 2, type: 'theme', slots: ['theme'], state: 'disabled', conflictWinner: 'ok', themesDisabled: [] }],
  }));
  const o = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
  assert.ok(o.injection.loaded.includes('ok'));
  assert.equal(o.injection.loaded.includes('new-theme'), false);
  assert.ok(o.injection.disabled.includes('new-theme'));
  assert.deepEqual(o.injection.v2.themesDisabled, []);
  const nv = o.plugins.find((x) => x.slug === 'new-theme');
  assert.equal(nv.loaded, false);
  assert.equal(nv.disabled, true);
  const snap = buildOpenOrpheusManagerSnapshot(Object.assign({}, o, { control: { available: true, state: { active: true, injected: true, tickCount: 1 } } }));
  const nrow = snap.plugins.plugins.find((x) => x.slug === 'new-theme');
  assert.equal(nrow.loaded, false);
  assert.equal(nrow.disabled, true);
  assert.ok(snap.plugins.runtime.loaded.includes('ok'));
  assert.ok(!snap.plugins.runtime.loaded.includes('new-theme'));
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: excludes v1 themes auto-disabled by a v2 theme', () => {
  const { root, p } = makeDataDir();
  writeFileSync(p.resultsV2File, JSON.stringify({
    startedAt: 1500, pluginCount: 1, loadedPluginsAfter: ['new-theme'], themesDisabled: ['ok'], runtimeErrors: [],
    pluginResults: [{ slug: 'new-theme', name: 'New Theme', version: '1.0.0', apiVersion: 2, manifestVersion: 2, type: 'theme', slots: ['theme'], state: 'loaded', themesDisabled: ['ok'] }],
  }));
  const o = readOpenOrpheusOverview({ dataDir: root, now: 2000 });
  assert.deepEqual(o.injection.loaded, ['new-theme']);
  assert.equal(o.injection.disabled.includes('ok'), true);
  assert.deepEqual(o.injection.v2.themesDisabled, ['ok']);
  assert.equal(o.injection.loadOrder.includes('ok'), false);
  assert.equal(o.injection.loadOrder.includes('new-theme'), true);
  const old = o.plugins.find((x) => x.slug === 'ok');
  assert.equal(old.loaded, false);
  assert.equal(old.disabled, true);
  const snap = buildOpenOrpheusManagerSnapshot(Object.assign({}, o, { control: { available: true, state: { active: true, injected: true, tickCount: 1 } } }));
  const row = snap.plugins.plugins.find((x) => x.slug === 'ok');
  assert.equal(row.loaded, false);
  assert.equal(row.disabled, true);
  assert.ok(snap.plugins.runtime.loaded.includes('new-theme'));
  assert.ok(!snap.plugins.runtime.loaded.includes('ok'));
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: nested zip executables mark overview, snapshot and install preview', () => {
  const { root, p } = makeDataDir();
  const exe = new Uint8Array([0x4d, 0x5a, 0x00, 0x00]);
  writeFileSync(join(p.userPluginsDir, 'sky-1.0.0.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'Sky', slug: 'sky', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'overlay.zip': zipSync({ 'overlay.exe': exe, 'web/index.html': strToU8('<html></html>') })
  })));
  writeFileSync(join(p.userPluginsDir, 'v2exe-1.0.0.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 2, api_version: '2.0', name: 'V2 Exe', slug: 'v2exe', version: '1.0.0', type: 'extension', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'bundle.zip': zipSync({ 'helper.exe': exe })
  })));
  writeFileSync(p.resultsFile, JSON.stringify({
    startedAt: 1000, clientVersion: '3.1.44.205670', pluginCount: 2, loadedPluginsAfter: ['ok', 'sky'], runtimeErrors: [],
    pluginResults: [{ slug: 'ok', name: 'OK Plugin', version: '1.0.0' }, { slug: 'sky', name: 'Sky', version: '1.0.0' }]
  }));
  writeFileSync(p.resultsV2File, JSON.stringify({
    startedAt: 1500, pluginCount: 1, loadedPluginsAfter: ['v2exe'], themesDisabled: [], runtimeErrors: [],
    pluginResults: [{ slug: 'v2exe', name: 'V2 Exe', version: '1.0.0', apiVersion: 2, manifestVersion: 2, type: 'extension', state: 'loaded' }]
  }));
  const o = readOpenOrpheusOverview({ dataDir: root, now: 3000 });
  const sky = o.plugins.find((x) => x.slug === 'sky');
  assert.equal(sky.hasExecutables, true);
  assert.deepEqual(sky.executables, ['overlay.zip!/overlay.exe']);
  const v2exe = o.plugins.find((x) => x.slug === 'v2exe');
  assert.equal(v2exe.hasExecutables, true);
  assert.deepEqual(v2exe.executables, ['bundle.zip!/helper.exe']);
  const ok = o.plugins.find((x) => x.slug === 'ok');
  assert.equal(ok.hasExecutables, false);
  assert.deepEqual(ok.executables, []);
  const snap = buildOpenOrpheusManagerSnapshot(Object.assign({}, o, { control: { available: true, state: { active: true, injected: true, tickCount: 1 } } }));
  const row = snap.plugins.plugins.find((x) => x.slug === 'sky');
  assert.equal(row.hasExecutables, true);
  assert.deepEqual(row.executables, ['overlay.zip!/overlay.exe']);
  assert.equal(snap.plugins.plugins.find((x) => x.slug === 'v2exe').hasExecutables, true);
  assert.equal(snap.plugins.plugins.find((x) => x.slug === 'ok').hasExecutables, false);

  const v1buf = testV1PluginZip({ manifest_version: 1, name: 'Local Nested', slug: 'local-nested', version: '1.0.0' }, {
    'main.js': strToU8(''),
    'overlay.zip': zipSync({ 'overlay.exe': exe })
  });
  const v1info = inspectOpenOrpheusPluginBuffer(v1buf, 'Local-Nested-1.0.0.plugin', { dataDir: root });
  assert.equal(v1info.hasExecutables, true);
  assert.deepEqual(v1info.executables, ['overlay.zip!/overlay.exe']);

  const v2buf = testV1PluginZip({ manifest_version: 2, api_version: '2.0', name: 'Nested V2', slug: 'nested-v2', version: '1.0.0', type: 'extension', injects: { Main: [{ file: 'main.js' }] }, permissions: [] }, {
    'main.js': strToU8(''),
    'bundle.zip': zipSync({ 'helper.exe': exe })
  });
  assert.throws(() => inspectOpenOrpheusPluginBuffer(v2buf, 'Nested-V2-1.0.0.plugin', { dataDir: root }), /未声明可执行文件/);
  assert.equal(existsSync(join(p.userPluginsDir, 'Nested-V2-1.0.0.plugin')), false);

  const sha = createHash('sha256').update(exe).digest('hex');
  const v2declared = testV1PluginZip({ manifest_version: 2, api_version: '2.0', name: 'V2 Declared', slug: 'v2-declared', version: '1.0.0', type: 'extension', injects: { Main: [{ file: 'main.js' }] }, permissions: ['process.spawn'], binaries: [{ id: 'helper', path: 'bin/helper.exe', sha256: sha, platform: 'win32-x64', purpose: 'test' }] }, {
    'main.js': strToU8(''),
    'bin/helper.exe': exe
  });
  const v2info = inspectOpenOrpheusPluginBuffer(v2declared, 'V2-Declared-1.0.0.plugin', { dataDir: root });
  assert.equal(v2info.hasExecutables, true);
  assert.deepEqual(v2info.executables, ['bin/helper.exe']);

  // 覆写为不含可执行文件的新包，验证 overview 的 mtime+size 扫描缓存会失效。
  writeFileSync(join(p.userPluginsDir, 'sky-1.0.0.plugin'), Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'Sky', slug: 'sky', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8('')
  })));
  const o2 = readOpenOrpheusOverview({ dataDir: root, now: 3100 });
  const sky2 = o2.plugins.find((x) => x.slug === 'sky');
  assert.equal(sky2.hasExecutables, false);
  assert.deepEqual(sky2.executables, []);
  rmSync(root, { recursive: true, force: true });
});

test('open orpheus provider: installed plugin files missing from injection results still appear in overview/list/market snapshot', () => {
  const { root, p } = makeDataDir();
  try {
    // 模拟 Open Orpheus 未运行（或刚安装尚未注入）：插件文件已在 plugins 目录，但 alpha-results 里没有它。
    writeFileSync(join(p.userPluginsDir, 'offline-v2-1.0.0.plugin'), testV1PluginZip({
      manifest_version: 2, api_version: '2.0', slug: 'offline-v2', name: 'Offline V2', version: '1.0.0', author: 'Tester',
      type: 'extension', permissions: ['files'], injects: { Main: [{ file: 'main.js' }] },
    }, { 'main.js': strToU8('') }));
    const o = readOpenOrpheusOverview({ dataDir: root, now: 3000 });
    const row = o.plugins.find((x) => x.slug === 'offline-v2');
    assert.ok(row, 'offline installed plugin must be in overview.plugins');
    assert.equal(row.installedOnly, true);
    assert.equal(row.loaded, false);
    assert.equal(row.manifestVersion, 2);
    assert.equal(row.version, '1.0.0');
    assert.deepEqual(row.permissions, ['files']);
    assert.equal(o.pluginFiles.includes('offline-v2-1.0.0.plugin'), true);
    const snap = buildOpenOrpheusManagerSnapshot(o);
    const snapRow = snap.plugins.plugins.find((x) => x.slug === 'offline-v2');
    assert.ok(snapRow, 'offline installed plugin must be listed in manager snapshot (plugins view + market installed state)');
    assert.equal(snapRow.loaded, false);
    assert.equal(snapRow.ooCompat.ok, true);
    assert.equal(snap.plugins.plugins.filter((x) => x.slug === 'ok').length, 1, 'existing result rows are not duplicated');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: offline rows also appear when injection results are missing', () => {
  const { root, p } = makeDataDir();
  try {
    rmSync(p.resultsFile, { force: true });
    writeFileSync(join(p.userPluginsDir, 'only-file-1.0.0.plugin'), testV1PluginZip({
      manifest_version: 2, api_version: '2.0', slug: 'only-file', name: 'Only File', version: '1.0.0', type: 'extension', permissions: [], injects: { Main: [{ file: 'main.js' }] },
    }, { 'main.js': strToU8('') }));
    const o = readOpenOrpheusOverview({ dataDir: root, now: 3000 });
    assert.equal(o.available, false);
    assert.equal(o.reason, 'adapter-results-missing');
    assert.ok(o.plugins.some((x) => x.slug === 'only-file'), 'installed file still listed without results');
    const snap = buildOpenOrpheusManagerSnapshot(o);
    assert.ok(snap.plugins.plugins.some((x) => x.slug === 'only-file'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus provider: v2 audio.fft plugin compat gate blocks old adapter and allows 0.2.5', () => {
  const { root, p } = makeDataDir();
  const audioManifest = { manifest_version: 2, api_version: '2.0', slug: 'audio-probe', name: 'Audio Probe', version: '1.0.0', type: 'extension', permissions: ['audio.fft'], injects: { Main: [{ file: 'main.js' }] }, engines: { extrancm: '>=1.1.45', api: '>=2.0' } };
  const buf = testV1PluginZip(audioManifest, { 'main.js': strToU8('') });
  try {
    writeFileSync(p.metadataFile, JSON.stringify({ id: OPEN_ORPHEUS_ADAPTER_ID, name: 'ExtraNCM OpenOrpheus', version: '0.2.3' }));
    const oldInfo = inspectOpenOrpheusPluginBuffer(buf, 'audio-probe-1.0.0.plugin', { dataDir: root });
    assert.equal(oldInfo.ooCompat.ok, false);
    assert.match(oldInfo.ooCompat.messages.join(';'), /audio\.fft.*0\.2\.5/);
    assert.match(oldInfo.ooCompat.messages.join(';'), /1\.1\.45.*0\.2\.3.*1\.1\.34/);
    assert.throws(() => installOpenOrpheusPluginBuffer(buf, 'audio-probe-1.0.0.plugin', { dataDir: root }), /兼容层不兼容.*audio\.fft/);
    assert.equal(existsSync(join(p.userPluginsDir, 'audio-probe-1.0.0.plugin')), false, 'incompatible plugin must not be written');
    // 已安装的同名插件（例如旧版本管理器装入）暴露兼容问题，供列表/详情提示
    writeFileSync(join(p.userPluginsDir, 'audio-probe-1.0.0.plugin'), buf);
    const oldOverview = readOpenOrpheusOverview({ dataDir: root });
    const oldSnap = buildOpenOrpheusManagerSnapshot(oldOverview);
    const oldRow = oldSnap.plugins.plugins.find((x) => x.slug === 'audio-probe');
    assert.ok(oldRow);
    assert.equal(oldRow.ooCompat.ok, false);
    assert.match(oldRow.ooCompat.messages.join(';'), /audio\.fft/);
    rmSync(join(p.userPluginsDir, 'audio-probe-1.0.0.plugin'), { force: true });
    writeFileSync(p.metadataFile, JSON.stringify({ id: OPEN_ORPHEUS_ADAPTER_ID, name: 'ExtraNCM OpenOrpheus', version: '0.2.5' }));
    const newInfo = inspectOpenOrpheusPluginBuffer(buf, 'audio-probe-1.0.0.plugin', { dataDir: root });
    assert.equal(newInfo.ooCompat.ok, true);
    const installed = installOpenOrpheusPluginBuffer(buf, 'audio-probe-1.0.0.plugin', { dataDir: root });
    assert.equal(installed.ok, true);
    assert.ok(existsSync(installed.filePath));
    const newOverview = readOpenOrpheusOverview({ dataDir: root });
    const newSnap = buildOpenOrpheusManagerSnapshot(newOverview);
    const newRow = newSnap.plugins.plugins.find((x) => x.slug === 'audio-probe');
    assert.equal(newRow.ooCompat.ok, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
