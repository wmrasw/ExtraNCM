# 官方歌词控制 API（`betterncm.ncm.lyrics`）

> 基于客户端 3.1.41.205564 的原生命令封装；参数形状来自客户端自身调用点（clean-room：只对齐行为，未复制实现）。

## 1. API

| 方法 | 对应命令 | 参数 | 真机结果 |
|---|---|---|---|
| `setSlogan(text)` | `player.setLRCSlogan` | string | ✅ true |
| `setOffset(sec)` | `player.setOffset` | number | ✅ true |
| `setTotalTime(sec)` | `player.setTotalTime` | number | ✅（未在最终测试列表） |
| `setLineMode(bool)` | `player.setLineMode` | bool | ✅ true |
| `showHorizontal(bool)` | `player.showHorizontalLyric` | bool | ✅ true |
| `setTranslateMode(mode)` | `player.showTranslateLyric` | `'none' / 'translate' / 'roman'` | ✅ true |
| `setTextAlign([h,v])` | `player.setTextAlign` | 数组展开 | ✅ true |
| `setStatus(status)` | `setLRCEmpty / setMusicOnly / setLRCDJ` | `'empty' / 'lyric' / 'audio'` | ✅ true |
| `setLock(bool)` | `player.setLock` | bool | ✅（单测列表 true） |
| `setColor(value)` | `player.setLRCColor` | 数组展开 | ⚠️ 返回 false（需要桌面歌词窗口处于激活/有效状态，或值形状不同） |
| `setFont([family, weight, size])` | `player.setLRCFont` | 数组展开 | ⚠️ 返回 false（同上） |
| `setTopMost(bool)` | `player.setDesktopLyricTopMost` | bool | ⚠️ 返回 false（桌面歌词未开启时） |
| `setLyrics(data)` / `setInfo(data)` | `player.setLyrics` / `setInfo` | 客户端歌词数据结构 | 未验证形状 |
| `renderPreview(font, imagePath)` | `player.renderLRCImage` + `RenderLRCImageResult` | — | 未验证（事件通道） |
| `onAction(cb)` | `desktoplyricaction` | — | 返回取消订阅函数 |
| `onMousewheel(cb)` | `desktopmousewheel` | — | 返回取消订阅函数 |
| `onFontSize(cb)` | `FontSize` | — | 返回取消订阅函数 |
| `call(name, args)` | 任意 player/app 命令 | — | 原始通道 |

## 2. 使用建议

- 默认歌词增强走这些命令，不要自绘桌面歌词；
- `color/font/topMost` 在桌面歌词窗口未开启时可能返回 false，插件应先确保桌面歌词已开启（用户操作或后续补命令）；
- `setTranslateMode` 的参数是字符串枚举，不是 bool；
- 事件订阅返回取消函数，插件卸载时应调用（后续插件清理机制会统一处理）。
