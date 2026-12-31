# v2 能力缺口与实现不一致（2026-12-14 首记，2026-12-15 更新）

> 来源：实现真实示例 [theme-accent](./examples/theme-accent) 与 [player-takeover](./examples/player-takeover) 时的实测/静态核对。
> **历史问题清单说明**：本页保留 2026-12-14 首次整理的缺口编号（#1–#17）与验证记录，便于引用；**不再作为当前能力事实源**。当前能力与实现状态以 [STATUS.md](../STATUS.md)、[api-reference-v2.md](./api-reference-v2.md)、[spec-v2.md](./spec-v2.md) 为准。
> 2026-12-15 重排：原“未修复”区中已修复/已文档化的条目移入第二节，章节按 **仍然开放 / 限制 → 已修复 / 已文档化历史** 排列。当前仍开放的编号项只有 **#15（`back()` 时序，已知行为）** 与 **#17 的残余 CSS 边界**（1.1.32 起 `ctx.menu` 已提供 payload 级 add/hide/icon/icon color 改写）；其余原编号项 #1–#14、#16 均已修复或已文档化。另见“其他已知限制”。
> 修复插件契约/权限/层级的改动仍需单独评审；本页只记录事实与边界。

## 仍然开放 / 限制

### 17. 原生右键菜单 CSS 不可主题化（1.1.32 部分解决：`ctx.menu` payload 改写）

- 现象：客户端歌曲/列表右键菜单由原生层 `winhelper.popupMenu` 绘制（页面 DOM 只有隐藏模板与 `#dawn-mock-meau`），不在页面 CSS 作用域；`ctx.theme.registerStyle` 无法改变其白色背景/圆角/字体。
- 1.1.32 起：v2 `ctx.menu.onOpen(menu)` / `ctx.menu.setIconColor(color)` 可改 payload——新增/隐藏/改文案/改图标/改图标色/禁用/hotkey 标签，并可给新增项绑 `onClick`（追加 `pc-new` 的 `winhelper.onmenuclick` 监听，不覆盖页面原动作）；官服 3.1.44 歌单/歌曲菜单真机验证通过，OO bootstrap VM 通过。**不渲染 HTML**，因此仍未解决菜单背景、圆角、字体等 CSS 主题化。
- 残余现状：默认浅色主题与原生菜单协调；深色背景时原生菜单仍为浅色。社区主题（如 md3e-glass）通过自绘菜单实现完整样式，属于 v1 DOM/内部通道做法；v2 本轮明确不提供自绘菜单（仅 payload 改写）。
- 建议：若未来要完整主题化，需要另立自绘菜单契约并负责 menu_id → 动作分发；未在 1.1.32 提供。
- 1.1.33 收口：runtime 加载时提前占位 `channel.call`，v1 theme wrapper 在外，`ctx.menu` 修改最后生效（`material-u-theme-ncmv3` 1.0.8 实测）；`md3e-glass-theme` 1.0.12 自绘菜单拦截后不调用原 `popupMenu`，`ctx.menu.onOpen` 不参与（不双开，theme 接管）。OO 0.22.4 MenuPanel 不消费 image_color，`iconColor` 只在官方客户端有效。`onClick.info` 的第二个值改名为 `appMode`（实测 0=歌曲、2=托盘）。托盘菜单（appMode2/kind tray）已在 OO 真机 menu-surface 验证 hide/add/onClick。
- 涉及：theme-accent README 已知限制、docs/plugin/api-reference-v2.md `ctx.menu` / `ctx.theme`、docs/plugin/spec-v2.md §5.7.4、内部归档 native-menu-2026-12-28.md。
- 相关已修复：`ctx.theme.isActive/owner/onOwnerChange` 已在 0.13.1 提供（旧版 theme README 曾记录为缺口）；schema `format:color`/`pattern` 与 UI 校验已支持（见第 10 项）。

### 15. back() 成功时页面可能已先隐藏

- 现象：ctx.pages.back() 等待 pageState 变 closed 才返回；插件在 await 后显示“已退出”提示时，自绘页通常已随 closing 隐藏，提示可能不可见。
- 现状：这是已文档化的已知行为（非缺陷修复项）：请结合 onChange 的 closing/closed 做反馈；返回结果仍可用于日志/状态。保留在限制清单中。
- 涉及：src/page/runtime/pages.js、docs/plugin/api-reference-v2.md。

### 其他已知限制（1.0，非原编号缺口）

- **布局矩阵缺口**：3.1.41 基线、真实旧式/FM/语音回退页、一起听/房间播放、评论 tab 等尚未逐项真机覆盖；3.1.44 的窗口全屏已在 0.14 验证，FM 在 3.1.44 走黑胶路径，`#page_pc_userfm_songplay` 回退页仅合成验证。详见 player-takeover-0.13.2.md 与 [STATUS.md](../STATUS.md)“已知限制”。
- **回退页能力**：`ctx.pages` 的旧式/FM/语音回退页没有统一关闭命令，`back()` 只尝试 Esc、可能返回 `unsupported`；这些页面没有 `.page-header`/`.page-footer`，`region` 使用主页面模式。详见 [api-reference-v2.md](./api-reference-v2.md) 的 `ctx.pages`。
- **播放页 chrome 由示例自管**：`player-content` 插槽只负责插入/隔离/清理；`player-takeover` 直接依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper` 的 DOM/层叠与 `z-index:1` 假设；客户端调整 chrome 结构/层级/内联样式时需随示例更新（1.0 起去框架耦合后的预期维护点）。详见 [player-takeover README](./examples/player-takeover/README.md)。
- **进度/状态边界**：原生拖动、暂停中 seek、恢复播放与 `ctx.ncm.seek` 已通过 `AudioPlayer.subscribePlayStatus` 同步；一起听/语音页未覆盖；`ctx.ncm` 读取方法以同步为主但调用方仍建议兼容 thenable，`getPlayingProgress()` 的 `current`/`position` 双字段与 `progress` 事件字段仍需归一化。
- **helper 可选；overlay page 多 owner + 旧文本单实例；FFT 多订阅共享采集**：helper 缺失时 overlay/FFT 不可用，插件应降级；`helper.overlay`（仅 `overlay.*`）的 page 窗口支持多 owner（每 owner 最多 4 个、全局最多 8 个，可与旧文本共存），旧文本 overlay 仍单实例；`audio.fft` 多插件/多订阅共享一路采集，各自获得唯一 `streamId`，不再有单实例占用错误；`source:'netease'`（默认）尝试网易云进程树 loopback，失败回退系统输出；helper 当前不提供 Discord IPC，纯 HTTP/Node 集成不需要 helper。详见 [helper.md](../framework/helper.md) 与 [permissions.md](./permissions.md)。
- **v2 不是沙箱**：v1 是信任模式；v2 是“声明即申请 + 安装/更新确认 + 托管路径检查 + 词法兼容桥守卫”，直接访问 `window.betterncm` / `window.__EXTRANCM_CONFIG__` / DOM 仍可绕过；不提供 v2 沙箱、通用 `mountFile`/`mountDir` 或任意 `exec`。详见 [permissions.md](./permissions.md) §8、[boundary.md](../framework/boundary.md) §8 与 [v2-compat-guard.md](./v2-compat-guard.md)。
- **主题边界**：`ctx.theme` 只覆盖页面 DOM/CSS；原生窗口/原生右键菜单（`winhelper.popupMenu`）不可主题化。1.1.32 的 `ctx.menu` 仅做 payload 级 add/hide/icon/icon color，不能改背景/圆角（即 #17 残余）。
- **残余边界**：直接改配置文件仍可绕过管理器前端校验（#10 残余）；复杂 JSON Schema 不支持；`ctx.pages.back()` 在回退页可能失败（#13 残余）；关闭控件选择器随客户端更新需维护（#8 残余）。

## 已修复 / 已文档化历史（0.x → 1.0）

> 以下条目均已修复或已文档化；多数在 0.13 完成，0.13.1–0.14 继续补齐，1.0 做了边界收口（如 `player-content` 精简、`ctx.host.netFetch` 去重、helper 权限/owner、v2 兼容桥守卫）。每条保留原始编号与验证/残余说明。

### 1. ctx.manifest 缺少 slots / userVisible 等字段

- 现象：运行时 ctx.manifest 只有 name/version/author/description/slug/type/permissions 等；类型声明和文档却暴露 slots、userVisible。
- 修复：运行时补充 slots、userVisible、incompatibleWith、engines、manifest_version、api_version；类型同步。
- 涉及：src/page/runtime/plugins.js、types/extrancm-plugin.d.ts。

### 2. onUnload / onDisable 回调签名

- 现象：运行时以 cb.call(ctx, ctx) 调用，类型却声明无参。
- 修复：类型改为 (ctx: ExtraNCMPluginContext) => void | Promise<void>；无参回调仍兼容。

### 3. ctx.layers.underlay 不是真正客户端背景（已修复）

- 原现象：underlay z-index 100，层根固定在 body 末尾，实际盖在主内容之上。
- 已修复：0.13 将 underlay 改为 z-index -1，节点强制 pointer-events:none；实测负层显示在透明主内容后面、body 背景之上（客户端自身不透明卡片/底栏仍会覆盖，属正常）。
- 剩余：主题若需要整页不透明背景，仍需让客户端容器透明（覆盖容器背景或在主题样式中处理）；underlay 不是“自动替换所有客户端背景”。
- 涉及：src/page/runtime/layers.js；文档已更新。

### 4. 缺少主题样式 API 与槽位归属信号（已修复，示例已迁移）

- 原现象：无主题样式 API；主题只能自行写 head/根类并清理；热切换存在短暂双主题窗口。
- 已修复：0.13 新增 `ctx.theme.registerStyle(css, {id})`（仅 theme 槽位），框架托管 style 节点、同 id 替换、卸载自动清理、开发热重载清理遗留节点；配合 underlay 可作为真背景。
- 已补：页面运行时 theme 槽守卫——加载新的 theme 槽插件时先卸载已加载的旧 theme，避免热切换短暂双主题（host 仍负责启用/禁用与重载）。
- 已补：0.13.1 新增 `ctx.theme.isActive()`、`ctx.theme.owner()`、`ctx.theme.onOwnerChange(fn)`；owner 随运行时槽位加载/卸载更新并触发事件；监听随插件卸载自动清理。
- 涉及：src/page/runtime/theme.js、plugins.js。

### 5. 播放页路由/进入离开事件（已修复，示例已迁移）

- 原现象：没有页面状态/变化事件；只能 MutationObserver + 几何判定。
- 已修复：0.13 新增 `ctx.pages.current()` / `onChange()`；播放页状态直接读 store 的 `page:vinylPage.pageState`（opening/opened/closing/closed），主页面取可见 `#page_pc_*`；无需依赖滞后约 1 秒的 `body.vinyl-mode`。
- 涉及：src/page/runtime/pages.js、api-reference-v2.md。

### 6. seek 与正式播放状态快照（已修复）

- 原现象：ctx.ncm 缺少 seek 与 getPlaybackState()。
- 已实现：0.13 增加 `ctx.ncm.getPlaybackState()` 与 `ctx.ncm.seek(seconds)`；`getPlayingProgress()` 补 `position` 别名；API 文档与 types 已同步；player-takeover 改为可点击进度条/←→ 跳转。
- 真机状态：进入播放页时状态快照读取成功；paused 且无 playId 时 seek 无效属预期。2026-12-14 复测确认：**原生 seek 实际生效**（播放页 footer 时间/进度条跳到目标）；此前“未跳转”的根因是 `audioplayer.getPlayedTime` 在 seek 后仍返回旧时间轴，导致 `getPlayingProgress()`/`progress` 事件滞后。
- 修复：`store.js` 在 `ctx.ncm.seek` 后累计记录 `progressOffset` 并校正回读/事件；`player-takeover` 恢复点击/←→跳转。实测普通在线搜索曲目连续 `seek(60)→seek(120)→seek(30)` 回读 60→121.9→31.6，footer 同步。
- 剩余：0.14 已通过 `AudioPlayer.subscribePlayStatus` 订阅 `seek`/`playprogress`/`playstate`（旧事件桥回退），直接拖动原生 footer/进度条、恢复播放、播放中/暂停中 seek 均可同步回读；其他客户端版本仍需矩阵回归；paused 无 playId 时不生效。
- 涉及：src/page/runtime/store.js、src/page/runtime/betterncm.js、docs/plugin/api-reference-v2.md。

### 7. 缺少内容区安全区域 / 容器挂载 API

- 原现象：只有 fixed 层根；没有“挂到内容区/指定容器”或“获取避开原生导航/顶栏/底栏的安全矩形”的能力。播放页/主内容接管只能硬编码选择器并手动算 rect。
- 已实现（0.13 / 0.13.1 / 0.14）：`ctx.pages.region('content')`、`watchRegion('content')` 提供安全内容区；`ctx.pages.mount(node, { area:'content', layer, isolate })` 自动挂到受控层并跟随 region；`ctx.pages.mount(node, { slot:'player-content' })` 把节点插入原生 `#vinyl-page-container`、隔离 `#page_pc_songplay`，随原生展开/收起动画移动。
- 1.0 收口：`player-content` 只保留插入/隔离/清理，不写节点几何/inset，也不代管原生 chrome；布局、安全区 padding、透明化与隐藏底栏由插件用 DOM/CSS 自行处理（player-takeover 示例即如此）。
- 剩余：`player-content` 仅黑胶页可用，回退页抛错需回退到 `takeover` + `region`；动画/全屏下的生命周期细节见 [player-takeover README](./examples/player-takeover/README.md)。
- 涉及：src/page/runtime/pages.js、src/page/runtime/layers.js、docs/plugin/api-reference-v2.md。

### 8. 退出/返回播放页 API（已修复，示例已迁移）

- 原现象：没有公开关闭命令，只能插件自己点原生控件。
- 已修复：0.13 新增 `ctx.pages.back()`：框架查找原生关闭控件，页头被隐藏时模拟 mousemove 后重试，最后 Esc 兜底，并等待 `pageState` 变为 `closed` 后返回。
- 剩余：客户端更新导致关闭控件变化时需维护框架选择器；dispatch 路线已实测不可用；回退页只能尝试 Esc（见“其他已知限制”）。
- 涉及：src/page/runtime/pages.js。

### 9. content 层与原生黑胶页 z-index 相同（已修复，示例已迁移 takeover）

- 原现象：content = 1000，#vinyl-page-container = 1000，靠 DOM 顺序。
- 已修复：0.13 新增 `takeover` 层（1500），专用于播放页/主内容整页接管；不再依赖顺序。
- 迁移现状：player-takeover 在 0.13.2 迁移到 `ctx.pages.mount`；0.14 起黑胶页改用 `player-content` 插槽（1.0 起精简为只插入/隔离/清理），旧式/FM/语音回退页仍用 `takeover` 整层隔离。
- 涉及：src/page/runtime/layers.js、src/page/runtime/pages.js；player-takeover 已迁移。

### 10. config.schema 缺少数值范围/格式校验（已修复）

- 原现象：schema 子集没有 minimum/maximum/pattern/format: color；管理器数字/颜色输入无法约束。
- 已修复：0.13 起 number/integer 支持 minimum/maximum/multipleOf；string 支持 pattern 与 format:color（管理器取色器 + 文本输入，保存前校验）；theme-accent 使用 0–24 和 format:color；单测覆盖。
- 剩余：直接改配置文件仍可绕过前端校验，插件需自行归一化；复杂 JSON Schema 仍不支持。
- 涉及：ui/src/App.jsx、ui/src/config-validate.js、docs/plugin/config.md。

### 11. onConfigChange 依赖 1.5s 动作轮询（已修复）

- 原现象：管理器保存配置后写入 runtime action，页面 ui.js 每 1.5s 拉取；非即时推送。
- 已修复：host 新增 SSE `/api/runtime/actions/stream`（150ms 扫描队列，token 校验），页面优先 EventSource 订阅，并保留 1.5s 轮询回退；实测配置保存到 onConfigChange 生效 138–171ms。
- 涉及：src/host/server.mjs、src/page/runtime/ui.js、docs/plugin/config.md。

### 12. ctx.ncm 同步/Promise 语义与进度字段不统一（已修复）

- 原现象：API 文档总体称除同步属性外返回 Promise，但 ctx.ncm 多数方法实际同步；类型只写 Record<string, unknown>；getPlayingProgress().current 与 progress 事件的 position 名称不同。
- 已修复：0.13 补 `ExtraNCMNcm` 正式类型（控制返回 boolean | Promise<boolean>）；API 文档明确读取同步、控制同步返回 dispatch 结果、seek 非法规格返回 Promise(false)；`getPlayingProgress()` 同时给 `current` 与 `position`；`getPlaybackState()` 已补。
- 后续：0.14 已通过 `AudioPlayer.subscribePlayStatus` 订阅 `seek`/`playprogress`/`playstate`（旧 `legacyNativeCmder` 事件桥回退）校准原生 UI seek 与 offset，不再依赖单一 `onSeek` 路径，见第 6 项。读取方法仍以同步为主，调用方建议兼容 thenable；`current`/`position` 双字段保留。
- 涉及：src/page/runtime/betterncm.js、src/page/runtime/store.js、types、docs/plugin/api-reference-v2.md。

### 13. ctx.pages 播放页模型只覆盖黑胶页，且无 footer/chrome 快照（已修复）

- 原现象：player 模型只读 page:vinylPage；旧式/FM/语音页面不进入 player；无 footer 可见性。
- 已修复：0.13 在黑胶页 closed 时检测可见的 `#page_pc_songplay` / `#page_pc_voiceplay` / `#page_pc_userfm_songplay`，返回 `source:'page'`、`pageId`、`state:'opened'`；区域使用主页面模式；`back()` 对 page 源尝试 Esc，失败明确返回 unsupported。新增 `footerHidden`。
- 剩余：旧式/FM/语音页面没有统一关闭命令；`back()` 可能失败（返回 unsupported）；各布局仍需真机矩阵确认（见“其他已知限制”）。
- 涉及：src/page/runtime/pages.js、pages-pure.js；player-takeover 的播放页检测/关闭/region 已不依赖 DOM 选择器，但布局、原生 chrome 透明化/隐藏底栏与安全区 padding 仍由示例直接查询 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper` 并用 CSS/JS 处理（1.0 起去框架耦合后的预期维护点，见 README）。

### 14. takeover 层只做视觉覆盖，不处理焦点/辅助技术（已修复）

- 原现象：takeover 只设置 z-index 1500；底层原生播放页仍在焦点/辅助技术树。
- 已修复：takeover 挂载即激活：框架给被覆盖的原生页面内容设置 `visibility:hidden!important` + `aria-hidden=true` + `inert`，保留原生 `.page-header`/`.page-footer`；MutationObserver 处理 React 重建；卸载时恢复原属性；示例改为仅在激活时挂载、隐藏时卸载。
- 剩余：若插件在隐藏期间仍保持 takeover 挂载，会隐藏底层页面；文档已注明挂载即激活。
- 涉及：src/page/runtime/layers.js；player-takeover 已改为激活时挂载。

### 16. ctx.theme remove 后 update 语义（已文档化）

- 现象：handle.remove() 后再 update(css) 会重建并挂载样式节点，原未写入文档。
- 处理：api-reference/spec 已补充说明；theme-accent 重新启用依赖该语义并已真机验证。

## 验证记录

> 以下为 2026-12-14/15 的历史验证记录；1.0 清理后的最小 `player-content` 插槽与示例自管 chrome/底栏验证见 [player-takeover README](./examples/player-takeover/README.md)（2026-12-15，3.1.44）；原生拖动/暂停中 seek/恢复播放的 0.14 真机记录见 player-takeover-0.13.2.md。当前状态仍以 [STATUS.md](../STATUS.md) 为准。

```text
2026-12-15 0.14 真机（3.1.44）：theme-accent 2.0.0 浅色/深色/青绿热更新、搜索浮层、创建歌单下拉与弹窗、原生与 player-takeover 播放页、禁用/重启用均验证；player-takeover 原生内容插槽与真实鼠标进度同步验证（见 player-takeover-0.13.2.md）。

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
  2026-12-14 player→pages.mount 真机：黑胶页激活时 root 自动挂 takeover 层，rect 0,72 1058x587；退出后 takeover 层清空、home 恢复 visible/非 inert、页面回到 main/page_pc_home（已修复 mount 内触发 onChange 的重入问题）。
  2026-12-14 安装版 0.13.2 真机：player-takeover 点击进度条（约 50%）从 0:03 跳到 1:47，回读/进度事件/自绘 UI 一致；0.13.1→0.13.2 更新成功。
  2026-12-14 mount/owner 真机：ctx.pages.mount(content) 首页 205,72 853x587，进入播放页自动更新 0,72 1058x587，卸载移除并恢复 inline style；mount(takeover) 挂载后 home hidden/inert，卸载恢复；ctx.theme.isActive()=true、owner()='theme-accent'。
  2026-12-14 回退页/takeover 隔离验证：注入可见 #page_pc_voiceplay 后 ctx.pages 稳定返回 kind=player/source=page/pageId=page_pc_voiceplay，region 主模式 205,72 853x587；takeover 挂载后 home 与回退页被隐藏并带 inert/aria-hidden，header/footer 保留；移除回退页后自动释放并恢复 home。
  2026-12-14 迁移后真机（0.13 临时版本，3.1.44）：
    theme-accent：style 归属 theme-accent/main；热更新浅色/橙色；enabled=false 去除样式与根类；重新启用用同一 handle 重建；禁用插件后无残留
    player-takeover：打开黑胶页后 root 在 extrancm-layer-takeover(z=1500)，rect (0,72) 1058x587，原生 header/footer 保留，native content 不再隐藏、无 hidden 属性；自绘“退出播放页”与原生返回均关闭页面
```
