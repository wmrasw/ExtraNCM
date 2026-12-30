import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'launcher', 'ExtraNCMLauncher.cs'), 'utf8');

test('launcher: NOCANCEL / health / semver 回退不被回退', () => {
  assert.match(src, /\/NOCANCEL/);
  assert.match(src, /\/api\/health/);
  assert.match(src, /CompareVersionDirs/);
  assert.doesNotMatch(src, /OrderByDescending\s*\(\s*d\s*=>\s*d\s*,\s*StringComparer\.OrdinalIgnoreCase/);
});

test('launcher: 启动时补齐 SystemDrive / ProgramData，避免 %SystemDrive% 缓存目录落到 cwd', () => {
  assert.match(src, /EnsurePlatformEnvironment\(\);/);
  assert.match(src, /SetEnvironmentVariable\("SystemDrive"/);
  assert.match(src, /SetEnvironmentVariable\("ProgramData"/);
});
