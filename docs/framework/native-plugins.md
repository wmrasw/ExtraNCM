# 原生插件（native_plugin）清单与处理策略

> 数据来源：官方打包插件库 BetterNCM/BetterNCM-Packed-Plugins 的 plugins.json（99 个索引条目）与历史 700 个 .plugin 版本文件扫描（manifest 中 native_plugin 字段）。
> 采集时间：2026-12-08；复核时间：2026-12-29。

## 1. 现状：99 个索引插件里，10 个依赖原生 DLL

| 插件 | 最新版本 | 原生组件 | ncm3 标记 | 备注 |
|---|---|---|---|---|
| 6K Labs | 1.1.1 | 6k-labs-native.dll | true | 播放状态直播挂件服务 |
| CppLyrics（开发中） | 0.0.8 | bncm-plugin.dll | false | 高性能歌词组件（Skia） |
| CrashFix | 0.1.3 | CrashFix.dll | 未声明 | 尝试修复客户端崩溃 |
| InfLink | 1.1.1 | InfLink.dll | true | SMTC / Discord RPC |
| InfLink-rs | 3.4.1 | backend.dll | true | SMTC（Rust 实现） |
| NCM Tweaks | 0.4.3 | backend.dll | true | 原生进程补丁；要求客户端 `>=3.1.45 <3.1.47`（即 3.1.45/3.1.46） |
| RuLyrics | 0.3.5 | RuLyrics.dll | 未声明 | 桌面歌词/任务栏歌词 |
| 设置保存修复（SettingsSaveFix） | 1.0.1 | settings_save_fix.dll（含 x64） | true | 修复 BetterNCM 的 CEF `on_title_change` 退出崩溃；ExtraNCM 不走该挂钩 |
| TaskBarLyrics | 0.2.5 | native.dll | true | Windows 任务栏歌词 |
| yySync-NCM | 0.2.4 | backend.dll | true | Steam 好友状态同步 |

2026-12-29 复核：`plugins.json` 共 99 个索引条目、10 个原生插件。2026-12 新上架的 6 个插件中，NCM Tweaks 与 SettingsSaveFix 依赖原生 DLL，另 4 个纯 JS 插件（FrontendPlay3、NCMParametricEQ、OriginalCoverDL、skyline-lyric）不在本清单内，兼容性另行验证。

值得注意：**InfLink / InfLink-rs 提供了 3.1.x 上最可靠的播放状态来源**（amll-lyrics 等插件依赖它）；TaskBarLyrics / RuLyrics / 6K Labs 也属于高价值插件。它们全部依赖 native DLL。

## 2. 为什么我们的框架默认不支持

- 我们是 **CDP 注入 + 页面 JS 运行时**，没有进程内原生载荷加载能力；
- 支持 native_plugin 需要重新引入 DLL 注入（msimg32/version.dll 代理或线程劫持），会带来：
  - 客户端文件名/注入检测（3.1.35+ 已检测 msimg32.dll）；
  - 管理员权限与杀软误报；
  - CEF/进程版本适配成本；
  - 与“无文件改动、可一键还原”的设计目标冲突。

## 3. 处理策略（分层）

| 层级 | 做法 |
|---|---|
| 短期（当前） | **标记“不支持（原生插件）”**：管理器置灰、不可启用、运行时跳过加载，并显示原因；不发版承诺 |
| 中期 | **提供替代方案**：歌词类推荐 LyricBar / RefinedNowPlayingNext / AMLL（纯 JS）；播放状态类先做 A2（页面 store / InfLink 集成路线的调研） |
| 长期（可选） | 评估一个**独立的“原生伴生组件”**（Native Companion）：单独安装、管理员、明确风险，只为确有需求的 native 插件提供宿主；不进核心、默认不启用 |
| 开发者迁移 | 文件/进程/窗口等能力优先用 host 提供的 API；接收通知/热键/托盘用 `betterncm.services`；只有确实做不到的能力才考虑原生组件 |

## 4. 对 A2（播放状态）的影响

原生 InfLink 是目前 3.1.x 上最可靠的播放状态源，但它是 native 插件。因此 A2 有两条路：
1. **纯 JS 路线**：从页面 store / React 内部读取播放状态（需验证）；
2. **兼容路线**：如果用户已安装原生 InfLink（例如通过旧 BetterNCM 或其他方式），框架可以检测并读取 `window.InfLinkApi`，作为可选数据源——但这不是我们能控制/分发的依赖。

结论：A2 优先走纯 JS 路线；native 依赖只作为“检测到则利用”的可选项。
