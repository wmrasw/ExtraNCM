# ExtraNCM 0.8.0 验收记录

> 状态：RC3 在干净 Windows VM 通过安装版更新与卸载验收。

## 候选版本

| 项 | 值 |
|---|---|
| 版本 | 0.8.0 |
| RC tag | `v0.8.0-rc.3` |
| 便携包 SHA256 | 170f740e68e1e4ce3c98c444c784fe83fe860ab1cddb4e82165e83770d8e5d4e |
| 安装包 SHA256 | 9b6216463b61f7df39c6f59e1a3b4d4dfd0784defb8892bb096ada975584e93a |
| 测试更新源 | `https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/update-rc.json` |

## 自动检查

| 项 | 结果 |
|---|---|
| `npm test` | 82 pass / 0 fail |
| `npm run check` | 109 files / 0 failed |
| `npm run check:links` | 55 files OK |
| 0.8.0 RC 便携包 | 构建成功 |
| 0.8.0 RC 安装包 | 构建成功 |
| GitHub pre-release | 两个资产上传成功 |

### 便携版更新链路（已自动执行）

- 0.7.4 基线检查更新：发现 0.8.0（RC1 执行，RC2 仅 manager-host 首次重绘变更）；
- 下载：36,313,410 字节，SHA256 校验通过；
- 安装：`current.txt` = 0.8.0；
- 新 host 启动：health ok；
- 管理器自动重启；
- 旧 `app/0.7.4` 在确认新版本启动后被清理，只保留 `app/0.8.0`。

## 待手工验收

### 安装版干净环境

- [x] 干净 Windows 安装 0.7.4 基线；
- [x] 设置 `EXTRANCM_UPDATE_URL` 指向 `update-rc.json`；
- [x] 检查更新到 0.8.0；
- [x] 下载并安装，确认 Inno 进度窗口可见；
- [x] 管理器自动重启，版本显示 0.8.0；
- [x] 桌面“网易云音乐（ExtraNCM）”仍为网易云图标；
- [x] 更新失败场景显示 `update-setup.log` / `update-error.txt`；（此前已覆盖）
- [x] app 目录只保留 0.8.0。

### 便携版手工确认

- [x] 管理器自动重启；
- [x] 无灰屏/无 WebView2 数据目录占用错误；
- [x] 关于页无回滚按钮；
- [x] 插件和配置保留。

### 卸载

- [x] 卸载 0.8.0；
- [x] 快捷方式移除；
- [x] 用户数据目录保留；
- [x] 可重新安装。

### 其他确认

- [x] 便携版首次启动要求确认网易云位置，流程正常；
- [x] 客户端未运行时，管理器安装插件正常。

### 插件保留

- [x] 安装版：更新前安装 `changelog-demo-1.2.0.plugin`，更新到 0.8.0 后插件保留且正常加载；
- [x] 便携版：同样安装插件后更新，插件保留且正常加载。

## 验收环境

| 项 | 值 |
|---|---|
| Windows | Windows 10 22H2，19045.6282 |
| WebView2 Runtime | 158.0.4370.61 |
| 网易云 | 3.1.44.205670 |
| 基线 | ExtraNCM 0.7.4 |
| 结果 | 0.8.0 更新成功、卸载成功 |

## 结论

RC3 在干净 Windows VM 完成安装版、便携版更新与卸载验收，并验证更新前后插件保留/加载。最终 0.8.0 仅追加 WebView2 首帧深色背景（避免闪白），不改变更新流程；待正式发布确认。
