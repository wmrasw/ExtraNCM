import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('header safe-mode label/switch/button are direct Space children so gaps apply', () => {
  const safeAt = app.indexOf('ncm-safe-label');
  assert.ok(safeAt > 0);
  const start = app.lastIndexOf('<Space>', safeAt);
  const end = app.indexOf('</Space>', safeAt);
  assert.ok(start >= 0 && end > start);
  const block = app.slice(start, end);
  assert.ok(!block.includes('<>'), 'fragment collapses Space items and removes the gap');
  assert.ok(block.includes("{!isOpenOrpheusMode ? <span key=\"safe-label\" className=\"ncm-muted ncm-safe-label\">安全模式</span> : null}"));
  assert.ok(block.includes("{!isOpenOrpheusMode ? <Switch key=\"safe-mode\""));
  assert.ok(block.includes("{isOpenOrpheusMode ? '重启客户端' : '以注入模式重启'}"));
});
