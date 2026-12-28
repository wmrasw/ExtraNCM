import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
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
    close: () => host.close(),
    shutdownHost: () => { calls.push(['shutdown']); }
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

    r = await post('/api/host/shutdown', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.stopping, true);
    await new Promise(function (resolve) { setTimeout(resolve, 80); });
    assert.deepEqual(calls[calls.length - 1], ['shutdown']);
  } finally {
    host.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('host server: readBody 拒绝不再崩 host，超限 413 且断连安全', async () => {
  const calls = [];
  const host = await startHost({
    token: 't',
    jsonBodyLimitBytes: 80,
    setSafeMode: (v) => { calls.push(['safe', v]); return { safeMode: v }; },
    setPluginDisabled: (slug, disabled) => { calls.push(['toggle', slug, disabled]); return { disabled: {} }; },
    pushRuntimeAction: (a) => { calls.push(['action', a]); return 1; }
  });
  const base = 'http://127.0.0.1:' + host.port;
  const headers = { 'content-type': 'application/json', 'x-extrancm-token': 't' };
  const post = (path, body) => fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
  try {
    const pad = 'x'.repeat(300);
    const cases = [
      ['/api/safety/mode', { safeMode: true, pad }],
      ['/api/plugins/toggle', { slug: 'demo', disabled: true, pad }],
      ['/api/runtime/config-page', { slug: 'demo', pad }]
    ];
    for (const [p, body] of cases) {
      const res = await post(p, body);
      assert.equal(res.status, 413, p + ' 应返回 413 而不是断连/崩溃');
      const j = await res.json();
      assert.equal(j.ok, false);
      assert.match(j.error, /请求体过大/);
    }
    assert.deepEqual(calls, [], '超限请求不应触达业务回调');
    // 413 之后 host 仍可正常服务
    let res = await post('/api/safety/mode', { safeMode: true });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
    assert.deepEqual(calls.pop(), ['safe', true]);

    // 客户端发半个 body 后断连：旧实现会抛出 unhandled rejection 杀掉 host。
    await new Promise((resolve) => {
      const sock = net.connect(host.port, '127.0.0.1', () => {
        sock.write('POST /api/safety/mode HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 1000\r\nx-extrancm-token: t\r\n\r\n{"safeMode":true');
        setTimeout(() => { sock.destroy(); resolve(); }, 60);
      });
      sock.on('error', () => {});
    });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal((await fetch(base + '/api/health')).status, 200, '断连后 host 仍存活');
    res = await post('/api/safety/mode', { safeMode: false });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
    assert.deepEqual(calls.pop(), ['safe', false]);
  } finally {
    host.close();
  }
});

test('host server: 路由内同步异常也有顶层兜底，不产生未处理 rejection', async () => {
  const host = await startHost({
    token: 't',
    setPluginDisabled: () => { throw new Error('disk full'); }
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    const res = await fetch(base + '/api/plugins/toggle', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-extrancm-token': 't' },
      body: JSON.stringify({ slug: 'demo', disabled: true })
    });
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, false);
    assert.match(j.error, /disk full/);
    assert.equal((await fetch(base + '/api/health')).status, 200);
  } finally {
    host.close();
  }
});

test('host server: secrets 命名空间 + result 包络（v2 capability 与 v1 无 slug 兼容）', async () => {
  const store = new Map([
    ['plugin.cap-v2.token', 'SELF'],
    ['plugin.victim.token', 'VICTIM'],
    ['legacy.key', 'L']
  ]);
  const calls = [];
  const host = await startHost({
    token: 't',
    resolveCapability: (ticket) => (ticket === 'ticket-ok' ? { slug: 'cap-v2' } : null),
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); },
    getSecret: (k) => { calls.push(['get', k]); return store.has(k) ? store.get(k) : null; },
    setSecret: (k, v) => { calls.push(['set', k]); store.set(k, v); return true; },
    removeSecret: (k) => { calls.push(['remove', k]); return store.delete(k); },
    listSecrets: (p) => { calls.push(['list', p]); return Array.from(store.keys()).filter((k) => k.indexOf(p) === 0); }
  });
  const base = 'http://127.0.0.1:' + host.port;
  const capHeaders = { 'content-type': 'application/json', 'x-extrancm-token': 't', 'x-extrancm-capability': 'ticket-ok' };
  const v1Headers = { 'content-type': 'application/json', 'x-extrancm-token': 't' };
  const postJson = (path, body, headers) => fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) }).then(async (r) => Object.assign({ status: r.status }, await r.json()));
  const getJson = (path, headers) => fetch(base + path, { headers }).then(async (r) => Object.assign({ status: r.status }, await r.json()));
  try {
    let r = await postJson('/api/secrets/get', { slug: 'cap-v2', key: 'plugin.cap-v2.token' }, capHeaders);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.value, 'SELF');
    assert.equal(r.result.value, 'SELF', 'runtime 从 hostPost 的 result 解包后需拿到 value');

    r = await postJson('/api/secrets/get', { slug: 'cap-v2', key: 'plugin.victim.token' }, capHeaders);
    assert.equal(r.ok, false);
    assert.match(r.error, /命名空间/);
    assert.ok(!calls.some((c) => c[0] === 'get' && c[1] === 'plugin.victim.token'), '越界 key 不应触达 getSecret');

    r = await getJson('/api/secrets/list?slug=cap-v2&prefix=' + encodeURIComponent('plugin.victim.'), capHeaders);
    assert.equal(r.ok, false);
    assert.match(r.error, /命名空间/);

    r = await getJson('/api/secrets/list?slug=cap-v2&prefix=', capHeaders);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.keys, ['plugin.cap-v2.token'], '空 prefix 时自动收紧为自身命名空间');
    assert.deepEqual(r.result.keys, ['plugin.cap-v2.token']);

    r = await postJson('/api/secrets/set', { slug: 'cap-v2', key: 'plugin.cap-v2.token', value: 'NEW' }, capHeaders);
    assert.equal(r.ok, true);
    assert.equal(r.saved, true);
    assert.equal(r.result.ok, true);
    assert.equal(store.get('plugin.cap-v2.token'), 'NEW');

    r = await postJson('/api/secrets/set', { slug: 'cap-v2', key: 'plugin.victim.token', value: 'HACK' }, capHeaders);
    assert.equal(r.ok, false);
    assert.equal(store.get('plugin.victim.token'), 'VICTIM');

    r = await postJson('/api/secrets/remove', { slug: 'cap-v2', key: 'plugin.victim.token' }, capHeaders);
    assert.equal(r.ok, false);
    assert.ok(store.has('plugin.victim.token'));

    r = await postJson('/api/secrets/remove', { slug: 'cap-v2', key: 'plugin.cap-v2.token' }, capHeaders);
    assert.equal(r.ok, true);
    assert.equal(r.removed, true);
    assert.equal(r.result.ok, true);
    assert.ok(!store.has('plugin.cap-v2.token'));

    // 无 capability 但带 slug 的调用同样受命名空间约束（旧行为：body.slug 走 requirePermission）
    r = await postJson('/api/secrets/get', { slug: 'cap-v2', key: 'plugin.victim.token' }, v1Headers);
    assert.equal(r.ok, false);
    assert.match(r.error, /命名空间/);

    // v1 无 slug legacy 通道保持既有行为：key/prefix 任意，且也能拿到 result 包络
    r = await postJson('/api/secrets/get', { key: 'plugin.victim.token' }, v1Headers);
    assert.equal(r.ok, true);
    assert.equal(r.value, 'VICTIM');
    assert.equal(r.result.value, 'VICTIM');
    r = await postJson('/api/secrets/set', { key: 'legacy.key', value: 'NEWLEG' }, v1Headers);
    assert.equal(r.ok, true);
    assert.equal(r.result.ok, true);
    assert.equal(store.get('legacy.key'), 'NEWLEG');
    r = await postJson('/api/secrets/remove', { key: 'legacy.key' }, v1Headers);
    assert.equal(r.ok, true);
    assert.equal(r.result.ok, true);
    assert.ok(!store.has('legacy.key'));
    r = await getJson('/api/secrets/list?prefix=' + encodeURIComponent('plugin.victim.'), v1Headers);
    assert.equal(r.ok, true);
    assert.deepEqual(r.keys, ['plugin.victim.token']);
  } finally {
    host.close();
  }
});

test('e2e: 真实 runtime hostPost/hostPostCap 解包 secrets result 包络', async () => {
  const store = new Map([['plugin.cap-v2.token', 'SELF'], ['plugin.cap-v2.next', 'SECOND']]);
  const host = await startHost({
    token: 't',
    resolveCapability: (ticket) => (ticket === 'ticket-ok' ? { slug: 'cap-v2' } : null),
    requirePermission: () => {},
    getSecret: (k) => (store.has(k) ? store.get(k) : null),
    setSecret: (k, v) => { store.set(k, v); return true; },
    removeSecret: (k) => store.delete(k),
    listSecrets: (p) => Array.from(store.keys()).filter((k) => k.indexOf(p) === 0)
  });
  const base = 'http://127.0.0.1:' + host.port;
  try {
    globalThis.window = { __EXTRANCM_CONFIG__: { hostUrl: base, token: 't', bootId: 'e2e' }, loadedPlugins: {} };
    const core = await import('../src/page/runtime/core.js');
    // v1 betterncm.host.secrets.get 路径：hostPost 固定返回 j.result
    const v1 = await core.hostPost('/api/secrets/get', { key: 'plugin.cap-v2.token' });
    assert.deepEqual(v1, { value: 'SELF' });
    // v2 ctx.secrets.get 路径：hostPostCap 固定返回 j.result
    const v2 = await core.hostPostCap('/api/secrets/get', { slug: 'cap-v2', key: 'plugin.cap-v2.token' }, 'ticket-ok');
    assert.equal(v2 && v2.value, 'SELF');
    // set/remove：ctx.secrets 的 !!(r && r.ok) 必须为 true
    const set = await core.hostPostCap('/api/secrets/set', { slug: 'cap-v2', key: 'plugin.cap-v2.next', value: 'CHANGED' }, 'ticket-ok');
    assert.equal(set && set.ok, true);
    assert.equal(store.get('plugin.cap-v2.next'), 'CHANGED');
    const rem = await core.hostPostCap('/api/secrets/remove', { slug: 'cap-v2', key: 'plugin.cap-v2.next' }, 'ticket-ok');
    assert.equal(rem && rem.ok, true);
    assert.ok(!store.has('plugin.cap-v2.next'));
  } finally {
    delete globalThis.window;
    host.close();
  }
});
