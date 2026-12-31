import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { scanPlugins } from '../src/host/plugins.mjs';
import { normalizeIndex, compareVersions, inspectPackage, createMarket } from '../src/host/market.mjs';

function makePluginZip(slug, version, type, ncm3, permissions) {
  const manifest = { manifest_version: 1, name: slug, slug: slug, version: version, type: type || 'extension', injects: { Main: [{ file: 'main.js' }] } };
  if (ncm3 !== undefined) manifest['ncm3-compatible'] = ncm3;
  if (permissions) manifest.permissions = permissions;
  return Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'main.js': strToU8('')
  }));
}

test('market: 索引归一化 / 版本比较 / 包校验', () => {
  const entries = normalizeIndex([{ slug: 'a', name: 'A', version: '1.2.3', 'file-url': 'plugins/a.plugin', size: 2, 'ncm3-compatible': true, native: false }]);
  assert.equal(entries[0].fileUrl, 'plugins/a.plugin');
  assert.equal(entries[0].size, 2);
  assert.equal(entries[0].ncm3Compatible, true);
  assert.equal(entries[0].native, false);
  const v2 = normalizeIndex([{ slug: 'v2', name: 'V2', version: '1.0.0', manifest_version: 2, slots: ['player'], userVisible: false }])[0];
  assert.equal(v2.manifestVersion, 2);
  assert.equal(v2.apiVersion, 2);
  assert.deepEqual(v2.slots, ['player']);
  assert.equal(v2.userVisible, false);
  assert.equal(compareVersions('1.2.3', '1.10.0'), -1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('0.9.1', '0.10.0'), -1);
  assert.equal(compareVersions('0.10.0', '0.9.1'), 1);
  const buf = makePluginZip('demo', '1.0.0');
  assert.equal(inspectPackage(buf, 'demo').ok, true);
  assert.equal(inspectPackage(buf, 'other').ok, false);
  assert.equal(inspectPackage(Buffer.from('notzip'), 'demo').ok, false);
  const noSlug = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'NoSlug', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8('')
  }));
  assert.equal(inspectPackage(noSlug, 'NoSlug').ok, true);
});

test('market: 安装 / 备份 / 卸载（fake network）', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ncm-market-'));
  const dataDir = join(root, 'data');
  const pluginsDir = join(root, 'plugins');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(pluginsDir, { recursive: true });
  const pkg = makePluginZip('demo', '1.0.0');
  const entry = { slug: 'demo', name: 'Demo', version: '1.0.0', author: 't', file: 'demo-1.0.0.plugin', 'file-url': 'plugins/demo-1.0.0.plugin', sha256: createHash('sha256').update(pkg).digest('hex'), size: pkg.length };
  const netFetch = async (req) => {
    if (req.url.endsWith('/plugins.json')) return { ok: true, status: 200, json: [entry] };
    if (req.url.endsWith('.plugin')) return { ok: true, status: 200, bodyBase64: pkg.toString('base64'), size: pkg.length };
    throw new Error('unexpected url ' + req.url);
  };
  const market = createMarket({ dataDir: dataDir, pluginsDir: pluginsDir, netFetch: netFetch, pluginState: { setDisabled() {} } });
  const idx = await market.indexFor('https://example.com/base/');
  assert.equal(idx.entries.length, 1);
  const r = await market.install('demo', 'https://example.com/base/');
  assert.equal(r.ok, true);
  assert.ok(existsSync(join(pluginsDir, 'demo-1.0.0.plugin')));
  const scan = scanPlugins(pluginsDir, join(dataDir, '__no_dev__'));
  assert.equal(scan.plugins[0].slug, 'demo');
  await market.install('demo', 'https://example.com/base/');
  assert.ok(existsSync(join(dataDir, '_replaced')));
  const un = market.uninstall('demo');
  assert.equal(un.deleted, true);
  assert.equal(existsSync(join(pluginsDir, 'demo-1.0.0.plugin')), false);
  assert.equal(existsSync(join(dataDir, '_uninstalled')), false);
  rmSync(root, { recursive: true, force: true });
});


function makeV2Zip(slug, version, slots, type) {
  const manifest = { manifest_version: 2, name: slug, slug, version, type: type || 'extension', slots: slots || [], injects: { Main: [{ file: 'main.js' }] } };
  return Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest)), 'main.js': strToU8('') }));
}

function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }

function makeMarketFixture(entries, packagesByUrl, extraOptions) {
  const root = mkdtempSync(join(tmpdir(), 'ncm-market2-'));
  const dataDir = join(root, 'data');
  const pluginsDir = join(root, 'plugins');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(pluginsDir, { recursive: true });
  const netFetch = async (req) => {
    if (req.url.endsWith('/plugins.json')) return { ok: true, status: 200, json: entries };
    const found = Object.keys(packagesByUrl).find((k) => req.url.endsWith(k));
    if (found) return { ok: true, status: 200, bodyBase64: packagesByUrl[found].toString('base64'), size: packagesByUrl[found].length };
    throw new Error('unexpected url ' + req.url);
  };
  const market = createMarket(Object.assign({ dataDir, pluginsDir, netFetch, pluginState: { setDisabled() {} } }, extraOptions || {}));
  return { root, dataDir, pluginsDir, market };
}

test('market: 四个内置源固定存在且标记 builtIn；新源追加在最后', async () => {
  const fixture = makeMarketFixture([], {});
  try {
    const state = fixture.market.getSources();
    assert.equal(state.current, 'packed-github');
    assert.equal(state.sources.length, 4);
    assert.ok(state.sources.every((s) => s.builtIn === true));
    assert.equal(state.sources[state.sources.length - 1].id, 'extrancm');
    assert.equal(state.sources[state.sources.length - 1].baseUrl, 'https://wmrasw.github.io/ExtraNCM-plugins/');
    const leafmy = state.sources.find((s) => s.id === 'leafmy');
    assert.equal(leafmy.name, 'BetterNCM-v3 插件市场（Leafmy）');
    assert.equal(leafmy.baseUrl, 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/main/');
    const added = await fixture.market.addSource('https://example.com/custom/', 'Custom');
    assert.equal(added.sources[added.sources.length - 1].name, 'Custom');
    assert.equal(added.source.builtIn, false);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: 依赖递归安装 / 缺失依赖 / 成环', async () => {
  const dep = makePluginZip('dep', '1.0.0');
  const demo = makePluginZip('demo', '1.0.0');
  const entries = [
    { slug: 'dep', name: 'Dep', version: '1.0.0', type: 'library', file: 'dep.plugin', 'file-url': 'plugins/dep.plugin', sha256: sha256(dep), size: dep.length },
    { slug: 'demo', name: 'Demo', version: '1.0.0', type: 'extension', file: 'demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length, requirements: ['dep'] }
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/dep.plugin': dep, 'plugins/demo.plugin': demo });
  const r = await fixture.market.install('demo', 'https://example.com/base/');
  assert.deepEqual(r.installed.map((x) => x.slug), ['dep', 'demo']);
  const scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
  assert.deepEqual(scan.plugins.map((p) => p.slug).sort(), ['demo', 'dep']);
  await assert.rejects(async () => fixture.market.uninstall('dep'), /依赖/);
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: 缺失依赖时不写任何文件', async () => {
  const demo = makePluginZip('demo', '1.0.0');
  const entries = [{ slug: 'demo', name: 'Demo', version: '1.0.0', file: 'demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length, requirements: ['missing'] }];
  const fixture = makeMarketFixture(entries, { 'plugins/demo.plugin': demo });
  await assert.rejects(() => fixture.market.install('demo', 'https://example.com/base/'), /依赖/);
  const scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
  assert.equal(scan.plugins.length, 0);
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: 依赖预览 / 源冲突 / 不安全的更新被标记', async () => {
  const dep = makePluginZip('dep', '1.0.0');
  const demo = makePluginZip('demo', '1.0.0', 'extension', true);
  const entries = [
    { slug: 'dep', name: 'Dep', version: '1.0.0', type: 'library', file: 'dep.plugin', 'file-url': 'plugins/dep.plugin', sha256: sha256(dep), size: dep.length },
    { slug: 'demo', name: 'Demo', version: '1.0.0', type: 'extension', file: 'demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length, requirements: ['dep'], 'ncm3-compatible': true }
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/dep.plugin': dep, 'plugins/demo.plugin': demo });
  const plan = await fixture.market.planInstall('demo', 'https://example.com/base/');
  assert.deepEqual(plan.entries.map((x) => x.slug), ['dep', 'demo']);
  assert.equal(plan.entries[0].installed, false);
  assert.deepEqual(plan.conflicts, []);
  await fixture.market.install('demo', 'https://example.com/base/');
  await assert.rejects(async () => fixture.market.install('demo', 'https://example.com/other/'), /源冲突/);
  // 已安装 3.x 1.0.0，索引提供未声明的 2.0.0：可比较但不应视为安全更新
  const oldPkg = makePluginZip('demo2', '1.0.0', 'extension', true);
  const unsafeEntries = [{ slug: 'demo2', name: 'Demo2', version: '2.0.0', type: 'extension', file: 'demo2.plugin', 'file-url': 'plugins/demo2.plugin', sha256: sha256(oldPkg), size: oldPkg.length }];
  const safety = makeMarketFixture(unsafeEntries, { 'plugins/demo2.plugin': oldPkg });
  writeFileSync(join(safety.pluginsDir, 'demo2-1.0.0.plugin'), oldPkg);
  const updates = await safety.market.updates('https://example.com/base/');
  const demoUpdate = updates.find((x) => x.slug === 'demo2');
  assert.equal(demoUpdate.updateAvailable, true);
  assert.equal(demoUpdate.safeUpdate, false);
  assert.match(demoUpdate.blockedReason, /未声明/);
  rmSync(safety.root, { recursive: true, force: true });
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: 安装计划带出声明权限与新增权限', async () => {
  const oldPkg = makePluginZip('permtest', '1.0.0', 'extension', true, []);
  const newPkg = makePluginZip('permtest', '2.0.0', 'extension', true, ['files', 'net.fetch']);
  const entry = { slug: 'permtest', name: 'PermTest', version: '2.0.0', file: 'permtest.plugin', 'file-url': 'plugins/permtest.plugin', sha256: sha256(newPkg), size: newPkg.length };
  const fixture = makeMarketFixture([entry], { 'plugins/permtest.plugin': newPkg });
  writeFileSync(join(fixture.pluginsDir, 'permtest-1.0.0.plugin'), oldPkg);
  try {
    const plan = await fixture.market.planInstall('permtest', 'https://example.com/base/');
    const row = plan.entries.find((x) => x.slug === 'permtest');
    assert.deepEqual(row.permissions, ['files', 'net.fetch']);
    assert.deepEqual(row.installedPermissions, []);
    assert.deepEqual(row.addedPermissions, ['files', 'net.fetch']);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: 开发者可选保留卸载备份', async () => {
  const pkg = makePluginZip('keepme', '1.0.0');
  const entries = [{ slug: 'keepme', name: 'KeepMe', version: '1.0.0', file: 'keepme.plugin', 'file-url': 'plugins/keepme.plugin', sha256: sha256(pkg), size: pkg.length }];
  const fixture = makeMarketFixture(entries, { 'plugins/keepme.plugin': pkg }, { keepUninstallBackup: () => true });
  await fixture.market.install('keepme', 'https://example.com/base/');
  const un = fixture.market.uninstall('keepme');
  assert.equal(un.deleted, false);
  assert.ok(un.moved && existsSync(un.moved));
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: 本地 .plugin 安装 / 覆盖备份', async () => {
  const pkg = makePluginZip('local-demo', '1.0.0', 'extension', true);
  const fixture = makeMarketFixture([], {});
  const r = fixture.market.installLocal(pkg, 'local-demo.plugin');
  assert.equal(r.ok, true);
  assert.equal(r.slug, 'local-demo');
  assert.ok(existsSync(r.file));
  const scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
  assert.equal(scan.plugins.find((p) => p.slug === 'local-demo').version, '1.0.0');
  const pkg2 = makePluginZip('local-demo', '2.0.0', 'extension', true);
  const r2 = fixture.market.installLocal(pkg2, 'local-demo.plugin');
  assert.equal(r2.ok, true);
  assert.ok(existsSync(join(fixture.dataDir, '_replaced')));
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: 主题互斥（安装新主题时旧主题移到 _uninstalled）', async () => {
  const t1 = makePluginZip('theme1', '1.0.0', 'theme');
  const t2 = makePluginZip('theme2', '1.0.0', 'theme');
  const entries = [
    { slug: 'theme1', name: 'Theme1', version: '1.0.0', type: 'theme', file: 'theme1.plugin', 'file-url': 'plugins/theme1.plugin', sha256: sha256(t1), size: t1.length },
    { slug: 'theme2', name: 'Theme2', version: '1.0.0', type: 'theme', file: 'theme2.plugin', 'file-url': 'plugins/theme2.plugin', sha256: sha256(t2), size: t2.length }
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/theme1.plugin': t1, 'plugins/theme2.plugin': t2 });
  await fixture.market.install('theme1', 'https://example.com/base/');
  const tp = await fixture.market.planInstall('theme2', 'https://example.com/base/');
  assert.deepEqual(tp.themesToDisable.map((x) => x.slug), ['theme1']);
  const r = await fixture.market.install('theme2', 'https://example.com/base/');
  assert.deepEqual(r.themesDisabled, ['theme1']);
  const scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
  assert.deepEqual(scan.plugins.map((p) => p.slug), ['theme2']);
  assert.ok(existsSync(join(fixture.dataDir, '_uninstalled')));
  const rb = fixture.market.rollback('theme1');
  assert.deepEqual(rb.themesDisabled, ['theme2']);
  const afterRollback = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
  assert.deepEqual(afterRollback.plugins.map((p) => p.slug), ['theme1']);
  rmSync(fixture.root, { recursive: true, force: true });
});

test('market: manifest 缺 slug 时按索引 slug 安装并可卸载', async () => {
  const pkg = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'NoSlug', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8('')
  }));
  const entry = { slug: 'NoSlug', name: 'NoSlug', version: '1.0.0', file: 'NoSlug-1.0.0.plugin', 'file-url': 'plugins/NoSlug-1.0.0.plugin', sha256: sha256(pkg), size: pkg.length };
  const fixture = makeMarketFixture([entry], { 'plugins/NoSlug-1.0.0.plugin': pkg });
  try {
    await fixture.market.install('NoSlug', 'https://example.com/base/');
    let scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
    assert.equal(scan.plugins[0].slug, 'NoSlug');
    fixture.market.uninstall('NoSlug');
    scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
    assert.equal(scan.plugins.length, 0);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: v2 槽位冲突（主题+播放页自由组合，组合插件与其他冲突）', async () => {
  const themePkg = makeV2Zip('v2-theme', '1.0.0', ['theme']);
  const playerPkg = makeV2Zip('v2-player', '1.0.0', ['player']);
  const combPkg = makeV2Zip('v2-combo', '1.0.0', ['theme', 'player']);
  const entries = [
    { slug: 'v2-theme', name: 'V2 Theme', version: '1.0.0', type: 'theme', slots: ['theme'], file: 'v2-theme.plugin', 'file-url': 'plugins/v2-theme.plugin', sha256: sha256(themePkg), size: themePkg.length },
    { slug: 'v2-player', name: 'V2 Player', version: '1.0.0', type: 'extension', slots: ['player'], file: 'v2-player.plugin', 'file-url': 'plugins/v2-player.plugin', sha256: sha256(playerPkg), size: playerPkg.length },
    { slug: 'v2-combo', name: 'V2 Combo', version: '1.0.0', type: 'extension', slots: ['theme', 'player'], file: 'v2-combo.plugin', 'file-url': 'plugins/v2-combo.plugin', sha256: sha256(combPkg), size: combPkg.length }
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/v2-theme.plugin': themePkg, 'plugins/v2-player.plugin': playerPkg, 'plugins/v2-combo.plugin': combPkg });
  try {
    await fixture.market.install('v2-theme', 'https://example.com/base/');
    await fixture.market.install('v2-player', 'https://example.com/base/');
    let scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
    assert.deepEqual(scan.plugins.map((p) => p.slug).sort(), ['v2-player', 'v2-theme']);
    const plan = await fixture.market.planInstall('v2-combo', 'https://example.com/base/');
    assert.equal(plan.entries.find((x) => x.slug === 'v2-combo').manifestVersion, 2);
    assert.deepEqual(plan.pluginsToDisable.map((p) => p.slug).sort(), ['v2-player', 'v2-theme']);
    assert.deepEqual(plan.themesToDisable.map((p) => p.slug), ['v2-theme']);
    const r = await fixture.market.install('v2-combo', 'https://example.com/base/');
    assert.deepEqual(r.pluginsDisabled.sort(), ['v2-player', 'v2-theme']);
    assert.deepEqual(r.themesDisabled, ['v2-theme']);
    scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
    assert.deepEqual(scan.plugins.map((p) => p.slug), ['v2-combo']);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: 原生插件依赖阻断安装', async () => {
  const nativePkg = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'NativeDep', slug: 'native-dep', version: '1.0.0', native_plugin: 'backend.dll', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8('')
  }));
  const demoPkg = makePluginZip('needs-native', '1.0.0');
  const entries = [
    { slug: 'native-dep', name: 'NativeDep', version: '1.0.0', native: true, file: 'native-dep.plugin', 'file-url': 'plugins/native-dep.plugin', sha256: sha256(nativePkg), size: nativePkg.length },
    { slug: 'needs-native', name: 'Needs Native', version: '1.0.0', file: 'needs-native.plugin', 'file-url': 'plugins/needs-native.plugin', sha256: sha256(demoPkg), size: demoPkg.length, requirements: ['native-dep'] }
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/native-dep.plugin': nativePkg, 'plugins/needs-native.plugin': demoPkg });
  try {
    const plan = await fixture.market.planInstall('needs-native', 'https://example.com/base/');
    assert.equal(plan.blocked, true);
    assert.match(plan.blockedReason, /原生/);
    await assert.rejects(() => fixture.market.install('needs-native', 'https://example.com/base/'), /原生/);
    const scan = scanPlugins(fixture.pluginsDir, join(fixture.dataDir, '__no_dev__'));
    assert.equal(scan.plugins.length, 0);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: 插件源 owner 添加/列出/清理', async () => {
  const fixture = makeMarketFixture([], {});
  try {
    const added = await fixture.market.addSource('https://example.com/plugin-source/', 'Source', { ownerSlug: 'my-plugin' });
    assert.equal(added.source.ownerSlug, 'my-plugin');
    assert.deepEqual(fixture.market.listOwnSources('my-plugin').sources.map((s) => s.name), ['Source']);
    await assert.rejects(() => fixture.market.addSource('https://example.com/plugin-source/', 'Again', { ownerSlug: 'my-plugin' }), /已存在/);
    assert.throws(() => fixture.market.removeSource(added.source.id, 'other'), /其他插件/);
    const removed = fixture.market.removeSourcesByOwner('my-plugin');
    assert.deepEqual(removed.removed, [added.source.id]);
    assert.equal(fixture.market.listOwnSources('my-plugin').sources.length, 0);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('market: v2 声明二进制 + process.spawn 可安装，未声明/坏哈希仍拒绝', () => {
  const exe = new Uint8Array([0x4d, 0x5a, 0x00, 0x00]);
  const sha = createHash('sha256').update(exe).digest('hex');
  const make = (extra) => Buffer.from(zipSync(Object.assign({
    'main.js': strToU8(''),
    'bin/helper.exe': exe
  }, {
    'manifest.json': strToU8(JSON.stringify(Object.assign({
      manifest_version: 2, api_version: '2.0', name: 'Exe V2 OK', slug: 'exe-v2-ok', version: '1.0.0',
      injects: { Main: [{ file: 'main.js' }] }, permissions: ['process.spawn']
    }, extra)))
  })));
  const ok = inspectPackage(make({ binaries: [{ id: 'helper', path: 'bin/helper.exe', sha256: sha, platform: 'win32-x64', purpose: 'test' }] }), 'exe-v2-ok');
  assert.equal(ok.ok, true);
  assert.equal(ok.hasExecutables, true);
  const badHash = inspectPackage(make({ binaries: [{ id: 'helper', path: 'bin/helper.exe', sha256: 'x'.repeat(64), platform: 'win32-x64' }] }), 'exe-v2-ok');
  assert.equal(badHash.ok, false);
});

test('market: v2 包拒绝外部可执行文件，v1 包标记但不拒绝', () => {
  const exe = new Uint8Array([0x4d, 0x5a, 0x00, 0x00]);
  const v2 = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 2, api_version: '2.0', name: 'Exe V2', slug: 'exe-v2', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'bin/helper.exe': exe
  }));
  const r2 = inspectPackage(v2, 'exe-v2');
  assert.equal(r2.ok, false);
  assert.match(r2.error, /可执行文件/);

  const v1 = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'Exe V1', slug: 'exe-v1', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'bin/helper.exe': exe
  }));
  const r1 = inspectPackage(v1, 'exe-v1');
  assert.equal(r1.ok, true);
  assert.equal(r1.hasExecutables, true);
  assert.deepEqual(r1.executables, ['bin/helper.exe']);
});

test('market: 嵌套 zip 内可执行文件——v1 标记、v2 拒绝', () => {
  const exe = new Uint8Array([0x4d, 0x5a, 0x00, 0x00]);
  const v1 = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 1, name: 'Nested V1', slug: 'nested-v1', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'bundle.zip': zipSync({ 'bin/helper.exe': exe })
  }));
  const r1 = inspectPackage(v1, 'nested-v1');
  assert.equal(r1.ok, true);
  assert.equal(r1.hasExecutables, true);
  assert.deepEqual(r1.executables, ['bundle.zip!/bin/helper.exe']);

  const v2 = Buffer.from(zipSync({
    'manifest.json': strToU8(JSON.stringify({ manifest_version: 2, api_version: '2.0', name: 'Nested V2', slug: 'nested-v2', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } })),
    'main.js': strToU8(''),
    'bundle.zip': zipSync({ 'helper.exe': exe })
  }));
  const r2 = inspectPackage(v2, 'nested-v2');
  assert.equal(r2.ok, false);
  assert.match(r2.error, /未声明可执行文件/);
  assert.ok(r2.executables.includes('bundle.zip!/helper.exe'));
});

test('market: Open Orpheus prepare/plan reuses v1 packages with OO installed state', async () => {
  const dep = makePluginZip('dep', '1.0.0');
  const demo = makePluginZip('demo', '1.0.0');
  const entries = [
    { slug: 'dep', name: 'Dep', version: '1.0.0', type: 'library', file: 'dep.plugin', 'file-url': 'plugins/dep.plugin', sha256: sha256(dep), size: dep.length },
    { slug: 'demo', name: 'Demo', version: '1.0.0', type: 'extension', file: 'demo.plugin', 'file-url': 'plugins/demo.plugin', sha256: sha256(demo), size: demo.length, requirements: ['dep'] },
  ];
  const fixture = makeMarketFixture(entries, { 'plugins/dep.plugin': dep, 'plugins/demo.plugin': demo });
  try {
    const prepared = await fixture.market.prepareOpenOrpheusInstall('demo', 'https://example.com/base/');
    assert.deepEqual(prepared.packages.map((p) => p.slug), ['dep', 'demo']);
    assert.equal(prepared.packages[0].fileName, 'dep.plugin');
    assert.ok(Buffer.isBuffer(prepared.packages[1].buffer));
    assert.equal(prepared.packages[1].version, '1.0.0');
    const plan = await fixture.market.planInstall('demo', 'https://example.com/base/', {
      installedList: [{ slug: 'demo', name: 'Demo', version: '1.0.0', type: 'extension', slots: [], permissions: [] }],
      ignoreSlots: true,
    });
    assert.equal(plan.entries.find((e) => e.slug === 'demo').installed, true);
    assert.equal(plan.entries.find((e) => e.slug === 'dep').installed, false);
    assert.deepEqual(plan.pluginsToDisable, []);
    assert.deepEqual(plan.conflicts, []);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});
