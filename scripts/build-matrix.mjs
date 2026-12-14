// 将 compat-isolated report.json 转成 Markdown 兼容报告
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function latestReportFile(rootDir = ROOT) {
  const dir = join(rootDir, 'runtime', 'compat-isolated');
  if (!existsSync(dir)) return null;
  const names = readdirSync(dir).filter(function (n) { try { return existsSync(join(dir, n, 'report.json')); } catch (e) { return false; } }).sort();
  return names.length ? join(dir, names[names.length - 1], 'report.json') : null;
}

export function mergeReports(reports) {
  const list = (Array.isArray(reports) ? reports : []).filter(Boolean);
  if (!list.length) return null;
  const results = [];
  const seen = new Set();
  for (const r of list) {
    for (const x of (r.results || [])) {
      if (seen.has(x.slug)) continue;
      seen.add(x.slug);
      results.push(x);
    }
  }
  const meta = list[list.length - 1];
  return Object.assign({}, meta, {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((x) => x.ok).length,
    failed: results.filter((x) => !x.ok).length,
    results,
    mergedFrom: list.length
  });
}

export function buildCompatibilityMatrix(report) {
  const r = report || {};
  const results = Array.isArray(r.results) ? r.results : [];
  const lines = [
    '# 隔离兼容性自动报告',
    '',
    '> 自动生成，不代替人工功能结论；人工矩阵见 [COMPATIBILITY.md](../../COMPATIBILITY.md)。',
    '',
    '| 项 | 值 |',
    '|---|---|',
    '| 生成时间 | ' + (r.generatedAt || '-') + ' |',
    '| 框架版本 | ' + (r.frameworkVersion || '-') + ' |',
    '| Git commit | ' + (r.gitCommit || '-') + ' |',
    '| 客户端版本 | ' + (r.clientVersion || '-') + ' |',
    '| 结果 | ' + (r.passed == null ? '-' : r.passed + ' / ' + (r.total || 0) + ' 通过') + ' |',
    '| 源 | ' + (r.source || '-') + ' |',
    '',
    '## 自动健康',
    '',
    '| 插件 | 结果 | 版本 | 备注 |',
    '|---|---|---|---|'
  ];
  for (const x of results) {
    lines.push('| ' + String(x.slug || '-') + ' | ' + (x.ok ? '✅' : '❌') + ' | ' + String(x.version || '-') + ' | ' + String(x.error || (x.loaded ? 'loaded' : '-')).replace(/\|/g, '\\|') + ' |');
  }
  if (!results.length) lines.push('| - | - | - | 没有结果 |');
  lines.push('');
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let reportFiles = [], out = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--report') { const p = String(args[++i] || ''); if (p) reportFiles.push(p); }
    else if (args[i] === '--out') out = String(args[++i] || '');
  }
  if (!reportFiles.length) { const latest = latestReportFile(); if (latest) reportFiles.push(latest); }
  if (!reportFiles.length) { console.error('找不到 compat-isolated report.json'); process.exit(1); }
  const reports = reportFiles.map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const report = reports.length > 1 ? mergeReports(reports) : reports[0];
  const md = buildCompatibilityMatrix(report);
  if (out) { writeFileSync(out, md, 'utf8'); console.log('矩阵: ' + out); }
  else process.stdout.write(md);
}
