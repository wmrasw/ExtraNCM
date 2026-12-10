# 文档索引

> ExtraNCM（网易云音乐 3.1.x 插件框架 / 注入器 / 管理器）的文档入口。
> 文档授权：CC BY 4.0（见根目录 [LICENSE-DOCS](../LICENSE-DOCS)）。
> 项目总览、安装与运行见根目录 [README](../README.md)；版本变更见 [CHANGELOG](../CHANGELOG.md)；开发环境与贡献流程见 [CONTRIBUTING](../CONTRIBUTING.md)。

## 当前状态（2026-12）

- 目标客户端：网易云音乐 **3.x**（验证基线 3.1.41.205564 / CEF 91）；**不支持 2.x**。
- 插件：v1 BetterNCM 插件直接兼容；新插件建议使用 [v2 规范](plugin-spec-v2.md)（当前代码版本 0.3.0）。
- 管理器：WebView2 独立窗口宿主；插件市场、权限、配置 schema / config.page、诊断、v2 槽位/v2 徽章已接入。
- v2 能力：slots、library/userVisible、client.launch、market.sources、audio.fft 已实现；详见 [plugin-spec-v2.md](plugin-spec-v2.md)。
- 性能/稳定性：[performance.md](performance.md)；回归清单：[regression.md](regression.md)。
- 能力状态以 [api-coverage.md](api-coverage.md) 为准；v2 实现状态以 [plugin-spec-v2.md](plugin-spec-v2.md) §10 为准。
- 新插件从 [plugin-dev-guide.md](plugin-dev-guide.md) 开始；脚手架：`npm run create:plugin`；打包：`npm run pack:plugin`；上架：[plugin-publishing.md](plugin-publishing.md)。
- 仍不支持：native DLL 插件、`force-install/update/uninstall`、2.x 兼容。

## 按角色阅读

| 角色 | 建议顺序 |
|---|---|
| 新插件作者 | [plugin-dev-guide.md](plugin-dev-guide.md) → [api-reference-v2.md](api-reference-v2.md) → [plugin-spec-v2.md](plugin-spec-v2.md) → [plugin-migration-v1-v2.md](plugin-migration-v1-v2.md) → [hello-v2 示例](plugin-examples/hello-v2/) |
| 存量插件作者 / 迁移 | [plugin-spec.md](plugin-spec.md) → [api-coverage.md](api-coverage.md) → [plugin-migration-v1-v2.md](plugin-migration-v1-v2.md) |
| 兼容性 / 注入开发者 | [compatibility-policy.md](compatibility-policy.md) → [02-boundary.md](02-boundary.md) → [hijacks-plan.md](hijacks-plan.md) → [incidents.md](incidents.md) |
| 管理器 / 市场开发 | [manager-ui.md](manager-ui.md) → [market.md](market.md) → [permissions.md](permissions.md) → [plugin-config.md](plugin-config.md) |

## 插件规范与开发

| 文档 | 内容 |
|---|---|
| [plugin-spec-v2.md](plugin-spec-v2.md) | v2 规范（当前主线）：manifest、ctx、配置、权限、多页面、校验规则、实现状态 |
| [plugin-spec.md](plugin-spec.md) | v1 BetterNCM 兼容规范；其中 v2 部分为早期草案，当前以 plugin-spec-v2 为准 |
| [plugin-migration-v1-v2.md](plugin-migration-v1-v2.md) | v1 → v2 最小迁移步骤与检查清单 |
| [plugin-examples/](plugin-examples/) | 示例索引：hello-v2 / wooden-fish（schema）/ wooden-fish-page（config.page） |
| [plugin-examples/wooden-fish/](plugin-examples/wooden-fish/) | 电子木鱼示例（schema 配置）：onConfigChange、Shadow DOM、清理 |
| [plugin-examples/wooden-fish-page/](plugin-examples/wooden-fish-page/) | 电子木鱼示例（config.page 自定义页）：全区域 iframe、postMessage 协议 |
| [../spec/00-plugin-contract.md](../spec/00-plugin-contract.md) | 插件行为规格（重写依据，研究向） |
| [plugin-lifecycle.md](plugin-lifecycle.md) | 生命周期、热启用 / 禁用与清理 |
| [plugin-config.md](plugin-config.md) | 配置页：v1 `onConfig` 兼容、v2 `config.schema` / `config.page` |
| [permissions.md](permissions.md) | 权限声明与授权模型 |

## API 与运行时

| 文档 | 内容 |
|---|---|
| [api-coverage.md](api-coverage.md) | BetterNCM JS / Native API、manifest 字段、v2 支持状态（按当前实现核对） |
| [lyrics-api.md](lyrics-api.md) | `betterncm.ncm.lyrics` 官方歌词 API 与真机结果 |
| [playback-state.md](playback-state.md) | 播放状态实现：dva store 缓存与进度轮询 |
| [hijacks-plan.md](hijacks-plan.md) | hijacks / startup_script 的侦察结论与实现 |
| [host-services-plan.md](host-services-plan.md) | 伴生原生能力（桌面歌词、悬浮窗、SMTC 等）规划 |

## 兼容性

| 文档 | 内容 |
|---|---|
| [compatibility-policy.md](compatibility-policy.md) | 支持范围（仅 3.x）与兼容策略 |
| [compat-baseline.md](compat-baseline.md) | 客户端兼容基线（每次客户端更新先记录） |
| [real-plugin-compat.md](real-plugin-compat.md) | 真实插件兼容记录 |
| [plugin-matrix.md](plugin-matrix.md) | 插件兼容矩阵（当前测试环境） |
| [native-plugins.md](native-plugins.md) | 依赖 native DLL 的插件清单与替代策略 |
| [compat-shims.md](compat-shims.md) | 已移除的 DOM 垫片（历史） |

## 架构与边界

| 文档 | 内容 |
|---|---|
| [02-boundary.md](02-boundary.md) | 核心能力 vs 插件边界（UI 组件库、设置页 schema 属于核心） |
| [00-决策与路线.md](00-决策与路线.md) | 早期决策与路线（2026-12-07 快照，历史背景） |
| [system-integrations.md](system-integrations.md) | Steam / Discord 等系统集成的接口层级 |
| [host-portability.md](host-portability.md) | 兼容 Open Orpheus 宿主的可移植性决策 |
| [landscape.md](landscape.md) | 同类项目 Open Orpheus 的架构观察 |

## 管理器 / 市场 / 系统集成

| 文档 | 内容 |
|---|---|
| [manager-ui.md](manager-ui.md) | 管理器 UI 信息架构与选型参考 |
| [market.md](market.md) | 插件市场：索引格式、源管理、安装 / 更新 / 卸载 / 回滚 |
| [folder-open.md](folder-open.md) | 打开插件 / 数据目录的完整调用链 |
| [services-probe.md](services-probe.md) | 客户端托管服务（托盘 / 热键 / 通知）探测记录 |

## 稳定性与运维

| 文档 | 内容 |
|---|---|
| [soak.md](soak.md) | 长时间 soak 运行与观察（`npm run soak`） |
| [incidents.md](incidents.md) | 事故记录与开发规则（无界扫描导致渲染进程崩溃等） |

## 进度与发布

| 文档 | 内容 |
|---|---|
| [PROGRESS.md](PROGRESS.md) | 项目进度归档（当前为 2026-12-08 收尾快照；后续进展按日期追加） |
| [../CHANGELOG.md](../CHANGELOG.md) | 版本变更（Keep a Changelog） |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | 开发环境、代码结构、贡献流程 |
| [../SECURITY.md](../SECURITY.md) | 安全问题上报流程 |
| [../.github/workflows/ci.yml](../.github/workflows/ci.yml) | CI：构建、单测与检查 |
| [../README.md](../README.md) | 项目总览、安装与运行、管理器说明 |

## 文档约定

- 状态图例：✅ 已实现 / ⚠️ 部分实现或降级 / ⏸ 未实现或不支持（详见 [api-coverage.md](api-coverage.md)）。
- 带日期的记录（`compat-baseline`、`real-plugin-compat`、`plugin-matrix`、`PROGRESS`、`incidents`、`services-probe`）是当时快照；当前实现状态以 [api-coverage.md](api-coverage.md) 与 [plugin-spec-v2.md](plugin-spec-v2.md) 的实现状态表为准。
- 客户端版本更新时，先更新 [compat-baseline.md](compat-baseline.md)，再改代码与兼容记录。
- 新增或移动文档时请同步更新本索引。
