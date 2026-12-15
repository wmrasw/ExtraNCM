# player-content 去耦合：把原生 chrome 还给插件（1.0 前清理）

> 状态：0.14.0 之后的未发布清理（2026-12-15）；3.1.44.205670 真机验证。
> 背景：0.14 把 `fullBleed`、`hideFooter`、原生页头/页脚透明化、底栏 `backdrop-filter` 关闭与 inset 计算放进了框架。用户与审计指出这会把“界面表现策略”变成框架 API，长期导致插件不断要求框架加开关、核心臃肿。
> 结论：v2 是 v1 的扩展，框架只做便利与集成；原生 chrome 的布局与样式由插件用 DOM/CSS 自己处理。相关原则见 [boundary.md](../framework/boundary.md) 第 8 节、[spec-v2.md](../plugin/spec-v2.md) 5.7.3。

## 改了什么

| 位置 | 0.14.0（旧） | 现在（未发布） |
|---|---|---|
| `player-content` 插槽 | 插入容器 + 决定内容区/fullBleed 几何 + 写 `--extrancm-player-inset-*` | 只做：插入 `#vinyl-page-container`、隔离原生 `#page_pc_songplay`、卸载移除节点并恢复原生内容；不写节点几何/inset |
| 原生 chrome 样式 | 框架临时把 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper` 背景透明化并关闭 `backdrop-filter` | 框架完全不碰；由 `player-takeover` 示例用自有 CSS + `<html>` 状态类处理 |
| 隐藏原生底栏 | 框架 `hideFooter:true` 写 `display:none !important` 并重算 inset | 移除框架选项；示例用 `html.extrancm-player-takeover-hide-footer #vinyl-page-container .page-footer{display:none !important}`，配置热切换不重挂载 |
| 安全区 padding | 框架计算并写 `--extrancm-player-inset-top/bottom` | 示例自己读取容器内 `.page-header` / `.page-footer` 几何，写 `--pt-inset-top/bottom`；`region` 仅作刷新信号与响应式类 |
| `fullBleed` / `hideFooter` 选项 | 公开 mount 选项 | 已移除；传旧选项抛出明确迁移错误 |
| 框架通用能力 | `current/onChange/region/watchRegion/back`、`isolate:'player'`、`takeover` 层、原生关闭适配 | **保留**：这些是页面状态、安全区与生命周期集成，不是界面偏好 |

## 示例现在如何自己处理

`docs/plugin/examples/player-takeover/main.js`：

- 挂载：`ctx.pages.mount(root, { slot: 'player-content' })`；根节点加 `.is-slot`，用插件 CSS `position:absolute; left/top:0; width/height:100%; z-index:0` 铺满原生容器（`!important` 同时兼容 0.14 旧框架给节点写 inline 内容区几何的情况）。
- 接管期间在 `<html>` 加 `extrancm-player-takeover-chrome`：自有 CSS 透明化页头/页脚/`#page_pc_mini_bar` 与 `[class*="VinylPageBarWrapper"]`，并关闭其 `backdrop-filter` / `-webkit-backdrop-filter`（修复底栏左侧偶发亮块）。
- 按配置加 `extrancm-player-takeover-hide-footer`：CSS 隐藏 `.page-footer`；配置切换只切类并立即重算 inset，不再卸载/重挂载插槽。
- 安全区：`applyInsets()` 用根节点与原生页头/页脚当前 rect 相减，写入 `--pt-inset-top/bottom`；全屏/隐藏底栏时归零，动画期间也保持稳定（不依赖视口 `region` 的 clamp）。
- 退出/禁用/卸载：`hideRoot()` / `cleanup()` 移除根节点、`is-slot` 与两个 chrome 类；框架按插槽卸载并恢复原生内容。
- 回退页（旧式/FM/语音）：仍走 `takeover` + `region`；不加 chrome 类，不改原生 chrome。

## 兼容性与迁移

- **新示例 + 旧 0.14.0 框架**：未传旧选项，旧框架不会做 chrome 同步；示例 `.is-slot !important` 覆盖旧框架写入的内容区 inline 几何，chrome CSS/隐藏底栏/inset 全部由示例接管。已在安装版 0.14.0 真机验证。
- **旧示例（传 fullBleed/hideFooter）+ 新框架**：`ctx.pages.mount` 抛出 `player-content 插槽不再支持 fullBleed/hideFooter：布局与原生 chrome 样式由插件自行处理（参考 player-takeover 示例）`；0.14 插件升级时删除这两个参数，并按需自行处理布局/chrome。
- **纯主题（禁用 player-takeover）**：完全不受影响；原生 wrapper 仍是 `blur(120px)` + 3% 白底，页脚透明。
- 这是 0.14 实验性插槽选项的移除；因尚未到 1.0，按预发布清理处理，不保留兼容分支（避免框架继续背 chrome 逻辑）。

## 真机验证（2026-12-15，3.1.44.205670，1059×752）

| 场景 | 结果 |
|---|---|
| 新示例 + 旧 0.14.0 安装版 | root `(0,0) 1059×752`、`is-slot`；wrapper `bg transparent / backdrop-filter none`；footer `display:none`；`--pt-inset-top=72px`、`bottom=0px`；`hideFooter=false` 时 footer `display:block`、inset `72/93`；禁用后 html 类移除、wrapper 恢复 `rgba(255,255,255,.03)+blur(120px)` |
| 新框架 + 新示例 | 同上；`fullBleed:true` 旧选项调用返回明确迁移错误；`hideFooter` 热切换不重挂载；全屏 root `(0,0) 1707×1067`、inset `0/0`、页头隐藏，Esc 恢复 `1059×752`、inset `72/0`；退出/禁用后 footer `display:block`、wrapper blur 恢复、`<html>` 类清空、body 无残留；重载后首次播放再打开接管正常 |
| 纯主题 | 禁用 player-takeover 打开原生黑胶页：footer `background transparent`、wrapper `rgba(255,255,255,.03)+blur(120px)`，无深蓝底栏；主题样式与进度/心形正常 |
| 截图 | 接管页：[player-takeover-chrome.jpg](../assets/screenshots/player-takeover-chrome.jpg)（整页背景连续、原生页头可用、底栏隐藏）；纯主题：[theme-accent-player-native.jpg](../assets/screenshots/theme-accent-player-native.jpg) |

![去耦合后的接管页](../assets/screenshots/player-takeover-chrome.jpg)

## 未覆盖

- FM / 语音 / 一起听真实回退页的 chrome 行为（本次改动只涉及黑胶 `player-content` 插槽；回退路径仍走 `takeover`，未重跑真机）。
- 3.1.41、干净 VM、十插件环境 smoke。
- 原生页头/页脚在后续客户端版本的结构/层级变化：示例现在直接依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper`，客户端升级时需更新示例（框架不再替插件兜底这些选择器）；这是把维护责任放回插件后的预期代价。

## 相关

- 原始 0.14 验证记录：[player-takeover-0.14.md](player-takeover-0.14.md)（历史快照，保留旧行为说明）
- 示例说明：[player-takeover README](../plugin/examples/player-takeover/README.md)
- 权限与放权：[permissions.md](../plugin/permissions.md)、[boundary.md](../framework/boundary.md)
