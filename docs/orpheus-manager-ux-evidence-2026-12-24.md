# Open Orpheus 管理页 UX 优化（2026-12-24，未发布）

## 改动摘要

- 顶部状态摘要：把 `overview` 的原始字段映射为用户可读的状态 + 下一步（`ui/src/orpheus-status.js`）。
- 主动作按状态出现：未安装 → 安装最新版本；有更新 → 更新到 vX；已是最新时不再给更新按钮。
- 进入 Orpheus 页自动检查最新版本（静默，10 分钟窗口）；更新状态在「最新版本」行显示；失败显示页内错误与重试。
- 403 事故修复：自动检查曾每次进页都无缓存请求未登录 GitHub API（每小时 60 次）；加宿主 latest 10 分钟缓存 + 60s 失败退避/旧值回退，UI 自动检查 10 分钟节流，手动检查 `refresh=1` 才强制请求。
- 技术字段折叠到「详细状态与目录」；卸载独立分隔并说明保留 v1 插件文件。
- 修复 `src/shared/semver.mjs` prerelease 比较：`alpha.15 > alpha.9`，latest 不再返回旧版 alpha.9。

## Before / After

Before（原始字段与 7 个同权按钮）：

![before](assets/screenshots/orpheus-ux-before-2026-12-24.png)

After（状态摘要、上下文主动作、折叠详情、更新状态）：

![after](assets/screenshots/orpheus-ux-after-2026-12-24.png)

## 验证

- `npm test` 267 pass（新增 `test/orpheus-ux.test.mjs` 2 条、semver 预发布断言、adapter release 排序 1 条、latest 缓存/403 提示回归 1 条）。
- `npm run check` / `npm run check:links` / `npm run build:ui` 通过。
- source host + 真实 Open Orpheus 0.22.3 overview 数据（临时切到 `app.managerHostMode=open-orpheus`）：
  - `/api/open-orpheus/adapter/latest` → `0.1.0-alpha.15`（修复前返回 alpha.9）。
  - UI 顶部：「已安装，未连接」+「兼容层已安装，但没有检测到运行中的 Open Orpheus」+ 操作「检查更新」「从本地 ZIP 安装…」。
  - 最近注入结果：`5 / 5 个已加载 · 2026/12/22 20:39:33`；最新版本行：「0.1.0-alpha.15 预发布 已是最新」。
  - 进入页面自动发出 `/api/open-orpheus/adapter/latest` 1 次（10 分钟内再次进入走缓存，不请求 GitHub）；无 console error；详细状态可展开。
- 2026-12-24 15:43 实测 GitHub 未登录 API 被限流：response 403、`x-ratelimit-limit=60`、`remaining=0`、reset `16:10:17`；手动「检查更新」得到明确提示。缓存/退避防止后续进入页反复消耗额度。
- 说明：本机 Open Orpheus 未运行（`no-control-file`），因此「已连接」「运行中」「更新到 vX」状态由 `orpheus-status` 单测与页面条件源码断言覆盖，未做真实连接态截图。

验收后已恢复 `app.managerHostMode=extrancm` 并重新启动安装版 1.1.16 管理器。
