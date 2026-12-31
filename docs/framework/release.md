# 发布流程（公开摘要）

1.2.2 为当前发布版本（2027-01-01；Open Orpheus 模式补全：v2 插件详情补全「文件 / 文件大小」；兼容性预检识别兼容层 0.3.0（同轮发布，v2 基线 1.1.45；含 OO 启动遮罩计数含 v2、配置页 6/6、GitHub 仓库按钮）；客户端兼容目标与插件 API 不变；annotated tag `v1.2.2` → `f2d40d9`（tag object `46d75bd8…`），Release workflow run `52997977856`（dry-run `52997250787`），`update.json` 由 `ad557a6` 推回（713 B，sha256 `2ffe2a9a…`），发布于 `2026-12-31T16:19:39Z`；最终资产 Setup `3ad34c8e…`（28,401,054 B）/ ZIP `c7741783…`（37,805,684 B，94 files）/ SHA256SUMS.txt `395308ea…`（184 B）；ZIP 内 build-info commit `f2d40d9`、current 1.2.2、helper 0.6.0、含 v2 文件/大小修复与 0.3.0 映射；Setup VersionInfo 1.2.2；`npm run check:release` 通过；发布回填 `docs: record 1.2.2 release`；主仓完整发布流水账与历史记录见工作区 `../ExtraNCM-internal-docs/NextNCM/docs/framework/release.md`）。

## 版本事实源（发布前必须一致）

- `package.json` / `package-lock.json` / `packaging/ExtraNCM.iss`
- `README.md` 的「当前最新发布 **x.y.z**」与状态表
- `docs/STATUS.md` 的「框架版本 **x.y.z**」
- `COMPATIBILITY.md` 的「框架版本：ExtraNCM **x.y.z**」
- `docs/framework/release.md` 的「x.y.z 为当前发布版本」
- `CHANGELOG.md` 的 `## [x.y.z]` 段（不能为空）
- 发布后 `update.json`（由 release workflow 推回）

## 发布前检查

~~~bash
npm run check
npm test
npm run check:links
npm run build:examples
node scripts/check-release.mjs --source --expect-version x.y.z
npm run check:release
~~~

通过 `release-dry-run.yml`  dry-run 后，触发 `release.yml` 并等待 release environment 审批。

## 发布后验收

- 下载 Setup / ZIP / SHA256SUMS.txt，核对大小与 SHA256。
- 核对 Setup VersionInfo、ZIP 的 current.txt / build-info.json。
- 确认远端 update.json 与 master 一致、Release tag 正确。
- 更新文档中的发布事实（tag / run / 时间 / 资产摘要）并提交。

## 内部详细资料

完整历史验证、发布 run 列表、资产摘要与过去版本记录已移出公开仓库，保存在 `../ExtraNCM-internal-docs/NextNCM/docs/framework/release.md`（不进入 Git）。
