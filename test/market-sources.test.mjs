import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMarket, sourceKey, sourceDisplayName } from '../src/host/market.mjs';

function makeMarket(netFetch) {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-sources-'));
  const dataDir = join(root, 'data');
  const pluginsDir = join(root, 'plugins');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(pluginsDir, { recursive: true });
  const market = createMarket({ dataDir, pluginsDir, netFetch: netFetch || (async () => { throw new Error('network should not be called'); }), pluginState: { setDisabled() {} } });
  return { root, dataDir, market };
}

test('sourceKey/sourceDisplayName：GitHub 仓库与 raw 等价；名称从地址自动生成', () => {
  const rawMain = 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/main/';
  const rawMaster = 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/master/';
  const repo = 'https://github.com/Leafmy/BetterNCM-PluginMarket';
  assert.equal(sourceKey(rawMain), sourceKey(rawMaster));
  assert.equal(sourceKey(rawMain), sourceKey(repo));
  assert.equal(sourceDisplayName('https://github.com/Leafmy/BetterNCM-v3/'), 'Leafmy/BetterNCM-v3');
  assert.equal(sourceDisplayName(rawMain), 'Leafmy/BetterNCM-PluginMarket');
  assert.equal(sourceDisplayName('https://example.com/custom/'), 'example.com/custom');
});

test('内置源：固定 4 个、builtIn 标记、不可移除；旧保存名迁移到新名称和 main 分支', () => {
  const fx = makeMarket();
  try {
    writeFileSync(join(fx.dataDir, 'market-sources.json'), JSON.stringify([
      { id: 'leafmy', name: 'BetterNCM 插件市场（社区镜像 / v3）', baseUrl: 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/master/', ownerSlug: null },
      { id: 'deadbeef', name: 'github.com', baseUrl: 'https://github.com/Leafmy/BetterNCM-v3/', ownerSlug: null }
    ]));
    const state = fx.market.getSources();
    assert.equal(state.sources.length, 5);
    assert.equal(state.sources.filter((s) => s.builtIn).length, 4);
    const leafmy = state.sources.find((s) => s.id === 'leafmy');
    assert.equal(leafmy.name, 'BetterNCM-v3 插件市场（Leafmy）');
    assert.equal(leafmy.baseUrl, 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/main/');
    const custom = state.sources.find((s) => s.id === 'deadbeef');
    assert.equal(custom.name, 'Leafmy/BetterNCM-v3');
    assert.equal(custom.builtIn, false);
    assert.throws(() => fx.market.removeSource('leafmy'), /内置插件源不可移除/);
    assert.throws(() => fx.market.removeSource('packed-github'), /内置插件源不可移除/);
  } finally { rmSync(fx.root, { recursive: true, force: true }); }
});

test('添加源先校验 plugins.json：非 JSON、404、非索引结构都拒绝且不写入', async () => {
  const fx = makeMarket(async () => ({ ok: true, status: 200, text: '<!doctype html><title>github</title>' }));
  try {
    await assert.rejects(() => fx.market.addSource('https://github.com/Leafmy/BetterNCM-v3/'), /插件源无效.*索引不是 JSON/);
    assert.equal(fx.market.getSources().sources.length, 4);
  } finally { rmSync(fx.root, { recursive: true, force: true }); }
  const fx2 = makeMarket(async () => ({ ok: false, status: 404 }));
  try {
    await assert.rejects(() => fx2.market.addSource('https://example.com/nope/'), /插件源无效.*索引请求失败: 404/);
    assert.equal(fx2.market.getSources().sources.length, 4);
  } finally { rmSync(fx2.root, { recursive: true, force: true }); }
  const fx3 = makeMarket(async () => ({ ok: true, status: 200, json: { not: 'an index' } }));
  try {
    await assert.rejects(() => fx3.market.addSource('https://example.com/not-index/'), /索引格式无效/);
    assert.equal(fx3.market.getSources().sources.length, 4);
  } finally { rmSync(fx3.root, { recursive: true, force: true }); }
});

test('添加源：内置源已包含（main/master/repo URL 均识别）时不发网络请求', async () => {
  const fx = makeMarket();
  try {
    for (const url of [
      'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/main/',
      'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/master/',
      'https://github.com/Leafmy/BetterNCM-PluginMarket'
    ]) await assert.rejects(() => fx.market.addSource(url), /已包含在内置源中: BetterNCM-v3 插件市场（Leafmy）/);
    assert.equal(fx.market.getSources().sources.length, 4);
  } finally { rmSync(fx.root, { recursive: true, force: true }); }
});

test('添加源：有效新源自动命名、记录 entryCount、重复添加拒绝；plugins.json 直链归一到根目录', async () => {
  const fx = makeMarket(async () => ({ ok: true, status: 200, json: [{ slug: 'x', name: 'X', version: '1.0.0' }] }));
  try {
    const added = await fx.market.addSource('https://github.com/Leafmy/BetterNCM-v3/');
    assert.equal(added.source.name, 'Leafmy/BetterNCM-v3');
    assert.equal(added.entryCount, 1);
    assert.equal(fx.market.getSources().sources.length, 5);
    await assert.rejects(() => fx.market.addSource('https://github.com/Leafmy/BetterNCM-v3'), /插件源已存在: Leafmy\/BetterNCM-v3/);
    const direct = await fx.market.addSource('https://raw.githubusercontent.com/Other/Repo/main/plugins.json');
    assert.equal(direct.source.baseUrl, 'https://raw.githubusercontent.com/Other/Repo/main/');
    assert.equal(direct.source.name, 'Other/Repo');
    assert.equal(fx.market.getSources().sources.length, 6);
  } finally { rmSync(fx.root, { recursive: true, force: true }); }
});
