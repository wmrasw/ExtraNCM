import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBuildCommit, writeBuildInfo } from '../scripts/build-info.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
const notice = readFileSync(join(root, 'NOTICE'), 'utf8');
const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
const portable = readFileSync(join(root, 'scripts', 'build-portable.mjs'), 'utf8');

test('build-info: env commit wins, invalid env falls back safely', () => {
  assert.equal(resolveBuildCommit({ EXTRANCM_BUILD_COMMIT: 'ABCDEF1234567' }, tmpdir()), 'abcdef1234567');
  const tmp = mkdtempSync(join(tmpdir(), 'extrancm-bi-'));
  try {
    assert.equal(resolveBuildCommit({ EXTRANCM_BUILD_COMMIT: 'not-a-sha' }, tmp), '');
    assert.equal(resolveBuildCommit({}, tmp), '');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('build-info: falls back to git HEAD in a git checkout', () => {
  const commit = resolveBuildCommit({}, root);
  assert.match(commit, /^[0-9a-f]{40}$/);
});

test('build-info: writeBuildInfo writes build/build-info.json', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'extrancm-bi-w-'));
  try {
    const now = new Date('2026-01-02T03:04:05.000Z');
    const info = writeBuildInfo({ rootDir: tmp, env: { EXTRANCM_BUILD_COMMIT: '0123456789abcdef0123456789abcdef01234567' }, now });
    assert.equal(info.commit, '0123456789abcdef0123456789abcdef01234567');
    assert.equal(info.shortCommit, '0123456');
    assert.equal(info.builtAt, '2026-01-02T03:04:05.000Z');
    const disk = JSON.parse(readFileSync(join(tmp, 'build', 'build-info.json'), 'utf8'));
    assert.deepEqual(disk, info);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('about page: build commit row/link, wmrasw copyright and Bilibili button wired', () => {
  assert.match(app, /\['构建提交', buildCommitNode\]/);
  assert.match(app, /appInfo\.buildCommit/);
  assert.match(app, /https:\/\/github\.com\/wmrasw\/ExtraNCM\/commit\//);
  assert.match(app, /© 2026 wmrasw · Apache License 2\.0/);
  assert.doesNotMatch(app, /ExtraNCM contributors/);
  assert.match(app, /开发者B站主页/);
  assert.match(app, /https:\/\/space\.bilibili\.com\/384790552/);
  assert.match(notice, /Copyright 2026 wmrasw/);
  assert.doesNotMatch(notice, /ExtraNCM contributors/);
  assert.match(main, /readBuildInfo\(\)/);
  assert.match(main, /buildCommit: String\(readBuildInfo\(\)\.commit \|\| ''\)/);
  assert.match(portable, /build-info\.json/);
});

test('CI build workflows inject EXTRANCM_BUILD_COMMIT=github.sha', () => {
  for (const wf of ['release.yml', 'release-dry-run.yml', 'windows.yml']) {
    const text = readFileSync(join(root, '.github', 'workflows', wf), 'utf8');
    assert.match(text, /EXTRANCM_BUILD_COMMIT: \$\{\{ github\.sha \}\}/, wf);
  }
});
