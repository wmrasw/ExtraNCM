import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateLocalTargetUrl, assertLocalHost, createLocalNetProxy } from '../src/host/net.mjs';
import { startHost } from '../src/host/server.mjs';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

test('local.net: 只接受本机/局域网 HTTP(S) 目标，拒绝公网与非法协议', async () => {
  const allowed = ['http://127.0.0.1:11434/api/tags', 'http://192.168.1.10:8080/', 'http://10.0.0.5/', 'http://169.254.1.1/', 'https://[::1]:8443/', 'http://[::ffff:127.0.0.1]/', 'http://[fd00::1]/', 'http://localhost:1234/', 'http://nas.local:8080/'];
  for (const u of allowed) assert.equal(validateLocalTargetUrl(u).ok, true, u);
  for (const u of ['http://8.8.8.8/', 'https://[2606:4700:4700::1111]/', 'ftp://127.0.0.1/', 'http://user:pass@127.0.0.1/', 'not a url']) assert.equal(validateLocalTargetUrl(u).ok, false, u);
  assert.equal(await assertLocalHost('127.0.0.1'), undefined);
  await assert.rejects(() => assertLocalHost('8.8.8.8'), /not a local address/);
});

test('local.net: createLocalNetProxy 能访问本地 HTTP 服务并拒绝公网目标', async () => {
  const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, path: req.url })); });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  try {
    const localFetch = createLocalNetProxy({});
    const res = await localFetch({ url: 'http://127.0.0.1:' + port + '/api/tags', responseType: 'json' });
    assert.equal(res.ok, true);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, path: '/api/tags' });
    await assert.rejects(() => localFetch({ url: 'https://example.com/' }), /not a local address/);
  } finally { await new Promise((resolve) => srv.close(resolve)); }
});

test('local.net: host 路由要求 v2 capability 且声明 local.net；v1 token 不能访问', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-localnet-'));
  const token = 'test-token';
  const permissions = { ok: ['local.net'], no: ['net.fetch'] };
  const calls = [];
  let host;
  host = await startHost({
    token, localDir: root, uiDir: root,
    requirePermission: (slug, perm) => { calls.push(['perm', slug, perm]); if ((permissions[slug] || []).indexOf(perm) < 0) throw new Error('插件未声明权限: ' + perm); },
    resolveCapability: (ticket) => ticket === 'cap-ok' ? { slug: 'ok' } : ticket === 'cap-no' ? { slug: 'no' } : null,
    localNetFetch: async (body) => { calls.push(['local', body.url]); return { ok: true, status: 200 }; },
    netFetch: async () => ({ ok: true }),
    close: () => host.close()
  });
  const baseUrl = 'http://127.0.0.1:' + host.port;
  const post = (body, cap) => fetch(baseUrl + '/api/local/fetch', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', 'x-extrancm-token': token }, cap ? { 'x-extrancm-capability': cap } : {}), body: JSON.stringify(body) }).then((r) => r.json());
  try {
    let r = await post({ slug: 'ok', url: 'http://127.0.0.1:11434/api/tags' }, 'cap-ok');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(calls.pop(), ['local', 'http://127.0.0.1:11434/api/tags']);
    r = await post({ slug: 'no', url: 'http://127.0.0.1:11434/api/tags' }, 'cap-no');
    assert.equal(r.ok, false); assert.match(r.error, /未声明权限.*local\.net/);
    r = await post({ slug: 'ok', url: 'http://127.0.0.1:11434/api/tags' });
    assert.equal(r.ok, false); assert.match(r.error, /v2 插件能力票据/);
    r = await post({ slug: 'ok', url: 'http://127.0.0.1:11434/api/tags', savePath: '/tmp/x' }, 'cap-ok');
    assert.equal(r.ok, false); assert.match(r.error, /savePath 不允许/);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});

test('local.net: manifest/validator/runtime/UI/types 接线', () => {
  const result = validateV2Manifest({ manifest_version: 2, slug: 'local-demo', version: '1.0.0', api_version: '2.0', entry: { main: 'main.js' }, permissions: ['local.net'] }, () => true);
  assert.deepEqual(result.errors || [], []);
  const runtime = readFileSync('src/page/runtime/plugins.js', 'utf8');
  assert.match(runtime, /ctx\.local = \{ fetch: function/);
  assert.match(runtime, /\/api\/local\/fetch/);
  assert.match(readFileSync('ui/src/App.jsx', 'utf8'), /'local\.net'/);
  assert.match(readFileSync('types/extrancm-plugin.d.ts', 'utf8'), /local: ExtraNCMHttp/);
});

test('local.net: 固定地址传输下的重定向 / 流式保存 / 大小与超时限制', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-localnet-io-'));
  const payload = Buffer.from('hello-extraNCM-'.repeat(1024));
  const sockets = new Set();
  const srv = http.createServer((req, res) => {
    if (req.url === '/redirect') { res.writeHead(302, { location: '/file' }); res.end('redirect'); return; }
    if (req.url === '/file') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(payload); return; }
    if (req.url === '/slow') { res.writeHead(200, { 'content-type': 'text/plain' }); res.write('slow'); return; }
    res.writeHead(404); res.end('no');
  });
  srv.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const localFetch = createLocalNetProxy({});
  try {
    const r = await localFetch({ url: base + '/redirect', responseType: 'json' });
    assert.equal(r.ok, true);
    assert.equal(r.status, 200);
    assert.match(r.text, /^hello-extraNCM-/);
    const out = join(root, 'download.bin');
    const saved = await localFetch({ url: base + '/file', allowSavePath: true, savePath: out, maxBytes: payload.length });
    assert.equal(saved.ok, true);
    assert.equal(saved.size, payload.length);
    assert.equal(saved.sha256, createHash('sha256').update(payload).digest('hex'));
    assert.deepEqual(readFileSync(out), payload);
    await assert.rejects(() => localFetch({ url: base + '/file', allowSavePath: true, savePath: join(root, 'too-big.bin'), maxBytes: payload.length - 1 }), /response too large/);
    assert.equal(existsSync(join(root, 'too-big.bin')), false);
    await assert.rejects(() => localFetch({ url: base + '/file', maxBytes: payload.length - 1 }), /response too large/);
    await assert.rejects(() => localFetch({ url: base + '/slow', timeoutMs: 250 }), /abort|socket hang up|ECONNRESET/i);
  } finally {
    for (const s of sockets) { try { s.destroy(); } catch (e) {} }
    await new Promise((resolve) => srv.close(resolve));
    rmSync(root, { recursive: true, force: true });
  }
});
