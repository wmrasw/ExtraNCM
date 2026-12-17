import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemblyVersionFrom, writeAssemblyInfo } from '../scripts/assembly-info.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('exe 版本资源：包版本写入 AssemblyFileVersion/InformationalVersion/Product', () => {
  assert.equal(assemblyVersionFrom('1.1.0'), '1.1.0.0');
  assert.equal(assemblyVersionFrom('2.3.4-rc.1'), '2.3.4.0');
  assert.throws(() => assemblyVersionFrom('1.2'), /无法生成程序集版本/);
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-ver-'));
  try {
    const f = writeAssemblyInfo(join(dir, 'version.g.cs'), { title: 'ExtraNCM Launcher', description: 'ExtraNCM Launcher', version: '2.3.4' });
    const s = readFileSync(f, 'utf8');
    assert.equal(s.charCodeAt(0), 0xFEFF);
    assert.match(s, /AssemblyFileVersion\("2\.3\.4\.0"\)/);
    assert.match(s, /AssemblyInformationalVersion\("2\.3\.4"\)/);
    assert.match(s, /AssemblyProduct\("ExtraNCM"\)/);
    assert.match(s, /AssemblyDescription\("ExtraNCM Launcher"\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('三个 csc 构建都接入程序集版本资源（launcher / manager-host / helper）', () => {
  for (const f of ['build-portable.mjs', 'build-manager-host.mjs', 'build-helper.mjs']) {
    const s = readFileSync(join(root, 'scripts', f), 'utf8');
    assert.match(s, /writeAssemblyInfo\(/, f + ' 应调用 writeAssemblyInfo');
    assert.match(s, /versionInfo\b/, f + ' 应把版本源码文件加入 csc 参数');
  }
});
