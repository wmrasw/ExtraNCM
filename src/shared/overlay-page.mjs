// helper overlay.showPage 的 page 参数 → 同源 /local/plugins URL 的纯校验逻辑。
import { join, relative, sep, isAbsolute } from 'node:path';
import { existsSync } from 'node:fs';
import { safeEntryRel } from './zip.mjs';

export function resolveOverlayPage(slug, page, opts) {
  const safe = String(slug || '');
  if (!/^[A-Za-z0-9._-]+$/.test(safe)) throw new Error('非法插件 slug');
  const rel = safeEntryRel(String(page == null ? '' : page));
  if (!rel) throw new Error('非法 overlay 页面路径');
  if (!/\.html?$/i.test(rel)) throw new Error('overlay 页面必须是 HTML 文件');
  const dataDir = opts && opts.dataDir;
  if (!dataDir) throw new Error('缺少 dataDir');
  if (!opts.ensurePluginFiles(safe)) throw new Error('无法准备插件文件');
  const root = join(dataDir, 'local', 'plugins', safe);
  const abs = join(root, rel);
  const check = relative(root, abs);
  if (check === '..' || check.startsWith('..' + sep) || isAbsolute(check)) throw new Error('overlay 页面路径越界');
  if (!existsSync(abs)) throw new Error('overlay 页面不存在: ' + rel);
  const port = Number(opts.hostPort) || 0;
  if (!port) throw new Error('host 端口未就绪');
  const url = 'http://127.0.0.1:' + port + '/local/plugins/' + encodeURIComponent(safe) + '/' + rel.split('/').map(encodeURIComponent).join('/');
  return { page: rel, url };
}

export function overlayMessageDispatchExpression(slug, windowId, data, kind) {
  return '(function(){try{var f=window.__extrancmV2OverlayDispatch&&window.__extrancmV2OverlayDispatch[' + JSON.stringify(String(slug || '')) + '];if(typeof f==="function")f(' + JSON.stringify(String(windowId || '')) + ', ' + JSON.stringify(data === undefined ? null : data) + (kind ? ', ' + JSON.stringify(String(kind)) : '') + ');}catch(e){}})()';
}
