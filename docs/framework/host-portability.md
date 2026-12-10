# 宿主可移植性决策：是否兼容 Open Orpheus？

> 结论（2026-12-08）：**暂不作为下一步**；列为“可选长期适配项”，先满足触发条件再评估。

## 1. 为什么不是现在

1. **宿主差异大**：Open Orpheus 是 Electron 新宿主，插件是 main/preload/plugin-manager 三 realm；
   我们的运行时依赖官方客户端的页面环境与 `legacyNativeCmder`/托盘/热键/桌面歌词命令，这些在 Open Orpheus 中不存在或需要重新适配；
2. **上游插件 API 实验性**：其文档明确 API 不稳定、可能破坏性变更；现在基于它做适配，返工风险高；
3. **我们的优先级更高**：hijacks、真实插件兼容矩阵、市场/管理器打磨、发布与文档、权限强制化都还没完成；
4. **平台定位不同**：我们解决“官方 Windows 客户端 + BetterNCM 存量插件”；Open Orpheus 解决“跨平台新宿主 + 自身宿主插件生态”。

## 2. 未来若要做，需要哪些工作

| 工作 | 说明 |
|---|---|
| 宿主适配器 | 以 Open Orpheus 插件（main realm）形式注入我们的页面运行时（preload/mainWorld），而不是 CDP； |
| services 重实现 | 托盘/热键/通知/桌面歌词等映射到 Open Orpheus 的 Electron/原生能力（跨平台差异大）； |
| 兼容性验证 | 页面 store（A2）可能可用，但 webpack 模块版本不同；BetterNCM 插件 DOM/React 兼容需单独矩阵； |
| 管理器入口 | 管理器仍是本地 Web 应用；可复用，但需在 Open Orpheus 中提供入口； |
| 市场格式 | 我们的 `.plugin` 市场与其 `metadata.json` 插件市场是两套格式，不能直接复用； |
| 上游协作 | MIT/Apache 兼容，但需要与上游确认插件 API 稳定性与边界，避免重复造轮子。 |

## 2.5 许可证与兼容价值（补充）

- Open Orpheus 是 **MIT**：与本项目 Apache-2.0 兼容，允许我们阅读、派生、分发适配层；
- 兼容价值：它覆盖 Linux/macOS/Windows 的新宿主用户；若未来适配，我们的 BetterNCM 兼容层 + 管理器/市场可服务这部分用户；
- 因此**列入后续计划**（P2，Windows 版本稳定后）：
  1. 以 Open Orpheus 宿主插件（main realm）形式提供适配器，注入我们的页面运行时；
  2. services 层按 Electron/宿主能力重实现；
  3. 与上游沟通插件 API 稳定性，避免重复实现；
  4. 市场格式差异单独评估（`.plugin` vs `metadata.json`）。

## 3. 触发条件（任一满足再启动）

- 我们的 Windows 版本发布且核心稳定（真实插件矩阵跑通、hijack 策略确定）；
- Open Orpheus 插件 API 稳定或明确宣布兼容 BetterNCM；
- 有明确的跨平台用户需求（issue/投票/社区反馈）；
- 上游愿意协作（例如把我们的兼容层做成其插件）。

## 4. 当前决策

- 路线不变：先完成 Windows 官方客户端 + BetterNCM 插件生态的闭环；
- 保持观察：[landscape.md](landscape.md) 记录其进展；
- 不做：整体迁移 Electron、为 Open Orpheus 重写插件系统、现在发布适配器。
