# player-takeover 0.14：fullBleed 整页背景验证

> 历史快照提示：本文记录 0.14.0 发布时的行为（框架代管 `fullBleed`/`hideFooter`/chrome）。该实现已在 1.0 前清理中移回 player-takeover 示例，当前行为与验证见 [player-content-chrome.md](player-content-chrome.md)。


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

### 隐藏播放页底栏（`hideFooter`，默认开启）

- 需求：接管播放页时隐藏原生底栏（进度条 + 迷你播放条），由自绘页提供进度与播放控制；管理器配置默认开启，可关闭恢复原生底栏。
- 实现：`player-content` 插槽新增 `hideFooter:true` 选项；框架在 chrome 同步中保存/恢复 footer 的 inline 样式，挂载期间设 `display:none !important`；geometry 把不可见 footer 的 `inset-bottom` 算为 0；卸载/重建/切回 `false` 时恢复。`player-takeover` 配置新增 `hideFooter`（默认 `true`），切换时重挂载插槽。
- 真机验证（3.1.44）：
  - 默认 `true`：open 后 `.page-footer` 计算 `display:none`，root `(0,0) 1059×752`，inset `72px/0px`，`.pt-shell` padding `105.9px 33.9px 33.9px`；截图无底栏，背景与内容延伸到底。
  - 管理器热更新 `hideFooter=false`：底栏恢复 `display:block`，inset `72/93`，padding 底部 `126.9px`；再切回 `true` 再次隐藏。
  - 退出播放页：底栏 `display:block`、inline style 恢复为空；重新进入后再次隐藏。
  - 重载页面后首次点击插件播放：仍能生成 playId 并开始播放（前项修复不受影响）。
- 取舍：隐藏后原生底栏的音量/播放列表/歌词/音质入口不可用；示例的进度、上一首/播放/下一首仍在；可在管理器关闭开关。

### 底栏左侧偶发变亮（透明底栏上的 backdrop-filter 采样）

- 现象：鼠标划过播放页底栏时，底栏左侧偶发出现一片更亮的蓝灰区域（约 +13,+17,+43 RGB），右侧正常；离开/重绘后可能恢复，表现为概率触发。
- 排查：底栏本身与自绘 root 的渐变/光晕是确定的像素；底部元素中只有原生 `VinylPageBarWrapper` 带 `backdrop-filter: blur(120px)`（且原生还有 `background: var(--colorWhite12)` 3% 白底）。`fullBleed` 把页脚变成透明后，这一层的 backdrop 直接采样自绘整页渐变/光晕；在 Chromium/CEF 中，透明背景 + 大半径 backdrop-filter 在 hover/重绘/合成切换时对背后层的采样可能不稳定，呈现为局部变亮。
- 修复：`fullBleed` 的 chrome 同步逻辑把 `VinylPageBarWrapper` 纳入透明化范围，并同时关闭 `backdrop-filter` / `-webkit-backdrop-filter`（内联 `!important`，卸载恢复）。纯主题播放页（无 player-takeover）保留原生底栏毛玻璃，见下节。
- 验证边界：CDP 合成 hover 与多位置悬停（标题/喜欢/评论/空白/进度条/右侧控件）下像素完全一致，未能稳定复现原偶发态；真实鼠标扫描因其他窗口抢占前台未能用系统截图复现。修复后已确认底栏 wrapper 计算样式为 `background-color: transparent; backdrop-filter: none`，多次 hover/重绘像素稳定，无左侧亮块。若仍出现，需要排查 DWM/GPU 合成或客户端自身 hover 层，而非主题逻辑。

### 纯主题播放页背景协调（无 player-takeover）

- 现象：只启用 `theme-accent`、禁用 `player-takeover` 时，原生播放页内容/背景由封面取色（如暖棕），而主题强制了 `#vinyl-page-container` 深蓝底 + 页脚 `#121724` 不透明深蓝，底栏像一条突兀的色带；底栏 wrapper 的原生毛玻璃也被主题关掉了。
- 修复：主题不再强制不透明页脚：`.page-footer` / `#page_pc_mini_bar` 改透明（保留白色文字）；移除主题对 `VinylPageBarWrapper` 的 blur/底色覆盖，纯主题下由原生 `blur(120px)` + 3% 白底继续把底栏融合进封面背景；容器深色渐变只作为封面缺失/接管过渡兜底。`player-takeover` 的 `fullBleed` 接管仍由框架内联关闭 wrapper blur/底色并铺满整页，互不影响。
- 验证：禁用 player-takeover 后打开黑胶页，计算样式为 footer `background-color: transparent`、wrapper `background-color: rgba(255,255,255,0.03)` + `backdrop-filter: blur(120px)`；截图底栏与暖色封面连续、无深蓝带；进度条为强调色、心形强调色、标题/底栏文字白色可读。重新启用 player-takeover（hideFooter=true）后：footer `display:none`、wrapper 被子框架内联设为透明/blur none、自绘 root 1059×752，接管页保持正常。

### 主题：`theme-accent`

- 播放页底栏进度条原生按封面动态取色（如红色）；主题通过 `.slider-vinyl .track` 统一为强调色渐变（`rgba(accent,.2) → accent`）。
- 纯主题（无 player-takeover）保留原生 `VinylPageBarWrapper` 的 `blur(120px)`/3% 白底，页脚透明，让底栏融合封面背景；仅在 `fullBleed` 接管时由框架内联关闭 wrapper blur/底色。
- 主题原有 `#vinyl-page-container` / 页脚样式保留给「无 player-takeover 的原生播放页」；接管时被 `fullBleed` 的内联透明覆盖，卸载后恢复。

## 验证结果（3.1.44，真实鼠标/真机）

```text
主题开启（浅色 #f3f5fa / #4263eb）+ player-takeover：
  容器 1059×752；自绘 root 0,0 1059×752，z-index 0；
  页头 z-index 1、背景 transparent；页脚/mini bar 背景 transparent；
  inset top=72px bottom=93px；.pt-shell padding=105.9px 33.9px 126.9px；
  slider-vinyl .track = linear-gradient(90deg, rgba(66,99,235,.2), rgb(66,99,235))；
  VinylPageBarWrapper: background transparent / backdrop-filter none（fullBleed 关闭原生 blur(120px) 与 3% 白底）；纯主题原生播放页则保留原生 blur/3% 白底、页脚透明。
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

## 重载页面后首次点击插件播放无反应（已修复）

- 现象：管理器「重载客户端页面」后打开黑胶页，插件处于“已暂停”；点击插件播放按钮无反应；先点一次原生底栏播放，之后插件播放/暂停才正常。
- 根因：`ctx.ncm.play/togglePlay` 原先 dispatch `{ type:'playing/resume' }` 不带 payload。原生 `playing/resume` saga 在 `playId` 为空（重载后的恢复态）时走 `nativePlay` 回退，并读取 `payload.triggerScene`；`payload` 缺失导致 saga 内抛异常、动作（`nativePlay`）未派发，表现为静默失败。原生底栏播放按钮走的是带 payload 的路径，因此能初始化 `playId`；一旦 `playId` 非空，resume saga 走 `AudioPlayer.resumePlay` 分支，不再读取 `payload`，插件播放/暂停就恢复。
- 修复：`src/page/runtime/betterncm.js` 增加 `resumePlaying()`，`play` / `togglePlay` 的恢复分支 dispatch `{ type:'playing/resume', payload:{ triggerScene:'unknown' } }`；`next`/`prev` 的 `triggerScene` 从枚举中不存在的 `'user'` 改为合法的 `'unknown'`。
- 验证：重载页面 → 打开黑胶 → 播放态 paused、playId 为空 → 点插件播放：立即进入 playing、playId 生成、进度推进；再点插件暂停/播放正常；`ctx.ncm.play()` 直接调用同样生效。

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

## 0.14.0 发布后验证（2026-12-15）

- **发布**：Release workflow run 49533862376 成功；tag `v0.14.0`；Release 资产大小/SHA256 与 `update.json` 一致；`update.json` 提交 `81dc4dd`；发布后文档 `cd891ae`。
- **安装器升级**：本机 0.13.2 → 0.14.0 静默升级成功；`current.txt` 与卸载注册表项为 0.14.0；`app/0.14.0` 就位；两个示例插件与配置保留。安装版启动后 host `runtimeVersion=0.14.0`、客户端 3.1.44 注入成功；theme-accent 生效（`--et-accent=#4263eb`、样式 19KB）；player-takeover `fullBleed` + 默认 `hideFooter` 生效（root 1059×752、底栏 `display:none`、inset 72/0）；`/api/update/check` 返回 current=latest=0.14.0、`updateAvailable=false`。
- **便携版**：解压 `ExtraNCM-0.14.0-win-x64.zip` 到隔离目录，使用临时 `LOCALAPPDATA` 启动 `ExtraNCM.exe --no-launch`，host 从便携 `app/0.14.0` 启动，`/api/context` 返回 `runtimeVersion=0.14.0`、`clientVersion=3.1.44.205670`；`--stop` 退出成功。
- **SMOKE**：在安装版 0.14.0 + 2 插件示例环境执行 `npm run smoke`：16/17 通过（host/context/attach/runtime-report/manager-ui/page/boot-mask/runtime/api-surface/plugins/v2/diagnostics 等）；唯一失败为 `hijack` 0 规则——该环境未安装任何带 hijack 的 v1 插件，非 0.14.0 回归；十插件 17/17 为 0.13.2 历史记录。
- **未覆盖**：干净 Windows VM（本次为本机升级+便携隔离启动）、3.1.41 真机、FM/语音/一起听真实页面；示例环境不是完整十插件环境。
