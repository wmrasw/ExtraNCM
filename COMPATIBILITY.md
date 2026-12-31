# ExtraNCM 插件兼容性

> 目标客户端：网易云音乐 **3.1.46.205697**；完整验证基线 **3.1.41.205564**
> 框架版本：ExtraNCM **1.2.2**（自动/人工矩阵采集于 0.11.1；0.12–1.0 未改变 v1 兼容语义；v2 新增 v1 兼容桥守卫、最小 `player-content` 插槽与 helper 权限/单实例归属收口；1.0.1 仅脚手架模板/版本号更新；1.0.2 仅管理器输入/焦点与状态同步修复；1.0.3 仅关于页/品牌图标/构建元数据与安装器图标声明调整；1.0.4 仅修正图标透明留白；1.0.5 为安全/健壮性修复；1.0.6 修复 1.0.5 fake-IP 网络地址校验回归，未改变插件 API/权限语义，1.0.0–1.0.5 矩阵结论沿用）
> 说明：功能矩阵主要来自 0.2.x 人工验证；0.3.x 完成基线 smoke 和 22 个安全插件加载复测；3.1.44 完成 P0 10/10 加载/健康 + 0.13.2 十插件 smoke 17/17；0.8.0 起 P0 逐插件功能/配置手工复测完成（5 ✅ / 5 ⚠️），非 P0 继续；1.0.0 在 3.1.44 双示例环境 smoke 16/17（hijack 0 规则，非回归）；1.0.1 在 3.1.44 完成全量 30 插件自动隔离 29/30（唯一失败为原生依赖预期项）
> 矩阵采集日期：2026-12-13；1.0.0 复核日期：2026-12-15；1.0.1 复核日期：2026-12-16；1.0.2 复核日期：2026-12-16；1.0.3 复核日期：2026-12-16；1.0.4 复核日期：2026-12-16；1.0.5 复核日期：2026-12-16；1.0.6 复核日期：2026-12-16；1.1.0 复核日期：2026-12-16；1.1.1 复核日期：2026-12-17；1.1.2 复核日期：2026-12-17；1.1.3 复核日期：2026-12-17
> 说明：1.2.2 补全 Open Orpheus v2 插件详情的文件/大小字段并支持兼容层 0.3.0（v2 基线 1.1.45），1.2.1 修复管理器兼容层在线检查更新的 GitHub API 请求头，均未改变插件 API/权限语义；逐插件功能矩阵主要采集于 1.1.13 前；1.1.14–1.2.2 的修复见 [CHANGELOG](CHANGELOG.md)，当前状态见 [docs/STATUS.md](docs/STATUS.md)。
> 测试数据目录：独立目录，不影响日常数据
> 2026-12-17 更正：material-u-theme-ncmv3 的「3.1.41 设置入口消失、3.1.44 恢复」「自动隔离假阴性」归因已推翻——根因是插件 v1.0.8 把 `custom-scheme` / `custom-dynamic-theme-color` 从磁盘读成对象/数组后再次 `JSON.parse`；该项由 ✅ 改为 ⚠️，仅记录插件侧修复方向，框架不加兼容补丁（详见 notes）。
> Open Orpheus 兼容层是独立实验，不在这份官方矩阵的承诺范围内；其 9 插件实测见下文「Open Orpheus 兼容层（独立实验）」，完整过程见 docs/compatibility/open-orpheus-alpha-9.md（2026-12-22，ExtraNCM 1.1.11 + adapter v0.1.0-alpha.15：5 基线 + 4 加测，含 hijack、配置、升级、subApp 多页面 + extra hijack、pet-desktop 修复、不兼容声明与已知限制）。
> 自动隔离基线：0.11.1 × 3.1.44 全量 29/30 通过（1 个为原生依赖预期失败），见 isolated-0.11.1.md；**1.0.1 × 3.1.44 全量 30 项复测 29/30（与基线一致，唯一失败仍为 `amll-ws-connector` 原生依赖）**，见 isolated-1.0.1.md；人工抽样见 manual-sampling-0.11.1.md

## 状态说明

| 标记 | 含义 |
|---|---|
| ✅ | 手动验证功能正常 |
| ⚠️ | 可以使用，但存在插件自身的设计/适配缺陷 |
| ❌ | 手动验证不可用或明显破坏客户端功能 |
| ⛔ | 永久不支持 / 不建议运行 |

> **重要：加载成功不等于功能正常。**
> 30/30 插件已完成安装并加载成功；下表只列手动验证结果，避免把“能加载”误看成“功能正常”。

## 结果概览

| 手动结果 | 数量 |
|---|---|
| ✅ 功能正常 | 6 |
| ⚠️ 可用但有缺陷/未完整验证 | 15 |
| ❌ 不可用 | 7 |
| ⛔ 永久不支持 | 2 |

总计 30 个插件，全部完成安装/加载检查；其中 28 个完成至少一次手动界面或功能检查。

## 0.3.x 回归状态

- 2026-12-29 **3.1.46.205697 目标基线（ExtraNCM 1.1.38）**：客户端由 3.1.44.205670 升级；CDP/document-start 注入、APP_CONF/channel/dbg/DOM 与 3.1.44 一致；P0 10/10 隔离加载/健康通过；6 插件隔离环境 smoke **16 pass / 1 skip**（hijack 3 规则 0 错误、theme / RNP / v2 通过）；未重做完整人工功能矩阵，旧功能结论沿用 3.1.44 及之前记录。
- 2026-12-30 **BetterNCM 市场新增 JS 插件抽测**（1.1.38 + 3.1.46.205697）：OriginalCoverDL 0.1.1 隔离加载 PASS、3.1 hijack 已生效；FrontendPlay3 1.01 / NCMParametricEQ 1.01 隔离加载 PASS（未做真实播放）；skyline-lyric 0.1.1 默认环境因 overlay 数据目录与 `BETTERNCM_PROFILE` 不一致启动失败，1.1.39 已补 `app.exec` 环境适配并默认启动成功（端口 60247 / health 200）；原生 ncm-tweaks / SettingsSaveFix 仍阻断；BetterMV 1.2.2 配置页与 MV 开关抽测通过。详见下文。
- **0.3.0 已发布，0.3.1/0.3.2 为管理器/UI/文档补丁；0.4.0 新增 events/library/process.spawn；0.5.0 新增 ctx.layers、incompatibleWith、启动与扫描优化；0.6.0 新增便携版/安装器/WebView2/生命周期**；插件运行时兼容行为未变，旧矩阵结果继续适用。
- `npm run smoke` 17/17 通过，使用 7 个基线插件（RNP / BGEnhanced / MaterialYou / advanced-playbar / AppleNowPlaying / ncm-better-mv / spectrum-overlay）。
- 下方 30 个插件的功能结论仍主要来自 **0.2.x** 手动矩阵；0.3.0 已完成 22 个安全插件的隔离加载/页面健康复测；P0 10 个插件已完成功能/配置手工复测（5 ✅ / 5 ⚠️，⚠️ 为插件侧或已记录兼容限制），非 P0 项继续按版本抽样更新。
- 不要把多个插件（尤其主题/播放页/已声明不兼容插件）同时装入同一实例后页面的结果当作兼容结论；这种批量加载会互相覆盖 DOM、主题和音频/页面能力，只适合冒烟。
- 发版门槛：基线 smoke + 关键插件抽测；1.0.1 记录为全量 30 插件逐个隔离 29/30（唯一失败 `amll-ws-connector` 为原生依赖预期项；含 P0 10/10）；P0 稳定子集 7 插件 smoke 17/17（示例环境 16/17，hijack 0 规则）为 1.0.0 结论，1.0.1 沿用；全量十插件同实例 smoke 17/17 沿用 0.13.2 历史记录且未在 1.0.0/1.0.1 重现；3.1.41/FM/语音/一起听与人工功能全量复测未重跑；干净 VM 全新安装、启动注入、插件安装/运行与卸载已于 2026-12-16（1.0.0）验收通过（WebView2 缺失/数据保留分支未单独重跑）；官方市场插件 `spectrum-overlay 1.1.1` 在安装版 1.0.0 完成市场安装、FFT/HUD、禁用/启用与卸载清理实测；见 [STATUS](docs/STATUS.md)。
- 2026-12-10 隔离复测：22 个安全插件全部 **安装 / 加载 / 页面健康 PASS**（使用 `npm run compat:isolated`，每插件独立数据目录 + host/client）：
  - ActionEnhancement, advanced-playbar, AppleNowPlaying, BGEnhanced, DSTrans, daily-recommend-history-30, easy-audio-visualizer, FluentProgressBar-Optimized, FuriganaapifixedJanpaneseFonts, JapaneseFonts, jp-furigana, jp-furigana-plus, LyricBarNext, material-u-theme-ncmv3, md3e-glass-theme, MiniLyrics, ncm-better-mv, ncm-comment-filter, RefinedNowPlayingNext, remove-tracking-attribute, StyleSnippet, TinyNCM
  - 这不代表功能全部正常；❌/⚠️ 的功能结论仍以人工验证为准。
- 2026-12-11 **3.1.44.205670 目标复测（0.7.4）**：P0 10/10 加载/健康通过；smoke 17/17；未进行完整功能矩阵逐项复测。
- 2026-12-12 **0.8.0 + 3.1.44 P0 自动隔离复测：10/10 安装/加载/页面健康 PASS**（`npm run compat:isolated`，每插件独立数据目录；功能项待手工复测）。
- 2026-12-12 **0.8.0 发布**：插件运行时兼容行为未改变；0.7.4 的加载/健康结果继续适用，完整功能复测从 0.8.0 + 3.1.44 重新记录，进度见 0.8.0 复测清单。
- 2026-12-17 **1.1.2 发布**（tag `v1.1.2` → `6d772cc`，Release run `49980174820`，dry-run `49979905540`，`update.json` 由 `2298eff` 推回）：兼容上游旧冲突字段 `incompatible` → `incompatibleWith`；插件源管理：内置源不可移除、Leafmy 源更名、人工源自动命名、添加前校验 `plugins.json` 与去重；无插件 API/权限语义变更，兼容矩阵未重跑。
- 2026-12-22 **1.1.13 发布**（tag `v1.1.13` → `177cdf3`，Release run `51094068371`，dry-run `51088869287`，`update.json` 由 `17b3491` 推回）：管理器 v2 `config.schema` 表单 UX（行内 description、字段级校验、dirty 与三选一离页确认、date/file/slider/textarea/notice 新控件、allowClear）。
- 2026-12-22 **1.1.12 发布**（tag `v1.1.12` → `4a3083c`，Release run `51082185656`，dry-run `51076911879`，`update.json` 由 `3ae37ff` 推回）：管理器 WebView2 右键菜单定制（空白页不弹浏览器菜单；输入框只保留文本编辑项）。
- 2026-12-22 **1.1.11 发布**（tag `v1.1.11` → `258a279`，Release run `51060173210`，dry-run `51058921878`，`update.json` 由 `9c8f97c` 推回）：管理器启动遮罩外观设置、WebView2 右键菜单恢复、输入框 allowClear；adapter alpha.15 同步。
- 2026-12-22 **1.1.10 发布**（tag `v1.1.10` → `805b903`，Release run `51009864958`，dry-run `51008181410`，`update.json` 由 `9e2e874` 推回）：Open Orpheus 管理器交互修复（配置页 gate、已加载残留、OO 重复轮询、开关乐观更新/pending、503 提示）；adapter alpha.14 boot mask 同步。
- 2026-12-22 **1.1.9 发布**（tag `v1.1.9` → `6eaa541`，Release run `50964365097`，dry-run `50961577530`，`update.json` 由 `2d91c2d` 推回）：子页面 extra-target hijack 排除 `route=pet-desktop`，修复「唤醒」后「宠物渲染失败」；官方 1.1.8 同复现；其它 subApp/插件 API 不变。
- 2026-12-21 **1.1.8 发布**（tag `v1.1.8` → `da97ead`，Release run `50823572923`，dry-run `50821292348`，`update.json` 由 `353a586` 推回）：Open Orpheus 管理器透传 manifest `incompatibleWith`（含旧 `incompatible`）声明，恢复详情「不兼容声明」与本地安装冲突提示；不改变 v1/v2 插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-21 **1.1.7 发布**（tag `v1.1.7` → `dbb916f`，Release run `50737464009`，dry-run `50736551920`，`update.json` 由 `16a4799` 推回）：Open Orpheus 模式新增 hijack 插件重启提示（快照 `hijacks.selected` / `hijackRestartRequired`），修复 pending 清空后残留空弹窗；不改变 v1/v2 插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-20 **1.1.6 发布**（tag `v1.1.6` → `53c3382`，Release run `50641872021`，dry-run `50640469344`，`update.json` 由 `53d415b` 推回）：修复 Open Orpheus 模式插件详情 Hijack 状态映射（snapshot `hijacks.applied`、manifest `hijackCount`/`hijackRanges`）；不改变 v1/v2 插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-20 **1.1.5 发布**（tag `v1.1.5` → `47adf2d`，Release run `50577010892`，dry-run `50576742497`，`update.json` 由 `adc8487` 推回）：统一两模式卸载流程（await onUninstall、keepData、依赖保护、localStorage 残留审计）；OO 单插件 onConfig 配置页照官方 config-page.js、默认关闭「插件」排障面板、OO 窗口置顶；不改变 v1/v2 插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-19 **1.1.4 发布**（tag `v1.1.4` → `9d5b86d`，Release run `50492772794`，dry-run `50492368785`，`update.json` 由 `4918b68` 推回）：新增 Open Orpheus 管理模式、Orpheus 兼容层插件管理、OO 市场与本地插件安装卸载、旧版配置占位、adapter restart、停用状态刷新、术语与诊断排版统一；不改变 v1/v2 插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-17 **1.1.3 发布**（tag `v1.1.3` → `8c74f23`，Release run `50076620179`，dry-run `50076158881`，`update.json` 由 `8759f37` 推回）：loader reload 健康计时修复（`Page.frameNavigated` / `loader.reloadPage` 重置 `loadAt`）；3.1.41.205564 基线 smoke 补跑 P0 7 17/17；3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17，smoke 清理后的 dev reload 不再触发自动重启；兼容 notes 补 Leafmy BetterNCM-v3 分支专属 API 边界（不纳入 v1 承诺、不加兼容层）；详见 smoke-1.1.2.md。
- 2026-12-17 **1.1.1 发布**（tag `v1.1.1` → `d2a84c5`，Release run `49961227082`，dry-run `49960998624`，`update.json` 由 `ccb4add` 推回）：修复 helper 主消息窗在 Alt+Tab 出现空白预览、任务管理器归入前台 Apps；为 launcher / 管理器宿主 / helper 补上 FileVersion/ProductVersion；无插件 API/权限语义变更，兼容矩阵未重跑。
- 2026-12-16 **1.1.0 发布**（tag `v1.1.0` → `ecb21c7`，Release run `49842756032`，dry-run `49841570168`，`update.json` 由 `40f4645` 推回）：新增 v2 声明式 `local.net` 权限与 `ctx.local.fetch`（本机/局域网 HTTP(S)；仅 v2；无逐主机白名单）；修复安装版遗漏 `scripts/*.ps1` 导致「打开目录」Explorer 窗口落在管理器后面；兼容矩阵未重跑。
- 2026-12-16 **1.0.6 发布**（tag `v1.0.6` → `3aa6880`，Release run `49831559708`，dry-run `49830251313`，`update.json` 由 `0a3c070` 推回）：紧急修复 1.0.5 对 198.18.0.0/15 fake-IP/TUN 代理段的误拦（更新检查/市场访问恢复）；其余 1.0.5 安全修复保留，兼容矩阵未重跑。
- 2026-12-16 **1.0.5 发布**（tag `v1.0.5` → `a6aa8ff`，Release run `49828471288`，dry-run `49827342439`，`update.json` 由 `b130a61` 推回）：安全/健壮性修复（外部链接注入、secrets 命名空间、engines 全链路、IPv6/市场路径、WebView2 导航、状态同步乱序等）；未改变插件 API/权限语义，兼容矩阵未重跑。
- 2026-12-16 **1.0.4 发布**（tag `v1.0.4` → `aa5fdce`，Release run `49810642998`，dry-run `49809820973`，`update.json` 由 `935407a` 推回）：仅修正 ENCM 图标透明留白导致的显示偏小（viewBox 裁到圆角底板边界，全尺寸 PNG/ICO/favicon 重导）；框架运行时、v1/v2 兼容语义、helper 与更新逻辑未变；1.0.3 及更早兼容结论继续适用，未在 1.0.4 重跑矩阵。
- 2026-12-16 **1.0.3 发布**（tag `v1.0.3` → `a7d6acd`，Release run `49805075355`，dry-run `49804430426`，`update.json` 由 `9dc5fbc` 推回）：框架运行时、v1/v2 兼容语义、helper 与更新逻辑未变；关于页新增构建提交/开发者B站主页、版权改 wmrasw，替换正式 ENCM 软件图标（Setup 程序图标保持 Inno 默认，仅向导右上角用新图标）；更新简介改由 CHANGELOG 摘要生成；1.0.1 的 3.1.44 全量 30 插件隔离 29/30 等兼容结论继续适用，未在 1.0.3 重跑矩阵。
- 2026-12-16 **1.0.2 发布**（tag `v1.0.2` → `8c24497`，Release run `49769874377`）：框架运行时、v1/v2 兼容语义、helper 与安装器/更新逻辑未变；修复管理器打开片刻后输入卡死（孤立 Alt → WinForms 隐藏菜单循环）并统一管理器主状态同步（`/api/snapshot` 单一主路径、移除页面重复 presence）；1.0.1 的 3.1.44 全量 30 插件隔离 29/30 等兼容结论继续适用，未在 1.0.2 重跑矩阵。
- 2026-12-16 **1.0.1 发布**：框架运行时、v1/v2 兼容语义、helper 与安装器/更新逻辑未变；脚手架 `theme`/`player`/`combo` 模板现代化并已发布 `create-extrancm-plugin@1.0.1`；1.0.1 在 3.1.44 完成全量 30 插件自动隔离 29/30（唯一失败 `amll-ws-connector` 为原生依赖预期项，与 0.11.1 基线一致；含 P0 10/10）；1.0.0 的 P0 稳定子集 7 插件 smoke 17/17、示例环境 smoke 16/17 与干净 VM 验收结论继续适用；人工功能全量复测未在 1.0.1 重跑。
- 2026-12-15 **1.0.0 发布**：v1 插件行为/权限语义未变；v2 增加 v1 兼容桥守卫（词法高风险拦截/中风险首次提醒）、最小 `player-content` 插槽、v2 旧版 `onConfig` 拒绝、helper 独占 owner 与 `helper.overlay` 仅 `overlay.*`；这些只约束 v2 托管入口，不改变 v1 原始全局。3.1.44：P0 10 插件隔离 10/10、稳定子集 7 插件 smoke 17/17、示例环境 smoke 16/17（hijack 0 规则，非回归）；P0 10/10 加载历史结论沿用；3.1.41、FM/语音/一起听与完整 30 项矩阵未在 1.0.0 重跑；干净 VM 全新安装/注入/插件/卸载于 2026-12-16 验收通过（WebView2 缺失/数据保留分支未单独重跑）。
- 2026-12-10 0.3.1 **P0 隔离复测：10/10 通过**（安装 / 加载 / 页面健康，每插件独立数据目录 + host/client）：
  - advanced-playbar 1.3.0、AppleNowPlaying 0.5.70、ncm-better-mv 1.1.0、FuriganaapifixedJanpaneseFonts 1.2.0、md3e-glass-theme 1.0.12、RefinedNowPlayingNext 3.0.2、TinyNCM 1.0.3、daily-recommend-history-30 2.2.1、jp-furigana 1.2.1、jp-furigana-plus 1.6.5
  - 报告：`runtime/compat-isolated/2026-12-10T14-20-49-075Z/report.md`
  - 注：本轮验证的是安装/加载/页面健康；具体交互和视觉功能结论仍沿用下表的 0.2.x 人工验证，后续补测。
- 2026-12-10 0.3.1 **P0 功能抽测（3.1.41）**：
  - `md3e-glass-theme` 1.0.12：主界面玻璃/浅色主题生效，设置入口存在；
  - `advanced-playbar` 1.3.0：底部迷你播放栏样式生效；
  - `RefinedNowPlayingNext` 3.0.2：播放页可正常打开；
  - `AppleNowPlaying` 0.5.70：播放页、歌词、设置入口正常；
  - `jp-furigana` 1.2.1：日语歌词振假名正常显示；
  - `FuriganaapifixedJanpaneseFonts` 1.2.0：日语歌词/制作信息振假名正常显示；
  - `daily-recommend-history-30` 2.2.1：访问每日推荐后成功写入本地历史记录；
  - `TinyNCM` 1.0.3：旧版配置页可打开；隐藏组件、字体修改生效；
  - `jp-furigana-plus` 1.6.5：旧版配置正常；播放、RNP 页面、注音显示正常；
  - `ncm-better-mv` 1.1.0：旧版配置正常；MV 播放正常。
  - P0 10 个插件的加载/健康与功能抽测均已完成；详细人工复测仍可继续扩展到非 P0 插件。
- 其余 8 个未自动复测：amll-ws-connector（原生依赖阻断）、DowngradeOK / PluginMarket（永久不支持）、RevivedSource（依赖 PluginMarket）、rnp-video-background / HideLyric / ZoomNCM / ncm-yotiman（带外部进程/快捷方式/daemon，隔离测试有副作用）。
- 0.3.0 抽测记录：
  - DSTrans 0.7.2：安装、加载、配置页打开正常；翻译功能仍需 RNP + LLM API 才能验证，维持 ⚠️。
  - JapaneseFonts 1.0.3：安装、加载正常；远程注音服务仍属插件外部问题，维持 ⚠️。
  - jp-furigana 1.2.1：0.3.0 隔离安装复现了客户端退出，根因是 `require_restart` 插件被错误地触发页面重载；已修复为跳过页面重载并保留热加载，修复后安装、加载正常。维持 ✅。
  - StyleSnippet 0.2.2：隔离安装、加载正常；配置/编辑器仍有已知插件侧问题，维持 ⚠️。
  - TinyNCM 1.0.3：隔离安装、加载正常；页面 root 正常、无遮罩；维持 ⚠️。

## 总览

| # | 插件（带链接的跳到详细修法） | 版本 | 依赖 | 手动验证 | 结论 / 备注 |
|---|---|---|---|---|---|
| 1 | amll-ws-connector | 0.1.4 | InfLinkrs | ❌ | 配置页正常，但依赖 InfLinkrs；InfLinkrs 是 native_plugin: backend.dll，ExtraNCM 不支持原生插件，连接会一直等待，功能不可用 |
| 2 | ActionEnhancement | 0.1.9 | - | ❌ | 粘贴链接搜索、右键分享复制 ID 均未生效；插件仍用旧搜索框/分享按钮选择器和旧 React store 结构。滚轮音量是客户端自带，不算插件功能 |
| 3 | advanced-playbar | 1.3.0 | - | ✅ | 底部迷你播放栏正常；设计上不支持正在播放页 |
| 4 | AppleNowPlaying | 0.5.70 | - | ⚠️ | 动画、设置正常；拖动进度/点击歌词跳转后歌词行定位偏移（插件 transport/clock 同步，见 notes） |
| 5 | BGEnhanced | 0.3.8 | - | ⚠️ | 背景/设置可用；仅主页生效、按钮隐蔽、无恢复默认，插件自身设计 |
| 6 | ncm-better-mv | 1.2.2 | - | ⚠️ | 1.2.2（1.1.38 + 3.1.46.205697）：配置页、MV 打开（准备画面至 90%）、Esc 退出与遮罩清理、页面交互恢复通过；旧版 1.1.0 曾验证 3D MV、对齐包下载/安装/删除；OBS 输出启动参数引用不兼容（兼容限制，不修）；1.2.2 对齐包/OBS 未复测 |
| 7 | DSTrans | 0.7.2 | RefinedNowPlayingNext | ⚠️ | 配置页对比度正常；翻译未验证，需要 RNP + LLM API |
| 8 | DowngradeOK | 0.0.5 | - | ⛔ 不支持 | 会下载并静默安装网易云 2.10.13、taskkill 客户端、二进制 patch cloudmusic.dll 禁用更新。ExtraNCM 只支持 3.x；且这类改客户端本体的插件按策略永久不支持。其 iframe 也因绝对 pluginPath + BETTERNCM_FILES_PATH 拼接错误而无法正常显示 |
| 9 | easy-audio-visualizer | 0.3.2 | LibFrontendPlay（未声明） | ❌ | 配置页正常但无频谱。插件依赖 LibFrontendPlay.getFFTData 或 HTML audio 元素；当前客户端使用原生音频，DOM 中没有 audio/video，manifest 也未声明 LibFrontendPlay 依赖 |
| 10 | FluentProgressBar-Optimized | 1.0.5 | - | ❌ | 进度条不更新、拖动不跳转；插件未适配 3.1.41 进度条 DOM |
| 11 | JapaneseFonts | 1.0.3 | - | ⚠️ | 日文字体替换有效；振假名/逐字注音/汉字修正/缓存清除被插件标为失效，远程 furigana 云函数已不可用，属插件外部服务问题 |
| 12 | FuriganaapifixedJanpaneseFonts | 1.2.0 | - | ✅ | 本地词典注音、字体、逐字歌词正常；设置页自绘提示框曾因配置浮层 z-index 过高被盖住，已修复 |
| 13 | HideLyric | 1.1.3 | - | ⚠️ | 功能正常；配置预览图 preview.png 在包内缺失；客户端手动关闭桌面歌词后，daemon 仍会 show，出现卡一句的残留窗口 |
| 14 | LyricBarNext | 1.3.0 | - | ❌ | 单独运行歌词不显示；与 RNPNext 同装会互相冲突 |
| 15 | md3e-glass-theme | 1.0.12 | - | ⚠️ | 主题/设置正常；播放页收起后切页会闪出再收起，之后切页不再显示，直到重新打开/收起播放页（插件 keep-alive 状态机 bug，见 notes） |
| 16 | material-u-theme-ncmv3 | v1.0.8 | - | ⚠️ | 主题生效；设置入口在对象/数组型旧配置下不渲染：v1.0.8 读回 `custom-scheme` / `custom-dynamic-theme-color` 后再次 `JSON.parse` 抛错（插件侧；非 3.1.41 页面结构/框架问题）。配置保持为 JSON 字符串时设置面板正常（12-19 v1.0.8 重装复验）；修法见 notes，框架不加兼容；Leafmy v1.0.4 对照正常 |
| 17 | MiniLyrics | 0.9.11 | - | ⚠️ | 小窗/歌词/控制正常；极少数非自动滚动歌词会把 JSON 原文显示出来，插件解析问题。悬浮窗使用自带 MiniLyricsHost.exe，不依赖 ExtraNCM helper |
| 18 | PluginMarket | 0.8.4 | - | ⛔ 不支持 | 不是普通插件，而是另一套插件市场管理器：直接写/删 plugins 目录、重启客户端、绕过 ExtraNCM 的源/权限/主题/版本校验。配置页加载插件表失败，属于预期不兼容 |
| 19 | rnp-video-background | 0.2.2 | RefinedNowPlayingNext | ⚠️ | 配置页、依赖状态正常；未选择视频/未装转换组件，播放背景未验证。加载时自动 doctor 会启动 launcher.vbs |
| 20 | RefinedNowPlayingNext | 3.0.2 | - | ⚠️ | 播放页/歌词/主题正常；拖动进度歌词略偏、首次音量显示 50%；插件侧初始状态/seek 同步问题 |
| 21 | remove-tracking-attribute | 1.0.2 | - | ❌ | 钩子已生效，但只移除 userid；当前分享链接使用 uct2 追踪参数，实际未净化，插件自身未适配新参数 |
| 22 | RevivedSource | 0.1.1 | PluginMarket（未声明） | ❌ | 插件只调用 loadedPlugins.PluginMarket.addTemporaryCustomSource；依赖 PluginMarket 插件，没有独立能力，也不是 ExtraNCM 管理器插件源 API |
| 23 | StyleSnippet | 0.2.2 | - | ⚠️ | 配置页可渲染；取消本地“+”的 prompt 会生成 null.less 并被当成 null 片段（插件缺少取消判断）；编辑器 URL 依赖旧 pluginPath/BETTERNCM_FILES_PATH 假设，未完整验证 |
| 24 | TinyNCM | 1.0.3 | - | ✅ | 功能正常；默认关闭需配置。颜色修改只有重置，因插件请求的旧 skin.ls.css 返回 404，插件自身未适配 |
| 25 | ZoomNCM | 0.2.0 | - | ⚠️（不推荐实现） | 配置页可打开，但“创建快捷方式并重启”未生效：插件生成的 .bat 使用 LF 换行，cmd 解析后变量为空。另：自建 bat/快捷方式并 taskkill 客户端的实现方式不推荐 |
| 26 | daily-recommend-history-30 | 2.2.1 | - | ✅ | 配置、记录、当前账号/日期统计正常 |
| 27 | jp-furigana | 1.2.1 | - | ✅ | 日语歌词振假名、配置页正常；插件包较大，首次加载会多等一会 |
| 28 | jp-furigana-plus | 1.6.5 | RefinedNowPlayingNext | ✅ | 设置、振假名、RNP 歌词显示正常 |
| 29 | ncm-comment-filter | 0.2.5 | - | ⚠️ | 评论界面过滤面板正常显示；官方端黑名单实测未进行（OO 侧第25轮已补真实非空黑名单） |
| 30 | ncm-yotiman | 0.1.9 | RefinedNowPlayingNext | ⚠️ | 配置页正常；自带 Yomitan/CloudmusicYomitan.exe，诊断 helperExists=true；实际查词未验证，需要启用并导入词典 |

## Open Orpheus 兼容层（独立实验）

> 环境：Windows x64 · Open Orpheus 0.22.3 / Electron 45.7.0 · payload 3.1.44.205670 · ExtraNCM **1.1.9** + adapter **0.1.0-alpha.13**（2026-12-22）。这是独立实验矩阵，不改变上文官方客户端 30 项结论；逐轮过程见 open-orpheus-alpha-9.md（含第 1–27 轮）。

- 覆盖：5 个基线插件同装 loaded5/error0，另加测 BetterMV、BGEnhanced、daily-recommend-history-30、AppleNowPlaying（逐个 isolation，loaded6/error0 后卸载恢复）共 **9 个**；结果 5 ✅ / 4 ⚠️。
- **收口（2026-12-22）**：OO 9 插件验证完成（5 ✅ / 4 ⚠️），无未修 OO 专属问题；逐轮证据见 open-orpheus-alpha-9.md「收口结论」，最终基线见 `runtime/oo-compat/final-closure-baseline.json`。
- 口径：加载成功不等于功能完整。只剩 OO 专属缺口已修（v1 `fs.*`/`app.exec`、`app.readConfig/writeConfig`、二进制 CORS fetch、disabled hijack、hijack reload 提示等，见记录）；插件自身 bug 不加兼容层。
- 其余官方矩阵插件尚未在 OO 全量复测（且 MaterialYouTheme 不在官方 30 项内），不能外推；完整 30 项仍是官方客户端结论。

| 插件 | 版本 | OO 结论 | 已验证 | 已知限制 / 未覆盖 |
|---|---|---|---|---|
| MaterialYouTheme | v1.0.4 | ✅ | body `material-you-theme` / `md-light`、`#md-theme-setting-btn`、onConfig 挂载；5 插件基线。 | 未逐个验证全部主题变体。 |
| RefinedNowPlayingNext | 3.0.2 | ⚠️ | hijack selected2/applied1（`redux-dispatch-hook`）；now-playing 55 行歌词、取色/进度条、reload 重新 arm、hijack 重启提示。 | `orpheus://orpheus/pub/core` 当前 payload 404（core 规则无匹配，非 OO URL bug）；1057px 长标题是 RNP 自己的 marquee 缺陷（官方同款复现：文本302.5 / 标题盒254，但 `name-inner` 被 `min-width:100%` 撑到616.9，`--scroll-distance` 仅314.5 → 首尾都看不全、末帧空；第21轮）；ResizeObserver 本轮未复现；与 AppleNowPlaying 同装互抢（见下）。 |
| TinyNCM | 1.0.3 | ✅ | onConfig；网易云精简（隐藏/透明/恢复）、字体修改、自定义屏蔽 UI 通过并恢复。 | 颜色修改、选择自定义屏蔽项鼠标选点未测；旧 `skin.ls.css` 404 为插件侧已知问题。 |
| advanced-playbar | 1.3.0 | ✅ | 不透明度、毛玻璃、动画时长、光晕、hover、方封面、compatMode、barEnabled、主题色/已播/未播模式等通过并恢复。 | 颜色选择器细选 / RGB 数值细改未测。 |
| ncm-comment-filter | 0.2.5 | ✅ | RNP hijack 下 `Function.prototype.toString` 适配；面板/开关、合成黑名单隐藏 1 条、真实接口刷新；第25轮真实黑名单通过（加 1 位 → hidden1 → 删除 → 恢复0，8 条未误伤）；第27轮真实回复层通过（父评论可见，仅目标 `.replay` 子项 hidden1 → 删除后恢复）。 | 其它歌曲的回复形状未逐一泛化；长期稳定性未测。 |
| ncm-better-mv | 1.2.0 | ⚠️ | 配置、场景预览、MV 打开/关闭；490 MB 对齐包下载/安装（464 MB、6 个模型 size+sha256 全匹配）、重新检测通过。 | word 对齐被插件 `align.py`/`model_path()` 绕过 bug 挡住（插件侧，不修）；OBS 未测。 |
| BGEnhanced | 0.3.8 | ⚠️ | 配置；缩放/模糊/明度、覆盖模式、预制全透明、CSS 背景新增/选中/删除；第26轮媒体源：图片文件、视频、在线图片、随机二次元、遮罩背景均渲染通过；背景列表恢复。 | 「必应每日」外部 `api.dujin.org` 返回 HTTP 521；仅主页生效、按钮隐蔽、无恢复默认（插件自身设计）；未走原生文件选择框；长期稳定性未测。 |
| daily-recommend-history-30 | 2.2.1 | ✅ | `/dailyRecommend` 记录 32 首；`/historyRecommend` 补存官方 5/5 天（本地 6 天）、日期切换；保留天数 30→20→30、导出 JSON。 | 第 17 轮已支持 `/pub/subApp.html` 及其它 `/pub/*.html` page 的 `injects` 多页面注入；第 19 轮已补 extra page startup hijack（subApp `startup=1, rulesSel=2, applied=1`）；卸载后 daily-history 本地库残留需手动清。 |
| AppleNowPlaying | 0.6.0 | ⚠️ | 配置；沉浸播放页 `is-active`；切换到 EGG 后歌词正常（韩文 + 罗马音 + 中文译文）。 | 与 RNP 同装时真实点击封面会两页都 active（Apple 在最上层）；双方未声明 `incompatibleWith`，官方 v1 不自动推断播放页冲突，OO 也不会自动提示（第18轮已透传该字段）；禁用 RNP 后单独打开正常。建议两者二选一，勿同装。 |

### OO 已知限制（未列为正式支持）

- **AppleNowPlaying × RNP**：真实鼠标点击 footer `.miniVinylWrapper` 时两者都到 `is-active`（`#rnp-view=1` + body `rnp-lyric-page-open`；Apple z-index 2147483600 在顶层）。禁用 RNP 后只开 Apple；属插件互抢，不是 OO 解析 bug。
- **多页面 injects + extra hijack（第 17、19 轮已支持）**：subApp / 其它 `/pub/*.html` page 按 manifest.injects 注入匹配脚本；第 19 轮按官方 `attachExtraTarget → installHijack` 补上 extra page startup hijack，main reload 后与注入一起重装；真实 login subApp（route=login/path=phone）已验证：daily 注入成功、extra hijack `startup=1/rulesSel=2/applied=1`、runtimeErrors=0。真实 pet-desktop（小欧 petId=4025547）已创建并首帧渲染，但 extra-target hijack 的 reload 打断一次性 modalReady 握手 → `rendererFailed missing-input` → 宠物渲染失败；官方 1.1.8 同复现（第23轮）。第24轮已修：官方 `isExtraTarget()` 与 OO `scanExtraPages()` 均排除 `route=pet-desktop`（不再 attach/reload），实测小欧 pet window 存活并正常渲染；login 等其它 subApp 不变。
- **daily-recommend-history-30 卸载**：`keepData:false` 时 manager 报 `residueKeys`（`bncm.daily-history.v1.<uid>`、`bncm.daily-history.settings.v1`），已手动清理；无插件 `onUninstall`。
- **RNP 长标题**：1057px 宽时 RNP `title-scroll` 的 `--scroll-distance` 314.5 只按文本宽 302.5+gap 算，但 `.name-inner` 的 `min-width:100%` 把它撑到 616.9 → 0% 只显示「Bye Bye Love (Nu Jazz」，51% 显示「Nu Jazz Mix)」，末帧空白，全标题始终看不全；官方 ExtraNCM 1.1.8 同歌曲/同 254px 容器几何一致（name-inner 619 / dist 315.4），属 RNP 3.0.2 插件侧 bug，不做 OO 补丁。ResizeObserver 本轮未复现（历史偶发，归档 AppleNowPlaying 日志里也有）；`onProcessLyrics` core 规则 404 无匹配。
- **其它未测**：BetterMV word 对齐（插件侧 bug）、AppleNowPlaying 与现装的长期稳定性。

## 未声明 3.x 的插件

- 市场索引未声明 `ncm3-compatible: true` 的条目不纳入本兼容矩阵；
- 允许安装时只做二次确认，不承诺兼容；
- 不批量手动测试“未声明”插件，避免把 2.x/原生/废弃插件混进兼容结论；
- 如确实要测，单独标为“探索性”，不写成已支持。

## 2026-12 BetterNCM 市场新增插件（探索性，不计入 30 项矩阵）

> 2026-12-30 在 ExtraNCM 1.1.38 + 官方客户端 3.1.46.205697 上抽测。均先用 `compat:isolated` 在独立数据目录完成安装/加载/页面健康，再做针对性验证；不改变上述 30 项矩阵与计数。原始证据见内部归档 `ExtraNCM-internal-docs/validation/2026-12-30-new-market-plugins/`。

| 插件 | 版本 | 结论 | 已验证 | 未覆盖 / 备注 |
|---|---|---|---|---|
| OriginalCoverDL | 0.1.1 | ⚠️ 可加载，下载未实测 | 隔离安装/加载/页面健康 PASS；3.1 hijack 规则 `original-cover-dl-ncm3-rewrite-cover-url` 已 applied（总规则 4 / 前缀 2，0 错误）；`window.__originalCoverDL`、`window.__ocdlProgramCover` 已挂载；新客户端 `app.chunk.213fea4.js` / `24.chunk` 正则各命中 1 次 | 未实际下载歌曲验证封面替换效果 |
| skyline-lyric | 0.1.1 | ⚠️ 默认启动已修复（1.1.39+） | 隔离安装/加载/页面健康 PASS；`overlay.exe` 可释放并显示窗口；ExtraNCM 1.1.39 起 `app.exec` 子进程注入 `BETTERNCM_PROFILE=<ExtraNCM 数据目录>`，不手动设 env 默认复测：按钮「已启动（端口 60247）」、`port.json` 写入 ExtraNCM 数据目录、`/health` 200、`C:\betterncm` 不再创建 | 1.1.38 及更早版本默认失败；日志仍有 `onProcessLyrics` 缺失（走 fetch/XHR 兜底）与 Ctrl+Alt+L 热键占用提示；一次同时启用 hijack 的运行出现 `__skyWrapped` 启动异常（页面 XHR 原型时序，单独复跑未复现）；未测实际歌词/进度显示 |
| FrontendPlay3 | 1.01 | ⚠️ 仅加载验证 | 隔离安装/加载/页面健康 PASS | 未做真实播放、Worker 与音频接管验证；市场索引仍为 1.01（上游 1.1.0 更新 PR 未合入） |
| NCMParametricEQ | 1.01 | ⚠️ 仅加载验证 | 自动安装 FrontendPlay3 依赖；两插件均 loaded、页面健康 PASS | 未做真实播放、AudioWorklet DSP 与预设验证；上游 1.1.0 未进入索引 |
| ncm-tweaks | 0.4.3 | ⛔ 不支持（原生插件） | 安装计划阻断（`backend.dll`）；要求 `>=3.1.45 <3.1.47`（3.1.46 在范围内）仍因原生被阻断 | 不加载 native DLL 策略不变 |
| SettingsSaveFix | 1.0.1 | ⛔ 不支持（原生插件） | 安装计划阻断（`settings_save_fix.dll`） | 修 BetterNCM CEF 挂钩，ExtraNCM 不走该路径 |

## Leafmy BetterNCM-v3 分支专属 API 边界

不属于 ExtraNCM v1 契约，不为单个插件增加兼容层；详细说明见 notes。

- `window.plugin`：ExtraNCM 只把 `plugin` 作为入口参数传入，不挂 `window.plugin`；请使用 `plugin.onLoad` / `plugin.onConfig`。
- Promise 形 `betterncm.ncm.call(...)`：ExtraNCM 只透传 `window.channel.call`（同步返回），不是 Leafmy 分支的 Promise 包装；原生调用走 `channel.call(cmd, callback, args)`。
- 例：Leafmy 自研 `NCM Font Manager` 0.1.3 同时依赖上述两项；可加载（`ok:true`）但配置入口、字体枚举和原生字体路径会缺失或回退。不纳入 30 项矩阵计数，也不因它修改 v1 兼容语义。

## 复测方法

1. 使用独立数据目录启动 ExtraNCM；
2. 只安装一个插件（依赖除外）；
3. 安装后等待插件初始化完成；
4. 手动检查功能、视觉、设置页；
5. 卸载后确认客户端原生功能恢复；
6. 涉及关机的插件（如 rnp-video-background）不要在初始化未完成时立即卸载。

## 分类规则

- 框架问题：ExtraNCM 的加载、API、CSS 注入、hijack、管理器导致；修。
- 客户端更新问题：网易云 3.1.41 的 DOM/API 变化导致插件失效；记录，等上游适配。
- 插件自身问题：插件代码、依赖声明、选择器、外部环境；记录，不在框架里做专用补丁。

## 不推荐的插件写法

以下写法即使能用，也不建议进入插件生态：

1. 直接写客户端安装目录、替换客户端文件/DLL；
2. 自建 bat/vbs/快捷方式启动或重启客户端；
3. 直接 taskkill 客户端进程或修改启动快捷方式；
4. 把配置写到客户端目录、系统目录或桌面；
5. 依赖客户端私有窗口类/私有进程路径做关键功能；
6. v2 插件使用任意 app.exec 或任意路径 fs 绕过宿主能力。

v2 的正确做法：

- 启动参数 → client.launch；
- 重启客户端 → 宿主受控重启；
- 插件数据 → plugin-data/<slug>/；
- 客户端本体 → 只读。

## 插件侧可以自行修复的问题

这些不需要框架改代码，插件改实现即可。具体原因和复现说明见 docs/compatibility/notes.md。

| 插件 | 插件侧问题 | 建议修法 |
|---|---|---|
| material-u-theme-ncmv3 | 官方 v1.0.8 设置入口不渲染：`custom-scheme` 对象、`custom-dynamic-theme-color` 数组被再次 `JSON.parse` | 已是对象/数组就直接用；或 `loadSettingsFromDisk` 保留这两项的 JSON 字符串形态。补旧配置形态回归；不改框架 |
| BGEnhanced | 只主页生效、按钮 hover 才显示、不能恢复默认 | 补页面容器适配、常显按钮、增加恢复默认 |
| LyricBarNext | 未声明 RNPNext 依赖、与 RNP 冲突 | 声明 requirements，或打包自己的布局 CSS；和 RNP 协调 |
| FluentProgressBar | 仍按旧 .prg .has 写样式/指针 | 改适配 .slider-default，不覆盖旧结构，拖动调用原生 seek |
| HideLyric | 关闭客户端桌面歌词后仍 show；卸载时序 | show 前检查客户端开关；卸载时取消 worker/检查 launcher |
| MiniLyrics | 无时间戳 JSON 歌词原样显示 | 解析 JSON/无时间戳格式，过滤制作信息 |
| JapaneseFonts | 远程注音云函数失效 | 换本地词典/新接口，或明确只保留字体功能 |
| TinyNCM | 颜色列表请求旧 skin.ls.css 404 | 改读取当前客户端颜色来源；失败时隐藏颜色区 |
| remove-tracking-attribute | 只删 userid，不删 uct2 | 用 URLSearchParams 删除已知追踪参数或可配置列表 |
| ActionEnhancement | 搜索/分享/React store 全是旧选择器 | 更新选择器，改用 betterncm.ncm API，不读 React 内部 |
| easy-audio-visualizer | 没有数据源 | 声明 LibFrontendPlay 依赖，或适配原生音频；无源时显式提示 |
| StyleSnippet | 取消 prompt 生成 null.less；editor URL 假设旧 pluginPath | 处理空 prompt；使用正确的插件资源 URL |
| rnp-video-background | 卸载竞态触发 WSH 找不到 launcher.vbs | onUnload 取消 worker；启动前检查文件是否存在 |
| RevivedSource | 依赖 PluginMarket 却未声明 | 声明依赖；或迁移到正式插件源 API（需框架能力） |
| ZoomNCM | 生成 LF 换行 .bat，变量为空 | 改用 CRLF；但更根本应改走宿主启动参数，不再自建 bat/快捷方式 |

### 不能通过“插件改实现”变成支持

- **PluginMarket**：它就是另一套管理器，要支持只能把它改成普通插件并调用宿主安装 API，不再是原插件；
- **DowngradeOK**：改客户端安装包/DLL 的行为本身不在支持范围，修 iframe 也没用。
