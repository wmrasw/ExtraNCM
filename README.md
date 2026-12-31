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

[下载最新版](https://github.com/wmrasw/ExtraNCM/releases/latest) · [安装](#安装) · [插件开发](#给插件开发者) · [文档索引](docs/README.md) · [更新日志](CHANGELOG.md)

</div>

> [!IMPORTANT]
> ExtraNCM 只支持 **Windows 10 / 11 + 网易云音乐 3.1.x**。它通过 CDP 在客户端页面内注入运行时，**不修改客户端 exe / dll / 资源文件**，不绕过会员、DRM 或客户端校验；核心不内置美化、歌词、播放页等功能，全部由标准 `.plugin` 提供。
> 当前最新发布 **1.2.1**（2026-12-31；修复 Open Orpheus 兼容层在线「检查更新」请求 GitHub Releases API 未带 `User-Agent` 导致 HTTP 403：请求补 `User-Agent`/`Accept`、403 附带 GitHub 返回信息与二次限流提示；在线检查更新可正常获取 0.2.5 并在线升级；客户端兼容目标不变）；Open Orpheus 兼容层 [adapter **0.2.5**](https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.2.5) 已发布（0.2.0 为首个非预发布版，0.2.5 为 v2 音频、基线 1.1.45；0.2.4 为 overlay 多 owner 对齐、基线 1.1.44），经主管理器的 Open Orpheus 模式安装 / 更新。安装包尚未代码签名。

## 界面预览

| 插件管理 | 插件详情 |
| :---: | :---: |
| ![插件管理](docs/assets/screenshots/manager-plugins.png) | ![插件详情](docs/assets/screenshots/manager-plugin-detail.png) |
| **插件市场** | **配置中心** |
| ![市场](docs/assets/screenshots/manager-market.png) | ![配置](docs/assets/screenshots/manager-config.png) |
| **标题栏菜单** | **关于弹窗** |
| ![标题栏菜单](docs/assets/screenshots/manager-titlebar-menu.png) | ![关于弹窗](docs/assets/screenshots/manager-about.png) |

> 截图来自 **1.1.38** 验证环境（Windows 11，150% DPI）；插件为[示例](docs/plugin/examples/README.md)，不代表内置功能。

## 这是什么

ExtraNCM 是面向网易云音乐 3.1.x 的插件框架，定位类似 BetterNCM：核心只提供**加载器、管理器与插件 API**，主题、播放页、歌词、工具等全部由独立 `.plugin` 提供，可禁用、可卸载。

- **用户**：像安装浏览器扩展一样管理插件；不改客户端文件，出问题可禁用插件或开启安全模式。
- **插件开发者**：v2 契约（API 2.0）、TypeScript 类型、7 个脚手架模板、真实示例与发布文档。
- **贡献者**：纯 ESM、`node:test`、CI、兼容矩阵与发布门禁。

ExtraNCM 是独立的 clean-room 实现，不是 BetterNCM 的官方分支或续作，不包含 BetterNCM / chromatic 源码，与其作者无隶属或合作关系；BetterNCM 兼容仅指插件接口兼容。不适合想修改客户端本体、绕过会员 / DRM、加载 native DLL 插件或仍在使用 2.x 的用户。详见[边界定义](docs/framework/boundary.md)与[兼容性策略](docs/compatibility/policy.md)。

## 给用户

### 安装

从 [Releases](https://github.com/wmrasw/ExtraNCM/releases/latest) 下载：

| 方式 | 适合 | 步骤 |
| --- | --- | --- |
| **安装版（推荐）** | 大多数用户 | 下载 `ExtraNCM-Setup-x.y.z.exe` → 运行（无需管理员）→ 选择宿主（官方客户端 / Open Orpheus）→ 官方客户端模式下自动检测或选择 `cloudmusic.exe` → 从对应入口启动 |
| **便携版** | 免安装 / 便携 | 下载 `ExtraNCM-x.y.z-win-x64.zip` → 解压 → 运行 `ExtraNCM.exe` → 首次启动选择宿主并配置 `cloudmusic.exe` |

- **系统要求**：Windows 10 / 11；网易云音乐 3.1.x（完整验证基线 3.1.41.205564，当前目标 3.1.46.205697）。便携版需要系统已有 WebView2 Runtime，安装版会自动处理。
- **安装位置**：per-user 安装到 `%LOCALAPPDATA%\Programs\ExtraNCM`，无需管理员权限；官方客户端模式创建“网易云音乐（ExtraNCM）”快捷方式，Open Orpheus 模式只保留“ExtraNCM 管理器”；两种模式都不改公共桌面原快捷方式。
- **下载提示**：安装包未签名，SmartScreen 可能提示“未知发布者”；请只从本仓库 Releases 下载，并核对 `SHA256SUMS.txt` 或 `update.json` 中的 SHA256。
- 更多：[安装器](docs/framework/installer.md) · [便携版](docs/framework/portable.md)。

### 5 分钟上手

1. **启动**：运行安装版快捷方式或便携版 `ExtraNCM.exe`。官方客户端模式会启动 host 并启动 / 注入网易云；Open Orpheus 模式只打开管理器，由 OO 自己的入口启动 OO。
2. **打开管理器**：客户端内按 `Ctrl+Alt+Shift+M`（可在设置修改），或使用桌面“ExtraNCM 管理器”快捷方式。标题栏「…」→「收件箱」可查看维护者公告；有未读「重要」公告时管理器打开后直接弹出该条公告，其余未读只在右上角提示「有 N 条新公告」（查看公告 / 忽略）。
3. **安装插件**：在「插件」页“安装本地插件”，或在「市场」页浏览权限与兼容性后安装。官方源为 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)（当前只收录 `spectrum-overlay`）；示例包见 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)，不进入市场索引。
4. **启用与配置**：插件可随时启用 / 禁用；有配置的插件出现在「配置」页。主题与播放页是独占槽位，冲突时管理器会提示。
5. **更新与卸载**：在「关于」页检查更新；ExtraNCM 可按普通 Windows 应用卸载。

> 客户端内默认**不显示**悬浮面板，也不修改客户端界面；旧版排查面板可在 设置 → 开发者选项 开启。

### 数据与排障

用户数据在 `%LOCALAPPDATA%\ExtraNCM\`（`plugins\`、`plugins_dev\`、`plugin-data\`、`config.json`、`logs\` 等）。退出 ExtraNCM 后删除该目录与安装目录即可彻底清理；详见[便携版目录说明](docs/framework/portable.md)。

| 现象 | 先做什么 |
| --- | --- |
| 没注入 / 启动遮罩不出现 | 退出所有 ExtraNCM 进程后重启；查看诊断页的注入 / Hijack 状态 |
| 管理器打不开 | 确认已安装 WebView2 Runtime；源码运行先执行 `npm run build:manager-host` |
| 插件不加载 / 白屏 | 重载客户端页面，查看诊断页的插件错误；必要时开“安全模式”逐个排除 |
| 主题 / 播放页无法启用 | 槽位互斥：先禁用或卸载占用槽位的插件 |
| 更新失败 | 重新运行新版安装包或手动替换便携目录；不提供自动回滚 |
| 公告不显示或刷新失败 | 检查能否访问 raw.githubusercontent.com；失败时会保留上次缓存；详见[只读公告](docs/framework/announcements.md) |

更多见[兼容性策略](docs/compatibility/policy.md)与[管理器 UI](docs/framework/manager-ui.md)。

## 给插件开发者

~~~bash
npx --yes create-extrancm-plugin@1.0.1 my-plugin --template page
cd my-plugin
npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack .
~~~

模板：`extension` / `theme` / `player` / `combo` / `page` / `pickfile` / `library`。仓库内也可用 `npm run create:plugin -- --slug my-plugin --template page` 与 `npm run pack:plugin -- <dir>`，见 [create-extrancm-plugin](packages/create-extrancm-plugin/README.md)。

从[开发指南](docs/plugin/development-guide.md)开始；契约见 [v2 规范](docs/plugin/spec-v2.md)，API 见 [API 参考](docs/plugin/api-reference-v2.md) 与 [API 覆盖](docs/plugin/api-coverage.md)，配置 / 权限 / 生命周期见 [config](docs/plugin/config.md) / [permissions](docs/plugin/permissions.md) / [lifecycle](docs/plugin/lifecycle.md)。示例与上架见[示例目录](docs/plugin/examples/README.md)、[v1 → v2 迁移](docs/plugin/migration-v1-v2.md)与[publishing](docs/plugin/publishing.md)。

v2 是 v1 的扩展：`betterncm.ncm`、`services`、只读 `app` 信息、`dom` 等 v1 能力仍可用，但不能只改 `manifest_version` 就继承高风险 v1 能力（如 `app.exec`、任意路径 `fs`）；权限是声明与托管路径检查，**不是安全沙箱**。详见 [v2 兼容守卫](docs/plugin/v2-compat-guard.md)与[边界定义](docs/framework/boundary.md)。

## 从源码运行

环境：Windows 10 / 11、Node.js >= 20（CI 使用 22 / 24）、网易云音乐 3.1.x、WebView2 Runtime；首次构建管理器宿主需要 .NET Framework 自带的 `csc.exe`。

~~~bash
npm ci
npm run build               # 页面运行时 + 管理 UI
npm run build:manager-host  # 首次：下载 WebView2 SDK 并编译管理器宿主
npm start                   # 启动 host；客户端未运行则注入启动，已运行则附加
npm run manager             # 只启动 / 复用 host 并打开管理器
npm run stop                # 停止 host 并清理单例锁
~~~

常用检查：`npm run check`、`npm test`、`npm run smoke`（需客户端已注入）、`npm run compat:isolated -- --plugins a,b`。完整开发与发布流程见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。

## 项目状态

| 项 | 当前值 |
| --- | --- |
| 最新发布 | **1.2.1**（2026-12-31） |
| 客户端 | 3.1.x；完整验证基线 3.1.41.205564，当前目标 3.1.46.205697 |
| 插件 API | v2 API 2.0（v1 BetterNCM 兼容） |
| Open Orpheus adapter | [**0.2.5**](https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.2.5)（2026-12-31 v2 音频 `openFFT`/`openStream`、`audio.stream`、v2 基线 1.1.45；需 ExtraNCM 1.1.45+）；0.2.4 overlay 多 owner 对齐、1.1.44 |
| 当前验证 | main **390 pass** / adapter 0.2.5 **124 pass**（0.2.4 113 pass）；1.2.1 兼容层在线检查更新修复（GitHub API 补 `User-Agent`/`Accept`、403 附带 GitHub message/二次限流提示）单测、真实 GitHub API（返回 v0.2.5）与本机管理器 host 复现验证通过；1.2.0 Open Orpheus 插件离线可见性/卸载文案/重载提示/兼容性预检（`audio.fft`/`audio.stream` 需 0.2.5+）单测与真实 profile snapshot 验证通过；3.1.46.205697 基线 smoke **16 pass / 1 skip**、隔离 P0 **10/10**；v1 `app.exec` `BETTERNCM_PROFILE` 默认环境复测通过；1.1.45 helper 音频升级（helper 0.6.0 / openFFT 增量 / openStream PCM / `audio.stream`）helper 直连、host service 联调、host server+SSE+真实 helper 端到端、start/stop 压力与单测通过；OO 0.2.5 v2 音频（`openFFT`/`openStream`、只取 OO 的 netease honeypot + 系统 loopback）OO 0.22.4 隔离真机（外部 440Hz 隔离/多订阅/source 冲突/禁用清理）与 124 pass 通过；OO adapter 0.2.4 overlay 多 owner pack/真机、0.2.3 插件卡图标、0.2.2 v1 bridge/子进程环境修复验证通过；helper overlay 多 owner、FFT 多订阅共享采集与网易云进程树 loopback（不可用时回退系统输出）验证通过（合成音频隔离/回退 + 真机真实播放/暂停静音/外部 440Hz 排除/多插件 overlay 与 FFT/禁用重载/helper 崩溃恢复）；DNS rebinding 固定地址修复（公网 HTTPS / local.net）通过；1.1.43 插件嵌套 ZIP 外部程序检测（v1 标记 / v2 拒绝，市场与 OO 插件页同步）通过；1.1.42 侧栏修复与 1.1.41 收件箱/只读公告隔离 host 与真实管理器 WebView2 验证通过；1.1.40 发行包瘦身与 `%SystemDrive%` 修复通过；1.1.38 管理器/启动器/UI 验收通过 |

当前状态：[docs/STATUS.md](docs/STATUS.md)。逐版变化见 [CHANGELOG.md](CHANGELOG.md)，插件兼容见 [COMPATIBILITY.md](COMPATIBILITY.md)。

**已知限制**：仅 Windows 10 / 11 + 网易云音乐 3.1.x，不支持 2.x、native DLL 插件及修改客户端本体；安装包与便携包未签名，自动更新信任 GitHub 发布源、无独立清单签名且不提供自动回滚；权限模型不是安全沙箱，v2 兼容桥只覆盖词法范围内的部分高风险入口，只安装可信插件；helper（FFT / overlay）为可选组件；官方市场仅收录 `spectrum-overlay`，其余来自社区、第三方源或本地安装。

## 快速链接

- 使用：[安装器](docs/framework/installer.md) · [便携版](docs/framework/portable.md) · [管理器 UI](docs/framework/manager-ui.md) · [只读公告](docs/framework/announcements.md) · [helper](docs/framework/helper.md)
- 开发：[开发指南](docs/plugin/development-guide.md) · [v2 规范](docs/plugin/spec-v2.md) · [API 参考](docs/plugin/api-reference-v2.md) · [示例](docs/plugin/examples/README.md) · [v1 → v2 迁移](docs/plugin/migration-v1-v2.md) · [打包与上架](docs/plugin/publishing.md)
- 参考：[当前状态](docs/STATUS.md) · [兼容矩阵](COMPATIBILITY.md) · [兼容策略](docs/compatibility/policy.md) · [边界](docs/framework/boundary.md) · [稳定性约定](docs/plugin/stability.md) · [更新日志](CHANGELOG.md) · [全部文档](docs/README.md)

## 贡献与安全

欢迎适配规则、插件兼容、测试夹具与文档贡献；先读 [CONTRIBUTING.md](CONTRIBUTING.md)。不接受把功能写进核心、GPL / AGPL 代码或绕过客户端校验 / DRM / 会员。提交需 DCO 签署（`git commit -s`）；安全问题按 [SECURITY.md](SECURITY.md) 私密报告，不要在公开 issue 披露。

代码以 [Apache-2.0](LICENSE) 许可，文档与图片以 [CC BY 4.0](LICENSE-DOCS) 许可，示例代码同为 Apache-2.0；第三方声明见 [NOTICE](NOTICE) 与 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

<div align="center">

**ExtraNCM** · 让网易云音乐插件像浏览器扩展一样可安装、可禁用、可卸载。

[下载](https://github.com/wmrasw/ExtraNCM/releases/latest) · [插件仓库](https://github.com/wmrasw/ExtraNCM-plugins) · [文档](docs/README.md) · [Issues](https://github.com/wmrasw/ExtraNCM/issues)

</div>
