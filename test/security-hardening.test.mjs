// 安全的启动/外链/engines 回归测试（task-14）。
// - 静态断言：main.mjs 不得再通过 cmd.exe /c start 打开外部 URL。
// - 动态断言：从 main.mjs 提取的自包含函数在 stub spawn 下验证参数与协议白名单。
// - engines：提取 collectStartupScripts / collectHijackRules / collectClientLaunchArgs，构造 engine 不满足的插件断言不收集。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { satisfies } from '../src/shared/semver.mjs';
import { argKey } from '../src/shared/plugin-launch.mjs';

const mainSrc = readFileSync(new URL('../src/main.mjs', import.meta.url), 'utf8');

function extractFunction(src, name) {
  const re = new RegExp('function\\s+' + name + '\\s*\\(');
  const m = re.exec(src);
  if (!m) throw new Error('未找到函数: ' + name);
  let i = src.indexOf('{', m.index);
  if (i < 0) throw new Error('未找到函数体: ' + name);
  let depth = 0;
  let state = 'code';
  for (; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (state === 'line') { if (c === '\n') state = 'code'; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i++; } continue; }
    if (state === 'sq' || state === 'dq' || state === 'tpl') {
      if (c === '\\') { i++; continue; }
      if ((state === 'sq' && c === "'") || (state === 'dq' && c === '"') || (state === 'tpl' && c === '`')) state = 'code';
      continue;
    }
    if (c === '/' && n === '/') { state = 'line'; i++; continue; }
    if (c === '/' && n === '*') { state = 'block'; i++; continue; }
    if (c === "'") { state = 'sq'; continue; }
    if (c === '"') { state = 'dq'; continue; }
    if (c === '`') { state = 'tpl'; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(m.index, i + 1); }
  }
  throw new Error('函数体括号未闭合: ' + name);
}

function loadOpenExternal() {
  const code = [extractFunction(mainSrc, 'launchExternalTarget'), extractFunction(mainSrc, 'openExternalUrl')].join('\n');
  const spawnCalls = [];
  function spawnStub(file, args, opts) { spawnCalls.push({ file: file, args: args, opts: opts }); return { unref: function () {} }; }
  const factory = new Function('spawn', 'process', code + '\nreturn { openExternalUrl: openExternalUrl, launchExternalTarget: launchExternalTarget };');
  return { spawnCalls: spawnCalls, factory: factory };
}

test('安全外链：不再 spawn cmd.exe /c start，改用无 shell 的 rundll32 并保留协议白名单', () => {
  assert.doesNotMatch(mainSrc, /spawn\(\s*['\"]cmd\.exe['\"]/i, '禁止再 spawn cmd.exe');
  assert.doesNotMatch(mainSrc, /\[\s*['\"]\/c['\"]\s*,\s*['\"]start['\"]\s*,/, '禁止再出现 /c start 参数组合');
  assert.match(mainSrc, /rundll32\.exe/, 'Windows 应走 rundll32 无 shell 启动');
  assert.match(mainSrc, /url\.dll,FileProtocolHandler/, '应使用 url.dll,FileProtocolHandler');

  const env = loadOpenExternal();
  const win = env.factory(function (file, args, opts) { env.spawnCalls.push({ file: file, args: args, opts: opts }); return { unref: function () {} }; }, { platform: 'win32' });
  const r = win.openExternalUrl('https://example.com/path?a=1&b=2');
  assert.equal(r.url, 'https://example.com/path?a=1&b=2');
  assert.equal(env.spawnCalls.length, 1);
  assert.equal(env.spawnCalls[0].file, 'rundll32.exe');
  assert.deepEqual(env.spawnCalls[0].args, ['url.dll,FileProtocolHandler', 'https://example.com/path?a=1&b=2']);
  assert.ok(!env.spawnCalls[0].args.some(function (a) { return a === 'cmd.exe' || a === '/c' || a === 'start'; }), '参数里不得出现 cmd 解释器');

  const callsAfterValid = env.spawnCalls.length;
  assert.throws(function () { win.openExternalUrl('javascript:alert(1)'); }, /只允许 http\/https/);
  assert.throws(function () { win.openExternalUrl('file:///C:/Windows/win.ini'); }, /只允许 http\/https/);
  assert.throws(function () { win.openExternalUrl('mailto:a@example.com'); }, /只允许 http\/https/);
  assert.equal(env.spawnCalls.length, callsAfterValid, '非 http(s) URL 不应触达 spawn');

  const linuxEnv = loadOpenExternal();
  const linux = linuxEnv.factory(function (file, args) { linuxEnv.spawnCalls.push({ file: file, args: args }); return { unref: function () {} }; }, { platform: 'linux' });
  linux.openExternalUrl('https://example.com/');
  assert.equal(linuxEnv.spawnCalls[0].file, 'xdg-open');
});

test('安全外链：openClientDevTools 复用无 shell 启动函数，不再自己 spawn cmd', async () => {
  const src = extractFunction(mainSrc, 'openClientDevTools');
  assert.match(src, /launchExternalTarget\(url\)/);
  assert.doesNotMatch(src, /spawn\(/);
  assert.doesNotMatch(src, /cmd\.exe/i);

  const opened = [];
  const fetching = async function () { return { json: async function () { return [{ type: 'page', url: 'orpheus://orpheus/pub/app.html', devtoolsFrontendUrl: '/devtools/inspector.html?ws=127.0.0.1:9223/devtools/page/1' }]; } }; };
  const fn = new Function('fetch', 'currentCdpPort', 'launchExternalTarget', src + '\nreturn openClientDevTools;')(fetching, 9223, function (u) { opened.push(u); });
  await fn();
  assert.equal(opened.length, 1);
  assert.equal(opened[0], 'http://127.0.0.1:9223/devtools/inspector.html?ws=127.0.0.1:9223/devtools/page/1');
});

function loadEngines() {
  const code = ['normalizeEngineRange', 'engineErrorFor', 'collectStartupScripts', 'collectHijackRules', 'collectClientLaunchArgs'].map(function (n) { return extractFunction(mainSrc, n); }).join('\n');
  const state = { assetCalls: [], disabled: {}, logs: [] };
  const clientVersion = '3.1.44.205670';
  const plugins = [];
  const deps = {
    clientStatus: function () { return { version: clientVersion }; },
    CORE_VERSION: '1.0.4',
    satisfies: satisfies,
    safety: { get: function () { return { safeMode: false }; } },
    pluginState: { list: function () { return { disabled: state.disabled }; }, isDisabled: function (s) { return !!state.disabled[s]; } },
    scanPlugins: function () { return { plugins: plugins }; },
    PLUGINS_DIR: 'plugins',
    PLUGINS_DEV_DIR: 'plugins_dev',
    readPluginAsset: function (dir, dev, slug, file) { state.assetCalls.push([slug, file]); return { file: file, code: 'code-of-' + slug }; },
    hijackBuiltins: {},
    argKey: argKey,
    log: function () { state.logs.push(Array.prototype.slice.call(arguments).join(' ')); }
  };
  const names = Object.keys(deps);
  const factory = new Function(names.join(','), code + '\nreturn { engineErrorFor: engineErrorFor, collectStartupScripts: collectStartupScripts, collectHijackRules: collectHijackRules, collectClientLaunchArgs: collectClientLaunchArgs };');
  const fns = factory.apply(null, names.map(function (n) { return deps[n]; }));
  return { state: state, plugins: plugins, fns: fns };
}

function engineFixtures() {
  const hijacks = { '3.1': { 'orpheus://orpheus/pub/hybrid/a.js': [{ type: 'replace', from: 'a', to: 'b' }] } };
  const good = { ok: true, slug: 'good', name: 'Good', apiVersion: 2, apiVersion2: true, permissions: ['client.hijack', 'client.launch'], hijacks: hijacks, startupScript: 'startup_script.js', launchArgs: ['--force-device-scale-factor=1.25'], engines: { ncm: '>=3.0.0', extrancm: '>=1.0.0' } };
  const bad = { ok: true, slug: 'bad', name: 'Bad', apiVersion: 2, permissions: ['client.hijack', 'client.launch'], hijacks: hijacks, startupScript: 'startup_script.js', launchArgs: ['--force-device-scale-factor=1.5'], engines: { extrancm: '>=99.0.0' } };
  const badApi = { ok: true, slug: 'badapi', name: 'BadApi', apiVersion: 2, permissions: ['client.hijack', 'client.launch'], hijacks: hijacks, startupScript: 'startup_script.js', launchArgs: ['--force-device-scale-factor=1.75'], engines: { api: '>=9.0.0' } };
  const noHijackPerm = { ok: true, slug: 'nohijack', name: 'NoHijack', apiVersion: 2, permissions: [], hijacks: hijacks, startupScript: null, launchArgs: [] };
  return { good: good, bad: bad, badApi: badApi, noHijackPerm: noHijackPerm };
}

test('engines 拦截：不满足的插件不进入 startup_script / hijacks / client.launchArgs', () => {
  const fx = engineFixtures();
  const env = loadEngines();
  env.plugins.push(fx.bad, fx.good, fx.badApi, fx.noHijackPerm);
  assert.match(env.fns.engineErrorFor(fx.bad), /需要 ExtraNCM/);
  assert.match(env.fns.engineErrorFor(fx.badApi), /需要 ExtraNCM API/);
  assert.equal(env.fns.engineErrorFor(fx.good), null);

  const scripts = env.fns.collectStartupScripts();
  assert.deepEqual(scripts.map(function (s) { return s.slug; }), ['good'], 'engines 不满足的插件不能执行 startup_script');
  assert.deepEqual(env.state.assetCalls.map(function (c) { return c[0]; }), ['good'], '不应读取不满足 engines 插件的 startup_script 资产');

  const rules = env.fns.collectHijackRules();
  assert.ok(rules.length > 0);
  assert.deepEqual(Array.from(new Set(rules.map(function (r) { return r.slug; }))), ['good'], 'engines 不满足或未声明 client.hijack 的插件不应产生 hijack 规则');

  const launch = env.fns.collectClientLaunchArgs();
  assert.deepEqual(launch, ['--force-device-scale-factor=1.25'], '只收集 engines 满足的插件 launchArgs');
  assert.ok(!launch.includes('--force-device-scale-factor=1.5'));
  assert.ok(!launch.includes('--force-device-scale-factor=1.75'));
});