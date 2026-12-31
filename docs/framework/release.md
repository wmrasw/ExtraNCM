# 发布流程（公开摘要）

1.2.0 为当前发布版本（2026-12-31；Open Orpheus 模式修复与兼容性预检：Open Orpheus 未运行/未注入时已安装的 v1/v2 插件也显示在插件列表与市场；兼容层页卸载说明改为保留 ExtraNCM 插件；安装/卸载在控制通道不可用时提示启动 Open Orpheus 后生效、不再误报重载失败；v2 插件按已安装兼容层版本预检权限/`engines` 基线，`audio.fft`/`audio.stream` 需 0.2.5+，不兼容提前提示/拦截；客户端兼容目标不变；主仓完整发布流水账与历史记录见工作区 `../ExtraNCM-internal-docs/NextNCM/docs/framework/release.md`）。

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
