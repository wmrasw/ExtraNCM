import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

async function loadApi() {
  globalThis.location = { search: '' };
  return import(pathToFileURL(join(root, 'ui', 'src', 'api.js')).href);
}

test('api.js keeps host error text for non-2xx responses', async () => {
  const api = await loadApi();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ ok: false, error: 'bad token' }) });
    await assert.rejects(() => api.apiGet('/api/snapshot'), /HTTP 401：bad token/);
    globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => 'Internal Server Error\nstack' });
    await assert.rejects(() => api.apiGet('/api/snapshot'), /HTTP 500：Internal Server Error stack/);
    // 成功路径仍返回 JSON（错误体读取不能影响正常响应）。
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, result: 1 }) });
    assert.deepEqual(await api.apiGet('/api/snapshot'), { ok: true, result: 1 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('UI audit fixes are wired: controlled search + market load token guard', () => {
  assert.match(app, /value=\{q\} onChange=\{\(v\) => setQ\(v\)\}/);
  assert.match(app, /const marketReqRef = useRef\(0\)/);
  assert.match(app, /const token = \+\+marketReqRef\.current/);
  assert.match(app, /if \(token !== marketReqRef\.current\) return;/);
});

test('OO restart guidance distinguishes closed Open Orpheus from old adapter capability', () => {
  assert.match(app, /if \(oo\.controlAvailable === false\) \{/);
  assert.match(app, /Open Orpheus 未运行，或兼容层插件已停用\/尚未完成注入；请先启动 Open Orpheus 后重试。/);
  assert.match(app, /Open Orpheus 控制通道不可用（' \+ \(oo\.controlReason \|\| '未知原因'\)/);
  assert.match(app, /当前兼容层插件不支持重启（需要 alpha\.6 或更新）；请先在 Orpheus 页更新兼容层插件/);
  assert.match(app, /ctx\.openOrpheus\.controlReason === 'no-control-file'/);
  assert.match(app, /Open Orpheus 未运行，或兼容层插件已停用\/尚未完成注入。插件状态按未加载显示/);
});

test('OO hijack restart prompt uses hijackRestartRequired and reuses restartClient', () => {
  assert.match(app, /const hijackRestartPending = useMemo/);
  assert.match(app, /p\.hijackRestartRequired/);
  assert.match(app, /setHijackRestartPromptOpen\(Boolean\(hijackRestartKey\)\)/);
  assert.match(app, /visible=\{hijackRestartPromptOpen && hijackRestartPending\.length > 0\}/);
  assert.match(app, /Hijack 规则尚未生效：/);
  assert.match(app, /需要重启 Open Orpheus 以应用 Hijack/);
  assert.match(app, /该插件的 Hijack 规则尚未进入本轮 Open Orpheus 注入/);
  assert.match(app, /setHijackRestartPromptOpen\(false\); restartClient\(\)/);
});

test('config tab is gated until the client is attached (no stale config page or iframe)', () => {
  assert.match(app, /const configGate = view === 'config' && !!ctx && !ctx\.attached;/);
  assert.match(app, /const fullConfigPage = view === 'config' && !configGate &&/);
  assert.match(app, /const configGateMessage = isOpenOrpheusMode/);
  assert.match(app, /打开客户端后才能配置插件。请先启动客户端并等待插件加载，配置页会自动恢复。/);
  assert.match(app, /客户端正在运行，但尚未完成插件注入。请点右上角「以注入模式重启」后再配置插件。/);
  assert.match(app, /const configGateView = \(/);
  assert.match(app, /const configView = configGate \? configGateView : selectedConfig \?/);
  assert.match(app, /view === 'config' && !configGate\)\) \? <Input\.Search/);
  assert.match(app, /请先打开客户端/);
});


test('OO toggle applies optimistic local state and gives clear 503 guidance', () => {
  assert.ok(app.includes("setPlugins((prev) => prev.map((x) => (x.slug === p.slug ? Object.assign({}, x, { disabled: next }) : x)));"));
  assert.ok(app.includes("if (msg.indexOf('HTTP 503') === 0) notify.error('无法切换插件：Open Orpheus 未运行或尚未完成注入。请先启动 Open Orpheus 后再试。');"));
  assert.ok(app.includes('scheduleHostReload([1000, 3000]);'));
});


test('OO diagnostics availability alert renders once (reason kept as a data row)', () => {
  const start = app.indexOf('function OpenOrpheusDiagnosticsView');
  const end = app.indexOf('function DiagnosticsView', start);
  assert.ok(start >= 0 && end > start);
  const diag = app.slice(start, end);
  assert.doesNotMatch(diag, /oo\.available === false \? <Alert/);
  assert.doesNotMatch(diag, /control\.available === false \? <Alert/);
  assert.match(diag, /label="不可用原因"/);
  assert.match(app, /ctx\.openOrpheus\.message \|\| 'Open Orpheus 暂不可用/);
});
