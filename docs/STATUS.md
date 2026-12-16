# ExtraNCM 当前状态

> 本页是**当前状态唯一事实源**；其他文档只链接这里，不复制整段状态。
> 更新于 2026-12-16（1.0.5 发布准备中：1.0.4 后 6 路审计修复纳入正式发布，安全边界/状态同步/构建发布门禁/插件文档对齐；待回填发布与升级验证记录）。

## 版本

| 项 | 值 |
|---|---|
| 框架版本 | **1.0.5** |
| 当前维护 | 1.0.5 已发布（2026-12-16）：1.0.4 后 6 路只读审计修复（外链注入、secrets 命名空间/包络、engines 全链路、IPv6、市场路径、WebView2 导航、状态同步乱序、构建/发布门禁与文档/类型对齐）；1.0.4 已发布（2026-12-16）：修正 ENCM 图标 48px 透明留白导致的显示偏小（viewBox 裁到圆角底板边界，重导 16–256 ICO/PNG/favicon）；1.0.3 已发布：关于页构建提交（可跳转 GitHub commit）/开发者B站主页/版权与 NOTICE 改为 wmrasw、正式 ENCM 图标（关于页标题不显示图标；安装器仅向导右上角用新图标、Setup 程序图标为 Inno 默认）、更新简介摘要生成；`create-extrancm-plugin@1.0.1` 已发布 npm |
| 目标客户端 | 网易云音乐 3.1.x；完整验证基线 **3.1.41.205564**；当前目标 **3.1.44.205670**（P0 10/10 历史记录；1.0.0 双示例环境 smoke 16/17，hijack 0 规则非回归；1.0.1 运行时未变，沿用 1.0.0 验证结论；1.0.2 无运行时变更；1.0.3 无运行时变更；1.0.4 无运行时变更） |
| 兼容 API | v2 API 2.0（按稳定性约定）/ v1 BetterNCM 兼容 |
| 市场源 | 官方源只收录 `spectrum-overlay` |

## 验证状态

| 项 | 状态 |
|---|---|
| `npm run check` | 146 文件 0 失败 |
| `npm test` | 191 pass / 0 fail |
| helper 权限/归属 | 真机探针（3.1.44，helper 0.4.0）：v2 带票据调用 `app.captureScreen` 被拒（仅允许 `overlay.*`）；A 占用 overlay/FFT 时 B 收到明确占用错误；A close 后 B 可接管；A 禁用/页面重载后 owner 自动释放、B 可接管；`/api/helper/status` 返回 capabilities 与 owners；v1 原始通道保持兼容；owner 状态机在 `src/host/helper-ownership.mjs`，5 条单测覆盖首占/busy/close/stop/卸载释放/v1 抢占/互不干扰 |
| v2 兼容桥守卫 | 旧版配置页：v2 `onConfig` 忽略 + 开发者提醒 + 渲染器拒绝；v1 旧配置页仍可渲染（真机探针）。其余：真机探针（3.1.44）：10 项高风险 v1 调用被 `EXTRANCM_V2_COMPAT_BLOCKED` 拦截且未触达原始实现；`readConfig`/`findApiFunction` 首次调用输出 `[v2-compat]` 开发者提醒（重复调用不刷屏）；`ncm`/`services`/`app` 只读/`dom`/`require` 正常；v1 探针原始 `exec`/`fs`/`host`/`native fs`/`betterncmFetch` 仍可用且读文件成功；两个示例与纯主题无回归 |
| 官方市场插件 | 1.0.0 安装版从官方源安装 `spectrum-overlay 1.1.1`（权限 `audio.fft`）：FFT 正常运行（streamId 1/2，播放中 bins 非零 max≈0.085）、HUD canvas 1588×144、调试浮窗与 Ctrl+Alt+Shift+S 切换正常；禁用后 `audioFft` owner 释放、HUD 移除，重新启用重新占用；卸载后文件/数据/owner 清理，管理器检测到插件遗留 localStorage key；测试用插件与残留已清理，安装版恢复仅 player-takeover 2.0.0 / theme-accent 2.0.0 |
| 脚手架模板 / npm | **`create-extrancm-plugin@1.0.1` 已发布到 npm**（2026-12-16T07:37Z；latest=1.0.1；tarball `create-extrancm-plugin-1.0.1.tgz`，21.5 kB，shasum `395f1fa8103c3478638a69976c07039d237774ea`；registry 解包确认新模板 API；`npm pack` 后安装 CLI 生成 theme/player/combo 并打包通过）。模板：`theme` / `player` / `combo` 改用 1.0 稳定 API：theme 用 `ctx.theme.registerStyle` + `onOwnerChange` + `onConfigChange`，无自建 DOM/超大 z-index；player 用 `ctx.pages.onChange` + `mount(layer:'takeover')` + `ctx.ncm`/`ctx.events` + `ctx.pages.back()`，无固定几何/原生关闭选择器。1.0.0 隔离环境（3.1.44）真机验证：theme 样式/根类/热更新/禁用恢复；player 内容区 `(0,72) 1059×587`、原生页头/页脚保留、配置开关、禁用卸载、`back()` 退出；combo 两者兼有；模板静态回归通过 |
| `npm run smoke` | 1.0.0 隔离 P0 稳定子集 7 插件环境（advanced-playbar / AppleNowPlaying / ncm-better-mv / md3e-glass-theme / RefinedNowPlayingNext / TinyNCM / daily-recommend-history-30）：**17/17 通过**（hijack 3 规则 0 错误、boot mask、v2、管理器等）；安装版 + ExtraNCM-plugins 示例环境（6 插件）：16/17（hijack 0 规则，非回归）；源码双示例环境 16/17；全量 P0 10 插件同装时 3 个重字体插件使 dev 重载后恢复超过阈值触发客户端自动重启，未作为 smoke 结论 |
| `npm run build:examples` | 7 个示例包：player-takeover 2.0.0 / theme-accent 2.0.0 / 其余 1.0.0 |
| 示例发布（ExtraNCM-plugins） | 7 个示例已同步到 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) `examples/`（commit `98a16e3`；Pages run `49576121736` success）；[examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) 提供 7 个 `.plugin` 下载；实测全部下载且 size/sha256 与清单一致，在安装版 1.0.0 中逐个安装/加载（player-takeover 2.0.0 开合布局/hideFooter/退出恢复与 theme-accent 2.0.0 通过；6 插件环境 smoke 16/17）；测试用额外示例已清理，保留 player-takeover 2.0.0 / theme-accent 2.0.0（文件哈希与 Pages 包一致）；不进入市场索引 |
| 1.0.2 发布 | Release workflow run `49769874377`（build + publish success；dry-run `49769190367` success；head/`tag v1.0.2` → `8c24497`）；发布于 2026-12-16T10:01:49Z；Release 资产 Setup `a4fee649…`（28,135,195 B）/ ZIP `0f393d43…`（37,230,784 B）/ `SHA256SUMS.txt` 与根 `update.json` digest 一致；`update.json` 由发布提交 `ade6b90` 推回；`npm run check:release` full 通过；候选便携版 1.0.2 隔离验证：管理器菜单 flags 全程 `0x0`、状态同步 E2E 通过（首次仅 `/api/snapshot`、空闲页面 API 0 请求、禁用/启用插件由快照推送更新、刷新发出 `/api/snapshot`、页面 presence 0）、安装器 VersionInfo=1.0.2；安装版 1.0.1 `update/check?refresh=1` 返回 current=1.0.1 / latest=1.0.2 / updateAvailable=true；本机 1.0.1→1.0.2 管理器内更新验证通过（见下行） |
| 1.0.5 发布 | 待回填 |
| 1.0.5 升级（管理器内） | 待回填 |
| 1.0.4 发布 | Release workflow run `49810642998`（build + publish success；dry-run `49809820973` success；head/tag `v1.0.4` → `aa5fdce`）；发布于 2026-12-16T13:45:03Z；Release 资产 Setup `6376ad5f…`（28,225,755 B）/ ZIP `49b91777…`（37,329,429 B）/ `SHA256SUMS.txt` 与根 `update.json` digest 一致；`update.json` 由发布提交 `935407a` 推回；`npm run check:release` full 通过；候选便携版 1.0.4 隔离验证：关于页版本 1.0.4、buildCommit `aa5fdce`、无标题图标、favicon/版权/B站按钮正常；管理器/启动器 32px 图标 bbox 32×32、实色覆盖 93.8%（修复前 30×30 / 73.4%），与网易云 95.3% / B站 94.5% 对齐；Setup VersionInfo=1.0.4、程序图标保持 Inno 默认；1.0.3 `update/check?refresh=1` 已见 latest=1.0.4 并展示新摘要 |
| 1.0.4 升级（管理器内） | 本机 1.0.3→1.0.4 管理器内更新成功：`update-state.json` kind=installer、version=1.0.4、previousVersion=1.0.3、at=2026-12-16T13:46:11.525Z；下载包 SHA256 `6376ad5f…`、大小 28,225,755 与 Release/update.json 一致；`current.txt`/app/卸载注册表=1.0.4，旧 `app/1.0.3` 已清理；host runtimeVersion=1.0.4、buildCommit=`aa5fdce…`、health OK；`update/check` current=latest=1.0.4、updateAvailable=false；管理器正常打开；安装版管理器宿主/启动器 exe 32px 图标 bbox 32×32、实色 93.8%；用户配置与数据目录保留（升级前插件目录已为空，非更新删除；未做插件保留验证） |
| 1.0.3 发布 | Release workflow run `49805075355`（build + publish success；dry-run `49804430426` success；head/tag `v1.0.3` → `a7d6acd`）；发布于 2026-12-16T13:15:46Z；Release 资产 Setup `3cb9bff2…`（28,220,418 B）/ ZIP `c1add398…`（37,323,379 B）/ `SHA256SUMS.txt` 与根 `update.json` digest 一致；`update.json` 由发布提交 `9dc5fbc` 推回；`npm run check:release` full 通过；候选便携版 1.0.3 隔离验证：关于页版本 1.0.3、buildCommit `a7d6acd` 可跳转对应 commit、无标题图标、favicon 与版权 wmrasw、开发者B站主页按钮；安装器 VersionInfo=1.0.3，Setup 程序图标 Inno 默认、向导右上角新图标；管理器/启动器新 ENCM 图标；1.0.2 `update/check?refresh=1` 已见 latest=1.0.3 并展示新摘要；`npm test` 151 通过、`npm run check` 138 文件、check:links 71 文件 |
| 1.0.3 升级（管理器内） | 本机 1.0.2→1.0.3 管理器内更新成功：`update-state.json` kind=installer、version=1.0.3、previousVersion=1.0.2、at=2026-12-16T13:22:27.527Z；下载包 SHA256 与 Release/update.json 一致；`current.txt`/app/卸载注册表=1.0.3（`ExtraNCM 1.0.3`），旧 `app/1.0.2` 已清理；host runtimeVersion=1.0.3、buildCommit=`a7d6acd…`、health OK；`update/check` current=latest=1.0.3、updateAvailable=false；管理器正常打开且标题栏新图标；用户配置与数据目录保留（升级前插件目录已为空，非更新删除；未做插件保留验证） |
| 1.0.2 升级（管理器内） | 用户管理器内更新成功：`update-state.json` kind=installer、version=1.0.2、previousVersion=1.0.1、at=2026-12-16T10:13:09Z；`current.txt`/`app`/卸载注册表=`1.0.2`；插件 `player-takeover 2.0.0` / `theme-accent 2.0.0` 与配置保留；host runtimeVersion=1.0.2、health OK、客户端 3.1.44 注入且插件 loaded、安装版 smoke 16/17（hijack 0 规则，非回归）；安装版管理器打开后 UI 线程 flags 全程 `0x0`（无隐藏菜单循环）；`update/check` current=latest=1.0.2、updateAvailable=false |
| 1.0.5 内容 | 6 路只读审计（文档一致性 / 核心后端 / UI·宿主·helper / 测试与发布 / 插件 API / 安全）后修复：外部链接 `cmd.exe` 注入改无 shell 启动；secrets 命名空间校验与 result 包络；engines 覆盖 startup_script/hijacks/client.launchArgs；net 私网 IPv6 与市场依赖 slug 越界；WebView2 顶层导航 origin 限制；readBody 错误兜底/413；overlay owner 事务；状态同步乱序保护；搜索/市场源/API 错误文案修复；build-portable UI 重建与 SourceDir 派生 + check:release 校验；release guard 与 CI 权限；插件文档/类型/示例/validator 对齐；`npm test` 191 通过、`npm run check` 146 文件、`check:links` 71 文件；待发版 |
| 1.0.4 内容 | 软件图标显示偏小修复：`assets/extrancm.svg` 原 1024 画布四周 48px 透明边距（底板 928×928，占 90.6%）在 Windows 固定图标位中实际可见 30×30@32、实色覆盖 73.4%；将 `viewBox` 改为 `48 48 928 928`（裁到圆角底板边界、等比铺满画布，圆角半径对应 256），重导 16/20/24/32/40/48/64/128/256 ICO、`extrancm-256.png`、`ui/public/favicon.png`；32px 实测可见 32×32、实色覆盖 93.8%，与网易云 95.3% / B站 94.5% 对齐；`npm test` 151 通过、`npm run check` 138 文件 |
| 1.0.3 内容 | 关于页：构建提交行（Actions 注入 `EXTRANCM_BUILD_COMMIT=github.sha`，本地回退 `git HEAD`；`build/build-info.json` 随便携版打包；短 hash 可跳转 GitHub commit）、开发者B站主页按钮（`space.bilibili.com/384790552`）、版权与 `NOTICE` 改为 wmrasw；标题旁不显示图标。软件图标：正式 ENCM 图标替换旧占位 `assets/extrancm.ico`（SVG 源 + 16–256 九尺寸 ICO）；管理器宿主/窗口、便携版启动器、应用快捷方式、favicon、README 接入；安装器仅向导右上角用新图标，Setup 程序图标保持 Inno 默认（`WizardSmallImageFile`，无 `SetupIconFile`）；`AppCopyright` 改为 wmrasw。更新简介：`buildUpdateNotes` 取 CHANGELOG 当前版本段摘要并回填 1.0.2。`npm test` 151 通过、`npm run check` 138 文件 |
| 更新简介（元数据修复） | `prepare-release` 的 `update.json` `notes` 改为 CHANGELOG 当前版本段摘要（新增 `buildUpdateNotes`），不再写死 `ExtraNCM x.y.z`；已回填 1.0.2 简介（`update.json` 资产哈希不变）；`test/release-notes.test.mjs` 覆盖摘要/首条/截断；管理器仅在发现新版本时显示简介框（1.0.2 已是最新时不显示），后续版本更新提示将显示实际摘要 |
| 1.0.1 发布 | Release workflow run `49748041816`（build + publish success；dry-run `49747390457` success；head/`tag v1.0.1` → `e6a252f`）；发布于 2026-12-16T07:56:47Z；Release 资产 Setup `4ade4b37…`（28,126,899 B）/ ZIP `9d64e1d0…`（37,223,098 B）/ `SHA256SUMS.txt` 与根 `update.json` digest 一致；`update.json` 由发布提交 `2a7c937` 推回；`npm run check:release` full 通过；安装版 1.0.0 `update/check?refresh=1` 返回 current=1.0.0 / latest=1.0.1 / updateAvailable=true；1.0.1 安装器 VersionInfo=1.0.1、候选便携版隔离启动（runtimeVersion=1.0.1、health OK、manager HTTP 200）通过 |
| 管理器输入卡死（1.0.2） | 旧管理器打开 5s 后 UI 线程 `flags=0xC`（`GUI_INMENUMODE` 与 `GUI_SYSTEMMENUMODE`，`menuOwner=ExtraNCMManager`）且 WebView2 CDP 挂起；新构建启动/重开/聚焦脚本/`focus-client` 全程 `0x0`；OS 级鼠标移动与滚轮送达 WebView2（`mousemove`/`wheel` 事件与 `:hover` 命中）、OS 点击可切换市场页；直接投递 `WM_SYSCOMMAND/SC_KEYMENU` 与真实 Alt 敲击后 `flags` 仍为 0；`test/manager-focus-guard.test.mjs` 通过；详见 [incidents.md](quality/incidents.md) 2026-12-16 条与 [manager-ui.md](framework/manager-ui.md) |
| 管理器状态同步（1.0.2） | 主状态首次加载/手动刷新/宿主推送统一走 `/api/snapshot`（`ui/src/state-sync.js` 解析 + revision 去重），移除页面重复 `/api/manager/presence`；隔离真机：首次加载仅 `/api/snapshot`，空闲 10s 页面 API 请求=0，host API 禁用/启用 `theme-accent` 后页面由快照推送更新、期间页面无请求，点击刷新发出 `/api/snapshot`，页面 presence=0；`test/manager-state-sync.test.mjs` 通过 |
| 1.0.1 升级（管理器内） | 用户管理器内更新成功：`update-state.json` kind=installer、version=1.0.1、previousVersion=1.0.0、at=2026-12-16T08:08:30Z；`update-setup.log` 记录 `Installation process succeeded`；`current.txt`/`app`/卸载注册表=`1.0.1`；插件 `player-takeover 2.0.0` / `theme-accent 2.0.0` 与配置保留；host runtimeVersion=1.0.1、health OK、helper 运行、客户端 3.1.44 注入、`update/check` current=latest=1.0.1、updateAvailable=false；安装版 1.0.1 smoke 16/17（hijack 0 规则，非回归） |
| CI / Windows build | v1.0.0 发布成功：Release workflow run `49571273017`（build + publish success；tag `v1.0.0` → `5d5ba06`）；dry-run run `49564355427` success；Release 双资产 + `SHA256SUMS.txt` digest 与根 `update.json` 一致，`npm run check:release` full 通过；发布提交 `de29d8b` 由 workflow 最后推回 |
| API 稳定性 | [stability.md](plugin/stability.md) 已定稿：Stable / Experimental / 高风险不承诺 / 明确不支持；1.0 是 v2 兼容承诺起点，0.x v2 不承诺 |
| 隔离兼容 | **1.0.1 × 3.1.44 全量 30 插件隔离 29/30 通过**（2026-12-16，`npm run compat:isolated --strict --timeout 70000`；报告见 [isolated-1.0.1.md](compatibility/isolated-1.0.1.md)）；唯一失败 `amll-ws-connector` 为原生插件依赖（`InfLinkrs`），与 0.11.1 基线一致；含 P0 10/10；1.0.0 P0 10 插件隔离 10/10（[isolated-1.0.0.md](compatibility/isolated-1.0.0.md)）保留 |
| 完整功能矩阵 | 3.1.44：P0 10/10 加载/健康通过，0.13.2 smoke 17/17；0.8.0 + 3.1.44 P0 自动隔离 10/10 通过；P0 功能/配置手工复测 10/10 完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录兼容限制），清单见 [matrix-0.8.0.md](compatibility/matrix-0.8.0.md)；**1.0.0：P0 10 插件隔离 10/10、稳定子集 7 插件 smoke 17/17；1.0.1：全量 30 插件隔离 29/30（唯一失败为原生依赖预期项）**；人工功能全量复测沿用历史，未在 1.0.0/1.0.1 重跑 |
| 干净环境安装 | 历史：Windows 10 22H2 + WebView2 + 3.1.44 干净 VM 完成 0.8.0 验收（更新/卸载/插件保留/客户端运行中更新/下载取消/全局热键/WebView2 缺失自动安装）；0.9/0.10 未在干净 VM 重跑；本机已记录 0.8.4→0.9.0、0.9.1→0.10.0、0.11.1→0.12.0、0.12.0→0.13.0、0.13.0→0.13.1、0.13.1→0.13.2、0.13.2→0.14.0 升级。**1.0.0：CI 候选与 Release 构建/哈希校验通过；本机 0.14.0→1.0.0 桌面升级验证通过（current.txt/app=1.0.0、卸载项 `ExtraNCM 1.0.0`、插件与配置保留）；安装版 runtimeVersion=1.0.0、客户端 3.1.44 注入、`update/check` current=latest=1.0.0、updateAvailable=false；7 个 ExtraNCM-plugins 示例包下载校验并实测安装；便携版候选在隔离 `LOCALAPPDATA` 下启动 host（runtimeVersion=1.0.0、health OK、管理器可用）通过；**2026-12-16 干净 VM 验收（用户）：1.0.0 全新安装、启动注入、插件安装/运行、卸载正常；WebView2 缺失自动安装与“保留/删除用户数据”分支未单独记录（0.8.0 历史验收）** |

## 已实现能力

- v1：BetterNCM 插件、旧配置页兼容、hijacks、热启用/禁用；v1 为信任模式，1.0 未改变其行为。
- v2：manifest 校验（强制 `manifest_version: 2`）、ctx 能力票据、slots、library、`ctx.events`（含 `once`）、库导出契约、`ctx.layers`、`ctx.pages` 页面状态/安全内容区/挂载/返回、`ctx.theme` 托管样式与 owner 信号、SSE 配置推送、`ctx.ncm` 播放/进度/`seek`、`incompatibleWith`、`client.launch`、`market.sources`、`audio.fft`、`process.spawn`、`ctx.fs.pickFile`、config.schema/page；`onAllPluginsLoaded` 回调传 `ctx`，运行时版本由 build 注入 package 版本（1.0.0 起一致）。
- 播放页插槽：`ctx.pages.mount(node, { slot:'player-content' })` 只保留“插入原生容器 + 隔离原生内容 + 卸载清理”；布局、原生 chrome 透明化/隐藏与安全区 padding 由 `player-takeover` 2.0.0 示例用 DOM/CSS 自行处理；`player-takeover` 需 ExtraNCM ≥1.0.0（0.14 旧示例包不兼容）；`theme-accent` 2.0.0（浅色默认/深色可选/纯主题协调）。历史 0.14 记录见 [player-takeover-0.14.md](compatibility/player-takeover-0.14.md)。
- v2 边界与守卫：v2 是 v1 的扩展；安全/通用 v1 能力（`ncm`、`services`、`utils`、`app` 只读信息、`dom` 等）继续放行；v2 词法兼容桥拦截 `app.exec`/任意路径 `fs`/原始 `host.*`/`plugin.*`/`betterncmFetch`/`native.fs`，对 `ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用给插件开发者控制台提醒；直接访问 `window.betterncm` 等仍可绕过，不是沙箱；`ctx.ncm`/`ctx.services` 是原始对象别名；重复 `ctx.host.netFetch` 已移除；v2 旧版 `onConfig` 忽略并提醒、渲染器拒绝，v1 保留；详见 [v2-compat-guard.md](plugin/v2-compat-guard.md)、[boundary.md](framework/boundary.md) 第 8 节与 [stability.md](plugin/stability.md)。
- helper：可选伴生进程（0.4.0），提供悬浮窗、系统输出 FFT、主屏截图、NCM 窗口外框、文件选择框、资源管理器定位、管理器全局热键；v2 单实例独占、`helper.overlay` 仅 `overlay.*`；`/api/helper/status` 返回 capabilities/owners；详见 [helper.md](framework/helper.md)。
- 1.0 发布门禁：`check:release:source` 校验 package/lock/Inno 与 README/STATUS/COMPATIBILITY/release.md 版本一致及 CHANGELOG 当前版本段；`release.yml` 仅 master、串行、build/publish 锁定同一 SHA、Release 附带 `SHA256SUMS.txt`、最后提交 `update.json`；CI/Windows/Release 均执行 `build:examples`。
- 管理器：插件/配置/市场/诊断/设置、槽位冲突、v2 徽章、权限确认、原生依赖阻断、长操作遮罩/超时；宿主每 4 秒拉取 `/api/snapshot` 并通过 WebView2 消息静默更新；插件详情支持主页/源码与包内更新日志；本地安装二进制流式上传；市场安装流式下载；关于页含检查更新、下载进度/取消、SHA256 校验和安装更新。
- 官方插件仓库：[ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) 同时维护 Pages 市场源（`plugins/` → `plugins.json`）与示例包（`examples/` → `examples/examples.json`）；1.0.0 示例已同步（`98a16e3`），不进入市场；
- 工具与分发：脚手架 `create-extrancm-plugin` **npm 1.0.1**（2026-12-16 发布；extension/theme/player/combo/page/pickfile/library；模板 `engines.extrancm >=1.0.0`）、打包器、隔离兼容工具、便携版构建、per-user 安装器、WebView2 检查/自动安装下载页；安装器/便携包均未签名。脚手架 1.0.1：theme/player/combo 模板改用 1.0 稳定 API（`ctx.theme.registerStyle`/`onOwnerChange`、`ctx.pages`/`takeover`、`ctx.ncm`/`ctx.events`、`ctx.pages.back()`），已真机验证；框架 1.0.1 已发布（2026-12-16，tag `v1.0.1`）。
- 性能/生命周期/日志/快捷方式：事件循环监控、SSE FFT、5MB 轮转日志与脱敏、客户端退出且管理器关闭后 host 静默退出、独立“网易云音乐（ExtraNCM）”快捷方式、NCM 路径检测/向导/设置、全屏与示例 chrome 自管。

## 已知限制

- 不支持 native DLL 插件、2.x、客户端本体修改/降级/替换型市场；`ctx.process.exec`、通用 `mountFile/mountDir` 不提供（`process.spawn` 已实现）。
- v1 插件是信任模式；v2 权限是声明 + 托管路径检查，**不是安全沙箱**；v1 兼容全局/DOM/页面 token 不受其约束；v2 兼容桥守卫只约束词法入口，直接 `window.*`/DOM 绕过属审查边界；插件是可信本地代码。
- helper 可选；`audio.fft` 仅系统输出 WASAPI loopback（32-bit float，单路、8–256 bins、1–30fps）；overlay 为单实例文本 Label；helper 缺失时 FFT 返回 `available:false`、overlay 调用失败；原生能力按 [helper.md](framework/helper.md) 文档范围，不承诺设备级/进程级采集或多屏 DPI 精准。
- `player-takeover` 2.0.0 要求 ExtraNCM ≥1.0.0，直接依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper`；客户端改动 chrome 结构时需随示例更新。0.14 时期示例 `player-takeover-1.0.0` 不兼容 1.0，请替换；示例不内置在安装包/便携版中。
- 1.0.4 无运行时/API/helper/更新逻辑变更（仅图标源与导出资源修复），完整矩阵沿用 1.0.0/1.0.1 记录，未在 1.0.4 重跑；本机 1.0.3→1.0.4 管理器内更新已验证（升级前插件目录已为空，非更新删除；未做插件保留验证）；1.0.3 无运行时/API/helper/更新逻辑变更（仅关于页/品牌图标/构建元数据与安装器图标声明调整），完整矩阵沿用 1.0.0/1.0.1 记录，未在 1.0.3 重跑；本机 1.0.2→1.0.3 管理器内更新已验证（升级前插件目录已为空，非更新删除；未做插件保留验证）；1.0.2 无运行时/API/helper/安装器逻辑变更，完整矩阵沿用 1.0.0/1.0.1 记录，未在 1.0.2 重跑；本机 1.0.1→1.0.2 管理器内更新已验证（候选安装器/便携版与隔离真机另验）；1.0.1 运行时/API/helper/安装器逻辑未变；1.0.1 已完成全量 30 插件自动隔离（29/30，唯一失败为原生依赖预期项），人工功能全量复测沿用 1.0.0 记录；本机 1.0.0→1.0.1 管理器内更新已验证（安装器/便携版候选另验）；3.1.41 真机、FM/语音/一起听真实回退页未在 1.0.0 重跑；全量十插件同实例 smoke 17/17 未在 1.0.0 重现（P0 10 插件逐个隔离 10/10、7 插件稳定子集 smoke 17/17）；干净 VM 全新安装/注入/插件/卸载已验收（2026-12-16），WebView2 缺失自动安装与数据保留/删除分支未单独重跑；窗口全屏与黑胶/FM（经黑胶）在 3.1.44 验证；`ctx.ncm.seek` 普通播放/原生拖动/暂停恢复已验证，一起听/语音页未覆盖；0.13 回退页 `back()` 仅尝试 Esc，可能返回 unsupported/failed。
- 1.0.5 未覆盖：partial loaded 多 target owner 语义、detectInstallMode 自定义安装目录、helper FFT stop/start 与 FindNcmWindow 筛选、DNS rebinding TOCTOU、WebView2 运行期端到端验证、release publish 对候选 update.json 的交叉校验等，留待后续。
- 原生右键菜单由原生层绘制，主题 CSS 无法覆盖；`theme-accent` 默认浅色，深色背景时菜单仍为浅色（v2-gaps #17）；`player-takeover` 默认隐藏原生底栏，音量/播放列表/歌词/音质入口不可用，可在管理器关闭 `hideFooter` 恢复。
- 管理器中“非 P0/30 插件完整功能矩阵”仍继续按版本抽样；0.8.0 起 P0 完成手工复测（5 ✅ / 5 ⚠️）。
- 安装版更新（M2.2）：安装器静默/进度升级，失败提示；不提供自动回滚；安装器/便携包未签名，自动更新信任 GitHub 发布源，不做独立清单签名（详见 SECURITY.md）。
- `theme-accent` 2.0.0；`player-takeover` 2.0.0；其余示例 1.0.0。官方长期维护的只有 `spectrum-overlay`，示例仅用于教学与验证，不自动上架。

## 权威文档

- API 能力：[plugin/api-coverage.md](plugin/api-coverage.md)
- 稳定性约定：[plugin/stability.md](plugin/stability.md)
- v2 实现状态：[plugin/spec-v2.md](plugin/spec-v2.md)
- 兼容矩阵：[../COMPATIBILITY.md](../COMPATIBILITY.md)
- 伴生 helper：[framework/helper.md](framework/helper.md)
- 发行流程：[framework/release.md](framework/release.md)
- 回归：[quality/regression.md](quality/regression.md)
- 性能：[quality/performance.md](quality/performance.md)
