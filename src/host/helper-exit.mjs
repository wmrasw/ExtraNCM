// helper 异常退出时（被杀/崩溃/IPC 断开），host 无法再收到 helper 的 overlay.closed 事件。
// 在清理 owner 状态前记录 page 列表，通过 loader 向仍存活的页面 handle 补发 closed('host')，
// 让插件释放陈旧 handle 并按不可用降级；loader 不可达/页面已销毁时仅记录日志。
import { overlayMessageDispatchExpression } from '../shared/overlay-page.mjs';

export function notifyOverlayClosedOnHelperExit(loader, pages, log) {
  const list = Array.isArray(pages) ? pages : [];
  const logger = typeof log === 'function' ? log : function () {};
  let sent = 0;
  for (const page of list) {
    const slug = String(page && page.slug || '');
    const windowId = String(page && page.windowId || '');
    if (!slug || !windowId) continue;
    try {
      if (!loader || typeof loader.evalPage !== 'function') continue;
      Promise.resolve(loader.evalPage(overlayMessageDispatchExpression(slug, windowId, { reason: 'host' }, 'closed'))).then(function (r) {
        if (!r || !r.ok) logger('overlay closed on helper exit skipped:', slug, windowId, String((r && r.error) || 'unknown'));
      }).catch(function (e) { logger('overlay closed on helper exit dispatch error:', String((e && e.message) || e)); });
      sent += 1;
    } catch (e) { logger('overlay closed on helper exit dispatch error:', String((e && e.message) || e)); }
  }
  if (sent) logger('helper.overlay synthetic closed events:', sent);
  return sent;
}
