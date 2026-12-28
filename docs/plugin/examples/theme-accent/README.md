# Accent 主题（theme-accent）

`theme-accent` 是 ExtraNCM v2 的主题示例插件：**默认浅色**，用一套强调色 + 表面色板统一客户端的主按钮、选中导航、tab 下划线、播放键、心形图标、搜索框、列表、播放栏与页面内浮层；也可通过 `backgroundColor` 切到深色。

定位是 **v2 主题能力参考示例**：只使用 `ctx.theme` 托管样式与 `config.schema`，不注入 DOM、不操作客户端 store、不声明权限、不使用 hijack。默认浅色与客户端原生控件（标题栏、原生右键菜单等）保持协调。

| 浅色默认 | 深色背景 | 播放页（+ player-takeover） |
|---|---|---|
| ![light](../../../assets/screenshots/theme-accent-light.jpg) | ![dark](../../../assets/screenshots/theme-accent-dark.jpg) | ![player](../../../assets/screenshots/theme-accent-player.jpg) |

纯主题（禁用 `player-takeover`）的原生播放页：保留封面背景与原生毛玻璃底栏，页脚透明、无深蓝底栏色带：

![纯主题原生播放页](../../../assets/screenshots/theme-accent-player-native.jpg)

> 截图来自 3.1.44 真机；播放页截图同时启用了 `player-takeover` 示例。

## 文件

| 文件 | 说明 |
|---|---|
| `manifest.json` | v2 manifest：`type:"theme"`、`slots:["theme"]`、5 项配置、`permissions: []`、`engines.extrancm >=1.0.0` |
| `main.js` | 色板推导、完整 `--color*` 变量桥接、受控 CSS、`ctx.theme` 托管、热更新、归属/清理 |
| `README.md` | 本说明 |

## 配置（config.schema）

| key | 类型 | 默认 | 说明 |
|---|---|---|---|
| `enabled` | boolean | `true` | 关闭后移除根作用域类与托管样式，恢复客户端原生配色 |
| `accentColor` | color | `#4263eb` | 强调色（`#RGB`/`#RRGGBB`）。会自动压暗以保证白色文字/按钮可读 |
| `backgroundColor` | color | `#f3f5fa` | 页面主背景。亮度 > 0.42 用浅色色板，否则用深色色板 |
| `buttonRadius` | integer | `10` | 0–24px，越界钳制取整；派生输入框/卡片圆角 |
| `playerStyle` | enum | `surface` | `surface`：播放栏中性表面（推荐）；`accent`：播放栏叠加淡强调色 |

管理器保存后通过 SSE 热更新，无需重载页面；非法颜色/圆角/枚举会在插件侧回退并写 `ctx.logger.warn`。

## 实现要点

### 1. 先修“只染一半”：完整桥接原生 `--color*` 变量

客户端在 `<html>` 上内联写入约 80 个 `--color*` 变量。旧版只桥接 Primary/Black/White/Sidebar/Function 的一部分，`--colorSecondary*`、`--colorSidebar9-12` 等仍是原生红色，于是出现“按钮/导航是红色、图标/tab 是蓝紫色”的拼接观感。

现在按语义整体桥接：

```text
Primary1..8        → 强调色文字/图标/下划线（按背景做对比度保护）
Secondary1_1/1_2   → 主按钮、播放键的强调色渐变
Secondary2_1       → 强调色实心
Secondary3_1/3_2   → 强调色 / 强调色柔和底
Sidebar9..12       → 选中导航的强调色渐变
Function11/12      → 强调色文字
Background / White → 页面底色 / 表面色
Black1..12         → 前景色 alpha 阶梯
Sidebar1..7、13    → 侧栏前景（1/0.7/0.6/0.4/0.1/0.06/0.03 原生阶梯）/ 选中项白字
Function1..17      → 中性/语义色（语义蓝、绿、紫、金保留）
```

这样主按钮渐变、底部播放键、选中导航、tab 下划线、搜索图标、logo 等原生组件会一起跟随强调色；显式 CSS 只处理变量覆盖不到或旧版写得不好的地方。注意 Sidebar1..7 的透明度阶梯与 Black 不同（原生为 `1/0.7/0.6/0.4/0.1/0.06/0.03`），用错会让搜索框内部叠加层从 10% 变成 60%。

### 2. 显式收敛的组件

- **选中导航**：压掉原生 `background-image` 渐变，统一用 `accentDeep → accent` 渐变 + 白字与柔和阴影；
- **tab 条**：`.cmd-tabs-bar-line` 保持透明（旧版把它刷成整条蓝紫色块），激活 tab 仅文字/下划线用强调色；
- **搜索框**：输入表面 + 细边框，focus 时强调色边框与焦点环，不整块填充；主页搜索框与听歌识曲按钮原生带粉紫/彩色渐变 `background-image`，需同时 `background-image: none` 清掉（只改 `background-color` 会残留粉渐变）；原生 `::after` 叠加层是 8px 圆角，需与胶囊同步圆角，否则会从四角露出形成“方套圆”；
- **页面背景**：原生会按歌单封面叠一层暖色渐变（如橙/粉），主题统一替换成强调色顶部微光，避免歌单页头部残留粉橘色；
- **顶栏**：主题生效时隐藏原生“换肤”入口（`tid_header_skin_btn`），避免打开原生皮肤面板与主题冲突；主题禁用/卸载后自动恢复显示；
- **列表行**：不再泛匹配 `[class*="CardWrapper_"]`（会误伤搜索/收藏列表里的 `MetaCardWrapper_`，把每首歌的标题单元格变成白色卡片）；保留原生行布局与 hover 整行卡片，只统一文字、播放中序号、链接与选中态；
- **心形/喜欢**：原生的 `url(#gradient)` 红色 SVG 与 `likenumber_red` 是硬编码，统一改为强调色；
- **播放栏**：完整条与迷你条统一表面色；播放键/进度跟随强调色；右下角原生空弹层触发器（`DefaultPlayerContainer_`，40×90 热区、自带白底）在浅色主题下会露成白块，主题内保持透明；
- **播放页（纯主题）**：保留原生按封面生成的背景与底栏 `VinylPageBarWrapper` 的原生毛玻璃（`blur(120px)` + 3% 白底）；主题只把 `.page-footer` / `#page_pc_mini_bar` 设为透明，让底栏与封面背景融合，不再压一条不协调的深蓝底栏；`#vinyl-page-container` 仅保留深色底作为封面缺失/接管过渡时的兜底；标题栏/底栏文字保持白色；底栏进度条统一为强调色，心形跟随强调色；
- **播放页（+ player-takeover）**：接管期间由 `player-takeover` 示例自行透明化原生页头/页脚并关闭底栏 wrapper 的 backdrop-filter，自绘背景铺满整页；默认由示例隐藏原生底栏，此时主题的底栏进度条样式只在关闭该配置后可见；纯主题下底栏偶发亮块问题由示例接管时关闭 blur 解决（纯主题保留原生毛玻璃）；
- **输入/浮层/卡片**：统一表面、边框、圆角、阴影与焦点环；弹窗内层 `ModalContent_` 不再重复套边框/底色。

只改颜色、背景、边框、圆角、阴影与短过渡；**不写** `position`、`z-index`、`overflow`、宽高、margin/padding 等布局属性，不注入 DOM，不遮挡交互。唯一例外是按需求隐藏原生换肤按钮（`display: none`），且作用域限定在主题根类下，禁用/卸载后立即恢复。

### 3. 生命周期（按 v2 标准）

```text
plugin.onLoad(ctx)
  → ctx.theme.registerStyle(css, { id: 'main' })
plugin.onConfigChange → 归一化 → handle.update(css) / remove
ctx.theme.onOwnerChange → 失活时移除根类与样式，恢复 owner 时重新应用
ctx.dispose → 取消 owner 订阅、移除根类、移除托管样式
```

根作用域类 `html.extrancm-theme-accent` 由插件维护（选择器需要）；样式节点完全由 `ctx.theme` 托管，插件不创建/查询/删除 `<style>`，也不操作 `document.head`。

## v2 能力使用

| 能力 | 使用 |
|---|---|
| `manifest_version: 2` / `slots:["theme"]` | 使用 |
| `config.schema` / `ctx.config` / `plugin.onConfigChange` | 使用，热更新 |
| `ctx.theme.registerStyle` | 使用，唯一写样式途径 |
| `ctx.theme.isActive` / `owner` / `onOwnerChange` | 使用，归属变化时撤/加主题 |
| `ctx.dispose` | 使用，完整清理 |
| 权限 / hijack / DOM / store / `ctx.layers` | 未使用 |

## 已知限制：原生右键菜单不在页面 CSS 范围内

客户端的歌曲/列表右键菜单由原生层 `winhelper.popupMenu` 绘制（页面 DOM 里只有隐藏的模板节点），**不是页面元素**，因此 `ctx.theme.registerStyle` 无法改变它的背景/圆角。

- 默认浅色主题与原生菜单的白色外观协调，不影响示例整体统一；
- 若用户切到深色背景，原生右键菜单仍是浅色（Windows/客户端原生窗口行为）；
- 社区主题（如 md3e-glass）通过补丁拦截 `winhelper.popupMenu` 并自绘菜单，属于 v1 DOM/内部通道做法，依赖客户端内部接口且需要自绘菜单动作分发，不适合作为 v2 主题示例的最小依赖；
- 1.1.32 起 v2 提供 **payload-only** 的 `ctx.menu`：可 add/hide/改图标/图标色/onClick（仍是原生/宿主菜单），但不能改背景/圆角/字体；若主题只是统一图标色可写 `ctx.menu.setIconColor(accent)`。完整 CSS 主题化/自绘菜单仍不提供（见 [v2-gaps.md](../../v2-gaps.md) 第 17 项残余）。

## 验证

- 真机 3.1.44（浅色默认）：首页、我喜欢的音乐（搜索框胶囊、无封面暖色背景残留）、tab、搜索聚焦/历史/建议浮层、行 hover、创建歌单下拉与弹窗、播放栏、黑胶播放页（纯主题原生封面背景/透明毛玻璃底栏与 `player-takeover` 自绘整页背景、全屏、退出恢复）逐屏截图确认；强调色统一，无红/蓝混用、无整条色块、无“方套圆”、无嵌套弹窗边框、无播放页上下截断；
- 热更新：`#0f766e` + 圆角 14 与 `#151922` 深色 + `#7c9cff` 均在不重载页面的情况下切换；深色下页面/播放栏/浮层一致；
- 禁用/重新启用：`enabled=false` 后根类与托管样式消失，重新启用后恢复；
- 单元测试：`test/theme-accent.test.mjs` 在 VM 中加载 `main.js`，覆盖 manifest 校验、变量桥接、旧版问题回归、对比度自动压暗、热更新、禁用/启用、owner 变更与清理；
- 构建：`npm run build:examples` 生成 `build/examples/theme-accent-2.0.0.plugin`。

## 仍存在的边界

- 深色背景无法改变原生右键菜单（见上）；
- 原生播放页固定使用深色底（原生 chrome 是白色图标），不随 `backgroundColor` 变浅；
- 语义色（蓝/绿/紫/金）保留在 `--colorSecondary2_2..4`、`Secondary3_3/4`、`Secondary4`、`Function13/14`，不随强调色变化；热搜榜的“热/新/上升”红橙标记、封面上的白色喜欢遮罩等原生语义也保留；
- 选择器来自 3.1.41/3.1.44 实测；客户端大版本升级后 CSS-module 前缀可能变化，需要按真机回归；
- 更多主题相关框架缺口与已修复项见 [v2-gaps.md](../../v2-gaps.md) 与 [examples/README](../README.md)。
