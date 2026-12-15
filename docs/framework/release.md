# 发行与版本升级

> 本文记录 ExtraNCM 的版本、构建产物、发版检查和升级策略。
> 当前状态以 [STATUS.md](../STATUS.md) 为准。

## 版本

- 使用 semver：`MAJOR.MINOR.PATCH`；
- 未发布改动先进入 `CHANGELOG.md` 的 `[Unreleased]`；
- 发版时把 `[Unreleased]` 改为 `[x.y.z] - YYYY-MM-DD`；
- 同步 `package.json`、`package-lock.json`、`packaging/ExtraNCM.iss` 的默认版本和文档中的当前版本（README / STATUS / COMPATIBILITY / 本页）；`npm run check:release:source` 会校验这些事实源版本一致，CI 已执行；
- Git tag 使用 `vX.Y.Z`。

0.14.0 为当前发布版本（2026-12-15 发布，tag `v0.14.0`，Release workflow run 49533862376）。

## 产物

~~~text
dist/ExtraNCM-<version>-win-x64.zip          便携版
dist/portable/ExtraNCM-<version>-win-x64/   便携版解压目录
dist/installer/ExtraNCM-Setup-<version>.exe  per-user 安装器
~~~

CI 的 Windows build 会上传：

- `extrancm-portable`
- `extrancm-installer`

## Actions 自动构建发布（dry-run 已实现）

已实现 `.github/workflows/release.yml`：`workflow_dispatch` 输入版本，`dry_run` 默认 true（只构建/校验/上传候选产物）；关闭 dry_run 且通过 `release` environment 审批后，才创建 tag、发布 Release，并在核对资产 digest 后最后提交 update.json。另有独立的 `release-dry-run.yml` 用于快速演练。

目标：不再手工构建/上传，发布只由一次手动触发的 GitHub Actions workflow 完成。

1. 维护者先在 master 完成版本号、CHANGELOG、文档版本同步并推送；
2. 手动触发 `release.yml`，输入版本号；workflow 校验输入、`package.json`、Inno AppVersion、CHANGELOG 一致；
3. 固定 Node/Inno Setup 版本，`npm ci`、`npm run check`、`npm test`、`npm run check:links`；
4. 构建 manager-host/helper/portable/installer，计算每个资产的 SHA256 和 size，并从 `CHANGELOG.md` 生成 `release-notes.md`；
5. 在验证过的 commit 上创建 tag `vX.Y.Z`，创建 Release 并上传 ZIP/Setup；
6. 校验 GitHub 资产 digest 与本地哈希一致后发布 Release；
7. 用资产哈希生成 `update.json`，作为最后一次提交推回 master；客户端在此之前仍看到旧版本，不会遇到“清单已更新但资产未上传”的 404；
8. 如果第 7 步失败，Release 已存在但 update.json 未切换：客户端保持旧版，手动补 update.json 即可，不会推送半成品。

注意：

- 不签独立更新清单；workflow 的权限与环境审批是核心控制；
- GitHub Actions token 只授予本次发布所需的最小 `contents: write`；
- 发布 workflow 不使用来自 PR 的代码；只接受已合并到 master 的版本提交；
- 需要 2FA、分支保护、tag 保护和 Release environment 审批。


## 发版检查

### 自动

~~~bash
npm ci
npm run check
npm test
npm run check:links
npm run build:portable
npm run build:installer
~~~

构建安装器需要 Inno Setup 6；构建时会下载 WebView2 Bootstrapper 作为静默安装 fallback。

### 手动

- 在干净 Windows 上安装/卸载一次；
- 测试 WebView2 缺失时的下载页、进度和取消；
- 从“网易云音乐（ExtraNCM）”快捷方式启动，确认注入和插件加载；
- 关闭网易云，确认 host 在约 45 秒后退出；
- 从安装器快捷方式重新打开管理器；
- 便携版解压运行一次；
- 卸载后确认快捷方式和程序目录清理，用户数据按提示保留/删除。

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
→ 校验
→ 停止 host / 管理器
→ /SILENT 安装（显示 Inno 进度窗口）
→ 新安装器更新注册表、卸载信息、快捷方式和文件
~~~

不能只替换 `app/` 文件；否则 Inno 的注册表版本、卸载信息和文件清单会与实际不一致。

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

1. 完成 `CHANGELOG.md`；
2. 更新版本号；
3. 执行 `npm run check`、`npm test`、`npm run check:release`；
4. 构建便携版和安装器；
5. 提交并以 DCO 签署；
6. 打 tag `vX.Y.Z` 并推送；
7. 创建 GitHub Release，上传 ZIP 和 Setup；
8. 先核对 GitHub 资产 sha256/size 与 update.json 一致，再更新 update.json；发布说明写明未签名、兼容客户端版本和已知限制；
9. 更新 `docs/STATUS.md` 的版本与 CI 状态；
10. 发布后删除临时 RC/测试预发布。
