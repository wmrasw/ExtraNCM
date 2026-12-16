# AGENTS.md

> 面向 AI coding agent 的项目操作手册。人类入口：[README](README.md)；文档索引：[docs/README.md](docs/README.md)。
> 优先级：用户当前指令 > 离被改文件最近的 AGENTS.md > 本文件 > 通用约定。冲突时停下来问，不要自行选择。

## 1. 项目定位

- Windows-only 的网易云音乐 **3.1.x** 插件宿主 / 注入器 / 管理器；完整验证基线 **3.1.41.205564**，当前目标 **3.1.44.205670**。
- 核心只提供加载器、管理器、插件 API 和 UI 基座；主题、歌词、播放页、工具等功能一律是 `.plugin`。
- 不修改客户端 exe/dll/资源文件，不绕过签名/DRM/会员限制，不支持 native DLL 插件，不支持 2.x。
- 定位与边界：[docs/framework/boundary.md](docs/framework/boundary.md)；支持策略：[docs/compatibility/policy.md](docs/compatibility/policy.md)。

## 2. 环境与启动

- Windows 10/11；Node.js >= 20（CI 使用 22/24）。
- 安装依赖：`npm ci`。
- 发版/安装器构建需 Inno Setup 6；`npm run build:installer` 会联网下载 WebView2 Bootstrapper fallback 到 `dist/webview2/`。
- 客户端调试启动：`powershell -File poc/restart-debug.ps1`（CDP 9223），然后 `npm start`。
- host 单实例；端口/token 从 `runtime/runtime.json` 读取，禁止硬编码或提交。
- **安装器手工验证注意**：把安装包**复制到桌面**后再运行（正常资源管理器/桌面方式）。不要从仓库 `runtime/` / `dist/` 路径或自动化终端直接启动 Setup——在当前工具环境会因权限报“无法创建临时目录 / 拒绝访问 unins000.exe”。管理器内更新流程（宿主拉起 Setup）不受此限制；不要在终端里反复重试直接 Setup。
- C# 构建使用 .NET Framework 自带 `csc.exe`，**不需要 dotnet SDK**：
  - `npm run build:helper`
  - `npm run build:manager-host`
  - 首次构建会从 NuGet 下载依赖到 `.cache/`。

## 3. 命令

| 目的 | 命令 |
|---|---|
| 构建 runtime + UI | `npm run build` |
| 构建便携版 | `npm run build:portable` |
| 构建 Windows 安装器 | `npm run build:installer`（Inno Setup 6） |
| UI 开发 | `npm run dev:ui` |
| 语法检查（不是 lint） | `npm run check` |
| 单测（pretest 会先构建） | `npm test` |
| 单测单跑 | `node --test test/plugin-slots.test.mjs` |
| 打包插件 | `npm run pack:plugin -- <dir>` |
| 创建插件 | `npm run create:plugin -- --slug <slug> --template <template>`（extension/theme/player/combo/page/pickfile/library） |
| 冒烟（需客户端已运行并注入） | `npm run smoke` |
| 隔离兼容测试 | `npm run compat:isolated -- --plugins a,b` |
| 文档链接检查 | `npm run check:links` |
| 发布事实源检查（发布前） | `npm run check:release:source`（`-- --expect-version x.y.z`） |
| 发布清单检查（发布后） | `npm run check:release` |
| 长跑 | `npm run soak` |

注意：`npm test` 会先执行 `npm run build`；`npm run check` 只做 `node --check` 语法扫描，不是 lint。仓库没有 ESLint/Prettier，只有 `.editorconfig`。

## 4. 完成标准

- 纯逻辑改动：`npm run check` + `npm test`。
- 改 host / loader / runtime / manager / helper：按 [docs/quality/regression.md](docs/quality/regression.md) 阶梯验证；必要时真机 `npm run smoke`。
- 改注入 / hijack / 客户端交互：必须真机 smoke 或补兼容记录。
- 改 UI：没有 UI 单测框架，至少 `npm run build:ui` + 管理器冒烟。
- 改安装器/启动器/便携版：至少 `npm run build:portable`、`npm run build:installer`，并在干净环境验证安装/卸载、快捷方式、WebView2 和退出生命周期；发版流程见 [docs/framework/release.md](docs/framework/release.md)。
- 改插件契约 / 权限 / 槽位：同步 `docs/plugin/spec-v2.md`、`docs/plugin/api-coverage.md`、`CHANGELOG.md`，并补测试。
- 文档改动：`npm run check:links`。

## 5. 仓库地图

- `src/host/`：本地 HTTP API、插件扫描/校验、市场、配置、权限、密钥、文件；
- `src/loader/`：CDP 连接、注入、hijack、多 target、重连；
- `src/page/runtime/`：页面内运行时（构建成 `build/runtime.js`）；
- `src/client/`：客户端路径探测/启动；
- `ui/`：Vite + React 管理器 UI（产物 `ui/dist/`）；
- `manager-host/`：WebView2 WinForms 管理器宿主；
- `helper/`：可选 C# 伴生助手；
- `packages/create-extrancm-plugin/`：独立脚手架包；
- `types/`：v2 插件类型声明；
- `data/`：内置客户端矩阵 / hijack 规则；
- `docs/`：文档（见 `docs/README.md`）；
- `scripts/`、`test/`、`poc/`。

禁止手改或提交生成物：`build/`、`ui/dist/`、`helper/bin/`、`helper/lib/`、`helper/obj/`、`.cache/`、`runtime/`、`recon/`。

## 6. 不变量与红线

- **host 单事件循环**：热路径禁止 `execFileSync` / `spawnSync` / 同步 PowerShell / 同步 `tasklist`；客户端状态用异步 `execFile` + 缓存。事件循环 p99/max 持续 >100ms 视为异常。
- **页面主线程**：禁止无界/递归对象图遍历；扫描必须非递归 + key 上限 + 时间预算。`findApiFunction` 预算约 40ms / 2500 次。
- **数据目录三层**：仓库 `data/` 是内置规则；`%LOCALAPPDATA%\ExtraNCM` 是真实用户数据；`runtime/` 是本机运行态（含 token）。测试必须用 `LOCALAPPDATA` 覆盖或 `--plugins-dir/--plugins-dev-dir`，禁止动真实用户数据。
- **client 进程**：不要随意 `taskkill cloudmusic`、不要改客户端安装目录；收尾用 `npm run stop`。
- **插件是不可信代码且无强沙箱**：manifest/权限/槽位是主要约束面；不要新增绕过签名/DRM 的能力。
- **v2 契约**：manifest_version 2、严格 semver、`injects.Main`、权限最小声明、`ctx.dispose` 清理定时器/监听器/DOM/流；theme 槽位互斥、player 槽位互斥，combo 同时占用两者并与任一占用者冲突（theme 与 player 分开安装可共存）；v2 兼容承诺见 [stability.md](docs/plugin/stability.md)。
- **v1 是信任模式**：不得为了修某个 v1 插件静默改核心语义；优先数据化适配并记录到兼容矩阵。

## 7. 代码与提交

- 纯 ESM `.mjs`；UTF-8/LF；遵循 `.editorconfig`。
- Conventional Commits；一个 PR 做一件事。
- 每个 commit 必须 DCO 签署：`git commit -s`。
- 代码 Apache-2.0；文档/图片 CC BY 4.0。
- Clean-room：禁止复制 BetterNCM / 前项目源码或文档原文，禁止 GPL/AGPL 代码。
- 不提交 token、密钥、运行日志或用户数据。

## 8. 文档事实源

- 当前状态唯一事实源：[docs/STATUS.md](docs/STATUS.md)。
- API 能力：[docs/plugin/api-coverage.md](docs/plugin/api-coverage.md)；稳定性约定：[docs/plugin/stability.md](docs/plugin/stability.md)。
- v2 规范与实现状态：[docs/plugin/spec-v2.md](docs/plugin/spec-v2.md)。
- 兼容矩阵：[COMPATIBILITY.md](COMPATIBILITY.md)。
- 回归 / 性能 / 事故：[docs/quality/regression.md](docs/quality/regression.md)、[docs/quality/performance.md](docs/quality/performance.md)、[docs/quality/incidents.md](docs/quality/incidents.md)。
- `docs/archive/`、`docs/PROGRESS.md`、带日期兼容记录是历史快照，不作为当前实现依据。

## 9. 停下来确认（NEEDS_DECISION）

遇到以下情况先问用户，不要自行决定：

- 客户端版本/兼容基线变化，或要改 hijack / boot mask / 注入恢复逻辑；
- 改插件契约、权限模型、核心 vs 插件边界；
- 新增运行时依赖、后台进程、数据目录布局或默认行为；
- 需要动用户真实客户端安装、注册表或真实 `%LOCALAPPDATA%\ExtraNCM`；
- 发布、市场源、安全相关改动。
