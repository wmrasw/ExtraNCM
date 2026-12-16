// 发布清单一致性检查：版本、URL、哈希、大小与安装器脚本
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..');

function readJSON(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

// 文档事实源中的当前版本必须与 package.json 一致：避免发版后 STATUS/README/兼容文档仍停在旧版本。
const DOC_VERSION_MARKERS = [
  { file: 'README.md', re: /当前最新发布 \*\*(\d+\.\d+\.\d+)\*\*/, label: 'README 当前最新发布' },
  { file: 'README.md', re: /\| 最新发布 \| \*\*(\d+\.\d+\.\d+)\*\*/, label: 'README 最新发布表' },
  { file: 'docs/STATUS.md', re: /\| 框架版本 \| \*\*(\d+\.\d+\.\d+)\*\* \|/, label: 'STATUS 框架版本' },
  { file: 'docs/framework/release.md', re: /(\d+\.\d+\.\d+) 为当前发布版本/, label: 'release.md 当前发布版本' },
  { file: 'COMPATIBILITY.md', re: /框架版本：ExtraNCM \*\*(\d+\.\d+\.\d+)\*\*/, label: 'COMPATIBILITY 框架版本' }
];

// 当前版本必须在 CHANGELOG 中有对应段，防止 release-notes 静默回退为占位文案。
function checkChangelogVersion(rootDir, version, errors) {
  let text;
  try { text = readFileSync(join(rootDir, 'CHANGELOG.md'), 'utf8'); } catch (e) { errors.push('CHANGELOG.md 读取失败: ' + e.message); return; }
  const marker = '## [' + version + ']';
  const start = text.indexOf(marker);
  if (start < 0) { errors.push('CHANGELOG 缺少当前版本段: ' + marker); return; }
  const next = text.indexOf('\n## [', start + marker.length);
  const section = text.slice(start, next < 0 ? text.length : next).trim();
  if (section.length < marker.length + 20) errors.push('CHANGELOG 当前版本段为空: ' + marker);
}

function issDefineExpression(iss, name) {
  const m = String(iss).match(new RegExp('#define\\s+' + name + '\\s+([^\\r\\n]+)'));
  return m ? m[1].trim() : null;
}

// 解析 Inno 预处理器里的简单字符串表达式（字符串字面量、AppVersion/VersionInfoVersion 与 + 拼接）。
function resolveIssStringExpression(expr, vars) {
  if (expr == null) return { ok: false, error: 'missing' };
  const text = String(expr);
  const parts = [];
  let i = 0;
  let expectOperand = true;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;
    const ch = text[i];
    if (ch === '+') { if (expectOperand) return { ok: false, error: 'unexpected +' }; expectOperand = true; i++; continue; }
    if (!expectOperand) return { ok: false, error: 'missing +' };
    if (ch === '"') {
      const end = text.indexOf('"', i + 1);
      if (end < 0) return { ok: false, error: 'unterminated string' };
      parts.push(text.slice(i + 1, end));
      i = end + 1;
      expectOperand = false;
      continue;
    }
    const m = text.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (!m) return { ok: false, error: 'unexpected token: ' + text.slice(i, i + 12) };
    if (!Object.prototype.hasOwnProperty.call(vars, m[0])) return { ok: false, error: 'unknown identifier: ' + m[0] };
    parts.push(String(vars[m[0]]));
    i += m[0].length;
    expectOperand = false;
  }
  if (!parts.length) return { ok: false, error: 'empty expression' };
  if (expectOperand) return { ok: false, error: 'trailing +' };
  return { ok: true, value: parts.join('') };
}

// 安装器默认值必须随版本同步：VersionInfoVersion 为 x.y.z.0，SourceDir 由 AppVersion 派生出当前版本目录。
function checkIssVersionDefaults(iss, appVersion, version, errors) {
  const versionInfoExpr = issDefineExpression(iss, 'VersionInfoVersion');
  const versionInfoMatch = versionInfoExpr == null ? null : versionInfoExpr.match(/^"([^"]*)"$/);
  const versionInfo = versionInfoMatch ? versionInfoMatch[1] : versionInfoExpr;
  const expectedVersionInfo = version + '.0';
  if (versionInfoExpr == null) errors.push('Inno VersionInfoVersion 缺失');
  else if (versionInfo !== expectedVersionInfo) errors.push('Inno VersionInfoVersion 不一致: ' + versionInfo + ' != ' + expectedVersionInfo);
  const sourceExpr = issDefineExpression(iss, 'SourceDir');
  const expectedSourceDir = '..\\dist\\portable\\ExtraNCM-' + version + '-win-x64';
  const resolved = resolveIssStringExpression(sourceExpr, { AppVersion: appVersion || '', VersionInfoVersion: versionInfoExpr == null ? '' : versionInfo });
  if (!resolved.ok) { errors.push('Inno SourceDir 无法解析: ' + (sourceExpr === null ? 'missing' : resolved.error)); return; }
  const normalized = String(resolved.value).replace(/\//g, '\\');
  if (normalized !== expectedSourceDir) errors.push('Inno SourceDir 与当前版本不一致: ' + resolved.value + ' != ' + expectedSourceDir);
}

function checkDocsVersion(rootDir, version, errors) {
  const cache = new Map();
  for (const marker of DOC_VERSION_MARKERS) {
    let text = cache.get(marker.file);
    if (text === undefined) {
      try { text = readFileSync(join(rootDir, marker.file), 'utf8'); } catch (e) { errors.push(marker.file + ' 读取失败: ' + e.message); cache.set(marker.file, ''); continue; }
      cache.set(marker.file, text);
    }
    const m = marker.re.exec(text);
    if (!m) { errors.push(marker.label + ' 版本标记缺失'); continue; }
    if (m[1] !== version) errors.push(marker.label + ' 版本不一致: ' + m[1] + ' != ' + version);
  }
}

export function checkRelease(rootDir = DEFAULT_ROOT, options = {}) {
  const errors = [];
  const mode = options.mode === 'source' ? 'source' : 'full';
  const updatePath = options.updatePath || join(rootDir, 'update.json');
  let pkg, lock, iss, update;
  try { pkg = readJSON(join(rootDir, 'package.json')); } catch (e) { errors.push('package.json 读取失败: ' + e.message); }
  try { lock = readJSON(join(rootDir, 'package-lock.json')); } catch (e) { errors.push('package-lock.json 读取失败: ' + e.message); }
  try { iss = readFileSync(join(rootDir, 'packaging', 'ExtraNCM.iss'), 'utf8'); } catch (e) { errors.push('ExtraNCM.iss 读取失败: ' + e.message); }
  if (mode === 'full') {
    try { update = readJSON(updatePath); } catch (e) { errors.push('update.json 读取失败: ' + e.message); }
  }
  if (!pkg || !lock || !iss || (mode === 'full' && !update)) return { ok: false, errors };

  const version = String(pkg.version || '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push('package.json version 不是 x.y.z: ' + version);
  if (options.expectVersion && String(options.expectVersion) !== version) errors.push('期望版本不一致: ' + options.expectVersion + ' != ' + version);
  const lockVersion = String((lock.packages && lock.packages[''] && lock.packages[''].version) || lock.version || '');
  if (lockVersion !== version) errors.push('package-lock version 不一致: ' + lockVersion + ' != ' + version);
  const issMatch = iss.match(/#define\s+AppVersion\s+"([^"]+)"/);
  if (!issMatch || issMatch[1] !== version) errors.push('Inno AppVersion 不一致: ' + (issMatch ? issMatch[1] : 'missing'));
  checkIssVersionDefaults(iss, issMatch ? issMatch[1] : '', version, errors);
  checkDocsVersion(rootDir, version, errors);
  checkChangelogVersion(rootDir, version, errors);
  if (mode === 'source') return { ok: errors.length === 0, version, mode, errors };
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
  return { ok: errors.length === 0, version, mode, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let mode = 'full';
  let expectVersion = '';
  let updatePath = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--source') mode = 'source';
    else if (args[i] === '--expect-version') { expectVersion = String(args[++i] || ''); }
    else if (args[i] === '--manifest') { updatePath = String(args[++i] || ''); }
  }
  const r = checkRelease(DEFAULT_ROOT, { mode, expectVersion, updatePath: updatePath || undefined });
  if (!r.ok) {
    console.error('发布清单检查失败:');
    for (const e of r.errors) console.error(' - ' + e);
    process.exit(1);
  }
  console.log('发布清单检查通过: ' + r.version);
}
