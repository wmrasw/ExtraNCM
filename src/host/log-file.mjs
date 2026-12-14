// host 常驻日志：异步追加、按大小轮转、基础脱敏
import { mkdir, appendFile, rename, stat, unlink, readFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LINE = 4000;

export function redactLogLine(raw) {
  let line = String(raw == null ? '' : raw).replace(/[\r\n]+/g, ' ').slice(0, MAX_LINE);
  line = line.replace(/\b(token|secret|password|authorization|api[_-]?key)\b(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[redacted]');
  line = line.replace(/([?&](?:token|key|secret)=)[^&\s]+/gi, '$1[redacted]');
  line = line.replace(/x-extrancm-token\s*[:=]\s*\S+/gi, 'x-extrancm-token: [redacted]');
  return line;
}

export function createFileLogger(options = {}) {
  const dir = String(options.dir || '');
  const maxBytes = Number(options.maxBytes) || 5 * 1024 * 1024;
  const maxFiles = Math.max(1, Math.min(10, Number(options.maxFiles) || 3));
  if (!dir) throw new Error('日志目录不能为空');
  const file = join(dir, 'extrancm.log');
  let initialized = false;
  let size = 0;
  let queue = Promise.resolve();

  async function ensure() {
    if (initialized) return;
    await mkdir(dir, { recursive: true });
    try { size = (await stat(file)).size; } catch (e) { size = 0; }
    initialized = true;
  }

  async function rotate() {
    for (let i = maxFiles - 1; i >= 1; i--) {
      const dst = file + '.' + (i + 1);
      const src = file + '.' + i;
      try { await unlink(dst); } catch (e) {}
      try { await rename(src, dst); } catch (e) {}
    }
    try { await unlink(file + '.1'); } catch (e) {}
    try { await rename(file, file + '.1'); } catch (e) {}
    size = 0;
  }

  function write(raw) {
    const line = redactLogLine(raw);
    queue = queue.then(async function () {
      await ensure();
      const bytes = Buffer.byteLength(line + '\n', 'utf8');
      if (size > 0 && size + bytes > maxBytes) await rotate();
      await appendFile(file, line + '\n', 'utf8');
      size += bytes;
    }).catch(function () {});
    return queue;
  }

  async function tail(limit) {
    await queue;
    const n = Math.max(1, Math.min(1000, Number(limit) || 300));
    let text = '';
    try { text = await readFile(file, 'utf8'); } catch (e) {}
    if (text.split(/\r?\n/).filter(Boolean).length < n) {
      try { const older = readFileSync(file + '.1', 'utf8'); text = older + text; } catch (e) {}
    }
    const lines = text.split(/\r?\n/).filter(Boolean);
    return { path: file, lines: lines.slice(-n) };
  }

  async function flush() { await queue; }

  return { dir: dir, path: file, write: write, tail: tail, flush: flush };
}
