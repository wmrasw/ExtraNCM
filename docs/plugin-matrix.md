# 插件兼容矩阵（2026-12-08）

> 测试环境：网易云 3.1.41.205564 / 注入器 + runtime / MaterialYou 已安装。

| 插件 | 版本 | 结果 | 说明 |
|---|---|---|---|
| RefinedNowPlayingNext | 3.0.2 | ✅ | 官方 3.x 续作；hijack 规则生效，RNP 页面正常 |
| LyricBar | 0.3.6 | ⏸ 已卸载 | 旧版依赖 `RefinedNowPlaying` 与 `#main-player` 锚点；不再做专用垫片，等待插件自身更新 3.x 适配 |
| MaterialYouTheme | v1.0.4（兼容构建） | ✅ | 官方 `material-u-theme-ncmv3` v1.0.8 的设置菜单在 3.1.41 不渲染，onConfig 按钮点不到 `#md-theme-setting-btn`；回退到 v1.0.4 兼容构建后设置面板可打开 |
| AppleNowPlaying | 0.5.67 | ✅（保存封面） | 真机调用 `AppleNowPlayingCoverSave.save()` 成功保存到图片目录；二进制 fs + app.exec 链路验证通过 |
| HideLyric | 1.1.3 | ✅（daemon） | 插件包内 `HideLyric.exe` 自动解包到 local/plugins；app.exec 启动 daemon，`/ping` 返回 200，进程正常运行 |
| AdvancedPlayBar | 1.3.0 | ✅（加载） | 加载正常 |
| TinyNCM | 1.0.3 | ✅（加载） | 入口 `./dist/main.js` 兼容后正常加载 |
| StyleSnippet | 0.2.2 | ⚠️ | 配置 UI 正常；`editor.html` 200、URL 正确；编辑器依赖 CEF `window.open`，且插件自身本地 snippet 路径有误；未做专用 popup 垫片，属插件侧限制 |

## 主题验证

- 安装第二个 3.x 主题（MD3E Glass）时，MaterialYouTheme 被自动移到 `_uninstalled`，主题互斥生效；
- 回滚 MaterialYouTheme 后发现会残留两个主题，已修复：回滚主题时自动停用其他主题，并加单测；

## 多 target 验证

- 通过 `desktop.create` 打开 `subApp.html?route=desktopLyric` 桌面歌词窗口；
- loader 识别 `subApp.html` target 并注入 runtime / 插件（目标页 loadedPlugins 11 个）；
- subApp 窗口 body 为 0 属客户端页面自身表现，注入链路已验证；窗口用 `/json/close` 关闭。

## 已知兼容缺口

1. StyleSnippet 配置 UI 的 `APP_CONF` 全局兼容已补；旧 pluginPath 文件读取仍建议后续观察；
2. ~~`betterncm.app.exec`~~（已实现，命令执行属于可信插件能力，非沙箱）；
3. ~~`app.getDataPath` / 完整 fs API~~（getDataPath 已有；本次补二进制 readFile/writeFile）；
4. 原生插件（native: true）暂不支持；
5. 全局热键（客户端失焦）仍待伴生钩子。
