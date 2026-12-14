# 播放页接管示例（player-takeover）

真实可用的 v2 播放页接管示例：检测进入网易云音乐播放页，隐藏原生播放页内容，在内容区显示自绘播放页（封面 / 歌名 / 歌手 / 播放状态 / 只读进度 / 上一首 / 播放暂停 / 下一首），离开播放页、禁用或卸载时恢复原生页面。

> 槽位：`slots: ["player"]`（语义是播放页接管，不是常驻小卡片）。本示例只使用 v2 正式能力，**不声明任何权限**、不使用 hijack、不读取客户端内部 store、不使用全局 localStorage、不写任意路径。

## 文件

| 文件 | 说明 |
|---|---|
| `manifest.json` | manifest_version 2；`slots: ["player"]`；`config.schema`（启用 / 显示进度 / 显示专辑名 / 强调色）；无额外权限 |
| `main.js` | 检测播放页、隐藏/恢复原生内容、内容区几何、自绘播放页、事件与控制、清理逻辑 |
| `README.md` | 本说明（含真实 DOM 依据与 v2 能力缺口） |

## 行为

### 1. 播放页检测（真实容器）

针对目标客户端 3.1.44 / 3.1.41+ 的真实 DOM：

- **主检测**：`#vinyl-page-container`（3.x 黑胶播放页，`position: fixed; inset: 0; z-index: 1000`）。
  - 关闭时原生把它 `display: none` 或 `transform: translateY(100%)` 移到视口下方，因此用 `display/visibility + getBoundingClientRect()` 判断：只有容器可见、尺寸足够且没有停在视口下方/收起位时才视为打开；原生滑动进场结束前（`top > 96`）不接管，开始退场（`top` 上升）立即恢复原生内容。
  - 兼容 CSS-module 类名回退 `[class*="VinylPageContainer_"]`。
- **回退检测**：`#page_pc_songplay`、`#page_pc_voiceplay`、`#page_pc_userfm_songplay`（非黑胶/旧布局下的歌曲、语音、私人 FM 播放页）。
- 额外读取 `body.vinyl-mode` / `body.vinyl-mainpage-hidden` 作为观察信号，但判定不依赖它们（客户端在打开约 1 秒后才加 `vinyl-mode`）。

### 2. 隐藏原生内容，保留原生顶栏/底栏与退出能力

在 3.1.44 中，`#vinyl-page-container` 覆盖整个窗口，其直接子节点包含：

- `.page-header`（高 72px，含原生返回/关闭按钮 `[data-testid="tid_vinyl_unfold_btn"]`、全屏、模式切换等）
- 内容节点（`#page_pc_songplay` / `#page_pc_voiceplay` 等，由 TrackPage/VoicePage/TrackMvPage 渲染）
- `.page-footer`（底部原生播放栏，`position: fixed; bottom: 0`，含 `VinylPageBarWrapper`，仍可拖动进度）

接管时：

- 只给**内容子节点**加 `data-extrancm-pt-hidden="1"`（`visibility: hidden !important; pointer-events: none !important`），**保留 `.page-header` 与 `.page-footer` 可见可点**；因此原生返回/关闭、原生播放控制与拖动进度继续可用。
- 给播放页容器加 `data-extrancm-pt-host="1"` 铺底（内容隐藏后原生背景在内容子树里，需要补底色，避免露出底层主页面）。
- 若容器里找不到 `.page-header`/`.page-footer`（其他布局），则整体隐藏该容器，由自绘页提供“退出播放页”。
- 回退布局下隐藏 `#page_pc_songplay` 等页面节点本身；原生主界面（左侧导航 / 顶栏 / 底栏）不在页面节点内，不会被隐藏。

### 3. 内容区几何：不遮挡左侧导航、顶部栏、底部播放栏

自绘页挂载在 `ctx.layers.mount('content', root)`（`z-index: 1000` 的独立 stacking context），用固定定位对齐计算出的内容矩形：

- 黑胶模式：以 `#vinyl-page-container` 的 rect 为基准，**先扣除原生 `.page-header` 底边与 `.page-footer` 顶边**（保留原生顶栏/底栏，不覆盖它们）。
- 回退模式：以播放页节点 rect 为基准。
- 主界面 chrome 保护：读取 `#page_pc_main_tab`（左侧导航，真实客户端 ID）、`#page_pc_main_nav` / `#root header, header`（顶部栏）、`footer`、`#page_pc_mini_bar`、`[class*="DefaultBarWrapper"]`；只对**没有被播放页容器本身覆盖**（即实际露在外面）的栏做避让，按几何分类为左/上/下/侧边条后收缩内容矩形。
  - 全屏黑胶页本身覆盖整个窗口时，主界面导航/顶栏/底栏在它下面，不需要也不应该再收缩内容区；被保留的原生 `.page-header`/`.page-footer` 已单独避让。
  - 回退布局或播放页未覆盖全窗口时，露出的导航/顶栏/底栏会被避让。
- 窗口 `resize`、`ResizeObserver`（body、播放页容器、页面节点、原生栏、播放页顶/底栏）与 DOM 变化都会重新计算；窗口过窄/过矮时切换 `is-compact` / `is-narrow` 布局。

### 4. 自绘播放页

- 展示：封面（失败/无封面时降级为渐变 + ♪ 占位）、歌名、歌手、专辑名、播放状态徽标、只读进度条与当前/总时长。
- 控件：上一首、播放/暂停、下一首（`<button>`，带 `aria-label`/`title`/`data-testid`）；右上角“退出播放页”。
- 只读进度：`role="progressbar"` + `aria-valuemin/max/now/valuetext`，不可拖动；底部原生播放栏保留，需要 seek 时用原生栏（v2 无 seek API，见下）。
- 配置（`config.schema`，管理器保存后经 `ctx.onConfigChange` 热更新）：
  - `enabled`：关闭后立即恢复原生页面并隐藏自绘页；
  - `showProgress`：显示/隐藏只读进度区；
  - `showAlbum`：显示/隐藏专辑名；
  - `accent`：强调色（自动计算深/浅前景色）。
- 快捷键/行为：不拦截 Esc、不拦截原生返回；退出按钮优先点击原生关闭控件。

### 5. 数据与事件（不轮询）

- 订阅 `ctx.events`：`song-changed`、`playback-state`、`progress`。
- 初始化/进入播放页/控制操作后单次读取 `ctx.ncm.getPlayingSong()` 与 `ctx.ncm.getPlayingProgress()`（兼容同步返回与 Promise）。
- 事件字段归一化：
  - `song-changed` payload 与 `getPlayingSong()` 同形（`data.name / data.artists / data.album / data.duration / playId / state`）；
  - `progress` 事件给出 `{ position, duration, ratio, playId }`，`getPlayingProgress()` 给出 `{ current, duration, ratio, playId }`，统一归一到 `current`；
  - `playback-state` 给出 `{ state, playingState }`（2=playing, 1=paused, 0=stopped, -1=ended）；初始状态优先从 `getPlayingSong().state` 推断。
  - `playId` 不一致时丢弃旧进度，避免切歌瞬间回跳。
- 不设 `setInterval`、不做 500ms 轮询；进度依赖框架共享轮询器派发的 `progress` 事件（约 1Hz）。仅使用可清理的防抖/单次 `setTimeout`。

### 6. 控制 API（兼容 Promise / 同步）

- 播放/暂停：`ctx.ncm.togglePlay()`；若不可用则按当前状态回退 `ctx.ncm.play()` / `ctx.ncm.pause()`。
- 上一首/下一首：`ctx.ncm.prev()` / `ctx.ncm.next()`。
- 全部用 `try/catch + thenable 检测` 包住，兼容同步 boolean（当前运行时实现）与未来 Promise 形式；同步返回 `false` 或 Promise reject 时在页面提示并记录 logger。
- 不调用 `ctx.ncm.dispatch`、不直接 `store.dispatch`。

### 7. 清理与恢复

`ctx.dispose` 注册统一清理：

- 断开 `MutationObserver`（body 子树 childList、html/body class/style、播放页候选节点 class/style/hidden/aria-hidden）与 `ResizeObserver`；
- 清除所有定时器（检测防抖、操作后刷新、退出重试）；
- 移除窗口 `resize/hashchange/popstate`、按钮、封面 `load/error` 监听；退订 `ctx.events`；
- 移除 `data-extrancm-pt-hidden` / `data-extrancm-pt-host` 标记（含节点被替换后的兜底清理），恢复原生播放页内容；
- 调用 `ctx.layers.mount` 返回的卸载函数、移除自绘 root 与注入的 `<style>`。

禁用（从插件列表禁用或配置 `enabled=false`）、卸载、更新重载都会触发清理并恢复原生页面。

## 使用

在仓库根目录打包（会同时打包其他示例）：

~~~bash
npm run build:examples
~~~

或把本目录复制到 `%LOCALAPPDATA%\ExtraNCM\plugins_dev\player-takeover\` 开发调试；也可以：

~~~bash
npm run pack:plugin -- docs/plugin/examples/player-takeover
~~~

安装/启用后，打开网易云音乐播放页（黑胶播放页）即可看到自绘页；点击原生顶栏返回/关闭或自绘页“退出播放页”恢复。注意 `slots: ["player"]` 是独占槽位，与其他播放页插件互斥。

## 验证状态与已知风险

- **已验证（本次）**：`node --check` 语法检查、v2 manifest 校验（`validateV2Manifest`）、对 3.1.44 客户端 `web.pack` 前端源码的只读静态核对（`#vinyl-page-container`、`.page-header`、`.page-footer`、`#page_pc_songplay`、`#page_pc_main_tab`、`#page_pc_main_nav`、`footer`、`[data-testid="tid_vinyl_unfold_btn"]` 等选择器与结构），以及在自建模拟 DOM 中运行 `main.js` 的冒烟验证（进入播放页 → 隐藏内容并保留原生顶/底栏 → 内容区几何避让 → 歌曲/进度/状态渲染 → 事件更新 → 同步/Promise 控制、错误提示 → 离开恢复 → 配置热更新/禁用/重新启用 → 原生关闭控件点击 → 回退布局避让 → dispose 清理）。未运行 `npm run build:examples`，未启动客户端，未做真机动态验证。
- **未验证/风险**：
  1. 真实客户端中 `.page-header` 在鼠标空闲时会整体卸载（`externalBarHidden`）。此时内容区会向上扩展；自绘页“退出播放页”会先模拟 `mousemove` 唤回页头再点击原生关闭控件，若仍失败则尝试 Esc 并提示用户。真机需验证该时序与成功退出率。
  2. 客户端不同版本/不同布局（迷你条、全屏纯享、一起听、评论 tab、FM/语音页、macOS）下 DOM 与原生栏位置可能变化；选择器以 3.1.44 静态源码为准，未逐布局真机核对。
  3. `ctx.layers` 的 `content` 层 `z-index: 1000` 与原生 `#vinyl-page-container` 的 `z-index: 1000` 相同，当前依靠 DOM 顺序（层容器挂在 body 末尾）压在原生播放页之上；若后续客户端把播放页移到 body 末尾或提高层级，需同步调整（见缺陷 5）。
  4. `ctx.layers.mount` 不可用时回退为直接挂到 body（仍会清理）；正常 v2 运行时应走 layers。
  5. 封面地址直接使用歌曲数据中的 `album.picUrl` 等字段，未走 `ctx.http.fetch`（无需 `net.fetch` 权限）；若客户端返回 `orpheus://` 或防盗链导致 `<img>` 加载失败，会降级为占位图，真机需确认封面加载情况。
  6. 控制按钮点击后的状态刷新依赖框架事件（≤约 1 秒）或单次 180ms 后读取快照；不保证点击后立即反映。
  7. 自绘页未实现歌词、音量、播放模式、seek、队列等；进度只读，seek 请用保留的底部原生播放栏。
  8. 未测试与 RNP / 主题 / advanced-playbar 等其他插件同时启用时的视觉叠加；槽位互斥只保证 player 槽位，不保证与其他非槽位插件兼容。

## 发现的 v2 能力缺口 / 文档与实现不一致

> 未修改核心代码；以下为写示例时的实测/静态发现，供框架维护者参考。

1. **没有播放页路由/进入离开事件**
   - 现象：`ctx.events` 只有 `song-changed` / `playback-state` / `progress`；`ctx` 无页面/路由事件；原生播放页开关只在 DOM（`#vinyl-page-container` 的 `display/transform`、`body.vinyl-mode`）与内部 rxjs state 中体现。
   - 涉及：`src/page/runtime/store.js:29-39`（只允许 3 个播放事件）、`src/page/runtime/plugins.js:193-220`（ctx.events 仅转发播放事件）、`docs/plugin/api-reference-v2.md:366-396`。
   - 影响：插件只能用 `MutationObserver` + 几何计算自行判断播放页开关，易受客户端 DOM/动画改动影响，也增加主线程观察成本。
   - 临时绕过：监听 body/html class/style、播放页候选节点属性、body 子树 childList，加 60ms 防抖与几何判定。
   - 建议：在 `ctx.events` 增加 `page-changed`（如 `{ page: 'songplay'|'home'|..., open: boolean }`），或提供 `ctx.pages.current()` / `ctx.pages.onChange()`。

2. **没有 seek（跳转进度）API，也没有正式的播放状态查询**
   - 现象：`betterncm.ncm` 只暴露 `getPlayingSong/getPlaying/getPlayingProgress/play/pause/togglePlay/next/prev/dispatch`；无 `seek`、无同步 `getPlaybackState()`。状态只能靠 `playback-state` 事件（仅在变化时派发），插件加载/进入播放页时若事件已过去，只能从 `getPlayingSong().state` 间接拿。
   - 涉及：`src/page/runtime/betterncm.js:150-183`；`docs/plugin/api-reference-v2.md:402-408` 只写“播放状态/控制以 api-coverage 为准”，未列出 v2 方法签名；`docs/plugin/api-coverage.md:51` 仅一行概述。
   - 影响：要求“展示只读进度”只能做到只读；若产品需要 seek 需绕回 `ctx.ncm.dispatch('playing/setPlayingPosition', ...)`（v1 兼容逃生口，未在 v2 文档承诺，payload 单位/语义不稳定），或依赖保留原生播放栏。初始播放状态可能显示“状态未知”，直到下一次 `playback-state` 事件或 `getPlayingSong().state` 有效。
   - 临时绕过：进度只读；保留原生 `.page-footer` 供用户 seek；状态优先取 `song.state` 并等待事件。
   - 建议：v2 正式提供 `ctx.ncm.seek(seconds)`（或 `ctx.player.seek`）与 `ctx.ncm.getPlaybackState()`，并在 api-reference-v2 中给出 `ctx.ncm` 的完整签名、返回类型（同步/Promise）与单位。

3. **没有页面容器挂载 / 安全内容区 API**
   - 现象：v2 只有 `ctx.layers.mount(layer, node)`，层根固定为 `position: fixed; inset: 0`，没有“挂到页面内容区/指定容器”“获取安全内容矩形（避开原生导航/顶栏/底栏）”的能力。插件需要自己读原生 DOM、算 rect、避开 chrome，甚至为保留原生顶栏/底栏而只隐藏内容子节点。
   - 涉及：`src/page/runtime/layers.js:23-55`；`docs/plugin/spec-v2.md:455-485`、`docs/plugin/api-reference-v2.md:319-341`。
   - 影响：播放页/主内容接管类插件重复实现脆弱的布局适配；不同客户端版本或窗口尺寸下容易遮挡原生栏或露底。
   - 临时绕过：按真实选择器（`#page_pc_main_tab`、`#page_pc_main_nav`、`footer`、`.page-header`、`.page-footer`）计算安全矩形并手动避让。
   - 建议：提供页面区域 API（如 `ctx.pages.region('content')` 返回动态矩形/ResizeObserver，或 `ctx.pages.mount(node, { area: 'content' })`），并允许在播放页容器内挂载（继承其 stacking context）。

4. **没有退出/返回播放页 API**
   - 现象：播放页关闭由原生内部 rxjs state 控制（3.1.44 的 `page:vinylPage` 状态流，关闭动作是内部 `closing` subject，而非可调用的公开命令）。v2 未提供 `closePlayerPage/back` 之类 API。
   - 涉及：`src/page/runtime/betterncm.js:150-183`（无相关方法）；`docs/plugin/api-reference-v2.md` 全篇无播放页导航 API；真实客户端关闭控件为 `#vinyl-page-container .page-header [data-testid="tid_vinyl_unfold_btn"]`。
   - 影响：插件保留原生顶栏时用户仍可点原生返回；但需要自绘“退出”按钮时只能猜选择器并 `.click()`，原生页头在鼠标空闲时会隐藏/卸载，必须模拟 `mousemove` 再重试，跨版本易碎。
   - 临时绕过：保留原生 `.page-header`；自绘退出按钮按 `[data-testid="tid_vinyl_unfold_btn"]`、`.page-header .close button`、`.close-btn`、标题 `收起播放页/关闭正在播放页` 依次尝试，再模拟 mousemove + Esc 兜底。
   - 建议：提供 `ctx.pages.back()` 或 `ctx.player.closePage()`，由框架适配不同客户端版本。

5. **层级叠放与原生播放页相同 z-index，缺少播放页接管专用层级/保证**
   - 现象：`ctx.layers` 的 `content` 层 `z-index: 1000`（`src/page/runtime/layers.js:3-10,34`）；客户端 3.1.44 的 `#vinyl-page-container` 也是 `z-index: 1000`（`web.pack` 的 `.VinylPageContainer_v1ep2mqc` 规则）。当前依赖层根在 body 末尾（DOM 顺序靠后）压住原生页。另：`ctx.layers.mount` 只往层根追加节点，层根始终 `inset:0`，无法选择挂到原生容器内。
   - 影响：若客户端将播放页挂载到 body 末尾、或提高播放页/相关弹层层级，插件内容可能被原生页覆盖；属于隐式依赖，没有文档承诺。
   - 临时绕过：使用 `content` 层并验证 DOM 顺序；不使用超大 z-index。
   - 建议：为播放页接管设置明确层级（例如 `player` 层高于原生播放页）或在规范中承诺 content 层与原生页的叠放关系；增加可直接挂载到播放页内容区的 API。

6. **`ctx.ncm` 返回 Promise/同步语义与 v2 文档不统一；进度字段两套命名**
   - 现象：`api-reference-v2.md:8` 写“除同步属性外，ctx API 均返回 Promise”，但 `ctx.ncm` 的 `getPlayingSong/getPlayingProgress/play/pause/togglePlay/next/prev` 实际同步返回（`src/page/runtime/betterncm.js:150-183`），`types/extrancm-plugin.d.ts:178` 只写 `ncm: Record<string, unknown> | null`。另外 `getPlayingProgress()` 返回 `current`（`betterncm.js:159-171`），而 `progress` 事件返回 `position`（`store.js:154`），文档 `api-reference-v2.md:370-392` 两者均未完整统一说明。
   - 影响：插件必须对两套字段和同步/Promise 都做兼容（本示例已做）；TypeScript 用户无类型可用，易写出只兼容同步或只认 `position` 的代码。
   - 临时绕过：所有读取/控制统一走 thenable 检测与字段归一化（`normalizeProgress`）。
   - 建议：在 v2 API 参考/类型声明中补齐 `ctx.ncm` 的完整方法签名、返回值语义与单位；明确 `startup_script`/`ctx.ncm` 是否可能为 Promise（如可能，统一归一化）。

7. **`ctx.onConfigChange` 触发依赖轮询队列，不是即时推送**
   - 现象：管理器保存配置后，客户端通过每 1.5s 轮询 `/api/runtime/actions` 的 `config-changed` 动作才触发 `configChanged` 回调（`src/page/runtime/ui.js:138-163,149-157`）；文档表述为“管理器保存配置后热更新”，未说明延迟链路。
   - 影响：配置保存后最多约 1.5 秒才在客户端生效，用户可能误以为未保存；对 `enabled` 切换尤其明显。
   - 临时绕过：`onConfigChange` 中立即应用（本例已做）；文档注明“约 1.5 秒内生效”。
   - 建议：文档注明延迟，或 host 保存配置后通过事件推送/降低轮询间隔；本示例在管理器保存后等待动作队列到达即可。
