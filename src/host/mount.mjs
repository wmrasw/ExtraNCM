// 挂载本地文件/目录到 host URL（页面通过 /mount/<token>/... 访问）
import { existsSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

export function createMountResolver(roots) {
  const allowed = roots.map((r) => resolve(r));
  function insideRoots(target) {
    const abs = resolve(target);
    return allowed.some((r) => abs === r || abs.indexOf(r + sep) === 0);
  }
  return function mountResolve(kind, encodedPath, rel) {
    let basePath = '';
    try {
      basePath = Buffer.from(String(encodedPath).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    } catch { return { ok: false, error: 'bad path' }; }
    if (!basePath || !insideRoots(basePath)) return { ok: false, error: 'forbidden' };
    const abs = resolve(basePath);
    let file = abs;
    if (kind === 'd') {
      if (rel) {
        file = resolve(abs, rel);
        if (file !== abs && file.indexOf(abs + sep) !== 0) return { ok: false, error: 'forbidden' };
      } else {
        file = resolve(abs, 'index.html');
      }
    }
    try {
      if (!existsSync(file) || !statSync(file).isFile()) return { ok: false, error: 'not found' };
      return { ok: true, file: file };
    } catch { return { ok: false, error: 'not found' }; }
  };
}
