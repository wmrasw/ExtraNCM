// 从仓库 CHANGELOG 提取版本段，生成 GitHub Release 说明
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function extractChangelogSection(changelog, version) {
  const text = String(changelog || '');
  const marker = '## [' + String(version) + ']';
  const start = text.indexOf(marker);
  if (start < 0) return '';
  const next = text.indexOf('\n## [', start + marker.length);
  return text.slice(start, next < 0 ? text.length : next).trim();
}

// 更新卡片简介：取 CHANGELOG 版本段开头的摘要（优先 blockquote，其次首段/首条），避免 update.json notes 只有版本号。
export function buildUpdateNotes(options = {}) {
  const version = String(options.version || '');
  const fallback = 'ExtraNCM ' + version;
  const changelog = options.changelog || readFileSync(resolve(fileURLToPath(import.meta.url), '..', '..', 'CHANGELOG.md'), 'utf8');
  const section = extractChangelogSection(changelog, version);
  if (!section) return fallback;
  const lines = section.split(/\r?\n/).slice(1);
  const parts = [];
  let inQuote = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { if (parts.length) break; continue; }
    if (/^#{1,6}\s/.test(line)) { if (parts.length) break; continue; }
    if (/^>\s?/.test(line)) { inQuote = true; parts.push(line.replace(/^>\s?/, '')); continue; }
    if (inQuote) break;
    if (/^[-*]\s+/.test(line)) { parts.push(line.replace(/^[-*]\s+/, '')); break; }
    parts.push(line);
    break;
  }
  let text = parts.join(' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return fallback;
  if (text.length > 360) text = text.slice(0, 357).trimEnd() + '…';
  return text;
}

export function buildReleaseNotes(options = {}) {
  const version = String(options.version || '');
  const changelog = options.changelog || readFileSync(resolve(fileURLToPath(import.meta.url), '..', '..', 'CHANGELOG.md'), 'utf8');
  const section = extractChangelogSection(changelog, version);
  const NL = String.fromCharCode(10);
  const lines = [
    '## ExtraNCM ' + version,
    '',
    section || '版本变更见仓库 CHANGELOG.md。',
    '',
    '### 安装说明',
    '',
    '- 目标客户端：网易云音乐 3.1.x（当前验证 3.1.44.205670）',
    '- 安装版未签名，SmartScreen 可能提示',
    '- 不提供自动回滚；更新日志位于 %LOCALAPPDATA%\\ExtraNCM\\update-setup.log',
    '- 自动更新信任 GitHub 发布源，无独立清单签名',
    '- 资产 SHA256 见 Release 附件 SHA256SUMS.txt 与 update.json',
    ''
  ];
  return lines.join(NL);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let version = '', out = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--version') version = String(args[++i] || '');
    else if (args[i] === '--out') out = String(args[++i] || '');
  }
  if (!version) { console.error('missing --version'); process.exit(1); }
  const notes = buildReleaseNotes({ version });
  if (out) writeFileSync(out, notes, 'utf8');
  else process.stdout.write(notes);
}
