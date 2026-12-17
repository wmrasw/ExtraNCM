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

- [isolated-1.0.0.md](isolated-1.0.0.md)：1.0.0 × 3.1.44 P0 10 插件隔离兼容复测（10/10 加载/页面健康）。
- [isolated-1.0.1.md](isolated-1.0.1.md)：1.0.1 × 3.1.44 全量 30 插件隔离兼容复测（29/30，唯一失败为原生依赖预期项）。
- [smoke-1.1.2.md](smoke-1.1.2.md)：1.1.2 的 3.1.41 基线补跑、全量 P0 10 同实例 smoke 与 loader reload 健康计时修复（2026-12-17；修复后 17/17）。
- [player-takeover-0.13.2.md](player-takeover-0.13.2.md)：真实播放页接管示例的 3.1.44 布局验证与未覆盖项（0.13.2 开发期）。
- [player-takeover-0.14.md](player-takeover-0.14.md)：`player-content` `fullBleed` 整页背景、原生 chrome 透明化、inset 变量与全屏/退出恢复的 3.1.44 验证（0.14 开发期）。
