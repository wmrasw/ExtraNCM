# 「兼容层」管理页 UX 优化（原 Orpheus 页，2026-12-24，未发布）

## 改动摘要

- 顶部状态摘要：把 `overview` 的原始字段映射为用户可读的状态 + 下一步（`ui/src/orpheus-status.js`）；去掉状态标题前重复的状态徽章，直接以状态标题为标题。
- 侧栏菜单与页标题由「Orpheus」改为「兼容层」，菜单顺序为 插件 / 配置 / 市场 / 兼容层 / 诊断 / 设置（在「诊断」之前）。
- 主动作按状态出现：未安装 → 安装最新版本；有更新 → 更新到 vX；已是最新时不再给更新按钮。
- 进入兼容层页自动检查最新版本（静默，10 分钟窗口）；更新状态在「最新版本」行显示；失败显示页内错误与重试。
- 403 事故修复：自动检查曾每次进页都无缓存请求未登录 GitHub API（每小时 60 次）；加宿主 latest 10 分钟缓存 + 60s 失败退避/旧值回退，UI 自动检查 10 分钟节流，手动检查 `refresh=1` 才强制请求。
- 技术字段折叠到「详细状态与目录」；卸载独立分隔并说明保留 v1 插件文件。
- 修复 `src/shared/semver.mjs` prerelease 比较：`alpha.15 > alpha.9`，latest 不再返回旧版 alpha.9。

## Before / After

Before（原始字段与 7 个同权按钮，侧栏「Orpheus」在诊断下面）：

![before](assets/screenshots/orpheus-ux-before-2026-12-24.png)

After（兼容层页；状态标题无徽章、运行中状态、上下文主动作、折叠详情、更新状态）：

![after](assets/screenshots/orpheus-ux-after-2026-12-24.png)

## 验证

- `npm test` 268 pass（新增 `test/orpheus-ux.test.mjs` 2 条、about-update-ux 1 条、semver 预发布断言、adapter release 排序 1 条、latest 缓存/403 提示回归 1 条）。
- `npm run check` / `npm run check:links` / `npm run build:ui` 通过。
- source host + 真实 Open Orpheus 0.22.3 overview 数据（临时切到 `app.managerHostMode=open-orpheus`）：
  - `/api/open-orpheus/adapter/latest` → `0.1.0-alpha.15`（修复前返回 alpha.9）。
  - 首次（Open Orpheus 未运行）：状态标题「兼容层已安装，但没有检测到运行中的 Open Orpheus」；操作「检查更新」「从本地 ZIP 安装…」；最近注入 `5 / 5 个已加载 · 2026/12/22 20:39:33`。
  - Open Orpheus 启动后：状态标题「兼容层已连接并完成注入」，最近注入 `5 / 5 个已加载 · 2026/12/24 16:08:35`，最新版本行「0.1.0-alpha.15 预发布 已是最新」；无「更新到」按钮。
  - 侧栏顺序：插件 / 配置 / 市场 / 兼容层 / 诊断 / 设置；顶部不再出现「已安装，未连接」等状态徽章。
  - 进入页面自动发出 `/api/open-orpheus/adapter/latest` 1 次（10 分钟内再次进入走缓存，不请求 GitHub）；无 console error；详细状态可展开。
- 2026-12-24 15:43 实测 GitHub 未登录 API 被限流：response 403、`x-ratelimit-limit=60`、`remaining=0`、reset `16:10:17`；手动「检查更新」得到明确提示。缓存/退避防止后续进入页反复消耗额度。
- 说明：测试重启 source host 时临时用 `GITHUB_TOKEN=$(gh auth token)` 提高 GitHub API 额度；仅环境变量，不写盘。未观测到「更新到 vX」的真机状态，该分支由状态映射单测与源码条件断言覆盖。
- 测试后按用户要求保留 source 测试管理器在 `open-orpheus` 模式供查看。
