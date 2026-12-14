# Accent 主题（theme-accent）

`theme-accent` 是 ExtraNCM v2 的真实主题示例插件：只通过 `config.schema` 配置**强调色、背景色、按钮圆角、播放栏风格**，就能真实重着色客户端 3.x 的全局背景、主内容、侧栏/导航、按钮、选中态、播放栏、输入框与浮层。它不是占位骨架，也不是一层半透明遮罩：背景与各表面使用实色 + 由强调色推导的渐变，客户端自己的实时颜色变量也被桥接到同一套色板。

## 文件清单

| 文件 | 作用 |
|---|---|
| `manifest.json` | v2 manifest：`type: "theme"`、`slots: ["theme"]`、`config.schema` 5 项；`permissions: []` |
| `main.js` | 色板推导、对比度保护、CSS 生成、`<style>` 注入、`onConfigChange` 热更新、`ctx.dispose` 清理 |
| `README.md` | 本说明：配置、实现、槽位互斥、清理、风险与能力缺口 |

## 安装与调试

- 打包：仓库根目录执行 `npm run pack:plugin -- docs/plugin/examples/theme-accent`；`npm run build:examples` 也会把本目录一并打包（本次按任务约束**没有**执行 `build:examples`，避免与其他工作冲突）。
- 开发调试：把目录复制到 `%LOCALAPPDATA%\ExtraNCM\plugins_dev\theme-accent\`，开发目录会被监听并自动重载。
- 修改配置：管理器「插件 → 配置」打开 schema 表单，保存后页面运行时约 1.5s 内收到 `config-changed` 并重建样式，无需重载客户端页面。

## 配置项（config.schema）

| key | 类型 | 默认 | 说明 |
|---|---|---|---|
| `enabled` | boolean | `true` | 关闭后立即移除根作用域类并清空样式，客户端恢复自己的配色；重新打开即恢复主题 |
| `accentColor` | string | `#7c9cff` | 十六进制（`#RGB` / `#RRGGBB`，可省略 `#`）；用于主按钮、选中态、进度条、焦点环与背景氛围 |
| `backgroundColor` | string | `#14161b` | 页面主背景；按亮度自动判定深/浅色并推导表面、边框、输入框与文字 |
| `buttonRadius` | integer | `10` | 0–24px，越界会钳制并取整；同时派生输入框圆角 `clamp(r-2, 4, 20)` 与卡片圆角 `clamp(r+4, 8, 20)` |
| `playerStyle` | enum | `accent` | `accent`：播放栏叠加强调色；`surface`：播放栏使用与侧栏/卡片一致的中性表面 |

归一化规则（`main.js` 内 `normalizeConfig`）：

- 管理器不会在首次加载时替插件补齐 schema 默认值，插件必须自己归一化；缺失字段用上表默认值。
- 非法颜色（非 3/6 位 hex）回退默认值并 `ctx.logger.warn`；`buttonRadius` 非数字回退 10、越界钳制、小数取整；未知 `playerStyle` 回退 `accent`。
- `enabled` 为 `false` / `'false'` / `0` 时视为关闭。

## 主题效果与实现要点

### 1. 作用域与注入方式

- 加载时创建固定 id 的 `<style id="extrancm-theme-accent-style" data-extrancm-plugin-style="theme-accent" data-extrancm-theme="accent">`，追加到 `document.head`；在 `<html>` 上添加 `extrancm-theme-accent` 类。
- **全部规则**都以 `html.extrancm-theme-accent` 开头；不修改客户端 DOM、不挂任何覆盖层、不设置 `z-index` / `position` / `pointer-events: auto`，因此不会遮挡或拦截交互（仅禁用按钮保留 `pointer-events: none`）。
- 本示例当前不用 `ctx.layers`；0.13 起 `underlay` 已改为真背景层、`ctx.theme.registerStyle` 已提供，示例计划在后续迁移（见文末能力缺口）。

### 2. 由两个颜色推导整套色板（含对比度保护）

- 根据 `backgroundColor` 的 WCAG 相对亮度（阈值 0.45）决定 `color-scheme: dark/light`，再挑选深/浅墨色；表面、导航、播放栏、输入框、悬停、选中态均由 `bg` / `accent` 混合推导。
- 所有正文、次要文字、占位符、输入文字、选中态文字、播放栏文字、主按钮文字与悬停态文字都经过 `pickInk` / `ensureContrast` 校验，目标 ≥ 4.5:1（非文字指示条/焦点环 ≥ 3:1）；浅色背景同样适用。
- 选中态：`selectedBg = mix(surface, accent, 24%–32%)`，文字由对比度函数挑选，并叠加 3px 强调色指示条（`inset box-shadow`，不改 DOM 结构）。
- 背景不是浮层：`html`/`body` 设置实色 `--et-bg`，`body`、`#page_pc_songplay`、`#vinyl-page-container` 再叠加由强调色派生的大面积径向/线性渐变；`#homepage-gray`、`.scrollCss`、`KeepAliveWrapper` 被清为透明以露出主题背景。

### 3. 客户端动态变量桥接（真实全局生效的关键）

客户端 3.x 在 `<html>` 上**内联**写入 83 个 `--color*` 变量并随封面刷新。主题在作用域根上以 `!important` 覆盖其中核心族：

- `--colorBackground` = 背景色，`--colorBackgroundWhite` = 表面色；
- `--colorPrimary1..8` = 强调色透明度阶梯；
- `--colorBlack1..12` = 前景色透明度阶梯（浅色模式下自动变深），`--colorWhite1..12` = 白色阶梯；
- `--colorSidebar1..13`、`--colorFunction1..17`、`--colorMask1..5`（映射参照 recon 中 3.1.41 实测的 Material 主题变量语义，非复制其代码）。

这样做让大量未逐一枚举的客户端组件也落到同一色板；因为主题**不改客户端内联 style**，移除 `<style>` 与作用域类后，客户端原始变量会立即恢复。`--colorSecondary*` 族未覆盖，保留客户端值（已知限制）。

### 4. 覆盖区域与选择器

只使用 3.x 真实存在的稳定 id、客户端非哈希 `cmd-*` 类、以及 CSS-module **前缀**属性选择器（不写 hash 全名；参考 recon 的 3.1.41 DOM 实测记录，样式与算法为本示例独立实现）：

| 区域 | 主要选择器 | 效果 |
|---|---|---|
| 全局背景/主内容 | `body`、`#homepage-gray`、`.scrollCss`、`[class*="right-container-mask"]`、`.KeepAliveWrapper`、`#page_pc_songplay`、`#vinyl-page-container` | 实色页面底 + 强调色氛围渐变；播放页/正在播放页同步换底与文字色 |
| 侧栏/导航 | `#page_pc_main_tab`、`#page_pc_main_nav`、`.DomWarpper`、`.Bar`、`[class*="ItemContainer_"]`、`[class*="PlayListItemContent_"]` | 侧栏/顶栏变色；导航行与歌单行圆角胶囊、悬停、选中态与指示条；搜索框圆角并保证文字/占位符可读 |
| 按钮/选中态 | `.cmd-button`、`.cmd-button-surfacePri`、`.cmd-button-outline-pri`、`.cmd-tabs-tab*`、`.cmd-switch-*`、`.cmd-checkbox-*`、`.cmd-radio-*`、`.cmd-tag-solid` | 主按钮=强调色+可读文字；次按钮悬停；标签页/开关/复选/单选选中态使用强调色 |
| 播放栏 | `[class*="DefaultBarWrapper_"]`（完整条）、`[class*="DefaultPlayerContainer_"]`（minibar）、`[class*="AudioWrapper"]`、`[class*="StyledRoundPlayButton"]`、`[class*="VinylPageBarWrapper"]` | 两种布局都覆盖，不假设全宽条存在；播放栏底色/上边线/按钮/主播放键/链接/时间读数 |
| 列表/卡片 | `[class*="StyledTableViewer_"]`（`.tbody .tr` 是 div 不是表格行）、`.selected`、`.playing`、`[class*="CardWrapper_"]`、`[class*="StyledCard_"]`、`[class*="TrackCardWrapper_"]`、`.cmd-card`、`.cmd-list*` | 虚拟列表悬停/选中/正在播放序号高亮；卡片表面、圆角、边框与下阴影 |
| 输入框 | `input[type=text/search/password/email/number/tel/url]`、`input:not([type])`、`textarea`、`select`、`.cmd-input`、`.cmd-select`、`.cmd-tagInput`、`*InputWrapper_` 等 | 专门保证可读性：独立输入框底色、文字色、占位符色、caret 强调色、焦点环、禁用/错误态；不隐藏焦点、不禁用输入 |
| 浮层 | `.cmd-modal-content`、`.cmd-dropdown*`、`.cmd-popover-*`、`.cmd-tooltip-*`、`*ModalContent_`、`*PopoverWrapper_`、`*TipContainer_` | 抬升表面 + 可读文字，避免深色主题下弹窗仍是亮白 |
| 其它 | `::selection`、`:focus-visible`、`.cmd-progress-*`、`.cmd-slider-*`、滚动条（渐进增强）、`prefers-reduced-motion` | 选中文字/焦点可见性/进度音量强调色/动效减弱 |

样式策略说明：

- 只改颜色、圆角、边框、阴影与短过渡；不写尺寸、边距、定位、`display`、`overflow` 等布局属性，避免改变客户端布局或遮挡交互。
- `!important` **只**出现在 `html.extrancm-theme-accent` 作用域内，用于外观属性，目的是压过客户端内联样式/高优先级规则，保证在未实机调参时也能生效；代价是可能覆盖客户端局部特例，后续按实机结果收敛。
- CEF 91 兼容：不使用 `color-mix()`、`:has()`、`oklch`、嵌套、`backdrop-filter`/`blur`；`:is()` 内仅使用复合选择器；`accent-color`、`scrollbar-color` 作为渐进增强，旧内核忽略也不影响主题。
- 不覆盖输入框可读性：输入框使用独立的 `--et-input-bg` / `--et-input-fg` / `--et-input-fg-muted`，与页面、侧栏、播放栏分别做对比度校验；搜索框内层 `input` 保持透明以露出统一圆角容器。

## 主题槽位与互斥

manifest 声明 `type: "theme"` 与 `slots: ["theme"]`（不含 `player`）。

- 框架按槽位交集判断互斥：本插件与其它 `theme` 槽插件（包括 v1 `type: theme` 自动映射的旧主题）冲突，与只占 `player` 槽的播放页接管插件不冲突。
- 启用/安装新主题时，宿主/管理器按槽位冲突计划停用旧主题；启动时也会按槽位冲突检查（保留最近修改的插件并停用其余）。页面运行时随后卸载被停用插件并调用其清理钩子；主题切换通常触发页面重载。
- 页面运行时本身**没有**主题隔离/主题 API；互斥完全由 host/manager 完成。作为防御，本插件的所有规则都带自己的根作用域类，即使发生短暂竞态，也不会影响另一主题的作用域类；但两个主题同时生效时的视觉叠加仍不是受支持状态，由槽位机制避免。
- 与 `player` 槽插件共存时：本主题只改颜色/圆角/边框/阴影，不改布局/定位，也不写 `z-index`，播放页接管层仍可正常叠在上层；具体视觉兼容由两个插件自行负责（框架不检查）。
- 与普通扩展/v1 插件共存：不使用 `body > *`、不碰 `#main-player` 等 DOM 别名、不写全局 `*` 规则、不注入自定义元素，冲突面限制在颜色与圆角。

## 禁用 / 卸载 / 热更新清理

- **配置热更新**：`plugin.onConfigChange` 收到完整配置后重新归一化并重建 CSS，直接替换 `style.textContent`；`enabled=false` 时移除根类并清空样式，重新启用时重建。
- **禁用/更新/卸载**：`ctx.dispose` 中移除 `html.extrancm-theme-accent` 类并 `removeChild` 样式节点；重复调用幂等。运行时会执行 unload 钩子，并用 cleanup tracker 兜底移除加载期间新增的 head 节点。
- **不产生需要 `onUninstall` 清理的数据**：不使用 `ctx.storage`、`localStorage`、`ctx.fs`、`ctx.secrets`，没有定时器、事件监听、Observer、fetch、Web Audio 或 DOM 覆盖层；配置随插件由宿主管理/清理。
- 不修改客户端内联 style，所以根类与 `<style>` 移除后，客户端动态颜色变量原样恢复；若用户处于异常状态，管理器「重载客户端页面」也可兜底。

## v2 能力使用

| 能力 | 使用情况 |
|---|---|
| `manifest_version: 2` / `api_version: 2.0` / `type: theme` / `slots: ["theme"]` | 使用；通过 `validateV2Manifest` 校验 |
| `config.schema` | 使用 5 项（boolean/string/integer/enum），不使用 `config.page` |
| `ctx.config` | 初始化读取快照，插件内自行补默认值 |
| `plugin.onConfigChange(ctx, next)` | 实时重建样式 |
| `ctx.dispose` | 移除样式节点与根作用域类 |
| `ctx.logger` / `ctx.slug` | 日志与样式节点归属标记 |
| 权限 | `permissions: []`；未使用任何需声明权限的 API |
| 未使用 | `ctx.storage`、`ctx.fs`、`ctx.http`、`ctx.secrets`、`ctx.layers`、`ctx.events`、`ctx.ncm`、`ctx.services`、`ctx.libraries`、`ctx.process`、`ctx.market`、`ctx.audio`；无 hijack、无客户端内部 store、无任意路径、无全局 localStorage |

## 本次发现的 v2 主题能力缺口（0.13 框架已部分修复，示例待迁移）

1. **缺少正式的主题样式/主题生命周期 API**：v2 中 `theme` 只是槽位元数据，页面运行时没有 `ctx.theme`、样式注册、主题激活回调或主题归属查询；主题必须自行操作 `document.head`、根类并自行清理。同时 `ctx.manifest`（`src/page/runtime/plugins.js` 约 103–107 行）未包含 `slots`/`userVisible` 等字段，与 `types/extrancm-plugin.d.ts` 的声明及“规范化 manifest 摘要”的文档描述不一致，插件运行时无法确认自己是否占用了 theme 槽。**0.13 已修复**：`ctx.theme.registerStyle` 与 `ctx.manifest.slots` 已提供；本示例暂未迁移，仍保留旧的 `<style>`/根类方式。
2. **`ctx.layers.underlay` 不是真正的“底层”**：`src/page/runtime/layers.js` 把层根以 `position: fixed; inset: 0; z-index: 100` 追加到 `document.body`；对客户端自然堆叠的内容而言它位于上层，`pointer-events: none` 只避免拦截交互，无法安全承载不透明主题背景（只能做半透明叠加）。因此本示例不使用 `ctx.layers`，改为直接重着色根元素与已有组件；**0.13 已修复**：`underlay` 改为 z-index -1，成为真背景层（客户端不透明卡片/底栏仍会盖住它），本示例待迁移。
3. **schema 校验能力不足**：`config.schema` 子集不支持 `minimum`/`maximum`/`pattern`/`format: color`，管理器 `InputNumber` 也无范围限制，颜色/圆角合法性与对比度只能由插件侧兜底（本示例已实现钳制与回退并记录 warn）。建议扩展 schema 子集或至少支持数值范围与颜色格式，减少重复代码。
4. **主题互斥只在 host/manager 层**：页面运行时没有槽位冲突检查或主题归属信号，热切换依赖宿主停用冲突插件、页面重载与 4s watcher；建议在运行时热加载路径也提供槽位校验/主题切换事件，降低短暂双主题并存的窗口。

## 已知风险与未验证项

- **真机验证（2026-12-14，3.1.44 临时数据）**：加载、body/按钮配色、热更新浅色/橙色、`enabled=false` 清理均通过（见 [examples/README.md](../README.md)）；以下为静态/模拟测试记录。后续仍需在 3.1.41、minibar/完整播放栏、弹窗与输入框场景复测。
- 选择器来自 recon 中 3.1.41 的 DOM/CSS 实测；客户端升级后 CSS-module 前缀若变化需同步调整。`#page_pc_songplay` 未在 recon 文档中实测，按任务给定选择器与 3.x 结构使用，若实际不存在/层级不同，对应规则自然不生效，不影响其它规则。
- `--colorFunction*` 等运行时变量语义来自 recon 中已运行主题的映射（非官方文档），个别冷门组件可能出现与预期不同的颜色；关键区域已用显式组件规则与独立可读性变量兜底。
- `!important` 会压过客户端局部特例，也可能让客户端自身的某些悬停/禁用状态不再显现；所有规则均已处理主要状态，但仍需实机确认。
- 浅色背景仅通过对比度计算与规则覆盖验证；`--colorSecondary*` 与部分渐变/图片层保留客户端值，可能与主题不完全一致。
- 未做性能/内存/帧率测量；主题无模糊、无全屏覆盖层、无定时器/Observer，只增加一张约 26KB 的静态样式表与少量颜色过渡。

## 参考与独立性

选择器与客户端 DOM 结构参考仓库 `recon/` 下的实测记录（特别是 3.1.41 的 DOM 结构、`cmd-*` 设计系统与播放器/列表/侧栏分析）；样式表、色板推导、对比度算法与插件代码均为本示例独立实现，未复制现有主题代码。

## 静态检查记录（本次）

- `node --check docs/plugin/examples/theme-accent/main.js`：通过。
- `validateV2Manifest`（`src/host/plugin-validate.mjs`）读取本目录 manifest 与文件：errors = `[]`。
- 模拟运行时测试：覆盖默认/浅色/亮强调色/中灰背景/非法值回退/禁用后重启用/初始禁用/重复 dispose 等场景；校验生成 CSS 的 25 组前景-背景对比度（正文/次要/输入/占位符/播放栏/选中态/主按钮 ≥ 4.5，指示条/焦点环 ≥ 3）、`var(--et-*)` 无未定义、括号配对、必需选择器齐全、无 `color-mix`/`:has`/`oklch`/`backdrop-filter`/`position`/`z-index`，以及禁用与卸载后样式节点/根类被移除。

