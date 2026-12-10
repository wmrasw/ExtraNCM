# Changelog

格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本号遵循 SemVer。

## [Unreleased]

### Added

- config.page `extrancm:ready` 握手：iframe 加载后必须发送 ready，5 秒超时显示错误；示例已更新。
- 客户端稳定运行 5 分钟后重置自动恢复计数。
- Windows CI：构建管理器宿主和伴生助手。
- v2 `ctx.*` 能力票据：host 按票据解析插件并校验声明权限；v1 兼容层保持原有宿主 token 通道，v1/v2 插件源码无需修改。

### Fixed

- v1 `onConfig` 浮层使用客户端主题背景/文字色，不再强制深色，修复 BGEnhanced 等插件在浅色主题下设置文字不可见。

- 页面运行时自动注入 v1 插件包内的 `index.css`/`style.css`/`styles.css`，修复 BGEnhanced 等 v1 插件无背景、配置页无样式的问题。

- 页面 reload 时重新安装 hijack 断点：修复启动后才安装带 hijack 规则插件时 Hijack 错误/规则未生效。

- 开发目录监听在启动时忽略旧文件事件，避免刚启动就无意义重载客户端一次。

### Fixed

- 插件包/插件数据解压增加文件数、单文件、总大小和路径校验，避免 zip bomb 与路径逃逸。
- `/local/`、`/ui/` 静态文件路径改用 `path.relative` 校验，修复前缀匹配绕过。
- 市场安装增加失败回滚，主题移动/旧包备份/新包写入失败时恢复原状态。

### Changed

- 移除行为准则文件，保留贡献指南与安全策略。

- 仓库整理：移除 POC 脚本中的本机绝对路径，改为相对项目根目录。

- 项目正式定名 **ExtraNCM**。
- npm 包名改为 `extrancm`；管理器改为 `ExtraNCMManager.exe`；助手改为 `extrancm-helper.exe`。
- 数据目录改为 `%LOCALAPPDATA%/ExtraNCM`。
- 运行时全局改为 `__EXTRANCM__` / `__EXTRANCM_CONFIG__`；HTTP header 改为 `x-extrancm-token`。
- 配置页协议改为 `extrancm:*`；manifest engine 改为 `engines.extrancm`。

## [0.2.0] - 2026-12-09

本版本完成从「可运行骨架」到「可日常使用的插件框架 + 管理器」的阶段目标：v1 兼容与 v2 规范并行、WebView2 独立管理器、插件市场与配置/诊断闭环。

### Added

**注入与运行时**

- CDP 注入、document-start 注入、断线重连、启动遮罩、页面健康检查、渲染进程崩溃检测与自动恢复。
- hijack：通过 CDP Debugger 改写客户端脚本（版本区间 / URL 前缀 / replace / regex / append / prepend），内置规则 `data/hijack-builtins.json`，`getSucceededHijacks` 查询结果。
- 多 target 注入：主页面 + `orpheus://orpheus/pub/*.html` 其它页面（subApp、桌面歌词、迷你窗等），每个 target 独立运行时与 hijack。
- BetterNCM v1 兼容层：`betterncm.*`、`plugin` 生命周期、`loadedPlugins`、`startup_script`、`hijacks`、`requirements/loadAfter/loadBefore` 稳定拓扑排序、插件热启用/禁用与资源清理。
- v2 插件规范：严格 manifest 校验（slug / semver / 入口 / injects 路径 / config / 权限 / engines）、`injects.Main` 入口、`ctx`（logger / storage / config / http / ncm / services / assets / fs / dispose）、`ctx.fs` 按插件隔离、`config.page` iframe 沙箱、`engines.ncm` / `engines.extrancm` 强制校验。
- 权限模型重构：manifest 声明即申请，安装/更新时确认；安装后不再逐项授权，也不再因未授权阻止加载。v2 运行时只允许调用声明过的能力，v1 仅提示不限制。安装计划/本地安装弹窗展示权限与新增/移除变化；详情改为只读权限列表。
- `engines.api` 校验（当前 API 2.0.0）。
- 示例 `permission-demo` 改为演示安装时权限确认与 `ctx.fs`。
- 示例打包：新增 `npm run build:examples`，把 `docs/plugin-examples` 的 v2 示例输出到 `build/examples/*.plugin`；新增示例索引并明确两个木鱼二选一安装。
- v2 示例插件：`docs/plugin-examples/wooden-fish/` 电子木鱼（schema 配置、`onConfigChange` 热更新、Shadow DOM、音效、计数）；新增 `ctx.onConfigChange`。
- 管理器 schema / 旧版配置提示卡片取消固定最小高度，卡片高度随内容收缩；自定义 `config.page` 仍按全区域布局。
- v2 自定义配置页布局：`config.page` 使用右侧全区域，外层不滚动，内边距/内部滚动由插件页面控制；增加 `wooden-fish-page` 示例。
- 开发期能力：`plugins_dev` 递归监听 + 防抖自动重载、`manifest.noDevReload`、管理器安装本地 `.plugin`。
- API 覆盖：播放状态与控制（`getPlayingSong/getPlaying/getPlayingProgress/play/pause/togglePlay/next/prev`）、歌词控制、原生 `fs`（含二进制、`unzip`、`mountFile/mountDir`、`watchDirectory`）、`app.exec`、helper 提供截图/窗口位置/文件对话框/圆角/悬浮窗/全局热键。
- 稳定性与测试：`npm run smoke` 17 项冒烟回归（含临时 v2 插件端到端）、`npm run soak` 长时间巡检（可自动恢复）、node:test 单元测试、GitHub Actions CI（Node 22/24）。

**管理器与市场**

- 管理器改为 **WebView2 WinForms 独立宿主**（`ExtraNCMManager.exe`），单实例、重复打开聚焦已有窗口；WebView2 进程失败自动 reload。
- 管理器页面：插件 / 配置 / 市场 / 诊断 / 设置；插件列表、搜索、分类、启用开关、详情抽屉、卸载（确认 + 依赖保护）、本地安装、主题单例、依赖与市场来源展示。
- 市场：多插件源、当前源选择、索引缓存与刷新、安装/更新/卸载/回滚、依赖递归安装与成环/缺失检测、主题互斥、安全更新判定、预览图、安装/更新权限确认。
- 配置：manifest `config.schema` 自动表单（含分组、secret/password 字段）、v2 `config.page` 沙箱；v1 旧插件 `onConfig` 兼容保留。
- 诊断/设置：诊断导出 JSON、打开客户端 DevTools、安全模式、全局热键配置、打开插件/数据/管理器目录、以注入模式重启客户端、重载页面、卸载保留备份。
- 全局热键（默认 `Ctrl+Alt+Shift+M`）：helper 全局注册 + 客户端页面 DOM 兜底，设置页修改后 5 秒内生效。

### Changed

- 页面运行时拆分为模块（core / webpack / betterncm / plugins / store / services / ui / config-page 等），由 esbuild 构建为单文件注入。
- 管理器由浏览器 Edge/Chrome app 模式迁移为 WebView2 独立宿主；UI 使用 Vite + React + Arco Design。
- 版本号提升到 **0.2.0**；`engines` / v2 校验失败会在加载前拦截。
- 兼容基线收敛：RefinedNowPlayingNext 3.0.2；MaterialYouTheme 固定 v1.0.4 兼容构建（官方 v1.0.8 设置菜单在 3.1.41 无法渲染）；LyricBar 移出基线，等待插件自身 3.x 适配。
- 运行时 API 从「最小集」补齐到可支撑真实插件的覆盖范围，旧版占位 API（播放状态、截图、文件对话框、`fs.mount*`、hijacks 等）已实现或由 helper 承接。
- 插件变更/手动重载时，启动遮罩显示对应的重载原因文案（如“正在应用插件状态…”）；未识别原因使用通用重载文案。重载前刷新注入配置，避免页面取到旧原因。
- 修复管理器「重载客户端页面」实际已重载但提示“重载失败：客户端未注入”的问题：host 正确等待异步重载结果。
- 修复 Arco Drawer 自动聚焦首个可聚焦元素导致详情打开时向下跳动：关闭 Drawer autoFocus，详情从顶部开始。
- 管理器 schema 表单按 `schema.default` 补齐缺失配置并合并保存，避免空配置显示成关闭/空选项（插件端仍应自行做默认值归一化）。
- 卸载清理流程：默认删除插件文件、配置、权限、密钥、`plugin-data` 与框架缓存的插件存储；新增 `plugin.onUninstall` 供插件清理自定义数据；卸载确认框可勾选保留配置/数据。
- 管理器插件页「安装本地插件」移入列表右上角操作区；配置页底部增加“无配置界面插件不会显示”的提示。
- 修复市场表头与内容错位：去掉自定义 `.arco-table-td` 左右 padding，避免 body 8px 与 header inner 16px 不一致；表格列与表头统一对齐。
- config.page 硬化：`/local/plugins/**` 增加 CSP（禁网络/frame/object）、`nosniff`、`no-referrer`；管理器增加 HEAD 预检、12s 超时、错误提示/重试；save/notify 增加类型/大小校验；插件更新后本地配置页资源按签名重新复制。
- 客户端生命周期加固：重启前等待旧进程退出；并发重启/重载互斥；loader 附加失败关闭旧连接并退避重试，不再每 15 秒重建 loader；context 暴露 attachState/attachError/clientPids；自动恢复最多两次后暂停，等待手动重启。
- 修复市场 Tabs 计数：全部/可更新/已安装改为在当前类型、兼容性、搜索条件下统计，不再把当前选中 Tab 混入分母。
- 市场表格对齐：预览列缩到 72px（标题不换行），插件列增至 292px，所有列左对齐。
- 市场行操作收敛：安装/更新 + 卸载直接展示，不再放「更多」菜单；不兼容更新改为黄色「更新」并走既有兼容确认，状态列显示“更新受限”；预览列加宽。
- 市场表格列宽压缩：预览/插件/版本/作者/状态/操作改为紧凑宽度，默认窗口下不再横向滚动；搜索框缩短为 180px。
- 市场 UI 调整：搜索框收窄以保持筛选栏单行；插件源列表默认折叠到「管理插件源」按钮；插件页移除版本来源副标题，统一统计卡高度。
- 市场筛选重构：顶部仅保留全部/可更新/已安装，类型、兼容性改为筛选栏并支持组合筛选与关键词搜索；市场表格增加类型标签；列表名称下换行显示包名，描述单行截断避免挤压表格；无预览图但有描述时仍可打开文本预览，无图无描述时显示灰色禁用预览按钮；类型/兼容性选项实时显示数量，无结果时显示空状态并提供重置；筛选栏支持默认/名称/版本/已安装优先排序（筛选与排序均不持久化）。
- 客户端内悬浮面板改为默认关闭，放入「设置 → 开发者选项」；框架默认不注入任何可见客户端 UI，入口统一为管理器/全局热键。

### Removed

- 移除 Edge/Chrome app 模式的管理器窗口与对应 profile 逻辑。
- 移除 popup shim、`/local` 的 `window.opener` 注入、LyricBar DOM 锚点等不再需要的兼容代码。
- 通用「插件设置页在客户端内打开」仅保留给 v1 旧插件；v2 插件不再提供旧版 `onConfig` 配置页。

### Known issues / limitations

- 仅支持 Windows + 网易云音乐 3.1.x；3.1.44 尚未复验；不支持 2.x。
- 不支持原生 DLL 插件（`native_plugin`），依赖原生 DLL 的插件无法使用。
- `config.page` 仍是基础沙箱（sandbox iframe + postMessage 保存/通知），复杂自定义交互能力有限。
- 暂无安装器/便携包，运行框架需要 Node.js（>= 20）。
- 权限模型是透明展示 + API 生效点检查，不是安全沙箱；插件属于可信本地代码。
- hijack 与 DOM 兼容依赖客户端内部实现，客户端升级后可能失效，需要更新 `data/` 适配数据与兼容矩阵。
- helper 为可选组件，需要 `npm run build:helper` 构建；缺失时相关 API 返回 `available:false`。
- 管理器宿主首次构建需要联网下载 WebView2 SDK（缓存到 `.cache/`）。
- 不提供去广告、绕过会员/DRM、破解类能力。
