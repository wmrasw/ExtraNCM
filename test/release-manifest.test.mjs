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
    writeFileSync(join(dir, 'packaging', 'ExtraNCM.iss'), '#define AppVersion "' + version + '"\n#define VersionInfoVersion "' + version + '.0"\n#define SourceDir "..\\dist\\portable\\ExtraNCM-" + AppVersion + "-win-x64"\n');
    mkdirSync(join(dir, 'docs', 'framework'), { recursive: true });
    writeFileSync(join(dir, 'README.md'), '当前最新发布 **' + version + '**\n| 最新发布 | **' + version + '** |\n');
    writeFileSync(join(dir, 'COMPATIBILITY.md'), '框架版本：ExtraNCM **' + version + '**\n');
    writeFileSync(join(dir, 'docs', 'framework', 'release.md'), version + ' 为当前发布版本。\n');
    writeFileSync(join(dir, 'docs', 'STATUS.md'), '| 框架版本 | **' + version + '** |\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [' + version + '] - 2026-01-01\n\n- release test entry.\n');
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

function writeReleaseFixture(dir, version, update) {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version }));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version, packages: { '': { version } } }));
  mkdirSync(join(dir, 'packaging'), { recursive: true });
  writeFileSync(join(dir, 'packaging', 'ExtraNCM.iss'), '#define AppVersion "' + version + '"\n#define VersionInfoVersion "' + version + '.0"\n#define SourceDir "..\\dist\\portable\\ExtraNCM-" + AppVersion + "-win-x64"\n');
  writeFileSync(join(dir, 'README.md'), '当前最新发布 **' + version + '**\n| 最新发布 | **' + version + '** |\n');
  writeFileSync(join(dir, 'COMPATIBILITY.md'), '框架版本：ExtraNCM **' + version + '**\n');
  mkdirSync(join(dir, 'docs', 'framework'), { recursive: true });
  writeFileSync(join(dir, 'docs', 'framework', 'release.md'), version + ' 为当前发布版本。\n');
  writeFileSync(join(dir, 'docs', 'STATUS.md'), '| 框架版本 | **' + version + '** |\n');
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [' + version + '] - 2026-01-01\n\n- release test entry.\n');
  writeFileSync(join(dir, 'update.json'), JSON.stringify(update, null, 2));
}

test('release: CHANGELOG 当前版本段缺失或为空时报错', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-release-changelog-'));
  try {
    const version = '1.2.3';
    writeReleaseFixture(dir, version, { version: '1.2.3', installer: {}, portable: {} });
    writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n\n- pending.\n');
    const missing = checkRelease(dir, { mode: 'source' });
    assert.equal(missing.ok, false);
    assert.ok(missing.errors.some((e) => e.indexOf('CHANGELOG 缺少当前版本段') >= 0), missing.errors.join('; '));
    writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [' + version + ']\n\n');
    const empty = checkRelease(dir, { mode: 'source' });
    assert.ok(empty.errors.some((e) => e.indexOf('CHANGELOG 当前版本段为空') >= 0), empty.errors.join('; '));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('release: full 模式校验 update.json 版本/URL/哈希/大小', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-release-full-'));
  const version = '1.2.3';
  const valid = {
    version,
    installer: { url: 'https://github.com/o/r/releases/download/v' + version + '/ExtraNCM-Setup-' + version + '.exe', sha256: 'a'.repeat(64), size: 10 },
    portable: { url: 'https://github.com/o/r/releases/download/v' + version + '/ExtraNCM-' + version + '-win-x64.zip', sha256: 'b'.repeat(64), size: 20 }
  };
  try {
    writeReleaseFixture(dir, version, valid);
    const ok = checkRelease(dir, { mode: 'full', updatePath: join(dir, 'update.json') });
    assert.equal(ok.ok, true, ok.errors.join('; '));
    const bad = JSON.parse(JSON.stringify(valid));
    bad.version = '9.9.9';
    bad.installer.url = 'http://example.com/setup.exe';
    bad.installer.sha256 = 'xyz';
    bad.installer.size = 0;
    delete bad.portable;
    writeFileSync(join(dir, 'update.json'), JSON.stringify(bad));
    const res = checkRelease(dir, { mode: 'full', updatePath: join(dir, 'update.json') });
    assert.equal(res.ok, false);
    const joined = res.errors.join('; ');
    assert.match(joined, /update\.json version 不一致/);
    assert.match(joined, /URL 不是 https/);
    assert.match(joined, /sha256 格式无效/);
    assert.match(joined, /size 无效/);
    assert.match(joined, /缺少 portable/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
