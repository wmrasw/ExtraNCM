import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import {
  executablePathsFromNestedArchives,
  executablePathsFromEntryMap,
  executablePathsFromZipBuffer,
  executablePathsFromArchive
} from '../src/host/plugin-executables.mjs';

const exe = new Uint8Array([0x4d, 0x5a, 0x00, 0x00]);

test('plugin-executables: 损坏的嵌套归档被跳过，其他归档仍扫描', () => {
  const good = zipSync({ 'tool.exe': exe });
  assert.deepEqual(executablePathsFromNestedArchives([
    { path: 'broken.zip', buffer: new Uint8Array([1, 2, 3, 4]) },
    { path: 'empty.zip', buffer: new Uint8Array(0) },
    { path: 'ok.zip', buffer: good }
  ]), ['ok.zip!/tool.exe']);
});

test('plugin-executables: 深度上限可配置', () => {
  const deep = zipSync({ 'deep.exe': exe });
  const outer = zipSync({ 'deeper.zip': deep });
  const archives = [{ path: 'outer.zip', buffer: outer }];
  assert.deepEqual(executablePathsFromNestedArchives(archives, { depth: 1 }), []);
  assert.deepEqual(executablePathsFromNestedArchives(archives, { depth: 2 }), ['outer.zip!/deeper.zip!/deep.exe']);
});

test('plugin-executables: 归档数量 / 单归档大小 / 累计大小上限生效', () => {
  const z = zipSync({ 'h.exe': exe });
  const items = (n) => Array.from({ length: n }, (_, i) => ({ path: `a${i}.zip`, buffer: z }));
  assert.deepEqual(executablePathsFromNestedArchives(items(4), { archives: 2 }), ['a0.zip!/h.exe', 'a1.zip!/h.exe']);
  assert.deepEqual(executablePathsFromNestedArchives(items(1), { archiveBytes: z.byteLength - 1 }), []);
  assert.deepEqual(executablePathsFromNestedArchives(items(2), { totalBytes: z.byteLength }), ['a0.zip!/h.exe']);
  assert.deepEqual(executablePathsFromNestedArchives(items(2), { totalBytes: z.byteLength * 2 }), ['a0.zip!/h.exe', 'a1.zip!/h.exe']);
});

test('plugin-executables: 条目表与 zip 缓冲区入口共享嵌套扫描与预算', () => {
  const inner = zipSync({ 'helper.exe': exe });
  const outer = Buffer.from(zipSync({
    'manifest.json': strToU8('{}'),
    'top.exe': exe,
    'nested.zip': inner
  }));
  const entryMap = {
    'manifest.json': strToU8('{}'),
    'top.exe': exe,
    'nested.zip': inner
  };
  assert.deepEqual(executablePathsFromEntryMap(entryMap), ['top.exe', 'nested.zip!/helper.exe']);
  assert.deepEqual(executablePathsFromEntryMap(entryMap, { archives: 0 }), ['top.exe']);
  assert.deepEqual(executablePathsFromEntryMap(entryMap, { archiveBytes: inner.byteLength - 1 }), ['top.exe']);
  assert.deepEqual(executablePathsFromZipBuffer(outer), ['top.exe', 'nested.zip!/helper.exe']);
  assert.deepEqual(executablePathsFromZipBuffer(outer, { archives: 0 }), ['top.exe']);
  assert.deepEqual(executablePathsFromZipBuffer(Buffer.from('not a zip')), []);
  assert.deepEqual(executablePathsFromArchive(['top.exe'], [{ path: 'nested.zip', buffer: inner }]), ['top.exe', 'nested.zip!/helper.exe']);
});
