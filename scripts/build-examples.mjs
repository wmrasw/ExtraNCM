// 把 docs/plugin/examples 下的 v2 示例打包成可安装的 .plugin
// 用法：npm run build:examples
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = join(ROOT, 'docs', 'plugin', 'examples');
const OUT = join(ROOT, 'build', 'examples');
const SKIP = new Set(['README.md', '.DS_Store']);
const encoder = new TextEncoder();

function walk(dir, baseDir, files) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.endsWith('.plugin')) continue;
    const abs = join(dir, name);
    const rel = relative(baseDir, abs).replace(/\\/g, '/');
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, baseDir, files);
    else files[rel] = new Uint8Array(readFileSync(abs));
  }
}

function buildOne(dirName) {
  const src = join(EXAMPLES, dirName);
  const manifestPath = join(src, 'manifest.json');
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); }
  catch (e) { throw new Error(dirName + ': manifest.json 读取失败: ' + e.message); }
  if (Number(manifest.manifest_version) !== 2) throw new Error(dirName + ': 只打包 manifest_version 2 示例');
  const files = {};
  walk(src, src, files);
  const errors = validateV2Manifest(manifest, (rel) => !!files[rel]);
  if (errors.length) throw new Error(dirName + ': ' + errors.join('; '));
  const slug = String(manifest.slug || dirName);
  const version = String(manifest.version || '0.0.0').replace(/[^A-Za-z0-9._-]/g, '_');
  const out = join(OUT, slug + '-' + version + '.plugin');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(out, Buffer.from(zipSync(files, { level: 9 })));
  return { slug, version, file: out, bytes: statSync(out).size };
}

rmSync(OUT, { recursive: true, force: true });
const results = [];
const errors = [];
for (const name of readdirSync(EXAMPLES)) {
  const abs = join(EXAMPLES, name);
  if (!statSync(abs).isDirectory()) continue;
  try { results.push(buildOne(name)); }
  catch (e) { errors.push(String(e.message || e)); }
}
for (const r of results) console.log('OK   ' + basename(r.file) + '  ' + (r.bytes / 1024).toFixed(1) + ' KB');
for (const e of errors) console.error('FAIL ' + e);
if (errors.length) process.exitCode = 1;
else console.log('示例包输出: ' + OUT);
