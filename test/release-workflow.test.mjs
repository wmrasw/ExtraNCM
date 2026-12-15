import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const release = readFileSync('.github/workflows/release.yml', 'utf8');
const dryRun = readFileSync('.github/workflows/release-dry-run.yml', 'utf8');
const windows = readFileSync('.github/workflows/windows.yml', 'utf8');
const ci = readFileSync('.github/workflows/ci.yml', 'utf8');

test('release workflow: 仅 master、可串行、构建与发布同一 SHA', () => {
  assert.match(release, /concurrency:\s*\n\s+group: release-/);
  assert.match(release, /if: github\.ref == 'refs\/heads\/master'/);
  assert.match(release, /ref: \$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(release, /ref: master/);
});

test('release workflow: 发布门禁与资产顺序', () => {
  const defaultDry = release.slice(release.indexOf('dry_run:'), release.indexOf('permissions:'));
  assert.match(defaultDry, /default: true/);
  assert.match(release, /environment: release/);
  assert.match(release, /name: Validate[\s\S]*?npm run build:examples/);
  assert.match(release, /gh release create[^\n]*--draft[^\n]*SHA256SUMS\.txt|gh release create[^\n]*SHA256SUMS\.txt[^\n]*--draft/);
  const verifyAt = release.indexOf('Verify asset digests');
  const publishAt = release.indexOf('Publish release');
  const updateAt = release.indexOf('Commit update.json');
  assert.ok(verifyAt > 0 && publishAt > verifyAt, '资产 digest 校验必须在正式发布前');
  assert.ok(updateAt > publishAt, 'update.json 必须在 Release 发布后最后提交');
  assert.match(release, /git commit -s -m "release: update manifest/);
});

test('CI/Windows/Release 均验证示例构建', () => {
  for (const wf of [dryRun, windows, ci]) assert.match(wf, /npm run build:examples/);
});
