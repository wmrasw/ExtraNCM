# ExtraNCM 0.8.0 验收记录

> 状态：RC2 已构建；安装版干净环境手工验收待执行。

## 候选版本

| 项 | 值 |
|---|---|
| 版本 | 0.8.0 |
| RC tag | `v0.8.0-rc.2` |
| 便携包 SHA256 | `5b2ad7a8c9371e13b9871ae5837a961f0d879692f24a725552c754c1cb771458` |
| 安装包 SHA256 | `92178ece5b57c315ad15892661acb83e632e572ce98fae46bfbe3a7687b354a3` |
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

- [ ] 干净 Windows 安装 0.7.4 基线；
- [ ] 设置 `EXTRANCM_UPDATE_URL` 指向 `update-rc.json`；
- [ ] 检查更新到 0.8.0；
- [ ] 下载并安装，确认 Inno 进度窗口可见；
- [ ] 管理器自动重启，版本显示 0.8.0；
- [ ] 桌面“网易云音乐（ExtraNCM）”仍为网易云图标；
- [ ] 更新失败场景显示 `update-setup.log` / `update-error.txt`；
- [ ] app 目录只保留 0.8.0。

### 便携版手工确认

- [ ] 管理器自动重启；
- [ ] 无灰屏/无 WebView2 数据目录占用错误；
- [ ] 关于页无回滚按钮；
- [ ] 插件和配置保留。

### 卸载

- [ ] 卸载 0.8.0；
- [ ] 快捷方式移除；
- [ ] 用户数据目录保留；
- [ ] 可重新安装。

## 结论

自动检查与便携版更新链路通过；安装版及干净环境手工项通过后，才能发布 `v0.8.0`。
