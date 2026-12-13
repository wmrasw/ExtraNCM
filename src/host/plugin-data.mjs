// 插件独立数据目录：v2 ctx.fs 的作用域，不允许访问其他插件或任意路径
import { join, resolve, sep } from 'node:path';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { createFsApi } from './fsapi.mjs';

const SAFE_SLUG = /^[A-Za-z0-9._-]+$/;

export function createPluginDataStore(dataDir) {
  const baseDir = join(resolve(dataDir), 'plugin-data');
  const apis = new Map();
  function rootFor(slug) {
    const safe = String(slug || '');
    if (!SAFE_SLUG.test(safe)) throw new Error('非法插件 slug');
    const root = resolve(baseDir, safe);
    if (root !== baseDir && !root.startsWith(baseDir + sep)) throw new Error('非法插件数据路径');
    mkdirSync(root, { recursive: true });
    return root;
  }
  function apiFor(slug) {
    const root = rootFor(slug);
    if (!apis.has(root)) apis.set(root, createFsApi({ dataDir: root, allowAll: false }));
    return apis.get(root);
  }
  function run(slug, op, payload) {
    const api = apiFor(slug);
    const p = payload || {};
    switch (op) {
      case 'readDir': return api.readDir(p.path || '.');
      case 'readFileText': return api.readFileText(p.path);
      case 'writeFileText': return api.writeFileText(p.path, p.content == null ? '' : String(p.content));
      case 'readFileBase64': return api.readFileBase64(p.path);
      case 'writeFileBase64': return api.writeFileBase64(p.path, p.base64);
      case 'exists': return api.exists(p.path);
      case 'mkdir': return api.mkdir(p.path);
      case 'remove': return api.remove(p.path);
      case 'unzip': return api.unzip(p.zip || p.path, p.dest);
      case 'rename': return api.rename(p.path, p.dest);
      default: throw new Error('未知插件数据操作: ' + op);
    }
  }
  return {
    root: rootFor,
    readDir: (slug, p) => run(slug, 'readDir', p),
    readFileText: (slug, p) => run(slug, 'readFileText', p),
    writeFileText: (slug, p) => run(slug, 'writeFileText', p),
    readFileBase64: (slug, p) => run(slug, 'readFileBase64', p),
    writeFileBase64: (slug, p) => run(slug, 'writeFileBase64', p),
    exists: (slug, p) => run(slug, 'exists', p),
    mkdir: (slug) => rootFor(slug),
    remove: (slug, p) => run(slug, 'remove', p),
    unzip: (slug, p) => run(slug, 'unzip', p),
    writeFileBinary: (slug, p, readable, limitBytes) => apiFor(slug).writeFileBinary(p, readable, limitBytes),
    rename: (slug, p) => run(slug, 'rename', p),
    run: run,
    clear: (slug) => { const root = rootFor(slug); rmSync(root, { recursive: true, force: true }); return true; }
  };
}
