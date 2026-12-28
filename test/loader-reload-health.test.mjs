import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/loader/index.mjs', 'utf8');

test('loader: main-frame navigation and external reload reset the health grace clock', () => {
  assert.match(
    source,
    /if \(m\.method === 'Page\.frameNavigated'[^\n]*\{[\s\S]{0,500}?loadAt = Date\.now\(\);/,
    'Page.frameNavigated should reset loadAt before proving the new document stuck'
  );
  const start = source.indexOf('reloadPage: async');
  assert.ok(start >= 0, 'reloadPage entry missing');
  const block = source.slice(start, source.indexOf('\n    stop: () =>', start));
  assert.match(block, /loadAt = Date\.now\(\);/, 'external reloadPage should reset loadAt explicitly');
});

// 同一 test 里顺带防回归：页面 reload 前必须先清 helper owner（旧页 loaded 上报有 200ms 防抖）。
{
  const mainSource = readFileSync('src/main.mjs', 'utf8');
  const firstReload = mainSource.indexOf('loader.reloadPage(reloadInfo.text)');
  const lastReload = mainSource.lastIndexOf('loader.reloadPage(reloadInfo.text)');
  assert.ok(firstReload > 0 && lastReload > 0, 'main reload call sites missing');
  assert.ok(mainSource.slice(0, firstReload).includes('releaseHelperResourcesBeforeReload(reason);'), 'dev-change reload must release helper owners first');
  assert.ok(mainSource.slice(0, lastReload).includes("releaseHelperResourcesBeforeReload('manual');"), 'manual reload must release helper owners first');
  const fn = mainSource.indexOf('function releaseHelperResourcesBeforeReload');
  assert.ok(fn >= 0);
  assert.match(mainSource.slice(fn, fn + 500), /releaseHelperResources\(\[\]\)/);
}
