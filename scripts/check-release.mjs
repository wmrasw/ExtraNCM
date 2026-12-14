// 发布清单一致性检查：版本、URL、哈希、大小与安装器脚本
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..');

function readJSON(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function checkRelease(rootDir = DEFAULT_ROOT) {
  const errors = [];
  let pkg, lock, iss, update;
  try { pkg = readJSON(join(rootDir, 'package.json')); } catch (e) { errors.push('package.json 读取失败: ' + e.message); }
  try { lock = readJSON(join(rootDir, 'package-lock.json')); } catch (e) { errors.push('package-lock.json 读取失败: ' + e.message); }
  try { iss = readFileSync(join(rootDir, 'packaging', 'ExtraNCM.iss'), 'utf8'); } catch (e) { errors.push('ExtraNCM.iss 读取失败: ' + e.message); }
  try { update = readJSON(join(rootDir, 'update.json')); } catch (e) { errors.push('update.json 读取失败: ' + e.message); }
  if (!pkg || !lock || !iss || !update) return { ok: false, errors };

  const version = String(pkg.version || '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push('package.json version 不是 x.y.z: ' + version);
  const lockVersion = String((lock.packages && lock.packages[''] && lock.packages[''].version) || lock.version || '');
  if (lockVersion !== version) errors.push('package-lock version 不一致: ' + lockVersion + ' != ' + version);
  const issMatch = iss.match(/#define\s+AppVersion\s+"([^"]+)"/);
  if (!issMatch || issMatch[1] !== version) errors.push('Inno AppVersion 不一致: ' + (issMatch ? issMatch[1] : 'missing'));
  if (String(update.version || '') !== version) errors.push('update.json version 不一致: ' + (update.version || 'missing'));

  for (const [kind, expected] of [['installer', 'ExtraNCM-Setup-' + version + '.exe'], ['portable', 'ExtraNCM-' + version + '-win-x64.zip']]) {
    const p = update[kind];
    if (!p || typeof p !== 'object') { errors.push('update.json 缺少 ' + kind); continue; }
    if (!/^https:\/\//.test(String(p.url || ''))) errors.push(kind + ' URL 不是 https');
    if (String(p.url || '').indexOf('/v' + version + '/') < 0) errors.push(kind + ' URL 不含 /v' + version + '/');
    if (String(p.url || '').split('/').pop() !== expected) errors.push(kind + ' 文件名不是 ' + expected);
    if (!/^[a-f0-9]{64}$/.test(String(p.sha256 || '').toLowerCase())) errors.push(kind + ' sha256 格式无效');
    if (!Number.isInteger(p.size) || p.size <= 0) errors.push(kind + ' size 无效');
  }
  return { ok: errors.length === 0, version, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkRelease();
  if (!r.ok) {
    console.error('发布清单检查失败:');
    for (const e of r.errors) console.error(' - ' + e);
    process.exit(1);
  }
  console.log('发布清单检查通过: ' + r.version);
}
