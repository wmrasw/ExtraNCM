import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkRelease } from '../scripts/check-release.mjs';

test('release: source 版本与 package/iss 一致', () => {
  const r = checkRelease(undefined, { mode: 'source' });
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.match(r.version, /^\d+\.\d+\.\d+$/);
});

test('release: 文档事实源当前版本必须与 package 一致', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-release-docs-'));
  try {
    const version = '1.2.3';
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version }));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version, packages: { '': { version } } }));
    mkdirSync(join(dir, 'packaging'), { recursive: true });
    writeFileSync(join(dir, 'packaging', 'ExtraNCM.iss'), '#define AppVersion "' + version + '"\n');
    mkdirSync(join(dir, 'docs', 'framework'), { recursive: true });
    writeFileSync(join(dir, 'README.md'), '当前最新发布 **' + version + '**\n| 最新发布 | **' + version + '** |\n');
    writeFileSync(join(dir, 'COMPATIBILITY.md'), '框架版本：ExtraNCM **' + version + '**\n');
    writeFileSync(join(dir, 'docs', 'framework', 'release.md'), version + ' 为当前发布版本。\n');
    writeFileSync(join(dir, 'docs', 'STATUS.md'), '| 框架版本 | **' + version + '** |\n');
    const ok = checkRelease(dir, { mode: 'source' });
    assert.equal(ok.ok, true, ok.errors.join('; '));
    // 任一事实源落后都必须报错
    writeFileSync(join(dir, 'docs', 'STATUS.md'), '| 框架版本 | **9.9.9** |\n');
    const bad = checkRelease(dir, { mode: 'source' });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => e.indexOf('STATUS 框架版本') >= 0 && e.indexOf('9.9.9') >= 0), bad.errors.join('; '));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('release: source 模式允许 update.json 落后，但版本必须匹配', () => {
  const source = checkRelease(undefined, { mode: 'source' });
  const ok = checkRelease(undefined, { mode: 'source', expectVersion: source.version });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  const bad = checkRelease(undefined, { mode: 'source', expectVersion: '9.9.9' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.indexOf('期望版本') >= 0));
});
