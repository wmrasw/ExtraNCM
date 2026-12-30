import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUNTIME_SCRIPTS } from '../scripts/build-portable.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('构建脚本只结束 ExtraNCM 自己的 WebView2', () => {
  const src = readFileSync(join(root, 'scripts', 'build-manager-host.mjs'), 'utf8');
  assert.doesNotMatch(src, /taskkill[^\n]*msedgewebview2\.exe/i);
  assert.match(src, /--webview-exe-name=ExtraNCMManager\.exe/);
});

test('便携包带精简 README，安装器排除并清理旧版残留', () => {
  const iss = readFileSync(join(root, 'packaging', 'ExtraNCM.iss'), 'utf8');
  assert.match(iss, /Excludes: "README-便携版\.txt"/);
  assert.match(iss, /\[InstallDelete\][\s\S]*?Type: files; Name: "\{app\}\\README-便携版\.txt"/);
  const bp = readFileSync(join(root, 'scripts', 'build-portable.mjs'), 'utf8');
  assert.match(bp, /writeFileSync\(join\(OUT, 'README-便携版\.txt'\), portableReadme\(\), 'utf8'\)/);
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


test('便携/安装包包含 host 运行时 PowerShell 脚本', () => {
  const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
  const refs = [...new Set([...main.matchAll(/join\(ROOT, 'scripts', '([^']+\.ps1)'\)/g)].map((m) => m[1]))].sort();
  assert.ok(refs.length >= 3, '应至少有 focus-client / manager-window / open-folder 三个运行时脚本');
  assert.deepEqual([...RUNTIME_SCRIPTS].sort(), refs);
  const bp = readFileSync(join(root, 'scripts', 'build-portable.mjs'), 'utf8');
  assert.match(bp, /for \(const f of RUNTIME_SCRIPTS\) copyFile/);
});


test('打开目录脚本等待新 Explorer 窗口并置前（含 UTF-8 BOM）', () => {
  const ps = readFileSync(join(root, 'scripts', 'open-folder.ps1'), 'utf8');
  assert.equal(ps.charCodeAt(0), 0xFEFF, 'Windows PowerShell 5.1 需要 BOM 才能正确读取中文注释/字符串');
  assert.match(ps, /Cabinets\(\)/);
  assert.match(ps, /\$via = 'newwindow'/);
  assert.match(ps, /GetForegroundWindow\(\) == found/);
  assert.match(ps, /AddMilliseconds\(6000\)/);
});
