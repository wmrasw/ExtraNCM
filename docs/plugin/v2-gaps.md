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

### 3. ctx.layers.underlay 不是真正客户端背景

- 现象：underlay z-index 100，层根固定在 body 末尾；客户端主内容通常是普通堆叠上下文，因此 underlay 实际盖在主内容之上。只有半透明氛围层可用；不透明背景会遮住界面。
- 临时绕过：真实主题直接覆盖客户端容器背景（见 theme-accent），不用 underlay。
- 建议：让 underlay 真正位于 app root 之下，或新增 theme-background 能力；短期在文档中已标注限制。
- 涉及：src/page/runtime/layers.js；文档已更新。

### 4. 缺少主题样式 API 与槽位归属信号

- 现象：无 ctx.theme.registerStyle 之类接口；主题只能自行写 <head>/根类并自行清理。运行时没有“当前 theme owner”信号；热切换时存在短暂双主题窗口。
- 临时绕过：固定 style id + 根作用域类 + dispose 清理；依赖 host 槽位互斥。
- 建议：提供受控样式注册/令牌 API 与槽位激活事件；或在文档中明确主题插件自行操作 DOM 的约定。
- 涉及：src/page/runtime/、docs/plugin/spec-v2.md。

### 5. 缺少播放页路由/进入离开事件

- 现象：ctx.events 仅有 song-changed / playback-state / progress；没有 page-changed 或 ctx.pages。播放页开关只体现在 #vinyl-page-container DOM/body.vinyl-mode。
- 临时绕过：MutationObserver + ResizeObserver + 几何判定（player-takeover）。
- 建议：增加 page-changed 事件或 ctx.pages.current()/onChange()。
- 涉及：src/page/runtime/store.js、plugins.js、docs/plugin/api-reference-v2.md。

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

### 8. 缺少退出/返回播放页 API

- 现象：播放页关闭由客户端内部 rxjs 流控制，没有公开命令；只能点击原生 tid_vinyl_unfold_btn，且鼠标空闲时页头会被卸载。
- 临时绕过：自绘退出按钮按多个原生选择器尝试，并模拟 mousemove 唤回页头后重试 + Esc 兜底。
- 建议：提供 ctx.pages.back() 或 ctx.player.closePage()。
- 涉及：src/page/runtime/betterncm.js。

### 9. content 层与原生黑胶页 z-index 相同

- 现象：content = 1000，#vinyl-page-container = 1000；目前靠 DOM 顺序（层根在 body 末尾）压住原生页。
- 建议：增加播放页接管专用层级或明确顺序保证；客户端调整挂载顺序时现实现会失效。
- 涉及：src/page/runtime/layers.js。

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
```
