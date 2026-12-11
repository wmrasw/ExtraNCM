import { unzipSync } from 'fflate';

const DEFAULTS = {
  maxCompressed: 64 * 1024 * 1024,
  maxEntries: 4096,
  maxFile: 64 * 1024 * 1024,
  maxTotal: 256 * 1024 * 1024
};

export function safeEntryRel(name) {
  const rel = String(name || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!rel || rel.endsWith('/')) return null;
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) return null;
  const parts = rel.split('/');
  if (parts.some((p) => p === '..' || p === '')) return null;
  return rel;
}

export function safeUnzip(buffer, options) {
  const opts = Object.assign({}, DEFAULTS, options || {});
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  if (input.byteLength > opts.maxCompressed) throw new Error('压缩包过大');
  let count = 0;
  let total = 0;
  let bad = null;
  let entries;
  try {
    entries = unzipSync(input, {
      filter(info) {
        count += 1;
        if (count > opts.maxEntries) { bad = '压缩包文件数量过多'; return false; }
        const rawName = String(info && info.name || '').replace(/\\/g, '/');
        if (rawName.endsWith('/')) return true; // 目录条目
        const name = safeEntryRel(rawName);
        if (!name) { bad = '压缩包包含非法路径: ' + String(info && info.name); return false; }
        const size = Number(info && info.originalSize) || 0;
        if (size > opts.maxFile) { bad = '压缩包单文件过大: ' + name; return false; }
        total += size;
        if (total > opts.maxTotal) { bad = '压缩包解压后过大'; return false; }
        if (typeof opts.filter === 'function') {
          try { if (!opts.filter(info)) return false; }
          catch (e) { bad = String((e && e.message) || e); return false; }
        }
        return true;
      }
    });
  } catch (e) {
    throw new Error('压缩包解析失败: ' + String((e && e.message) || e));
  }
  if (bad) throw new Error(bad);
  return entries;
}