# Open Orpheus 管理模式（ExtraNCM 主管理器，2026-12-19）

> 2026-12-19 设计调整：移除独立「Open Orpheus 宿主」侧栏页，改为设置里的全局「管理模式」切换；Open Orpheus 模式复用原有插件页 / 设置页等 ExtraNCM 管理器界面。
> 产品原则：**Open Orpheus 的完整管理由 ExtraNCM 管理器承担**（类似 LSPosed Manager 而不是 KernelSU WebUI）。客户端内只保留由管理器 `open-config(slug)` 调起的单插件 onConfig 配置页；另有 `app.showClientPanel` 默认关闭、与官方同款的「插件」排障面板。启停/卸载/重载/市场/诊断等管理功能只在管理器。

> 2026-12-20：adapter `v0.1.0-alpha.9` 已发布（RNP 歌词颜色/进度条与 reload hijack 修复、comment-filter hijack 兼容；沿 alpha.8 的 v1 fs.readFile/writeFile/unzip/app.exec 补齐、BetterMV 场景预览修复）；兼容性记录/回归见 [docs/compatibility/open-orpheus-alpha-9.md](../compatibility/open-orpheus-alpha-9.md)。

## 模式切换

- 「设置 → 管理模式」Card（位于设置页最上方）两个按钮：`官方客户端` 与 `Open Orpheus`；当前模式按钮 primary、文案带「· 当前」，切换中 loading/禁用。用户可见模式名固定为 `官方客户端` 与 `Open Orpheus`（`app.managerHostMode` 持久化值仍为 `extrancm` / `open-orpheus`）。
- 当前模式存主 manager 配置 `app.managerHostMode`（`extrancm` 默认；`open-orpheus` 为 Open Orpheus 模式）。
- 侧栏保持原顺序：插件 / 配置 / 市场 / 诊断 / 设置 / 关于；**不再有「Open Orpheus 宿主」独立菜单**。旧 `ui/src/OpenOrpheusHostView.jsx` 与 `.ncm-oo-*` CSS 已删。
- 切换成功后重置 snapshot gate、清空旧 snapshot / configSlug / detail / 搜索，view 回「插件」，按新 hostMode 重新加载（不用整页 reload）。

### 术语口径（2026-12-19 第 9 步）

- 管理器 UI 名词优先沿用官方客户端页面：`插件` / `v1 插件`、`插件目录`、`重载客户端页面`、`3.x 兼容` / `索引未声明 3.x` / `非 3.x（不兼容）`、`版本守卫`。
- Open Orpheus 专属对象：`兼容层插件`（原 UI 的「适配器 / adapter」）、`兼容层插件目录`（adapterDir）、`Open Orpheus 版本`（原「宿主版本」）、`控制模式`（原「宿主模式」）、`兼容层能力`（原「宿主能力」）。
- `插件目录` 指 userPluginsDir；`兼容层插件目录` 指 adapterDir，二者不再混叫。
- `重载客户端页面` 同时用于官方客户端与 Open Orpheus；OO 的「重载主页面」旧文案已移除。
- v2 支持（2026-12-27，1.1.23 起）：OO adapter 提供 `alpha-results-v2.json`；主管理器概览/快照合并 v2 行（apiVersion/manifestVersion 2、slots、permissions）并接受本地 v2 `.plugin` 安装校验。v2 的 config.schema 表单/保存已接（adapter 控制通道 `plugin-config` → `state.setConfig` → `onConfigChange`）；v1-v2 主题冲突按启用顺序停旧启新（最近启用者胜；无启用记录按 name/slug 兜底）：v2 theme 加载前比较已加载的 v1/v2 theme，落选者持久停用并写 `themesDisabled`/`conflictWinner`，overview 以 `themesDisabled` 过滤 loaded/loadOrder 并标记 disabled，同时将 v2 `state:disabled` 纳入 `injection.disabled`；并接 v2 权限 host 服务 `files` / `net.fetch` / `local.net` / `secrets` 与 secret 字段（per-load capability ticket）；`ctx.process.spawn` / `kill` 已接（manifest binaries、sha256/platform/path、per-slug 进程生命周期，0.2.0-alpha.3 WIP）；其余权限仍 blocked。`ctx.pages` / `ctx.layers` 已接（OO DOM id 与 page:vinylPage store 兼容）；`ctx.assets.url` 已接（capability loopback URL，overview `pluginAssets`）；v2 `config.page` 已接（管理器 OO 模式用 capability iframe，init/ready/save → OO config + `onConfigChange`）。更多 ctx 能力尚未接。OO 市场沿用官方 `marketCompatibility` 文案与过滤；权限提示统一为「v1 插件权限仅作提示，不限制调用；v2 插件未声明的调用会被拒绝」。
- 用户已确认：保留 `控制通道` / `控制模式` / `版本守卫` / `兼容层能力` 等 OO 诊断词；配置方式改回官方 `旧版应用内` 标签 + 官方旧版占位页 + `打开应用旧配置窗口` 按钮；重启 modal 保留 `重启 Open Orpheus？`；原 `已安装 · 等待启用` 状态徽章在 2026-12-24 改为状态标题摘要后删除，页面菜单也更名为「兼容层」。
- 2026-12-19 按用户要求删除冗余提示：市场/配置/设置三个 OO 说明 Alert；Orpheus 描述只保留「负责把 ExtraNCM 的插件能力接入 Open Orpheus」；「当前模式」不再带括号实现说明。

## 复用原插件页（Open Orpheus 模式）

- `GET /api/open-orpheus/snapshot` 返回**与 `/api/snapshot` 相同形状**的 `context / plugins / runtime / hijacks`；App 仍走 `normalizeSnapshot → snapshotGate → applySnapshotState` 原链路。
- `context.hostMode = "open-orpheus"`，含 `attached/clientRunning/clientVersion/pluginsDir/bootId/eventLoop` 等原字段；`context.openOrpheus` 带 `available/reason/message/control/...` 供提示用。
- `plugins.plugins[]` 填成原插件对象：`ok:true`、`nativePlugin:false`、`ncm3Compatible:true`、`disabled`，以及从 v1 `.plugin` manifest 或 v2 results 读出的 `apiVersion`/`manifestVersion`、`author`、`type`、`slots`、`permissions`。v1 沿用旧字段；v2 行为 apiVersion:2、manifestVersion:2。
- 原 `pluginsView` 未另起：统计卡、搜索、主题/扩展/已禁用 Tabs、Table、启用 Switch、详情 Drawer 都复用。
- Open Orpheus 的 写操作仍走 `POST /api/open-orpheus/action`：Switch → `{action:"set-plugin-enabled", slug, enabled: !!p.disabled}`；头部 `重载客户端页面` → `{action:"reload"}`；成功后 1s / 3s 各刷新一次，失败 notify.error。
- 头部在 OO 模式：显示 `Open Orpheus` Tag；隐藏安全模式 Switch 与「以注入模式重启」；保留 搜索（仅插件页）/ 刷新 / 重载客户端页面；隐藏 ExtraNCM 的未注入/崩溃等告警。`ctx.openOrpheus.available === false` 时显示 warning Alert。
- OO 模式每 5 秒轮询 `/api/open-orpheus/snapshot`；忽略来自 ExtraNCM host 的 WebView2 `snapshot:` 推送（切回原生后恢复原推送）。

## 诊断页（Open Orpheus 模式）

- `DiagnosticsView` 按 hostMode 分流：原生仍请求 `/api/diagnostics` 等原接口；OO 模式直接使用 `ctx.openOrpheus`（来自 `/api/open-orpheus/snapshot` 的 live 数据），不请求 ExtraNCM 诊断接口。
- 复用原 `Card`、`ncm-row`、`Tag`、`Pre` 排版；同时补上原缺失的共享 `.ncm-row/.ncm-k/.ncm-v` CSS（标签列 + 分隔线），原诊断页和 OO 诊断页都更可读。
- 两模式诊断统一排序：**运行时 → 运行日志 → 客户端 / 注入器 →（原生多 Hijack）→ 插件 → 路径 →（原生多 助手 / 管理器 / 热键）**。
- OO：**运行时**（Open Orpheus 版本/控制模式/Electron/兼容层插件/守卫/能力）、**运行日志**（logTail 预格式化 + 打开日志目录）、**客户端 / 注入器**（客户端运行/客户端版本/注入状态、控制通道、PID、启动时间、页面 target、激活时间等）、**插件**（插件加载 / 总数、已加载/已禁用、错误、加载顺序、插件文件、快照时间等；原「注入快照」改名）、**路径**（dataDir/adapterDir/userPluginsDir/logFile/resultsFile/guardFile/metadataFile）。
- 原生：**运行时** extra 也显示「每 5 秒自动刷新」；`数据目录`/`插件目录` 从运行时移到新增的 **路径** Card（带打开插件/数据目录按钮），与 OO 对齐；`运行日志` 与其余卡片顺序不变（原顺序本就是 `运行时 → 运行日志 → 客户端 / 注入器 → Hijack → 插件`，末尾加 `路径 → 助手 / 管理器 / 热键`）。
- 顶部「刷新」调用当前 hostMode 的 load；两模式都显示自动刷新提示。`available === false` 或控制通道不可用时显示 warning；不显示 ExtraNCM 专属的「打开客户端 DevTools」「导出诊断」按钮（后续再接）。

## 插件详情与目录（2026-12-19 第 2 步）

- v1 manifest 富化新增：`description`、`authorLink`（`author_link(s)`）、`homepage`、`repository`（`repo`/`source.repo`）、`entry`（`injects.Main[0].file`/`startup_script`）、`file`、`fileSize`、`requireRestart`、`betterNcmVersion`、`ncmVersionReq`、`ncm3Compatible`。
- 详情 Drawer 两种模式统一样式：都显示 `API 版本`（OO 下映射为 v1）、类型、slug、版本、作者、需要重启、来源、入口、完整文件路径、文件大小、状态；`Hijack` 行也统一按原逻辑显示（`未应用`）。OO 下额外有真简介、作者链接、主页/源码。把 OO 专属的「宿主 / 协议」和「BetterNCM 要求 / 客户端版本要求」行去掉（不再使用 BetterNCM 品牌字段；manifest 字段仍保留在数据里）。
- 详情按钮区两种模式都有 `打开插件目录`；`重载客户端页面` 与启用/禁用一样走既有 action；`卸载插件` 已启用（见下）；`重启客户端` 已接（见下），配置入口不显示。
- `openFolder(kind)` 恢复真实调用 `/api/app/open-folder`，该路由现在按 `app.managerHostMode` 分支：OO 模式允许 `plugins`/`data`/`logs`/`adapter`（`resolveOpenOrpheusFolder` 白名单，`logs`→兼容层插件目录），`manager` 仍为管理器目录；其它 kind 拒绝。官方客户端模式原逻辑不变。
- 设置「文件位置」在 OO 模式下增加 `打开日志目录` 并更新描述；诊断「路径」Card 增加 `打开插件目录` / `打开日志目录` / `打开兼容层插件目录` 三个按钮（都走同一个 `openFolder`）。

## 本地安装 / 卸载（2026-12-19 第 3 步）

- 三个 token 保护接口：`POST /api/open-orpheus/plugins/inspect-local-binary?filename=…`（原始字节流/≤64 MB，zip+manifest 校验）、`POST .../install-local-binary?filename=…`、`POST /api/open-orpheus/plugins/uninstall {slug}`。
- 安装校验：zip 用 `safeUnzip`；必须有根 `manifest.json`、`manifest_version === 1`、`name`、`version`；slug 来自 manifest 或文件名 fallback 并限定 `[A-Za-z0-9._-]`；文件名不能含路径分隔符且必须以 `.plugin` 结尾；slug 同名的旧 `.plugin` 文件会被安全替换（`atomicWriteFileSync` 写入后删除旧文件），同文件名属于其他 slug 会被拒绝。
- UI 两个模式共用同一个 `安装本地插件` 文件选择 + 原确认 Modal（权限/可执行/Hijack 等原字段保留）；OO 下若 `existing` 存在显示「已安装同名 slug 插件…会替换」告警；成功后调用 `{action:"reload"}` 并 1s/3s/6s 刷新。若自动重载失败，toast 会明确说「已安装，但自动重载失败，请手动点重载客户端页面」。
- 详情 `卸载插件` 在 OO 下启用：复用原 `uninstallTarget` Modal，隐藏 ExtraNCM 的「保留配置和插件数据」Checkbox；确认后调用 uninstall 接口 → 自动 reload → 1/3/6s 刷新。只按扫描结果删 slug 对应文件，不接受前端传路径。2026-12-19 起增加卸载清理，见下节。
- 其它：配置页见下；市场页见下；重启客户端见下。未做依赖/权限校验（v1 无此语义）。

## 配置页（Open Orpheus 模式，2026-12-19 晚统一）

- OO 配置宿主照官方 `src/page/runtime/config-page.js` 移植成**单插件页**：640px 居中、标题「插件设置」→ `<name> · 设置`、跟随 `prefers-color-scheme` 与 `ncm-light-theme`、右上 × / Esc 关闭；只原样挂载该插件 `onConfig` 返回 DOM，保留空返回值 / 未加载 / v2 / onConfig 失败空态。
- 删除旧 BNM 悬浮按钮以及「BetterNCM 兼容层」插件列表 modal（不再有插件数量、禁用/启用、状态栏、重载按钮）。客户端里没有常驻配置入口；入口只在管理器：配置列表 →「旧版应用内」占位 →「打开应用旧配置窗口」→ `POST /api/open-orpheus/action {action:'open-config', slug}` → adapter `controlOpenConfig` → `window.__bnmCompat.configHost.open(slug)`。
- 置顶：OO `open-config` 成功后管理器 UI 发 `focus-client:open-orpheus`（0/600ms）；ManagerHost `FocusClientWindow` 改为按 `open-orpheus` 进程 + `Chrome_WidgetWin_1` 窗口走与官方相同的 `ForceForeground`（临时 topmost，已前台短路），host 的 `focusClientWindow()` 也按 hostMode 对 `focus-client.ps1 -ProcessName open-orpheus` 调用。
- `window.__bnmCompat.configHost` 仍保留 `open/close/select/isOpen/getSnapshot`，供 manager action 调用/诊断；getSnapshot 的 `modal.width` 为 640、`title` 为 `<name> · 设置`、`navCount` 为 0（无侧栏）。
- `app.showClientPanel` 不再官方客户端专属：设置页「显示客户端内悬浮面板（排查用）」在官方 / OO 都显示，默认关闭。manager-link 增加 `clientPanel` 字段（管理器写入/每次写该设置时更新）；OO adapter 从 manager-link 读取并传入 bootstrap。开启后重载 OO 页面，会在右下出现官方同款绿色「插件」悬浮按钮 → 340px 排障面板：客户端版本/注入状态/运行时版本/本地服务/插件目录/已发现/已加载 + 插件状态列表 + 刷新 / 管理器窗口 / 重载页面；默认 false 时不创建任何 DOM。
- 管理动作仍全在管理器：插件列表、启停、卸载、重载、诊断、配置入口；adapter `enablePlugin/disablePlugin` 等控制接口保留。旧 BNM 大 modal 的 plugin list / 禁用按钮已移除。

## 市场页（Open Orpheus 模式，2026-12-19 第 6 步）

- 删除 OO 市场 placeholder，原 `marketView` 直接复用：sources / index / preview 走现有接口；view=market 时两种模式都 `loadMarket()`。
- 市场兼容性沿用原 `marketCompatibility` 的官方口径：`3.x 兼容` / `索引未声明 3.x` / `非 3.x（不兼容）` / `原生插件（不支持）`；筛选标签与说明也统一回官方文本。v2 支持未完成，不做额外标注与前置拦截。
- `GET /api/open-orpheus/market/plan`：复用 `market.planInstall`，但 installedList 来自 OO snapshot、`ignoreSlots:true` → 不返回 pluginsToDisable/conflicts；保留 blocked / native / 权限 / 可执行检查。
- `POST /api/open-orpheus/market/install`：`market.prepareOpenOrpheusInstall` 复用 `resolvePlan` + `downloadPackage`（size/sha 校验）并强制 `manifest_version:1`；main 预校验后逐个调 `installOpenOrpheusPluginBuffer`（依赖递归），返回 installed；UI 自动 reload → load / loadMarket。不调用 `/api/market/install`，不碰 ExtraNCM 插件目录。
- 市场行“卸载”在 OO → 复用 OO uninstallTarget Modal → `/api/open-orpheus/plugins/uninstall` → reload → loadMarket。
- 真机 smoke（packed-github）：`HideScrollbar 2.0.2` plan → install → reload → loaded 7 / error 0 → uninstall → reload → loaded 6 / error 0；市场页显示 96 entries / 87 available / 6 installed。

## 设置与卸载备份（2026-12-19 第 5 步）

- 设置页按 hostMode 收口：**文件位置、管理器快捷键、卸载时保留插件文件备份**是两种模式共用设置，OO 下全部可用；`saveSettings` / `toggleKeepUninstallBackup` 的 OO placeholder 守卫已去掉。
- OO 下隐藏「网易云客户端路径」整张 Card；文件位置仍可打开 OO 的插件/数据/日志/兼容层插件目录。顶部 OO 说明 Alert 已按用户要求删除。2026-12-19 晚起「客户端内悬浮面板」Switch 对 OO 也开放（默认关闭），不再显示“仅官方客户端适用”。
- OO 卸载 honored `app.keepUninstallBackup`：main.mjs 把该设置作为 `keepBackup` 传给 `uninstallOpenOrpheusPlugin`；开启时把 `.plugin` 移动到 `<dataDir>/extrancm-openorheus/_uninstalled/`（同名已存在加时间后缀）并返回 `backedUp[]`；关闭时才 rm。
- OO 卸载确认 Modal 随设置切换：开启时显示会把文件移动到 extrancm-openorheus/_uninstalled 并可手动恢复；关闭时保留“删除不可撤销”文案。成功 toast：开启备份显示「已备份到 _uninstalled」，否则显示「已删除插件文件：…」。
- 实测：app.keepUninstallBackup=true → install/uninstall `Manager-Backup-Smoke-0.0.1.plugin` → uninstall.result.backedUp 有文件、原 plugins 下文件消失、备份文件存在于 `_uninstalled`；reload → loaded 6 / error 0；随后删除备份并恢复设置 false。

## Orpheus 页：兼容层插件生命周期（2026-12-19 第 7 步）

- 左侧新增独立 **Orpheus** 页（位于 诊断 与 设置 之间，**仅在 Open Orpheus 模式显示；官方客户端模式隐藏该入口**）；页面只管理 **ExtraNCM OpenOrpheus 兼容层插件（adapter）本身**，不是 v1 用户插件。
- 页头只有「Orpheus + 刷新」；独立请求 `GET /api/open-orpheus/overview`（不依赖 ctx），进入页面后 5 秒轮询、离开停止。展示：已安装/未安装/等待启用、版本、兼容层插件 ID/名称、宿主版本、控制通道、注入状态、loadedCount/pluginCount、兼容层插件目录、插件目录。
- 后端 lifecycle 模块 `src/host/open-orpheus-adapter.mjs`：zip 校验（metadata.id、严格版本、`realms` 文件、`assets/<configuration>`）、staging+rename 覆盖安装；保留 `alpha*` 日志/结果与 `control.json`；卸载只删除 adapter 目录，保留 `extrancm-openorheus/plugins`。
- 接口：`GET /api/open-orpheus/adapter/latest`（GitHub releases 列表归一化取最高版本，带 zip digest）；`POST /api/open-orpheus/adapter/inspect-local-binary`；`POST .../install-local-binary`；`POST .../install-release {tagName}`（下载 zip → size/sha256 校验 → 安装）；`POST .../adapter/uninstall`；`POST /api/open-orpheus/open-folder {kind}`（模式无关）。
- UI：本地 zip → inspect 确认 Modal（当前/新版本、文件数、大小；更新/降级/同版本提示）→ 安装；「检查更新」→最新版本/发布时间/更新说明（`<details>`）→ 与当前版本比较，已最新则标签，否则确认后 `install-release`；「卸载兼容层插件」danger 确认 Modal。安装/卸载后提示 **完全退出并重启 Open Orpheus**；首次安装需在 Manage Open Orpheus → Plugin Manager 启用 ExtraNCM OpenOrpheus。管理器不修改 Open Orpheus 设置数据库。
- 实测：真实 alpha5 zip inspect → install 成功（`previousVersion:0.1.0-alpha.5`，`preserved` 保留 alpha-* / control.json，随后 overview 仍 controlled/injected/loaded 6）；UI 真实页面显示 alpha.5 已安装、通道已连接、注入已、6/6，并「检查更新」显示最新 v0.1.0-alpha.5 / 已是最新。假数据验证过本地 zip 的更新/降级确认、release 安装、卸载 modal 与目录按钮。
- 真机完整 lifecycle：`adapter/uninstall` → installed:false、available:false(reason adapter-not-installed)、control:false、用户插件仍 6；`adapter/install-release v0.1.0-alpha.5` → installed:true、available:false(reason adapter-results-missing)、loaded 0；重启 Open Orpheus → control:true、injected:true、loaded 6、error 0。

## 重启客户端（2026-12-19 第 8 步）

- adapter alpha.6 control channel：health capabilities 增加 `restart:true`；`POST /v1/actions/restart` 返回 `{restarting:true,pid}`，350ms 后停 control bridge → `app.relaunch()` → `app.exit(0)`（保留原启动参数，实测 CDP 9222 仍可访问）。
- provider：`CAPABILITIES.restart` 从 health 读取（旧 alpha.5 为 false）；`runOpenOrpheusAction` 允许 `restart`。
- UI：详情 `requireRestart` 的「重启客户端」→ 确认框「重启 Open Orpheus？」→ `POST /api/open-orpheus/action {action:"restart"}` → toast → `scheduleHostReload([800,1800,3500,6000,10000,16000,24000,35000])` 刷新直到新 control 注入；capability 缺失时提示先去 Orpheus 页更新兼容层。原「以注入模式重启客户端」（原生）流程与文案保持。
- 顶栏：OO 模式的常规页面顶栏在 `刷新` 与 `重载客户端页面` 之间新增 `重启客户端`（status warning），相当于官方顶栏的「以注入模式重启」；Orpheus 页顶栏也在 `刷新` 旁提供 `重启客户端`。两者都调同一个 `restartClient` 确认框/流程。官方模式的「以注入模式重启」保持不变。
- 真机：Orpheus 页安装 alpha.6 → 重启 app → capability true；API action PID 27428→30620、loaded 6、injected true、error 0；UI 流程（日推本地记录30天 → 重启客户端）PID 30620→28332、startedAt 10:53:30.818，刷新后详情「已加载」、顶部「已注入」6/6。
- 真机顶栏：OO 插件页顶栏有 `刷新 / 重启客户端 / 重载客户端页面` 且无「以注入模式重启」；点顶栏 `重启客户端` → 确认框 → PID 28332→23672、loaded 6、injected true；Orpheus 页顶栏也有 `刷新 / 重启客户端`。
- 测试：main 228 pass / check 158；adapter 10 pass；provider 13 pass。

## 停用兼容层插件后的状态修复（2026-12-19）

- 现象/根因：停用 Open Orpheus 中的兼容层插件后，插件页状态不变。根因有两层：`buildOpenOrpheusManagerSnapshot` 的 `bootId` 在 control 不可用时落到 adapter 版本字符串；`snapshotGate` 会拒绝已经见过的 bootId（防旧会话回退），因此「启用 → 停用 → 再启用 → 再停用」的 detached 快照被当成“旧 bootId”丢弃；同时旧 `alpha-results.json` 的 `loaded` 被无条件当作当前加载状态。
- 修复：`bootId` 改由最近一次注入的 `injection.at` 标识（没有时退回 control.startedAt），停用/瞬时 control 超时保持同一会话，新注入后才是新会话；仅在 `state.injected === true` 时使用 `injection.loaded` 并生成 `runtime.statuses`，否则 `runtime.loaded=[]`、`statuses={}`、`attached=false`。
- UI：OO 模式下 `controlAvailable === false` 且快照仍 available 时显示 warning「Open Orpheus 兼容层插件未运行（可能已停用或尚未完成注入）。插件状态按未加载显示；重新启用并等待重新注入后会自动恢复。」；插件页注入状态变「未运行」、行变「未加载」；Orpheus 页仅在 `available && ctrl.available` 时显示绿色「已安装」，否则「已安装 · 等待启用」。
- 验证：模拟停用（临时隐藏 `control.json`）→ 6.5s 内插件页出现 warning、注入状态「未运行」、6 行均「未加载」、无“已加载”残留；恢复 `control.json` → 下一次 5s 轮询回到「已注入」「已加载」；随后在 control 隐藏时进入 Orpheus 页显示「已安装 · 等待启用」「控制通道 不可用」。新增 snapshot gate 回归用例（启用→停用→启用→停用 四段快照均应被接受）。

## 原生配置页「打开管理器」的管理器侧支持（未发布）

- 管理器在兼容层插件安装/更新成功时和每次启动时写 `manager-link.json` 到适配器目录：`schemaVersion:1`、`managerRoot`、`runtimeFile`、`managerHostExe`、`nodeExe`、`mainEntry`、`managerVersion`、`updatedAt`；适配器更新时 `STATE_FILE_RE` 会保留该文件。
- 配套 adapter `0.1.0-alpha.7` 在原生配置页新增「打开管理器」，读取 hint 后拿 `runtime.json` token 调 `POST /api/manager/open`；无 hint 时使用有界 runtime 候选/已安装启动器回退。
- 实机：点击按钮后提示「已打开 ExtraNCM 管理器」，前台窗口切到管理器，alpha.log 记录 `open-manager {ok:true,via:host,focused:true}`。
- 测试：主仓 `test/open-orpheus-adapter.test.mjs` 新增 manager-link 写/保留用例；`npm test` 229 pass / 0 fail；`npm run check` 通过。

## 其它已接项 / 边界


- 网易云客户端路径在 OO 下隐藏；「客户端内悬浮面板」自 2026-12-19 晚起对 OO 也开放（默认关闭，经 showClientPanel → manager-link.clientPanel 传入 adapter）。
- 插件页：`安装本地插件` 与详情 `卸载插件` 已接（见上）；`打开目录` 与详情里的 `打开插件目录` 已接可用；详情 Drawer 在 OO 下跳过 ExtraNCM 的 secrets/changelog API。
- `关于` 页保留。

## Backend / 数据

- `src/host/open-orpheus-host.mjs`：`readOpenOrpheusOverview/getOpenOrpheusOverview`（快照 + live control）、`buildOpenOrpheusManagerSnapshot(overview)`（兼容 snapshot 转换）、`runOpenOrpheusAction`（reload/pluginToggle/open-config/uninstall-plugin）。
- v1 manifest 富化：用 fflate 读 `extrancm-openorheus/plugins/*.plugin` 的 manifest，按 mtime+size 缓存；为 overview 插件行补 `author/type/slots` 及详情字段（`description/authorLink/homepage/repository/entry/file/fileSize/requireRestart/betterNcmVersion/ncmVersionReq` 等）。
- 新路由 `GET /api/open-orpheus/snapshot`（与其它 `/api/*` 一样 `x-extrancm-token` 鉴权）；`startHost` 的 `getOpenOrpheusSnapshot` 由 `src/main.mjs` 注入。
- 旧 `GET /api/open-orpheus/overview` 仍在（overview + control 数据；验证/后续诊断用），但新 UI 不直接访问。
- 兼容层插件控制通道：loopback + `control.json` token + `x-open-orpheus-control`；`reload` / `plugin-enabled` / `open-config` / `restart` / `uninstall-plugin` action。


## 插件卸载统一（2026-12-19）

- 入口/确认框统一：官方详情、官方市场、OO 详情、OO 市场都走同一个 `uninstallTarget` + 「卸载插件？」Modal（删除官方独立 `marketUninstallTarget` Modal）；两模式都显示「保留配置和插件数据（重装后恢复）」Checkbox 与同一段清理说明。
- `keepData` 补齐到 OO：`POST /api/open-orpheus/plugins/uninstall {slug, keepData}` → control `/v1/actions/uninstall-plugin` → `compat.uninstallPlugin(slug, keepData)`；true 时跳过 onUninstall hooks 和 config/storage 清理，但仍 `unloadPlugin`、清 disabled 记录、删/备 `.plugin`；返回 `dataCleaned:false`、`runtimeCleanup:null`、`storageResidue:null`。
- OO localStorage 审计：adapter bootstrap 在加载任何插件前把每个 slug 的 `Object.keys(localStorage)` 快照写 `bnm-compat.storageBaselines.v1`；卸载后对比新增 key（过滤 `bnm-compat.*`/`config.betterncm.*` 及客户端噪声）返回 `residueKeys`。主仓返回 `storageResidue`，UI 复用官方同一个残留确认 Modal；确认后 `/api/plugin-storage/cleanup` 在 OO 模式走 in-memory pending map → control `/v1/actions/cleanup-storage-keys` 删除。新增 `pluginStorageCleanup` capability。
- OO 依赖保护：`uninstallOpenOrpheusPlugin` 扫全部 manifest 的 `requirements`，被其它已安装插件依赖时以 409 拒绝「该插件被依赖，无法直接卸载：…」，不清理也不删文件。
- 官方 onUninstall 改为 await：官方页面清理表达式提取到 `src/host/uninstall-page.mjs`（async IIFE，逐个 `await onUninstall(ctx)`）；`cleanupPluginPage` 解包 `loader.evalPage` 的 `{ok,value}` 后返回 `hooks/errors/removedKeys`（总窗口 2s，超时提示「页面清理超时」）。`market.precheckUninstall` 先做依赖/存在性预检，再按 hooks → 宿主数据清理 → `market.uninstall` 文件删/备 → sources → reload 的顺序执行（不再先删文件）。
- 结果统一：两模式都返回 `fileAction`（deleted/backed-up）、`dataCleaned`、`runtimeCleanup`、`storageResidue`、`cleanup {ok,hooks,hookErrors,unloaded,removedKeys,residueKeys,error}`；UI `reportUninstallOutcome` 用同一套 toast：文件已删除/已备份、配置数据已清理/已保留/未完成、残留 Modal。
- 保留差异：备份根目录仍为各自的 `_uninstalled`；OO 额外清 disabled 记录/`unpacked/<NN>-<slug>`/compat record，官方清 plugin-data/secrets/capabilities/tickets/sources；官方无显式 unload（reload 收尾），OO 调 `unloadPlugin`。v1 的 `plugin.onUnload` 本就在 v1 契约中（非 v2 专属），但 `unloadPlugin` 的 await 是 OO adapter 实现。
- 实机（OO）：新建 cleanup-probe → baseline 捕获 81 keys 且不含 `cleanup-probe.loaded` → uninstall 返回 `hooks:1`、`unloaded:true`、`removedKeys:[config…,storage…]`、`residueKeys:3`（loaded/unloaded/uninstall-ran）→ reload 后 loaded 5 → `/api/plugin-storage/cleanup` 删除 3 个 residue；再装同一 probe、`keepData:true`：hooks 0、配置/storage 保留、onUninstall 未跑、disabled 清空。
- 实机（官方）：临时 official-cleanup-probe（async onUninstall 延时 120ms + 标记）→ uninstall `cleanup.hooks:1`、`cleanup.removedKeys:[config…,storage…]`、`storageResidue:3`（hook-start/hook-end/loaded），响应返回时 hook-end 已是 1（证明 await）→ `plugin-storage/cleanup` 删除 3 key；官方 client stop 并切回 OO 模式 loaded 5。
- 单测：`node --test test/uninstall-page.test.mjs` 验证 async hooks 顺序/错误收集/标准 key 清理；OO host 新增 keepData、依赖拒绝、residue+清理三组；主仓 `npm test` 238 pass / 0 fail；adapter 13 pass。

## 验证（2026-12-19）

- `node --test test/open-orpheus-host.test.mjs`：13 pass（manifest 富化 + snapshot builder/状态修复 + snapshot route + 文件夹白名单 + 安装/替换/卸载校验 + 插件路由）；`node --test test/open-orpheus-adapter.test.mjs`：4 pass（adapter zip 校验/安装/卸载/释放版本/路由）；
- `npm test`：228 pass / 0 fail；`npm run check`：158 文件 0 失败；`npm run check:links`：75 文件 OK；`npm run build:ui`：759 modules transformed；
- 真机 `npm run manager`（真实 ExtraNCM host + WebView2）：设置 → 管理模式 → 点 Open Orpheus → 自动回「插件」并复用原表格：6/6 已加载 + 作者、`Open Orpheus 模式` Tag、`重载客户端页面`/刷新；`安装本地插件` 已启用；
- 真机 Switch：BGEnhanced 切换 → 兼容层插件日志 `control: plugin state changed enabled:false` → 页面轮询到「已禁用 1」；再次启用恢复 6/6、已禁用 0；
- 真机 `配置` 显示原配置列表 6 项（`旧版应用内` Tag）；点 BGEnhanced 配置 → 官方旧版占位页 → 点 `打开应用旧配置窗口` → Open Orpheus 窗口聚焦并显示 onConfig 配置界面；六插件 6/6 `配置界面已挂载`；OO 设置页 top「管理模式」Card 显示；
- 真机安装/卸载 smoke（token 接口）：inspect `Manager-Smoke-0.0.1.plugin` → install → reload → loaded 7 / error 0 / smoke loaded；uninstall → removed 文件 → reload → loaded 6 / disabled [] / error 0；插件目录恢复原 6 个 `.plugin`；临时文件已删。
- 真机市场 smoke：packed-github 源 → plan/install `HideScrollbar 2.0.2` → reload loaded 7 / error 0 → uninstall → reload loaded 6 / error 0；真实市场页 96 条 / 87 可用 / 已安装 6。
- 真机 `诊断`（Open Orpheus 模式）显示运行时/控制通道/注入快照/运行日志/路径五组原风格 Card：Open Orpheus 0.22.3、alpha.5、guard 通过、control online、PID 21088、tick 1、loaded 6/6、logTail 与路径；滚动确认无溢出错误。
- 真机 `详情`：BGEnhanced 显示简介、API 版本 v1、入口 index.js、完整文件路径、52 KB，Hijack 行与原生同格式；点 `打开插件目录` 打开 `...\open-orpheus\extrancm-openorheus\plugins` 的资源管理器（6 个 `.plugin`），随后关闭。
- 未做完整主机级自动化（UI 单测框架无），已用真 host 人工/UI 冒烟；协议测试覆盖 snapshot builder/route/action/overview。

## OO hijack 重启提示（2026-12-21）

- `readOpenOrpheusOverview().hijack.selected` 暴露本轮 `hijackRuleStats` 的 key；snapshot plugin 派生 `hijackRestartRequired`（attached + hijackCount>0 + 未 disabled + loaded + selected 中没有同名前缀）。
- 管理器 UI：pending 时顶部 warning + 插件详情 warning + 自动 Modal「需要重启 Open Orpheus 以应用 Hijack」，按钮复用 `restartClient`。请勿把它当 `requireRestart`：`requireRestart` 仍是 manifest 的静态声明。

## 关闭 OO 时的重启提示（2026-12-20）

- `restartClient()` 先看 `ctx.openOrpheus.available/controlAvailable/controlReason`；OO 关闭导致 `no-control-file` 时提示先启动 Open Orpheus（文案不再误称兼容层版本旧）；只有控制在线但 `capabilities.restart !== true` 才提示「需要 alpha.6 或更新」。顶部黄色 Alert 也按 controlReason 区分 OO 未运行与控制通道不可用。
