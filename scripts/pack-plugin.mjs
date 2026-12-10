// 打包 ExtraNCM v2 插件目录为 .plugin。
// 用法：npm run pack:plugin -- <插件目录> [--out build/my-plugin.plugin]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const input = resolve(process.argv[2] || '');
const manifestPath = join(input, 'manifest.json');
if (!existsSync(manifestPath)) { console.error('缺少 manifest.json: ' + input); process.exit(2); }
let manifest;
try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch (e) { console.error('manifest.json 解析失败: ' + e.message); process.exit(2); }
const fileExists = (rel) => existsSync(join(input, rel));
const errors = validateV2Manifest(manifest, fileExists);
if (errors.length) { console.error('manifest 校验失败:\n- ' + errors.join('\n- ')); process.exit(1); }
const files = {};
function walk(rel) {
  const abs = join(input, rel);
  for (const name of readdirSync(abs)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist' || name.endsWith('.plugin')) continue;
    const childRel = rel ? rel + '/' + name : name;
    const childAbs = join(input, childRel);
    if (statSync(childAbs).isDirectory()) walk(childRel);
    else files[childRel] = new Uint8Array(readFileSync(childAbs));
  }
}
walk('');
const zip = zipSync(files, { mtime: new Date('1980-01-01T00:00:00Z') });
const out = resolve(arg('out', join('build', 'plugins', (manifest.slug || 'plugin') + '-' + (manifest.version || '0.0.0') + '.plugin')));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(zip));
console.log('packed ' + out + ' (' + zip.length + ' bytes, ' + Object.keys(files).length + ' files)');
