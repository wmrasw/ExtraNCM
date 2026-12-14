// 原子写：同目录临时文件 + rename，避免截断旧文件
import { createWriteStream, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';

function tempPath(file) {
  return join(dirname(file), '.' + String(file).split(/[\\/]/).pop() + '.tmp-' + process.pid + '-' + randomBytes(4).toString('hex'));
}

export function atomicWriteFileSync(file, data) {
  const target = String(file);
  mkdirSync(dirname(target), { recursive: true });
  const tmp = tempPath(target);
  try {
    writeFileSync(tmp, data);
    renameSync(tmp, target);
    return true;
  } catch (e) {
    try { rmSync(tmp, { force: true }); } catch (e2) {}
    throw e;
  }
}

export async function writeStreamAtomic(file, readable, limitBytes) {
  const target = String(file);
  mkdirSync(dirname(target), { recursive: true });
  const tmp = tempPath(target);
  let received = 0;
  const limit = Number(limitBytes) || 768 * 1024 * 1024;
  const limiter = new Transform({
    transform(chunk, enc, cb) {
      received += chunk.length;
      if (received > limit) { cb(new Error('file too large')); return; }
      cb(null, chunk);
    }
  });
  try {
    await pipeline(readable, limiter, createWriteStream(tmp));
    renameSync(tmp, target);
    return { ok: true, bytes: received };
  } catch (e) {
    try { readable.destroy(); } catch (e2) {}
    try { rmSync(tmp, { force: true }); } catch (e2) {}
    throw e;
  }
}
