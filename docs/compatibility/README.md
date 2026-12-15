# 兼容性文档入口

- 兼容矩阵：[COMPATIBILITY.md](../../COMPATIBILITY.md)
- 支持策略：[policy.md](policy.md)
- 客户端基线：[baseline.md](baseline.md)
- 逐插件原因：[notes.md](notes.md)
- 历史记录：
  - [real-plugin-compat-2026-12-07](../archive/real-plugin-compat-2026-12-07.md)
  - [compat-shims](../archive/compat-shims.md)
- 客户端快照：[snapshot-3.1.41.205564.json](snapshot-3.1.41.205564.json)
- native 插件限制：[../framework/native-plugins.md](../framework/native-plugins.md)

> 历史记录不作为当前兼容结论；当前结论以根目录 `COMPATIBILITY.md` 为准。

- [player-takeover-0.13.2.md](player-takeover-0.13.2.md)：真实播放页接管示例的 3.1.44 布局验证与未覆盖项（0.13.2 开发期）。
- [player-takeover-0.14.md](player-takeover-0.14.md)：`player-content` `fullBleed` 整页背景、原生 chrome 透明化、inset 变量与全屏/退出恢复的 3.1.44 验证（0.14 开发期）。
- [player-content-chrome.md](player-content-chrome.md)：1.0 前清理——`player-content` 只保留插入/隔离/清理；`fullBleed`、`hideFooter`、chrome 样式与 inset 移回 player-takeover 示例；含旧 0.14 框架兼容与新框架真机验证。
