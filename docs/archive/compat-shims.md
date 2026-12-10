> **历史记录**：记录已移除的 DOM 垫片，不再代表当前实现。

# 旧插件 DOM 垫片（已移除）

## 历史

3.1.41 移除了部分 2.x DOM 锚点（例如 `#main-player`），旧版 LyricBar 0.3.6 会等待 `#main-player` 后才挂载 UI。
曾用 `data/dom-anchors.json` + 运行时隐藏元素补过 `#main-player` 锚点。

## 移除原因

- 这是专门为旧 LyricBar 擦屁股的垫片；
- 新版 LyricBar 应由插件自身适配 3.x，不再由框架维护旧 DOM；
- 旧 LyricBar 与 repack 的 RefinedNowPlaying 已卸载；
- 当前使用官方 `RefinedNowPlayingNext`，不再依赖旧锚点。

## 现状

- `src/page/runtime/dom-shims.js` 与 `data/dom-anchors.json` 已删除；
- 不再为任何插件补旧 DOM 锚点。
