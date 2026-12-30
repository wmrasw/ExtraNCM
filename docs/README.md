# 文档索引

> ExtraNCM（网易云音乐 3.1.x 插件框架 / 注入器 / 管理器）公开文档入口；当前状态见 [STATUS.md](STATUS.md)，版本变化见 [CHANGELOG](../CHANGELOG.md)。

## 先看什么

| 需求 | 文档 |
|---|---|
| 项目总览 / 安装 / 使用 | [README](../README.md) |
| 当前版本与限制 | [STATUS.md](STATUS.md) |
| 更新日志 | [CHANGELOG](../CHANGELOG.md) |
| 插件兼容矩阵 / 策略 | [COMPATIBILITY](../COMPATIBILITY.md) · [policy.md](compatibility/policy.md) · [baseline.md](compatibility/baseline.md) |
| 贡献 / 安全上报 | [CONTRIBUTING](../CONTRIBUTING.md) · [SECURITY](../SECURITY.md) |
| 官方插件仓库 / 市场源 / 示例包 | [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) · [市场源](https://wmrasw.github.io/ExtraNCM-plugins/) · [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) |

## 插件开发

| 文档 | 内容 |
|---|---|
| [plugin/development-guide.md](plugin/development-guide.md) | 脚手架、开发、调试、打包 |
| [plugin/spec-v2.md](plugin/spec-v2.md) | v2 规范（主线） |
| [plugin/spec-v1.md](plugin/spec-v1.md) | v1 BetterNCM 兼容规范 |
| [plugin/api-reference-v2.md](plugin/api-reference-v2.md) · [api-coverage.md](plugin/api-coverage.md) | v2 API 参考与覆盖 |
| [plugin/stability.md](plugin/stability.md) | 稳定性分级与兼容承诺 |
| [plugin/config.md](plugin/config.md) · [permissions.md](plugin/permissions.md) · [lifecycle.md](plugin/lifecycle.md) | 配置 / 权限 / 生命周期 |
| [plugin/v2-compat-guard.md](plugin/v2-compat-guard.md) · [v2-gaps.md](plugin/v2-gaps.md) | v1 兼容桥守卫与已知能力缺口 |
| [plugin/categories.md](plugin/categories.md) | 主题 / 播放页槽位与 library |
| [plugin/migration-v1-v2.md](plugin/migration-v1-v2.md) · [publishing.md](plugin/publishing.md) | 迁移与打包/上架 |
| [plugin/examples/](plugin/examples/) | 可运行示例与 [v2 能力片段](plugin/examples/v2-capabilities.md) |

## 使用与运行时

| 文档 | 内容 |
|---|---|
| [framework/installer.md](framework/installer.md) · [portable.md](framework/portable.md) | 安装器与便携版 |
| [framework/manager-ui.md](framework/manager-ui.md) | 管理器 UI |
| [framework/announcements.md](framework/announcements.md) | 只读公告：静态 feed、标题栏入口、自动弹窗、缓存与已读 |
| [framework/helper.md](framework/helper.md) | 可选伴生 helper |
| [framework/boundary.md](framework/boundary.md) · [native-plugins.md](framework/native-plugins.md) | 核心边界、native 插件限制 |
| [framework/release.md](framework/release.md) | 发布流程摘要（详细内部流水账已归档） |
| [framework/hijacks.md](framework/hijacks.md) · [lyrics-api.md](framework/lyrics-api.md) · [market.md](framework/market.md) | Hijack 规则、歌词 API、市场 |

## 内部开发资料

历史证据、质量记录、逐项兼容记录、旧版发布说明、路线/发布流程与设计研究主要供维护者使用，已移出公开仓库并保存在工作区 `ExtraNCM-internal-docs/`（不进入 Git）。原路径保留在该归档中，公开仓库只保留用户与插件开发所需文档。

## 维护约定

- 文档链接用相对路径，`npm run check:links` 会检查失效链接与锚点。
- 当前版本、兼容矩阵与已知限制分别以 `docs/STATUS.md`、`COMPATIBILITY.md`、README 的「已知限制」为准，不在多份文档里复制发布流水账。
- `docs/plugin/examples/` 的示例源同步到 ExtraNCM-plugins 的 `examples/`；不进入市场索引。
