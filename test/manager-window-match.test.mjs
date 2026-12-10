import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(root, 'scripts', 'manager-window.ps1'), 'utf8');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');

test('manager window matching is exact, not substring', () => {
  assert.match(script, /Title = 'ExtraNCM 管理器'/);
  assert.match(script, /StringComparison\.Ordinal/);
  assert.doesNotMatch(script, /\.IndexOf\(part\)/);
  assert.match(host, /string\.Equals\(sb\.ToString\(\), Title, StringComparison\.Ordinal\)/);
  assert.doesNotMatch(host, /IndexOf\("ExtraNCM"\)/);
});
