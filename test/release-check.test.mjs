import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkRelease } from '../scripts/check-release.mjs';

const VERSION = '1.2.3';

function issWith({ appVersion = VERSION, versionInfo = VERSION + '.0', sourceDir = '"..\\dist\\portable\\ExtraNCM-" + AppVersion + "-win-x64"' } = {}) {
  return [
    appVersion === null ? '' : '#define AppVersion "' + appVersion + '"',
    versionInfo === null ? '' : '#define VersionInfoVersion "' + versionInfo + '"',
    sourceDir === null ? '' : '#define SourceDir ' + sourceDir,
    ''
  ].filter((line, i, all) => line !== '' || i === all.length - 1).join('\n');
}

function makeRoot(dir, iss) {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: VERSION }));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version: VERSION, packages: { '': { version: VERSION } } }));
  mkdirSync(join(dir, 'packaging'), { recursive: true });
  writeFileSync(join(dir, 'packaging', 'ExtraNCM.iss'), iss);
  mkdirSync(join(dir, 'docs', 'framework'), { recursive: true });
  writeFileSync(join(dir, 'README.md'), '当前最新发布 **' + VERSION + '**\n| 最新发布 | **' + VERSION + '** |\n');
  writeFileSync(join(dir, 'COMPATIBILITY.md'), '框架版本：ExtraNCM **' + VERSION + '**\n');
  writeFileSync(join(dir, 'docs', 'framework', 'release.md'), VERSION + ' 为当前发布版本。\n');
  writeFileSync(join(dir, 'docs', 'STATUS.md'), '| 框架版本 | **' + VERSION + '** |\n');
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## [' + VERSION + '] - 2026-01-01\n\n- release test entry.\n');
}

function withRoot(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-release-iss-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

function unresolvedErrors(dir) {
  return checkRelease(dir, { mode: 'source' }).errors;
}

test('release: Inno VersionInfoVersion 与 SourceDir 必须随当前版本/AppVersion 一致', () => {
  withRoot((dir) => {
    makeRoot(dir, issWith());
    const ok = checkRelease(dir, { mode: 'source' });
    assert.equal(ok.ok, true, ok.errors.join('; '));

    // VersionInfoVersion 必须是 x.y.z.0
    makeRoot(dir, issWith({ versionInfo: VERSION + '.9' }));
    const badVersionInfo = unresolvedErrors(dir);
    assert.ok(badVersionInfo.some((e) => e.includes('Inno VersionInfoVersion 不一致') && e.includes(VERSION + '.9')), badVersionInfo.join('; '));

    // SourceDir 写死旧版本（旧版 1.0.2 的回归场景）必须报错
    makeRoot(dir, issWith({ sourceDir: '"..\\dist\\portable\\ExtraNCM-1.0.2-win-x64"' }));
    const staleSource = unresolvedErrors(dir);
    assert.ok(staleSource.some((e) => e.includes('Inno SourceDir 与当前版本不一致') && e.includes('1.0.2')), staleSource.join('; '));

    // AppVersion 本身过期时，由 AppVersion 派生的 SourceDir 也会被指出不一致
    makeRoot(dir, issWith({ appVersion: '1.2.2', versionInfo: '1.2.2.0' }));
    const staleApp = unresolvedErrors(dir);
    assert.ok(staleApp.some((e) => e.includes('Inno AppVersion 不一致')), staleApp.join('; '));
    assert.ok(staleApp.some((e) => e.includes('Inno SourceDir 与当前版本不一致') && e.includes('1.2.2')), staleApp.join('; '));

    // 无法解析的表达式必须明确报错而不是静默通过
    makeRoot(dir, issWith({ sourceDir: '"..\\dist\\portable\\ExtraNCM-" + UnknownVersion + "-win-x64"' }));
    const broken = unresolvedErrors(dir);
    assert.ok(broken.some((e) => e.includes('Inno SourceDir 无法解析') && e.includes('UnknownVersion')), broken.join('; '));
  });
});

test('release: Inno VersionInfoVersion/SourceDir 缺失或格式异常时报错', () => {
  withRoot((dir) => {
    makeRoot(dir, '#define AppVersion "' + VERSION + '"\n');
    const missing = unresolvedErrors(dir);
    assert.ok(missing.some((e) => e.includes('Inno VersionInfoVersion 缺失')), missing.join('; '));
    assert.ok(missing.some((e) => e.includes('Inno SourceDir 无法解析: missing')), missing.join('; '));

    makeRoot(dir, '#define AppVersion "' + VERSION + '"\n#define VersionInfoVersion "' + VERSION + '.0"\n#define SourceDir "..\\dist\\portable\\ExtraNCM-1.2.3-win-x64"\n');
    const literal = checkRelease(dir, { mode: 'source' });
    assert.equal(literal.ok, true, literal.errors.join('; '));

    makeRoot(dir, '#define AppVersion "' + VERSION + '"\n#define VersionInfoVersion "' + VERSION + '.0"\n#define SourceDir "..\\dist\\portable\\ExtraNCM-" +\n');
    const malformed = unresolvedErrors(dir);
    assert.ok(malformed.some((e) => e.includes('Inno SourceDir 无法解析') && e.includes('trailing +')), malformed.join('; '));
  });
});
