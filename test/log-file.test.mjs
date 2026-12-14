import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFileLogger, redactLogLine } from '../src/host/log-file.mjs';

test('log-file: 写入、轮转、脱敏和 tail', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-log-'));
  try {
    const logger = createFileLogger({ dir, maxBytes: 80, maxFiles: 2 });
    logger.write('first token=abc');
    logger.write('second line');
    logger.write('third secret: xyz');
    logger.write('fourth line that makes rotation happen');
    await logger.flush();
    const files = readdirSync(dir).sort();
    assert.ok(files.indexOf('extrancm.log') >= 0);
    const all = files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
    assert.match(all, /\[redacted\]/);
    assert.doesNotMatch(all, /token=abc/);
    const tail = await logger.tail(2);
    assert.equal(tail.lines.length, 2);
    assert.equal(tail.path, join(dir, 'extrancm.log'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('log-file: 单行截断', () => {
  assert.ok(redactLogLine('x'.repeat(10000)).length <= 4000);
  assert.match(redactLogLine('authorization: Bearer abc'), /\[redacted\]/);
});
