# ExtraNCM 当前状态

> 本页是当前状态入口；只看版本/安装结果即可。逐版本变更见 [CHANGELOG](../CHANGELOG.md)，逐插件兼容见 [COMPATIBILITY](../COMPATIBILITY.md)。完整开发验证流水账已移出公开仓库，归档于工作区 `ExtraNCM-internal-docs/NextNCM/docs/`。

| 项 | 当前值 |
|---|---|
| 框架版本 | **1.2.0** |
| 最新发布 | **1.2.0**（2026-12-31） |
| 发布 tag | `v1.2.0` → `c4cb03a`；Release run `52968433616`（dry-run `52968135095`），发布 2026-12-31T12:57:39Z |
| Open Orpheus adapter | [**0.2.5**](https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.2.5)（2026-12-31 v2 音频 `openFFT`/`openStream`、`audio.stream`、v2 基线 1.1.45；需 ExtraNCM 1.1.45+）；0.2.4 overlay 多 owner 对齐、1.1.44 |
| 客户端 | 3.1.x；完整基线 3.1.41.205564，当前目标 3.1.46.205697 |
| 插件 API | v2 API 2.0（v1 BetterNCM 兼容） |
| 官方市场 | 仅 `spectrum-overlay`（1.1.2）；示例包见 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) |
| 当前测试 | main `npm test` **389 pass**（`npm run check` 206 文件 0 失败；`check:links` 47 文件）；3.1.46.205697 隔离 smoke **16 pass / 1 skip**、P0 **10/10** 隔离通过；v1 `app.exec` `BETTERNCM_PROFILE` 默认环境复测通过；adapter 0.2.5 **124 pass**（0.2.4 113 pass）；`build:examples` 10 个示例 |

## 最近验证摘要

- 1.2.0（发布）：资产 ZIP 37,805,338 B（94 文件，sha256 `ed2037b3…`）/ Setup 28,398,209 B（sha256 `16017a81…`）/ SHA256SUMS.txt 184 B（sha256 `c0651220…`）；`update.json` 975 B（sha256 `00b772b5…`）由 `357d7d3` 推回，与远端 master 一致；annotated tag object `0ab52938…`（→ `c4cb03a`）；Release run `52968433616`（guard/build/publish success；publish 经 release 环境审批）；dry-run `52968135095` success；`npm run check:release` 通过；ZIP 内 `build-info` commit `c4cb03a`、`current.txt` 1.2.0、helper 0.6.0、含 `src/shared/open-orpheus-compat.mjs`、UI 构建资源含修复标记；Setup VersionInfo 1.2.0。
- 1.2.0：Open Orpheus 模式修复与兼容性预检——Open Orpheus 未运行/未注入时已安装的 v1/v2 插件在插件列表与市场显示（扫描 `extrancm-openorheus/plugins` 补齐 `installedOnly` 行，`loaded:false`；无注入结果时也保留）；兼容层页卸载文案「只移除兼容层插件；ExtraNCM插件会保留。」；安装/卸载控制通道不可用（HTTP 503）时提示启动 Open Orpheus 后生效，不再误报重载失败；v2 插件按兼容层版本预检权限/`engines`（`audio.fft`/`audio.stream` 需 0.2.5+、基础权限 0.2.0+、`engines.extrancm` 基线 0.2.0–0.2.3→1.1.34 / 0.2.4→1.1.44 / 0.2.5→1.1.45），不兼容安装计划/本地安装提前拦截，已安装插件列表标「需更新兼容层」、详情说明；真实 profile 只读检查（兼容层 0.2.3 + 已安装 `spectrum-overlay 1.1.2`、OO 未运行）已出现在 overview/snapshot 并标记 `ooCompat.ok:false`（`audio.fft` 需 0.2.5+）；main **389 pass** / check 206 文件 / links 47 文件。
- Open Orpheus adapter 0.2.5（2026-12-31 发布）：v2 音频 `ctx.audio.openFFT`/`openStream`（OO Player PCM honeypot 只取 OO 自身 + 系统 loopback）、权限 `audio.fft`/`audio.stream`、v2 基线 1.1.45；adapter **124 pass**；OO 0.22.4 隔离真机（外部 440Hz 隔离/多订阅/source 冲突/禁用清理）通过；pack ZIP 165,645 B / 45 files / sha256 `d228e18c…`、manifest 4,705 B / sha256 `809bb31a…`；Release `v0.2.5`（tag `6af2402`，publishedAt `2026-12-31T12:35:25Z`，latest=true）。
- 1.1.45（发布）：资产 ZIP 37,801,915 B（93 文件，sha256 `9dce7962…`）/ Setup 28,399,132 B（sha256 `fae1496f…`）/ SHA256SUMS.txt 186 B（sha256 `ff445313…`）；`update.json` 945 B（sha256 `979f6433…`）由 `4581643` 推回，与远端 master 一致；annotated tag object `11f20444…`（→ `65ed8ef`）；Release run `52964733828`（guard/build/publish success；publish 经 release 环境审批）；dry-run `52964488638` success；`npm run check:release` 通过；ZIP 内 `build-info` commit `65ed8ef`、`current.txt` 1.1.45、helper 0.6.0（92,160 B / sha256 `6f725799…`，capabilities 0.6.0/audioFftFrameMeta/audioStream 实测通过）；Setup VersionInfo 1.1.45。
- 1.1.45：helper 音频升级 Phase 1+2+3——helper 0.6.0 帧 `at/seq`、FFT 出锁、SSE 按 `seq` 去重、`openFFT` `onError/onClosed/getSnapshot`/meta/source 校验；新增共享采集 PCM：`ctx.audio.openStream` + 独立权限 `audio.stream`（Float32LE、mono/stereo、chunkMs 20–250、不重采样、`onData/onError/onClosed/getSnapshot`），helper `audio.pcm.start/read/stop` + host `/api/audio/stream*` SSE + 类型/文档/UI；采集中断/客户端重启不自动重绑，流通过 `onError`/`onClosed('error')` 通知并可重开/降级（文档+单测）；`npm test` **382 pass**、`check` 204 文件、`check:links` 47 文件、`build:examples` 10 个示例；helper 0.6.0 构建（92,160 B / sha256 `93d678e9…`）；真实 helper 直连、host service 联调、host server+SSE+真实 helper 端到端（FFT 非零/PCM max≈0.37/独立 stop）与 start/stop 压力（0 errors）通过；OO 0.2.5（独立仓 `c1d1c3e` + 文档 `6af2402`/`8647a54`，2026-12-31 已发布 tag `v0.2.5`；CI `52963117730`/`52965502204` success）已对齐：`ctx.audio.openFFT`/`openStream`、`audio.fft`/`audio.stream`、v2 基线 1.1.45；OO 0.22.4 隔离真机通过（只取 OO/外部 440Hz 隔离、system 源 max≈0.28、多订阅、source 冲突、禁用清理、124 pass）；OO 0.2.5 已发布（以本版 1.1.45 为前提）；完整客户端插件页真机 smoke 待允许停安装版后补，自动 PID 重绑未实现。
- 1.1.44（发布）：资产 ZIP 37,792,767 B（92 文件，sha256 `6c6298ad…`）/ Setup 28,394,040 B（sha256 `bf3d4e2c…`）/ SHA256SUMS.txt 186 B（sha256 `ac874f63…`）；`update.json` 861 B（sha256 `56ea7288…`）由 `e90927e` 推回，与远端 master 一致；annotated tag object `2115d792…`（→ `6fe2093`）；Release run `52937645291`（guard/build/publish success；publish 经 release 环境审批）；dry-run `52937180146` success；`npm run check:release` 通过；ZIP 内 `build-info` commit `6fe2093`、`current.txt` 1.1.44、含 `src/host/helper-exit.mjs`、helper 0.5.0；Setup VersionInfo 1.1.44；便携候选隔离冒烟 `runtimeVersion 1.1.44`、helper capabilities 0.5.0、真实客户端 PID `sourceUsed:'netease'`/44100/2；示例 README 同步 `ExtraNCM-plugins@5ad14f0`（Pages success）。
- 1.1.44：helper 能力多插件共用：overlay page 多 owner（每 owner ≤4、全局 ≤8；page 可与旧文本 overlay 共存，旧文本单实例、按 owner 校验/关闭）、FFT 多订阅共享采集（独立 streamId/降采样/节流，最后一个订阅停止采集，source 冲突报错）、`source:'netease'` 网易云进程树 loopback（Windows 10 build 20348+/Win11；旧系统/缺 PID/PID 不存在或不可验证/失败回退系统输出，带 sourceUsed/fallback/fallbackReason；无文本 hide/setClickThrough 不占文本槽）；helper 0.5.0；真机验证真实歌曲播放/暂停静音/外部 440Hz 排除、3 个并排 page + 旧文本共存、跨 owner 控制拒绝、禁用/重载后窗口保留、FFT 独立停止与 helper 崩溃释放/自动恢复均通过；期间修复启动期 owner epoch 竞态（普通 loaded 上报误杀在途 showPage）与 helper 被杀时 host stdin EPIPE 崩溃；新增/更新测试至 **370 pass**、`check` 201 文件、`check:links` 47 文件（待下个版本发布）；helper 崩溃时向存活的 page handle 补发 `onClosed('host')`。
- 2026-12-31 修复网络代理 DNS rebinding TOCTOU：host 公网 HTTPS 与 `local.net` 在 DNS 校验后固定使用已校验地址连接（自定义 `lookup`），重定向逐跳重新校验并固定；改用 `node:http` / `node:https` 传输并保持超时/大小/流式保存/重定向语义；新增地址钉扎与本地传输回归测试；main **341 pass**、`check` 195 文件、`check:links` 47 文件（待下个版本发布）。
- 2026-12-31 Open Orpheus 模式接入外部程序扫描 + 扫描器边界测试：OO 插件列表/本地安装预览按顶层与嵌套 ZIP 显示「含外部程序」，v2 本地 OO 安装未声明可执行文件按主仓规则拒绝；公告缓存文档修正（重启管理器不绕过 6 小时磁盘缓存，需手动刷新或等过期）；main **338 pass**、`check` 195 文件、`check:links` 47 文件（待下个版本发布）。
- 1.1.43（发布）：资产 ZIP 37,772,310 B（94 entries / 90 文件，sha256 `12395008…`）/ Setup 28,380,269 B（sha256 `41dc0aa7…`）/ SHA256SUMS.txt 186 B（sha256 `67b8df0f…`）；`update.json` 936 B（sha256 `e906969e…`）由 `a61f236` 推回，与远端 master 一致；annotated tag object `79b0dad3…`；Release run `52903748594`（guard/build/publish success；publish 经 release 环境审批）；dry-run `52903373638` success；`npm run check:release` 通过；ZIP 内 `build-info` commit `72ab1c5`、`current.txt` 1.1.43、含 `src/host/plugin-executables.mjs`、管理器宿主与 `README-便携版.txt`；Setup VersionInfo 1.1.43；便携候选隔离冒烟 `runtimeVersion 1.1.43`、天际屏 `hasExecutables:true`（`overlay.zip!/overlay.exe`）、health/UI/公告/shutdown 200。
- 1.1.43：修复插件外部程序检测漏报：本地 `.plugin` 扫描、开发目录扫描与市场 `inspectPackage` 递归检查嵌套 `.zip` / `.plugin` 归档（最多两层，受归档数量与体积上限约束）内的可执行文件；v1 显示「含外部程序」标记（天际屏 0.1.1 现识别 `overlay.zip!/overlay.exe`），v2 未声明可执行文件校验不再被嵌套归档绕过；main **333 pass**、`check` 194 文件、`check:links` 47 文件。
- 1.1.42（发布）：资产 ZIP 37,769,700 B（93 entries / 89 文件，sha256 `4fdc1712…`）/ Setup 28,379,536 B（sha256 `ba8edd6b…`）/ SHA256SUMS.txt 186 B（sha256 `7e2cdbc6…`）；`update.json` 809 B（sha256 `3883da3d…`）由 `4fc03ca` 推回，与远端 master 一致；annotated tag object `641aa38a…`；Release run `52746563326`（guard/build/publish success；publish 经 release 环境审批）；dry-run `52746160770` success；`npm run check:release` 通过；ZIP 内 `build-info` commit `c0500b8`、`current.txt` 1.1.42、含 `src/host/announcements.mjs`、管理器宿主与 `README-便携版.txt`；Setup VersionInfo 1.1.42。
- 1.1.42：修复侧栏「关于」上下两条深色条（`.ncm-sider-footer` 背景统一为菜单底色并移除上下 padding）；main **329 pass**、`check` 193 文件、`check:links` 47 文件；浏览器取色与真机预览确认；同步 Open Orpheus adapter 0.2.3（插件卡 ExtraNCM 图标，110 pass）文档引用。
- Open Orpheus adapter 0.2.3（2026-12-30 发布）：插件卡图标补丁（`plugin/assets/icon.png` + metadata `icon` + pack allowlist）；adapter **110 pass**；pack ZIP 157,206 B / 44 files / sha256 `8829dec1…`；详见 adapter release notes。
- 1.1.41（发布）：资产 ZIP 37,769,698 B（93 entries / 89 文件，sha256 `7f77340a…`）/ Setup 28,383,769 B（sha256 `7f7a24de…`）/ SHA256SUMS.txt 186 B（sha256 `63e766fb…`）；`update.json` 922 B（sha256 `5caae74e…`）由 `2b15bec` 推回，与远端 master 一致；annotated tag object `0df073b1…`；Release run `52738242318`（guard/build/publish success，经 release 环境审批），dry-run `52737367465` success；下载资产复核哈希一致、Setup VersionInfo 1.1.41、ZIP `build-info` commit `2565108`；候选/最终便携隔离实跑 `/api/health` 200、runtimeVersion 1.1.41、公告 API 200（空 feed）、`/ui/` 200、shutdown 正常。
- 1.1.41：只读公告/收件箱：根目录 `announcements.json` + host 拉取/校验/6h 缓存/失败回退/已读 `app.announcementsSeen`；标题栏「… → 收件箱」（信封图标），弹窗列表「收件箱」、单条详情「公告」，垂直居中、仅内容区内部滚动、方角卡片；未读重要公告直弹详情，其余未读仅提示「有 N 条新公告」（查看公告/忽略）；详情关闭只标记当前一条，收件箱关闭或忽略批量记已读；main **329 pass**（+6）、`check` 193 文件、`check:links` 47 文件；`build:ui`、`build:manager-host` 通过；隔离 host 与真实管理器 WebView2 实测；功能提交 `7c48cf0`（CI `52733160771` / Windows build `52733160878` success），用户手动验收通过（随 1.1.41 发布）。
- Open Orpheus adapter 0.2.2（2026-12-30 发布）：v1 fs bridge 相对路径按数据根解析、`app.exec` 注入 `BETTERNCM_PROFILE` 并补齐 Windows 平台变量、v2 `process.spawn` 白名单补齐；adapter **109 pass**；OO 0.22.4 真机 skyline-lyric 启动/连接/health 验证通过，已知上游 overlay 的网易云进程依赖限制；详见 adapter release notes。
- 1.1.40：发布资产 ZIP 42,841,112 → 37,763,516 B（225 → 92 entries，-5,077,596 B / -11.9%）、Setup 32,818,292 → 28,374,414 B（-4,443,878 B / -13.5%）；包内 72 运行 + 15 合规 + 便携 README（88 文件；安装版 87 文件）；修复 Windows 字面量 `%SystemDrive%` 缓存目录残留；插件契约与客户端兼容目标不变。
- 2026-12-30 发行包仅保留运行与合规文件：移出 `docs/`、`types/`、`assets/`、根目录 README/CHANGELOG/COMPATIBILITY、`data/selectors.json` 与 3 个宿主不可达 `src/shared` 文件；包内 72 运行 + 15 合规，便携版根目录另附精简 `README-便携版.txt`（便携包 88 文件；安装器排除后 87 文件；便携更新时刷新），本地便携目录 110.9 → 104.4 MB、ZIP 46,629,667 B → 41,550,657 B（226 → 92 entries）、安装器 35,508,707 B → 31,064,283 B；打包后宿主实跑 `/api/health` 200、runtimeVersion 1.1.39、10 项许可证全部可读、`/ui/` 200、fflate 解压探针通过、shutdown 退出码 0；main **323 pass** / `check` 191 文件（随 1.1.40 发布）。
- 2026-12-30 修复 Windows 字面量 `%SystemDrive%` 缓存目录问题：启动器/宿主启动时兜底补齐 `SystemDrive`/`ProgramData`，v2 `ctx.process.spawn` 环境白名单补入两项；去掉 `SystemDrive`/`ProgramData` 后启动源码 host，子进程实测得到 `SD=C:`、`PD=C:\ProgramData` 且工作目录未生成 `%SystemDrive%`；清理安装目录/仓库/OO 目录历史残留；main **317 pass** / `check` 191 文件（随 1.1.40 发布；OO 适配器 v2 白名单同类问题在 OO 轮次处理）。
- 1.1.39：客户端兼容目标更新至网易云音乐 3.1.46.205697（基线探针、P0 10/10、smoke 16 pass / 1 skip）；v1 `app.exec` 子进程注入 `BETTERNCM_PROFILE=<ExtraNCM 数据目录>`，修复 skyline-lyric 等 BetterNCM 伴生程序数据目录不一致；新增 `test/plugin-exec-env.test.mjs`（main 314 pass / check 191 文件）；不改 v2 契约与插件 API。
- 2026-12-30 v1 `app.exec` 适配：子进程环境注入 `BETTERNCM_PROFILE=<ExtraNCM 数据目录>`，修复 skyline-lyric 0.1.1 overlay 数据目录不一致；默认环境复测启动成功（端口 60247 / health 200），main **314 pass** / `check` 191 文件；修复在 master，待下个版本发布。
- 2026-12-30 新市场插件抽测：OriginalCoverDL 0.1.1 加载与 3.1 hijack 生效；FrontendPlay3 1.01 / NCMParametricEQ 1.01 隔离加载通过；skyline-lyric 0.1.1 默认环境启动失败已定位并完成源码适配（见上一条）；原生 ncm-tweaks / SettingsSaveFix 仍阻断；BetterMV 1.2.2 配置页与 MV 开关抽测通过。详见 [COMPATIBILITY](../COMPATIBILITY.md)。
- 客户端基线 3.1.46.205697（2026-12-29 升级）：CDP/document-start 注入、APP_CONF/channel/dbg/DOM 与 3.1.44 一致；P0 10/10 隔离加载/健康通过；6 插件隔离环境 smoke 16 pass / 1 skip（hijack 3 规则 0 错误、theme/RNP/v2 通过）；未做完整人工功能矩阵复测。
- 1.1.38：管理器标题栏新增「…」更多菜单（重新加载页面 / 关于 ExtraNCM 管理器，AntdUI 深色圆角菜单、再次点击收起、底色提亮）；深色关于弹窗；便携版启动器首次启动窗口轻量现代化；开源许可/更新日志弹窗宽版与全站深色细滚动条；main 312 pass，CI/Windows build 与视觉验证通过。
- 1.1.37：AntdUI 标题栏按钮图标按 Windows 标准比例重绘（150% 下三键统一 16×16，补充还原图标）、激活态图标与标题统一纯白；启动时先同步绘制标题栏再初始化 WebView2，消除标题栏短暂透明；main 312 pass，发布前检查与慢启动验证通过。
- 1.1.36：管理器标题栏从 Krypton 切换为 AntdUI（宿主 4.94 MiB / 6 文件，Krypton 依赖移除），补齐 Win11 原生系统菜单、Snap Layouts、图标菜单按钮、边缘缩放与圆角配色；移除侧栏重复品牌行；补 AntdUI Apache-2.0 许可；main 312 pass，构建与便携版验证通过。
- 1.1.35：文档大检查（README 382→147 行、内部资料移出公开 Git）+ `ctx.menu` 空颜色修复 + smoke 统计分离（16 pass / 1 skip）；adapter 0.2.1 同轮。
- 1.1.34：ctx.menu 回归收口（channel.call 原调用抛错不双调、channel 对象替换 rehook、smoke RNP slug 大小写修复）；官方 3.1.44 smoke 17/17，隔离 P0 10/10。
- 1.1.33：`ctx.menu` 的 onClick.info.appMode、v1 菜单主题顺序、md3e-glass 自绘主题接管、托盘 appMode2 + OO 0.22.4 真机。
- 1.1.32：v2 `ctx.menu` payload-only 原生右键菜单（hide/update/add/iconColor/onClick；不渲染 HTML、不改菜单 CSS）。
- 最新完整发布资产与验收记录：见 [CHANGELOG](../CHANGELOG.md) 与 GitHub [v1.2.0 Release](https://github.com/wmrasw/ExtraNCM/releases/tag/v1.2.0)。

## 已知限制

- 仅 Windows 10 / 11 + 网易云音乐 3.1.x；不支持 2.x、native DLL 与修改客户端本体。
- 安装包未签名；更新信任 GitHub 发布源，不提供自动回滚。
- 权限模型与 v2 兼容桥不是安全沙箱；只安装可信插件。
- helper（FFT / overlay）为可选组件；`ctx.menu.iconColor` 在 OO 0.22.4 不生效。
- 公告为静态只读 JSON（无签名/无后台推送），仅作展示；缓存、已读与发布方式见 [framework/announcements.md](framework/announcements.md)。

## 更多

- 文档索引：[docs/README.md](README.md)
- 支持策略：[compatibility/policy.md](compatibility/policy.md) · 基线：[baseline.md](compatibility/baseline.md)
- 核心边界：[framework/boundary.md](framework/boundary.md) · 稳定性：[plugin/stability.md](plugin/stability.md)
