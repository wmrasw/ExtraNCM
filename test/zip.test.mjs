import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { safeUnzip, safeEntryRel } from '../src/shared/zip.mjs';

test('safe zip: 正常包和目录条目', () => {
  const zip = zipSync({ 'main.js': strToU8('ok'), 'assets/': new Uint8Array(0) });
  const entries = safeUnzip(zip);
  assert.equal(new TextDecoder().decode(entries['main.js']), 'ok');
});

test('safe zip: 拒绝非法路径和超限', () => {
  assert.equal(safeEntryRel('../evil.js'), null);
  assert.equal(safeEntryRel('/evil.js'), null);
  const big = zipSync({ 'main.js': strToU8('1234567890') });
  assert.throws(() => safeUnzip(big, { maxFile: 3 }), /单文件过大/);
  assert.throws(() => safeUnzip(big, { maxTotal: 3 }), /解压后过大/);
  assert.throws(() => safeUnzip(big, { maxEntries: 0 }), /文件数量过多/);
  assert.throws(() => safeUnzip(big, { maxCompressed: 2 }), /压缩包过大/);
  const traversal = zipSync({ '../evil.js': strToU8('bad') });
  assert.throws(() => safeUnzip(traversal), /非法路径/);
});
