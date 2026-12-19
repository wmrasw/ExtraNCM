# 宿主可移植性决策：是否兼容 Open Orpheus？

> 结论（2026-12-08）：**暂不作为下一步**；列为“可选长期适配项”，先满足触发条件再评估。
>
> **2026-12-18 进度更新**：已完成 Windows / Open Orpheus 0.22.3 的 BetterNCM v1 兼容层 PoC（外部 main-realm 插件，不改 Open Orpheus 本体），证明了 DOM/CSS、页面 store/播放、fs、CORS fetch fallback 等可行。已完成多插件加载/生命周期（4 插件同实例、unload/disable/重载恢复）与可见配置宿主/启停面板（仿 Arco 样式，§8.9），hijack 探针被 Chromium setScriptSource 禁用阻断（§8.16）；startup pre-script + webpackJsonp hook 可插入但当时未证实真实工厂调用（§8.17）；改用 push accessor 拦截 runtime 赋值后 factory 包装生效（§8.18）；应用 RNP 真 hijack 规则并加载 RNP 3.0.2 共 5 插件正常（§8.19）；最简 manifest hijack 聚合（版本门 + URL 前缀）见 §8.20；builtin: 展开已做（§8.21）；v1 四种 hijack 动作已做（§8.22）；RNP now-playing/歌词实测通过（§8.23）；9 插件组合回归发现 RNP/AppleNowPlaying 点击冲突，版本门负向测试通过（§8.24）；去掉 Apple 后 8 插件+RNP 恢复歌词（§8.25）；源码/证据已归档（§8.26）；独立仓库 [ExtraNCM-OpenOrpheus](https://github.com/wmrasw/ExtraNCM-OpenOrpheus) 已建（§8.27），不随 1.1.3 发布，也不改变“不发布适配器”的决策。详见 [landscape.md](landscape.md) §8。

> **2026-12-19 进度更新**：适配器产品化仓已发布 `v0.1.0-alpha.5`（受 token 保护的 live control channel + 原生配置页 MVP + MaterialYou CORS 修复，见 `wmrasw/ExtraNCM-OpenOrpheus`）。主 ExtraNCM 管理器改为设置页「管理模式」全局切换（`app.managerHostMode`）：官方客户端 / Open Orpheus；Open Orpheus 模式复用原插件表格/开关/详情/配置/市场/诊断页（`GET /api/open-orpheus/snapshot` 兼容原 snapshot + `POST /api/open-orpheus/action` 重载/启停/打开配置）；市场页也复用原市场视图并走 OO 专用 plan/install（现有 BetterNCM 兼容源）；插件详情、目录入口、本地安装/卸载已适配 Open Orpheus；新增左侧 Orpheus 页管理兼容层插件本身的安装/更新/卸载，重启客户端（restart action）已接。Open Orpheus 客户端里的配置页保持轻量状态页，不搬管理功能（完整管理由 ExtraNCM 管理器承担，参考 LSPosed Manager）。设计与边界见 [open-orpheus-host.md](open-orpheus-host.md)。

## 1. 为什么不是现在

1. **宿主差异大**：Open Orpheus 是 Electron 新宿主，插件是 main/preload/plugin-manager 三 realm；
   我们的运行时依赖官方客户端的页面环境与 `legacyNativeCmder`/托盘/热键/桌面歌词命令。2026-12-18 复核：页面资源同为 3.1.44.205670，`window.channel` 与 `legacyNativeCmder` 在 Open Orpheus 中存在，`audioplayer.getPlayedTime` 可用；托盘/热键/桌面歌词等高层命令仍未逐项验证；
2. **上游插件 API 实验性**：其文档明确 API 不稳定、可能破坏性变更；现在基于它做适配，返工风险高；
3. **我们的优先级更高**：hijacks、真实插件兼容矩阵、市场/管理器打磨、发布与文档、权限强制化都还没完成；
4. **平台定位不同**：我们解决“官方 Windows 客户端 + BetterNCM 存量插件”；Open Orpheus 解决“跨平台新宿主 + 自身宿主插件生态”。

## 2. 未来若要做，需要哪些工作

| 工作 | 说明 |
|---|---|
| 宿主适配器 | 以 Open Orpheus 插件（main realm）形式注入我们的页面运行时（preload/mainWorld），而不是 CDP； |
| services 重实现 | 托盘/热键/通知/桌面歌词等映射到 Open Orpheus 的 Electron/原生能力（跨平台差异大）； |
| 兼容性验证 | 已由 PoC 验证同一套 3.1.44 页面 store、React 16、DOM 可用；仍需逐插件矩阵，以及 React 18 bundle 的归一； |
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
- 2026-12-18：兼容层 PoC 进展见 [landscape.md](landscape.md) §8；多插件加载/生命周期已做（§8.8），可见配置宿主与启停面板已做（§8.9）；不进入 1.x 主线，不改 1.1.3 范围；cleanup tracker 已做（§8.11），requirements/loadAfter/loadBefore 依赖排序已做（§8.12）；多插件 8 插件回归已做（§8.13），cleanup 边界探针与两个已知错误定位见 §8.14；真实功能抽查与 PoC 收尾见 §8.15（本轮 PoC 已收口，不进入 1.x 主线）；
- 不做：整体迁移 Electron、为 Open Orpheus 重写插件系统、现在发布适配器。
