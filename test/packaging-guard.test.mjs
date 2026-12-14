import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('构建脚本只结束 ExtraNCM 自己的 WebView2', () => {
  const src = readFileSync(join(root, 'scripts', 'build-manager-host.mjs'), 'utf8');
  assert.doesNotMatch(src, /taskkill[^\n]*msedgewebview2\.exe/i);
  assert.match(src, /--webview-exe-name=ExtraNCMManager\.exe/);
});

test('安装器排除便携版 README', () => {
  const iss = readFileSync(join(root, 'packaging', 'ExtraNCM.iss'), 'utf8');
  assert.match(iss, /Excludes: "README-便携版\.txt"/);
  assert.match(iss, /\[InstallDelete\]/);
});

test('launcher 强杀前校验进程名和目录边界', () => {
  const src = readFileSync(join(root, 'launcher', 'ExtraNCMLauncher.cs'), 'utf8');
  assert.match(src, /IsUnderDirectory/);
  assert.match(src, /proc\.ProcessName, "node"/);
  assert.doesNotMatch(src, /file\.StartsWith\(baseDir/);
});

test('host 大请求体有 413 与 sendRouteError', () => {
  const src = readFileSync(join(root, 'src', 'host', 'server.mjs'), 'utf8');
  assert.match(src, /function sendRouteError/);
  assert.match(src, /statusCode = 413/);
  assert.doesNotMatch(src, /raw \+= c/);
});
