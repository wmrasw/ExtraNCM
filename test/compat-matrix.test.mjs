import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCompatibilityMatrix } from '../scripts/build-matrix.mjs';

test('compat-matrix: 生成带元数据的 Markdown', () => {
  const md = buildCompatibilityMatrix({
    generatedAt: '2026-01-01T00:00:00.000Z',
    frameworkVersion: '0.12.0',
    gitCommit: 'abc1234',
    clientVersion: '3.1.44.205670',
    source: 'https://example.com/',
    total: 2, passed: 1, failed: 1,
    results: [
      { slug: 'a', ok: true, version: '1.0.0', loaded: true },
      { slug: 'b', ok: false, version: '2.0.0', error: 'boom | bad' }
    ]
  });
  assert.match(md, /框架版本 \| 0\.12\.0/);
  assert.match(md, /3\.1\.44\.205670/);
  assert.match(md, /\| a \| ✅/);
  assert.match(md, /\| b \| ❌/);
  assert.match(md, /1 \/ 2 通过/);
  assert.match(md, /boom \\| bad/);
});
