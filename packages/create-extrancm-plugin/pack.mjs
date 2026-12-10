import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';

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
  if (!manifest || manifest.manifest_version !== 2) throw new Error('只支持 manifest_version: 2');
  if (!/^[a-z][a-z0-9._-]{0,63}$/.test(String(manifest.slug || ''))) throw new Error('manifest.slug 非法');
  if (!/^\d+\.\d+\.\d+/.test(String(manifest.version || ''))) throw new Error('manifest.version 必须是 semver');
  if (!manifest.injects || !Array.isArray(manifest.injects.Main) || !manifest.injects.Main.length) throw new Error('manifest.injects.Main 不能为空');
  for (const entry of manifest.injects.Main) {
    if (!entry || typeof entry.file !== 'string' || !existsSync(join(input, entry.file.replace(/^\.\//, '')))) {
      throw new Error('injects.Main 文件不存在: ' + (entry && entry.file));
    }
  }
  const files = {};
  walk(input, '', files);
  const zip = zipSync(files, { mtime: new Date('1980-01-01T00:00:00Z') });
  const out = resolve((options && options.out) || join('dist', String(manifest.slug) + '-' + String(manifest.version) + '.plugin'));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(zip));
  return { out, bytes: zip.length, files: Object.keys(files).length };
}
