# player-takeover 0.14：fullBleed 整页背景验证

> 2026-12-15，真实客户端 3.1.44（`C:/Program Files/Netease/CloudMusic`），源码 master + theme-accent 2.0.0 + player-takeover 1.0.0；仅 `theme-accent` + `player-takeover` 两个插件。

## 背景

`player-content` 插槽原先只把自绘页挂进原生页头/页脚之间（`(0,72) 1059×587`）：

- theme-accent 下，原生播放页容器/页脚是深色（`#0f1420` 渐变 / `#121724`），而 `player-takeover` 自绘根是另一套深色渐变（`#0d1020 → #080a12` + 蓝色光晕）；
- 页头、内容、页脚三段背景各自独立，视觉上出现明显的上下截断；关闭主题时页头/页脚更容易露出与自绘背景不一致的颜色。

目标：让播放页背景从页头到页脚连续铺满，同时保留原生页头/页脚（窗口控制、返回、底栏控制、原生进度条）。

## 方案

### 框架：`ctx.pages.mount(node, { slot:'player-content', fullBleed:true })`

- 节点改为铺满整个 `#vinyl-page-container`：`left:0; top:0; width/height = 容器尺寸; position:absolute; z-index:0`；原生页头/页脚是 `z-index:1`，继续浮在上方并保持可交互。
- 每次几何更新（opening/opened/closing 的 16ms/100ms 刷新）重新查询页头/页脚，并在节点上写入：
  - `--extrancm-player-inset-top`：页头高度（页头隐藏时为 0）；
  - `--extrancm-player-inset-bottom`：页脚高度（页脚隐藏时为 0）。
- 挂载期间把原生 `.page-header`、`.page-footer`、`#page_pc_mini_bar` 的 `background-color` 设为 `transparent`、`background-image` 设为 `none`（内联 `!important`）；保存原始 inline 值与优先级，卸载、元素重建或退出全屏时恢复/重绑。
- 保持隔离逻辑不变：`#page_pc_songplay` 等原生内容仍被隐藏，原生页头/页脚 DOM 不移动、不改结构。
- 未传 `fullBleed` 时行为与之前完全一致（节点仍在页头/页脚之间的内容区）。

### 示例：`player-takeover`

- 黑胶页挂载改为 `{ slot:'player-content', fullBleed:true }`；回退 takeover 路径不变。
- `.pt-shell` 的 padding 改为 `calc(var(--extrancm-player-inset-top,0px) + var(--pt-pad)) var(--pt-pad) calc(var(--extrancm-player-inset-bottom,0px) + var(--pt-pad))`，其中 `--pt-pad` 在紧凑模式下切换；内容避让页头/页脚，背景与光晕铺满整页。
- 不新增原生选择器、不直接改原生 DOM；chrome 透明化与 inset 由框架负责。

### 主题：`theme-accent`

- 播放页底栏进度条原生按封面动态取色（如红色）；主题通过 `.slider-vinyl .track` 统一为强调色渐变（`rgba(accent,.2) → accent`）。
- 主题原有 `#vinyl-page-container` / 页脚样式保留给「无 player-takeover 的原生播放页」；接管时被 `fullBleed` 的内联透明覆盖，卸载后恢复。

## 验证结果（3.1.44，真实鼠标/真机）

```text
主题开启（浅色 #f3f5fa / #4263eb）+ player-takeover：
  容器 1059×752；自绘 root 0,0 1059×752，z-index 0；
  页头 z-index 1、背景 transparent；页脚/mini bar 背景 transparent；
  inset top=72px bottom=93px；.pt-shell padding=105.9px 33.9px 126.9px；
  slider-vinyl .track = linear-gradient(90deg, rgba(66,99,235,.2), rgb(66,99,235))；
  截图确认页头/内容/页脚共用同一渐变与光晕，无上下截断；
  退出播放页：state=closed，root 卸载；page-footer / #page_pc_mini_bar inline style 恢复为空；
  再次进入：root 恢复 0,0 1059×752，inset 72/93，footer 透明重新生效。

关闭主题（移除 theme-accent 根类）：
  整页仍由自绘背景铺满；原生页头/页脚白色图标/文字可读；
  底部进度条回到原生封面动态取色（示例歌曲为红色）；
  页头/页脚与自绘背景仍连续，无截断。

全屏纯享（原生 fullscreen_new）：
  player.fullscreen=true、headerHidden=true；
  root 0,0 1707×1067；inset top=0 bottom=0；
  Esc 退出全屏后 root 恢复 0,0 1059×752，inset 72/93，页头恢复。
```

## 未覆盖 / 风险

- 依赖原生页头/页脚保持 `z-index:1` 且 `#vinyl-page-container` 为固定层叠上下文；客户端若调整层级/结构需回归。
- 回退页（旧式/FM/语音）仍走 `takeover` 层与 `region`，不使用 `fullBleed`。
- 一起听、语音播放页、3.1.41 未重新验证；歌词/队列等完整播放器功能仍不在示例范围。
- 其他主题若自定义原生页头/页脚结构或依赖其背景，`fullBleed` 会临时覆盖背景（卸载恢复）；该行为属于框架 slot 选项，已有文档与测试约束。

## 涉及文件

- `src/page/runtime/pages.js`（`mountPlayerContent` fullBleed、chrome 透明化与恢复、inset 变量）
- `types/extrancm-plugin.d.ts`、`docs/plugin/api-reference-v2.md`、`docs/plugin/spec-v2.md`、`docs/plugin/api-coverage.md`
- `docs/plugin/examples/player-takeover/{main.js,README.md}`、`docs/plugin/examples/theme-accent/{main.js,README.md}`
- `test/pages.test.mjs`、`test/examples-guard.test.mjs`、`test/theme-accent.test.mjs`
- `docs/assets/screenshots/theme-accent-player.jpg`
