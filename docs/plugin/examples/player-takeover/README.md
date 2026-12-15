# 播放页接管示例（player-takeover）

真实可用的 v2 播放页接管示例：通过 `ctx.pages` 检测播放页，用 `player-content` 插槽把自绘页挂进原生播放页容器，由原生展开/收起动画直接带动；**整页布局、原生页头/页脚透明化与隐藏底栏都由本示例自己用 DOM/CSS 处理**（v2 是 v1 的扩展，可直接用 DOM 与 `betterncm.*`，不必等框架加界面选项）；展示封面 / 歌名 / 歌手 / 专辑 / 播放状态 / 进度（可点击或 ←/→ 跳转）/ 上一首 / 播放暂停 / 下一首 / 退出；原生顶部栏与主页面保留；旧式/FM/语音回退页退回 `takeover` 层。离开播放页、禁用或卸载时自绘页与 chrome 状态类移除，原生页面恢复原样。

> 定位：**v2 能力参考示例 / 播放页插件起始模板，不是官方播放页插件**（官方源只维护 `spectrum-overlay`）。它证明播放页接管、原生动画、进度同步与生命周期边界可以只用 v2 正式能力完成；不追求覆盖歌词、队列等完整播放器功能。
>
> 槽位：`slots: ["player"]`（语义是播放页接管，不是常驻小卡片）。本示例**不声明任何权限**、不使用 hijack、不读取内部 store、不使用全局 localStorage、不写任意路径。**原生播放页 chrome 的布局/透明化/隐藏底栏由示例自己查询 DOM 并写 CSS 处理**（`#vinyl-page-container`、`.page-header`、`.page-footer`、`#page_pc_mini_bar`、`VinylPageBarWrapper`）；这是 v2 允许的直接能力，也是去框架耦合后的取舍：客户端 chrome 结构变化时要随示例一起维护。
> 需要 ExtraNCM 0.14+（`player-content` 插槽）；回退页使用 0.13+ 的 `takeover` 层与 `region`。manifest 的 `engines.extrancm` 为 `>=0.13.0`。示例同时兼容 0.14 旧框架（用 `.is-slot !important` 自铺满）与去耦合后的框架；1.0 前清理记录了 [player-content-chrome.md](../../../compatibility/player-content-chrome.md)。

## 文件

| 文件 | 说明 |
|---|---|
| `manifest.json` | manifest_version 2；`slots: ["player"]`；`config.schema`（启用 / 显示进度与跳转 / 显示专辑名 / 隐藏播放页底栏（默认开）/ 强调色）；无额外权限 |
| `main.js` | `ctx.pages` 状态、最小 `player-content` 插槽（只插入/隔离/清理）与回退 `takeover` 挂载；插件自行用 DOM/CSS 铺满容器、透明化原生 chrome、关闭 wrapper blur、按配置隐藏底栏并计算安全区；自绘播放页、事件与控制、`ctx.pages.back()` 退出、清理 |
| `README.md` | 本说明（行为、验证状态、仍存在的风险与框架缺口） |

## 行为

### 1. 播放页检测与显示时机

- 只通过 `ctx.pages.current()` 与 `ctx.pages.onChange(fn)` 判断页面，读取 `player.open` / `state` / `fullscreen` / `headerHidden` / `displayType`。
- **`opening` / `opened` / `closing` 都显示自绘页**：自绘页挂进原生播放页容器，原生展开/收起动画直接带动它；`closed` 后卸载。
- 不监听全页 DOM 变化、不读 `body` class、不做几何扫描；原生顶部栏或其它方式退出播放页时，由 `onChange` 驱动卸载。

### 2. 原生播放页内容插槽（首选）与回退

- 自绘页通过 `ctx.pages.mount(root, { slot:'player-content' })` 挂载：框架只把节点插入原生 `#vinyl-page-container`、隐藏/隔离原生播放页内容 `#page_pc_songplay`、在卸载时移除节点并恢复原生内容；原生展开/收起动画直接带动自绘页，没有原生内容露出或内容重排。
- 整页布局归插件：根节点带 `.is-slot`，自有 CSS `position:absolute; left/top:0; width/height:100%; z-index:0` 铺满原生容器（`!important` 同时兼容 0.14 旧框架写入 inline 内容区几何的情况）；自绘页位于原生页头/页脚下方，控件仍可交互。
- 原生 chrome 归插件：接管期间在 `<html>` 加 `extrancm-player-takeover-chrome`，自有 CSS 将原生页头、页脚、`#page_pc_mini_bar` 与底栏 `VinylPageBarWrapper` 背景透明化，并关闭其 `backdrop-filter`（底栏原生 `blur(120px)` 会在悬停/重绘时对整页背景做不确定采样，导致左侧偶发变亮）；退出/禁用/卸载时移除类，原生样式立即恢复。
- 隐藏底栏（`hideFooter`，默认 `true`）：配置开关只切换 `<html>` 上的 `extrancm-player-takeover-hide-footer` 类，自有 CSS 把原生 `.page-footer` 设为 `display:none !important`；不需要重挂载插槽。关闭配置项后底栏恢复可见；自绘页不提供音量、播放列表、歌词、音质等原生底栏按钮，隐藏后这些入口不可用；需要时可在管理器关闭“隐藏播放页底栏”。
- 安全区：`applyInsets()` 用根节点 rect 与容器内当前可见 `.page-header` / `.page-footer` rect 相减，写入 `--pt-inset-top` / `--pt-inset-bottom`；全屏或隐藏底栏时对应值归零。自绘 `.pt-shell` 用这两个变量加 padding，内容避开原生 chrome，而渐变与光晕从页头到页脚连续铺满；动画期间直接读 DOM 几何，不依赖视口 `region` 的 clamp。
- 原生页头/页脚与主页面保留：展开/收起时自绘页、原生页头/页脚一起随原生容器上下移动；主页面在滑入/滑出时自然露出。
- 全屏切换：原生页头隐藏后示例的 `applyInsets()` 重算为 `0/0`，自绘页随容器铺满整个窗口；退出全屏后恢复 `72/0`（隐藏底栏时）或 `72/93`（显示底栏时）。
- 旧式 / FM / 语音回退页没有黑胶容器，自动回退到 `ctx.pages.mount(root, { area:'content', layer:'takeover', isolate:true })` 并沿用 region 几何与 200×120 可用性检查。
- 保留响应式：宽 `< 680` 或高 `< 440` 加 `is-compact`，宽 `< 560` 加 `is-narrow`（等 `opened` 后按 region 计算，避免动画中重排）。

### 3. 自绘播放页与退出

- 展示与控件：封面（失败/无封面降级为渐变 + ♪）、歌名、歌手、专辑、状态徽标、进度条与时间、上一首 / 播放暂停 / 下一首、提示行、右上角“退出播放页”；保留 `aria-label` / `role="slider"` / `data-testid`。
- 打开/收起：自绘页位于原生播放页容器内，原生 `translateY(752→0)` / `0→752` 约 450ms 动画直接带动它；原生播放页内容全程被隐藏，不露面；页头/页脚与自绘页一起滑入/滑出，主页面在滑入/滑出时可见；
- 退出：保留 overlay 点击盾约到 `closed` 后 400ms，避免关闭动画期间连点穿透；
- 进度可点击或按 ←/→（±5 秒）跳转，调用 `ctx.ncm.seek(seconds)`；无 `seek` 时降级只读（`aria-disabled="true"`、隐藏可点击样式、提示只读）。0.13.2 已修复 seek 后进度回读滞后问题。
- 退出按钮直接 `await ctx.pages.back()`：请求期间禁用按钮并提示“正在退出播放页…”，完成后显示成功方式或错误原因并记录 logger；不再查找/点击原生关闭控件，也不再模拟鼠标唤回或 Esc。
- 原生顶部栏仍可退出播放页；`onChange` 收到 `closing` 时保持自绘页随原生收起，`closed` 后卸载插槽，无需插件恢复 DOM。
- 配置（`onConfigChange` 热更新）：`enabled` 关闭立即隐藏、开启后按当前页面状态恢复；`showProgress` / `showAlbum` 控制显示；`accent` 自动计算深/浅前景色。

### 4. 数据、事件与播放控制

- 订阅 `ctx.events`：`song-changed`、`playback-state`、`progress`。
- 初始化、进入播放页、控制/seek 后单次读取 `ctx.ncm.getPlayingSong()` / `getPlayingProgress()` / `getPlaybackState()`；兼容同步返回与 Promise。
- 事件/快照归一化：`song-changed` 与 `getPlayingSong()` 同形；进度统一到 `current`（兼容 `position`）；`playback-state` 使用 `{ state, playingState }`（2/1/0/-1）；`playId` 不一致时丢弃旧进度。
- 不设 `setInterval`、不轮询；进度来自框架的 `progress` 事件（播放中约 250ms 节流，融合原生 `AudioPlayer` 的 `playprogress`）与单次 `getPlayingProgress()` 读取；状态另由原生 `playstate` 即时同步。仅在控制/seek 后保留一次 180ms 的 `setTimeout` 快照刷新，并在 `ctx.dispose` 清理。
- 控制：`togglePlay()`，缺少时按状态回退 `play()` / `pause()`；`prev()` / `next()`；统一 `try/catch` + thenable 检测，失败或 `false` 时在页面提示并记录 logger。
- 不调用 `ctx.ncm.dispatch`、不直接操作客户端 store。

### 5. 清理

`ctx.dispose(cleanup)` 统一清理：

- 调用 `ctx.pages.onChange` / `watchRegion` 返回的 unsubscribe（框架也会自动清理，插件仍显式调用）；
- 退订 `ctx.events`，移除按钮 / 进度 / 封面监听器，清理 180ms 刷新定时器；
- 移除 `<html>` 上的 `extrancm-player-takeover-chrome` / `extrancm-player-takeover-hide-footer` 类（恢复原生 chrome 的毛玻璃/页脚）；
- 调用 `player-content` 插槽或回退 `takeover` 层的卸载函数，移除自绘 root 与注入的 `<style>`；插槽卸载由框架移除节点并恢复原生内容；
- 示例通过插件自有 CSS/DOM 处理原生 chrome，但仍在退出/禁用/卸载时全部还原；不修改原生节点内联 style，不写死恢复逻辑。

禁用（含 `enabled=false`）、卸载、更新重载都会触发清理；页面关闭由隐藏自绘页完成。

## 使用

在仓库根目录打包：

```bash
npm run build:examples
```

或复制本目录到 `%LOCALAPPDATA%\ExtraNCM\plugins_dev\player-takeover\` 开发调试，也可以：

```bash
npm run pack:plugin -- docs/plugin/examples/player-takeover
```

安装/启用后打开网易云音乐播放页（黑胶页，或框架识别的旧式/FM/语音播放页）即可看到自绘页；点击原生顶部栏返回/关闭或自绘页“退出播放页”恢复。`slots: ["player"]` 是独占槽位，与其他播放页插件互斥。

## 验证状态与已知风险

![player-takeover 去耦合后真机截图](../../../assets/screenshots/player-takeover-chrome.jpg)

- **当前实现验证（去耦合后，2026-12-15，3.1.44，1059×752）**：
  - 框架 + 示例：`player-content` 只插入/隔离；root 用 `.is-slot` 铺满 `(0,0) 1059×752`；`<html>` 带 `extrancm-player-takeover-chrome` / `extrancm-player-takeover-hide-footer`；默认 `hideFooter=true` 时 footer `display:none`、wrapper `bg transparent / backdrop-filter none`、`--pt-inset-top=72px` / `bottom=0px`；`hideFooter=false` 时 footer `display:block`、inset `72/93`，切换仅切类不重挂载；全屏 root `1707×1067`、inset `0/0`、页头隐藏，Esc 恢复 `1059×752`、`72/0`；退出/禁用/卸载后 html 类移除、wrapper 恢复 `rgba(255,255,255,.03)+blur(120px)`、footer 恢复、body 无残留；重载后首次播放再进入正常；传旧 `fullBleed:true` 返回明确迁移错误。
  - **兼容旧框架**：新示例 + 安装版 0.14.0 旧框架同样验证通过（`.is-slot !important` 覆盖旧框架 inline 内容区几何；chrome/底栏由示例自己处理）。完整记录见 [player-content-chrome.md](../../../compatibility/player-content-chrome.md)。
  - 进度同步（真实鼠标，0.14 验证，未受本次去耦合影响）：原生拖动 35%→65% 后自绘 `147.8`（2:27）/原生 `02:27`，随后 `149.4`/`02:29` 继续前进、无 loading；暂停中拖动后恢复播放、自绘 seek 后原生拖动、自绘暂停/播放均同步。详见 [player-takeover-0.13.2.md](../../../compatibility/player-takeover-0.13.2.md)。
- **0.14 时期验证（历史记录，框架代管 fullBleed/hideFooter/chrome，已被本次清理取代）**：
  - 原生播放页内容插槽（0.14 fullBleed + hideFooter）：默认 `hideFooter=true`，opened 时 root 铺满 `(0,0) 1059×752`、`z-index:0`；原生 `.page-footer` 为 `display:none`，`inset` 为 `72px/0px`，`.pt-shell` padding `105.9px 33.9px 33.9px`；切到 `hideFooter=false` 后底栏恢复 `display:block`、`inset=72/93`、padding 恢复 `126.9px` 底部，再切回 `true` 重新隐藏；exit 后底栏 `display:block` 且 inline style 恢复为空，重新进入后再次隐藏。原生页头仍为 `z-index:1` 可交互；`#page_pc_songplay` 为 `visibility:hidden/inert/aria-hidden`；窗口全屏 `(0,0) 1707×1067`、inset `0/0`，Esc 后恢复；关闭主题时整页背景仍统一。
- **0.13 时期静态/模拟验证（历史记录，当时为 takeover 方案）**：`node --check` 通过；v2 manifest 校验通过；在临时模拟 DOM 中运行 `main.js` 冒烟通过（启动只挂载 `takeover` 层且关闭态隐藏 → `opening` 保持隐藏 → `opened` 显示并读取 `region` 矩形 → 页头隐藏/全屏/displayType 更新 → 内容区变化驱动 `is-compact`/`is-narrow` → 异常区域隐藏与恢复 → 歌曲/进度/状态事件 → 点击与键盘 seek、只读降级 → 控制/错误提示 → 配置热更新/禁用/启用 → `ctx.pages.back()` 成功/失败/拒绝/重复点击 → 原生关闭由 `onChange` 隐藏 → dispose 取消订阅、卸载层、移除样式）。未启动客户端，未运行 `npm run build:examples`。
- **0.13 时期真机验证（2026-12-14，历史记录，当时为 takeover 整层方案）**：进入黑胶页后自绘页显示在 `extrancm-layer-takeover`（z-index 1500），rect (0,72) 1058x587；原生 `.page-header`/`.page-footer` 保留，框架隔离底层原生内容（visibility/inert），header/footer 保持可见；自绘“退出播放页”与原生返回按钮均关闭页面；截图确认主题配色、封面、标题、进度与控制正常。
- **未验证 / 仍存在的风险**：
  1. **关闭后空白（0.13.2 后已修复）**：客户端原生可能在关闭 vinyl 后残留 `body.vinyl-mode`，导致主内容被 `should-hide-under-vinyl-mode` 隐藏；框架在 `closed` 时清理残留类名，示例在 `closing` 保持自绘页随原生收起并用退出点击盾防止穿透。详见 [布局验证记录](../../../compatibility/player-takeover-0.13.2.md)。
  2. **seek / 进度同步（0.13.2 初步修复，0.14 加固）**：原生 seek 实际生效，但 `audioplayer.getPlayedTime` 在 seek 后仍返回旧时间轴。0.13.2 用 offset 校正 `ctx.ncm.seek`；0.14 改为优先订阅原生 `AudioPlayer.subscribePlayStatus` 的 `seek`/`playprogress`/`playstate`（旧事件桥回退），原生进度条拖动、暂停中拖动、恢复播放与自绘 seek 均同步；已验证原生拖动后进度继续前进、不再卡 loading。详见兼容记录。
  3. **封面临时失败**：封面直接使用歌曲数据中的 URL；同一 URL 加载失败后仅降级为占位图、不会自动重试，需切换歌曲或重新进入；`orpheus://` / 防盗链场景需真机确认。
  4. **不同布局**：3.1.44 已核对黑胶、FM（经黑胶）、窗口全屏；一起听（需房间）、语音播放页、3.1.41、评论 tab、macOS 等未逐项真机核对；`ctx.pages` 黑胶页来自 store `page:vinylPage`，旧式/FM/语音页由框架检测可见的 `#page_pc_songplay` / `#page_pc_voiceplay` / `#page_pc_userfm_songplay`（`source:'page'`），`region` 由框架统一计算。FM/语音页面的 `back()` 只能尝试 Esc，可能返回 unsupported，需使用原生返回/导航。
  5. **takeover 与原生弹层层级**：`takeover`（1500）高于原生黑胶页（1000），但原生弹窗/菜单/Toast 或未来更高层级、Portal 的叠放关系未验证；框架的 `floating`/`overlay`/`modal`/`toast` 层级可覆盖 `takeover`。
  6. **原生 chrome 由示例自己维护**：黑胶页走 `player-content` 插槽，框架只隐藏/隔离 `#page_pc_songplay` 并保留页头/页脚；回退页走 `takeover` 整层隔离（`visibility:hidden` + `inert` + `aria-hidden`）。示例现在直接依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper` 的 DOM/层叠与 `z-index:1` 假设来铺满背景、透明化、隐藏底栏和计算安全区；客户端改动 chrome 结构/层级/内联样式时需随示例更新（这是去框架耦合后的预期维护点）。真机已验证 3.1.44 下原生内容隐藏、头/尾栏可交互、chrome 透明与退出/禁用恢复；若插槽不可用仍回退 `takeover` 层。
  7. **返回结果时序**：`ctx.pages.back()` 依赖框架的关闭控件适配与状态轮询；成功时可能先隐藏自绘页再 resolve，成功提示不一定可见（会写 logger）；失败时显示错误并可用原生顶部栏返回。
  8. **状态/进度时序**：0.14 起播放/暂停由原生 `playstate` 即时同步、进度由 `playprogress` 驱动；仍保留 1Hz `getPlayedTime` 回读与 180ms 单次刷新作为回退/兜底。`ctx.ncm` 同步/Promise 语义与进度 `current`/`position` 两套命名仍不统一，示例保留兼容归一化。
  9. **配置生效延迟**：0.13.1 起配置通过 SSE 推送（实测约 140–170ms），EventSource 不可用时回退 1.5s 轮询。
  10. 自绘页未实现歌词、音量、播放模式、队列、收藏/评论等完整播放器功能；这是示例范围的刻意取舍。底栏默认隐藏（`hideFooter=true`），因此音量、播放列表、歌词、音质等原生底栏入口默认不可用；需要时在管理器关闭“隐藏播放页底栏”，恢复原生底栏；顶部栏仍保持原生行为。

重载页面后首次播放的修复（`playing/resume` 带 `triggerScene` payload）同样记录在 [player-takeover-0.14.md](../../../compatibility/player-takeover-0.14.md)。

0.14 `fullBleed` 整页背景的真机验证（浅色主题/关闭主题/全屏/退出恢复）见 [player-takeover-0.14.md](../../../compatibility/player-takeover-0.14.md)；更早的 0.13.2 布局验证（漫游/FM、回退页合成验证、未覆盖项）见 [player-takeover-0.13.2.md](../../../compatibility/player-takeover-0.13.2.md)。

## 仍存在的框架缺口 / 文档不一致（未改核心）

1. **`ctx.pages` 播放页模型（已补回退页）**：黑胶页来自 `page:vinylPage`；旧式/FM/语音页由框架检测可见容器并返回 `source:'page'`/`pageId`。`back()` 对回退页只能尝试 Esc，失败返回 unsupported，需原生返回/导航。
2. **底栏可见性（已补）**：`ctx.pages.current().player.footerHidden` 已提供；示例提示可据此判断原生底栏。
3. **`closing` 期间行为（已修复/澄清）**：`closing` 现纳入 `PLAYER_OPEN_STATES`（`open:true`、`source:'vinyl'`），`region('content')` 在 opening/closing 跟随原生页头/页脚位置（约 16ms 刷新）；本示例在 `closing` 保持挂载以跟随原生收起动画并保留退出点击盾，`closed` 后卸载；API 文档已同步。
4. **`ctx.ncm` 同步/Promise 与进度字段命名**：`getPlayingSong/Progress/PlaybackState` 及控制方法仍以同步返回为主但文档要求调用方兼容 Promise；`getPlayingProgress()` 提供 `current`/`position`，`progress` 事件仍用 `position`。示例继续做 thenable 检测与字段归一化；建议固化类型与字段约定。
5. **`ctx.pages.back()` 的结果语义**：只返回 `{ ok, method?, error? }`，成功时页面可能已隐藏，插件无法在关闭前展示返回方式；若需要“关闭前提示”需另设计事件，当前仅记录日志并在仍可见时显示提示。
