// 插件外部可执行文件探测：顶层条目 + 有界递归检查嵌套归档（zip/plugin）。
// 仅按扩展名识别（不做 PE/ELF 魔数），并对嵌套深度、归档数量和体积设上限，
// 避免插件把 exe 藏进 overlay.zip 等嵌套压缩包绕过「含外部程序」标记与 v2 未声明校验。
import { safeUnzip } from '../shared/zip.mjs';

export const EXECUTABLE_RE = /\.(exe|com|bat|cmd|ps1|vbs|scr|msi|dll|so|dylib)$/i;
export const NESTED_ARCHIVE_RE = /\.(zip|plugin)$/i;
export const MAX_EXECUTABLES = 200;

export const NESTED_ARCHIVE_LIMITS = Object.freeze({
  depth: 2,                              // 顶层包 -> a.zip（1）-> b.zip（2）
  archives: 16,                          // 单次扫描最多检查的嵌套归档数
  archiveBytes: 32 * 1024 * 1024,        // 单个嵌套归档字节上限
  totalBytes: 64 * 1024 * 1024           // 嵌套归档累计字节上限
});

function normalizeArchivePath(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\.\/+/, '');
}

export function isExecutablePath(name) {
  return EXECUTABLE_RE.test(String(name || ''));
}

export function isNestedArchivePath(name) {
  return NESTED_ARCHIVE_RE.test(String(name || ''));
}

// 顶层条目中扩展名匹配的可执行文件。
export function executablePathsFromEntryNames(entryNames) {
  const list = Array.isArray(entryNames) ? entryNames : [];
  return list.filter((name) => isExecutablePath(name)).slice(0, MAX_EXECUTABLES);
}

// 供调用方在解包顶层时预算“需要取出字节再递归检查”的嵌套归档。
export function createNestedArchiveBudget() {
  return { count: 0, bytes: 0 };
}

export function acceptNestedArchive(budget, size) {
  const n = Number(size) || 0;
  if (!budget || n <= 0) return false;
  if (n > NESTED_ARCHIVE_LIMITS.archiveBytes) return false;
  if (budget.count >= NESTED_ARCHIVE_LIMITS.archives) return false;
  if (budget.bytes + n > NESTED_ARCHIVE_LIMITS.totalBytes) return false;
  budget.count += 1;
  budget.bytes += n;
  return true;
}

function scanNestedArchive(buffer, prefix, depth, out, state) {
  if (depth > NESTED_ARCHIVE_LIMITS.depth) return;
  if (!(buffer instanceof Uint8Array)) return;
  if (buffer.byteLength <= 0 || buffer.byteLength > NESTED_ARCHIVE_LIMITS.archiveBytes) return;
  if (state.archives >= NESTED_ARCHIVE_LIMITS.archives) return;
  if (state.bytes + buffer.byteLength > NESTED_ARCHIVE_LIMITS.totalBytes) return;
  state.archives += 1;
  state.bytes += buffer.byteLength;
  const children = [];
  let pendingBytes = 0;
  let entries = {};
  try {
    entries = safeUnzip(buffer, {
      maxCompressed: NESTED_ARCHIVE_LIMITS.archiveBytes,
      maxEntries: 2048,
      // 只解压被 filter 选中的嵌套归档；其余条目只读目录信息、不解压。
      // 因此体积上限由 filter 内的归档预算负责，避免被大体积无关文件中断扫描。
      maxFile: Number.MAX_SAFE_INTEGER,
      maxTotal: Number.MAX_SAFE_INTEGER,
      filter: function (info) {
        if (out.length >= MAX_EXECUTABLES) return false;
        const raw = String(info && info.name || '');
        const name = normalizeArchivePath(raw);
        if (!name || name.endsWith('/')) return false;
        if (isExecutablePath(name)) {
          out.push(prefix + '!/' + name);
          return false;
        }
        if (depth < NESTED_ARCHIVE_LIMITS.depth && isNestedArchivePath(name)) {
          const size = Number(info && info.originalSize) || 0;
          const maxChildren = NESTED_ARCHIVE_LIMITS.archives - state.archives;
          if (size > 0 && size <= NESTED_ARCHIVE_LIMITS.archiveBytes && children.length < maxChildren && state.bytes + pendingBytes + size <= NESTED_ARCHIVE_LIMITS.totalBytes) {
            children.push({ name: name, raw: raw });
            pendingBytes += size;
            return true;
          }
        }
        return false;
      }
    });
  } catch (e) {
    // 嵌套归档损坏或超限时跳过；不影响插件本身加载。
    return;
  }
  for (const child of children) {
    if (out.length >= MAX_EXECUTABLES || state.archives >= NESTED_ARCHIVE_LIMITS.archives) break;
    const childBuf = entries[child.raw];
    if (childBuf && childBuf.byteLength) {
      scanNestedArchive(childBuf, prefix + '!/' + child.name, depth + 1, out, state);
    }
  }
}

// archives: 调用方从包/目录中取出的嵌套归档（{ path, buffer }）。
// 返回形如 "overlay.zip!/overlay.exe" 的路径（更深层用 !/ 连接）。
export function executablePathsFromNestedArchives(archives) {
  const out = [];
  const state = { archives: 0, bytes: 0 };
  for (const item of Array.isArray(archives) ? archives : []) {
    if (out.length >= MAX_EXECUTABLES || state.archives >= NESTED_ARCHIVE_LIMITS.archives) break;
    if (!item || !item.buffer || !isNestedArchivePath(item.path)) continue;
    scanNestedArchive(item.buffer, normalizeArchivePath(item.path), 1, out, state);
  }
  return out.slice(0, MAX_EXECUTABLES);
}

// 顶层可执行文件 + 嵌套归档内的可执行文件（顶层优先，合并后截断到上限）。
export function executablePathsFromArchive(entryNames, archives) {
  const top = executablePathsFromEntryNames(entryNames);
  if (top.length >= MAX_EXECUTABLES) return top;
  return top.concat(executablePathsFromNestedArchives(archives)).slice(0, MAX_EXECUTABLES);
}

// 已完整解包的条目表（键为包内路径）：顶层 + 嵌套归档中的可执行文件。
export function executablePathsFromEntryMap(entries) {
  const names = Object.keys(entries || {});
  const budget = createNestedArchiveBudget();
  const nested = [];
  for (const rawName of names) {
    const name = normalizeArchivePath(rawName);
    if (!isNestedArchivePath(name)) continue;
    const data = entries[rawName];
    if (!data || !acceptNestedArchive(budget, data.byteLength)) continue;
    nested.push({ path: name, buffer: data });
  }
  return executablePathsFromArchive(names, nested);
}

// 直接扫描一个 .plugin/.zip 缓冲区：只解压预算内的嵌套归档，其余条目仅读目录信息。
export function executablePathsFromZipBuffer(buffer) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  if (!input.byteLength) return [];
  const entryNames = [];
  const nestedCandidates = [];
  const budget = createNestedArchiveBudget();
  let entries;
  try {
    entries = safeUnzip(input, {
      filter: function (info) {
        const raw = String(info && info.name || '');
        const name = normalizeArchivePath(raw);
        if (!name || name.endsWith('/')) return false;
        entryNames.push(name);
        if (isNestedArchivePath(name) && acceptNestedArchive(budget, info && info.originalSize)) {
          nestedCandidates.push({ path: name, raw: raw });
          return true;
        }
        return false;
      }
    });
  } catch (e) {
    return [];
  }
  const nested = nestedCandidates.map(function (item) {
    return { path: item.path, buffer: entries[item.raw] || entries[item.path] };
  }).filter(function (item) { return !!item.buffer; });
  return executablePathsFromArchive(entryNames, nested);
}
