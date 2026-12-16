import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';

let hostValidator = null;
try { hostValidator = (await import('../../src/host/plugin-validate.mjs')).validateV2Manifest; } catch (e) {}

const FALLBACK_SLUG = /^[a-z0-9][a-z0-9._-]{1,63}$/;
function firstInjectFile(list) {
  if (!Array.isArray(list) || !list.length) return '';
  const first = list[0];
  if (typeof first === 'string') return first;
  return first && typeof first === 'object' && first.file != null ? String(first.file) : '';
}
export function fallbackValidate(manifest, fileExists) {
  const errors = [];
  if (!manifest || manifest.manifest_version !== 2) errors.push('manifest_version 必须为 2');
  if (!FALLBACK_SLUG.test(String(manifest && manifest.slug || ''))) errors.push('slug 非法');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(String(manifest && manifest.version || ''))) errors.push('version 必须是严格 semver');
  if (manifest && manifest.api_version != null && !/^2(\.|$)/.test(String(manifest.api_version))) errors.push('api_version 必须为 2.x');
  const injectsRaw = manifest && manifest.injects && typeof manifest.injects === 'object' && !Array.isArray(manifest.injects) ? manifest.injects : null;
  const mainInjectList = injectsRaw ? (injectsRaw.Main || injectsRaw['/pub/app.html']) : null;
  const entry = manifest && manifest.entry && manifest.entry.main ? manifest.entry.main : firstInjectFile(mainInjectList);
  if (!entry) errors.push('必须声明 entry.main 或 injects.Main[0].file（或 /pub/app.html 入口）');
  else if (!fileExists(String(entry).replace(/^\.\//, ''))) errors.push('入口文件不存在: ' + entry);
  return errors;
}

function walk(root, rel, files) {
  const abs = join(root, rel);
  for (const name of readdirSync(abs)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist' || name.endsWith('.plugin')) continue;
    const childRel = rel ? rel + '/' + name : name;
    const childAbs = join(root, childRel);
    if (statSync(childAbs).isDirectory()) walk(root, childRel, files);
    else files[childRel] = new Uint8Array(readFileSync(childAbs));
  }
}

export function packPlugin(inputDir, options) {
  const input = resolve(inputDir);
  const manifestPath = join(input, 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error('缺少 manifest.json: ' + input);
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch (e) { throw new Error('manifest.json 解析失败: ' + e.message); }
  const validate = hostValidator || fallbackValidate;
  const errors = validate(manifest, (rel) => existsSync(join(input, rel)));
  if (errors.length) throw new Error('manifest 校验失败: ' + errors.join('; '));
  const files = {};
  walk(input, '', files);
  const zip = zipSync(files, { mtime: new Date('1980-01-01T00:00:00Z') });
  const out = resolve((options && options.out) || join('dist', String(manifest.slug) + '-' + String(manifest.version) + '.plugin'));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(zip));
  return { out, bytes: zip.length, files: Object.keys(files).length };
}
