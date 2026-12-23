# ExtraNCM 路线图

> 快照：2026-12-17，基线 1.1.3（初稿 2026-12-15 基于 1.0.0）。当前状态以 [STATUS.md](../STATUS.md) 为准；本页只记录方向和验收标准。

## 原则

- 兼容“宽度”已到顶：兼容矩阵 30 个插件全部完成安装/加载检查（28 个完成至少一次手动界面/功能检查）；native DLL 插件按策略永久不支持；不再为 API 数量扩张 v2。
- 1.0 后优先级：**稳定契约 > 更新可信 > 结论可信 > 生态**；只做安全/兼容修复与真实需求驱动的增强，不再为了 API 数量扩张 v2。
- v1 仍是信任模式；v2 保持最小权限，不提供通用文件挂载或任意命令执行。
- 发版必须可验证、可复现；不提供应用内自动回滚。

## 0.10.1：安全与稳定性 hotfix（已完成）

目标：修复 0.10.0 审计发现的真实问题，不引入新契约。

- `net.fetch` 的 `savePath` 只允许宿主内部使用，插件请求拒绝（已发布）；
- 启动器 health 探测与 `current.txt` 失效时的 semver 回退（已发布）；
- 管理器全屏 `config.page` 锁死侧栏导航；
- v2 `ctx.storage` 与 `ctx.config` 分 key，避免保存配置清空 storage；
- 本地安装失败后允许重新选择同一文件；
- 补最小回归：`savePath` 拒绝、版本回退、storage 隔离、本地安装失败路径。

验收：`npm run check`、`npm test`、管理器冒烟；发布资产与 update.json 哈希一致。

## 0.11：更新信任与发布门禁（已完成）

目标：让发版不再靠手改，并把“信任 GitHub 发布源”的风险控制写清楚。

- **更新信任模型：不签独立清单**。自动更新信任 GitHub 仓库 master 的 `update.json` 与 Release 资产；当前启用 Release environment 审批（wmrasw 可自审），master 分支保护与 tag protection 尚未启用，发布窗口需冻结 master；见 [release.md](release.md)。
- GitHub Actions 自动构建发布：手动触发、固定 Node/Inno 版本；构建 → 计算哈希 → 发布资产 → 校验 digest → 最后更新 `update.json`，避免 404 窗口。dry-run workflow 已实现并通过；真实发布默认 dry_run。
- 新增发布检查脚本与 CI：版本号一致、URL/文件名/哈希/大小合法、tag == 版本、资产上传后再更新清单；
- 旧版本目录保留策略：保留最近 1–2 版一段时间；**不提供应用内回退按钮**；
- v2 `ctx.fs.pickFile`（受限文件导入）：
  - 系统文件选择框，用户主动选择单个文件；
  - 宿主复制到 `plugin-data/<slug>/imports/`，返回相对路径；
  - `accept` 必填，插件必须声明后缀/MIME；不接受隐式“所有文件”，显式 `*/*` 需提示；
  - 不接受插件传入的源路径，不提供目录选择/目录遍历/通用 mount；
  - 用于背景图、自定义头像、本地音频、字体等场景；
- 常驻日志（已实现）：`%LOCALAPPDATA%\ExtraNCM\logs\extrancm.log`，5MB 轮转、保留 3 个文件、基础脱敏，诊断页可打开目录/查看最近 300 行。

验收：Actions 从同一 tag/commit 构建出可下载资产；update.json 最后更新且哈希/大小与 Release 资产一致；0.10.1 → 0.11 更新成功；pickFile 只能写入当前 slug。

## 0.12：兼容结论与生态（已发布基础能力）

目标：让兼容矩阵可复现、可查询，并启动 v2 生态。

已实现：`compat:isolated` 报告元数据、`compat:matrix` 生成 Markdown、管理器未验证客户端提示。

- 兼容矩阵改为“全量自动健康 + 每版功能抽样 5 个”；报告含客户端 build/日期，过期结论自动标注；
- 新增客户端 build 时固定跑 smoke + `compat:isolated`，未记录 build 在管理器显示“未验证客户端”；
- native DLL 插件在矩阵中按策略标永久不支持；
- 官方向导/脚手架/示例：至少 2 个官方 v2 插件或 3 个社区迁移；
- 按真实需求再评估 `ctx.process.spawn` 之外的受限能力，不恢复通用 `exec`。

验收：矩阵页由报告生成；新客户端 build 首日可出报告；新 v2 插件 30 分钟内跑通创建/调试/打包。

> 0.14 调整：不再追求官方自建插件数量，改为降低社区提交门槛（模板、示例、上架文档）。

## 0.13：v2 框架补齐与真实示例（已发布）

目标：把真实主题/播放页所需能力做成正式 API，并让示例成为标准用法。

- `ctx.pages`：黑胶页状态（source `vinyl`）、旧式/FM/语音回退页（source `page`）、安全内容区 region/watchRegion、back；
- `ctx.theme.registerStyle` 与运行时 theme 槽守卫；`ctx.layers`：underlay 真背景（-1）、takeover（1500，底层隔离）；
- `ctx.ncm.getPlaybackState`、`seek`（0.13 标 experimental；0.13.2 修复回读偏移，0.14 原生同步；1.0 按普通播放稳定、特殊场景有明确限制）；config.schema min/max/pattern/format:color；
- 真实示例：theme-accent、player-takeover、background-picker；脚手架 README/types 与独立打包器校验；
- 文档：v2-gaps 记录能力缺口与修复状态；
- 0.13.1：SSE 配置推送、`ctx.pages.mount`、`ctx.theme` owner 信号。
- 0.13.2：player 迁移到 `pages.mount`、mount 重入修复、布局验证记录、seek 回读根因修复并恢复示例跳转。

验收：0.13.0 发布；示例在 3.1.44 真机通过；0.12.0 → 0.13.0 更新成功。

## 0.14：生态补齐与示例收尾（已完成，2026-12-15 发布 0.14.0）

目标：把脚手架、示例与提交/上架文档补齐到可独立开发 v2 插件的程度；**官方只长期维护 `spectrum-overlay`（频谱插件）**，不把示例提升为官方插件，其他插件欢迎社区提交。

- create-plugin 新增 `page`（config.page）与 `pickfile`（ctx.fs.pickFile）模板（已完成，7 模板）；
- 插件提交 / 上架路径与迁移文档（引导社区提交，而非官方自研插件）；
- 兼容矩阵继续覆盖 3.1.41、全屏、一起听、语音等布局；
- 官方插件：只保留并持续维护 `spectrum-overlay`，后续按需优化（兼容、性能、配置/视觉）；不新增官方自研插件；
- 播放页 `player-content` 插槽（0.14 初版含 `fullBleed`/`hideFooter`；1.0 前清理后只保留插入/隔离/清理，chrome 策略移回示例）、`isolate:'player'`；`AudioPlayer` 原生进度/状态同步；重载后首次播放修复；
- `theme-accent` 2.0 重写与纯主题播放页背景协调；`player-takeover` 改用 `player-content` 插槽 + 默认隐藏底栏（0.14 时由框架 fullBleed/hideFooter 实现；1.0 前清理已移回示例自管，1.0.0 示例升 2.0.0）；示例实现冻结；
- 明确不做：把 `docs/plugin/examples/` 示例批量产品化上架（维护成本高；示例仅用于教学与验证）。

验收：新 v2 插件 30 分钟内跑通创建/调试/打包；模板在真实客户端通过；社区插件可按 [publishing.md](../plugin/publishing.md) 提交。

已完成：0.14.0 于 2026-12-15 发布（tag `v0.14.0`）；0.13.2→0.14.0 本机升级、便携版隔离启动、示例环境 smoke 16/17（hijack 0 规则，非回归）与安装版注入验证通过；详见 [STATUS.md](../STATUS.md) 与 [player-takeover-0.14.md](../compatibility/player-takeover-0.14.md)。

## 1.0：稳定契约（2026-12-15 发布 1.0.0）

目标：v1/v2 插件契约、发布流程、升级策略稳定；只做安全/兼容修复，不再加功能。

- [x] 0.14.0 发布与示例冻结；1.0.0 将 `theme-accent` 保持 2.0 / `player-takeover` 升 2.0（最小插槽、要求 ≥1.0.0）；
- [x] 版本/文档门禁：`check:release:source` 校验 package/lock/Inno 与 README/STATUS/COMPATIBILITY/release.md 当前版本一致及 CHANGELOG 当前版本段，并进入 CI；
- [x] 发布前验证与缺口记录：3.1.44 双示例环境 smoke 16/17（hijack 0 规则，非回归）、示例/守卫/helper/开合动画真机探针、CI dry-run 候选构建、便携版候选隔离启动、Release 构建/资产 digest 校验通过；**本机 0.14.0→1.0.0 桌面升级与 ExtraNCM-plugins 7 个示例包下载/安装实测通过**（安装版 6 插件 smoke 16/17；update current=latest）；**干净 VM 全新安装、启动注入、插件安装/运行与卸载验收通过（2026-12-16）**；P0 10 插件逐个隔离 10/10、P0 稳定子集 7 插件 smoke 17/17；全量十插件同实例 smoke 17/17 未在 1.0.0 重现，与 3.1.41 基线、FM/语音/一起听真实回退页同列为未重跑/未重现项，已在 [STATUS](../STATUS.md) 与 CHANGELOG 明确记录；
- [x] v2 边界与去耦合：确认 v2 是 v1 的扩展、框架只做便利与集成；`player-content` 只保留插入/隔离/清理，布局/chrome 由 player-takeover 示例自管（0.14 v2 属内部实验期，不保留旧选项/旧框架兼容分支）；v1 兼容全局类型补全；移除重复 `ctx.host.netFetch`；权限表述改为“托管路径检查、非沙箱、保留必要放权”；
- [x] v2 兼容桥守卫：v2 词法作用域内的 v1 兼容桥按 allow/block/warn 分级——安全能力直接用，高风险（`app.exec`/任意路径 `fs`/原始 `host.*`/`plugin.*`/`betterncmFetch`/`native.fs`）拦截，中等风险首次给插件开发者控制台提醒；v1 完全不变；旧版 `onConfig` 配置页对 v2 忽略并提醒、渲染器拒绝，v1 保留；直接 `window.*` 绕过仍属审查边界；见 [v2-compat-guard.md](../plugin/v2-compat-guard.md)；
- [x] API 稳定性盘点：新增 [stability.md](../plugin/stability.md)，在 [api-coverage.md](../plugin/api-coverage.md) / [spec-v2.md](../plugin/spec-v2.md) 标注 Stable/Experimental/高风险不承诺；`player-content` 按黑胶页稳定契约、回退页与 `seek` 特殊场景有明确限制；
- [x] 契约冻结评审：修正 `onAllPluginsLoaded` 传 ctx、强制 `manifest_version: 2`、运行时版本与框架一致、FFT busy/owner 字段、types/示例/脚手架 1.0 对齐；v1/v2 权限、生命周期、manifest 校验与稳定性文档对齐；1.0 后只保留安全/兼容修复窗口；
- [x] 1.0.0 发布：版本/文档/CHANGELOG/update.json 一致，Release workflow run `49571273017`（master、同一 SHA、environment 审批、SHA256SUMS）通过，Release 资产与根 `update.json` digest 校验一致，`check:release` full 通过；tag `v1.0.0` → `5d5ba06`；便携版候选隔离启动、本机 0.14.0→1.0.0 桌面升级、示例包实测与干净 VM 全新安装/注入/插件/卸载验收通过；
- 明确不做：native DLL、自动回滚、通用 mount/exec、代码签名作为门槛；不把示例提升为官方插件。

### 1.0 后

- [x] 1.0.1 候选：脚手架 `theme` / `player` / `combo` 模板改用 1.0 稳定 API（`ctx.theme.registerStyle` + `onOwnerChange` / `ctx.pages` + `takeover` + `ctx.ncm`/`ctx.events` + `ctx.pages.back()`），移除固定几何/超大 z-index/原生关闭选择器；静态回归与 1.0.0 隔离真机验证通过；**`create-extrancm-plugin@1.0.1` 已发布到 npm（2026-12-16，latest）**；**框架 1.0.1 已发布（2026-12-16，tag `v1.0.1` → `e6a252f`，Release run `49748041816`）**；本机 1.0.0→1.0.1 管理器内更新验证通过（current/注册表=1.0.1、插件/配置保留、注入与 update/check 正常、安装版 smoke 16/17）；1.0.1 全量 30 插件自动隔离 29/30（唯一失败为原生依赖预期项，与 0.11.1 基线一致）。
- [x] 1.0.2 候选：修复管理器打开片刻后触屏/滚轮/悬浮全部失效（`ManagerHost.cs` 与 `manager-window.ps1` / `focus-client.ps1` 的孤立 Alt 注入触发 WinForms 隐藏菜单循环）；移除 Alt 注入、聚焦前检查前台/仅恢复最小化、`WndProc` 拦截 `SC_KEYMENU`、移除 repaint/focus 定时器重复聚焦；A/B 真机验证与 `test/manager-focus-guard.test.mjs` 通过，随 1.0.2 发布（2026-12-16，tag `v1.0.2` → `8c24497`，Release run `49769874377`）。
- [x] 1.0.2 候选（状态同步）：管理器主状态统一走 `/api/snapshot`（首次/手动/宿主推送共用解析与 revision 去重，新增 `ui/src/state-sync.js`），移除页面重复 presence 心跳；隔离真机验证空闲页面 0 请求、快照推送更新与手动刷新正常，`test/manager-state-sync.test.mjs` 通过；随 1.0.2 发布。
- [x] 1.0.2 发布后：本机 1.0.1→1.0.2 管理器内更新验证通过（current/app/注册表=1.0.2、插件保留、host 1.0.2、注入与安装版 smoke 16/17、管理器 flags 0x0）；更新简介改由 `buildUpdateNotes` 从 CHANGELOG 摘要生成并回填 1.0.2 `update.json`，后续更新提示显示实际摘要。
- [x] 1.1.3 候选：loader reload 健康计时修复（`Page.frameNavigated` / `reloadPage` 重置 `loadAt`）；3.1.41 基线 P0 7 smoke 17/17；3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17；兼容 notes 补 Leafmy 分支专属 API 边界；`npm test` 210 通过、`npm run check` 154 文件；随 1.1.3 发布（2026-12-17，tag `v1.1.3` → `8c74f23`，Release run `50076620179`，dry-run `50076158881`，`update.json` 由 `8759f37` 推回）。
- [x] 1.1.2 候选：兼容上游旧冲突字段 `incompatible` → `incompatibleWith`（manifest + 市场索引，合并去重）；插件源管理：4 个内置源固定不可移除、Leafmy 源更名并改 main、人工源自动命名、添加前校验 `plugins.json` 并去重；`npm test` 209 通过、`npm run check` 153 文件；随 1.1.2 发布（2026-12-17，tag `v1.1.2` → `6d772cc`，Release run `49980174820`，dry-run `49979905540`，`update.json` 由 `2298eff` 推回；1.1.1→1.1.2 管理器内更新与安装版源管理 API 验证通过）。
- [x] 1.1.1 候选：helper 主消息窗 `SetVisibleCore` 永不显示 + `WS_EX_TOOLWINDOW`（Alt+Tab 空白预览/任务管理器前台 Apps 修复）；launcher / 管理器宿主 / helper 补程序集版本资源（FileVersion 1.1.1.0、ProductVersion 1.1.1）；`npm test` 201 通过、`npm run check` 150 文件；随 1.1.1 发布（2026-12-17，tag `v1.1.1` → `d2a84c5`，Release run `49961227082`，dry-run `49960998624`，`update.json` 由 `ccb4add` 推回；1.1.0→1.1.1 管理器内更新、安装版 helper 隐藏窗口与 exe 版本信息验证通过）。
- [x] 1.1.0 候选：v2 声明式 `local.net` 权限 + `ctx.local.fetch`（本机/局域网 HTTP(S)，无逐主机白名单，拒绝公网目标；隔离真机 E2E：local 127.0.0.1 ok/200、公网/无权限被拒）；修复安装版遗漏 `scripts/*.ps1` 导致「打开目录」Explorer 窗口在管理器后面的 bug（`open-folder.ps1` 等待并置前，`focus-client`/`manager-window` 恢复打包）；`npm test` 198 通过、`npm run check` 147 文件；随 1.1.0 发布（2026-12-16，tag `v1.1.0` → `ecb21c7`，Release run `49842756032`，dry-run `49841570168`，`update.json` 由 `40f4645` 推回；1.0.6→1.1.0 管理器内更新、安装版打开目录置前与 local.net 隔离真机 E2E 通过）。
- [x] 1.0.6 候选（1.0.5 回归修复）：恢复放行 198.18.0.0/15（Clash 等 fake-IP/TUN 代理），修复 `update/check`/市场报 `private address not allowed`；新增 net 回归测试，`npm test` 192 通过、`npm run check` 146 文件；随 1.0.6 发布（2026-12-16，tag `v1.0.6` → `3aa6880`，Release run `49831559708`，dry-run `49830251313`，`update.json` 由 `0a3c070` 推回；候选宿主 update/check 与安装版 1.0.5→1.0.6 更新验证通过）。
- [x] 1.0.5 候选（1.0.4 后审计修复）：文档/核心后端/UI·宿主/测试发布/插件 API/安全 6 路只读审计，修复外部链接注入、secrets 命名空间与 result 包络、engines 全链路、IPv6 SSRF、市场路径穿越、WebView2 导航边界、状态同步乱序、构建/发布门禁与插件文档/类型/示例一致性；`npm test` 191 通过、`npm run check` 146 文件、`check:links` 71 文件；随 1.0.5 发布（2026-12-16，tag `v1.0.5` → `a6aa8ff`，Release run `49828471288`，dry-run `49827342439`，`update.json` 由 `b130a61` 推回）。
- [x] 1.0.4 候选：修复 ENCM 图标透明留白导致的显示偏小：SVG `viewBox="48 48 928 928"` 裁到圆角底板边界（原 1024 画布四周 48px 透明边距），图形等比铺满画布；重导九尺寸 ICO、256 PNG、favicon；32px 实测与网易云/B站同铺满（可见范围 32×32、实色覆盖 93.8%）；`test/icon-assets.test.mjs` 增补全铺满断言，`npm test` 151 通过、`npm run check` 138 文件；随 1.0.4 发布（2026-12-16，tag `v1.0.4` → `aa5fdce`，Release run `49810642998`，dry-run `49809820973`，`update.json` 由 `935407a` 推回；候选便携版隔离 About/图标验证与安装版 1.0.3→1.0.4 管理器内更新通过）。
- [x] 1.0.3 候选：正式 ENCM 软件图标（`assets/extrancm.svg` + 九尺寸 `extrancm.ico`；管理器宿主/启动器/应用快捷方式/favicon/README 接入，关于页标题不显示；安装器仅向导右上角用新图标、Setup 程序图标保持 Inno 默认；旧占位清理）；关于页构建提交行/commit 跳转、开发者B站主页按钮、版权与 `NOTICE` 改为 wmrasw；更新简介改由 `buildUpdateNotes` 生成并回填 1.0.2；隔离 About 页与便携版打包验证通过，测试 151 项；随 1.0.3 发布（2026-12-16，tag `v1.0.3` → `a7d6acd`，Release run `49805075355`，dry-run `49804430426`，`update.json` 由 `9dc5fbc` 推回；候选便携版隔离 About/图标验证与安装版 1.0.2→1.0.3 管理器内更新通过）。
- 以安全/兼容修复与文档/验证补齐为主；1.1.0 按真实需求新增声明式 `local.net` / `ctx.local.fetch`，其余 v2 通用能力仍按需评估。
- helper 原生增强（overlay 富样式/多实例、FFT 设备/进程采集、多屏/DPI、单窗口截图）留到 1.x 按真实插件需求评估，不提前堆参数。
- [x] 3.1.41 基线补跑（1.1.2）：P0 7 稳定子集 smoke 17/17，3.1.44 对照 17/17；见 [smoke-1.1.2.md](../compatibility/smoke-1.1.2.md)。
- [x] 全量 P0 10 同实例 smoke：修复 loader 的 `loadAt` 未随 plugin-state/dev-change reload 重置（`Page.frameNavigated` / `reloadPage` 重置）后，3.1.41 与 3.1.44 均 17/17，smoke 清理后的 dev reload 不再自动重启；见 [smoke-1.1.2.md](../compatibility/smoke-1.1.2.md)。
- [ ] WebView2 缺失/数据保留分支与人工功能全量复测仍待补跑（FM/漫游已通过、播客/语音已通过；一起听因无房间/双端环境未覆盖）。
- 2026-12-23 回归补跑（进行中）：`npm test` 255 pass / `build:examples` 8 包 / 官方客户端隔离真机与 1.1.13 升级已通过；新增 `schema-showcase` 示例；播客/语音播放页已复现并修复 player-content 隔离叠层与封面元数据；1.1.14 已发布；漫游正常、播客/语音已通过；一起听未覆盖，WebView2 缺失/数据保留分支仍需人工复测。
- [ ] **暂不做（2026-12-17 决定）** 1.0.5 残余技术债：partial loaded 多 target owner 语义、detectInstallMode 自定义安装目录、helper FFT stop/start 竞态与 FindNcmWindow 筛选、DNS rebinding TOCTOU、WebView2 运行期端到端验证、release publish 对候选 update.json 的交叉校验；不进入主动开发队列，保留为维护模式 backlog，有真实反馈/需求再评估。

## Open Orpheus 兼容层（研究，不计入 1.x）

- [x] 可行性 PoC（2026-12-17–18，Open Orpheus 0.22.3 / Windows）：外部 main-realm 插件注入 BetterNCM v1 runtime，跑通 MaterialYouTheme、AdvancedPlayBar、NCMCommentFilter、daily-recommend-history-30、BGEnhanced、AppleNowPlaying，包含 ncm 播放/seek、fs 桥、CORS fetch fallback 与歌词渲染。
- [x] 多插件加载/生命周期（2026-12-18）：main 扫描 `fixture/plugins/*.plugin`；bootstrap-multi 按文件序加载、独立 plugin context/hooks、loadedPlugins 注册、onAllPluginsLoaded/onConfig；同实例 MaterialYouTheme + AdvancedPlayBar + NCMCommentFilter + lifecycle probe；unload/disable 与页面重载恢复已验证（§8.8）。
- [x] 可见配置宿主与启停面板（2026-12-18）：页内浮层（`bnm-compat-open-config`，仿 Arco 轻量 CSS）；4 插件列表、三个真实插件的 onConfig DOM 挂载、UI 禁用/启用并联动重载（§8.9）；已按 Windows config-page 语义改为按需 onConfig + 主题适配（§8.10）。
- [x] 自动 cleanup tracker（2026-12-18）：timer/interval/rAF、EventTarget 监听、native 订阅、head 新节点；在 source/onLoad/onAllPluginsLoaded/onConfig 阶段收集，卸载时清掉；NCMCommentFilter 禁用后 style 立即消失（无需 reload；§8.11）。
- [x] 依赖排序（2026-12-18）：按 Windows `plugin-order.js` 做稳定拓扑排序；requirements/loadAfter 作前置、loadBefore 反转边；缺失忽略并记录、成环回退原序并记录（§8.12）。
- [x] 8 插件同实例回归（2026-12-18）：在 3 个真实基础插件 + lifecycle probe 上加入 BGEnhanced、TinyNCM、daily-recommend-history-30、AppleNowPlaying；8 loaded，7 个 onConfig 在宿主挂载，AppleNowPlaying 页面可打开；无新增 runtime error（§8.13）。
- [x] cleanup 边界与已知错误定位（2026-12-18）：cleanup probe 证实 sync 资源已清、异步 style 残留（Windows 同步边界）、native remove 被调用；TinyNCM = 旧 skin.ls.css 404，MaterialYou = 跨域封面 getImageData；均非兼容层字段缺失（§8.14）。
- [x] 真实功能抽查 + PoC 收尾（2026-12-18）：BGEnhanced 通过 config 宿主实际创建并选中 CSS 背景、daily-recommend-history-30 导出、AppleNowPlaying 歌词文本验证；PoC 在此收口（§8.15）。
- [x] hijack 可行性探针（2026-12-18）：Debugger 能暂停 app.chunk 并 getScriptSource，但 `setScriptSource` 返回 “functionality no longer available”（V8 已禁用 live edit）；该路线不通，未应用 marker（§8.16）。
- [x] startup pre-script + webpackJsonp hook 探针（2026-12-18）：`Page.addScriptToEvaluateOnNewDocument` 在 document-start 注入成功（startupProbe=1, readyState=loading）；hook 到 32 次 push/2160 模块、页面与 4 插件正常。全量 factory 包装后 wrappers 仍在，但 hijackModuleProbe 始终 null——真实调用/行为影响未证实（§8.17）。
- [x] push accessor 拦截 webpack runtime 赋值（2026-12-18）：用 `Object.defineProperty(t,'push',{get,set})` 截获 `t.push = d`，在 d 将 modules copy 到内部 map 之前包装 factories；`captured=true`、`wrapped=2002`、`hijackModuleProbe=1701→1856`、4 loaded、runtimeErrors=[]（§8.18）。
- [x] 应用 RNP 真 hijack 规则 + 加载 RNP 3.0.2（2026-12-18）：从 manifest 取 `>=3.1.11` 的 replace（sagaEffects.put → rnpDispatchHook），`hijackRuleApplied=1`、module 1976、delta +29、rnpDispatchHook 被调 5 次；5 插件 loaded（含 RefinedNowPlayingNext），body 加 refined-now-playing/rnp-system-light，runtimeErrors=[]（§8.19）。
- [x] 最简 manifest hijacks 聚合（2026-12-18）：从 fixture 插件 manifest 读取 hijacks，按当前 3.1.44.205670 版本门选 2 条 RNP 规则；用 document.currentScript.src 做 URL 前缀过滤（core 规则 urlSeen=false，vendors 规则 applied=1）；替换 module 1976；5 loaded、runtimeErrors=[]（§8.20）。
- [x] builtin: 规则展开（2026-12-18）：从 data/hijack-builtins.json 解析 builtin:redux-dispatch-hook 与 builtin:lyrics-hook，合成 manifest 两条规则 urlSeen=true/fromMatched=1/applied=1，hijackRuleApplied=2，synthetic plugin loaded，runtimeErrors=[]（§8.21）。
- [x] v1 hijack 四种动作补齐（2026-12-18）：replace/regex 按 module factory source 应用，prepend/append 按 chunk URL 匹配执行；合成 manifest 4 条规则全部 applied=1，hijackRuleApplied=4，flagsEnd 四项均 1，loaded 5、runtimeErrors=[]（§8.22）。
- [x] RNP now-playing/歌词真实功能验收（2026-12-18）：点击 .miniVinylWrapper 触发 RNP capture-phase 接管 → #rnp-view 1057x654、rnp-lyric-page-open、55 行 .rnp-lyrics-line、歌词文本 "Feel the sun light..."；补 betterncm.app.getSucceededHijacks（按 applied 规则返回键）后 unhandledrejection 消失；ncm.play() 后 playingState 2（§8.23）。
- [x] 9 插件组合回归 + 版本门负向测试（2026-12-18）：8 插件+RNP loaded 9 成功、无 plugin error；但 RNP now-playing 被 AppleNowPlaying 的 capture click 抢占，`#rnp-view` 不出现（换序仍同）。clientVersion=3.1.10 时只选 >=2.10.4 的 core 规则，>=3.1.11 被跳过，applied=0（§8.24）。
- [x] 冲突归因对照（2026-12-18）：去掉 AppleNowPlaying 后 base4+BGEnhanced+TinyNCM+daily+RNP 的 8 插件 loaded 8、#rnp-view 恢复、ncm.play 后 55 行歌词；证实 9 插件组合的失败来自 AppleNowPlaying 抢占 click，不是其它插件（§8.25）。
- [x] PoC 归档（2026-12-18）：`runtime/review/bnm-compat-poc/` 的源码、180 个证据/脚本文件和 RUNBOOK 冻结到 [docs/archive/open-orpheus-bnm-compat-2026-12/](../archive/open-orpheus-bnm-compat-2026-12/README.md)；第三方 plugin zip 与 backup 未分发（hash 清单在 EXCLUDED-THIRD-PARTY.json）；docs 索引已加入（§8.26）。
- [x] 独立产品化仓库 [ExtraNCM-OpenOrpheus](https://github.com/wmrasw/ExtraNCM-OpenOrpheus)（2026-12-18）：公开仓库，pre-alpha scaffold（README/docs/CI/License + 从 archive 复制的 `plugin/` 基线），初始 commit `0d16813`；主仓不加入产品代码（§8.27）。
- 后续：v1 hijacks 最简链路与 RNP now-playing 已通；RNP 与 AppleNowPlaying 应视为互斥的 now-playing 替代，PoC 无冲突提示/强制互斥；wrap-export、RNP core 无匹配、onProcessLyrics 未触发、1057px 布局裁切、dry-run/回退诊断未做；产品化转入 ExtraNCM-OpenOrpheus alpha；v2 `ctx.*` 不做。
- 证据、边界与未做项见 [landscape.md](landscape.md) §8；不进入 1.1.3 发布范围。

## 明确不做

- v2 通用 `mountFile/mountDir`：会绕过 plugin-data 隔离；
- v2 任意 `process.exec`：等于任意命令执行；
- 应用内自动回滚：双版本运行/配置兼容风险高；
- native DLL 插件；
- 代码签名作为近期发布门槛；
- `update.json` 独立签名（0.11 决策：不签名，接受 GitHub 发布源信任模型）。
