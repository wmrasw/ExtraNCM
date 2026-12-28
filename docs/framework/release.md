# 发行与版本升级

> 本文记录 ExtraNCM 的版本、构建产物、发版检查和升级策略。
> 当前状态以 [STATUS.md](../STATUS.md) 为准。

## 版本

- 使用 semver：`MAJOR.MINOR.PATCH`；
- 未发布改动先进入 `CHANGELOG.md` 的 `[Unreleased]`；
- 发版时把 `[Unreleased]` 改为 `[x.y.z] - YYYY-MM-DD`，并保留该版本段供 `release-notes` 生成说明；
- 同步 `package.json`、`package-lock.json`、`packaging/ExtraNCM.iss` 的默认版本和文档中的当前版本（README / STATUS / COMPATIBILITY / 本页）；`npm run check:release:source` 会校验这些事实源版本一致与 CHANGELOG 当前版本段存在，CI 已执行；
- Git tag 使用 `vX.Y.Z`；
- 构建 job 注入 `EXTRANCM_BUILD_COMMIT: ${{ github.sha }}`（`release.yml` / `release-dry-run.yml` / `windows.yml`）；`scripts/build.mjs` 写入 `build/build-info.json` 并随便携版/安装包打包，`/api/app/info` 返回 `buildCommit`，关于页显示短 hash 并可跳转 GitHub commit；本地未设置时回退 `git rev-parse HEAD`；
- `update.json` 的 `notes` 取 CHANGELOG 当前版本段开头的摘要（`buildUpdateNotes`，优先 blockquote，其次首段/首条，最长 360 字），供管理器“软件更新”卡片展示；完整说明仍写入 GitHub Release。1.0.2 的更新简介已按此回填。

1.1.34 为当前发布版本（2026-12-28 发布：annotated tag `v1.1.34` → `6685c7c`，Release workflow run `52323667729`（dry-run `52323173841`），`update.json` 由 `60bcacd` 推回，发布于 `2026-12-28T15:17:30Z`）。

历史版本：1.1.22（2026-12-27 发布：tag `v1.1.22` 60264d9 → `f8ce08e`，Release workflow run `52122567445`（dry-run `52122256749`），`update.json` 由 `dc540df` 推回，发布于 2026-12-27T14:32:25Z）。

历史版本：1.1.21（2026-12-27 发布：tag `v1.1.21` c6ee8669 → `88229fa`，Release workflow run `52101596980`（dry-run `52101317974`），`update.json` 由 `4657b75` 推回）。

历史发布：1.1.19（2026-12-25 发布，tag `v1.1.19` → `ab9b735`，Release workflow run 51745290537（dry-run 51744734965）；`update.json` 由发布提交 `628c3d0` 推回）。

历史发布：1.1.18（2026-12-25 发布，tag `v1.1.18` → `90021c2`，Release workflow run 51702229350（dry-run 51701626723）；`update.json` 由发布提交 `0c762da` 推回）。

历史发布：1.1.17（2026-12-25 发布，tag `v1.1.17` → `92fbf2f`，Release workflow run 51694812500（dry-run 51694245186）；`update.json` 由发布提交 `4a8cc52` 推回）。

历史发布：1.1.16（2026-12-23 发布，tag `v1.1.16` → `bd122c5`，Release workflow run 51326435162（dry-run 51325884882）；`update.json` 由发布提交 `f0ce48d` 推回）。

历史发布：1.1.15（2026-12-23 发布，tag `v1.1.15` → `d009843`，Release workflow run 51310596753（dry-run 51309875156）；`update.json` 由发布提交 `31fe7e1` 推回）。

历史发布：1.1.14（2026-12-23 发布，tag `v1.1.14` → `c42a1d7`，Release workflow run 51254705292（dry-run 51253302185）；`update.json` 由发布提交 `031c149` 推回）。

历史发布：1.1.13（2026-12-22 发布，tag `v1.1.13` → `177cdf3`，Release workflow run 51094068371（dry-run 51088869287）；`update.json` 由发布提交 `17b3491` 推回）。

历史发布：1.1.12（2026-12-22 发布，tag `v1.1.12` → `4a3083c`，Release workflow run 51082185656（dry-run 51076911879）；`update.json` 由发布提交 `3ae37ff` 推回）。

历史发布：1.1.11（2026-12-22 发布，tag `v1.1.11` → `258a279`，Release workflow run 51060173210（dry-run 51058921878）；`update.json` 由发布提交 `9c8f97c` 推回）。

历史发布：1.1.10（2026-12-22 发布，tag `v1.1.10` → `805b903`，Release workflow run 51009864958（dry-run 51008181410）；`update.json` 由发布提交 `9e2e874` 推回）。

历史发布：1.1.9（2026-12-22 发布，tag `v1.1.9` → `6eaa541`，Release workflow run 50964365097（dry-run 50961577530）；`update.json` 由发布提交 `2d91c2d` 推回）。

历史发布：1.1.8（2026-12-21 发布，tag `v1.1.8` → `da97ead`，Release workflow run 50823572923（dry-run 50821292348）；`update.json` 由发布提交 `353a586` 推回）。

历史发布：1.1.7（2026-12-21 发布，tag `v1.1.7` → `dbb916f`，Release workflow run 50737464009（dry-run 50736551920）；`update.json` 由发布提交 `16a4799` 推回）。

历史发布：1.1.6（2026-12-20 发布，tag `v1.1.6` → `53c3382`，Release workflow run 50641872021（dry-run 50640469344）；`update.json` 由发布提交 `53d415b` 推回）。

历史发布：1.1.5（2026-12-20 发布，tag `v1.1.5` → `47adf2d`，Release workflow run 50577010892（dry-run 50576742497）；`update.json` 由发布提交 `adc8487` 推回）。

历史发布：1.1.4（2026-12-19 发布，tag `v1.1.4` → `9d5b86d`，Release workflow run 50492772794（dry-run 50492368785）；`update.json` 由发布提交 `4918b68` 推回）。

历史发布：1.1.3（2026-12-17 发布，tag `v1.1.3` → `8c74f23`，Release workflow run 50076620179（dry-run 50076158881）；`update.json` 由发布提交 `8759f37` 推回）。
历史发布：1.1.2（2026-12-17 发布，tag `v1.1.2` → `6d772cc`，Release workflow run 49980174820（dry-run 49979905540）；`update.json` 由发布提交 `2298eff` 推回）。

历史发布：1.1.1（2026-12-17 发布，tag `v1.1.1` → `d2a84c5`，Release workflow run 49961227082（dry-run 49960998624）；`update.json` 由发布提交 `ccb4add` 推回）。

历史发布：1.1.0（2026-12-16 发布，tag `v1.1.0` → `ecb21c7`，Release workflow run 49842756032（dry-run 49841570168）；`update.json` 由发布提交 `40f4645` 推回）。

历史发布：1.0.6（2026-12-16 发布，tag `v1.0.6` → `3aa6880`，Release workflow run 49831559708（dry-run 49830251313）；`update.json` 由发布提交 `0a3c070` 推回）；1.0.5（2026-12-16 发布，tag `v1.0.5` → `a6aa8ff`，Release workflow run 49828471288（dry-run 49827342439）；`update.json` 由发布提交 `b130a61` 推回；发布后发现 fake-IP/TUN 代理下 1.0.5 的 198.18.0.0/15 地址被误拦，1.0.6 修复）；1.0.4（2026-12-16 发布，tag `v1.0.4` → `aa5fdce`，Release workflow run 49810642998（dry-run 49809820973）；`update.json` 由发布提交 `935407a` 推回）；1.0.3（2026-12-16 发布，tag `v1.0.3` → `a7d6acd`，Release workflow run 49805075355（dry-run 49804430426）；`update.json` 由发布提交 `9dc5fbc` 推回）；1.0.2（2026-12-16 发布，tag `v1.0.2` → `8c24497`，Release workflow run 49769874377（dry-run 49769190367）；`update.json` 由发布提交 `ade6b90` 推回）；1.0.1（2026-12-16，tag `v1.0.1` → `e6a252f`，Release workflow run 49748041816；`update.json` 由发布提交 `2a7c937` 推回）；1.0.0（2026-12-15，tag `v1.0.0` → `5d5ba06`，Release workflow run 49571273017；`update.json` 由发布提交 `de29d8b` 推回）；0.14.0（2026-12-15，tag `v0.14.0`，Release workflow run 49533862376）；更早记录见 `CHANGELOG.md` 与 GitHub Releases。

## 产物

~~~text
dist/ExtraNCM-<version>-win-x64.zip          便携版
dist/portable/ExtraNCM-<version>-win-x64/   便携版解压目录
dist/installer/ExtraNCM-Setup-<version>.exe  per-user 安装器
~~~

图标资产位于 `assets/`（`extrancm.svg` 源、`extrancm-256.png` 预览、`extrancm.ico` 九尺寸图标，维护说明见 `assets/README.md`）；管理器宿主 `win32icon`、便携版启动器与应用快捷方式使用 `assets/extrancm.ico`；安装器不设 `SetupIconFile`（Setup 程序图标保持 Inno 默认），仅向导右上角 `WizardSmallImageFile=..\assets\extrancm-256.png` 使用新图标。

CI 的 Windows build 会上传：`extrancm-portable`、`extrancm-installer`。Release 构建额外上传候选 artifact（ZIP、Setup、`update.json`、`release-notes.md`、`SHA256SUMS.txt`，保留 7 天），并把 `SHA256SUMS.txt` 一并附带在 GitHub Release 资产中。

本地构建会复制本机 Node 与使用本机 Inno Setup 版本；Release 固定 Node 24.21.0 / Inno Setup 6.7.1，**本地构建产物不得用于发布**，只用于流程验证。最终升级/便携/更新验证优先使用 Release workflow 候选产物。

## Actions 自动构建发布（已实现）

`.github/workflows/release.yml`：`workflow_dispatch` 输入版本与 `dry_run`（默认 true，只构建/校验/上传候选产物）；关闭 dry_run 并通过 `release` environment 审批后，才创建 tag、发布 Release，并在核对资产 digest 后最后提交 `update.json`。另保留 `release-dry-run.yml` 用于快速演练。

完整发布只由一次手动触发的 workflow 完成：

1. 维护者在 master 完成版本号、CHANGELOG、文档版本同步并推送；
2. 手动触发 `release.yml`（输入版本号、`dry_run=false`）；workflow 先运行 master `guard`（非 master 明确失败），并校验输入、`package.json`、Inno AppVersion/VersionInfoVersion/SourceDir、CHANGELOG 当前版本段与文档事实源；
3. 固定 Node 24.21.0 / Inno Setup 6.7.1，`npm ci`、`npm run check`、`npm run check:links`、`npm test`、`npm run build:examples`；
4. 构建 manager-host/helper/portable/installer，生成 `update.json`、`release-notes.md`、`SHA256SUMS.txt`；
5. publish job 检出与 build 相同的 `github.sha`（仅允许 master；并发组按版本号串行，同版本重跑互斥，不同版本仍可能并行，发布窗口内须冻结 master），校验 tag/候选文件；
6. 在验证过的 commit 上创建 tag `vX.Y.Z`，创建 draft Release 并上传 ZIP/Setup/`SHA256SUMS.txt`；
7. 校验 GitHub 资产 digest 与本地哈希一致后发布 Release；
8. 用候选 `update.json` 作为最后一次提交推回 master（`git commit -s`）；客户端在此之前仍看到旧版本，不会遇到“清单已更新但资产未上传”的 404；
9. 若第 8 步失败：Release 已存在但 `update.json` 未切换；客户端保持旧版，从该 run 的候选 artifact 取 `update.json` 手工写入并提交验证，不会推送半成品。

信任与保护现状：

- 当前已启用 **GitHub `release` environment 审批**（reviewer `wmrasw`，允许自审，admin 可绕过）；发布期间仍需人工确认；
- `release.yml` / `release-dry-run.yml` 先运行 `guard` job（非 `refs/heads/master` 直接失败，不再假绿跳过）；两者共用 `release-<version>` 并发组（同版本互斥，不同版本仍可能并行，发布窗口内须冻结 master）；CI 与 Windows build 显式 `permissions: contents: read`，Windows build 的 Inno Setup 固定 6.7.1；
- **master 分支保护与 tag protection 目前未启用**（GitHub 实测 404/rulesets 为空），因此发布窗口内必须冻结 master：dry-run 验证后到 publish 完成前不要 push；workflow 已锁定 build/publish 同一 `github.sha`，若 master 前移，update.json 推送会失败而不是发布错位资产；
- 不签独立更新清单；workflow 的权限与环境审批是核心控制；GitHub Actions token 只授予发布所需最小 `contents: write`；
- workflow 不使用来自 PR 的代码；只接受已合并到 master 的版本提交；
- 后续建议启用分支/tag 保护，但需同步调整 workflow 的 push 方式（当前 `git push origin HEAD:master` 依赖直推）；`release` environment 目前未限制仅 master 分支部署。

## 失败恢复

| 失败点 | 状态 | 处理 |
|---|---|---|
| build/validate 失败 | 无 tag/Release/清单副作用 | 修复后再触发，或同 commit 重跑 |
| tag 已推、draft Release 未建 | tag 指向当前 HEAD | 同 commit 重跑会复用 tag；若必须新 commit，先删远端 tag 再重跑 |
| draft Release 已建、digest 校验或发布失败 | tag 与 draft 已存在 | 确认原因后 `gh release delete vX.Y.Z --yes`，需要时重建 tag，再重跑；不要留半成品 Release |
| Release 已发布、update.json 未推 | 客户端仍看旧版本 | 从该 run 候选 artifact 取 `update.json`，核对资产哈希后提交 `release: update manifest for vX.Y.Z` 并 push；不要删除已发布 Release |
| update.json 已推但校验失败 | 客户端可能看到异常清单 | 立即核对根 `update.json` 与 Release 资产 SHA256/size，必要时回退清单提交 |

## 发版检查

### 自动

~~~bash
npm ci
npm run check
npm test
npm run check:links
npm run build:examples
node scripts/check-release.mjs --source --expect-version 1.1.4
node scripts/release-notes.mjs --version 1.1.4   # 确认不是占位文案
npm run build:portable
npm run build:installer
node scripts/check-release.mjs --manifest dist/update.json --expect-version 1.1.4
~~~

说明：**发布前不要跑 full 模式 `npm run check:release`**——它要求根 `update.json` 已是新版本，而 `update.json` 按设计由发布 workflow 在 Release 发布后最后提交；发布前用 `--source` 与候选 `--manifest dist/update.json`，发布完成、`update.json` 推回 master 后再运行 `npm run check:release`。

构建安装器需要 Inno Setup 6（Release 固定 6.7.1）；构建时会下载 WebView2 Bootstrapper 作为静默安装 fallback。

### 手动




- 1.1.14：Release run 51254705292 / dry-run 51253302185，tag `v1.1.14` → c42a1d7，`update.json` 由 031c149 推回，发布于 2026-12-23T05:22:45Z；最终资产 Setup aafa4270…（50,645,938 B）/ ZIP c49a7a9b…（60,717,070 B）/ SHA256SUMS.txt 9c3cca59…（186 B）与 update.json digest 一致；buildCommit c42a1d7、Setup VersionInfo=1.1.14、ZIP current.txt=1.1.14、412 entries；npm test 255 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.14 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=c42a1d7、installMode=installer、appDirs 仅 1.1.14、原 3 插件 loaded、update/check current=latest=1.1.14 / updateAvailable=false；播客播放/封面/退出恢复通过；漫游正常；一起听未覆盖；升级后 smoke 16/17（runtime-report 首报时序）。
- 1.1.34：Release run 52323667729 / dry-run 52323173841，annotated tag `v1.1.34` → `6685c7c`，`update.json` 由 `60bcacd` 推回（sha256 `63bcc5c3…`，864 B），发布于 2026-12-28T15:17:30Z；最终资产 Setup `f29fff40…`（51,139,813 B）/ ZIP `fe72a3ee…`（61,545,185 B）/ `SHA256SUMS.txt`（`ba04f261…`，186 B）与 `update.json` digest 一致；main 309 pass / adapter 99 pass；ctx.menu 回归收口；adapter 0.2.0-alpha.10 同轮发布（137,216 B / 41 files / sha256 `3a1ccac2…`）。
- 1.1.33：Release run 52315527308 / dry-run 52315124005，annotated tag `v1.1.33` → `049f998`，`update.json` 由 `43681a5` 推回（sha256 `01a12763…`，849 B），发布于 2026-12-28T14:32:27Z；最终资产 Setup `9a6a8803…`（51,134,940 B）/ ZIP `751f65a4…`（61,541,520 B）/ `SHA256SUMS.txt`（`85e243e6…`，186 B）与 `update.json` digest 一致；main 308 pass / adapter 99 pass；ctx.menu 收口（appMode、主题顺序、md3e-glass、托盘、OO 真机）；adapter 0.2.0-alpha.9 同轮发布（136,940 B / 41 files / sha256 `0191fc61…`）。
- 1.1.32：Release run 52305467925 / dry-run 52305085716，annotated tag `v1.1.32` → `2c4aca7`，`update.json` 由 `dbe5da0` 推回（sha256 `98c3c03e…`，769 B），发布于 2026-12-28T13:38:25Z；最终资产 Setup `5e7241a8…`（51,132,629 B）/ ZIP `04d276c4…`（61,537,472 B）/ `SHA256SUMS.txt`（`8470ba1a…`，186 B）与 `update.json` digest 一致；main 307 pass / adapter 99 pass；v2 ctx.menu payload-only 原生右键菜单；adapter 0.2.0-alpha.8 同轮发布（136,699 B / 41 files / sha256 `4946c5f2…`）。
- 1.1.31：Release run 52296437868 / dry-run 52296057955，annotated tag `v1.1.31` → `e2117c4`，`update.json` 由 `d0521d3` 推回（sha256 `2194eef2…`，801 B），发布于 2026-12-28T12:39:58Z；最终资产 Setup `bd3de972…`（51,121,721 B）/ ZIP `004ea96a…`（61,519,236 B）/ `SHA256SUMS.txt`（`d1514cee…`，186 B）与 `update.json` digest 一致；main 302 pass / adapter 97 pass；overlay rememberPosition opt-in + 外部 reload 清理；adapter 0.2.0-alpha.7 同轮发布（131,417 B / 40 files / sha256 `cf336904…`）。
- 1.1.30：Release run 52291996029 / dry-run 52291626799，annotated tag `v1.1.30` → `771a49b`，`update.json` 由 `9ba2a66` 推回（sha256 `59c318af…`，792 B），发布于 2026-12-28T12:13:13Z；最终资产 Setup `f3b29a76…`（51,121,045 B）/ ZIP `6bab483c…`（61,513,799 B）/ `SHA256SUMS.txt`（`d9e44f7c…`，186 B）与 `update.json` digest 一致；main 301 pass / adapter 96 pass；legacy per-root host.lock 检测 + npm stop 优雅 shutdown；adapter 0.2.0-alpha.6 不变。
- 1.1.29：Release run 52287967043 / dry-run 52287654995，annotated tag `v1.1.29` → `a038a90`，`update.json` 由 `45dbaa5` 推回（sha256 `daabbb15…`，804 B），发布于 2026-12-28T11:47:23Z；最终资产 Setup `46730ca5…`（51,117,746 B）/ ZIP `d446c8f1…`（61,510,964 B）/ `SHA256SUMS.txt`（`99af0e60…`，186 B）与 `update.json` digest 一致；main 300 pass / adapter 96 pass；host 单例锁共享用户数据目录、跨版本健康 host 复用；adapter 0.2.0-alpha.6 不变。
- 1.1.28：Release run 52258626647 / dry-run 52258329913，annotated tag `v1.1.28` → `97ff6e9`，`update.json` 由 `fe9976c` 推回（sha256 `87a5c068…`，867 B），发布于 2026-12-28T08:43:12Z；最终资产 Setup `d0ad0762…`（51,117,739 B）/ ZIP `d0614709…`（61,508,023 B）/ `SHA256SUMS.txt`（`56db9f83…`，186 B）与 `update.json` digest 一致；main 299 pass / adapter 96 pass；reload owner race 修复 + helper renderer crash onClosed(crashed) + live uninstall；adapter 0.2.0-alpha.6 不变。
- 1.1.27：Release run 52251349348 / dry-run 52251034501，annotated tag `v1.1.27` → `8ee4f41`，`update.json` 由 `378b51b` 推回（sha256 `a623214f…`，796 B），发布于 2026-12-28T07:54:20Z；最终资产 Setup `14bad6ed…`（51,110,754 B）/ ZIP `a8fc0185…`（61,505,064 B）/ `SHA256SUMS.txt`（`ac134558…`，186 B）与 `update.json` digest 一致；main 299 pass / adapter 96 pass；overlay-board 拖动 + 圆角残留修复 + OO partial setBounds 漂移修复 + hardening；adapter 0.2.0-alpha.6（130,901 B / 40 files / sha256 `3d0648ed…`）。
- 1.1.26：Release run 52238589749 / dry-run 52238094196，annotated tag `v1.1.26` → `d5e42b7`，`update.json` 由 `121500a` 推回，发布于 2026-12-28T06:23:13Z；最终资产 Setup `fd887bb6…`（51,105,483 B）/ ZIP `0c44d993…`（61,498,526 B）/ `SHA256SUMS.txt`（`5b9dd0ad…`，186 B）与 `update.json` digest 一致；main 299 pass / adapter 95 pass；overlay 混合 DPI + overlay-board 示例；adapter 0.2.0-alpha.5（130,770 B / 40 files / sha256 `9a354c58…`）。
- 1.1.25：Release run 52229315510 / dry-run 52228924477，annotated tag `v1.1.25` → `8d26d75`，`update.json` 由 `76b896f` 推回，发布于 2026-12-28T05:11:47Z；最终资产 Setup `2b0e843a…`（51,101,922 B）/ ZIP `808c3ed2…`（61,477,562 B）/ `SHA256SUMS.txt`（`98739e66…`，186 B）与 `update.json` digest 一致；main 297 pass / adapter 95 pass；overlay lifecycle + multi-window；adapter 0.2.0-alpha.4（130,768 B / 40 files / sha256 `32ae518d…`）。
- 1.1.24：Release run 52148760179 / dry-run 52148523840，annotated tag `v1.1.24` → `2b3b886`，`update.json` 由 `9a50726` 推回，发布于 2026-12-27T18:04:30Z；最终资产 Setup `620437e0…`（51,096,379 B）/ ZIP `e705d2ae…`（61,468,120 B）/ `SHA256SUMS.txt`（`49b25bee…`，186 B）；adapter 0.2.0-alpha.3。
- 1.1.23：Release run 52130704183 / dry-run 52130403744，annotated tag `v1.1.23` 99b845e → `cfca5df`，`update.json` 由 `6fc52f0` 推回，发布于 2026-12-27T15:34:57Z；最终资产 Setup `67e2883d…`（51,075,465 B）/ ZIP `e19a4f83…`（61,175,988 B）/ `SHA256SUMS.txt` `441273f9…`（186 B）与 `update.json` digest 一致；`npm test` 286 pass / adapter 80 pass；Open Orpheus v2 assets/config.page/theme order + 502 gate。
- 1.1.22：Release run 52122567445 / dry-run 52122256749，annotated tag `v1.1.22` 60264d9 → `f8ce08e`，`update.json` 由 `dc540df` 推回，发布于 2026-12-27T14:32:25Z；最终资产 Setup `fe9f861d…`（51,075,586 B）/ ZIP `a3492a0e…`（61,169,789 B）/ `SHA256SUMS.txt` `5cd4cdaa…`（186 B）与 `update.json` digest 一致；`npm test` 285 pass / `check` / `check:links` / `build:examples` / source check；Open Orpheus v2 管理接入 + adapter 0.2.0-alpha.1。
- 1.1.21：Release run 52101596980 / dry-run 52101317974，annotated tag `v1.1.21` c6ee8669 → `88229fa`，`update.json` 由 `4657b75` 推回，发布于 2026-12-27T11:33:35Z；最终资产 Setup ad2fd3de…（51,069,025 B）/ ZIP 23091dcc…（61,160,115 B）/ SHA256SUMS.txt 62728f18…（186 B）与 update.json digest 一致；buildCommit 88229fa；npm test 281 pass / check / check:links / build:examples / source check / check:release full 通过；VM 候选测试发现并修复安装器快捷方式文案、OO 诊断重复警告、OO 空 v1 插件目录注入、OO 配置页「打开管理器」路径回退；adapter alpha.18 同日发布；最终资产未在本机再次覆盖重装。
- 1.1.21（dry-run）：Release dry-run run `52101317974` success（head `88229fa`）；候选 Setup `f4807e41…`（51,066,955 B）/ ZIP `664221a7…`（61,160,116 B）。
- 1.1.20：Release run 51903240267 / dry-run 51902524810，annotated tag `v1.1.20` daf64c4 → `20e23c4`，`update.json` 由 `250879e` 推回，发布于 2026-12-26T05:33:43Z；最终资产 Setup 4144f136…（51,061,754 B）/ ZIP 4d54a24b…（61,153,429 B）/ SHA256SUMS.txt c29970af…（186 B）与 update.json digest 一致；buildCommit 20e23c4、Setup VersionInfo=1.1.20、ZIP current.txt=1.1.20、426 entries；npm test 276 pass / check / check:links / build:examples / source check / check:release full 通过；dry-run 候选升级 1.1.19→1.1.20 EXIT=0，官方 loaded3 + ctx.env 1.1.20，OO 0.22.4 + alpha.17 loaded5 + betterncm.env 通过。
- 1.1.19：Release run 51745290537 / dry-run 51744734965，tag `v1.1.19` → ab9b735，`update.json` 由 628c3d0 推回，发布于 2026-12-25T07:14:51Z；最终资产 Setup 63976a92…（51,063,200 B）/ ZIP b6599d76…（61,150,085 B）/ SHA256SUMS.txt 2ec06651…（186 B）与 update.json digest 一致；buildCommit ab9b735、Setup VersionInfo=1.1.19、ZIP current.txt=1.1.19、425 entries；npm test 273 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.19 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=ab9b735、installMode=installer、appDirs 仅 1.1.19、原 3 插件 loaded、update/check current=latest=1.1.19 / updateAvailable=false。
- 1.1.20（dry-run）：Release dry-run run `51902524810` success（head `20e23c4`）；候选 ZIP `310e6b52…`（61,153,434 B）/ Setup `9339ea06…`（51,061,901 B）/ SHA256SUMS.txt `9009b63a…`（186 B）；buildCommit 20e23c4；本机 1.1.19→1.1.20 EXIT=0。
- 1.1.19（dry-run）：Release workflow run `51744734965` success（guard+build；head `6b9d170`）；候选 ZIP `3643f114…`（61,149,561 B）/ Setup `bc7572ec…`（51,063,720 B）/ SHA256SUMS.txt `9962b728…`（186 B）；buildCommit `6b9d170`、Setup VersionInfo=1.1.19、ZIP current.txt=1.1.19、425 entries、`check-release --manifest` 通过；本机 1.1.18→1.1.19 Setup EXIT=0（current=1.1.19，appDirs 清理到仅 1.1.19；`app/info` runtimeVersion=1.1.19 / buildCommit=6b9d170 / installMode=installer；client 3.1.44.205670 attached、原 3 插件 loaded）；发布前 update/check current=1.1.19 / latest=1.1.18 / updateAvailable=false。
- 1.1.18：Release run 51702229350 / dry-run 51701626723，tag `v1.1.18` → 90021c2，`update.json` 由 0c762da 推回，发布于 2026-12-25T01:34:08Z；最终资产 Setup d1d7b455…（51,055,969 B）/ ZIP fe80eab2…（61,142,836 B）/ SHA256SUMS.txt 68368d7a…（186 B）与 update.json digest 一致；buildCommit 90021c2、Setup VersionInfo=1.1.18、ZIP current.txt=1.1.18、423 entries；npm test 270 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.18 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=90021c2、installMode=installer、appDirs 仅 1.1.18、原 3 插件 loaded、update/check current=latest=1.1.18 / updateAvailable=false；已同步 ExtraNCM-plugins da12226（Pages 51702902360，schema-showcase 1.2.0 2,947 B sha256 317b6be5…）。
- 1.1.18（dry-run）：Release workflow run `51701626723` success（guard+build；head `71c3a01`）；候选 ZIP `a7319c61…`（61,142,279 B）/ Setup `848041ee…`（51,057,938 B）/ SHA256SUMS.txt `88198918…`（186 B）；buildCommit `71c3a01`、Setup VersionInfo=1.1.18、ZIP current.txt=1.1.18、423 entries、`check-release --manifest` 通过；本机 1.1.17→1.1.18 Setup EXIT=0（current=1.1.18，appDirs 清理到仅 1.1.18；`app/info` runtimeVersion=1.1.18 / buildCommit=71c3a01 / installMode=installer；client 3.1.44.205670 attached、原 3 插件 loaded）；发布前 update/check current=1.1.18 / latest=1.1.17 / updateAvailable=false。
- 1.1.17：Release run 51694812500 / dry-run 51694245186，tag `v1.1.17` → 92fbf2f，`update.json` 由 4a8cc52 推回，发布于 2026-12-25T00:36:59Z；最终资产 Setup 09f560fb…（50,851,859 B）/ ZIP 91de6212…（60,931,348 B）/ SHA256SUMS.txt 14ebc7c2…（186 B）与 update.json digest 一致；buildCommit 92fbf2f、Setup VersionInfo=1.1.17、ZIP current.txt=1.1.17、418 entries；npm test 268 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.17 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=92fbf2f、installMode=installer、appDirs 仅 1.1.17、原 3 插件 loaded、update/check current=latest=1.1.17 / updateAvailable=false。
- 1.1.17（dry-run）：Release workflow run `51694245186` success（guard+build；head `dc121aa`）；候选 ZIP `82debb87…`（60,930,754 B）/ Setup `ea7336fb…`（50,849,410 B）/ SHA256SUMS.txt `61b273fd…`（186 B）；buildCommit `dc121aa`、Setup VersionInfo=1.1.17、ZIP current.txt=1.1.17、418 entries、`check-release --manifest` 通过；本机 1.1.16→1.1.17 Setup EXIT=0（current=1.1.17，appDirs 清理到仅 1.1.17；`app/info` runtimeVersion=1.1.17 / buildCommit=dc121aa / installMode=installer；切 extrancm 后 client attached、原 3 插件 loaded）；发布前 update/check current=1.1.17 / latest=1.1.16 / updateAvailable=false。
- 1.1.16：Release run 51326435162 / dry-run 51325884882，tag `v1.1.16` → bd122c5，`update.json` 由 f0ce48d 推回，发布于 2026-12-23T12:00:40Z；最终资产 Setup 7070f77b…（50,658,657 B）/ ZIP 4e641c71…（60,727,591 B）/ SHA256SUMS.txt 056a8cbc…（186 B）与 update.json digest 一致；buildCommit bd122c5、Setup VersionInfo=1.1.16、ZIP current.txt=1.1.16、412 entries；npm test 263 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.16 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=bd122c5、installMode=installer、appDirs 仅 1.1.16、原 3 插件 loaded、update/check current=latest=1.1.16 / updateAvailable=false。
- 1.1.16（dry-run）：Release workflow run `51325884882` success（guard+build；head `625c236`）；候选 ZIP `a13f02b6…`（60,727,108 B）/ Setup `8191b377…`（50,655,541 B）/ SHA256SUMS.txt `ba04220d…`（186 B）；buildCommit `625c236`、Setup VersionInfo=1.1.16、ZIP current.txt=1.1.16、412 entries、`check-release --manifest` 通过；本机 1.1.15→1.1.16 Setup EXIT=0（current=1.1.16，appDirs 清理到仅 1.1.16；`app/info` runtimeVersion=1.1.16 / buildCommit=625c236 / installMode=installer；原 3 插件 loaded）；发布前 update/check current=1.1.16 / latest=1.1.15 / updateAvailable=false。
- 1.1.15：Release run 51310596753 / dry-run 51309875156，tag `v1.1.15` → d009843，`update.json` 由 31fe7e1 推回，发布于 2026-12-23T10:36:11Z；最终资产 Setup 6561b756…（50,650,457 B）/ ZIP 3ed7fe53…（60,724,989 B）/ SHA256SUMS.txt 7d96c101…（186 B）与 update.json digest 一致；buildCommit d009843、Setup VersionInfo=1.1.15、ZIP current.txt=1.1.15、412 entries；npm test 262 pass / check / check:links / build:examples / source check / check:release full 通过；1.1.15 候选升级 EXIT=0，最终 Setup 覆盖重装后 app/info buildCommit=d009843、installMode=installer、appDirs 仅 1.1.15、原 3 插件 loaded、update/check current=latest=1.1.15 / updateAvailable=false。
- 1.1.15（dry-run）：Release workflow run `51309875156` success（guard+build；head `b65e8b4`）；候选 ZIP `c4ad347f…`（60,724,455 B）/ Setup `4b0ba440…`（50,651,151 B）/ SHA256SUMS.txt `57553241…`（186 B）；buildCommit `b65e8b4`、Setup VersionInfo=1.1.15、ZIP current.txt=1.1.15、412 entries、`check-release --manifest` 通过；本机 1.1.14→1.1.15 Setup EXIT=0（current=1.1.15，appDirs 清理到仅 1.1.15；`app/info` runtimeVersion=1.1.15 / buildCommit=b65e8b4 / installMode=installer；原 3 插件 loaded）；发布前 update/check current=1.1.15 / latest=1.1.14 / updateAvailable=false。
- 1.1.14（dry-run）：Release workflow run `51253302185` success（guard+build；head `f917133`）；候选 ZIP `48cb947c…`（60,716,234 B）/ Setup `ea69ebf5…`（50,647,339 B）/ SHA256SUMS.txt `fc480ef9…`（186 B）；buildCommit `f917133`、Setup VersionInfo=1.1.14、ZIP current.txt=1.1.14、412 entries、`check-release --manifest` 通过；本机 1.1.13→1.1.14 Setup EXIT=0（current=1.1.14，appDirs 清理到仅 1.1.14；`app/info` runtimeVersion=1.1.14 / buildCommit=f917133 / installMode=installer，`pluginsDir` 为真实 `%LOCALAPPDATA%\ExtraNCM\plugins`；原 3 插件 loaded）；发布前 update/check current=1.1.14 / latest=1.1.13 / updateAvailable=false；升级后 `npm run smoke` 16/17（runtime-report 首次上报时序，随后 loaded 3 稳定；page/boot-mask/theme/rnp/v2 通过）。
- 1.1.13：Release run 51094068371 / dry-run 51088869287，tag `v1.1.13` → 177cdf3，`update.json` 由 17b3491 推回，2026-12-22T15:22:51Z；最终资产 Setup 954a494c…（48,516,456 B）/ ZIP 3d03d3f2…（58,350,236 B）/ SHA256SUMS.txt 29cbcd10…（186 B）与 update.json digest 一致；buildCommit 177cdf3、Setup VersionInfo=1.1.13；npm test 252 pass / check / check:links / build:examples / source check / check:release full 通过；官方客户端 3.1.44.205670 隔离真机 v2 config.schema 验收通过；本机 1.1.12→1.1.13 桌面安装 EXIT=0（appDirs 仅1.1.13；候选 build80fd09e → 最终 Setup 覆盖后 buildCommit 177cdf3；update/check current=latest=1.1.13）；官方原 2 插件 loaded；OO adapter alpha15 loaded5/injected=true。
- 1.1.12：Release run 51082185656 / dry-run 51076911879，tag `v1.1.12` → 4a3083c，`update.json` 由 3ae37ff 推回，2026-12-22T14:32:10Z；最终资产 Setup e8663209…（48,442,150 B）/ ZIP dedf08d7…（58,266,719 B）/ SHA256SUMS.txt c457cdb8…（186 B）与 update.json digest 一致；buildCommit 4a3083c、Setup VersionInfo=1.1.12；npm test 248 pass / check / check:links / build:examples / source check / check:release full 通过；本机 1.1.11→1.1.12 桌面安装 EXIT=0（appDirs 仅1.1.12；候选 build96c289d → 最终 Setup 覆盖后 buildCommit 4a3083c；update/check current=latest=1.1.12）；OO adapter alpha15 loaded5/injected=true；最终 1.1.12 实机右键菜单只剩文本编辑项。
- 1.1.11：Release run 51060173210 / dry-run 51058921878，tag `v1.1.11` → 258a279，`update.json` 由 9c8f97c 推回，2026-12-22T12:47:06Z；最终资产 Setup eccbd3ce…（48,435,773 B）/ ZIP b1b21792…（58,264,607 B）/ SHA256SUMS.txt d0c75550…（186 B）与 update.json digest 一致；buildCommit 258a279、Setup VersionInfo=1.1.11；npm test 247 pass / check / check:links / build:examples / source check / check:release full 通过；本机 1.1.10→1.1.11 桌面安装 EXIT=0（appDirs 仅1.1.11；config/plugins 保留；候选 build a7b4ec9 → 最终 Setup 覆盖后 buildCommit 258a279；update/check current=latest=1.1.11）；alpha.14→alpha.15 loaded5/injected、boot mask 0/5→5/5 hidden。
- 1.1.10：Release run 51009864958 / dry-run 51008181410，tag `v1.1.10` → 805b903，`update.json` 由 9e2e874 推回，2026-12-22T08:27:26Z；最终资产 Setup 2a9767a3…（48,434,499 B）/ ZIP ce917f4b…（58,251,192 B）/ SHA256SUMS.txt 67fb1629…（186 B）与 update.json digest 一致；buildCommit 805b903、Setup VersionInfo=1.1.10；发布前 npm test 245 pass / check / check:links / build:examples / source check 通过；`npm run check:release` full 通过；本机 1.1.9→1.1.10 桌面安装 EXIT=0（appDirs 仅 1.1.10；config/plugins 保留；候选 build a1a9bf0，最终 Setup 覆盖后 buildCommit 805b903；update/check current=latest=1.1.10）；alpha.13→alpha.14 loaded5/injected、boot mask 0/5→5/5 hidden。

- 1.1.9：Release run 50964365097 / dry-run 50961577530，tag `v1.1.9` → 6eaa541，`update.json` 由 2d91c2d 推回，2026-12-22T03:37:43Z；最终资产 Setup b246d004…（48,427,210 B）/ ZIP 1ba35805…（58,243,983 B）/ SHA256SUMS.txt 3fda5c93…（184 B）与 update.json digest 一致；buildCommit 6eaa541、Setup VersionInfo=1.1.9；发布前 npm test 240 pass / check / check:links / build:examples / source check 通过；`npm run check:release` full 通过；本机 1.1.8→1.1.9 桌面 Setup EXIT=0（关闭旧 manager，appDirs 仅 1.1.9；config/plugins 保留；app/info runtimeVersion=1.1.9 / buildCommit=6586773 / installMode=installer）；发布后最终 Setup 覆盖重装通过（buildCommit=6eaa541，update/check current=latest=1.1.9 / updateAvailable=false）。

- 1.1.8：Release run 50823572923 / dry-run 50821292348，tag `v1.1.8` → da97ead，`update.json` 由 353a586 推回，2026-12-21T14:39:02Z；最终资产 Setup 2067b870…（48,419,193 B）/ ZIP a52eb43e…（58,238,025 B）/ SHA256SUMS.txt 5afd4245…（184 B）与 update.json digest 一致；buildCommit da97ead、Setup VersionInfo=1.1.8；发布前 npm test 239 pass / check / check:links / build:examples / source check 通过；`npm run check:release` full 通过；本机 1.1.7→1.1.8 桌面 Setup EXIT=0（旧 1.1.7 manager 窗口关闭后启动清理，appDirs 仅 1.1.8；config/plugins 保留；app/info runtimeVersion=1.1.8 / buildCommit=da97ead / installMode=installer；update/check current=latest=1.1.8 / updateAvailable=false；发布后最终 1.1.8 Setup 覆盖重装通过（app/info buildCommit=da97ead））。

- 1.1.7：Release run 50737464009 / dry-run 50736551920，tag `v1.1.7` → dbb916f，`update.json` 由 16a4799 推回，2026-12-21T05:46:23Z；最终资产 Setup 812b20ca…（48,419,458 B）/ ZIP 8424475c…（58,230,987 B）/ SHA256SUMS.txt e9cf1453…（184 B）与 update.json digest 一致；buildCommit dbb916f；发布前 npm test 239 pass / check / check:links / build:examples / source check 通过；`npm run check:release` full 通过；本机 1.1.6→1.1.7 桌面 Setup EXIT=0（appDirs 仅 1.1.7、config/plugins 保留、`app/info` runtimeVersion=1.1.7 / buildCommit=dbb916f / installMode=installer、`update/check` current=latest=1.1.7 / updateAvailable=false）；alpha.10 zip 覆盖并重启 OO 后 loaded5/error0、hijack applied1、comment-filter ready、pendingHijackRestart=[]。

- 1.1.6：Release run 50641872021 / dry-run 50640469344，tag `v1.1.6` → 53c3382，`update.json` 由 53d415b 推回，2026-12-20T15:14:42Z；最终资产 Setup c5a4405a…（48,413,119 B）/ ZIP 1405910a…（58,221,571 B）/ SHA256SUMS.txt f5950252…（184 B）与 update.json digest 一致；buildCommit 53c3382；发布前 npm test 238 pass / check 161 文件 / links 76 文件 / build:examples / source check 通过；本机 1.1.5→1.1.6 Setup EXIT=0（appDirs 仅 1.1.6；config/plugins 保留；app/info runtimeVersion=1.1.6 / buildCommit=53c3382 / installMode=installer；update/check current=latest=1.1.6 / available=false）；manager UI 详情 Hijack 行显示 `RefinedNowPlayingNext::redux-dispatch-hook` + 声明 Hijack 2 条（1.1.5 误报已消失）。
- 1.1.5：Release run 50577010892 / dry-run 50576742497，tag `v1.1.5` → 47adf2d，`update.json` 由 adc8487 推回，2026-12-20T03:45:33Z；最终资产 Setup cde9cf28…（48,395,573 B）/ ZIP da6ff751…（58,207,404 B）/ SHA256SUMS.txt 32630f02…（184 B）与 update.json digest 一致；buildCommit 47adf2d、Setup VersionInfo 1.1.5、ZIP 398 entries、含 scripts/focus-client.ps1；发布前 npm test 238 pass / check 161 文件 / links 75 文件 / build:examples / source check 通过；dry-run 候选 update.json/SHA256SUMS/release-notes/Setup VersionInfo 已核对；2026-12-20 本机用最终 Setup 从 1.1.3 静默升级到 1.1.5：EXIT=0，current/卸载注册表=1.1.5，app/1.1.3 旧目录已清理，config/plugins 保留，app/info runtimeVersion=1.1.5 / buildCommit=47adf2d，update/check current=latest=1.1.5 / available=false；安装版 host --manager 启动后 OO alpha.7 loaded 5，open-config 单插件页与 showClientPanel→manager-link→reload→「插件」面板 smoke 通过。
- 1.1.4：Release run 50492772794 / dry-run 50492368785，tag `v1.1.4` → 9d5b86d，`update.json` 由 4918b68 推回，2026-12-19T13:27:06Z；最终资产 Setup c603ad4a…（48,383,875 B）/ ZIP 69e35eee…（58,194,097 B）/ SHA256SUMS.txt a23afd3f…（184 B）与 update.json digest 一致；buildCommit 9d5b86d、Setup VersionInfo 1.1.4、ZIP 397 entries；源码管理器重启后 app/info 1.1.4、update/check current=latest=1.1.4 / available=false；发布前 npm test 228 pass / check 158 文件 / links 75 文件；本轮未跑安装器内 1.1.3→1.1.4 升级 smoke 与安装版 smoke。
- 1.1.3：Release run 50076620179 / dry-run 50076158881，tag `v1.1.3` → 8c74f23，`update.json` 由 8759f37 推回，2026-12-17T14:34:19Z；最终资产 Setup bf4ff377…（28,248,484 B）/ ZIP b481af60…（37,373,017 B）与 update.json digest 一致；buildCommit 8c74f23、Setup VersionInfo 1.1.3；本机 1.1.2→1.1.3 管理器内更新通过（update-state at 2026-12-17T14:36:26.394Z；current/app/注册表=1.1.3；旧 app 清理；host 1.1.3；update/check current=latest=1.1.3）；安装版 3.1.44 + 2 插件 smoke 17/17；3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17；
- 1.1.2：Release run 49980174820 / dry-run 49979905540，tag `v1.1.2` → 6d772cc，`update.json` 由 2298eff 推回，2026-12-17T05:03:10Z；最终资产 Setup 70a80f45…（28,244,397 B）/ ZIP 83090dcb…（37,364,777 B）与 update.json digest 一致；buildCommit 6d772cc、Setup VersionInfo 1.1.2；本机 1.1.1→1.1.2 管理器内更新通过（update-state at 2026-12-17T05:03:42.057Z；current/app/注册表=1.1.2；旧 app 清理；host 1.1.2；update/check current=latest=1.1.2）；安装版源管理 API 实测（4 内置 builtIn、Leafmy 更名+main、无效源 404 拒绝、内置重复拒绝）；npm test 209、check 153、links 71、check:release full 通过；
- 1.1.1：Release run 49961227082 / dry-run 49960998624，tag `v1.1.1` → d2a84c5，`update.json` 由 ccb4add 推回，2026-12-17T02:42:44Z；最终资产 Setup 4dd4c669…（28,241,202 B）/ ZIP 459d8879…（37,359,977 B）与 update.json digest 一致；buildCommit d2a84c5、Setup VersionInfo 1.1.1；本机 1.1.0→1.1.1 管理器内更新通过（update-state at 2026-12-17T02:43:20.160Z；current/app/注册表=1.1.1；旧 app 清理；host 1.1.1；update/check current=latest=1.1.1）；安装版三个 exe FileVersion=1.1.1.0 / ProductVersion=1.1.1；helper 真机 visible_count=0 / MainWindowHandle=0；npm test 201、check 150、links 71、check:release full 通过；
- 1.1.0：Release run 49842756032 / dry-run 49841570168，tag `v1.1.0` → ecb21c7，`update.json` 由 40f4645 推回，2026-12-16T16:14:23Z；最终资产 Setup facc3579…（28,240,613 B）/ ZIP 61b518d7…（37,355,046 B）与 update.json digest 一致；buildCommit ecb21c7、Setup VersionInfo 1.1.0、包内含 app/1.1.0/scripts/*.ps1；本机 1.0.6→1.1.0 管理器内更新通过（update-state at 2026-12-16T16:15:23.844Z；current/app/注册表=1.1.0；旧 app 清理；host 1.1.0 + ecb21c7；update/check ok）；安装版「打开日志目录」实测 Explorer 置前（via:newwindow、hwnd 9376098、前台 CabinetWClass 为 ExtraNCM\logs）；local.net 隔离真机 E2E 通过；npm test 198、check 147、links 71、check:release full 通过；
- 1.0.6：候选 1.0.6 隔离宿主 `update/check` 已恢复 ok（latest=1.0.5 时 no update）；最终资产 buildCommit=3aa6880、Setup VersionInfo=1.0.6；**本机 1.0.5→1.0.6 管理器内更新验证通过**（1.0.5 自身 fake-IP 校验回归导致 check/download 失败，先临时放宽本机 1.0.5 net 校验完成更新；安装后 1.0.6 net.mjs 为正式版，`update/check` ok / current=latest=1.0.6 / available=false；current/app/注册表=1.0.6、旧 app 清理）。**手工安装器验证注意：把安装包复制到桌面后再运行，不要从仓库 runtime/dist 路径或自动化终端直接启动（见 [AGENTS.md](../../AGENTS.md)）。**
- 1.0.5：候选便携版隔离 smoke（版本 1.0.5、buildCommit a6aa8ff、snapshot OK、About 页正常）；候选 Setup VersionInfo=1.0.5；本机 1.0.4→1.0.5 管理器内更新成功（current/app/注册表=1.0.5、host a6aa8ff）；**随后 update/check 在 fake-IP 代理 DNS（198.18.2.190）下报 private address not allowed，1.0.6 修复**；
- 1.0.4：图标透明留白修复后重导全部资源；候选便携版隔离验证通过（版本 1.0.4、buildCommit aa5fdce、关于页无标题图标、favicon/版权/B站按钮正常）；候选管理器/启动器 exe 32px 图标 bbox 32×32、实色 93.8%（修复前 30×30 / 73.4%，网易云 95.3% / B站 94.5%）；候选 Setup VersionInfo=1.0.4、程序图标保持 Inno 默认；**本机 1.0.3→1.0.4 管理器内更新验证通过**（update-state 1.0.4/previous 1.0.3、current/app/注册表=1.0.4、host 1.0.4 + buildCommit aa5fdce、update/check current=latest、旧 app 清理；安装版 exe 32px 图标 bbox 32×32 / 实色 93.8%；升级前插件目录已为空（非更新删除），未做插件保留验证）；
- 1.0.3：候选便携版隔离验证通过（版本 1.0.3、构建提交 a7d6acd、可跳转 commit、关于页无标题图标、favicon/版权 wmrasw/B站按钮、build-info 打包）；候选 Setup VersionInfo=1.0.3、Setup 程序图标 Inno 默认/向导右上角新图标/管理器与启动器新 ENCM 图标已抽取确认；**本机 1.0.2→1.0.3 管理器内更新验证通过**（update-state 1.0.3/previous 1.0.2、current/app/注册表=1.0.3、host 1.0.3 + buildCommit a7d6acd、update/check current=latest、旧 app 清理、管理器新图标窗口正常；升级前用户插件目录已为空（非更新删除），未做插件保留验证）；
- 用 Release 候选/正式 Setup 在本机验证 1.0.1 → 1.0.2 升级（管理器输入卡死修复 + 状态同步统一）；候选便携版 1.0.2 隔离验证通过（管理器菜单 flags 全程 0x0、状态同步 E2E、安装器 VersionInfo=1.0.2）；**本机 1.0.1→1.0.2 管理器内更新验证通过**（update-state 1.0.2/previous 1.0.1、current/app/注册表=1.0.2、插件/配置保留、注入与安装版 smoke 16/17、管理器 flags 0x0）；历史 1.0.0 → 1.0.1 管理器内更新已验证；
- 历史：用 Release 候选/正式 Setup 在本机验证 1.0.0 → 1.0.1 升级（`current.txt`、卸载注册表版本、app 目录、插件/配置保留）；**1.0.0→1.0.1 管理器内更新已于 2026-12-16 验证通过**（`update-state.json`、`update-setup.log`、注册表/current=1.0.1、插件与配置保留、update/check current=latest、安装版 smoke 16/17）；1.0.1 候选安装器 VersionInfo=1.0.1、候选便携版隔离启动已验；历史 0.14.0 → 1.0.0 已于 2026-12-16 手工验证；
- 干净 Windows 上安装/注入/插件/卸载一次（1.0.0 已于 2026-12-16 干净 VM 验收通过）；
- 测试 WebView2 缺失时的下载页、进度和取消，以及卸载时保留/删除用户数据分支（历史 0.8.0 干净 VM 验收；1.0.0 未单独重跑）；
- 从“网易云音乐（ExtraNCM）”快捷方式启动，确认注入和插件加载；
- 关闭网易云，确认 host 在约 45 秒后退出；
- 从安装器快捷方式重新打开管理器；
- 便携版解压运行一次（隔离 `LOCALAPPDATA`）；
- 卸载后确认快捷方式和程序目录清理，用户数据按提示保留/删除；
- 3.1.41 / FM/语音/一起听 / 十插件环境 smoke 如未运行，需在 STATUS/Release notes 如实列为未覆盖。

## 脚手架 npm 发布（独立于框架 Release）

`create-extrancm-plugin` 是独立 npm 包（`packages/create-extrancm-plugin`），**不随 GitHub Release workflow 自动发布**；模板或打包器有变化时单独发布：

1. 更新 `packages/create-extrancm-plugin/package.json` 版本，并同步 `CHANGELOG` 与开发/发布文档中的版本说明；
2. 运行 `npm run check`、`npm test`（含 `test/scaffold*.test.mjs`）；
3. 执行 `cd packages/create-extrancm-plugin && npm pack --pack-destination ../../runtime/npm-pack-test`，检查 tarball 文件列表（`bin/`、`types/`、`index.mjs`、`pack.mjs`、README/LICENSE），并把 tarball 装到临时目录，用生成的 CLI 创建一次模板并打包验证；
4. 确认 `npm whoami` 为发布者；在**交互终端**执行 `npm publish --access public` 并完成 2FA（非交互终端会得到 `EOTP`）；npm 可能提示包正在处理，等 registry 出现新版本；
5. 验证：`npm view create-extrancm-plugin version dist-tags`、`npm view create-extrancm-plugin@<version> dist.shasum dist.integrity`，并 `npm pack create-extrancm-plugin@<version>` 解包确认模板包含新 API；
6. 回填 [STATUS.md](../STATUS.md) 与本记录。

发布记录：

- 0.1.1（2026-12-10）：早期脚手架；1.0.0 未发布到 npm；
- 1.0.1（2026-12-16）：`theme`/`player`/`combo` 模板现代化；tarball `create-extrancm-plugin-1.0.1.tgz`（21.5 kB，8 文件），shasum `395f1fa8103c3478638a69976c07039d237774ea`，`npm view` latest=`1.0.1`；registry 解包确认新模板 API；框架 1.0.1 已于 2026-12-16 发布（tag `v1.0.1`，Release run 49748041816）。

## 无代码签名

当前条件不允许代码签名，因此：

- 安装器和便携包都可能触发 SmartScreen；
- 文档和 UI 不承诺“已签名”或“无警告”；
- 发布说明需要写明未签名；
- 更新器校验 HTTPS 下载和 SHA256；不做独立清单签名，信任 GitHub 发布源（见 SECURITY.md）。

## 升级策略

### 安装版

安装版升级必须运行新版 Inno 安装器：

~~~text
下载 ExtraNCM-Setup-<new>.exe
→ 校验 SHA256
→ 停止 host / 管理器
→ /SILENT 安装（显示 Inno 进度窗口）
→ 新安装器更新注册表、卸载信息、快捷方式和文件
~~~

不能只替换 `app/` 文件；否则 Inno 的注册表版本、卸载信息和文件清单会与实际不一致。安装器/便携版不内置示例插件包；示例需单独安装或更新（`player-takeover` 2.0.0 需替换 0.14 的 1.0.0）。

### 便携版

便携版升级：

~~~text
解压 app/<new-version>
→ 修改 current.txt
→ 重启 ExtraNCM.exe
~~~

便携版没有注册表状态，适合直接切换版本。

## 更新

M2.2 已实现：

- 根目录 [`update.json`](../../update.json) 提供版本、通道、更新说明和 installer/portable 包元数据；
- host 默认读取 `https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/update.json`；
- `GET /api/update/check` 检查版本；`POST /api/update/download` 下载，`GET /api/update/download/status` 轮询，`POST /api/update/download/cancel` 取消；
- 下载完成后校验文件大小和 SHA256；
- 便携版：解压 `app/<version>`、切换 `current.txt`、启动新版本并重启管理器；
- 安装版：启动器复制到临时目录运行新版 Setup，先停止 host/manager/helper，再用 `/SILENT /SUPPRESSMSGBOXES /NORESTART /FORCECLOSEAPPLICATIONS /NOCANCEL /LOG` 运行 Inno，失败恢复旧 `current.txt`；
- 客户端运行中更新：管理器显示内联提示，不强制关闭客户端；更新后 host 自动发现客户端 CDP 端口并尝试重新附加；
- 更新成功后新 host 延迟 8 秒清理旧 `app/<version>`、暂存和旧备份目录；
- 不提供自动回滚；
- 更新失败写入 `%LOCALAPPDATA%\ExtraNCM\update-setup.log` 和 `update-error.txt`，管理器重启后提示。

本地调试更新可用 `EXTRANCM_UPDATE_FILE` / `--update-file` 指向测试 manifest，或用 `EXTRANCM_UPDATE_URL` / `--update-url` 指定测试源；测试 manifest 不提交。

## 发布步骤

1. 完成 `CHANGELOG.md` 的 `[x.y.z] - YYYY-MM-DD` 段；
2. 同步版本号与事实源文档，运行 `npm run check`、`npm test`、`npm run check:links`、`npm run build:examples`、`node scripts/check-release.mjs --source --expect-version x.y.z`；
3. 若示例/示例 README 有改动：按下方“示例同步”同步到 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) 的 `examples/`，跑 `npm run check && npm run build`，提交推送并确认 Pages 的 `examples.json` 更新；
4. 提交本仓库版本（DCO `-s`）并推送，等 CI + Windows build 绿；
5. 触发 `release.yml` dry-run（或 `release-dry-run.yml`），下载候选产物核对 `update.json`/`SHA256SUMS.txt`/`release-notes.md`，用候选 Setup 做升级与便携验证；
6. 确认 master 未移动且 tag 不存在，触发 `release.yml`（`dry_run=false`）；build 完成后在 Actions 批准 `release` environment，监控 publish 五步；
7. 发布后核验 tag 指向版本提交、Release 非 draft 双资产 + `SHA256SUMS.txt` digest 与候选一致、根 `update.json` 已切换到新版本；
8. 运行 `npm run check:release`；回填 `release.md` 的 run id、`STATUS.md` 的发布/升级/验证记录、`README.md` 验证行、`roadmap.md` 1.0 状态；
9. 提交文档回填（`-s`）并推送；发布后清理临时 RC/测试预发布。

## 示例同步（ExtraNCM-plugins）

ExtraNCM-plugins 是官方插件仓库与 Pages 市场源：`plugins/` 进入市场索引，`examples/` 不进入市场，但由 Pages 构建为 `examples/examples.json` 与可下载 `.plugin`。

- 示例源在本仓库 `docs/plugin/examples/`；示例变化时同步到 ExtraNCM-plugins 的 `examples/`（源内相对链接改为主仓库绝对 GitHub/raw 地址），本地 `npm run check && npm run build` 验证后提交推送；
- 主仓库 README / 示例文档必须保留 ExtraNCM-plugins 仓库、市场源与 `examples.json` 入口，避免示例只在框架仓库、用户找不到安装包；
- 1.0.0 同步记录：ExtraNCM-plugins commit `98a16e3`（`theme-accent` 2.0.0、`player-takeover` 2.0.0、`background-picker` 1.0.0 等 7 个示例；移除早期脚手架生成的 `theme-example`/`player-example`）；Pages workflow run `49576121736` success；已从 Pages 实测下载 7 个 `.plugin`（sha256/size 与 `examples.json` 一致）并在安装版 1.0.0 中逐个安装/加载验证；
- 下载：[examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)；市场源：[https://wmrasw.github.io/ExtraNCM-plugins/](https://wmrasw.github.io/ExtraNCM-plugins/)；仓库：[wmrasw/ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)。
