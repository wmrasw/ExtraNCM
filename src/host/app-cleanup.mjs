// 更新成功后清理旧 app/<version>，当前版本保留。
import { readdirSync, statSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';

const KEEP_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function removeTreeBestEffort(dir) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch (e) { return false; }
  let ok = true;
  for (const entry of entries) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!removeTreeBestEffort(p)) ok = false;
    } else {
      try { unlinkSync(p); } catch (e) { ok = false; }
    }
  }
  try { rmdirSync(dir); } catch (e) { ok = false; }
  return ok;
}

export function cleanupOldAppVersions(baseDir, currentVersion) {
  const appRoot = join(String(baseDir || ''), 'app');
  const current = String(currentVersion || '').trim();
  const removed = [];
  if (!current) return removed;
  let names = [];
  try { names = readdirSync(appRoot); } catch (e) { return removed; }
  for (const name of names) {
    if (name === current) continue;
    const full = join(appRoot, name);
    try { if (!statSync(full).isDirectory()) continue; } catch (e) { continue; }
    // 只清理版本目录、更新暂存目录和旧版本备份，不碰其他目录。
    if (!KEEP_RE.test(name) && !/\.(update|old)-[0-9a-z]+$/i.test(name)) continue;
    try {
      // 逐文件删除：单个文件被客户端/浏览器占用时，至少清掉其余文件，目录留待下次启动重试。
      removeTreeBestEffort(full);
      try { statSync(full); } catch (e) { removed.push(name); }
    } catch (e) {}
  }
  return removed;
}
