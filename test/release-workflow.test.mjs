import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(join(ROOT, '.github', 'workflows', name), 'utf8');
const release = read('release.yml');
const dryRun = read('release-dry-run.yml');
const windows = read('windows.yml');
const ci = read('ci.yml');

const MASTER_GUARD = /refs\/heads\/master/;
const GUARD_FAILS = /guard:[\s\S]*?refs\/heads\/master[\s\S]*?exit 1/;

test('release workflow: 仅 master（guard 失败即红）、可串行、构建与发布同一 SHA', () => {
  assert.match(release, /concurrency:\s*\n\s+group: release-/);
  assert.match(release, /jobs:\s*\n\s+guard:/);
  assert.match(release, MASTER_GUARD);
  assert.match(release, GUARD_FAILS, 'guard 必须在非 master 时以非 0 退出，而不是 job 级 if 静默跳过');
  assert.match(release, /build:\s*\n\s+needs: guard/);
  assert.doesNotMatch(release, /if: github\.ref == 'refs\/heads\/master'/, '不能用 job 级 if 跳过：跳过会让 run 显示绿色');
  assert.match(release, /ref: \$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(release, /ref: master/);

  assert.match(dryRun, /concurrency:\s*\n\s+group: release-/);
  assert.match(dryRun, /jobs:\s*\n\s+guard:/);
  assert.match(dryRun, MASTER_GUARD);
  assert.match(dryRun, GUARD_FAILS);
  assert.match(dryRun, /dry-run:\s*\n\s+needs: guard/);
  assert.doesNotMatch(dryRun, /^\s+publish:/m, 'dry-run workflow 不得包含发布 job');
});

test('release workflow: 发布门禁、权限与资产顺序', () => {
  const defaultDry = release.slice(release.indexOf('dry_run:'), release.indexOf('permissions:'));
  assert.match(defaultDry, /default: true/);
  const beforeJobs = release.slice(0, release.indexOf('jobs:'));
  assert.match(beforeJobs, /permissions:\s*\n\s+contents: read/);
  assert.doesNotMatch(beforeJobs, /contents: write/, 'contents: write 只能授予 publish job');
  const publishJob = release.slice(release.indexOf('publish:'));
  assert.match(publishJob, /permissions:\s*\n\s+contents: write/);
  assert.match(publishJob, /environment: release/);
  assert.match(publishJob, /if: \$\{\{ !inputs\.dry_run \}\}/);
  assert.match(release, /name: Validate[\s\S]*?npm run build:examples/);
  assert.match(release, /gh release create[^\n]*--draft[^\n]*SHA256SUMS\.txt|gh release create[^\n]*SHA256SUMS\.txt[^\n]*--draft/);
  const verifyAt = release.indexOf('Verify asset digests');
  const publishAt = release.indexOf('Publish release');
  const updateAt = release.indexOf('Commit update.json');
  assert.ok(verifyAt > 0 && publishAt > verifyAt, '资产 digest 校验必须在正式发布前');
  assert.ok(updateAt > publishAt, 'update.json 必须在 Release 发布后最后提交');
  assert.match(release, /git commit -s -m "release: update manifest/);
});

test('CI/Windows/Release/Release dry-run 均验证示例构建，默认权限只读，构建固定 Inno 版本', () => {
  for (const [name, wf] of [['release.yml', release], ['release-dry-run.yml', dryRun], ['windows.yml', windows], ['ci.yml', ci]]) {
    assert.match(wf, /npm run build:examples/, name);
  }
  for (const [name, wf] of [['release.yml', release], ['release-dry-run.yml', dryRun], ['windows.yml', windows]]) {
    assert.match(wf, /choco install innosetup --version=6\.7\.1 --no-progress -y/, name + ' 应固定 Inno Setup 6.7.1');
  }
  for (const [name, wf] of [['ci.yml', ci], ['windows.yml', windows], ['release-dry-run.yml', dryRun]]) {
    const beforeJobs = wf.slice(0, wf.indexOf('jobs:'));
    assert.match(beforeJobs, /permissions:\s*\n\s+contents: read/, name);
    assert.doesNotMatch(beforeJobs, /contents: write/, name);
  }
});
