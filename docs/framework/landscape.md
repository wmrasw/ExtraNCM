# 同类项目观察：Open Orpheus

> 调研日期：2026-12-08；仓库：https://github.com/YUCLing/open-orpheus（MIT，391★，活跃）。
> 仅做行为/架构观察，不复制代码。
> 说明：对 Open Orpheus 的观察停留在 2026-12-08 调研时点；“本项目”列已按 2026-12-15 / 1.0 事实更新（当前版本 1.0.0；发布状态以 [STATUS.md](../STATUS.md) 为准）。

## 1. 它是什么

**不是注入器，而是 Orpheus 浏览器宿主的跨平台重实现**：Electron 应用（Linux/macOS/Windows），
运行官方网页资源（首次启动从网易 CDN 下载 package/resource），本质上是一个新的客户端外壳。
不包含/不分发网易资产，明确声明互操作性目的、不绕过 DRM/广告/会员。

## 2. 它的插件系统（实验性）

- 插件包：目录或 `.asar`，根目录 `metadata.json`（id/name/version/realms/configuration）；
- 三个 realm：
  - `main`（Electron 主进程，ESM，Node 全权限）；
  - `preload`（宿主 preload，CJS，仅 electron）；
  - `plugin-manager`（插件管理窗口 preload，CJS）；
- 生命周期：每个 realm `activate(runtime)`，可选 `deactivate()`；超时标记无响应；启用/禁用串行化；失败不自动重试；
- 跨插件：`runtime.plugins.load(id)` / `whenActive(id)`，就绪环检测；
- 配置界面：`metadata.json` 的 `configuration`，导出 `mount(root, context)`，可返回清理函数；
- 资源：`assets://plugins/<id>/...`，限制目录穿越；
- 插件管理 UI：启用/禁用、状态/失败阶段、重试；插件目录启动时扫描；无安装器/市场；
- 内置插件：Discord Rich Presence、更新拦截（update-blocker）、示例插件；
- 无签名/权限声明/完整性校验；插件是受信任本地代码，不沙箱；
- 明确标注 API 不稳定，版本间可能破坏性变更。

**与 BetterNCM 不兼容**：没有 `.plugin` zip/manifest v1、没有 `betterncm` API、没有旧插件迁移路径；
它是宿主级插件（可以直接拿到 Electron/Node 能力），不是页面注入插件。

## 3. 成熟度信号

- 插件系统 10 个 spec、约 2678 行测试；文档中英双语；CI/release/Flathub/Copr 分发；
- 版本 0.22.0（2026-12），跟随官方客户端 3.1.44；
- 插件系统仍标注实验性，且没有市场、权限、签名。

## 4. 与本项目的关系

| 维度 | Open Orpheus | 本项目（1.0 起 / 2026-12-15 更新） |
|---|---|---|
| 定位 | 跨平台新宿主（Electron） | 官方 Windows 客户端注入框架（当前版本 1.0.0；不改客户端文件） |
| 插件格式 | metadata.json + 3 realm | BetterNCM `.plugin`（manifest v1）+ v2 manifest（v2 是 v1 的扩展，不是新宿主/新上下文） |
| 旧插件兼容 | 无 | v1 兼容 BetterNCM（30 个插件兼容矩阵；6 个 native 插件按策略永久不支持） |
| 管理/市场 | 插件管理 UI，无市场 | 独立 WebView2 管理器 + 插件源（官方源 / 社区自建源）；官方只长期维护 `spectrum-overlay`，示例仅教学与验证 |
| 权限 | 无（受信任代码） | v1 信任模式（权限仅提示）；v2 声明即申请 + 安装/更新确认 + 托管路径检查 + 词法兼容桥守卫；**不是沙箱**，直接 `window.*`/DOM 仍可绕过 |
| v2 边界 | 无对应分层（宿主级 Node 全权限） | v2 是 v1 的扩展：框架只做便利、集成与长期兼容；布局/原生 chrome/产品策略由插件用 DOM/CSS 自管；不提供通用 mount / 任意 `exec` |
| 跨平台 | Linux/macOS/Windows | Windows（当前） |
| 发布 | 有 releases/包管理 | 0.14.0 已发布；当前版本 1.0.0（2026-12-15；便携版 + per-user 安装器，均未签名；发布记录见 [STATUS.md](../STATUS.md)） |

结论：**互补而非竞争**——它适合 Linux/macOS 或想要新宿主的用户；我们适合官方 Windows 客户端 + BetterNCM 存量插件生态。

## 5. 值得借鉴（行为层，不抄代码）

1. realm 划分（main/preload/renderer）对“哪些能力给哪类代码”的清晰边界；我们已明确 v2 是 v1 的扩展、保持页面同上下文、不做沙箱（见 [boundary.md](./boundary.md) §8），realm 划分仅作能力边界对照；
2. 激活/清理语义：串行化、超时无响应、失败不自动重试、显式 `deactivate()` 幂等；我们已有 hot unload/cleanup、加载状态与诊断，可继续对照其超时/失败阶段展示；
3. 跨插件依赖 `load/whenActive` 与环检测；我们已有 requirements 加载顺序与 `ctx.library`/`ctx.libraries` 导出契约，可继续对照其就绪环检测；
4. 配置页 `mount(root, context)` + 清理函数、assets:// 协议；我们的 v2 已有 `config.page` 沙箱 iframe + postMessage 与 `ctx.fs.pickFile`，不提供通用 `mountFile`/`mountDir`，v1 `onConfig` 仅作兼容保留；
5. 插件目录扫描/重复 id/内置优先级/失败阶段展示；管理器已有插件扫描、无效插件、加载错误与 Hijack 状态展示，可继续对齐失败阶段诊断。

## 6. 不建议跟进的部分

- 不迁移到 Electron 重实现（代价大、与现有注入框架路线冲突）；
- 不复制其插件 API（面向 Electron 主进程，与页面注入模型不同）；
- 不引入其“无权限/无校验”模型：v1 为信任模式；v2 为声明即申请 + 安装/更新确认 + 托管路径检查 + 兼容桥守卫（仍不是沙箱）；市场安装有来源/哈希/依赖/权限确认与原生依赖阻断。
