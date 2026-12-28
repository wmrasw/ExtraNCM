<div align="center">

<img src="assets/extrancm-256.png" alt="ExtraNCM" width="96" height="96" />

# ExtraNCM

**为网易云音乐 3.1.x PC 客户端打造的插件框架、注入器与管理器**

Windows 10 / 11 · 不修改客户端文件 · 插件可禁用 / 卸载 · 面向用户与插件开发者

[![Release](https://img.shields.io/github/v/release/wmrasw/ExtraNCM?display_name=tag&label=release&color=2f81f7)](https://github.com/wmrasw/ExtraNCM/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/wmrasw/ExtraNCM/ci.yml?branch=master&label=CI)](https://github.com/wmrasw/ExtraNCM/actions/workflows/ci.yml)
[![Windows build](https://img.shields.io/github/actions/workflow/status/wmrasw/ExtraNCM/windows.yml?branch=master&label=Windows%20build)](https://github.com/wmrasw/ExtraNCM/actions/workflows/windows.yml)
![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078d4?logo=windows&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-Apache--2.0%20%2B%20CC%20BY%204.0-blue)

[下载最新版](https://github.com/wmrasw/ExtraNCM/releases/latest) · [用户入口](#给用户) · [插件开发](#给插件开发者) · [文档索引](docs/README.md) · [更新日志](CHANGELOG.md)

</div>

> [!IMPORTANT]
> ExtraNCM 只支持 **Windows + 网易云音乐 3.1.x**。它通过 CDP 在客户端页面内注入运行时，**不修改客户端 exe / dll / 资源文件**，不绕过会员、DRM 或客户端校验；框架核心不内置任何美化、歌词、播放页功能，所有功能都由标准 `.plugin` 提供。
> 当前最新发布 **1.1.34**；`ctx.menu` 回归收口（channel.call 抛错不双调、channel 对象替换 rehook、smoke 17/17、P0 10/10）；1.1.33 收口 v2 `ctx.menu`（onClick.info.appMode 更正、v1 菜单主题共存顺序、托盘 appMode2 与 OO 0.22.4 真机）；1.1.32 新增 v2 `ctx.menu` payload-only 原生右键菜单（onOpen hide/update/add、iconColor、onClick；不自绘/不改菜单 CSS）；1.1.31 新增 overlay 位置记忆显式 opt-in（`rememberPosition`，默认仍按请求位置）与外部 reload 冷启动清旧 helper owner/窗口；1.1.30 新增旧版 per-root host.lock 检测与 `npm run stop` 优雅 `/api/host/shutdown` 清理；1.1.29 新增 host 单例锁提升到用户数据目录、跨版本健康 host 复用；1.1.28 新增 overlay reload 前释放旧 helper owner、helper WebView2 renderer-only 崩溃 onClosed(crashed) 清理；1.1.27 新增 overlay-board 窗口拖动与圆角方残留修复、OO partial setBounds 150% 漂移修复、helper 退出释放 owner；1.1.26 新增 overlay 多屏混合 DPI（helper per-monitor-v2）、overlay-board 双窗口示例与 Open Orpheus v2 兼容基线 1.1.25；1.1.25 新增 overlay 生命周期事件（`onReady` / `onClosed` / `onError`、页面 `close`）与多窗口（同 owner 最多 4 个 page 窗口、`id` 隔离、最后一个关闭才释放 owner）；1.1.24 新增自定义 HTML overlay 页面（OO Electron + main helper WebView2）、page↔host 消息、跨宿主几何一致；既有 v1/v2 契约保持兼容，新增能力按 semver 小版本追加（1.1.0 新增声明式 `local.net` 权限与 `ctx.local.fetch`；1.1.1 修复 helper 窗口与 exe 版本资源；1.1.2 插件源管理与旧 incompatible 字段兼容；1.1.3 修复 loader reload 健康计时并补 3.1.41/十插件 smoke 验证；1.1.4 新增 Open Orpheus 管理模式、Orpheus 兼容层插件页与重启客户端，并统一两模式术语和诊断排版；1.1.5 统一两模式卸载流程、OO 单插件配置页与「插件」排障面板，补齐 OO 窗口置顶和提示文案；1.1.6 修复 OO 管理器插件详情 Hijack 误报；1.1.7 新增 OO hijack 重启提示与空弹窗修复；1.1.8 补齐 OO 管理器 incompatibleWith 声明透传；1.1.9 修复 OO 子页面 extra-target hijack 重载打断 pet-desktop 窗口导致「宠物渲染失败」；1.1.10 修复 OO 管理器配置页 gate、已加载残留、OO 重复轮询、开关乐观更新与 503 提示；1.1.11 新增启动遮罩外观设置（配色 / 本地背景图与动图 / 字体 / 位置 / 缩放 / 模糊压暗），并恢复管理器右键粘贴与 allowClear；1.1.12 定制管理器右键菜单：空白位置不再弹浏览器菜单，输入框只保留文本编辑项；1.1.13 增强 v2 config.schema 表单 UX：description 行内、字段级校验/错误定位、dirty 三选一离页确认，新增 date/file/slider/textarea/notice 控件；1.1.22 接入 Open Orpheus v2 兼容预览；1.1.23 补齐 ctx.assets.url、config.page 与 theme 启用顺序冲突、插件特判清理和 URL 驱动 coverCors：管理页 v2 插件行与本地 v2 安装、config.schema 保存/secret 字段、权限 host、ctx.events/ctx.ncm、ctx.pages/ctx.layers 与 v1/v2 theme 冲突处理见 CHANGELOG 与 adapter 0.2.0-alpha.1）。安装包尚未代码签名。
> **Open Orpheus 兼容层**：adapter [0.2.0](https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.2.0) 已发布（2026-12-28，首个非 pre-release；v2 基线 1.1.34）；通过主管理器 Open Orpheus 模式安装/更新。

## 界面预览

| 插件管理 | 插件详情 |
| :---: | :---: |
| ![插件管理](docs/assets/screenshots/manager-plugins.png) | ![插件详情](docs/assets/screenshots/manager-plugin-detail.png) |
| **插件市场** | **配置中心** |
| ![市场](docs/assets/screenshots/manager-market.png) | ![配置](docs/assets/screenshots/manager-config.png) |

> 截图来自 0.14.0 验证环境（1.0.1 沿用），插件为 [docs/plugin/examples](docs/plugin/examples/README.md) 中的示例，不代表内置功能。

## 这是什么

ExtraNCM 是一个面向网易云音乐 3.1.x 的插件框架，定位类似 BetterNCM 项目：核心只提供 **加载器、管理器与插件 API**，主题、播放页、歌词、工具等全部由插件实现。未来官方功能也必须是标准 `.plugin`，可禁用、可卸载，不享受私有权限。

ExtraNCM 的灵感来自 BetterNCM 对网易云音乐插件生态的探索，“核心保持精简、能力由插件提供”的设计思路也受其启发。ExtraNCM 是独立的 clean-room 实现，不是 BetterNCM 的官方分支或续作，不包含 BetterNCM / chromatic 的源代码；与 BetterNCM / chromatic 作者无隶属或合作关系，对 BetterNCM 的兼容仅指插件接口兼容。

- **对用户**：像安装浏览器扩展一样管理插件；不改客户端文件，出问题可以一键关闭插件或开启安全模式。
- **对插件开发者**：v2 契约、TypeScript 类型、7 个脚手架模板、真实主题 / 播放页 / 配置页 / 文件选择示例，以及完整的 API 与发布文档。
- **对贡献者**：纯 ESM、`node:test`、CI、兼容矩阵与发布门禁；模块边界、权限模型与安全策略都写在文档里。

不适合：想修改客户端本体、绕过会员 / DRM、加载 native DLL 插件，或仍在使用网易云 2.x 的用户。

### 为什么做成插件框架

| 直接改客户端 | ExtraNCM 的方式 |
| --- | --- |
| 客户端更新后补丁容易失效，卸载困难 | 不改客户端文件；更新 / 重装客户端不影响插件框架 |
| 功能写死，无法按需取舍 | 主题、播放页、工具都是独立 `.plugin`，可安装、禁用、卸载 |
| 出问题难以定位 | 内置安全模式、插件加载错误、Hijack 状态、诊断导出与兼容矩阵 |

## 给用户

### 安装

| 方式 | 适合 | 步骤 |
| --- | --- | --- |
| **安装版（推荐）** | 大多数用户 | 从 [Releases](https://github.com/wmrasw/ExtraNCM/releases/latest) 下载 `ExtraNCM-Setup-x.y.z.exe` → 运行（无需管理员）→ 选择宿主（官方客户端 / Open Orpheus）→ 官方客户端模式下自动检测或选择 `cloudmusic.exe` → 从对应入口启动 |
| **便携版** | 想免安装或随身携带 | 下载 `ExtraNCM-x.y.z-win-x64.zip` → 解压 → 运行 `ExtraNCM.exe` → 首次启动选择宿主（官方客户端 / Open Orpheus）并配置 `cloudmusic.exe` |

- **系统要求**：Windows 10 / 11；网易云音乐 3.1.x（完整基线 3.1.41.205564，当前目标 3.1.44.205670）；便携版需要系统已有 WebView2 Runtime，安装版会自动处理。
- **安装位置**：per-user 安装到 `%LOCALAPPDATA%\Programs\ExtraNCM`，不写系统目录，不需要管理员权限；官方客户端模式会创建独立的“网易云音乐（ExtraNCM）”快捷方式；Open Orpheus 模式不创建该入口，只保留“ExtraNCM 管理器”。两种模式都不修改公共桌面原快捷方式。
- **下载提示**：安装包尚未代码签名，SmartScreen 可能提示“未知发布者”；请只从本仓库 Releases 下载，并核对 Release 附件 `SHA256SUMS.txt`、GitHub 资产摘要或 `update.json` 中的 SHA256。
- 更多细节：[便携版](docs/framework/portable.md) · [安装器](docs/framework/installer.md)。

### 5 分钟上手

1. **启动**：运行安装版快捷方式或便携版 `ExtraNCM.exe`。官方客户端模式会启动后台 host，并启动 / 注入网易云；Open Orpheus 模式则打开管理器，由 Open Orpheus 自己的入口启动 OO。
2. **打开管理器**：在客户端内按全局热键 `Ctrl+Alt+Shift+M`（可在设置页修改），或使用桌面“ExtraNCM 管理器”快捷方式。
3. **安装插件**：在「插件」页点击“安装本地插件”选择 `.plugin`；或在「市场」页浏览、查看权限与兼容性后安装。管理器默认内置官方源「ExtraNCM 官方插件源」（[ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)，市场页 `spectrum-overlay`）；官方仓库的 `examples/` 提供示例包（不进入市场），见[示例包清单](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)。
4. **启用与配置**：插件可随时启用 / 禁用；有配置的插件会出现在「配置」页（标准表单或插件自定义页）。主题、播放页为独占槽位，冲突时管理器会提示。
5. **更新与卸载**：在「关于」页检查更新；插件支持卸载（可保留备份），ExtraNCM 本体可按普通 Windows 应用卸载。

> 客户端内默认**不显示**悬浮面板，也不修改客户端界面。需要旧版排查面板时，可在管理器「设置 → 开发者选项」开启“显示客户端内悬浮面板”。

### 能做什么

核心本身不提供美化或增强功能；下面这些能力都以插件形式存在：

| 示例插件 | 展示的能力 |
| --- | --- |
| [theme-accent](docs/plugin/examples/theme-accent/) | 主题示例（2.0）：默认浅色，统一强调色/导航/tab/搜索/列表/播放栏/心形与浮层；深色可选；`ctx.theme` 托管、归属信号与热更新 |
| [player-takeover](docs/plugin/examples/player-takeover/) | 播放页接管（2.0）：`ctx.pages` 状态 / 最小 `player-content` 插槽 / 自管整页布局与 chrome / 进度跳转与原生返回；旧式页回退 takeover |
| [background-picker](docs/plugin/examples/background-picker/) | 用 `ctx.fs.pickFile` 选择本地图片作为页面背景 |
| [wooden-fish-page](docs/plugin/examples/wooden-fish-page/) | `config.page` 自定义配置页与 postMessage 协议 |
| [wooden-fish](docs/plugin/examples/wooden-fish/) | 电子木鱼 v2 示例：`config.schema` 表单配置、`onConfigChange` 热更新与 Shadow DOM |
| [schema-showcase](docs/plugin/examples/schema-showcase/) | v2 `config.schema` 全控件示例：description / 校验 / dirty / 三选一、notice / font / date / file / slider / textarea / secret / visibleWhen / 可折叠分组（v1.2.0 需 1.1.18+） |
| [permission-demo](docs/plugin/examples/permission-demo/) · [hello-v2](docs/plugin/examples/hello-v2/) | 最小 v2 插件与权限声明 |

> 示例源码在本仓库 [docs/plugin/examples](docs/plugin/examples/README.md)，并同步到 [ExtraNCM-plugins 的 `examples/`](https://github.com/wmrasw/ExtraNCM-plugins/tree/master/examples)；可直接安装的示例 `.plugin` 见 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)（8 个示例，含 `theme-accent-2.0.0`、`player-takeover-2.0.0`、`schema-showcase-1.2.0`，不进入市场索引）。官方市场源 `https://wmrasw.github.io/ExtraNCM-plugins/` 由同一仓库的 Pages workflow 构建。

管理器提供：插件 / 配置 / 市场 / 诊断 / 设置五个页面，支持启用开关、槽位冲突处理、详情抽屉、本地安装、多市场源、依赖与权限确认、安全模式、诊断 JSON 导出、全局热键、更新与回滚兜底。

### 数据在哪里

| 位置 | 内容 |
| --- | --- |
| `%LOCALAPPDATA%\ExtraNCM\plugins\` | 正式安装的 `.plugin` |
| `%LOCALAPPDATA%\ExtraNCM\plugins_dev\` | 开发目录插件（自动重载） |
| `%LOCALAPPDATA%\ExtraNCM\plugin-data/<slug>/` | v2 插件数据与 `pickFile` 导入副本 |
| `%LOCALAPPDATA%\ExtraNCM\config.json` / `plugin-state.json` | 框架与插件配置 / 启用状态 |
| `%LOCALAPPDATA%\ExtraNCM\secrets.json` | 按插件 slug 隔离的本地密钥 |
| `%LOCALAPPDATA%\ExtraNCM\logs\` | host 常驻日志（5MB 轮转、保留 3 份） |

卸载时可选择保留插件备份；如需彻底清理，退出 ExtraNCM 后删除 `%LOCALAPPDATA%\ExtraNCM` 与安装目录即可。详见 [数据目录说明](docs/framework/portable.md)。

### 遇到问题

| 现象 | 先做什么 |
| --- | --- |
| 客户端没有注入、启动遮罩不出现 | 先 `npm run stop`（源码）或退出所有 ExtraNCM 进程，再重新启动；检查诊断页的注入 / Hijack 状态 |
| 管理器窗口打不开 | 确认已安装 WebView2 Runtime；源码运行需先执行 `npm run build:manager-host` |
| 插件不加载或页面白屏 | 重载客户端页面；查看诊断页的插件错误；必要时开启“安全模式”逐个排除；确认插件 `engines` 与客户端版本 |
| 主题 / 播放页插件无法启用 | 槽位互斥：先卸载或禁用当前占用的主题 / 播放页插件 |
| 更新失败或需要回退 | 重新运行新版本安装包；便携版手动替换目录；不提供自动回滚 |
| 安装时被 SmartScreen 拦截 | 安装包未签名；确认来源为 GitHub Releases 后选择“仍要运行” |

更多排查步骤见 [诊断与排障](docs/framework/manager-ui.md) 与 [兼容性策略](docs/compatibility/policy.md)。

## 给插件开发者

### 30 秒创建插件

```bash
npx create-extrancm-plugin my-plugin --template page
cd my-plugin
npx extrancm-pack .
```

也可以使用仓库脚本：`npm run create:plugin -- --slug my-plugin --template page`，或 `npm run pack:plugin -- <dir>`。独立包文档见 [packages/create-extrancm-plugin](packages/create-extrancm-plugin/README.md)（npm：`create-extrancm-plugin`）。

| 模板 | 适合 | 关键特征 |
| --- | --- | --- |
| `extension` | 普通扩展 | `config.schema` + 热更新 |
| `theme` | 主题 | `slots: ["theme"]`，`ctx.theme.registerStyle` |
| `player` | 播放页接管 | `slots: ["player"]`，`ctx.pages` / takeover |
| `combo` | 主题 + 播放页 | `slots: ["theme", "player"]` |
| `page` | 自定义设置页 | `config.page: "settings.html"` + postMessage 协议 |
| `pickfile` | 本地文件选择 | `files` 权限 + `ctx.fs.pickFile` + 清理 |
| `library` | 共享库 | `type: "library"`，`ctx.library.export` |

### v2 插件最小轮廓

```json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0",
  "author": "you",
  "description": "An ExtraNCM plugin.",
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
```

```js
plugin.onLoad(function (ctx) {
  ctx.logger.info("plugin loaded", ctx.config);
  ctx.onConfigChange(function (_ctx, next) { /* 应用新配置 */ });
  ctx.dispose(function () { /* 清理定时器、监听器、DOM */ });
});
```

v2 是 **v1 的扩展**：安全/通用的 v1 能力仍可直接使用（`betterncm.ncm`、`services`、`utils`、`app` 只读信息、`dom` 等），用得上就用，不必事事等框架加封装；但**不能只把 `manifest_version` 改成 2 就继承高风险 v1 能力**：v2 兼容桥会拦截 `app.exec`、任意路径 `fs`、原始 `host.*`、`plugin.*`、`betterncmFetch`、`native.fs`，对 `ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用给插件开发者控制台提醒（详见 [v2-compat-guard.md](docs/plugin/v2-compat-guard.md)）。框架只把高频、需要生命周期/权限/宿主协作或兼容集中修复的能力做成 `ctx` 便利接口。关键约束：严格 manifest 校验、`injects.Main`、托管能力权限声明、按插件隔离的 `ctx.fs`、`ctx.dispose` 清理；主题 / 播放页槽位互斥；不要在插件里使用全局 `localStorage` 持久化。权限是声明与托管路径检查，**不是安全沙箱**；守卫也不拦截直接访问 `window.*`/DOM 的刻意绕过。完整规范见 [spec-v2](docs/plugin/spec-v2.md) 与 [边界定义](docs/framework/boundary.md)。

### 常用 API

| 需求 | API |
| --- | --- |
| 页面状态 / 安全内容区 / 接管 | `ctx.pages`（`current` / `onChange` / `region` / `watchRegion` / `mount` / `back`）、`ctx.layers`（`underlay` / `takeover`） |
| 主题样式托管 | `ctx.theme.registerStyle`、`isActive` / `owner` / `onOwnerChange` |
| 播放控制与进度 | `ctx.ncm` 播放控制、`getPlaybackState`、`seek`、`ctx.events` |
| 配置与存储 | `ctx.config`、`ctx.onConfigChange`、`ctx.storage`、`config.schema` / `config.page` |
| 文件与本地能力 | `ctx.fs`（含 `pickFile`）、`ctx.assets`、`ctx.secrets` |
| 网络与进阶 | `ctx.http`、`ctx.audio`（FFT）、`ctx.process.spawn`（声明二进制）、`ctx.market` |
| 直接使用 v1 能力 | `betterncm.*`、`betterncm_native.*`、DOM、`betterncmFetch`、`dom`、`require('betterncm')`（v2 可用，不绕路；不经过托管权限检查） |

完整签名与示例：[v2 API 参考](docs/plugin/api-reference-v2.md) · [API 覆盖](docs/plugin/api-coverage.md) · [真实能力示例](docs/plugin/examples/v2-capabilities.md)。

### 真实示例与迁移

- [示例目录](docs/plugin/examples/README.md)：主题、播放页接管、本地背景、自定义配置页、权限演示、最小 v2 插件；`npm run build:examples` 可一键打包。
- [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)：官方插件仓库与 Pages 市场源；`examples/` 同步本仓库示例并生成可下载 `.plugin`（[examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)）；`plugins/` 为市场插件提交入口。
- [v1 → v2 迁移指南](docs/plugin/migration-v1-v2.md)：从 BetterNCM v1 的 `plugin.onLoad` / `betterncm.*` 迁到 v2 `ctx` 与 manifest。
- [开发指南](docs/plugin/development-guide.md)：从脚手架、调试、打包到上架。
- [配置页协议](docs/plugin/config.md) 与 [权限模型](docs/plugin/permissions.md)。

### 发布与提交

插件有三种分发方式，按门槛从低到高：

| 方式 | 适合 | 怎么做 |
| --- | --- | --- |
| **直接分发 `.plugin`** | 小范围分享、测试 | `npx extrancm-pack .` 打包后发给用户；用户可在管理器「插件 → 安装本地插件」安装（会展示权限确认）；不经过市场、无自动更新 |
| **自建市场源** | 想独立维护更新 | 在 HTTPS 上托管 `plugins.json`、`.plugin` 与预览图；用户在管理器「市场 → 管理插件源」添加你的源即可安装/更新。索引格式见 [publishing.md §4](docs/plugin/publishing.md) |
| **提交 ExtraNCM 官方源** | 希望被更多用户发现 | 向 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) 提交 PR：按 [提交指南](https://github.com/wmrasw/ExtraNCM-plugins#提交插件) 与 [PR 模板](https://github.com/wmrasw/ExtraNCM-plugins/blob/master/.github/PULL_REQUEST_TEMPLATE.md)，在 `plugins/<slug>/` 放源码、`previews/<slug>.png` 放预览图，本地 `npm run build` / `npm run check` 通过；合并后由 GitHub Pages 更新官方索引（`spectrum-overlay` 是目前唯一官方自研插件） |

官方源提交步骤与拒绝原因见 [publishing.md §9–§10](docs/plugin/publishing.md)；本仓库 `docs/plugin/examples/` 的示例镜像到 ExtraNCM-plugins 的 `examples/`（通过 Pages 的 `examples.json` 下载），不会进入市场索引，正式插件请放到 `plugins/`。

### 测试与发布

```bash
npm run check               # 全量语法检查
npm test                    # 单元测试（会先构建）
npm run build:examples      # 打包全部示例插件
npm run smoke               # 端到端冒烟（需客户端已注入）
npm run compat:isolated -- --plugins a,b
```

发布到官方源或自建源前，请阅读 [打包与上架](docs/plugin/publishing.md)，确认 manifest、权限、版本与兼容范围。

## 架构与源码

```text
网易云客户端 (3.1.x)
   │ CDP 注入 / hijack
   ▼
页面运行时 (src/page/runtime) ──HTTP──▶ Host 单例 (src/main.mjs + src/host/*)
   │ 加载 .plugin                          ├─ /ui/ 管理器 UI (ui/ → ui/dist)
   └─ BetterNCM v1 / v2 插件               ├─ WebView2 管理器宿主 (manager-host/)
                                           └─ 可选伴生 helper (helper/)
```

- **核心（不可卸载）**：注入器、管理器宿主与 UI、页面运行时、插件 API / 兼容层、权限与诊断、市场客户端。
- **插件（标准 `.plugin`）**：主题、美化、歌词、播放页、工具等一切功能；不享受框架私有权限。
- **Host 单例**：管理插件、配置、市场、密钥与状态；管理器 UI 每 5 秒心跳保活；客户端退出只停止注入，管理器仍可用；客户端重启自动重连。
- **页面运行时**：CDP 注入、document-start、页面刷新 / 客户端重启自动重挂；多 target 注入与 hijack 应用状态可查询。

### 从源码运行

环境：Windows 10 / 11、Node.js **>= 20**（CI 使用 22 / 24）、网易云音乐 3.1.x、WebView2 Runtime；首次构建管理器宿主需要 .NET Framework 4.x 的 `csc.exe`（Windows 自带）并联网下载 WebView2 SDK 到 `.cache/`。

```bash
npm ci
npm run build               # 页面运行时 build/runtime.js + 管理 UI ui/dist
npm run build:manager-host  # 首次：下载 WebView2 SDK 并编译 ExtraNCMManager.exe
npm start                   # 启动 host；客户端未运行则以注入模式启动，已运行则附加
npm run manager             # 只启动 / 复用 host 并打开管理器窗口
```

| 命令 | 用途 |
| --- | --- |
| `npm start` / `npm run manager` / `npm run stop` | 启动 host / 管理器 / 停止并清理单例锁 |
| `npm run attach` | 手动附加到已带 9223 调试端口的客户端 |
| `npm run dev:ui` | Vite 开发管理器 UI |
| `npm run build:helper` | 可选伴生助手（悬浮窗 / 截图 / 热键 / 音频 FFT） |
| `npm run build:portable` / `build:installer` | 构建便携 ZIP / per-user 安装包 |
| `npm run soak` | 可选长时间稳定性巡检 |

### 目录结构

```text
src/main.mjs          入口：单例 host + loader + 插件扫描
src/host/             本地 HTTP API：插件 / 市场 / 配置 / 权限 / 密钥 / 文件 / 代理 / 安全模式
src/loader/           CDP 连接、注入、hijack、多 target、重连与恢复
src/page/runtime/     页面内运行时（ESM，构建成 build/runtime.js）
src/client/           网易云客户端路径探测 / 启动
ui/                   Vite + React + Arco 管理器 UI
manager-host/         WebView2 WinForms 管理器宿主源码
helper/               可选伴生助手（C#）
scripts/              构建 / 检查 / 冒烟 / soak / 兼容 / 发布脚本
test/                 node:test 单元测试
data/                 客户端矩阵、hijack 规则、选择器数据
docs/                 设计、规范、兼容、质量与插件文档
packages/             create-extrancm-plugin 独立脚手架与打包器
types/                v2 插件 TypeScript 类型声明
```

质量与回归：[回归清单](docs/quality/regression.md) · [性能与事件循环](docs/quality/performance.md) · [事件记录](docs/quality/incidents.md)；CI 执行 `npm run check`、`npm run check:links`、`npm run check:release:source`、`npm test` 与 `npm run build:examples`，Windows build 另构建管理器宿主、helper、便携版与安装器；发版由 Actions 构建并通过 release environment 人工审批。

## 项目状态与路线

| 项 | 当前值 |
| --- | --- |
| 最新发布 | **1.1.34**（2026-12-28） |
| 1.1.34 验证 | Release v1.1.34 发布成功（run `52323667729`，dry-run `52323173841`，annotated tag `v1.1.34` → `6685c7c`，`update.json` 由 `60bcacd` 推回，发布于 2026-12-28T15:17:30Z；最终资产 Setup `f29fff40…`（51,139,813 B）/ ZIP `fe72a3ee…`（61,545,185 B）/ `SHA256SUMS.txt`（`ba04f261…`，186 B）与 `update.json` digest 一致；`npm test` 309 pass / adapter 99 pass；ctx.menu 回归收口：throw 单调用、channel rehook、smoke17/17、P0 10/10；adapter 0.2.0-alpha.10 同轮发布（137,216 B / 41 files / sha256 `3a1ccac2…`）；发布后验收：remote update.json=864 B，Setup VersionInfo=1.1.34，ZIP current.txt=1.1.34 / buildCommit=6685c7c / 459 entries）。 |
| 1.1.33 验证 | Release v1.1.33 发布成功（run `52315527308`，dry-run `52315124005`，annotated tag `v1.1.33` → `049f998`，`update.json` 由 `43681a5` 推回，发布于 2026-12-28T14:32:27Z；最终资产 Setup `9a6a8803…`（51,134,940 B）/ ZIP `751f65a4…`（61,541,520 B）/ `SHA256SUMS.txt`（`85e243e6…`，186 B）与 `update.json` digest 一致；`npm test` 308 pass / adapter 99 pass；ctx.menu 收口：appMode、v1 主题顺序、md3e-glass、托盘、OO 真机；adapter 0.2.0-alpha.9 同轮发布（136,940 B / 41 files / sha256 `0191fc61…`）；发布后验收：remote update.json=849 B，Setup VersionInfo=1.1.33，ZIP current.txt=1.1.33 / buildCommit=049f998 / 458 entries）。 |
| 1.1.32 验证 | Release v1.1.32 发布成功（run `52305467925`，dry-run `52305085716`，annotated tag `v1.1.32` → `2c4aca7`，`update.json` 由 `dbe5da0` 推回，发布于 2026-12-28T13:38:25Z；最终资产 Setup `5e7241a8…`（51,132,629 B）/ ZIP `04d276c4…`（61,537,472 B）/ `SHA256SUMS.txt`（`8470ba1a…`，186 B）与 `update.json` digest 一致；`npm test` 307 pass / adapter 99 pass；v2 ctx.menu payload-only 原生右键菜单 + 官方 3.1.44 实机验证；adapter 0.2.0-alpha.8 同轮发布（136,699 B / 41 files / sha256 `4946c5f2…`）；发布后验收：remote update.json=769 B，Setup VersionInfo=1.1.32，ZIP current.txt=1.1.32 / buildCommit=2c4aca7 / 458 entries）。 |
| 1.1.31 验证 | Release v1.1.31 发布成功（run `52296437868`，dry-run `52296057955`，annotated tag `v1.1.31` → `e2117c4`，`update.json` 由 `d0521d3` 推回，发布于 2026-12-28T12:39:58Z；最终资产 Setup `bd3de972…`（51,121,721 B）/ ZIP `004ea96a…`（61,519,236 B）/ `SHA256SUMS.txt`（`d1514cee…`，186 B）与 `update.json` digest 一致；`npm test` 302 pass / adapter 97 pass；overlay rememberPosition opt-in + 外部 reload 清理；adapter 0.2.0-alpha.7 同轮发布（131,417 B / 40 files / sha256 `cf336904…`；发布后验收：下载资产 sha256/size 与 update.json 一致；remote update.json=801 B；Setup VersionInfo=1.1.31；ZIP current.txt=1.1.31 / buildCommit=e2117c4 / 455 entries）。 |
| 1.1.30 验证 | Release v1.1.30 发布成功（run `52291996029`，dry-run `52291626799`，annotated tag `v1.1.30` → `771a49b`，`update.json` 由 `9ba2a66` 推回，发布于 2026-12-28T12:13:13Z；最终资产 Setup `f3b29a76…`（51,121,045 B）/ ZIP `6bab483c…`（61,513,799 B）/ `SHA256SUMS.txt`（`d9e44f7c…`，186 B）与 `update.json` digest 一致；`npm test` 301 pass / adapter 96 pass；legacy host.lock 检测 + npm stop 优雅 `/api/host/shutdown`；adapter 0.2.0-alpha.6 不变；发布后验收：下载资产 sha256/size 与 update.json 一致；remote update.json=792 B；Setup VersionInfo=1.1.30；ZIP current.txt=1.1.30 / buildCommit=771a49b / 453 entries）。 |
| 1.1.29 验证 | Release v1.1.29 发布成功（run `52287967043`，dry-run `52287654995`，annotated tag `v1.1.29` → `a038a90`，`update.json` 由 `45dbaa5` 推回，发布于 2026-12-28T11:47:23Z；最终资产 Setup `46730ca5…`（51,117,746 B）/ ZIP `d446c8f1…`（61,510,964 B）/ `SHA256SUMS.txt`（`99af0e60…`，186 B）与 `update.json` digest 一致；`npm test` 300 pass / adapter 96 pass；host 单例锁提升到共享用户数据目录、跨版本健康 host 复用；adapter 0.2.0-alpha.6 不变）；发布后验收：下载资产 sha256/size 与 update.json 一致；`update.json` 804 B；Setup VersionInfo=1.1.29；ZIP current.txt=1.1.29 / buildCommit=a038a90 / 453 entries）。 |
| 1.1.28 验证 | Release v1.1.28 发布成功（run `52258626647`，dry-run `52258329913`，annotated tag `v1.1.28` → `97ff6e9`，`update.json` 由 `fe9976c` 推回，发布于 2026-12-28T08:43:12Z；最终资产 Setup `d0ad0762…`（51,117,739 B）/ ZIP `d0614709…`（61,508,023 B）/ `SHA256SUMS.txt`（`56db9f83…`，186 B）与 `update.json` digest 一致；`npm test` 299 pass / adapter 96 pass；reload owner race 修复 + helper renderer crash onClosed(crashed)；adapter 0.2.0-alpha.6 不变）。 |
| 1.1.27 验证 | Release v1.1.27 发布成功（run `52251349348`，dry-run `52251034501`，annotated tag `v1.1.27` → `8ee4f41`，`update.json` 由 `378b51b` 推回，发布于 2026-12-28T07:54:20Z；最终资产 Setup `14bad6ed…`（51,110,754 B）/ ZIP `a8fc0185…`（61,505,064 B）/ `SHA256SUMS.txt`（`ac134558…`，186 B）与 `update.json` digest 一致；`npm test` 299 pass / adapter 96 pass；overlay-board 拖动 + 圆角残留修复 + OO partial setBounds 漂移修复 + hardening；adapter 0.2.0-alpha.6 同轮发布（130,901 B / 40 files / sha256 `3d0648ed…`）。 |
| 1.1.26 验证 | Release v1.1.26 发布成功（run `52238589749`，dry-run `52238094196`，annotated tag `v1.1.26` → `d5e42b7`，`update.json` 由 `121500a` 推回，发布于 2026-12-28T06:23:13Z；最终资产 Setup `fd887bb6…`（51,105,483 B）/ ZIP `0c44d993…`（61,498,526 B）/ `SHA256SUMS.txt`（`5b9dd0ad…`，186 B）与 `update.json` digest 一致；`npm test` 299 pass / adapter 95 pass；overlay 混合 DPI + overlay-board 示例；adapter 0.2.0-alpha.5 同轮发布（130,770 B / 40 files / sha256 `9a354c58…`）。 |
| 1.1.25 验证 | Release v1.1.25 发布成功（run `52229315510`，dry-run `52228924477`，annotated tag `v1.1.25` → `8d26d75`，`update.json` 由 `76b896f` 推回，发布于 2026-12-28T05:11:47Z；最终资产 Setup `2b0e843a…`（51,101,922 B）/ ZIP `808c3ed2…`（61,477,562 B）/ `SHA256SUMS.txt`（`98739e66…`，186 B）与 `update.json` digest 一致；`npm test` 297 pass / adapter 95 pass；overlay 生命周期 + 多窗口；官方客户端 3.1.44.205670 多窗口主链路 E2E（见 [overlay-official-client-multiwindow-2026-12-28.md](docs/quality/overlay-official-client-multiwindow-2026-12-28.md)）；adapter 0.2.0-alpha.4 同轮发布（130,768 B / 40 files / sha256 `32ae518d…`）。 |
| 1.1.24 验证 | Release v1.1.24 发布成功（run `52148760179`，dry-run `52148523840`，annotated tag `v1.1.24` → `2b3b886`，`update.json` 由 `9a50726` 推回，发布于 2026-12-27T18:04:30Z；最终资产 Setup `620437e0…`（51,096,379 B）/ ZIP `e705d2ae…`（61,468,120 B）/ `SHA256SUMS.txt`（`49b25bee…`，186 B）与 `update.json` digest 一致；`npm test` 292 pass / adapter 90 pass；自定义 HTML overlay、page↔host 消息、跨宿主一致、官方客户端 3.1.44 真机；adapter 0.2.0-alpha.3 同轮发布（129,524 B / 40 files / sha256 `0a207f25…`）。 |
| 1.1.23 验证 | Release v1.1.23 发布成功（run `52130704183`，dry-run `52130403744`，tag `v1.1.23` → `cfca5df`，`update.json` 由 `6fc52f0` 推回，发布于 2026-12-27T15:34:57Z；最终资产 Setup `67e2883d…`（51,075,465 B）/ ZIP `e19a4f83…`（61,175,988 B）/ `SHA256SUMS.txt`（`441273f9…`，186 B）与 `update.json` digest 一致；`npm test` 286 pass / adapter 80 pass；assets/config.page/theme 顺序冲突/URL coverCors 实机；adapter 0.2.0-alpha.2 同轮发布）。 |
| 1.1.22 验证 | Release v1.1.22 发布成功（run `52122567445`，dry-run `52122256749`，tag `v1.1.22` → `f8ce08e`，`update.json` 由 `dc540df` 推回，发布于 2026-12-27T14:32:25Z；最终资产 Setup `fe9f861d…`（51,075,586 B）/ ZIP `a3492a0e…`（61,169,789 B）/ `SHA256SUMS.txt`（`5cd4cdaa…`，186 B）与 `update.json` digest 一致；`npm test` 285 pass / `check` / `check:links` / `build:examples` / source check；Open Orpheus v2 管理接入 + manager-host HTTP E2E + 管理器 UI 点击 E2E + ctx.pages vinyl/back/takeover 实机；adapter 0.2.0-alpha.1 同日发布）。 |
| 1.1.21 验证 | Release v1.1.21 发布成功（run `52101596980`，dry-run `52101317974`，tag `v1.1.21` → `88229fa`，`update.json` 由 `4657b75` 推回，发布于 2026-12-27T11:33:35Z；最终资产 Setup `ad2fd3de…`（51,069,025 B）/ ZIP `23091dcc…`（61,160,115 B）/ `SHA256SUMS.txt`（`62728f18…`，186 B）与 `update.json` digest 一致；dry-run 候选 Setup `f4807e41…`（51,066,955 B）/ ZIP `664221a7…`（61,160,116 B）；`npm test` 281 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；VM 候选测试发现并修复安装器文案、OO 诊断重复、空 v1 插件注入、打开管理器路径回退；adapter alpha.18 同日发布。 |
| 1.1.20 验证 | Release v1.1.20 发布成功（run `51903240267`，dry-run `51902524810`，tag `v1.1.20` → `20e23c4`，`update.json` 由 `250879e` 推回，发布于 2026-12-26T05:33:43Z；最终资产 Setup `4144f136…`（51,061,754 B）/ ZIP `4d54a24b…`（61,153,429 B）/ `SHA256SUMS.txt`（`c29970af…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.20、buildCommit=20e23c4、ZIP current.txt=1.1.20、426 entries；发布前 `npm test` 276 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.19→1.1.20 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.20 / buildCommit=20e23c4 / installMode=installer，appDirs 仅 1.1.20、官方客户端 loaded 3、ctx.env/betterncm.env 1.1.20；Open Orpheus 0.22.4 + alpha.17 loaded5 / betterncm.env host=open-orpheus）。 |
| 1.1.19 验证 | Release v1.1.19 发布成功（run `51745290537`，dry-run `51744734965`，tag `v1.1.19` → `ab9b735`，`update.json` 由 `628c3d0` 推回，发布于 2026-12-25T07:14:51Z；最终资产 Setup `63976a92…`（51,063,200 B）/ ZIP `b6599d76…`（61,150,085 B）/ `SHA256SUMS.txt`（`2ec06651…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.19、buildCommit=ab9b735、ZIP current.txt=1.1.19、425 entries；发布前 `npm test` 273 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.18→1.1.19 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.19 / buildCommit=ab9b735 / installMode=installer，appDirs 仅 1.1.19、原 3 插件 loaded；update/check current=latest=1.1.19 / updateAvailable=false |
| 1.1.18 验证 | Release v1.1.18 发布成功（run `51702229350`，dry-run `51701626723`，tag `v1.1.18` → `90021c2`，`update.json` 由 `0c762da` 推回，发布于 2026-12-25T01:34:08Z；最终资产 Setup `d1d7b455…`（51,055,969 B）/ ZIP `fe80eab2…`（61,142,836 B）/ `SHA256SUMS.txt`（`68368d7a…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.18、buildCommit=90021c2、ZIP current.txt=1.1.18、423 entries；发布前 `npm test` 270 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.17→1.1.18 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.18 / buildCommit=90021c2 / installMode=installer，appDirs 仅 1.1.18、原 3 插件 loaded；update/check current=latest=1.1.18 / updateAvailable=false；ExtraNCM-plugins `da12226` / Pages `51702902360`，在线 schema-showcase 1.2.0 2,947 B sha256 `317b6be5…` |
| 1.1.17 验证 | Release v1.1.17 发布成功（run `51694812500`，dry-run `51694245186`，tag `v1.1.17` → `92fbf2f`，`update.json` 由 `4a8cc52` 推回，发布于 2026-12-25T00:36:59Z；最终资产 Setup `09f560fb…`（50,851,859 B）/ ZIP `91de6212…`（60,931,348 B）/ `SHA256SUMS.txt`（`14ebc7c2…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.17、buildCommit=92fbf2f、ZIP current.txt=1.1.17、418 entries；发布前 `npm test` 268 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.16→1.1.17 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.17 / buildCommit=92fbf2f / installMode=installer，appDirs 仅 1.1.17、原 3 插件 loaded；update/check current=latest=1.1.17 / updateAvailable=false |
| 1.1.16 验证 | Release v1.1.16 发布成功（run `51326435162`，dry-run `51325884882`，tag `v1.1.16` → `bd122c5`，`update.json` 由 `f0ce48d` 推回，发布于 2026-12-23T12:00:40Z；最终资产 Setup `7070f77b…`（50,658,657 B）/ ZIP `4e641c71…`（60,727,591 B）/ `SHA256SUMS.txt`（`056a8cbc…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.16、buildCommit=bd122c5、ZIP current.txt=1.1.16、412 entries；发布前 `npm test` 263 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.15→1.1.16 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.16 / buildCommit=bd122c5 / installMode=installer，appDirs 仅 1.1.16、原 3 插件 loaded；update/check current=latest=1.1.16 / updateAvailable=false |
| 1.1.15 验证 | Release v1.1.15 发布成功（run `51310596753`，dry-run `51309875156`，tag `v1.1.15` → `d009843`，`update.json` 由 `31fe7e1` 推回，发布于 2026-12-23T10:36:11Z；最终资产 Setup `6561b756…`（50,650,457 B）/ ZIP `3ed7fe53…`（60,724,989 B）/ `SHA256SUMS.txt`（`7d96c101…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.15、buildCommit=d009843、ZIP current.txt=1.1.15、412 entries；发布前 `npm test` 262 pass / `check` / `check:links` / `build:examples` / source check；`npm run check:release` full 通过；dry-run 候选升级 1.1.14→1.1.15 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.15 / buildCommit=d009843 / installMode=installer，appDirs 仅 1.1.15、原 3 插件 loaded；update/check current=latest=1.1.15 / updateAvailable=false |
| 1.1.14 验证 | Release v1.1.14 发布成功（run `51254705292`，dry-run `51253302185`，tag `v1.1.14` → `c42a1d7`，`update.json` 由 `031c149` 推回，发布于 2026-12-23T05:22:45Z；最终资产 Setup `aafa4270…`（50,645,938 B）/ ZIP `c49a7a9b…`（60,717,070 B）/ `SHA256SUMS.txt`（`9c3cca59…`，186 B）与 `update.json` digest 一致；Setup VersionInfo=1.1.14、buildCommit=c42a1d7、ZIP current.txt=1.1.14、412 entries；发布前 `npm test` 255 pass / `check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；dry-run 候选升级 1.1.13→1.1.14 EXIT=0；最终 Setup 覆盖重装后 `app/info` runtimeVersion=1.1.14 / buildCommit=c42a1d7 / installMode=installer，appDirs 仅 1.1.14、原 3 插件 loaded；update/check current=latest=1.1.14 / updateAvailable=false；播客叠层/封面修复通过，漫游正常，一起听未覆盖；升级后 smoke 16/17（runtime-report 首报时序，随后 loaded 3 稳定） |
| 1.1.13 验证 | Release v1.1.13 发布成功（run `51094068371`，dry-run `51088869287`，tag `v1.1.13` → `177cdf3`，`update.json` 由 `17b3491` 推回，发布于 2026-12-22T15:22:51Z；最终资产 Setup `954a494c…`（48,516,456 B）/ ZIP `3d03d3f2…`（58,350,236 B）/ `SHA256SUMS.txt`（`29cbcd10…`，186 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.13、buildCommit=177cdf3，ZIP 内 UI 含三选一离页确认/DatePicker；发布前 `npm test` 252 pass / `check` / `check:links` / `build:examples` / source check 通过；官方客户端隔离真机 v2 config.schema 验收（3.1.44.205670）通过；本机 1.1.12→1.1.13 桌面安装 EXIT=0，appDirs 清理到仅 1.1.13，候选 build 80fd09e → 最终 Setup 覆盖后 buildCommit=177cdf3、update/check current=latest=1.1.13 / updateAvailable=false；官方原 2 插件 loaded；OO adapter alpha15 loaded5/injected=true |
| 1.1.12 验证 | Release v1.1.12 发布成功（run `51082185656`，dry-run `51076911879`，tag `v1.1.12` → `4a3083c`，`update.json` 由 `3ae37ff` 推回，发布于 2026-12-22T14:32:10Z；最终资产 Setup `e8663209…`（48,442,150 B）/ ZIP `dedf08d7…`（58,266,719 B）/ `SHA256SUMS.txt`（`c457cdb8…`，186 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.12、buildCommit=4a3083c，ZIP 内 ManagerHost 带 `CustomizeContextMenu`/`ContextMenuTextShortcuts`；发布前 `npm test` 248 pass / `check` / `check:links` / `build:examples` / source check 通过；本机 1.1.11→1.1.12 桌面安装 EXIT=0，appDirs 清理到仅 1.1.12，`app/info` runtimeVersion=1.1.12 / buildCommit=96c289d（候选）→ 最终 Setup 覆盖重装后 buildCommit=4a3083c、update/check current=latest=1.1.12 / updateAvailable=false；OO adapter alpha15 loaded5/injected=true；最终 1.1.12 实机 UIA 聚焦搜索框右键，菜单只保留文本编辑项 |
| 1.1.11 验证 | Release v1.1.11 发布成功（run `51060173210`，dry-run `51058921878`，tag `v1.1.11` → `258a279`，`update.json` 由 `9c8f97c` 推回，发布于 2026-12-22T12:47:06Z；最终资产 Setup `eccbd3ce…`（48,435,773 B）/ ZIP `b1b21792…`（58,264,607 B）/ `SHA256SUMS.txt`（`d0c75550…`，186 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.11、buildCommit=258a279；发布前 `npm test` 247 pass / `check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；本机 1.1.10→1.1.11 桌面安装 EXIT=0，appDirs 清理到仅 1.1.11、config/plugins 保留，`app/info` runtimeVersion=1.1.11 / buildCommit=a7b4ec9（候选）→ 最终 Setup 覆盖重装后 buildCommit=258a279、update/check current=latest=1.1.11 / updateAvailable=false；alpha.14 clean→alpha.15 loaded5/injected、boot mask history 0/5→5/5 hidden） |
| 1.1.10 验证 | Release v1.1.10 发布成功（run `51009864958`，dry-run `51008181410`，tag `v1.1.10` → `805b903`，`update.json` 由 `9e2e874` 推回，发布于 2026-12-22T08:27:26Z；最终资产 Setup `2a9767a3…`（48,434,499 B）/ ZIP `ce917f4b…`（58,251,192 B）/ `SHA256SUMS.txt`（`67fb1629…`，186 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.10、buildCommit=805b903；发布前 `npm test` 245 pass / `check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；本机 1.1.9→1.1.10 桌面安装 EXIT=0，appDirs 仅 1.1.10、config/plugins 保留，`app/info` runtimeVersion=1.1.10 / buildCommit=a1a9bf0（候选）→ 最终 Setup 覆盖重装后 buildCommit=805b903、update/check current=latest=1.1.10 / updateAvailable=false；alpha.13 clean→alpha.14 loaded5/injected、boot mask history 0/5→5/5 hidden） |
| 1.1.9 验证 | Release v1.1.9 发布成功（run `50964365097`，dry-run `50961577530`，tag `v1.1.9` → `6eaa541`，`update.json` 由 `2d91c2d` 推回，发布于 2026-12-22T03:37:43Z；最终资产 Setup `b246d004…`（48,427,210 B）/ ZIP `1ba35805…`（58,243,983 B）/ `SHA256SUMS.txt`（`3fda5c93…`，184 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.9、buildCommit=6eaa541；发布前 `npm test` 240 pass、`check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；本机 1.1.8→1.1.9 桌面 Setup EXIT=0（先关闭旧 manager，appDirs 仅 1.1.9，config/plugins 保留、`app/info` runtimeVersion=1.1.9 / buildCommit=6586773 / installMode=installer）；发布后最终 Setup 覆盖重装通过（`app/info` buildCommit=6eaa541，`update/check` current=latest=1.1.9 / updateAvailable=false）；adapter alpha.12→alpha.13 loaded5/error0/hijack1，小欧 pet window 自动恢复存活） |
| 1.1.8 验证 | Release v1.1.8 发布成功（run `50823572923`，dry-run `50821292348`，tag `v1.1.8` → `da97ead`，`update.json` 由 `353a586` 推回，发布于 2026-12-21T14:39:02Z；最终资产 Setup `2067b870…`（48,419,193 B）/ ZIP `a52eb43e…`（58,238,025 B）/ `SHA256SUMS.txt`（`5afd4245…`，184 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.8、buildCommit=da97ead；发布前 `npm test` 239 pass、`check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；本机 1.1.7→1.1.8 桌面 Setup EXIT=0（关闭旧 1.1.7 manager 后启动清理，appDirs 仅 1.1.8，config/plugins 保留、`app/info` runtimeVersion=1.1.8 / buildCommit=da97ead / installMode=installer、`update/check` current=latest=1.1.8 / updateAvailable=false）；发布后从 GitHub Release 下载最终 Setup 覆盖重装通过（`app/info` buildCommit=da97ead，`update/check` current=latest=1.1.8 / updateAvailable=false）） |
| 1.1.7 验证 | Release v1.1.7 发布成功（run `50737464009`，dry-run `50736551920`，tag `v1.1.7` → `dbb916f`，`update.json` 由 `16a4799` 推回，发布于 2026-12-21T05:46:23Z；最终资产 Setup `812b20ca…`（48,419,458 B）/ ZIP `8424475c…`（58,230,987 B）/ `SHA256SUMS.txt`（`e9cf1453…`，184 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.7、buildCommit=dbb916f；发布前 `npm test` 239 pass、`check` / `check:links` / `build:examples` / source check 通过；`npm run check:release` full 通过；本机 1.1.6→1.1.7 桌面 Setup EXIT=0，旧 app/1.1.6 清理后 appDirs 仅 1.1.7，config/plugins 保留、`app/info` runtimeVersion=1.1.7 / buildCommit=dbb916f / installMode=installer、`update/check` current=latest=1.1.7 / updateAvailable=false） |
| 1.1.6 验证 | Release v1.1.6 发布成功（run `50641872021`，dry-run `50640469344`，tag `v1.1.6` → `53c3382`，`update.json` 由 `53d415b` 推回，发布于 2026-12-20T15:14:42Z；最终资产 Setup `c5a4405a…`（48,413,119 B）/ ZIP `1405910a…`（58,221,571 B）/ `SHA256SUMS.txt`（`f5950252…`，184 B）与 `update.json` digest 一致，Setup VersionInfo=1.1.6、buildCommit=53c3382；发布前 `npm test` 238 pass、`check` 161 文件、`check:links` 76 文件；本机 1.1.5→1.1.6 Setup EXIT=0、appDirs 仅 1.1.6、config/plugins 保留、`app/info` runtimeVersion=1.1.6 / buildCommit=53c3382 / installMode=installer、`update/check` current=latest=1.1.6 / available=false；manager UI 详情 Hijack 行显示 `RefinedNowPlayingNext::redux-dispatch-hook`，声明 Hijack 2 条规则） |
| 1.1.5 验证 | Release v1.1.5 发布成功（run `50577010892`，dry-run `50576742497`，tag `v1.1.5` → `47adf2d`，`update.json` 由 `adc8487` 推回，发布于 2026-12-20T03:45:33Z；最终资产 Setup `cde9cf28…`（48,395,573 B）/ ZIP `da6ff751…`（58,207,404 B）/ `SHA256SUMS.txt` 与 `update.json` digest 一致，Setup VersionInfo=1.1.5、ZIP 398 entries、buildCommit=47adf2d；发布前 `npm test` 238 pass、`check` 161 文件、`check:links` 75 文件；本机 1.1.3→1.1.5 安装器升级 smoke 通过：Setup EXIT=0、current.txt/卸载注册表=1.1.5、旧 app/1.1.3 已清理、config/plugins 保留、`app/info` runtimeVersion=1.1.5 / buildCommit=47adf2d、`update/check` current=latest=1.1.5 / updateAvailable=false；安装版 host `--manager` 启动后 OO alpha.7 loaded 5，`open-config` 单插件页与 showClientPanel→manager-link→reload→「插件」面板 smoke 通过） |
| 1.1.4 验证 | Release v1.1.4 发布成功（run `50492772794`，dry-run `50492368785`，tag `v1.1.4` → `9d5b86d`，`update.json` 由 `4918b68` 推回，发布于 2026-12-19T13:27:06Z；最终资产 Setup `c603ad4a…`（48,383,875 B）/ ZIP `69e35eee…`（58,194,097 B）/ `SHA256SUMS.txt` 与 `update.json` digest 一致，Setup VersionInfo=1.1.4、ZIP 397 entries；源码管理器重启后 `app/info` runtimeVersion=1.1.4、`update/check` current=latest=1.1.4 / available=false；发布前 `npm test` 228 pass、`check` 158 文件、`check:links` 75 文件；本轮未跑安装器内升级 smoke） |
| 1.1.3 验证 | Release v1.1.3 发布成功（run `50076620179`，dry-run `50076158881`，tag `v1.1.3` → `8c74f23`，`update.json` 由 `8759f37` 推回，发布于 2026-12-17T14:34:19Z；最终资产 Setup `bf4ff377…`（28,248,484 B）/ ZIP `b481af60…`（37,373,017 B）与 `update.json` digest 一致；buildCommit=8c74f23、Setup VersionInfo=1.1.3；本机 1.1.2→1.1.3 管理器内更新成功（update-state at 2026-12-17T14:36:26.394Z；current/app/卸载注册表=1.1.3；旧 app 清理；host 1.1.3；update/check current=latest=1.1.3）；安装版 smoke 17/17） |
| 1.1.2 验证 | Release v1.1.2 发布成功（run `49980174820`，dry-run `49979905540`，tag `v1.1.2` → `6d772cc`，`update.json` 由 `2298eff` 推回，发布于 2026-12-17T05:03:10Z；最终资产 Setup `70a80f45…`（28,244,397 B）/ ZIP `83090dcb…`（37,364,777 B）与 `update.json` digest 一致；buildCommit=6d772cc、Setup VersionInfo=1.1.2；本机 1.1.1→1.1.2 管理器内更新成功（update-state at 2026-12-17T05:03:42.057Z；current/app/注册表=1.1.2；旧 app 清理；host 1.1.2；`update/check` current=latest=1.1.2）；安装版插件源 API 实测：4 个内置源 builtIn=true / Leafmy 更名+main、无效源 404 拒绝、内置源重复被拒且 sources 仍为 4；`npm test` 209 通过、`check` 153 文件、`links` 71 文件、`check:release` full 通过） |
| 1.1.1 验证 | Release v1.1.1 发布成功（run `49961227082`，dry-run `49960998624`，tag `v1.1.1` → `d2a84c5`，`update.json` 由 `ccb4add` 推回，发布于 2026-12-17T02:42:44Z；最终资产 Setup `4dd4c669…`（28,241,202 B）/ ZIP `459d8879…`（37,359,977 B）与 `update.json` digest 一致；buildCommit=d2a84c5、Setup VersionInfo=1.1.1；本机 1.1.0→1.1.1 管理器内更新成功（update-state at 2026-12-17T02:43:20.160Z；current/app/注册表=1.1.1；旧 app 清理；host 1.1.1；`update/check` current=latest=1.1.1）；安装版三个 exe 实测 FileVersion=1.1.1.0 / ProductVersion=1.1.1 / FileDescription 正确；helper 真机窗口 visible_count=0、MainWindowHandle=0；`npm test` 201 通过、`check` 150 文件、`links` 71 文件、`check:release` full 通过） |
| 1.1.0 验证 | Release v1.1.0 发布成功（run `49842756032`，dry-run `49841570168`，tag `v1.1.0` → `ecb21c7`，`update.json` 由 `40f4645` 推回，发布于 2026-12-16T16:14:23Z；最终资产 Setup `facc3579…`（28,240,613 B）/ ZIP `61b518d7…`（37,355,046 B）与 `update.json` digest 一致；buildCommit=ecb21c7、Setup VersionInfo=1.1.0、包内含 `app/1.1.0/scripts/*.ps1`；source 隔离真机 E2E：`ctx.local.fetch` 127.0.0.1 200，公网/未声明权限被拒；本机 1.0.6→1.1.0 管理器内更新通过（update-state at 2026-12-16T16:15:23.844Z；current/app/注册表=1.1.0；旧 app 清理；host 1.1.0 + ecb21c7；`update/check` current=latest=1.1.0）；安装版「打开目录」实测 Explorer 置前（`via:newwindow`，hwnd 9376098，前台为 `ExtraNCM\logs` CabinetWClass）；`npm test` 198 通过、`npm run check` 147 文件、`check:links` 71 文件、`check:release` full 通过） |
| 当前维护 | `1.x` 稳定维护：既有 v1/v2 契约兼容，新增能力按 semver 小版本追加（1.1.0 新增 `local.net` / `ctx.local.fetch`）；helper 原生增强按真实需求在后续版本评估 |
| 1.0.5 验证 | Release v1.0.5 发布成功（run `49828471288`，dry-run `49827342439`，tag `v1.0.5` → `a6aa8ff`，`update.json` 由 `b130a61` 推回，发布于 2026-12-16T15:10:23Z；最终资产 Setup `2e559aa4…`（28,231,466 B）/ ZIP `8122a81b…`（37,342,494 B）与 `update.json` digest 一致；候选便携版隔离 smoke：1.0.5 / buildCommit a6aa8ff / snapshot OK / About 页正常；本机 1.0.4→1.0.5 管理器内更新成功；但 fake-IP 代理下 `update/check` 误报 `private address not allowed`，1.0.6 修复） | 1.0.4 后 6 路只读审计修复：安全边界（外链注入、secrets 隔离/包络、IPv6/市场路径、WebView2 导航）、状态同步顺序、engines 全链路拦截、构建/发布门禁与插件文档/类型/示例一致性；`npm test` 191 通过、`npm run check` 146 文件、`check:links` 71 文件；详见 [STATUS](docs/STATUS.md) |
| 1.0.6 验证 | Release v1.0.6 发布成功（run `49831559708`，dry-run `49830251313`，tag `v1.0.6` → `3aa6880`，`update.json` 由 `0a3c070` 推回，发布于 2026-12-16T15:24:05Z；最终资产 Setup `56db755a…`（28,234,023 B）/ ZIP `0e486c13…`（37,344,407 B）与 `update.json` digest 一致；候选 1.0.6 隔离宿主 `update/check` 已恢复 ok（当前最新 1.0.5 时 no update）；最终资产 buildCommit=3aa6880、Setup VersionInfo=1.0.6；本机 1.0.5→1.0.6 管理器内更新验证通过（1.0.5 自身 fake-IP 校验回归导致 check/download 失败，先临时放宽本机 1.0.5 校验以完成更新；安装后的 1.0.6 net.mjs 为正式修复版，`update/check` 返回 current=latest=1.0.6、available=false；current/app/注册表=1.0.6、旧 app 清理）；`npm run check:release` full 通过） |
| 验证 | Release v1.0.4 发布成功（run `49810642998`，dry-run `49809820973`，tag `v1.0.4` → `aa5fdce`，`update.json` 由 `935407a` 推回，发布于 2026-12-16T13:45:03Z；最终资产 Setup `6376ad5f…`（28,225,755 B）/ ZIP `49b91777…`（37,329,429 B）与 `update.json` digest 一致；候选便携版隔离 About 页：版本 1.0.4、构建提交 aa5fdce 可跳转 commit、无标题图标、favicon/版权/B站按钮正常；管理器/启动器 32px 图标可见 32×32、实色覆盖 93.8%、与网易云 95.3% / B站 94.5% 对齐（修复前 30×30 / 73.4%）；安装器 VersionInfo=1.0.4、Setup 程序图标仍为 Inno 默认；本机 1.0.3→1.0.4 管理器内更新验证通过（update-state 1.0.4/previous 1.0.3、current/app/注册表=1.0.4、旧 app 清理、host 1.0.4 + buildCommit aa5fdce、update/check current=latest；升级前插件目录已为空（非更新删除），未做插件保留验证）；`npm run check:release` full 通过）；Release v1.0.3 发布成功（run `49805075355`，dry-run `49804430426`，tag `v1.0.3` → `a7d6acd`，`update.json` 由 `9dc5fbc` 推回，发布于 2026-12-16T13:15:46Z；最终资产 Setup `3cb9bff2…`（28,220,418 B）/ ZIP `c1add398…`（37,323,379 B）与 `update.json` digest 一致；候选便携版隔离 About 页：版本 1.0.3、构建提交 a7d6acd 可跳转对应 commit、关于页无标题图标、favicon/版权 wmrasw/B站按钮正常；安装器 VersionInfo=1.0.3、Setup 程序图标为 Inno 默认、向导右上角用新图标、管理器宿主/启动器为 ENCM 新图标；本机 1.0.2→1.0.3 管理器内更新验证通过（update-state 1.0.3/previous 1.0.2、current/app/注册表=1.0.3、旧 app 清理、host 1.0.3 + buildCommit a7d6acd、update/check current=latest、管理器新图标窗口正常；升级前插件目录已为空（非更新删除），未做插件保留验证）；`npm run check:release` full 通过）；Release v1.0.2 发布成功（run `49769874377`，dry-run `49769190367`，tag `v1.0.2` → `8c24497`，`update.json` 由 `ade6b90` 推回；资产与 `update.json` digest 一致；候选便携版 1.0.2 隔离验证：管理器菜单 flags 全程 `0x0`、首次加载仅 `/api/snapshot`、空闲页面 API 请求 0、禁用/启用插件由快照推送更新、刷新发出 `/api/snapshot`、页面 presence 0；安装器 VersionInfo=1.0.2；安装版 1.0.1 `update/check?refresh=1` 已见 latest=1.0.2；本机 1.0.1→1.0.2 管理器内更新验证通过（update-state 1.0.2/previous 1.0.1、current/app/注册表=1.0.2、插件与配置保留、客户端注入、安装版 smoke 16/17、管理器打开后 flags 全程 0x0）；更新简介改由 `buildUpdateNotes` 从 CHANGELOG 摘要生成并回填 1.0.2 update.json）；Release v1.0.1 发布成功（run `49748041816`，dry-run `49747390457`，tag `v1.0.1` → `e6a252f`，`update.json` 由 `2a7c937` 推回；资产与 `update.json` digest 一致；本机 1.0.0 `update/check?refresh=1` 已见 latest=1.0.1；1.0.1 安装器 VersionInfo 与便携版候选隔离启动验证通过；本机 1.0.0→1.0.1 管理器内更新验证通过）；`npm run check` 138 文件 0 失败；`npm test` 151 通过；Release v1.0.0 发布成功（run `49571273017`，tag `v1.0.0`，资产与 `update.json` digest 一致）；7 个示例包已同步到 ExtraNCM-plugins 并实测下载/安装（[examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)，不进入市场）；本机 0.14.0→1.0.0 升级验证通过（运行时 1.0.0、update current=latest、客户端注入、安装版 6 插件 smoke 16/17，hijack 0 规则非回归）；`onAllPluginsLoaded` 传 ctx、v2 兼容桥守卫、helper 权限/owner、player-takeover 开合布局真机探针通过；便携版候选隔离启动通过；干净 VM 全新安装、启动注入、插件安装/运行与卸载验收通过（2026-12-16）；官方市场插件 `spectrum-overlay 1.1.1` 市场安装、FFT/HUD、禁用/启用与卸载清理实测通过；1.0.1 全量 30 插件隔离兼容 29/30 通过（唯一失败为 `amll-ws-connector` 原生依赖，与 0.11.1 基线一致）；P0 稳定子集 7 插件 smoke 17/17 为 1.0.0 结论、1.0.1 沿用；3.1.41/FM/语音/一起听与人工功能全量矩阵未重跑（见 [STATUS](docs/STATUS.md)） |
| Open Orpheus 研究 | 2026-12-17–18 在 Open Orpheus 0.22.3 上完成外部 BetterNCM v1 兼容层 PoC：已跑通主题/播放栏/评论过滤/daily-recommend-history-30/BGEnhanced/AppleNowPlaying 歌词，并验证多插件加载 + 生命周期（4 插件同实例、unload/disable/重载恢复，见 §8.8）；也已完成可见配置宿主与启停面板（仿 Arco 样式；onConfig 按需调用、主题跟随，§8.9–8.10；禁用时自动清理 timer/listener/head 节点，§8.11；并补 requirements/loadAfter/loadBefore 稳定拓扑排序，§8.12；完成 8 插件同实例回归，§8.13；定位 cleanup 同步边界与两个旧错误（§8.14）；真实功能抽查与 PoC 收尾见 §8.15；hijack Debugger 探针被 setScriptSource 禁用阻断（§8.16）；startup pre-script + webpackJsonp hook 可插入但未证实真实工厂调用（§8.17）；改用 push accessor 拦截 runtime 赋值后 factory 包装已生效（hijackModuleProbe 1701→1856，§8.18）；应用 RNP 真 hijack 规则（module 1976，delta +29）并加载 RNP 3.0.2 共 5 插件正常（§8.19）；最简 manifest hijack 聚合（版本门 + URL 前缀，选 2 条/应用 1 条）见 §8.20；builtin: 展开已做（builtin:redux-dispatch-hook 与 builtin:lyrics-hook 各 applied=1，§8.21）；v1 四种动作 replace/regex/prepend/append 已做（全部 applied=1，§8.22）；RNP now-playing 实测通过（#rnp-view、55 行歌词；补 getSucceededHijacks，§8.23）；9 插件组合回归发现 RNP/AppleNowPlaying now-playing 点击冲突、版本门负向测试通过（§8.24）；去掉 AppleNowPlaying 后 8 插件 + RNP 恢复 55 行歌词（§8.25）；PoC 源码与证据已归档到 [docs/archive/open-orpheus-bnm-compat-2026-12/](docs/archive/open-orpheus-bnm-compat-2026-12/README.md)（§8.26）；独立产品化仓库 [ExtraNCM-OpenOrpheus](https://github.com/wmrasw/ExtraNCM-OpenOrpheus) 已建（§8.27））；不随 1.1.3 发布，见 [landscape.md](docs/framework/landscape.md) §8 |
| 完整状态 | 以 [docs/STATUS.md](docs/STATUS.md) 为唯一事实源 |

- **0.13.x 已完成**：v2 `ctx.pages` / `ctx.theme` / `ctx.layers` / `ctx.ncm` 播放状态与 seek、SSE 配置推送、`pages.mount`、owner 信号、真实示例迁移；seek 回读偏移根因修复。
- **0.14.0 已完成**：`player-content` 插槽、`AudioPlayer` 原生进度/状态同步、重载后首次播放修复、`theme-accent` 2.0 重写与纯主题播放页协调、`player-takeover` 整页背景与底栏收尾；`page` / `pickfile` 模板与社区提交文档；**官方只长期维护频谱插件 `spectrum-overlay`**，不把示例提升为官方插件。
- **1.0.0 已完成**：v2 是 v1 的扩展、框架只做便利/集成；`player-content` 精简为最小插槽（布局/原生 chrome/底栏由 `player-takeover` 2.0 自管）；v2 兼容桥守卫（高风险拦截、中等风险首次提醒）与 v2 旧版 `onConfig` 拒绝；权限保留但非沙箱；helper 权限范围与单实例独占 owner；`onAllPluginsLoaded` 传 `ctx`、`manifest_version` 校验、运行时版本与框架一致；[1.0 稳定性约定](docs/plugin/stability.md)；`player-takeover` 2.0 / `create-extrancm-plugin` 1.0；0.14 的 v2 内部实验期兼容分支与迁移垫片不保留。
- **1.1.5 已完成**：统一官方客户端与 Open Orpheus 的插件卸载（await onUninstall、keepData、依赖保护、localStorage 残留审计、同款 Modal/toast）；OO 单插件 onConfig 配置页照官方 config-page.js、删 BNM；`app.showClientPanel` 对 OO 开放 + 默认关闭「插件」排障面板；OO 窗口置顶、关闭 OO 重启提示修正；`tag v1.1.5`、Release run `50577010892`、dry-run `50576742497`、`update.json` 由 `adc8487` 推回。
- **1.1.4 已完成**：新增 Open Orpheus 管理模式（设置页「官方客户端 / Open Orpheus」全局切换；OO 复用插件/配置/市场/诊断/设置）；Orpheus 页管理兼容层插件安装/更新/卸载；OO 市场安装/本地安装/卸载/备份、旧版配置占位→打开窗口、详情与目录、设置收口；adapter alpha.6 控制通道 `restart`（app.relaunch）+ 详情/顶栏「重启客户端」；停用兼容层插件后状态刷新修复；术语与两模式诊断排版统一。`tag v1.1.4`、Release run `50492772794`、dry-run `50492368785`、`update.json` 由 `4918b68` 推回。
- **1.1.3 已完成**：loader 页面健康 watchdog 在 plugin-state / dev-change 触发的页面 reload 后未重置 `loadAt`，重字体插件同装时误判 `page root empty after load` 并自动重启；现主框架 `Page.frameNavigated` / `loader.reloadPage` 重置健康计时；3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17；补跑 3.1.41 基线 P0 7 smoke；兼容 notes 补 Leafmy 分支专属 API 边界；`tag v1.1.3`、Release run `50076620179`、`update.json` 由 `8759f37` 推回；本机 1.1.2→1.1.3 管理器内更新与安装版 smoke 17/17 通过。
- **1.1.2 已完成**：兼容上游 BetterNCM 旧冲突字段 `incompatible` → `incompatibleWith`（manifest + 市场索引合并去重）；插件源管理：4 个内置源固定不可移除并隐藏移除按钮、Leafmy 源更名 `BetterNCM-v3 插件市场（Leafmy）` 并改 `main`、人工源自动命名、添加前校验 `plugins.json`、按仓库去重并识别内置源；`tag v1.1.2`、Release run `49980174820`、`update.json` 由 `2298eff` 推回；本机 1.1.1→1.1.2 管理器内更新与实际源校验/去重验证通过。
- **1.1.1 已完成**：修复 helper 主消息窗在 Alt+Tab/窗口预览出现空白页、任务管理器归入前台 Apps（`SetVisibleCore` 永不显示 + `WS_EX_TOOLWINDOW`）；为 `ExtraNCM.exe` / `ExtraNCMManager.exe` / `extrancm-helper.exe` 补上程序集版本资源（FileVersion 1.1.1.0、ProductVersion 1.1.1）；`tag v1.1.1`、Release run `49961227082`、`update.json` 由 `ccb4add` 推回；本机 1.1.0→1.1.1 管理器内更新、安装版 helper 隐藏窗口与 exe 版本信息验证通过。
- **1.1.0 已完成**：v2 新增 `local.net` 权限与 `ctx.local.fetch`，声明后可访问本机/局域网 HTTP(S) 服务（localhost、私网 IP、`.local`/`.lan` 等）；公网目标仍走 `ctx.http.fetch` + `net.fetch`；无逐主机白名单；隔离真机 E2E 通过；同时修复安装版遗漏 `scripts/*.ps1` 导致「打开目录」Explorer 窗口总在管理器后面的 bug（`open-folder.ps1` 等待新窗口并置前，`focus-client`/`manager-window` 脚本恢复打包）；`tag v1.1.0`、Release run `49842756032`、`update.json` 由 `40f4645` 推回；本机 1.0.6→1.1.0 管理器内更新与安装版目录窗口置前验证通过。
- **1.0.6 已完成**：紧急修复 1.0.5 网络地址校验误伤 fake-IP/TUN 代理（198.18.0.0/15）：恢复放行 Clash 等代理常用解析段，`update/check`/市场/`net.fetch` 恢复；其余安全修复保留；`npm test` 192 通过、`npm run check` 146 文件；`tag v1.0.6`、Release run `49831559708`、`update.json` 由 `0a3c070` 推回；候选宿主 update/check 与本机 1.0.5→1.0.6 管理器内更新通过。
- **1.0.5 已完成**：6 路只读审计（文档、核心后端、UI/宿主、测试发布、插件 API、安全）后修复：外部链接与 DevTools 打开不再经 cmd.exe（改无 shell 启动，消除 `&` 命令注入/链接截断）；secrets 命名空间校验与 result 包络；engines 覆盖 startup_script/hijacks/client.launchArgs；net 私网 IPv6、市场依赖 slug 越界、WebView2 顶层导航 origin 限制；readBody 断连/超限错误兜底与 413；overlay owner 事务化；状态同步按 bootId + eventLoop 序号排序并加 load token；build-portable UI 重建、SourceDir 派生与 check:release 校验；release guard 与 CI 只读权限；插件文档/类型/示例/validator 口径对齐；`npm test` 191 通过、`npm run check` 146 文件、`check:links` 71 文件。详见 [STATUS](docs/STATUS.md)。 `tag v1.0.5`、Release run `49828471288`、`update.json` 由 `b130a61` 推回。
- **1.0.4 已完成**：修正 ENCM 图标显示偏小——`assets/extrancm.svg` 原 1024 画布四周有 48px 透明留白（底板 928×928，占 90.6%），Windows 不裁透明边导致 32px 图标位实际可见约 30×30、实色覆盖 73.4%；改用 `viewBox="48 48 928 928"` 裁到圆角底板边界、图形等比铺满 1024 画布，重导全部 PNG/ICO/favicon；32px 实测可见 32×32、实色覆盖约 93.8%（网易云 95.3% / B站 94.5%）；`npm test` 151 通过、`npm run check` 138 文件 0 失败；`tag v1.0.4`、Release run `49810642998`、`update.json` 由 `935407a` 推回；候选便携版隔离验证与本机 1.0.3→1.0.4 管理器内更新通过。
- **1.0.3 已完成**：关于页新增构建提交行（Actions 注入 `EXTRANCM_BUILD_COMMIT`，本地回退 git HEAD；短 hash 可跳转 GitHub commit）与开发者B站主页按钮，版权与 NOTICE 改为 wmrasw；正式 ENCM 软件图标替换占位（SVG 源 + 九尺寸 ICO；管理器宿主/窗口、便携版启动器/快捷方式、favicon、README 接入；关于页标题不显示图标；安装器仅向导右上角用新图标、Setup 程序图标为 Inno 默认）；更新简介改由 CHANGELOG 摘要生成并回填 1.0.2；`npm test` 151 通过、`npm run check` 138 文件 0 失败；`tag v1.0.3`、Release run `49805075355`、`update.json` 由 `9dc5fbc` 推回；候选便携版隔离验证与本机 1.0.2→1.0.3 管理器内更新通过。
- **1.0.2 已完成**：修复管理器打开片刻后触屏/滚轮/悬浮失效（孤立 Alt 触发 WinForms 隐藏菜单循环，点击恢复；旧构建 `GUI_INMENUMODE`/CDP 挂起，新构建全程 `0x0`、OS 输入正常）；统一管理器主状态同步（`/api/snapshot` 单一路径 + revision 去重，移除页面重复 presence 心跳）；`test/manager-focus-guard.test.mjs` / `test/manager-state-sync.test.mjs` 与隔离真机验证通过；`tag v1.0.2`、Release run `49769874377`、`update.json` 由 `ade6b90` 推回；本机 1.0.1→1.0.2 管理器内更新验证通过（current/app/注册表=1.0.2、插件保留、注入与 smoke 16/17、管理器 flags 0x0）；更新简介已改为 CHANGELOG 摘要并回填 1.0.2。
- **1.0.1 已完成**：补丁版本，框架运行时/v2 API/helper/安装器与更新逻辑未变；脚手架 `theme`/`player`/`combo` 模板现代化并发布 `create-extrancm-plugin@1.0.1`；`tag v1.0.1`、Release run `49748041816`、`update.json` 由 `2a7c937` 推回；1.0.0 兼容矩阵沿用；本机 1.0.0→1.0.1 管理器内更新验证通过（current/注册表=1.0.1、插件/配置保留、注入与 update/check 正常、安装版 smoke 16/17，hijack 0 规则非回归）。
- **1.x 维护策略**：以 [稳定性约定](docs/plugin/stability.md) 为准；不新增通用 mount/exec、native DLL、自动回滚；新增 helper 原生能力需真实插件需求与验证。
- 路线详情：[roadmap](docs/framework/roadmap.md) · 历史变更：[CHANGELOG](CHANGELOG.md) · 兼容矩阵：[COMPATIBILITY](COMPATIBILITY.md)。

### 已知限制

- 仅 Windows；仅网易云音乐 3.1.x；不支持 2.x、native DLL 插件、客户端本体修改 / 降级 / 替换。
- 安装包与便携包**未签名**；自动更新信任 GitHub 发布源，不做独立清单签名，也不提供自动回滚。
- 权限模型是透明展示 + 托管路径检查，**不是安全沙箱**；v2 兼容桥会拦截/提醒词法作用域内的部分高风险 v1 能力，但 `window.betterncm`、DOM 与页面 token 仍可绕过（v2 保留必要放权），插件是可执行本地代码，请只安装可信插件。
- `player-takeover` 2.0 要求 ExtraNCM ≥1.0.0，整页背景、原生 chrome 透明化与隐藏底栏由示例自己用 DOM/CSS 处理，直接依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper`；客户端升级改动 chrome 结构时需随示例更新，框架不再代管这些界面样式。0.14 时期的 `player-takeover-1.0.0.plugin` 与新框架不匹配，请替换为 2.0.0 示例包。
- 官方插件源保持轻量：官方长期维护的只有频谱插件 `spectrum-overlay`，后续按需优化；其他插件来自社区提交、BetterNCM 源或本地安装；`docs/plugin/examples/` 仅用于教学与验证，不自动上架。
- `config.page` 为基础 sandbox iframe + postMessage 协议，复杂交互有限；helper 与音频 FFT 为可选组件：helper 缺失时 FFT 返回 `available: false`，overlay 调用会失败；helper 悬浮窗/FFT 为全局单实例独占，`helper.overlay` 仅能调用 `overlay.*`（见 [helper.md](docs/framework/helper.md)）。
- 布局矩阵仍有未覆盖项：3.1.41 真机、一起听、语音播放页等；窗口全屏与黑胶/FM（经黑胶）已在 3.1.44 验证，当前实现与验证见 [player-takeover README](docs/plugin/examples/player-takeover/README.md)，历史记录见 [0.14](docs/compatibility/player-takeover-0.14.md) / [0.13.2](docs/compatibility/player-takeover-0.13.2.md)。
- `ctx.ncm.seek` 与原生进度条拖动/暂停中拖动/恢复播放已通过 `AudioPlayer` 事件同步；一起听、语音页的 seek 行为未覆盖。
- 不提供去广告、绕过会员 / DRM、破解类能力；核心不内置任何美化功能。

## 文档

| 想了解 | 从这里开始 |
| --- | --- |
| 项目总览 / 安装 / 运行 | 本 README |
| 当前版本与验证状态 | [docs/STATUS.md](docs/STATUS.md) · [COMPATIBILITY.md](COMPATIBILITY.md) |
| 插件开发 | [开发指南](docs/plugin/development-guide.md) · [v2 规范](docs/plugin/spec-v2.md) · [API 参考](docs/plugin/api-reference-v2.md) · [API 覆盖](docs/plugin/api-coverage.md) |
| 配置 / 权限 / 生命周期 | [config](docs/plugin/config.md) · [permissions](docs/plugin/permissions.md) · [lifecycle](docs/plugin/lifecycle.md) · [stability](docs/plugin/stability.md) |
| 示例 / 迁移 / 上架 | [examples](docs/plugin/examples/README.md) · [ExtraNCM-plugins 示例包](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) · [migration-v1-v2](docs/plugin/migration-v1-v2.md) · [publishing](docs/plugin/publishing.md) · [v2-gaps](docs/plugin/v2-gaps.md) |
| 管理器 / 市场 / 架构边界 | [manager-ui](docs/framework/manager-ui.md) · [market](docs/framework/market.md) · [boundary](docs/framework/boundary.md) · [portable](docs/framework/portable.md) · [installer](docs/framework/installer.md) |
| 回归 / 性能 / 发版 | [regression](docs/quality/regression.md) · [performance](docs/quality/performance.md) · [release](docs/framework/release.md) · [roadmap](docs/framework/roadmap.md) · [helper](docs/framework/helper.md) |
| 贡献 / 安全 / Agent | [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [AGENTS.md](AGENTS.md) · [docs/README.md](docs/README.md) |

## 贡献与安全

- 欢迎 issue 与 PR；提交需要 DCO 签署（`git commit -s`），提交前运行 `npm run check` 与 `npm test`。
- 不接受：把功能写进核心、GPL / AGPL 代码、绕过客户端校验 / DRM / 会员、为特定插件开后门。
- 安全问题请按 [SECURITY.md](SECURITY.md) 私密报告，不要在公开 issue 披露。
- 本项目受 BetterNCM 启发，但为独立 clean-room 实现：不包含 BetterNCM / chromatic 源码，与网易、BetterNCM / chromatic 作者无隶属或合作关系；BetterNCM v1 兼容仅指插件接口兼容。
- 许可：代码 [Apache-2.0](LICENSE)，文档与文档图片 [CC BY 4.0](LICENSE-DOCS)，示例代码 Apache-2.0。

<div align="center">

**ExtraNCM** · 让网易云音乐插件像浏览器扩展一样可安装、可禁用、可卸载。

[下载](https://github.com/wmrasw/ExtraNCM/releases/latest) · [插件仓库](https://github.com/wmrasw/ExtraNCM-plugins) · [文档](docs/README.md) · [Issues](https://github.com/wmrasw/ExtraNCM/issues)

</div>
