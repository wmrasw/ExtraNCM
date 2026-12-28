# 文档索引

> ExtraNCM（网易云音乐 3.1.x 插件框架 / 注入器 / 管理器）文档入口。
> 当前状态以 [STATUS.md](STATUS.md) 为准；文档授权 CC BY 4.0（[LICENSE-DOCS](../LICENSE-DOCS)）。

## 先看什么

| 需求 | 文档 |
|---|---|
| 项目总览 / 安装 / 运行 | [README](../README.md) |
| 当前版本与验证状态 | [STATUS.md](STATUS.md) |
| 版本变更 | [CHANGELOG](../CHANGELOG.md) |
| 发版与升级 | [framework/release.md](framework/release.md) |
| 伴生 helper | [framework/helper.md](framework/helper.md) |
| 贡献与 DCO | [CONTRIBUTING](../CONTRIBUTING.md) |
| 安全上报 | [SECURITY](../SECURITY.md) |
| 兼容矩阵 | [COMPATIBILITY](../COMPATIBILITY.md) |
| 官方插件仓库 / 市场源 / 示例包 | [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) · [市场源](https://wmrasw.github.io/ExtraNCM-plugins/) · [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) |

## 目录

```text
docs/
  STATUS.md                 当前状态唯一事实源
  PROGRESS.md               历史进度快照（当前状态看 STATUS.md）
  README.md                 本索引
  plugin/                   插件规范、API、开发与上架
  framework/                架构、边界、运行时、管理器/市场
  quality/                  回归、性能、soak、事故
  compatibility/            兼容策略、基线、逐插件原因、快照
  archive/                  历史快照（不作当前依据）
```

## 插件开发

| 文档 | 内容 |
|---|---|
| [plugin/development-guide.md](plugin/development-guide.md) | 从脚手架到开发/调试/打包 |
| [plugin/spec-v2.md](plugin/spec-v2.md) | v2 规范（当前主线） |
| [plugin/spec-v1.md](plugin/spec-v1.md) | v1 BetterNCM 兼容规范 |
| [plugin/api-reference-v2.md](plugin/api-reference-v2.md) | v2 `ctx` API 参考 |
| [plugin/overlay-window-proposal.md](plugin/overlay-window-proposal.md) | 自定义页面 overlay 窗口提案（未实现草案，main/OO 共用契约） |
| [plugin/stability.md](plugin/stability.md) | 1.0 稳定性分级与兼容承诺 |
| [plugin/api-coverage.md](plugin/api-coverage.md) | BetterNCM API 覆盖状态 |
| [plugin/config.md](plugin/config.md) | schema / config.page 配置 |
| [plugin/permissions.md](plugin/permissions.md) | 权限模型 |
| [plugin/v2-compat-guard.md](plugin/v2-compat-guard.md) | v2 对 v1 兼容桥的 allow/block/warn 守卫 |
| [plugin/lifecycle.md](plugin/lifecycle.md) | 生命周期与清理 |
| [plugin/v2-gaps.md](plugin/v2-gaps.md) | 真实示例暴露的 v2 能力缺口与修复建议 |
| [plugin/categories.md](plugin/categories.md) | 主题/播放页槽位、library |
| [plugin/migration-v1-v2.md](plugin/migration-v1-v2.md) | v1 → v2 迁移 |
| [plugin/publishing.md](plugin/publishing.md) | 打包与市场/示例上架 |
| [plugin/examples/](plugin/examples/) | 框架仓库内插件示例 |
| [plugin/examples/v2-capabilities.md](plugin/examples/v2-capabilities.md) | v2 能力示例片段 |

## 架构与运行时

| 文档 | 内容 |
|---|---|
| [framework/boundary.md](framework/boundary.md) | 核心 vs 插件边界 |
| [framework/helper.md](framework/helper.md) | 伴生 helper：能力、协议、权限范围与单实例归属 |
| [framework/hijacks.md](framework/hijacks.md) | hijack 规则与 startup_script |
| [framework/playback-state.md](framework/playback-state.md) | 播放状态历史调研（当前实现见 API 参考） |
| [framework/lyrics-api.md](framework/lyrics-api.md) | 歌词 API |
| [framework/host-services.md](framework/host-services.md) | helper / 桌面服务规划 |
| [framework/services-probe.md](framework/services-probe.md) | 客户端托管服务探测 |
| [framework/system-integrations.md](framework/system-integrations.md) | 系统集成接口层级 |
| [framework/market.md](framework/market.md) | 市场索引、安装/回滚 |
| [framework/manager-ui.md](framework/manager-ui.md) | 管理器 UI |
| [framework/portable.md](framework/portable.md) | 便携版发行包 / 启动器 / 手动升级 |
| [framework/installer.md](framework/installer.md) | per-user 安装器 / 独立快捷方式 / WebView2 / 卸载 |
| [framework/roadmap.md](framework/roadmap.md) | 0.10.1–1.0.x 路线、验收与当前 1.0 状态 |
| [framework/release.md](framework/release.md) | 版本、构建产物、发版检查、升级策略 |
| [framework/folder-open.md](framework/folder-open.md) | 打开目录调用链 |
| [framework/native-plugins.md](framework/native-plugins.md) | native DLL 插件限制 |
| [framework/host-portability.md](framework/host-portability.md) | Open Orpheus 可移植性（含 2026-12-18 PoC 状态） |
| [framework/open-orpheus-host.md](framework/open-orpheus-host.md) | 主管理器 Open Orpheus 管理模式（全局模式切换 + 复用原插件页，2026-12-19） |
| [framework/landscape.md](framework/landscape.md) | 同类项目观察（含 Open Orpheus 兼容层 PoC） |

## 质量与兼容

| 文档 | 内容 |
|---|---|
| [compatibility/matrix-0.8.0.md](compatibility/matrix-0.8.0.md) | 0.8.0 × 3.1.44 兼容复测清单 |
| [compatibility/isolated-0.11.1.md](compatibility/isolated-0.11.1.md) | 0.11.1 × 3.1.44 全量自动隔离报告（29/30） |
| [compatibility/isolated-1.0.0.md](compatibility/isolated-1.0.0.md) | 1.0.0 × 3.1.44 P0 10 插件隔离兼容复测（10/10） |
| [compatibility/isolated-1.0.1.md](compatibility/isolated-1.0.1.md) | 1.0.1 × 3.1.44 全量 30 插件隔离兼容复测（29/30） |
| [compatibility/manual-sampling-0.11.1.md](compatibility/manual-sampling-0.11.1.md) | 0.11.1 人工功能抽样记录（5 通过） |
| [compatibility/open-orpheus-alpha-9.md](compatibility/open-orpheus-alpha-9.md) | Open Orpheus 兼容层兼容性记录（第 1–27 轮；9 插件正式摘要见 COMPATIBILITY.md；ExtraNCM 1.1.13 + adapter 0.1.0-alpha.15） |
| [config-schema-ux-evidence.md](config-schema-ux-evidence.md) | v2 config.schema 表单 UX（description/校验/dirty/离页三选一、date/file/slider/notice；mock-host 浏览器 smoke + 官方真机，2026-12-22，1.1.13） |
| [boot-mask-settings-evidence.md](boot-mask-settings-evidence.md) | 启动遮罩设置（管理器子页、官方/OO 共用 app.bootMask、预览与实机，2026-12-22） |
| [quality/regression.md](quality/regression.md) | 回归清单 |
| [quality/performance.md](quality/performance.md) | 事件循环与性能规则 |
| [quality/soak.md](quality/soak.md) | soak 长跑 |
| [quality/incidents.md](quality/incidents.md) | 事故记录与规则 |
| [compatibility/README.md](compatibility/README.md) | 兼容性文档入口 |
| [compatibility/policy.md](compatibility/policy.md) | 客户端版本支持策略 |
| [compatibility/baseline.md](compatibility/baseline.md) | 兼容基线与验证环境 |
| [compatibility/notes.md](compatibility/notes.md) | 逐插件兼容备注（历史记录） |
| [compatibility/podcast-voiceplay-isolation-2026-12-23.md](compatibility/podcast-voiceplay-isolation-2026-12-23.md) | 3.1.44 播客/语音播放页隔离与封面元数据修复（2026-12-23 未发布） |
| [compatibility/player-takeover-0.14.md](compatibility/player-takeover-0.14.md) | 播放页接管 0.14 历史验证 |
| [compatibility/player-takeover-0.13.2.md](compatibility/player-takeover-0.13.2.md) | 播放页接管 0.13.2 历史验证与布局记录 |
| [quality/open-orpheus-v2-manager-2026-12-27.md](quality/open-orpheus-v2-manager-2026-12-27.md) | Open Orpheus v2 管理接入（2026-12-27 WIP） |
| [quality/overlay-official-client-e2e-2026-12-28.md](quality/overlay-official-client-e2e-2026-12-28.md) | 官方客户端真机：helper HTML overlay + page→host loader.evalPage（2026-12-28） |
| [quality/menu-custom-example-2026-12-28.md](quality/menu-custom-example-2026-12-28.md) | ctx.menu menu-custom 示例真机：歌曲/歌单菜单、hide/update/add/onClick（2026-12-28，1.1.34） |
| [quality/ctx-menu-regression-2026-12-28.md](quality/ctx-menu-regression-2026-12-28.md) | 1.1.34 ctx.menu 回归收口：throw 单调用、channel rehook、smoke/compat 结果（2026-12-28） |
| [quality/native-menu-2026-12-28.md](quality/native-menu-2026-12-28.md) | v2 `ctx.menu` 原生右键菜单 payload-only 改写（2026-12-28，1.1.32） |
| [quality/overlay-position-memory-2026-12-28.md](quality/overlay-position-memory-2026-12-28.md) | overlay 位置记忆 opt-in + 外部 reload 清理（2026-12-28，1.1.31） |
| [quality/host-singleton-lock-2026-12-28.md](quality/host-singleton-lock-2026-12-28.md) | host 单例锁提升到共享用户数据目录 + legacy lock 检测/优雅 stop（2026-12-28，1.1.29 / 1.1.30） |
| [quality/overlay-hardening-2026-12-28.md](quality/overlay-hardening-2026-12-28.md) | overlay 稳定性 hardening、窗口拖动 + 圆角残留修复（2026-12-28，1.1.27） |
| [quality/overlay-board-dogfood-2026-12-28.md](quality/overlay-board-dogfood-2026-12-28.md) | overlay-board 示例插件 dogfood（2026-12-28，1.1.26） |
| [quality/overlay-mixed-dpi-2026-12-28.md](quality/overlay-mixed-dpi-2026-12-28.md) | overlay 多屏混合 DPI（2026-12-28，1.1.26） |
| [quality/overlay-official-client-multiwindow-2026-12-28.md](quality/overlay-official-client-multiwindow-2026-12-28.md) | 官方客户端 3.1.44 多窗口主链路 E2E（2026-12-28，1.1.25） |
| [quality/overlay-multiwindow-2026-12-28.md](quality/overlay-multiwindow-2026-12-28.md) | overlay 多窗口（2026-12-28，1.1.25） |
| [quality/overlay-lifecycle-2026-12-28.md](quality/overlay-lifecycle-2026-12-28.md) | overlay 生命周期事件 + page 主动关闭（2026-12-28，1.1.25） |
| [quality/overlay-parity-2026-12-28.md](quality/overlay-parity-2026-12-28.md) | overlay 页面跨宿主几何/字体/消息一致性（2026-12-28） |
| [quality/helper-overlay-page-e2e-2026-12-28.md](quality/helper-overlay-page-e2e-2026-12-28.md) | main helper 自定义 HTML overlay 页面端到端（2026-12-28） |
| [quality/helper-webview2-overlay-spike-2026-12-28.md](quality/helper-webview2-overlay-spike-2026-12-28.md) | helper WebView2 自定义 overlay 可行性 spike（2026-12-28） |
| [quality/open-orpheus-v2-theme-order-2026-12-27.md](quality/open-orpheus-v2-theme-order-2026-12-27.md) | Open Orpheus v2 theme 冲突改为停旧启新（2026-12-27 WIP） |
| [quality/open-orpheus-v2-config-page-2026-12-27.md](quality/open-orpheus-v2-config-page-2026-12-27.md) | Open Orpheus v2 config.page 管理器接入（2026-12-27 WIP） |
| [quality/open-orpheus-v2-ui-e2e-2026-12-27.md](quality/open-orpheus-v2-ui-e2e-2026-12-27.md) | Open Orpheus v2 管理器 UI 点击 E2E（2026-12-27） |
| [quality/release-1.1.22-verification.md](quality/release-1.1.22-verification.md) | 1.1.22 / adapter 0.2.0-alpha.1 发布后验收 |
| [quality/acceptance-0.8.0.md](quality/acceptance-0.8.0.md) | 0.8.0 验收记录（历史） |

## 历史

- [PROGRESS.md](PROGRESS.md)：历史进度快照（2026-12-11，当前状态以 [STATUS.md](STATUS.md) 为准）；
- [archive/](archive/)：旧决策、旧兼容记录、旧规格、旧进度。
- [archive/open-orpheus-bnm-compat-2026-12/README.md](archive/open-orpheus-bnm-compat-2026-12/README.md)：Open Orpheus BetterNCM v1 兼容层 PoC 的源码与证据归档（2026-12-18，历史快照）。

## 约定

- 当前状态只写在 [STATUS.md](STATUS.md)；
- 带日期的文档是快照，不作为当前实现依据；
- 新增/移动文档时同步更新本索引，并运行 `npm run check:links`。
