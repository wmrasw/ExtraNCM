# v2 `ctx.menu`：原生右键菜单 payload 改写（2026-12-28，1.1.32）

## 决定

用户明确**不自绘 HTML 菜单**——「真有需要的插件能自己实现；其他能给的功能则给到」。
因此 v2 提供 payload-only `ctx.menu`：仍使用客户端原生菜单，只改写 `winhelper.popupMenu` 的菜单内容。

## API

- `ctx.menu.onOpen(fn)`：规范化菜单视图（`appMode` / `appModeName` / `kind` / `items`）→ `hide`、`update`、`addAfter/addBefore/append/prepend`、`find/has`、`setIconColor`。
- `ctx.menu.setIconColor(color)`：所有非分隔项图标统一着色。
- item 字段：`id / text / enabled / separator / icon / iconColor / hotkey / children / hidden`；`iconColor` 对外为 CSS 颜色（#rgb/#rrggbb/#rrggbbaa/rgb()/rgba()），与客户端 `#AABBGGRR` 双向转换。
- 新增项 `onClick(info)`：info 为 `{ menuId, actionId, appMode }`；未给 `menuId` 的 onClick 项序列化 id 为 `extrancm.<slug>.<id>`。
- 仅显式调用 `onOpen`/`setIconColor` 后才接管 `winhelper.popupMenu`；无处理器时原样调用。无需权限，v2 专属。
- 不渲染 HTML；不改原生菜单背景/圆角/字体；跳过 `push_*` 推送菜单；不处理 `winhelper.updateMenu`。
- 卸载/禁用清理该插件 handlers 与 callbacks；重写基于副本，不原地改原 payload。

## 实现

- 主仓：`src/shared/native-menu.mjs`（纯函数）、`src/page/runtime/native-menu.js`、`plugins.js` 的 v2 context 挂载。
- OO：`plugin/native-menu-v2.js` 由同一 main 实现（Apache-2.0）生成；`plugin/main.mjs` 在 bootstrap 前拼入；`bootstrap-v2.js` 每个 v2 ctx 调 `window.__extrancmNativeMenu.install`。
- onClick 用 `winhelper.onmenuclick` 的 **`pc-new` namespace** 追加监听；客户端 CloudMusicWebApiAdapter 的原订阅是 `websdk`，互不覆盖。最初用 Redux `async:action/doAction` 观察不可靠（自定义 menu_id 不产生对应 action），已改为 additive menuclick 监听。

## 实机验证（官方 Client 3.1.44.205670，CDP 9223，temp v2 menu-probe）

- payload 结构（OO 抓到的歌单/歌曲菜单）：`content` JSON array；歌曲菜单 `play,nextPlay,<comment JSON>,favorite,download,share,buySong,copy,...`；歌单卡片 `link,playAll,nextPlay,downloadAll`。
- 临时插件：`hide('download')`、`update('favorite', {text:'E2E喜欢', iconColor:'#00aa55'})`、`addAfter('favorite', {id:'e2e', text:'E2E菜单项', onClick})`、`setIconColor('#e11d48')`。
- 真实右键歌曲行；菜单窗口 `MenuWnd` 210×335，PrintWindow 截图确认：
  - 原「下载」消失（`hide` 生效）
  -「收藏」→「E2E喜欢」且图标绿色（`#00aa55`→`#ff55aa00`）
  - 在 E2E喜欢 后多出「E2E菜单项」（没有可用的 star.svg 资源所以左图标空白，但不是渲染失败）
  - 其余图标统一粉色（`#e11d48`→`#ff481de1`）
- 序列化检查（`.menu_id`）：E2E菜单项 = `extrancm.menu-probe.e2e`；证明 add item id 正确。
- onClick：在显示缩放 150%（物理 2560×1600 / 逻辑 1707×1067）环境，自动化坐标换算后点中 E2E菜单项；`window.__menuProbe.clicks[0] = {menuId:'extrancm.menu-probe.e2e', actionId:'extrancm.menu-probe.e2e', appMode:0}`，clicks 从 0→1。
- 内置 action 回归：追加 `pc-new` listener 后点击「下一首播放」，menuclick 仍回调 `nextPlay`（未被 onClick 捕获）；页面 websdk 原订阅保持。
- OO bootstrap VM：通过；`ctx.menu.onOpen` 改写、setIconColor、pc-new onClick、unload 清理。

## 自动检查

- main **307 pass**（+5 native-menu：颜色/规范化/序列化/runtime passthrough/onClick）
- adapter **99 pass**（+2 v2-menu VC 测试）
- `npm run check`、`npm run check:links`、`git diff --check`；没有新增权限/manifest 字段。

## 已知限制

- 原生菜单背景、圆角、字体、复选框等 CSS 不可改；主题如需这些只能自行 v1 自绘（不属于 v2）。
- `kind` 由 menu_id 启发式（`exitApp`→tray，`favorite/download`→song，`playAll/link`→playlist）；仅 `appMode` 数值可靠。
- 依赖客户端内部 `method` 的 `_from` namespace；属 Experimental，客户端升级需回归。
- 不处理 `winhelper.updateMenu`、`push_*` 菜单；只做 popupMenu。
- `iconColor` 实际呈色还受客户端配色/主题影响（官方 client 实机）；OO 菜单样式由 OO surface 决定。


## 1.1.33 收口验证（同日）

### A. 托盘/任务栏菜单（用户第一张图）

- OO 0.22.4 的托盘右键 handler 是 `trayRightClick → dispatch async:action/popMenu { resource:{}, resourceType:'tray', mode: AppMode.taskBar(2) }`；用同款 store dispatch 触发的是 OO 真菜单 surface（不是伪造 payload）。
- 实测 `ctx.menu.onOpen` 收到 `kind:'tray'`, `appMode:2`, `appModeName:'taskBar'`；菜单 text 列表包含 `随机播放 / 完整模式 / 开启音乐桌面 / 打开桌面歌词 / 设置 / 退出`（`exitApp`）。
- 在 OO menu-surface DOM 验证：`hide('dummy')` 把「随机播放」隐藏（`完整模式` 是另一个同 id=dummy 的项，保留）；`addBefore('exitApp', ...)` 后在「退出」前出现「托盘E2E项」；点击它触发 `onClick`：`{menuId:'extrancm.menu-probe.tray-e2e', actionId:'extrancm.menu-probe.tray-e2e', appMode:2}`。
- 同时确认 menuclick 的第二个参数是 **appMode**（歌曲 click=0，托盘 click=2）；1.1.33 把 `onClick(info).hotkey` 更名为 `appMode`。

### B. v1 菜单主题共存

- `material-u-theme-ncmv3` 1.0.8：首版（1.1.32）我们的 wrapper 外、theme wrapper 内，theme 1.0.8 后改回 `image_color`，导致 `ctx.menu` 的 iconColor 被覆盖（截图 E2E喜欢变红）。1.1.33 在 runtime 模块加载时提前安装透传 wrapper，使 theme wrapper 在外、ctx.menu 在内；重新截图同款菜单：E2E喜欢恢复绿色，隐藏/加项/文案均保留。`test/native-menu-coexist.test.mjs` 回归了 theme→ctx.menu 顺序。
- `md3e-glass-theme` 1.0.12：自绘主题拦截 `winhelper.popupMenu` 且不调用原 `channel.call` → `window.__menuProbe.opens=0`，页面出现 `.md3e-ctx-menu`（文本仍是原菜单「播放…收藏 下载…」，无 E2E 项），无双重菜单/崩溃。结论：自绘 theme 拥有菜单，ctx.menu 不参与（预期边界）。

### C. OO 0.22.4 真机（alpha.8）

- 安装 alpha.8 到 OO plugin 目录 + temp `menu-probe` .plugin；实际 OO 0.22.4 页面右键歌曲行：`ctx.menu.onOpen` 触发（kind song），OO menu-surface DOM 文本隐藏「下载」、出现「E2E喜欢」「E2E菜单项」；点击 E2E菜单项触发 onClick `{menuId:'extrancm.menu-probe.e2e', appMode:0}`。
- OO menu-surface 的 MenuPanel 对图标用 `background-color: var(--menu-fg)`，不消费 `image_color`：`iconColor`/`setIconColor` 在 OO 无可视效果（此限制写入 api-reference/stability/api-coverage）；text/icon path/hide/add/onClick 生效。
- OO 菜单 surface 可在 CDP 作为 `gui://frontend/menu-surface` target 检查；托盘菜单同上。
