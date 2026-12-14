import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { atomicWriteFileSync, writeStreamAtomic } from '../src/host/atomic.mjs';

test('atomic: 同步写替换旧文件且不留下临时文件', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-atomic-'));
  try {
    const file = join(dir, 'config.json');
    writeFileSync(file, 'old');
    atomicWriteFileSync(file, 'new');
    assert.equal(readFileSync(file, 'utf8'), 'new');
    assert.deepEqual(readdirSync(dir), ['config.json']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('atomic: 流式写成功替换，失败保留旧文件', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-atomic-'));
  try {
    const file = join(dir, 'data.bin');
    writeFileSync(file, 'old');
    const ok = await writeStreamAtomic(file, Readable.from([Buffer.from('new')]), 1024);
    assert.deepEqual(ok, { ok: true, bytes: 3 });
    assert.equal(readFileSync(file, 'utf8'), 'new');
    await assert.rejects(writeStreamAtomic(file, Readable.from([Buffer.alloc(16)]), 4), /file too large/);
    assert.equal(readFileSync(file, 'utf8'), 'new');
    assert.ok(readdirSync(dir).every((n) => !n.includes('.tmp-')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
