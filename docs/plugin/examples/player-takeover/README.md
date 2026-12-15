# 播放页接管示例（player-takeover）

真实可用的 v2 播放页接管示例：通过 `ctx.pages` 检测播放页，在 `takeover` 层显示自绘播放页（封面 / 歌名 / 歌手 / 专辑 / 播放状态 / 进度（可点击或 ←/→ 跳转）/ 上一首 / 播放暂停 / 下一首 / 退出），原生顶部栏与底部栏不被覆盖；离开播放页、禁用或卸载时自绘页立即隐藏，原生页面保持原样。

> 槽位：`slots: ["player"]`（语义是播放页接管，不是常驻小卡片）。本示例只使用 v2 正式能力，**不声明任何权限**、不使用 hijack、不读取内部 store、不使用全局 localStorage、不写任意路径、不查询原生 DOM 选择器。
> 需要 ExtraNCM 0.13+（`ctx.pages` 与 `takeover` 层）；manifest 的 `engines.extrancm` 已同步为 `>=0.13.0`。

## 文件

| 文件 | 说明 |
|---|---|
| `manifest.json` | manifest_version 2；`slots: ["player"]`；`config.schema`（启用 / 显示进度与跳转 / 显示专辑名 / 强调色）；无额外权限 |
| `main.js` | `ctx.pages` 状态与内容区、`takeover` 挂载、自绘播放页、事件与控制、`ctx.pages.back()` 退出、清理 |
| `README.md` | 本说明（行为、验证状态、仍存在的风险与框架缺口） |

## 行为

### 1. 播放页检测与显示时机

- 只通过 `ctx.pages.current()` 与 `ctx.pages.onChange(fn)` 判断页面，读取 `player.open` / `state` / `fullscreen` / `headerHidden` / `displayType`。
- **仅在 `player.state === 'opened'` 时显示自绘页**：`opening` 阶段等待原生进场动画结束，避免闪切；`closing` / `closed` 立即隐藏。
- 不监听 DOM 变化、不读 `body` class、不做几何扫描；原生顶部栏或其它方式退出播放页时，由 `onChange` 驱动隐藏。

### 2. takeover 挂载与内容区布局

- 自绘页挂载到 `ctx.layers.mount('takeover', root)`（`z-index: 1500`，高于原生黑胶页的 1000）；不再使用 `content` 层，也不再回退到直接挂载 `body`。
- 插件不隐藏原生内容、不计算原生栏矩形：自绘 root 通过 `ctx.pages.mount(root, { area:'content', layer:'takeover' })` 自动挂到 takeover 层并应用安全内容区几何（挂载即激活）；框架负责把被覆盖的原生页面内容设为 `visibility:hidden`/`inert`/`aria-hidden`，保留原生顶部栏/底部栏可操作；隐藏/卸载时恢复原状。
- 布局完全来自 `ctx.pages.region('content')` 与 `ctx.pages.watchRegion('content', fn)`：首次回调与后续变化直接更新 root 的 `left/top/width/height`；不再读取原生导航 / 顶栏 / 底栏几何。
- 保留响应式：宽 `< 680` 或高 `< 440` 加 `is-compact`，宽 `< 560` 加 `is-narrow`。
- 框架的 `region('content')` 已负责避让原生顶栏/底栏；页头自动隐藏时区域会自动上移，无需插件处理。
- 若内容区不可用或小于 200×120，暂不显示（记录一次 warning），待区域恢复后自动重新显示。

### 3. 自绘播放页与退出

- 展示与控件：封面（失败/无封面降级为渐变 + ♪）、歌名、歌手、专辑、状态徽标、进度条与时间、上一首 / 播放暂停 / 下一首、提示行、右上角“退出播放页”；保留 `aria-label` / `role="slider"` / `data-testid`。
- 打开/收起：接管层使用 `ctx.pages.mount(..., { isolate: 'player' })`，只隐藏原生播放页内容（`#page_pc_songplay`），保留原生页头/页脚与主页面；`opening`/`opened`/`closing` 期间逐帧跟随 `region('content')`，与原生页头/页脚一起滑入/滑出（原生约 450ms `translateY` 动画），原生播放页内容不露出、主页面在滑入/滑出时可见；
- 退出：保留 overlay 点击盾约到 `closed` 后 400ms，避免关闭动画期间连点穿透；
- 进度可点击或按 ←/→（±5 秒）跳转，调用 `ctx.ncm.seek(seconds)`；无 `seek` 时降级只读（`aria-disabled="true"`、隐藏可点击样式、提示只读）。0.13.2 已修复 seek 后进度回读滞后问题。
- 退出按钮直接 `await ctx.pages.back()`：请求期间禁用按钮并提示“正在退出播放页…”，完成后显示成功方式或错误原因并记录 logger；不再查找/点击原生关闭控件，也不再模拟鼠标唤回或 Esc。
- 原生顶部栏仍可退出播放页；`onChange` 收到 `closing` / `closed` 后立即隐藏自绘页，无需插件恢复 DOM。
- 配置（`onConfigChange` 热更新）：`enabled` 关闭立即隐藏、开启后按当前页面状态恢复；`showProgress` / `showAlbum` 控制显示；`accent` 自动计算深/浅前景色。

### 4. 数据、事件与播放控制

- 订阅 `ctx.events`：`song-changed`、`playback-state`、`progress`。
- 初始化、进入播放页、控制/seek 后单次读取 `ctx.ncm.getPlayingSong()` / `getPlayingProgress()` / `getPlaybackState()`；兼容同步返回与 Promise。
- 事件/快照归一化：`song-changed` 与 `getPlayingSong()` 同形；进度统一到 `current`（兼容 `position`）；`playback-state` 使用 `{ state, playingState }`（2/1/0/-1）；`playId` 不一致时丢弃旧进度。
- 不设 `setInterval`、不轮询；进度依赖框架共享轮询器约 1Hz 的 `progress` 事件。仅在控制/seek 后保留一次 180ms 的 `setTimeout` 快照刷新，并在 `ctx.dispose` 清理。
- 控制：`togglePlay()`，缺少时按状态回退 `play()` / `pause()`；`prev()` / `next()`；统一 `try/catch` + thenable 检测，失败或 `false` 时在页面提示并记录 logger。
- 不调用 `ctx.ncm.dispatch`、不直接操作客户端 store。

### 5. 清理

`ctx.dispose(cleanup)` 统一清理：

- 调用 `ctx.pages.onChange` / `watchRegion` 返回的 unsubscribe（框架也会自动清理，插件仍显式调用）；
- 退订 `ctx.events`，移除按钮 / 进度 / 封面监听器，清理 180ms 刷新定时器；
- 调用 `takeover` 层卸载函数，移除自绘 root 与注入的 `<style>`；
- 不再需要清理任何原生隐藏标记或恢复原生子节点——接管过程没有修改原生 DOM。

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

- **早期迁移静态/模拟验证（历史记录）**：`node --check` 通过；v2 manifest 校验通过；在临时模拟 DOM 中运行 `main.js` 冒烟通过（启动只挂载 `takeover` 层且关闭态隐藏 → `opening` 保持隐藏 → `opened` 显示并读取 `region` 矩形 → 页头隐藏/全屏/displayType 更新 → 内容区变化驱动 `is-compact`/`is-narrow` → 异常区域隐藏与恢复 → 歌曲/进度/状态事件 → 点击与键盘 seek、只读降级 → 控制/错误提示 → 配置热更新/禁用/启用 → `ctx.pages.back()` 成功/失败/拒绝/重复点击 → 原生关闭由 `onChange` 隐藏 → dispose 取消订阅、卸载层、移除样式）。未启动客户端，未运行 `npm run build:examples`。
- **迁移后真机验证（2026-12-14，3.1.44，临时数据目录，与 theme-accent 同装）**：进入黑胶页后自绘页显示在 `extrancm-layer-takeover`（z-index 1500），rect (0,72) 1058x587；原生 `.page-header`/`.page-footer` 保留，框架隔离底层原生内容（visibility/inert），header/footer 保持可见；自绘“退出播放页”与原生返回按钮均关闭页面；截图确认主题配色、封面、标题、进度与控制正常。
- **未验证 / 仍存在的风险**：
  1. **关闭后空白（0.13.2 后已修复）**：客户端原生可能在关闭 vinyl 后残留 `body.vinyl-mode`，导致主内容被 `should-hide-under-vinyl-mode` 隐藏；框架在 `closed` 时清理残留类名，示例在 `closing` 保留接管层并用退出点击盾防止穿透。详见 [布局验证记录](../../../compatibility/player-takeover-0.13.2.md)。
  2. **seek（0.13.2 已定位并修复回读问题）**：原生 seek 实际生效（播放页 footer 时间与进度条会跳到目标），但 `audioplayer.getPlayedTime` 在 seek 后仍返回旧时间轴，导致 `getPlayingProgress`/`progress` 事件看似不跳。0.13.2 在 `noteSeek` 中按目标位置累计校正 offset，并在 `refreshProgress` 应用；实测连续 `seek(60)→seek(120)→seek(30)` 后回读分别为 60→121.9→31.6，footer 同步。
  3. **封面临时失败**：封面直接使用歌曲数据中的 URL；同一 URL 加载失败后仅降级为占位图、不会自动重试，需切换歌曲或重新进入；`orpheus://` / 防盗链场景需真机确认。
  4. **不同布局**：3.1.44 已核对黑胶、FM（经黑胶）、窗口全屏；一起听（需房间）、语音播放页、3.1.41、评论 tab、macOS 等未逐项真机核对；`ctx.pages` 黑胶页来自 store `page:vinylPage`，旧式/FM/语音页由框架检测可见的 `#page_pc_songplay` / `#page_pc_voiceplay` / `#page_pc_userfm_songplay`（`source:'page'`），`region` 由框架统一计算。FM/语音页面的 `back()` 只能尝试 Esc，可能返回 unsupported，需使用原生返回/导航。
  5. **takeover 与原生弹层层级**：`takeover`（1500）高于原生黑胶页（1000），但原生弹窗/菜单/Toast 或未来更高层级、Portal 的叠放关系未验证；框架的 `floating`/`overlay`/`modal`/`toast` 层级可覆盖 `takeover`。
  6. **takeover 底层隔离**：框架在 takeover 挂载时对原生内容设置 `visibility:hidden` + `inert` + `aria-hidden`，并保留 `.page-header`/`.page-footer`；真机已验证原生内容隐藏、头/尾栏不受影响及卸载恢复。若插件在隐藏状态仍保持 takeover 挂载，会隐藏底层页面，因此本示例只在激活时挂载、隐藏时卸载。
  7. **返回结果时序**：`ctx.pages.back()` 依赖框架的关闭控件适配与状态轮询；成功时可能先隐藏自绘页再 resolve，成功提示不一定可见（会写 logger）；失败时显示错误并可用原生顶部栏返回。
  8. **状态刷新延迟**：控制/seek 后状态仍依赖约 1Hz 的播放事件或单次 180ms 快照刷新，不保证立即反映；`ctx.ncm` 同步/Promise 语义与进度 `current`/`position` 两套命名仍不统一，示例保留兼容归一化。
  9. **配置生效延迟**：0.13.1 起配置通过 SSE 推送（实测约 140–170ms），EventSource 不可用时回退 1.5s 轮询。
  10. 自绘页未实现歌词、音量、播放模式、队列等；只覆盖内容区，原生顶栏/底栏保持原生行为。

更完整的 3.1.44 布局验证（漫游/FM、回退页合成验证、未覆盖项）见 [player-takeover-0.13.2.md](../../../compatibility/player-takeover-0.13.2.md)。

## 仍存在的框架缺口 / 文档不一致（未改核心）

1. **`ctx.pages` 播放页模型（已补回退页）**：黑胶页来自 `page:vinylPage`；旧式/FM/语音页由框架检测可见容器并返回 `source:'page'`/`pageId`。`back()` 对回退页只能尝试 Esc，失败返回 unsupported，需原生返回/导航。
2. **底栏可见性（已补）**：`ctx.pages.current().player.footerHidden` 已提供；示例提示可据此判断原生底栏。
3. **`closing` 期间 `region('content')` 的行为（已澄清）**：`player.open` 只在 `opening`/`opened` 为 true，`closing` 时 region 切换为主页面避让模式；本示例在 `closing` 期间保留接管层（避免退出点击穿透），在 `closed` 后卸载；API 文档已说明。
4. **`ctx.ncm` 同步/Promise 与进度字段命名**：`getPlayingSong/Progress/PlaybackState` 及控制方法仍以同步返回为主但文档要求调用方兼容 Promise；`getPlayingProgress()` 提供 `current`/`position`，`progress` 事件仍用 `position`。示例继续做 thenable 检测与字段归一化；建议固化类型与字段约定。
5. **`ctx.pages.back()` 的结果语义**：只返回 `{ ok, method?, error? }`，成功时页面可能已隐藏，插件无法在关闭前展示返回方式；若需要“关闭前提示”需另设计事件，当前仅记录日志并在仍可见时显示提示。
