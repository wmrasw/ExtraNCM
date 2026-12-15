import test from 'node:test';
import assert from 'node:assert/strict';
import { createV2CompatGuard, V2_COMPAT_BLOCKED, V2_COMPAT_WARNED } from '../src/page/runtime/v2-compat-guard.js';

function fixtures() {
  const calls = [];
  const raw = {
    version: '0.7.4',
    tag: 'RAW',
    app: {
      exec: function (cmd) { calls.push(['exec', cmd]); return true; },
      openFileDialog: function () { calls.push(['openFileDialog']); return Promise.resolve('C:/x'); },
      readConfig: function (key) { calls.push(['readConfig', key]); return Promise.resolve('cfg:' + key); },
      writeConfig: function (key, val) { calls.push(['writeConfig', key, val]); return Promise.resolve(true); },
      restart: function () { calls.push(['restart']); return true; },
      reloadPlugins: function () { calls.push(['reloadPlugins']); return Promise.resolve(true); },
      takeBackgroundScreenshot: function () { calls.push(['screenshot']); return Promise.resolve(null); },
      getDataPath: function () { return Promise.resolve('data:' + this.tag); },
      isLightTheme: function () { return true; }
    },
    ncm: {
      tag: 'NCM',
      getPlayingSong: function () { return 'song:' + this.tag; },
      dispatch: function (type, payload) { calls.push(['dispatch', type, payload]); return 'dispatched'; },
      call: function (name) { calls.push(['call', name]); return 'called:' + name; },
      findApiFunction: function (name) { calls.push(['findApiFunction', name]); return null; },
      lyrics: { setLyrics: function () { return 'lyrics-ok'; } }
    },
    fs: {
      readFileText: function () { calls.push(['fs.readFileText']); return Promise.resolve('secret'); },
      mountFile: function () { calls.push(['fs.mountFile']); return 'url'; }
    },
    host: {
      net: { fetch: function () { calls.push(['host.net.fetch']); return Promise.resolve('raw'); } },
      secrets: { get: function () { calls.push(['host.secrets.get']); return Promise.resolve('secret'); } },
      helperStatus: function () { calls.push(['host.helperStatus']); return Promise.resolve({}); }
    },
    plugin: {
      getAll: function () { calls.push(['plugin.getAll']); return []; },
      get: function () { calls.push(['plugin.get']); return {}; }
    },
    services: { notify: function () { return 'notified'; } },
    utils: { delay: function () { return 'delayed'; } },
    reload: function () { calls.push(['reload']); }
  };
  const rawNative = {
    fs: { readFileText: function () { calls.push(['native.fs.readFileText']); return 'native-secret'; } },
    app: {
      version: function () { return '0.7.4'; },
      restart: function () { calls.push(['native.restart']); return true; },
      reloadIgnoreCache: function () { calls.push(['native.reloadIgnoreCache']); return true; }
    }
  };
  const logger = { warns: [], warn: function (msg) { this.warns.push(String(msg)); } };
  return { raw, rawNative, logger, calls };
}

test('v2-compat: 高风险 v1 能力对 v2 直接拦截，且不落到原始实现', () => {
  const f = fixtures();
  const guard = createV2CompatGuard({ rawBetterncm: f.raw, rawNative: f.rawNative, logger: f.logger });
  const blocked = [
    ['betterncm.app.exec', () => guard.betterncm.app.exec('calc')],
    ['betterncm.app.openFileDialog', () => guard.betterncm.app.openFileDialog()],
    ['betterncm.fs.readFileText', () => guard.betterncm.fs.readFileText('C:/x')],
    ['betterncm.fs.mountFile', () => guard.betterncm.fs.mountFile('C:/x')],
    ['betterncm.host.net.fetch', () => guard.betterncm.host.net.fetch('https://example.com')],
    ['betterncm.host.secrets.get', () => guard.betterncm.host.secrets.get('k')],
    ['betterncm.plugin.get', () => guard.betterncm.plugin.get('other')],
    ['betterncmFetch', () => guard.betterncmFetch('/api/fs/readFileText')],
    ['betterncm_native.fs.readFileText', () => guard.betterncm_native.fs.readFileText('C:/x')]
  ];
  for (const [cap, fn] of blocked) {
    assert.throws(fn, (err) => err.code === 'EXTRANCM_V2_COMPAT_BLOCKED' && err.message.includes(cap), cap);
  }
  assert.deepEqual(f.calls, [], '被拦截的能力不应触达原始实现');
  assert.ok(V2_COMPAT_BLOCKED['betterncm.app.exec'].includes('ctx.process.spawn'));
  assert.ok(V2_COMPAT_BLOCKED['betterncm.fs'].includes('ctx.fs'));
  assert.ok(V2_COMPAT_BLOCKED['betterncm.host'].includes('ctx.http.fetch'));
});

test('v2-compat: 中等风险 v1 能力可用但仅首次提醒插件开发者', async () => {
  const f = fixtures();
  const guard = createV2CompatGuard({ rawBetterncm: f.raw, rawNative: f.rawNative, logger: f.logger });
  assert.equal(guard.betterncm.ncm.dispatch('playing/resume', {}), 'dispatched');
  assert.equal(guard.betterncm.ncm.dispatch('playing/pause', {}), 'dispatched');
  assert.equal(await guard.betterncm.app.readConfig('k'), 'cfg:k');
  assert.equal(await guard.betterncm.app.readConfig('k2'), 'cfg:k2');
  assert.equal(guard.betterncm_native.app.restart(), true);
  assert.equal(f.logger.warns.length, 3, f.logger.warns.join(' | '));
  assert.ok(f.logger.warns[0].includes('betterncm.ncm.dispatch'));
  assert.ok(f.logger.warns[0].includes('仅首次提醒'));
  assert.ok(f.logger.warns[1].includes('betterncm.app.readConfig'));
  assert.ok(f.logger.warns[2].includes('betterncm_native.app.restart'));
  assert.equal(f.calls.filter((c) => c[0] === 'dispatch').length, 2, '提醒不应阻止调用');
  assert.ok(V2_COMPAT_WARNED['betterncm.ncm.dispatch']);
  assert.ok(V2_COMPAT_WARNED['betterncm.app.readConfig']);
});

test('v2-compat: 安全 v1 能力照常可用（含 this 绑定），且不产生提醒', () => {
  const f = fixtures();
  const guard = createV2CompatGuard({ rawBetterncm: f.raw, rawNative: f.rawNative, logger: f.logger });
  assert.equal(guard.betterncm.ncm.getPlayingSong(), 'song:NCM');
  assert.equal(guard.betterncm.ncm.lyrics.setLyrics({}), 'lyrics-ok');
  assert.equal(guard.betterncm.app.getDataPath() instanceof Promise, true);
  assert.equal(guard.betterncm.app.isLightTheme(), true);
  assert.equal(guard.betterncm.services.notify(), 'notified');
  assert.equal(guard.betterncm.utils.delay(), 'delayed');
  assert.equal(guard.betterncm.version, '0.7.4');
  assert.equal(guard.betterncm.app, guard.betterncm.app);
  assert.equal(guard.betterncm.ncm, guard.betterncm.ncm);
  guard.betterncm.reload();
  assert.deepEqual(f.logger.warns, []);
  assert.equal(f.calls.filter((c) => c[0] === 'reload').length, 1);
});

test('v2-compat: 原始对象不被改写，v1 仍可使用原始能力', async () => {
  const f = fixtures();
  createV2CompatGuard({ rawBetterncm: f.raw, rawNative: f.rawNative, logger: f.logger });
  assert.equal(f.raw.app.exec('v1'), true, 'v1 原始桥不被守卫改写');
  assert.equal(await f.raw.fs.readFileText(), 'secret');
  assert.equal(f.raw.ncm.dispatch('x'), 'dispatched');
});
