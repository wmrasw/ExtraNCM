# 关于页软件更新自动检查（2026-12-24，未发布）

## 改动

- 进入关于页自动 GET `/api/update/check`（不强制刷新；宿主 update checker 自带 5 分钟缓存），UI 层同样按 10 分钟节流；手动「检查更新」才带 `?refresh=1`。
- 有结果时顶部显示「当前已是最新版本」或「发现新版本 vX」标题（普通字重，不加粗），下方显示 当前版本 · 最新版本 · 通道 · 检查时间；移除旧的状态 Tag 和旧 detail-grid 重复行。
- 有更新时「检查更新」为普通按钮（下载/安装仍是 primary）；无更新时保持 primary。更新说明改为 `<details>`「更新说明」，默认收起，只要最新版本有 notes 就显示（已是最新也能展开），展开后显示原有 `<pre class="ncm-changelog">`。顶栏「刷新」同时调用 `loadAbout(true)` 与 `checkForUpdates(false)`。
- 关于页 ExtraNCM 信息表从 `ncm-detail-grid` 改为与诊断页 / 兼容层页相同的 `ncm-row`（无外框、`ncm-k` 156px 标签列）。

## 验证

- `npm test` 268 pass（新增 `test/about-update-ux.test.mjs` 1 条；该轮未单独跑浏览器测试脚本，但按要求做 source host + DSH browser smoke）。
- source host browser：进入关于页 1 次 `/api/update/check`（无 query），显示「当前已是最新版本 / 当前版本 1.1.16 · 最新版本 1.1.16 · 通道 stable · 检查于 2026/12/24 16:09:44」。
- 切到插件再回关于：update/check 请求数仍为 1（10 分钟节流生效）。手动点「检查更新」后新增 `?refresh=1` 请求并更新检查时间至 16:10:58。
- 已是最新状态下也显示「更新说明」：点开 load 到当前 `update.json` 的 notes 正文；截图 `assets/screenshots/about-update-2026-12-24.png`（此时截图为修改后 ncm-row 表 + 更新说明）。
- 截图：

![about-update](assets/screenshots/about-update-2026-12-24.png)

- 以浏览器 fetch stub（不写盘）模拟 `updateAvailable=true / latestVersion=1.1.17` 验证「发现新版本」状态：标题 computed `fontWeight=400`，`<details>` 默认 `open=false`，点击「更新说明」后 `open=true` 并显示正文；截图 `assets/screenshots/about-update-available-2026-12-24.png`。
