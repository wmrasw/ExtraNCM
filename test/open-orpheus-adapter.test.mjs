import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { openOrpheusPaths, OPEN_ORPHEUS_ADAPTER_ID } from '../src/host/open-orpheus-host.mjs';
import { inspectOpenOrpheusAdapterZip, installOpenOrpheusAdapterZip, uninstallOpenOrpheusAdapter, normalizeOpenOrpheusAdapterReleases, fetchLatestOpenOrpheusAdapterRelease, installOpenOrpheusAdapterRelease, createOpenOrpheusAdapterLatestCache, OPEN_ORPHEUS_ADAPTER_GITHUB_USER_AGENT } from '../src/host/open-orpheus-adapter.mjs';
import { startHost } from '../src/host/server.mjs';

function meta(version) {
  return { id: OPEN_ORPHEUS_ADAPTER_ID, name: 'ExtraNCM OpenOrpheus', version, description: 'compat layer', author: 'wmrasw', homepage: 'https://github.com/wmrasw/ExtraNCM-OpenOrpheus', realms: { main: 'main.mjs', preload: 'preload.cjs', 'plugin-manager': 'plugin-manager.cjs' }, configuration: 'configuration/index.mjs' };
}

function adapterZip(version, prefix = OPEN_ORPHEUS_ADAPTER_ID + '/') {
  return Buffer.from(zipSync({
    [prefix + 'metadata.json']: strToU8(JSON.stringify(meta(version))),
    [prefix + 'main.mjs']: strToU8('export function activate(){}\n'),
    [prefix + 'preload.cjs']: strToU8('module.exports = {};\n'),
    [prefix + 'plugin-manager.cjs']: strToU8('module.exports = {};\n'),
    [prefix + 'assets/configuration/index.mjs']: strToU8('export const ui = 1;\n'),
    [prefix + 'extra.txt']: strToU8('x'),
  }));
}

test('open orpheus adapter: inspect / install overwrite with preserved state / uninstall', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-adapter-'));
  const p = openOrpheusPaths({ dataDir: root });
  try {
    mkdirSync(p.adapterDir, { recursive: true });
    writeFileSync(join(p.adapterDir, 'metadata.json'), JSON.stringify(meta('0.1.0-alpha.4')));
    writeFileSync(join(p.adapterDir, 'old-only.mjs'), 'old');
    writeFileSync(join(p.adapterDir, 'alpha.log'), 'old log\n');
    writeFileSync(join(p.adapterDir, 'alpha-results.json'), '{}');
    writeFileSync(join(p.adapterDir, 'control.json'), '{"port":1}');
    const zip = adapterZip('0.1.0-alpha.5');
    const info = inspectOpenOrpheusAdapterZip(zip, 'extrancm-openorheus-0.1.0-alpha.5.zip', { dataDir: root });
    assert.equal(info.id, OPEN_ORPHEUS_ADAPTER_ID);
    assert.equal(info.version, '0.1.0-alpha.5');
    assert.equal(info.currentVersion, '0.1.0-alpha.4');
    assert.equal(info.isUpdate, true);
    assert.equal(info.fileCount, 6);
    const r = installOpenOrpheusAdapterZip(zip, 'extrancm-openorheus-0.1.0-alpha.5.zip', { dataDir: root });
    assert.equal(r.ok, true);
    assert.equal(r.previousVersion, '0.1.0-alpha.4');
    assert.equal(JSON.parse(readFileSync(join(p.adapterDir, 'metadata.json'), 'utf8')).version, '0.1.0-alpha.5');
    assert.equal(existsSync(join(p.adapterDir, 'old-only.mjs')), false);
    assert.equal(readFileSync(join(p.adapterDir, 'alpha.log'), 'utf8'), 'old log\n');
    assert.equal(existsSync(join(p.adapterDir, 'alpha-results.json')), true);
    assert.equal(existsSync(join(p.adapterDir, 'control.json')), true);
    mkdirSync(p.userPluginsDir, { recursive: true });
    writeFileSync(join(p.userPluginsDir, 'keep.plugin'), 'x');
    const un = uninstallOpenOrpheusAdapter({ dataDir: root });
    assert.equal(un.removed, true);
    assert.equal(existsSync(p.adapterDir), false);
    assert.equal(existsSync(join(p.userPluginsDir, 'keep.plugin')), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus adapter: rejects wrong-id, missing-file and non-zip packages', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-adapter-bad-'));
  try {
    assert.throws(() => inspectOpenOrpheusAdapterZip(Buffer.from('nope'), 'x.zip', { dataDir: root }), /插件包无效/);
    assert.throws(() => inspectOpenOrpheusAdapterZip(adapterZip('0.1.0-alpha.5'), 'x.txt', { dataDir: root }), /必须是 \.zip/);
    const wrong = Buffer.from(zipSync({ 'x/metadata.json': strToU8(JSON.stringify({ id: 'not-ours', version: '1.0.0' })) }));
    assert.throws(() => inspectOpenOrpheusAdapterZip(wrong, 'x.zip', { dataDir: root }), /不是 ExtraNCM OpenOrpheus/);
    const missing = Buffer.from(zipSync({ [OPEN_ORPHEUS_ADAPTER_ID + '/metadata.json']: strToU8(JSON.stringify(meta('0.1.0-alpha.5'))) }));
    assert.throws(() => inspectOpenOrpheusAdapterZip(missing, 'x.zip', { dataDir: root }), /缺少所需文件/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus adapter: release list normalization and verified release install', async () => {
  const zip = adapterZip('0.1.0-alpha.5');
  const sha = crypto.createHash('sha256').update(zip).digest('hex');
  const raw = [
    { tag_name: 'v0.1.0-alpha.4', name: 'alpha4', prerelease: true, draft: false, published_at: '2026-12-19T03:00:00Z', assets: [{ name: 'leftover.zip', browser_download_url: 'https://github.com/x/leftover.zip', size: 1, digest: 'sha256:' + 'a'.repeat(64) }] },
    { tag_name: 'v0.1.0-alpha.5', name: 'alpha5', prerelease: true, draft: false, published_at: '2026-12-19T05:00:00Z', body: 'release notes', assets: [{ name: 'extrancm-openorheus-0.1.0-alpha.5.zip', browser_download_url: 'https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/download/v0.1.0-alpha.5/extrancm-openorheus-0.1.0-alpha.5.zip', size: zip.length, digest: 'sha256:' + sha }] },
    { tag_name: 'v9.9.9', draft: true, assets: [] },
  ];
  const releases = normalizeOpenOrpheusAdapterReleases(raw);
  assert.deepEqual(releases.map((r) => r.tagName), ['v0.1.0-alpha.5', 'v0.1.0-alpha.4']);
  assert.equal(releases[0].zip.sha256, sha);
  const calls = [];
  const netFetch = async (req) => {
    calls.push(req.url);
    if (req.url.includes('alpha.5.zip')) return { ok: true, status: 200, bodyBase64: zip.toString('base64') };
    if (req.url.includes('/releases')) return { ok: true, status: 200, json: raw };
    throw new Error('unexpected url ' + req.url);
  };
  const latest = await fetchLatestOpenOrpheusAdapterRelease(netFetch);
  assert.equal(latest.tagName, 'v0.1.0-alpha.5');
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-adapter-release-'));
  try {
    const installed = await installOpenOrpheusAdapterRelease(netFetch, 'v0.1.0-alpha.5', { dataDir: root });
    assert.equal(installed.ok, true);
    assert.equal(installed.version, '0.1.0-alpha.5');
    assert.ok(calls.some((u) => u.endsWith('.zip')));
    assert.equal(JSON.parse(readFileSync(join(openOrpheusPaths({ dataDir: root }).adapterDir, 'metadata.json'), 'utf8')).version, '0.1.0-alpha.5');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('host server: adapter lifecycle routes are token protected and call the configured providers', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-adapter-routes-'));
  const token = 'test-token';
  const seen = [];
  const host = await startHost({ token, uiDir: root, localDir: root,
    getOpenOrpheusAdapterLatest: async () => ({ tagName: 'v0.1.0-alpha.5', version: '0.1.0-alpha.5' }),
    inspectOpenOrpheusAdapter: (buf, name) => { seen.push(['inspect', buf.length, name]); return { version: '0.1.0-alpha.5' }; },
    installOpenOrpheusAdapter: (buf, name) => { seen.push(['install', buf.length, name]); return { ok: true, version: '0.1.0-alpha.5' }; },
    installOpenOrpheusAdapterRelease: (tag) => { seen.push(['release', tag]); return { ok: true, version: '0.1.0-alpha.5' }; },
    uninstallOpenOrpheusAdapter: () => { seen.push(['uninstall']); return { ok: true, removed: true }; },
    openOpenOrpheusFolder: (kind) => { seen.push(['folder', kind]); return { path: '/x' }; },
  });
  try {
    const base = 'http://127.0.0.1:' + host.port;
    const auth = { 'x-extrancm-token': token };
    const denied = await fetch(base + '/api/open-orpheus/adapter/latest');
    assert.equal(denied.status, 401);
    let r = await fetch(base + '/api/open-orpheus/adapter/latest', { headers: auth }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.result.tagName, 'v0.1.0-alpha.5');
    r = await fetch(base + '/api/open-orpheus/adapter/inspect-local-binary?filename=a.zip', { method: 'POST', headers: auth, body: Buffer.from('abc') }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(seen[0], ['inspect', 3, 'a.zip']);
    r = await fetch(base + '/api/open-orpheus/adapter/install-local-binary?filename=a.zip', { method: 'POST', headers: auth, body: Buffer.from('abcd') }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(seen[1], ['install', 4, 'a.zip']);
    r = await fetch(base + '/api/open-orpheus/adapter/install-release', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, auth), body: JSON.stringify({ tagName: 'v0.1.0-alpha.5' }) }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(seen[2], ['release', 'v0.1.0-alpha.5']);
    r = await fetch(base + '/api/open-orpheus/adapter/uninstall', { method: 'POST', headers: auth }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(seen[3], ['uninstall']);
    r = await fetch(base + '/api/open-orpheus/open-folder', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, auth), body: JSON.stringify({ kind: 'adapter' }) }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.deepEqual(seen[4], ['folder', 'adapter']);
  } finally { await host.close(); rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus adapter: install writes and preserves the manager-link hint', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-oo-adapter-link-'));
  const p = openOrpheusPaths({ dataDir: root });
  try {
    const manager = { managerRoot: 'C:/manager/app', runtimeFile: 'C:/manager/runtime/runtime.json', managerHostExe: 'C:/manager/manager.exe', nodeExe: 'C:/manager/node.exe', mainEntry: 'C:/manager/src/main.mjs', managerVersion: '1.1.4', clientPanel: true };
    installOpenOrpheusAdapterZip(adapterZip('0.1.0-alpha.7'), 'adapter.zip', { dataDir: root, manager });
    const hintFile = join(p.adapterDir, 'manager-link.json');
    const hint = JSON.parse(readFileSync(hintFile, 'utf8'));
    assert.equal(hint.schemaVersion, 1);
    assert.equal(hint.managerRoot, manager.managerRoot);
    assert.equal(hint.runtimeFile, manager.runtimeFile);
    assert.equal(hint.clientPanel, true);
    // An install without a new hint must not delete the existing management location.
    installOpenOrpheusAdapterZip(adapterZip('0.1.0-alpha.7'), 'adapter.zip', { dataDir: root });
    assert.equal(existsSync(hintFile), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('open orpheus adapter: prerelease numeric identifiers sort alpha.15 above alpha.9', () => {
  const raw = ['0.1.0-alpha.9', '0.1.0-alpha.15'].map((version) => ({
    tag_name: 'v' + version, name: version, prerelease: true, draft: false, published_at: '2026-12-20T00:00:00Z',
    assets: [{ name: 'adapter.zip', browser_download_url: 'https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/download/v' + version + '/adapter.zip', size: 1 }]
  }));
  assert.deepEqual(normalizeOpenOrpheusAdapterReleases(raw).map((r) => r.version), ['0.1.0-alpha.15', '0.1.0-alpha.9']);
});

test('open orpheus adapter: latest check cache prevents repeated GitHub requests and 403 shows a clear rate-limit message', async () => {
  let clock = 0;
  let calls = 0;
  let fail = false;
  const cache = createOpenOrpheusAdapterLatestCache({
    fetchLatest: async () => { calls += 1; if (fail) throw new Error('rate limited'); return { version: '0.1.0-alpha.15' }; },
    ttlMs: 600000, errorTtlMs: 60000, now: () => clock
  });
  assert.equal((await cache.get(false)).version, '0.1.0-alpha.15');
  assert.equal(calls, 1);
  clock = 599999; await cache.get(false); assert.equal(calls, 1);
  clock = 600000; fail = true; assert.equal((await cache.get(false)).version, '0.1.0-alpha.15'); assert.equal(calls, 2);
  clock = 600001; assert.equal((await cache.get(false)).version, '0.1.0-alpha.15'); assert.equal(calls, 2);
  await assert.rejects(() => cache.get(true), /rate limited/); assert.equal(calls, 3);
  fail = false; assert.equal((await cache.get(true)).version, '0.1.0-alpha.15'); assert.equal(calls, 4);
  const netFetch = async () => ({ ok: false, status: 403, json: { message: 'API rate limit exceeded for 1.2.3.4.' }, text: '' });
  await assert.rejects(() => fetchLatestOpenOrpheusAdapterRelease(netFetch), /GitHub API 未登录请求被限流.*从本地 ZIP 安装/);
  const prevToken = process.env.GITHUB_TOKEN;
  let seenAuth = '';
  let seenUa = '';
  try {
    process.env.GITHUB_TOKEN = 'test-token';
    const raw = [{ tag_name: 'v0.1.0-alpha.15', name: 'alpha15', prerelease: true, draft: false, published_at: '2026-12-22T12:48:28Z', assets: [{ name: 'a.zip', browser_download_url: 'https://github.com/x/a.zip', size: 1, digest: 'sha256:' + 'a'.repeat(64) }] }];
    const rel = await fetchLatestOpenOrpheusAdapterRelease(async (req) => { seenAuth = (req.headers && req.headers.authorization) || ''; seenUa = (req.headers && req.headers['user-agent']) || ''; return { ok: true, status: 200, json: raw }; });
    assert.equal(rel.version, '0.1.0-alpha.15');
    assert.equal(seenAuth, 'Bearer test-token');
    assert.equal(seenUa, OPEN_ORPHEUS_ADAPTER_GITHUB_USER_AGENT);
  } finally {
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = prevToken;
  }
});

test('open orpheus adapter: GitHub API requests always send User-Agent/Accept and surface 403 detail', async () => {
  const raw = [{ tag_name: 'v0.2.5', name: '0.2.5', prerelease: false, draft: false, published_at: '2026-12-31T12:35:25Z', assets: [{ name: 'extrancm-openorheus-0.2.5.zip', browser_download_url: 'https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/download/v0.2.5/extrancm-openorheus-0.2.5.zip', size: 165645 }] }];
  let seenReq = null;
  const prevToken = process.env.GITHUB_TOKEN;
  const prevGhToken = process.env.GH_TOKEN;
  delete process.env.GITHUB_TOKEN; delete process.env.GH_TOKEN;
  try {
    const rel = await fetchLatestOpenOrpheusAdapterRelease(async (req) => { seenReq = req; return { ok: true, status: 200, json: raw }; });
    assert.equal(rel.version, '0.2.5');
    assert.equal(seenReq.headers['user-agent'], OPEN_ORPHEUS_ADAPTER_GITHUB_USER_AGENT);
    assert.equal(seenReq.headers.accept, 'application/vnd.github+json');
    assert.equal(seenReq.headers.authorization, undefined);
  } finally {
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = prevToken;
    if (prevGhToken === undefined) delete process.env.GH_TOKEN; else process.env.GH_TOKEN = prevGhToken;
  }
  const netFetch = async () => ({ ok: false, status: 403, json: { message: 'Request forbidden by administrative rules. Please make sure your request has a User-Agent header (https://docs.github.com/rest/using-the-rest-api/troubleshooting-the-rest-api).' }, text: '' });
  await assert.rejects(() => fetchLatestOpenOrpheusAdapterRelease(netFetch), /GitHub Releases 接口请求失败（HTTP 403：Request forbidden.*User-Agent/);
  const secondary = async () => ({ ok: false, status: 403, json: { message: 'You have exceeded a secondary rate limit.' }, text: '' });
  await assert.rejects(() => fetchLatestOpenOrpheusAdapterRelease(secondary), /二次限流.*从本地 ZIP 安装/);
});
