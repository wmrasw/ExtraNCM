# ExtraNCM

网易云音乐 3.1.x PC 客户端的**插件框架 / 注入器 / 管理器**（Windows，clean-room 实现）。定位类似 LSPosed：只提供「加载器 + 管理器 + 插件 API」，**框架本身不内置任何美化、优化、歌词、播放页功能**；主题、歌词、播放页、工具等全部由插件提供。未来官方功能也必须以标准 `.plugin` 插件形式安装、可禁用、可卸载，不使用框架私有权限。

- 当前版本：**0.13.2**
- 兼容目标：网易云音乐 **3.1.x** PC 客户端（完整验证基线 3.1.41.205564；当前目标 3.1.44.205670，P0 10/10 + smoke 17/17），仅 Windows，不支持 2.x
- 实现方式：**CDP 注入 + 页面内 JS 运行时**；不修改客户端文件、不需要管理员权限
- 许可：代码 **Apache-2.0**；文档与文档图片 **CC BY 4.0**；插件示例代码 Apache-2.0。见 [LICENSE](./LICENSE) / [LICENSE-DOCS](./LICENSE-DOCS)；不包含 BetterNCM / chromatic 源码，兼容 BetterNCM v1 插件生态
- 分发形态：源码开发、**便携 ZIP**、**per-user Windows 安装器**；打包产物内置 Node，不需要系统安装 Node；未做代码签名

插件规范（v2 主线 / v1 兼容）：[docs/plugin/spec-v2.md](docs/plugin/spec-v2.md) · [docs/plugin/spec-v1.md](docs/plugin/spec-v1.md) · **开发指南/脚手架**：[docs/plugin/development-guide.md](docs/plugin/development-guide.md) · **v2 API 参考**：[docs/plugin/api-reference-v2.md](docs/plugin/api-reference-v2.md) · **打包/上架**：[docs/plugin/publishing.md](docs/plugin/publishing.md) · 分类/独占槽位：[docs/plugin/categories.md](docs/plugin/categories.md) · v2 能力示例：[docs/plugin/examples/v2-capabilities.md](docs/plugin/examples/v2-capabilities.md)
兼容性矩阵：[COMPATIBILITY.md](./COMPATIBILITY.md) · 兼容性策略：[docs/compatibility/policy.md](docs/compatibility/policy.md) · 当前状态：[docs/STATUS.md](docs/STATUS.md) · Agent 指南：[AGENTS.md](AGENTS.md)

## 核心 vs 插件

- **核心（不可卸载）**：注入器、管理器宿主与 UI、页面运行时、插件 API / 兼容层、权限与诊断、市场客户端。核心不内置任何美化/优化功能。
- **插件（标准 .plugin，可禁用/卸载）**：主题、美化、歌词、播放页、工具等一切功能；我们未来发布的官方功能也必须是标准插件。
- **插件 UI**：推荐使用管理器 schema 配置页或 v2 `config.page` 沙箱；插件也可以自写页面，但需要隔离容器、无全局副作用、可清理、资源有界。详见 [docs/framework/boundary.md](./docs/framework/boundary.md)。

## 主要能力

### 注入与页面运行时

- **CDP 注入**：附加/重连、document-start 注入、页面刷新与客户端重启后自动重挂。
- **hijack**：通过 CDP Debugger 改写客户端脚本（版本区间 / URL 前缀 / replace / regex / append / prepend），内置规则在 `data/hijack-builtins.json`，`getSucceededHijacks` 可查询应用结果。
- **多 target 注入**：主页面之外，自动注入 `orpheus://orpheus/pub/*.html` 的其它页面（subApp、桌面歌词、迷你窗等），每个 target 独立挂载运行时与 hijack；过滤启动页 / crashrestore 页面。
- **稳定性**：启动遮罩等待插件首轮加载后再消失、页面健康检查、渲染进程崩溃检测、注入恢复；客户端退出且管理器关闭后 host 静默退出；hijack 失败时自动以注入模式重启客户端；管理器长操作有遮罩和超时。
- **BetterNCM v1 兼容**：`betterncm.*`、`plugin.onLoad/onConfig/onAllPluginsLoaded`、`loadedPlugins`、`startup_script`、`hijacks`、`requirements/loadAfter/loadBefore` 稳定拓扑排序、插件热启用/禁用与资源清理。
- **v2 插件规范**：严格 manifest 校验、`injects.Main`、`ctx`（logger / storage / config / http / ncm / services / assets / fs / dispose / market / audio）、`config.page` 沙箱、按插件隔离的 `ctx.fs`、`ctx.events` 语义播放事件、`ctx.library` 库导出契约、`ctx.layers` 受控 UI 层级、`ctx.process.spawn` 声明二进制、`incompatibleWith` 插件冲突提示、`engines` 强校验；支持主题/播放页槽位、library/userVisible、受控 `client.launch`、`market.sources`、可选 `audio.fft`。
- **开发期能力**：`plugins_dev` 递归监听 + 防抖自动重载，`manifest.noDevReload` 可关闭；管理器支持安装本地 `.plugin`。

### 便携版 / 安装器（M2.0 / M2.1）

- **便携版**：`npm run build:portable` 生成 `dist/ExtraNCM-<version>-win-x64.zip`，解压即用；内置 Node、runtime、UI、管理器与 helper，不要求系统安装 Node；
- **启动器**：`ExtraNCM.exe` 读取 `current.txt`，默认启动 host 并启动/注入网易云；`--manager` 打开 WebView2 管理器；`--stop` 停止 host；用户数据保持在 `%LOCALAPPDATA%\ExtraNCM`；
- **安装器**：`npm run build:installer` 生成 per-user Inno Setup 安装包，安装到 `%LOCALAPPDATA%\Programs\ExtraNCM`，不需要管理员权限；
- **网易云位置**：安装器自动/手动选择 `cloudmusic.exe`，写入 `client-path.txt`；便携版首次启动会打开配置向导；设置页可随时修改并保存；host 也会查注册表和常见路径；
- **入口**：创建独立的“网易云音乐（ExtraNCM）”桌面/开始菜单入口，不修改公共桌面原快捷方式；可选使用网易云音乐图标；桌面“ExtraNCM 管理器”可选；
- **WebView2**：安装器/GUI 缺失 Runtime 时显示下载进度并可取消，静默安装有内置 Bootstrapper fallback；
- 详见 [便携版](docs/framework/portable.md) 与 [安装器](docs/framework/installer.md)。未做代码签名，首次运行可能有 SmartScreen 提示。

### 管理器（WebView2 独立窗口）

- 使用 **WebView2 WinForms 独立宿主**（`build/manager-host/ExtraNCMManager.exe`），不是 Edge/Chrome app 模式；单实例，重复打开会聚焦已有窗口。
- 页面：**插件 / 配置 / 市场 / 诊断 / 设置**。
- **插件页**：状态卡、搜索与分类（全部 / 主题 / 播放页 / 主题+播放页 / 扩展 / 依赖库 / 已禁用）、启用开关、槽位冲突处理、详情抽屉（运行状态、加载错误、Hijack、依赖、来源、权限、启动参数、主页/源码、包内更新日志）、卸载（确认 + 依赖保护）、本地安装身份确认。
- **市场页**：多源、类型/兼容性/v2 筛选、v2 徽章、预览、安装/更新/卸载、依赖计划、槽位冲突、权限确认、原生依赖阻断、安全更新判定。内置 BetterNCM 源和 **ExtraNCM 官方源**。
- **配置页**：`config.schema` 自动表单（string/number/boolean/enum/group/section/secret）、v2 `config.page` iframe 沙箱；v1 旧插件的 `onConfig` 仍可在客户端内兼容打开。
- **诊断/设置**：诊断信息展示与 JSON 导出、打开客户端 DevTools、安全模式、全局热键配置、打开插件/数据/管理器目录、以注入模式重启客户端、重载页面、卸载保留备份。
- **关于**：版本/版权/运行环境、项目链接、数据目录，以及开源许可证/第三方声明查看器。
- **槽位约束**：主题、播放页各自独占；主题+播放页组合插件与任一占用者冲突；安装、启用和启动阶段都会处理。
- **全局热键**（默认 `Ctrl+Alt+Shift+M`）：helper 全局注册 + 客户端页面 DOM 兜底，可在设置页修改，保存后 5 秒内生效。

### 插件 API 与服务

- 原生能力：`fs`（含二进制、unzip、mountFile/mountDir、watchDirectory）、`app`（路径/版本/配置/exec/重启/截图/窗口位置/文件对话框；圆角仅为 v1 兼容占位）、`ncm`（版本、findApiFunction、播放状态与控制、歌词 API）、`utils`、`dom`、h/f React 桥、`betterncm_native` 同步桥。
- 播放状态与控制：`getPlayingSong` / `getPlaying` / `getPlayingProgress` / `play` / `pause` / `togglePlay` / `next` / `prev` 已实现（基于页面 store 快照）。
- 受控能力：`host.net.fetch` HTTPS 代理（仅公网 + 大小/超时限制）、`host.secrets` / 插件命名空间密钥、`fs.mount*` 本地资源挂载、manifest 权限声明与安装/更新确认；运行时只允许声明过的能力。
- **伴生助手（可选）**：`npm run build:helper` 编译 `helper/bin/extrancm-helper.exe`，提供悬浮窗/截图/窗口位置/文件对话框/全局热键/音频 FFT；圆角为兼容占位，不做实际操作。音频 FFT 依赖 NAudio（构建时从 NuGet 下载，MIT）；未构建或缺失时返回 `available:false`。

### 测试与回归

- 完整回归清单：[docs/quality/regression.md](./docs/quality/regression.md)
- 性能/事件循环：[docs/quality/performance.md](./docs/quality/performance.md)
- `npm run create:plugin`：生成 v2 插件脚手架（extension/theme/player/combo/page/pickfile/library）；独立包：`packages/create-extrancm-plugin`；
- `npm run pack:plugin -- <dir>`：校验 manifest 并打包 `.plugin`；
- `npm test`：node:test 单元测试（构建后运行）。
- `npm run compat:isolated -- --plugins slug1,slug2`：每插件独立数据目录/host/client 的加载回归，输出 JSON/Markdown 报告。
- `npm run smoke`：端到端冒烟回归，当前 **17 项**（host / context / attach / hijack / runtime / 管理器 UI / 页面 / 遮罩 / API 表面 / 插件 / 主题 / RNP / v2 / 诊断等；会临时创建并清理一个 v2 插件；需客户端已运行并注入）。
- `npm run soak`：可选长时间稳定性巡检，输出 `runtime/soak.log` 与 `runtime/soak-last.json`。
- CI：GitHub Actions（Node 22 / 24）执行 `npm run check` + `npm test`。

## 架构与目录

```text
网易云客户端 (3.1.x)
   │ CDP 注入 / hijack
   ▼
页面运行时 (src/page/runtime) ──HTTP──▶ Host 单例 (src/main.mjs + src/host/*)
   │ 加载 .plugin                          ├─ /ui/ 管理器 UI (ui/ → ui/dist)
   └─ BetterNCM v1 / v2 插件               ├─ WebView2 管理器宿主 (manager-host/)
                                           └─ 可选伴生 helper (helper/)
```

    src/main.mjs        入口：单例 host + loader + 插件扫描
    src/host/           本地 HTTP API：插件扫描/校验、市场、配置、权限、密钥、文件、网络代理、安全模式
    src/loader/         CDP 连接/注入/hijack/多 target/重连与恢复
    src/page/runtime/   页面内运行时（ESM，构建成 build/runtime.js 注入）
    src/client/         网易云客户端路径探测/启动
    src/shared/         semver 与通用工具
    ui/                 Vite + React + Arco 管理器 UI（构建到 ui/dist，由 host /ui/ 提供）
    manager-host/       WebView2 WinForms 宿主源码（构建到 build/manager-host/ExtraNCMManager.exe）
    helper/             可选伴生助手源码（构建到 helper/bin/extrancm-helper.exe）
    scripts/            构建/检查/冒烟/soak/调试/打开管理器等脚本
    test/               node:test 单元测试
    data/               客户端矩阵、hijack 内置规则、选择器数据
    docs/               设计、规范、兼容与排障文档（见 docs/README.md）
    packages/           独立脚手架包（create-extrancm-plugin）
    types/              v2 插件类型声明
    poc/                探针与实验脚本
    build/ runtime/     构建产物与运行期文件（不提交）
    recon/              调研参考快照（不提交）

## 安装与运行

### 环境

- Windows 10 / 11
- **源码开发**：Node.js **>= 20**（CI 22/24；开发机验证 24）
- **便携版/安装版**：不需要系统 Node.js
- 网易云音乐 3.1.x（完整基线 3.1.41.205564；当前目标 3.1.44.205670）
- WebView2 Runtime（管理器宿主需要；安装器会自动安装，便携版需系统已有）
- 首次构建管理器宿主需要 .NET Framework 4.x `csc`（Windows 自带）并联网下载 WebView2 SDK 到 `.cache/`

### 构建与启动

    npm ci
    npm run build               # 页面运行时 build/runtime.js + 管理 UI ui/dist
    npm run build:manager-host  # 首次需要：下载 WebView2 SDK 并编译 ExtraNCMManager.exe
    npm start                   # 构建并启动 host；客户端未运行则自动以注入模式启动，已运行则附加 9223

只想管理插件、不启动客户端：

    npm run manager             # 启动/复用 host + 打开管理器窗口；首次会自动构建管理器宿主

其它常用命令：

    npm run attach              # 手动附加到已带 9223 调试端口的客户端
    npm run stop                # 停止 host 并清理单例锁
    npm run build:helper        # 可选：构建伴生助手
    npm run dev:ui              # 开发管理器 UI（Vite dev server）
    npm run check               # 全量语法检查
    npm test                    # 单元测试（会先构建）
    npm run smoke               # 冒烟回归（需客户端已运行并注入）
    npm run soak -- --minutes 2 --interval 5

客户端内默认**不显示**悬浮面板，也不修改客户端界面。打开管理器请使用全局热键 `Ctrl+Alt+Shift+M`（可在管理器设置页修改）。如需旧版排查面板，可在管理器「设置 → 开发者选项」开启「显示客户端内悬浮面板」，开启后重载客户端页面生效。

### 生命周期

- Host 是单例后台服务（`runtime/host.lock` + PID 健康检查）；管理器、插件、市场、配置都在 host 里；第二个实例会复用/退出。
- 客户端退出只停止注入，host 和管理器继续可用；客户端启动/重启后自动 attach 并注入。
- 管理器 UI 每 5 秒发送一次心跳；管理器打开期间 host 保持运行。
- 客户端退出且管理器心跳超过 15 秒未更新后，再等 30 秒宽限期，仍无客户端/管理器活动则静默退出；可用 `--manager-stale`、`--exit-grace` 调整，`--keep-alive` / `npm run start:keep` 禁用退出。
- 旧空闲回收仍保留为兜底：无客户端且长时间无 API 活动时退出（`--idle-timeout=<秒>`）。
- `runtime/runtime.json` 记录 host 端口、token、CDP 端口与插件目录；管理器 URL 为 `http://127.0.0.1:<hostPort>/ui/?token=<token>`。

## 插件开发

- 包格式：`.plugin` 仍是 ZIP，根目录必须有 `manifest.json`。
- **v1**：BetterNCM 兼容，见 [docs/plugin/spec-v1.md](./docs/plugin/spec-v1.md)；**v2**：新插件规范，见 [docs/plugin/spec-v2.md](./docs/plugin/spec-v2.md)，建议新插件从 v2 开始；迁移见 [docs/plugin/migration-v1-v2.md](./docs/plugin/migration-v1-v2.md)。
- **v2 要点**：`manifest_version: 2`、`injects.Main` 入口、严格 slug/semver/入口/路径/权限校验、`engines.ncm` / `engines.extrancm` 强制、`config.schema` 或 `config.page`、`ctx.*` 与 `ctx.dispose`、`ctx.fs` 按插件数据目录隔离。
- **开发目录**：`%LOCALAPPDATA%/ExtraNCM/plugins_dev/<目录>/manifest.json`，递归监听 + 防抖自动重载；`manifest.noDevReload` 可关闭自动重载。
- **已验证的 v1 基线插件**：RefinedNowPlayingNext 3.0.2；MaterialYouTheme 固定 v1.0.4 兼容构建（官方 v1.0.8 的设置菜单在 3.1.41 无法渲染）；LyricBar 已从基线移除，等待插件自身完成 3.x 适配。
- **兼容范围**：只支持网易云 3.x；2.x 专用插件不做适配；原生 DLL 插件（`native_plugin`）不支持。详见 [docs/compatibility/policy.md](./docs/compatibility/policy.md) 与 [兼容矩阵](./COMPATIBILITY.md)。

## 数据目录与运行期文件

| 位置 | 内容 |
|---|---|
| `%LOCALAPPDATA%/ExtraNCM/plugins/` | 正式 `.plugin` 文件 |
| `%LOCALAPPDATA%/ExtraNCM/plugins_dev/` | 开发目录插件 |
| `%LOCALAPPDATA%/ExtraNCM/plugin-data/<slug>/` | v2 `ctx.fs` 插件数据 |
| `%LOCALAPPDATA%/ExtraNCM/config.json` | host 配置（含插件配置） |
| `%LOCALAPPDATA%/ExtraNCM/plugin-state.json` | 插件启用/禁用状态 |
| `%LOCALAPPDATA%/ExtraNCM/secrets.json` | 密钥（按插件 slug 命名空间） |
| `%LOCALAPPDATA%/ExtraNCM/market-sources.json` / `plugin-sources.json` | 市场源 / 安装来源记录 |
| `%LOCALAPPDATA%/ExtraNCM/safety.json` | 安全模式与崩溃/启动失败记录 |
| `%LOCALAPPDATA%/ExtraNCM/client-path.txt` | 安装器记录的网易云客户端路径 |
| `%LOCALAPPDATA%/ExtraNCM/use-netease-icon.txt` | 快捷方式是否使用网易云图标的标记 |
| `%LOCALAPPDATA%/ExtraNCM/exports/` | 导出的诊断 JSON |
| `runtime/runtime.json` | host 端口、token、CDP 端口、插件目录（运行期） |
| `build/`、`ui/dist/`、`build/manager-host/`、`helper/bin/` | 构建产物（不提交） |

## 诊断与排障

- 管理器「诊断」页展示运行时/客户端/Hijack/插件/助手/管理器/热键状态，可导出诊断 JSON，并可打开客户端 DevTools。
- **安全模式**：开启后插件不会加载，用于排除插件导致的问题；崩溃与启动失败记录在 `safety.json`。
- **客户端没有注入 / 遮罩不出现**：常见原因是遗留的多个框架进程在用旧运行时注入；先 `npm run stop`，再重新 `npm start`。
- **管理器窗口打不开**：先 `npm run build:manager-host`（首次需联网下载 WebView2 SDK），并确认已安装 WebView2 Runtime。
- **页面白屏 / 插件不加载**：先重载客户端页面；仍异常时查看诊断页的 Hijack 与插件错误，必要时开启安全模式。

## 已知限制

- 仅 Windows；仅网易云音乐 3.1.x。3.1.44 已完成 P0/smoke，完整功能矩阵尚未逐项复测；2.x 不支持。
- 不支持原生 DLL 插件（`native_plugin`），依赖原生 DLL 的插件无法使用。
- `config.page` 仍为基础沙箱（sandbox iframe + postMessage 保存/通知），复杂自定义交互能力有限。
- 0.8.0 起支持管理器内检查/下载/安装更新：安装版调用新版 Inno 安装器，便携版切换 `app/<version>` 与 `current.txt`；不提供自动回滚，手动重跑安装器/替换便携目录仍可作为兜底。
- 自动更新不做独立清单签名，信任 GitHub 发布源；GitHub 账号/仓库被接管等同于更新链被接管（详见 SECURITY.md）。
- 权限模型是透明展示 + API 生效点检查，**不是安全沙箱**；插件是可执行本地代码，请只安装可信插件。
- hijack 与 DOM 兼容依赖客户端内部实现，客户端更新后可能失效，需要更新 `data/` 适配数据与兼容矩阵。
- helper 为可选组件，需 `npm run build:helper` 构建；未构建时相关 API 返回 `available:false`。
- 管理器宿主首次构建需要联网下载 WebView2 SDK；安装器构建会下载 WebView2 Bootstrapper fallback；离线环境需自行预置 `.cache/`/`dist/webview2/`。
- 不提供去广告、绕过会员/DRM、破解类能力，核心也不内置美化功能。

## 文档

- 文档总索引：[docs/README.md](./docs/README.md)
- 当前状态：[docs/STATUS.md](./docs/STATUS.md)
- 插件脚手架：`npx create-extrancm-plugin@latest <dir> --template theme`（[npm](https://www.npmjs.com/package/create-extrancm-plugin)）
- Agent 操作手册：[AGENTS.md](./AGENTS.md)
- 插件示例与打包：[docs/plugin/examples/](./docs/plugin/examples)（`npm run build:examples`）
- 插件规范 v2：[docs/plugin/spec-v2.md](./docs/plugin/spec-v2.md)（v1 见 [docs/plugin/spec-v1.md](./docs/plugin/spec-v1.md)，迁移见 [docs/plugin/migration-v1-v2.md](./docs/plugin/migration-v1-v2.md)）
- 兼容性：[docs/compatibility/policy.md](./docs/compatibility/policy.md) · [COMPATIBILITY.md](./COMPATIBILITY.md) · [docs/compatibility/baseline.md](./docs/compatibility/baseline.md)
- 管理器 / 市场 / 配置 / API 覆盖：[docs/framework/manager-ui.md](./docs/framework/manager-ui.md) · [docs/framework/market.md](./docs/framework/market.md) · [docs/plugin/config.md](./docs/plugin/config.md) · [docs/plugin/api-coverage.md](./docs/plugin/api-coverage.md)
- 边界 / 权限 / 稳定性：[docs/framework/boundary.md](./docs/framework/boundary.md) · [docs/plugin/permissions.md](./docs/plugin/permissions.md) · [docs/quality/soak.md](./docs/quality/soak.md)
- 发行流程：[docs/framework/release.md](./docs/framework/release.md)
- 版本变更记录：[CHANGELOG.md](./CHANGELOG.md)

## 贡献与安全

- 贡献指南：[CONTRIBUTING.md](./CONTRIBUTING.md)（提交需要 DCO 签署）。
- 许可：代码按 Apache-2.0，文档按 CC BY 4.0；重新分发文档时请保留署名与许可链接。
- 安全问题请按 [SECURITY.md](./SECURITY.md) 私密报告，不要在公开 issue 披露。
- 不接受的贡献：把功能写进核心、GPL/AGPL 代码、绕过客户端校验/DRM/会员、为特定插件开后门。
- 本项目是 clean-room 重写，与网易、BetterNCM / chromatic 作者无关联。
