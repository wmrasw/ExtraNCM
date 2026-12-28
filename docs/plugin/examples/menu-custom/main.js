// menu-custom — v2 ctx.menu payload-only 右键菜单示例（ExtraNCM >= 1.1.33）
// 不渲染 HTML、不自绘菜单；只改 winhelper.popupMenu 的菜单数据。
// 演示：按 menu.kind 匹配、hide、update、addAfter、iconColor、onClick、ctx.dispose。
plugin.onLoad(function (ctx) {
  var toast = null;
  var toastTimer = null;

  function removeToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (toast && toast.parentNode) toast.parentNode.removeChild(toast);
    toast = null;
  }

  function showToast(message) {
    try { ctx.logger.info('menu-custom: ' + message); } catch (e) {}
    if (typeof document === 'undefined' || !document.body) return;
    removeToast();
    toast = document.createElement('div');
    toast.textContent = message;
    toast.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;max-width:80vw;padding:8px 14px;border-radius:8px;background:rgba(20,20,24,.92);color:#fff;font:13px/1.4 sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(toast);
    toastTimer = setTimeout(removeToast, 2200);
  }

  // 复用原菜单已有项的图标；不硬编码客户端资源路径，避免客户端升级后失效。
  function iconOf(menu, id) {
    var item = menu.find(id);
    return item && item.icon ? item.icon : '';
  }

  var off = ctx.menu.onOpen(function (menu) {
    if (menu.kind === 'song') {
      menu.hide('download');
      if (menu.find('favorite')) {
        menu.update('favorite', { text: '收藏（示例）', iconColor: '#e11d48' });
      }
      menu.addAfter('favorite', {
        id: 'song-tip',
        text: '菜单示例',
        icon: iconOf(menu, 'share'),
        iconColor: '#e11d48',
        onClick: function (info) {
          showToast('ctx.menu onClick：' + info.menuId + '（appMode ' + info.appMode + '）');
        }
      });
      menu.setIconColor('#e11d48'); // 官方客户端生效；OO 0.22.4 不消费 image_color
      return;
    }

    if (menu.kind === 'playlist') {
      menu.hide('downloadAll');
      menu.addAfter('playAll', {
        id: 'playlist-tip',
        text: '菜单示例',
        icon: iconOf(menu, 'playAll'),
        onClick: function (info) {
          showToast('ctx.menu onClick：' + info.menuId + '（appMode ' + info.appMode + '）');
        }
      });
      menu.setIconColor('#2563eb');
    }
    // tray / other 不改，避免示例影响托盘菜单。
  });

  ctx.dispose(function () {
    try { off(); } catch (e) {}
    removeToast();
  });
});
