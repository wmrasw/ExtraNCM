// v2 pickFile 的 accept 解析、对话框过滤和文件名校验
import { basename } from 'node:path';
import { randomBytes } from 'node:crypto';

const MIME_EXT = {
  'image/*': ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'],
  'audio/*': ['mp3', 'flac', 'wav', 'ogg', 'm4a', 'aac', 'opus', 'wma'],
  'video/*': ['mp4', 'webm', 'mkv', 'mov', 'avi'],
  'font/*': ['ttf', 'otf', 'woff', 'woff2'],
  'text/*': ['txt', 'md', 'json', 'log']
};
const MAX_ACCEPT = 12;
const MAX_BYTES = 256 * 1024 * 1024;

export function normalizeAccept(input) {
  if (!Array.isArray(input) || !input.length) throw new Error('accept 必须是必填数组');
  if (input.length > MAX_ACCEPT) throw new Error('accept 条目过多');
  const extensions = new Set();
  let all = false;
  for (const raw of input) {
    const item = String(raw || '').trim().toLowerCase();
    if (!item) continue;
    if (item === '*/*') { all = true; continue; }
    if (MIME_EXT[item]) { for (const ext of MIME_EXT[item]) extensions.add(ext); continue; }
    if (/^\.[a-z0-9]{1,12}$/.test(item)) { extensions.add(item.slice(1)); continue; }
    throw new Error('不支持的 accept: ' + item);
  }
  if (!all && !extensions.size) throw new Error('accept 没有有效条目');
  return { all, extensions };
}

export function buildDialogFilter(accept) {
  if (accept.all) return '所有文件 (*.*)|*.*';
  const exts = Array.from(accept.extensions).sort();
  const patterns = exts.map(function (e) { return '*.' + e; }).join(';');
  return '支持的文件 (' + patterns + ')|' + patterns;
}

export function extensionAllowed(fileName, accept) {
  if (accept.all) return true;
  const ext = String(basename(String(fileName || ''))).toLowerCase().split('.').pop();
  return !!ext && accept.extensions.has(ext);
}

export function safeImportName(fileName) {
  const base = String(basename(String(fileName || 'file'))).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  const trimmed = base.slice(0, 80) || 'file';
  return Date.now() + '-' + randomBytes(4).toString('hex') + '-' + trimmed;
}

export function normalizeMaxBytes(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return 64 * 1024 * 1024;
  return Math.min(n, MAX_BYTES);
}
