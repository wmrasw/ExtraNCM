# 右键菜单示例（ctx.menu）1.0.0

> 需 **ExtraNCM ≥ 1.1.33**（1.1.32 首次引入 `ctx.menu`；1.1.33 修正 onClick 的 appMode 字段与 v1 主题共存顺序）。官方客户端 3.1.44 真机验证通过。

这是 payload 级原生右键菜单示例：**不渲染 HTML**，只改客户端即将显示的菜单数据。它不改菜单背景/圆角/字体，也不实现自绘菜单。

## 演示内容

- **歌曲菜单** `menu.kind === 'song'`
  - `menu.hide('download')` 隐藏「下载」
  - `menu.update('favorite', …)` 把「收藏」改为「收藏（示例）」并改图标色
  - `menu.addAfter('favorite', …)` 新增「菜单示例」；图标复用本菜单 `share` 项的 `icon`（不硬编码资源路径）
  - `onClick` 弹出一条 toast，显示 `info.menuId` 与 `info.appMode`
  - `menu.setIconColor('#e11d48')` 给本菜单所有非分隔项着色
- **歌单菜单** `menu.kind === 'playlist'`
  - `menu.hide('downloadAll')`、`addAfter('playAll', …)`、`menu.setIconColor('#2563eb')`
- **tray / other** 不改；所有点击回调在 `ctx.dispose` 时清理。

## 安装

~~~bash
npm run build:examples
~~~

然后管理器「插件」→「安装本地插件」→ `build/examples/menu-custom-1.0.0.plugin`。示例也会同步到 ExtraNCM-plugins 的 `examples/`。

## 关键代码

~~~js
var off = ctx.menu.onOpen(function (menu) {
  if (menu.kind === 'song') {
    menu.hide('download');
    menu.update('favorite', { text: '收藏（示例）', iconColor: '#e11d48' });
    menu.addAfter('favorite', {
      id: 'song-tip', text: '菜单示例', icon: iconOf(menu, 'share'),
      onClick: function (info) { showToast('ctx.menu onClick：' + info.menuId); }
    });
    menu.setIconColor('#e11d48');
  }
});
~~~

## 边界

- `ctx.menu` 是 **Experimental**，依赖客户端内部 `winhelper.popupMenu` / `winhelper.onmenuclick`；`menu.kind` 只是按 `menu_id` 的 best-effort 推断。
- **官方客户端** 的 `image_color` 生效；**OO 0.22.4** 的 MenuPanel 用 `--menu-fg` 着色、不消费 `image_color`，所以 `iconColor`/`setIconColor` 在 OO 无可视效果，但 text / icon path / hide / add / onClick 有效。
- 自绘菜单主题（如 `md3e-glass-theme`）拦截 `winhelper.popupMenu` 时不调用原调用，此时 `ctx.menu.onOpen` 不会执行（菜单由该主题接管，不会双开）。
- 无法修改原生菜单背景/圆角/字体；`winhelper.updateMenu` 不处理。
