import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 防止以后把 PowerShell / tasklist 同步调用重新引入 host 热路径。
test('performance guard: no execFileSync in host hot paths', () => {
  const source = readFileSync(new URL('../src/main.mjs', import.meta.url), 'utf8');
  assert.equal(source.includes('execFileSync'), false, 'main.mjs 不应再使用 execFileSync');
  assert.match(source, /async function runManagerAction/);
  assert.match(source, /async function openFolder/);
  assert.match(source, /async function setWindowRoundedCorner/);
});
