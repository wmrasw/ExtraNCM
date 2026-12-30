// 便携版更新包解压/切换。只处理 app/<version>/ 子树，不覆盖启动器；
// 切换版本后清理旧版随包说明 README-便携版.txt。
import { readFileSync, mkdirSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { safeUnzip, safeEntryRel } from '../shared/zip.mjs';
import { atomicWriteFileSync } from './atomic.mjs';

const MB = 1024 * 1024;

export function stagePortableUpdate(zipFile, baseDir, version) {
  const v = String(version || '');
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(v)) throw new Error('更新版本号无效');
  const marker = '/app/' + v + '/';
  const buf = readFileSync(zipFile);
  const entries = safeUnzip(new Uint8Array(buf), {
    maxCompressed: 128 * MB,
    maxFile: 256 * MB,
    maxTotal: 1024 * MB,
    filter: function (info) {
      const name = safeEntryRel(info && info.name);
      return !!name && name.indexOf(marker) >= 0;
    }
  });
  const stamp = Date.now().toString(36);
  const staging = join(baseDir, 'app', v + '.update-' + stamp);
  const target = join(baseDir, 'app', v);
  mkdirSync(staging, { recursive: true });
  let files = 0;
  for (const key of Object.keys(entries)) {
    const normalized = safeEntryRel(key);
    if (!normalized || normalized.endsWith('/')) continue;
    const idx = normalized.indexOf(marker);
    if (idx < 0) continue;
    const rel = safeEntryRel(normalized.slice(idx + marker.length));
    if (!rel) continue;
    const dest = join(staging, rel);
    if (!dest.toLowerCase().startsWith(staging.toLowerCase())) throw new Error('更新包路径非法');
    mkdirSync(join(dest, '..'), { recursive: true });
    writeFileSync(dest, Buffer.from(entries[key]));
    files += 1;
  }
  if (!existsSync(join(staging, 'node.exe')) || !existsSync(join(staging, 'src', 'main.mjs'))) {
    rmSync(staging, { recursive: true, force: true });
    throw new Error('更新包不完整：缺少 node.exe 或 src/main.mjs');
  }
  return { staging: staging, target: target, version: v, files: files };
}

export function commitPortableUpdate(staged, baseDir) {
  if (!staged || !existsSync(staged.staging)) throw new Error('更新暂存目录不存在');
  const currentFile = join(baseDir, 'current.txt');
  let previousVersion = '';
  try { previousVersion = readFileSync(currentFile, 'utf8').trim(); } catch (e) {}
  let backup = null;
  if (existsSync(staged.target)) {
    backup = staged.target + '.old-' + Date.now().toString(36);
    renameSync(staged.target, backup);
  }
  try {
    renameSync(staged.staging, staged.target);
    atomicWriteFileSync(currentFile, staged.version + '\r\n');
    // 旧版便携包附带的说明文本已不再发行，切换版本时顺手清理。
    try { rmSync(join(baseDir, 'README-便携版.txt'), { force: true }); } catch (e) {}
  } catch (e) {
    try { if (backup && existsSync(backup) && !existsSync(staged.target)) renameSync(backup, staged.target); } catch (err) {}
    try { rmSync(staged.staging, { recursive: true, force: true }); } catch (err) {}
    throw e;
  }
  return { previousVersion: previousVersion, version: staged.version, path: staged.target, backup: backup };
}
