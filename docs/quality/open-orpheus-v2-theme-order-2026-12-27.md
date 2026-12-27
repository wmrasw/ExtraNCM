# Open Orpheus v2 主题槽位冲突：按启用顺序停旧启新（2026-12-27 WIP）

- 1.1.22 发布时策略为「v2 theme 始终优先」。用户随后明确：冲突时应「停用旧插件、启用新插件」；判断不了时按名字先后兜底。本 WIP 按该原则调整。
- adapter 在显式启用时把 slug 追加到 `bnm-compat.themeEnableOrder`（v1 `compat.enablePlugin` / v2 `state.enablePlugin` 都记录）。
- v2 loader 加载 theme 前，候选 = 已加载的 v1/v2 theme + 当前 v2 插件：
  - 以 enable order 最后一个候选为 winner；
  - 无任何启用记录时按 name（lowercase）→ slug 的字典序，取最后者为 winner；
  - winner 是当前插件：持久停用其它已加载 theme（v1 `compat.disablePlugin` / v2 `state.disablePlugin`）并写 `themesDisabled`；
  - winner 是已有主题：持久停用当前 v2 theme（`state.disablePlugin`），结果 `state:'disabled'`、`conflictWinner`，不加载。
- main overview：继续用 `themesDisabled` 过滤首次被冲突停用的 v1；另将 `v2PluginResults.state==='disabled'` 的 slug 纳入 `injection.disabled`，这样 reload 后 `themesDisabled` 已清空、但持久 disabled 的 v2 theme 仍然显示正确。
- 实测（OO 0.22.4，MaterialYouTheme ↔ theme-accent）：无记录时按 name 兜底 MaterialYouTheme 胜；control 启用 theme-accent 后它胜并停 MaterialYouTheme；再启用 MaterialYouTheme 后它也胜、theme-accent 被持久 disabled；再启用 theme-accent，v2 再次胜。每次 reload 结果保持。
- 测试：main **286 pass** / adapter **80 pass**。adapter 证据见该仓 `v2-theme-conflict-evidence.md`；旧 1.1.22 的 v2 优先证据保留为历史。
