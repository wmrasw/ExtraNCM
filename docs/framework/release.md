# 发行与版本升级

> 本文记录 ExtraNCM 的版本、构建产物、发版检查和升级策略。
> 当前状态以 [STATUS.md](../STATUS.md) 为准。

## 版本

- 使用 semver：`MAJOR.MINOR.PATCH`；
- 未发布改动先进入 `CHANGELOG.md` 的 `[Unreleased]`；
- 发版时把 `[Unreleased]` 改为 `[x.y.z] - YYYY-MM-DD`；
- 同步 `package.json`、`packaging/ExtraNCM.iss` 的默认版本和文档中的当前版本；
- Git tag 使用 `vX.Y.Z`。

0.6.1 为当前发布版本（0.6.0 的许可证补丁）。

## 产物

~~~text
dist/ExtraNCM-<version>-win-x64.zip          便携版
dist/portable/ExtraNCM-<version>-win-x64/   便携版解压目录
dist/installer/ExtraNCM-Setup-<version>.exe  per-user 安装器
~~~

CI 的 Windows build 会上传：

- `extrancm-portable`
- `extrancm-installer`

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
- 更新器后续必须至少校验 HTTPS 下载和 SHA256。

## 升级策略

### 安装版

安装版升级必须运行新版 Inno 安装器：

~~~text
下载 ExtraNCM-Setup-<new>.exe
→ 校验
→ 停止 host / 管理器
→ /VERYSILENT 安装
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

## 更新与回滚

M2.2 计划：

- `update.json` 提供版本、安装版 URL/SHA256/大小、便携版 URL/SHA256/大小；
- 管理器检查更新；
- 安装版下载 Setup，校验后交给 Inno 静默升级；
- 便携版下载 ZIP，校验后切 `current.txt`；
- 安装版保留上一版安装器用于回滚；
- 便携版保留旧 `app/<version>`，通过 `current.txt` 回滚；
- 更新失败时恢复旧 `current.txt` / 重新运行旧版安装器。

更新器尚未实现，当前升级为手动。

## 发布步骤

1. 完成 `CHANGELOG.md`；
2. 更新版本号；
3. 执行自动/手动检查；
4. 构建便携版和安装器；
5. 提交并以 DCO 签署；
6. 打 tag `vX.Y.Z` 并推送；
7. 创建 GitHub Release，上传 ZIP 和 Setup；
8. 在发布说明写明未签名、兼容客户端版本和已知限制；
9. 更新 `docs/STATUS.md` 的版本与 CI 状态。
