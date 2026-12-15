import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost } from '../src/host/server.mjs';

test('host server: v2 capability 票据和 v1 兼容通道', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-server-'));
  const token = 'test-token';
  const permissions = { 'cap-v2': ['files', 'market.sources', 'audio.fft', 'net.fetch', 'helper.overlay'] };
  const calls = [];
  const host = await startHost({
    token,
    localDir: root,
    uiDir: root,
    getHijackStatus: () => ({}),
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); if ((permissions[slug] || []).indexOf(perm) < 0) throw new Error('插件未声明权限: ' + perm); },
    resolveCapability: (ticket) => { if (ticket === 'ticket-ok') return { slug: 'cap-v2' }; throw new Error('无效的插件能力票据'); },
    pluginData: { run: (slug, op, body) => { calls.push(['data', slug, op, body.path]); return true; } },
    pluginMarketSource: (slug, body) => { calls.push(['market-source', slug, body.action]); return { source: { ownerSlug: slug } }; },
    audioFft: (action, params, ctx) => { calls.push(['audio-fft', action, params.bins, (ctx && ctx.slug) || '']); return { available: true, bins: [0, 0.5, 1] }; },
    netFetch: async (body) => { calls.push(['net', body.url]); return { ok: true }; },
    pickPluginFile: async (slug, body) => { calls.push(['pick', slug, body.accept]); return { path: 'imports/x.png', name: 'x.png', size: 3 }; },
    helperCall: async (method, params, ctx) => { calls.push(['helper', method, (ctx && ctx.slug) || '', !!(ctx && ctx.v2)]); return { ok: true, method: method }; },
    pluginFs: { readFileText: () => 'v1-file' },
    execAppCommand: async () => { calls.push(['exec']); return true; },
    setPluginConfig: (slug, config) => ({ slug, config }),
    getPlugins: () => ({ plugins: [], runtime: { loaded: [] } }),
    getContext: () => ({ ok: true }),
    getSnapshot: () => ({ ok: true, revision: 'rev-test', context: { ok: true }, plugins: { plugins: [], runtime: { loaded: [], statuses: {} } }, hijacks: { applied: [], errors: [] } }),
    getSafety: () => ({ safeMode: false }),
    getClientStatus: () => ({ running: false }),
    getHelperStatus: () => ({ available: false }),
    getMarketSources: () => ({ sources: [] }),
    fs: { configRead: () => null, configWrite: () => true },
    getDiagnostics: () => ({}),
    getLogsTail: async (lines) => ({ path: join(root, 'extrancm.log'), lines: ['one', 'two'].slice(-lines) }),
    getAppInfo: () => ({}),
    takeRuntimeActions: () => [],
    setPluginRuntimeStatus: () => true,
    recoverRuntime: () => ({ ok: true }),
    getPageReloadReason: () => ({ ok: true }),
    reloadPage: () => ({ reloaded: true }),
    openManager: () => ({ ok: true }),
    close: () => host.close()
  });
  const baseUrl = 'http://127.0.0.1:' + host.port;
  const headers = { 'content-type': 'application/json', 'x-extrancm-token': token, 'x-extrancm-capability': 'ticket-ok' };
  const post = (path, body, extraHeaders) => fetch(baseUrl + path, { method: 'POST', headers: Object.assign({}, headers, extraHeaders || {}), body: JSON.stringify(body || {}) }).then((r) => r.json());
  try {
    let r = await post('/api/plugin-data', { slug: 'cap-v2', op: 'readFileText', path: 'x' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['data', 'cap-v2', 'readFileText', 'x']);

    r = await post('/api/audio/fft', { slug: 'cap-v2', action: 'start', params: { bins: 64, fps: 20 } });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['audio-fft', 'start', 64, 'cap-v2']);

    r = await post('/api/plugin/market-sources', { slug: 'cap-v2', action: 'add', url: 'https://example.com/' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['market-source', 'cap-v2', 'add']);

    r = await post('/api/plugin/market-sources', { slug: 'other', action: 'add', url: 'https://example.com/' });
    assert.equal(r.ok, false);
    assert.match(r.error, /slug 不匹配/);

    r = await post('/api/net/fetch', { slug: 'cap-v2', url: 'https://example.com/' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['net', 'https://example.com/']);

    r = await post('/api/net/fetch', { slug: 'cap-v2', url: 'https://example.com/', savePath: '/tmp/x' });
    assert.equal(r.ok, false);
    assert.match(r.error, /savePath 不允许/);

    r = await post('/api/app/exec', { slug: 'cap-v2', command: 'whoami' });
    assert.equal(r.ok, false);
    assert.match(r.error, /v1 兼容 API/);

    r = await post('/api/plugin-data', { slug: 'other', op: 'readFileText', path: 'x' });
    assert.equal(r.ok, false);
    assert.match(r.error, /slug 不匹配/);

    r = await post('/api/plugin-data/pick-file', { slug: 'cap-v2', accept: ['image/*'], maxBytes: 1024 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['pick', 'cap-v2', ['image/*']]);
    assert.equal(r.result.path, 'imports/x.png');

    r = await post('/api/plugin-data/pick-file', { slug: 'other', accept: ['image/*'] });
    assert.equal(r.ok, false);
    assert.match(r.error, /slug 不匹配/);

    r = await post('/api/app/exec', { command: 'whoami' }, { 'x-extrancm-capability': '' });
    assert.equal(r.ok, true);

    r = await fetch(baseUrl + '/api/fs/readFileText', { method: 'POST', headers: Object.assign({}, headers, { 'x-extrancm-capability': '' }), body: JSON.stringify({ path: 'x' }) }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.result, 'v1-file');

    r = await post('/api/plugin-data', { slug: 'cap-v2', op: 'readFileText' }, { 'x-extrancm-capability': 'bad' });
    assert.equal(r.ok, false);
    assert.match(r.error, /票据/);

    // helper RPC：被识别的插件只能调用 overlay.*；v1 原始 token 通道保持兼容。
    r = await post('/api/helper/rpc', { slug: 'cap-v2', method: 'overlay.create', params: { text: 'hi' } });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['helper', 'overlay.create', 'cap-v2', true]);

    r = await post('/api/helper/rpc', { slug: 'cap-v2', method: 'app.captureScreen', params: {} });
    assert.equal(r.ok, false);
    assert.match(r.error, /helper\.overlay 只允许 overlay\.\*/);
    assert.ok(!calls.some((c) => c[0] === 'helper' && c[1] === 'app.captureScreen'), '被拒绝的 helper 方法不应触达 helper');

    r = await post('/api/helper/rpc', { method: 'app.captureScreen', params: {} }, { 'x-extrancm-capability': '' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['helper', 'app.captureScreen', '', false]);

    r = await post('/api/plugin-config', { slug: 'other', config: {} });
    assert.equal(r.ok, false);
    assert.match(r.error, /slug 不匹配/);
    r = await fetch(baseUrl + '/api/snapshot', { headers: { 'x-extrancm-token': token } }).then((x) => x.json());
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.revision, 'rev-test');

    r = await fetch(baseUrl + '/api/logs/tail?lines=2', { headers: { 'x-extrancm-token': token } }).then((x) => x.json());
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.result.lines, ['one', 'two']);
  } finally {
    host.close();
    rmSync(root, { recursive: true, force: true });
  }
});
