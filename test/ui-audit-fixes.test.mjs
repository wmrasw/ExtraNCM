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
