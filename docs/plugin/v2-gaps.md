# v2 能力缺口与实现不一致（2026-12-14）

> 来源：实现真实示例 [theme-accent](./examples/theme-accent) 与 [player-takeover](./examples/player-takeover) 时的实测/静态核对。
> 本文件记录缺陷、临时绕过与建议；**不代表已全部修复**。修复插件契约/权限/层级的改动需单独评审。

## 已修复

### 1. ctx.manifest 缺少 slots / userVisible 等字段

- 现象：运行时 ctx.manifest 只有 name/version/author/description/slug/type/permissions 等；类型声明和文档却暴露 slots、userVisible。
- 修复：运行时补充 slots、userVisible、incompatibleWith、engines、manifest_version、api_version；类型同步。
- 涉及：src/page/runtime/plugins.js、types/extrancm-plugin.d.ts。

### 2. onUnload / onDisable 回调签名

- 现象：运行时以 cb.call(ctx, ctx) 调用，类型却声明无参。
- 修复：类型改为 (ctx: ExtraNCMPluginContext) => void | Promise<void>；无参回调仍兼容。

## 未修复（已记录，需排期/评审）

### 3. ctx.layers.underlay 不是真正客户端背景（已修复）

- 原现象：underlay z-index 100，层根固定在 body 末尾，实际盖在主内容之上。
- 已修复：0.13 将 underlay 改为 z-index -1，节点强制 pointer-events:none；实测负层显示在透明主内容后面、body 背景之上（客户端自身不透明卡片/底栏仍会覆盖，属正常）。
- 剩余：主题若需要整页不透明背景，仍需让客户端容器透明（覆盖容器背景或在主题样式中处理）；underlay 不是“自动替换所有客户端背景”。
- 涉及：src/page/runtime/layers.js；文档已更新。

### 4. 缺少主题样式 API 与槽位归属信号（部分修复）

- 原现象：无主题样式 API；主题只能自行写 head/根类并清理；热切换存在短暂双主题窗口。
- 已修复：0.13 新增 `ctx.theme.registerStyle(css, {id})`（仅 theme 槽位），框架托管 style 节点、同 id 替换、卸载自动清理、开发热重载清理遗留节点；配合 underlay 可作为真背景。
- 剩余：没有 `isActive`/owner 事件信号；host 禁用旧主题到页面 watcher 卸载之间有短暂并存的窗口（主要由 host 重载收敛）；主题仍需自行约定作用域类/选择器。
- 涉及：src/page/runtime/theme.js、plugins.js。

### 5. 播放页路由/进入离开事件（已修复）

- 原现象：没有页面状态/变化事件；只能 MutationObserver + 几何判定。
- 已修复：0.13 新增 `ctx.pages.current()` / `onChange()`；播放页状态直接读 store 的 `page:vinylPage.pageState`（opening/opened/closing/closed），主页面取可见 `#page_pc_*`；无需依赖滞后约 1 秒的 `body.vinyl-mode`。
- 涉及：src/page/runtime/pages.js、api-reference-v2.md。

### 6. seek 与正式播放状态快照（已部分修复）

- 原现象：ctx.ncm 缺少 seek 与 getPlaybackState()。
- 已实现：0.13 增加 `ctx.ncm.getPlaybackState()` 与 `ctx.ncm.seek(seconds)`；`getPlayingProgress()` 补 `position` 别名；API 文档与 types 已同步；player-takeover 改为可点击进度条/←→ 跳转。
- 真机状态：进入播放页时状态快照读取成功；paused 且无 playId 状态下 seek 未改变进度，active 播放状态下的跳转与事件更新仍需复测；客户端 action 变化时也需矩阵回归；同步/Promise 语义见第 12 项。
- 涉及：src/page/runtime/betterncm.js、docs/plugin/api-reference-v2.md。

### 7. 缺少内容区安全区域 / 容器挂载 API

- 现象：只有 fixed 层根；没有“挂到内容区/指定容器”或“获取避开原生导航/顶栏/底栏的安全矩形”的能力。播放页/主内容接管只能硬编码选择器并手动算 rect。
- 临时绕过：player-takeover 计算 .page-header、.page-footer、#page_pc_main_tab、#page_pc_main_nav、footer 的几何。
- 建议：提供 ctx.pages.region(content) 与 ctx.pages.mount(node, { area })，支持动态 ResizeObserver。
- 涉及：src/page/runtime/layers.js。

### 8. 退出/返回播放页 API（已修复）

- 原现象：没有公开关闭命令，只能插件自己点原生控件。
- 已修复：0.13 新增 `ctx.pages.back()`：框架查找原生关闭控件，页头被隐藏时模拟 mousemove 后重试，最后 Esc 兜底，并等待 `pageState` 变为 `closed` 后返回。
- 剩余：客户端更新导致关闭控件变化时需维护框架选择器；dispatch 路线已实测不可用。
- 涉及：src/page/runtime/pages.js。

### 9. content 层与原生黑胶页 z-index 相同（已修复）

- 原现象：content = 1000，#vinyl-page-container = 1000，靠 DOM 顺序。
- 已修复：0.13 新增 `takeover` 层（1500），专用于播放页/主内容整页接管；不再依赖顺序。
- 涉及：src/page/runtime/layers.js；player-takeover 待迁移到 takeover 层。

### 10. config.schema 缺少数值范围/格式校验（部分修复）

- 原现象：schema 子集没有 minimum/maximum/pattern/format: color；管理器数字/颜色输入无法约束。
- 已修复：0.13 起 number/integer 支持 minimum/maximum/multipleOf 并传入 InputNumber；docs 已更新；theme-accent 使用 0–24 范围。
- 剩余：pattern、format: color 未实现；手工改配置仍可越界，插件需自行归一化。
- 涉及：ui/src/App.jsx、docs/plugin/config.md。

### 11. onConfigChange 依赖 1.5s 动作轮询

- 现象：管理器保存配置后写入 runtime action，页面 ui.js 每 1.5s 拉取；非即时推送。
- 建议：文档注明延迟，或改为推送；示例不应假设配置同步立即生效。
- 涉及：src/page/runtime/ui.js。

### 12. ctx.ncm 同步/Promise 语义与进度字段不统一

- 现象：API 文档总体称除同步属性外返回 Promise，但 ctx.ncm 多数方法实际同步；类型只写 Record<string, unknown>；getPlayingProgress().current 与 progress 事件的 position 名称不同。
- 建议：补 ctx.ncm 的正式接口类型，统一单位/字段命名，并说明可同步或 Promise 的兼容方式。
- 涉及：src/page/runtime/betterncm.js、docs/plugin/api-reference-v2.md。

## 验证记录

```text
2026-12-14 真实客户端 3.1.44（临时 LOCALAPPDATA，仅 theme-accent + player-takeover）
theme-accent：
  根类/样式注入成功，body bg rgb(20,22,27)，.cmd-button bg rgb(124,156,255)
  通过 /api/plugin-config 热更新为浅色 #f6f7fb / 橙 #ff7a45，生效
  enabled=false 后根类移除、style 清空
player-takeover：
  点击底栏封面进入黑胶页 → 自绘页挂载于 content 层，rect (0,72) 1058x587
  原生 #page_pc_songplay 被隐藏，.page-header/.page-footer 保留
  原生返回按钮与自绘“退出播放页”均可恢复原生页面并清空隐藏标记
  截图确认布局、封面、标题、进度与控制正常
  2026-12-14 ctx.pages 真机：首页 main/page_pc_home，region 204,72 854x587；打开黑胶页 player，region 0,72 1058x587；onChange opening/opened；back() -> native-button，closing/closed 后 region 恢复
  2026-12-14 层/主题真机：underlay z-index -1 渐变背景在透明主内容后可见；takeover z-index 1500 覆盖在黑胶页之上；ctx.theme.registerStyle/update/remove 生效，禁用插件后样式清空
```
