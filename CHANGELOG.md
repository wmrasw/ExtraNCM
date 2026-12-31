# Changelog

## [1.2.2] - 2027-01-01

> Open Orpheus 模式补全：修复 OO v2 插件详情「文件 / 文件大小」缺失；兼容性预检支持同轮发布的兼容层 0.3.0（v2 基线仍为 1.1.45）。

### Fixed

- 修复 Open Orpheus 模式下 v2 插件详情「文件」「文件大小」显示为 `-` 的问题：`readOpenOrpheusOverview` 构造 v2 行时不再固定 `file: ''` / `fileSize: 0`，改为从已扫描的插件清单补全 `file` / `fileSize`（`menu-custom` → `menu-custom-1.0.0.plugin`、1,835 B、UI 2 KB），并为 `name` / `version` / `author` / `description` / `homepage` / `repository` 增加清单兜底。
- 兼容层版本映射补充 `0.3.0`（`openOrpheusAdapterBaseline('0.3.0') === '1.1.45'`，权限/引擎预检与 0.2.5 一致），避免管理器把 0.3.0 视为未知版本而跳过 v2 引擎兼容性检查。

### Verification

- main `npm test` **390 pass** / 0 fail / 0 skipped；`npm run check` 206 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例。
- `test/open-orpheus-host.test.mjs` 使用真实结构 v2 插件包（含 `Hello-V2-1.0.0.plugin`）断言 overview/snapshot 的 `file` / `fileSize`；`test/open-orpheus-compat.test.mjs` 覆盖 0.3.0 基线、权限与 `engines` 判定。
- 真实 Open Orpheus profile 只读检查：修复前 v2 行 `file:''`、`fileSize:0`；修复后 `menu-custom` 行 `file:'menu-custom-1.0.0.plugin'`、`fileSize:1835`（另见同轮适配器 0.3.0：启动遮罩计数含 v2、配置页 6/6 与 GitHub 按钮）。

- 发布：`v1.2.2`（Release run `52997977856` / dry-run `52997250787`）；官方资产 ZIP 37,805,684 B（94 文件，sha256 `c7741783…`）/ Setup 28,401,054 B（`3ad34c8e…`）/ SHA256SUMS.txt 184 B（`395308ea…`）；`update.json` 由 `ad557a6` 推回（713 B，sha256 `2ffe2a9a…`），与远端 master 一致，`npm run check:release` 通过；ZIP 内 build-info commit `f2d40d9`、current 1.2.2、helper 0.6.0、含 v2 文件/大小修复与 0.3.0 兼容映射；Setup VersionInfo 1.2.2。

## [1.2.1] - 2026-12-31

> 修复兼容层在线「检查更新」被 GitHub API 拒绝（HTTP 403）：GitHub REST API 要求请求带 `User-Agent`，原请求未设置；该问题导致管理器无法在线发现/升级兼容层（如 0.2.5），只能走本地 ZIP。

### Fixed

- 修复 Open Orpheus 兼容层「检查更新」请求 GitHub Releases API 时未发送 `User-Agent` 导致 GitHub 返回 HTTP 403 的问题：`fetchOpenOrpheusAdapterReleases` 现在固定发送 `User-Agent: ExtraNCM-Adapter-Update/1.0 (+https://github.com/wmrasw/ExtraNCM)` 与 `Accept: application/vnd.github+json`（存在 `GITHUB_TOKEN`/`GH_TOKEN` 时仍附带 `Authorization`）。
- 403 错误信息现在附带 GitHub API 返回的 `message`；二次限流单独提示稍后重试或使用本地 ZIP，便于区分缺 User-Agent、主限流与其他拒绝原因。
- 测试：`test/open-orpheus-adapter.test.mjs` 增加无 token 请求头与 403 详情/二次限流断言，原有 token 用例同时校验 `User-Agent`。

### Verification

- main `npm test` **390 pass** / 0 fail / 0 skipped；`npm run check` 206 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例。
- 真实 GitHub API 验证（未登录）：修复前 Node `https` 无 `User-Agent` 返回 403（`Request forbidden by administrative rules...`）；修复后 `fetchLatestOpenOrpheusAdapterRelease(createNetProxy({}))` 返回 `v0.2.5`（`extrancm-openorheus-0.2.5.zip`，165,645 B，sha256 `d228e18c…`）；本机管理器 1.1.44 host 在修复前复现 `GitHub Releases 接口请求失败（HTTP 403）`。

- 发布：`v1.2.1`（Release run `52990831183` / dry-run `52990561252`）；官方资产 ZIP 37,805,556 B（94 文件，sha256 `94d71795…`）/ Setup 28,399,083 B（`94d5e870…`）/ SHA256SUMS.txt 184 B（`a3dfc5cc…`）；`update.json` 由 `a02dffb` 推回（783 B，sha256 `86c8b650…`），`npm run check:release` 通过；ZIP 内 build-info commit `110bb0c`、current 1.2.1、helper 0.6.0，发布包内 `src/host/open-orpheus-adapter.mjs` 含 User-Agent/Accept 修复并用发布包实测 GitHub API 返回 v0.2.5；Setup VersionInfo 1.2.1。

## [1.2.0] - 2026-12-31

> Open Orpheus 模式修复与兼容性预检：Open Orpheus 未运行/未注入时已安装的 v1/v2 插件也会显示在插件列表与市场；兼容层页卸载说明改为保留 ExtraNCM 插件；安装/卸载在控制通道不可用时提示启动 Open Orpheus 后生效、不再误报重载失败；v2 插件按已安装兼容层版本预检权限/基线（`audio.fft`/`audio.stream` 需 0.2.5+），不兼容提前提示/拦截。

### Fixed

- 修复 Open Orpheus 模式下，在 Open Orpheus 未运行/兼容层未注入时安装 v1/v2 插件后，插件列表与市场都不显示「已安装」的问题：`readOpenOrpheusOverview` 现在扫描 `extrancm-openorheus/plugins`，为未出现在 `alpha-results*.json` 的已安装插件补齐行（`installedOnly:true`、`loaded:false`），管理快照/列表/市场安装状态据此显示；启动 Open Orpheus 完成注入后由真实结果接管。无注入结果（`adapter-results-missing`）时也保留已安装插件列表。
- 修复兼容层页卸载说明：改为「只移除兼容层插件；ExtraNCM插件会保留。」，卸载确认弹窗同步为保留 `extrancm-openorheus/plugins` 插件目录中的 ExtraNCM 插件；卸载成功提示同步。
- 修复 Open Orpheus 插件安装/卸载后的自动重载错误提示：控制通道不可用（Open Orpheus 未运行/未注入，HTTP 503）时不再显示红色「自动重载失败…请手动点击重载」，改为信息提示「Open Orpheus 未运行或兼容层尚未完成注入；…将在启动 Open Orpheus 并完成注入后生效」；真正重载失败时清理重复标点并引导重载/重启；「重载客户端页面」按钮在 HTTP 503 时给出明确启动提示。

### Added

- Open Orpheus 插件兼容性预检（`src/shared/open-orpheus-compat.mjs`）：按已安装兼容层版本检查 v2 插件权限与 `engines.extrancm`/`engines.api`——`audio.fft`/`audio.stream` 需 0.2.5+、基础权限需 0.2.0+、`market.sources`/`client.launch`/`client.hijack`/`exec` 不支持；`engines.extrancm` 按 0.2.0–0.2.3→1.1.34、0.2.4→1.1.44、0.2.5→1.1.45 判定；未知/alpha 适配器不做版本门禁。安装计划与本地安装检查/安装 API 均提前拦截不兼容插件（不写文件）；插件列表标「需更新兼容层」、详情显示原因；已安装但当前兼容层无法加载的插件（例如旧版兼容层下安装的 `audio.fft` 插件）同样标出。
- `market.planInstall` 条目新增 `manifestVersion`/`engines`；`planOpenOrpheusMarket` 附加 `ooCompat`；`installOpenOrpheusMarket` 在写入任何插件前统一校验兼容性。
- 测试：新增 `test/open-orpheus-compat.test.mjs`（4 条）、`test/open-orpheus-host.test.mjs` 增离线插件可见性/无注入结果行/兼容性门禁 3 条；`test/orpheus-ux.test.mjs` 更新文案与交互断言；`test/market.test.mjs` 补 `manifestVersion` 断言。

### Verification

- main **389 pass** / 0 fail / 0 skipped；`npm run check` 206 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例。
- 真实 Open Orpheus profile 只读检查（兼容层 0.2.3、已安装 `spectrum-overlay 1.1.2`、Open Orpheus 未运行）：overview 与 manager snapshot 均包含 `spectrum-overlay`（`installedOnly:true`、`loaded:false`、`ooCompat.ok:false`，提示 `audio.fft` 需要 0.2.5+）；列表/市场安装状态由已安装插件行驱动。
- 兼容性门禁：0.2.3 + `audio.fft`（`engines.extrancm >=1.1.45`）inspect 标记不兼容、install 拒绝且不写文件；切到 0.2.5 后允许安装；`audio.fft`/`audio.stream`/基础权限与 `>=1.1.45` 在 0.2.5 放行。
- 发布：`v1.2.0`（Release run `52968433616` / dry-run `52968135095`）；官方资产 ZIP 37,805,338 B（94 文件，sha256 `ed2037b3…`）/ Setup 28,398,209 B（`16017a81…`）/ SHA256SUMS.txt 184 B（`c0651220…`）；`update.json` 由 `357d7d3` 推回（975 B，`00b772b5…`），`npm run check:release` 通过；ZIP 内 build-info commit `c4cb03a`、current 1.2.0、helper 0.6.0；Setup VersionInfo 1.2.0；发布包 UI 资源包含「ExtraNCM插件会保留」「需更新兼容层」「当前兼容层无法加载该安装计划」修复标记。

## [1.1.45] - 2026-12-31

> helper 音频能力升级：FFT 帧元数据 `at/seq` 与 `openFFT` 生命周期/快照/错误通知；新增共享采集 PCM 流 `ctx.audio.openStream` 与独立权限 `audio.stream`（helper 0.6.0）；`source:'netease'` 进程树 loopback/失败回退系统输出；采集中断/客户端重启通过 `onError`/`onClosed` 通知（不自动重绑）；对齐 Open Orpheus 0.2.5 候选（v2 基线 1.1.45）。

### Changed

- helper 0.6.0：`AudioFftCapture` 为每帧记录采集时间 `at`（UTC ms）与递增 `seq`；FFT 计算移出采集回调锁（锁内只拷贝样本，旧 capture 回调以 generation/token 丢弃），`audio.fft.read` / `start` 返回 `at`/`seq`；capabilities 增 `audioFftFrameMeta:true`。
- `ctx.audio.openFFT` 帧与生命周期改进（向后兼容）：`meta` 增量提供 `seq`、`sampleRate`、`channels`、`sourceUsed`、`fallback`、`fallbackReason`；`at` 使用 helper 采集帧时间（旧 helper 回退 host 时间/`null` seq）；host 按 `seq` 去重 SSE（旧 helper 退回 `at`）；新增 `onError(error)` / `onClosed(reason)` 回调与 `getSnapshot()` 最近帧快照；`close()` 幂等并清理 SSE/触发回调；`source` 仅接受 `netease`/`system`，其它值 reject；返回对象补 `sampleRate`/`channels`。
- 文档/类型：`docs/plugin/{api-reference-v2,spec-v2,stability,api-coverage,permissions,development-guide,examples/v2-capabilities}.md`、`docs/framework/helper.md`、`types/extrancm-plugin.d.ts` 与脚手架类型同步 helper 0.6.0 与 openFFT 增量。

### Added

- `ctx.audio.openStream`（权限 **`audio.stream`**，与 `audio.fft` 分离）：共享采集的 PCM 流——Float32LE、-1..1、`channels` 1（mono 下混）/2（stereo 交错）、`chunkMs` 20–250（默认 40）、不重采样（按 `meta.sampleRate` 处理）；与 `openFFT` 共享 helper 采集与逻辑 source 仲裁，可同时订阅；每订阅 `streamId`/`seq`/队列，插件需自行做 FFT/波形/RMS/节拍；`getSnapshot()` 返回最近 `{ pcm, meta }` 副本；`onError`/`onClosed` 各一次、`close()` 幂等。
- helper 0.6.0（随 1.1.45 发布）：音频引擎共享一路采集，新增 `audio.pcm.start/read/stop`（`audio.pcm.read { afterSeq }` 返回 base64 Float32LE 块）；`audio.fft.*` 与 `audio.pcm.*` 可同时启停（任一输出停止仅在另一输出无订阅时真正停止采集）；capabilities 增 `audioStream:true`、`audioStreamFormat:'f32le'`、`audioStreamMaxChannels:2`、`audioStreamChunkMsMin:20`、`audioStreamChunkMsMax:250`；暂不支持的 helper 仍是 0.5.0 兼容。
- host：`src/host/audio-stream-service.mjs`（多订阅共享 PCM、按订阅声道/分块适配、有界队列、升档/失败回滚、helper 退出/卸载清理）；`POST /api/audio/stream`（start/stop/read/peek，能力票据+`audio.stream` 权限）、`GET /api/audio/stream/events`（SSE，base64 PCM+meta，终态错误帧）、`GET /api/audio/stream/status`；`/api/helper/status` 增 `owners.audioStream`。
- runtime `ctx.audio.openStream`：base64→Float32Array、meta 透传、`getSnapshot()`、`onError/onClosed`、`close()` 幂等/SSE 清理、`channels` 仅 1/2 与 `source` 仅 `netease`/`system` 校验；`src/host/plugin-validate.mjs` KNOWN_PERMISSIONS 加 `audio.stream`；UI 权限文案、`types/extrancm-plugin.d.ts`、脚手架类型与 `docs/plugin/*`、`docs/framework/helper.md` 同步。
- 测试：`test/audio-stream-service.test.mjs`（4）、`test/audio-stream-sse.test.mjs`（2）、`test/helper-ownership.test.mjs` 增 PCM 注册表/跨 FFT source 仲裁、`test/plugin-validate`/`plugin-runtime-contract`/`helper-process-loopback` 覆盖。
- Open Orpheus 0.2.5（候选，独立仓 `c1d1c3e`，未发布）对齐：`ctx.audio.openFFT`/`openStream` 与 `audio.stream` 契约一致；OO 侧 `source:'netease'` 为 OO Player PCM honeypot（只取 OO 自身音频，外部应用排除）、`source:'system'` 为系统 loopback；OO 适配器自带页面侧音频实现（不打包 helper），v2 基线设为 **1.1.45**，依赖本版 `audio.stream` 能力。

### Verification

- helper 0.6.0 构建通过（`extrancm-helper.exe` 92,160 B，sha256 `93d678e9ba37849abfb5dc14de9e7642b8aa3f0deaa42b7e5210bc0ca9827b35`）；直连 RPC：`at/seq` 随播放中的 440Hz 测试音递增、bins 非零（max ≈ 0.17）；FFT+PCM 同时采集（48kHz/2ch，PCM 40ms=1920 帧 max≈0.37，mono 20ms=960 帧）；PCM stop 后 FFT 继续、两输出独立停止。
- host service + 真实 helper 联调：`openFFT` 与 `openStream` 共享采集（FFT 16 bins/10fps + PCM 2ch/40ms），PCM 61 块/3.5s、max≈0.37、FFT 非零/seq 递增；PCM 停止后 FFT 继续；随后 mono/20ms 重启正常；全部停止后 capture 清空。
- 稳定性/验证补强：helper FFT/PCM 快速 start/stop 压力（32 starts / 20 stops / 0 errors，stop 后 read 均不可用、ping 正常）；host server + SSE + 真实 helper 端到端联调（HTTP start → 双 SSE：FFT 7 帧/非零 max≈0.17/seq 递增，PCM 27 块/frames=1920/max≈0.3662；HTTP stop 后 capture 清空）。
- 文档明确客户端重启/采集中断行为：当前不自动重绑，进行中的流收到 `onError`/`onClosed('error')`（SSE 终态错误），插件应重新 `openFFT`/`openStream` 或降级；新增 FFT/stream service 采集中断单测。
- Open Orpheus 0.2.5 候选（独立仓 `c1d1c3e`，CI `52963117730` success，未发布）：`openFFT`/`openStream` + `audio.fft`/`audio.stream` 单元/VM **124 pass**（新增 `test/v2-audio.test.mjs` 11 条）；OO 0.22.4 隔离 profile 真机通过（OO 播放 netease FFT 95 帧 max=1 / PCM 186 块 max≈0.488；外部 440Hz 同时播放、OO 暂停时 netease FFT/PCM max=0、system PCM max≈0.280；多订阅/节流、source 冲突、close/禁用清理、runtimeErrors []；证据见 OO 内部 `0.2.5-evidence/`）；OO 0.2.5 发布以本版 1.1.45 为前提。
- main **382 pass**；`npm run check` 204 文件 0 失败；`check:links` 47 文件。
- 发布：`v1.1.45`（Release run `52964733828` / dry-run `52964488638`）；官方资产 ZIP 37,801,915 B（93 文件，sha256 `9dce7962…`）/ Setup 28,399,132 B（`fae1496f…`）/ SHA256SUMS.txt 186 B（`ff445313…`）；`update.json` 由 `4581643` 推回（945 B，`979f6433…`），`npm run check:release` 通过；ZIP 内 build-info commit `65ed8ef`、current 1.1.45、helper 0.6.0（92,160 B / sha256 `6f725799…`，capabilities 实测通过）；Setup VersionInfo 1.1.45。

## [1.1.44] - 2026-12-31

> 插件能力多插件共用：helper overlay 多 owner、FFT 多订阅共享采集、网易云进程树 loopback（默认只抓网易云，失败回退系统输出）；修复启动/重载竞态与 helper 崩溃问题；网络代理 DNS rebinding 固定地址修复；Open Orpheus 模式外部程序检测增强。

### Fixed

- Open Orpheus 插件列表与本地安装预览接入外部程序扫描：OO 模式下的 `.plugin` 现按顶层与嵌套 ZIP 内可执行文件显示「含外部程序」（`hasExecutables` / `executables` 不再固定 false）；v2 本地插件若含未声明可执行文件按主仓规则拒绝安装。
- 修正公告缓存文档：重启管理器不会绕过 6 小时磁盘缓存，新发布的公告需在收件箱手动「刷新公告」或等缓存过期后才会自动出现。
- 修复 helper 能力启动/重载竞态：页面 boot 等待旧 owner 清理完成后再加载插件；overlay 迟到保护改为按 owner epoch + 在途 ticket 跟踪，普通 loaded 状态上报/无关 owner 卸载不再误关在途 `showPage`；`closeAny` 成功会失效同 owner 在途请求；helper 失败清理不再误关同 owner 其它在途 overlay。
- 修复 helper 被杀/崩溃时 host 因 stdin 写入 EPIPE 崩溃：helper 管理器处理 stdin/stdout/子进程 error，拒绝等待请求并通过 onExit 释放全部 overlay owner 与 FFT 订阅，同时向仍存活的 page handle 补发 `onClosed('host')`；helper 自动重启后可继续 `openFFT` / `showPage`。
- 修正 `/api/helper/status` 的 `owners.audioFft.capture` 为当前实际共享采集配置（单个订阅离开不降档，直到全部停止），与 `/api/audio/fft/status` 一致。
- 修复网络代理 DNS rebinding TOCTOU：公网 HTTPS 与 `local.net` 代理在 DNS 校验后固定使用已校验地址连接（自定义 `lookup`），重定向逐跳重新校验并固定；改用 `node:http` / `node:https` 传输，保持超时、大小上限、流式保存与重定向语义，并新增地址钉扎与传输回归测试。

### Added

- helper overlay 多 owner：`ctx.host.overlay.showPage` 支持多个插件并发，每个 owner 最多 4 个、全局最多 8 个活跃 page 窗口；page 窗口可与旧文本 overlay 共存，handle 方法按 owner 校验；旧文本 overlay 保持单实例（已有文本 owner 时其它 owner 的无 id 文本方法被拒），无 id `close()` 只关闭自己的文本 overlay 与自己的 page 窗口；仅 page 的插件调用无文本 `hide()` / `setClickThrough()` 时不创建、不占文本槽；helper 失败/超时或卸载后的迟到结果会补关对应资源，不污染 owner 状态；v1 原始 overlay 通道在存在任意 v2 overlay owner 时拒绝；`overlay.closed` 事件新增 `ownerRemaining`；`/api/helper/status` 的 `owners.overlay` 改为 `{ text, pages, pageCount }`；helper capabilities 新增 `overlayPageMaxPerOwner:4`、`overlayPageMaxGlobal:8`。
- helper FFT 多订阅共享采集：`ctx.audio.openFFT` 不再单实例独占/返回占用错误，多插件与同插件多次调用可并发订阅并各自获得唯一 `streamId`；所有订阅共享一路 helper 采集，采集配置取活跃订阅最大 bins/fps（新订阅需要更高配置时重启采集，单个订阅离开不收缩配置，直到全部停止）；每个订阅按请求 bins 平均降采样、按请求 fps 节流；`close()` / 插件卸载只移除自己的订阅，最后一个订阅离开才停止采集；SSE `/api/audio/fft/stream` 需 capability token + `streamId` 且只推送自己的流，按订阅 fps 调度，订阅失效时发送终态错误帧并结束流；采集源为 capture 级，不同逻辑 source 返回 `available:false` + `activeSource`；`/api/helper/status` 的 `owners.audioFft` 改为 `{ subscribers, capture }`。
- helper 网易云进程树 loopback：`source:'netease'`（默认）尝试 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（含目标进程树，排除其它应用音频），要求 Windows 10 build 20348（Windows 11 / Server 2022+）；旧系统、缺少客户端/PID、PID 不存在或不可验证（存活校验失败）、激活或采集失败回退系统 loopback（`fallbackReason` 如 `no client pids` / `client pids not running`，不会把未验证 PID 当作 netease 成功）；进程 loopback 使用 16-bit PCM 44.1kHz 立体声并在 helper 内转为 float32 供 FFT；`source:'system'` 显式捕获全系统输出；start/read 结果新增 `source`（请求的逻辑 source）、`sourceUsed`（实际来源）、`fallback`、`fallbackReason`；helper 升至 `0.5.0`，capabilities 新增 `audioFftProcess:true`、`audioFftSources:['netease','system']`。

### Verification

- 1.1.44：main **370 pass**；`npm run check` 201 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例；helper **0.5.0** 构建与真机验证通过。
- 真机验证（云音乐 3.1.46.205697，隔离 profile）：真实歌曲播放时进程 loopback 两订阅同时输出非零频谱（32 bins/10fps 与 128 bins/25fps），暂停静音，外部 440Hz 声音被排除；3 个 page + 旧文本 overlay 同屏、跨 owner 控制被拒、owner 精确关闭；禁用/重载后页面保留；helper 被杀后 host 存活、owner/订阅释放并向存活 handle 补发 `onClosed('host')`，重新调用自动恢复。
- 发布：`v1.1.44`（Release run `52937645291` / dry-run `52937180146`）；官方资产 ZIP 37,792,767 B（sha256 `6c6298ad…`）/ Setup 28,394,040 B（sha256 `bf3d4e2c…`）/ SHA256SUMS.txt 186 B（`ac874f63…`）；`update.json` 由 `e90927e` 推回（861 B，`56ea7288…`），`npm run check:release` 通过；ZIP 内 build-info commit `6fe2093`、current 1.1.44、helper 0.5.0；Setup VersionInfo 1.1.44；便携隔离冒烟通过；示例 README 同步 `ExtraNCM-plugins@5ad14f0`。
- CI / Windows build / Release workflow 记录见 docs/STATUS.md 与内部发布流水账。

## [1.1.43] - 2026-12-31

> 修复插件外部程序检测漏报：递归检查 `.plugin` 包与开发目录中嵌套 `.zip` / `.plugin` 归档内的可执行文件；v1 显示「含外部程序」标记（天际屏 0.1.1 的 `overlay.zip!/overlay.exe` 现可识别），v2 未声明可执行文件校验不再被嵌套归档绕过，市场 `inspectPackage` 同步；不改插件契约、客户端兼容目标或公告功能。

### Fixed

- 修复插件外部程序检测漏报：递归检查 `.plugin` 包与开发目录中嵌套 `.zip` / `.plugin` 归档（最多两层，受归档数量与体积上限约束）内的可执行文件；把 `overlay.exe` 放进 `overlay.zip` 的 v1 插件（如天际屏 0.1.1）现在会显示「含外部程序」标记，v2 未声明可执行文件校验不再被嵌套归档绕过，市场 `inspectPackage` 同步生效。

### Verification

- 1.1.43：main **333 pass**；`npm run check` 194 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例；`build:ui`、`build:manager-host` 通过；嵌套 ZIP 检测经真实天际屏 0.1.1 插件包（`overlay.zip!/overlay.exe`）与 v2 测试包验证；`build:portable`（104.5 MB 目录；ZIP 41,559,442 B / 94 entries，90 文件；含 `src/host/plugin-executables.mjs`、`README-便携版.txt`）与 `build:installer`（Setup 31,071,677 B；VersionInfo 1.1.43）构建通过；本地 `prepare-release` 生成 `update.json` 936 B / `release-notes.md` 1,590 B / `SHA256SUMS.txt` 186 B。

## [1.1.42] - 2026-12-30

> 修复管理器侧栏「关于」上下两条深色条：统一 footer 与菜单底色并移除多余 padding；同步 Open Orpheus adapter 0.2.3（插件卡 ExtraNCM 图标，110 pass）文档引用；不改插件契约、客户端兼容目标或公告功能。

### Changed

- 文档同步 Open Orpheus adapter **0.2.3**（2026-12-30 发布：插件管理页插件卡显示 ExtraNCM 图标；adapter 110 pass；v2 baseline 1.1.34），README/STATUS 引用更新。

### Fixed

- 修复侧栏「关于」上下出现两条深色条：`.ncm-sider-footer` 背景统一为菜单底色并移除与菜单底色不一致的上下 padding。

### Verification

- 1.1.42：main **329 pass**；`npm run check` 193 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例；`build:ui`、`build:manager-host` 通过；侧栏修复经浏览器取色（侧栏底色统一、`#1b1c21` 黑条消失）与真实管理器 WebView2 预览确认；`build:portable`（104.5 MB 目录；ZIP 41,556,833 B / 93 entries，89 文件；便携根目录含 `README-便携版.txt`）与 `build:installer`（Setup 31,074,500 B；VersionInfo 1.1.42）构建通过；本地 `prepare-release` 生成 `update.json` 809 B / `release-notes.md` 1,338 B / `SHA256SUMS.txt` 186 B；ZIP 含 `src/host/announcements.mjs`。

## [1.1.41] - 2026-12-30

> 新增只读公告/收件箱：标题栏「… → 收件箱」（信封图标），未读重要公告直弹详情，其余仅提示「有 N 条新公告」并可忽略；收件箱居中、仅内容区内部滚动；公告为静态 JSON + host 缓存/已读，无远程配置或控制。同步 Open Orpheus adapter 0.2.2 文档；不改插件契约与客户端兼容目标。

### Added

- 只读公告：根目录 `announcements.json` 静态 feed；host 拉取校验、6 小时缓存与失败回退；`GET /api/app/announcements`、`POST /api/app/announcements/seen`；已读保存在 `app.announcementsSeen`（最多 200 个）。
- 管理器：标题栏「…」菜单新增「收件箱」入口（信封图标）；打开管理器时有未读「重要」（critical）公告直接弹出该条公告详情，只有提醒/公告（warning/info）时仅右上角提示「有 N 条新公告」并提供「查看公告」「忽略」按钮（首次配置弹窗关闭后再提醒），关闭弹窗或点「忽略」即记已读；弹窗默认显示「收件箱」卡片（标题/摘要/级别/已读状态；入口与列表统一为「收件箱」，单条详情标题为「公告」），点击进入完整详情并可返回收件箱；支持纯文本、重要/提醒/公告标签、未生效/过期/版本不适用标识、白名单 HTTPS 外链与手动刷新；弹窗保持垂直居中且高度限制在视口内，仅内容区内部滚动。
- 本地预览参数 `--announcements-file=<path>` / `--announcements-url=<url>`（及 `EXTRANCM_ANNOUNCEMENTS_FILE` / `EXTRANCM_ANNOUNCEMENTS_URL`）；文档 [docs/framework/announcements.md](docs/framework/announcements.md)；新增 `test/announcements.test.mjs`（6 项）。
- 公告只作为纯文本展示数据：不渲染 HTML、不执行脚本/命令、不提供远程配置/开关或自动更新；校验 schema、字段长度/数量、时间/版本范围与 HTTPS 外链白名单；失败静默回退缓存，不阻塞启动。

### Changed

- 文档同步 Open Orpheus adapter **0.2.2**（2026-12-30 发布：v1 fs bridge 数据根对齐、`app.exec` 子进程环境补齐；adapter 109 pass；v2 基线仍 1.1.34），同步更新 README/STATUS 引用。

### Fixed

- 公告弹窗恢复垂直居中；高度限制在视口内，标题与底部按钮固定，仅内容区内部滚动；收件箱卡片改为 Arco 风格小方角。
- 修正关闭重要公告详情时把其他未读公告一并标为已读的问题：详情关闭只标记当前这一条，剩余未读转为「有 N 条新公告」提示；收件箱关闭或点「忽略」才批量记为已读。

### Verification

- 1.1.41：main **329 pass**；`npm run check` 193 文件 0 失败；`check:links` 47 文件；`build:examples` 10 个示例；`build:ui`、`build:manager-host` 通过；隔离 host 与真实管理器 WebView2 验证见内部归档 `validation/2026-12-30-announcements.md`；`build:portable`（104.5 MB 目录；ZIP 41,556,830 B / 93 entries，89 文件；便携根目录含 `README-便携版.txt`）与 `build:installer`（Setup 31,074,507 B；VersionInfo 1.1.41）构建通过；本地 `prepare-release` 生成 `update.json` 922 B / `release-notes.md` 3,371 B / `SHA256SUMS.txt` 186 B；便携候选隔离实跑 `/api/health` 200、`runtimeVersion 1.1.41`、`/ui/` 200、`/api/app/announcements` 200（空 feed）、shutdown 退出码 0。

## [1.1.40] - 2026-12-30

> 修复 Windows 字面量 `%SystemDrive%` 缓存目录残留；便携版/安装版仅保留运行必需与合规必需文件（ZIP 减少约 5.08 MB / 10.9%，安装器减少约 4.44 MB / 12.5%），便携包附精简使用说明 `README-便携版.txt`；不改插件契约与客户端兼容目标。

### Changed

- 便携版/安装版按“只保留运行必需与合规必需文件”收紧载荷：移出 `docs/`、`types/`、`assets/` 源图、根目录 `README.md`/`CHANGELOG.md`/`COMPATIBILITY.md`、`data/selectors.json`、3 个宿主不可达的 `src/shared` 文件，以及已内建的 `src/page/` 与 9 张仅内部证据引用截图；`node_modules/fflate` 仅保留 Node ESM 运行时 3 个文件。包内保留 72 个运行文件与 15 个合规文件（`LICENSE`、`LICENSE-DOCS`、`NOTICE`、`THIRD-PARTY-NOTICES.md`、`licenses/` 10 文件、fflate `LICENSE`）；便携版根目录另附精简 `README-便携版.txt`（不写死版本，便携更新时刷新；安装器排除并清理旧残留），因此便携包 88 文件、安装版 87 文件。本地便携目录 110.9 → 104.4 MB；ZIP 46,629,667 B / 226 entries → 41,550,657 B / 92 entries（-5,079,010 B，约 -10.9%）；安装器 35,508,707 B → 31,064,283 B（-4,444,424 B，约 -12.5%）。新增/更新打包与更新回归（main **323 pass** / `check` 191 文件）。

### Fixed

- 子进程环境补齐 Windows 平台变量，避免 `SystemDrive` 缺失时 Windows 在进程工作目录生成字面量 `%SystemDrive%\ProgramData\Microsoft\Windows\Caches` 缓存目录：`ExtraNCM.exe` 启动器启动时兜底补齐 `SystemDrive`/`ProgramData`，宿主启动时同样兜底，v2 `ctx.process.spawn` 最小环境白名单加入 `SystemDrive`/`ProgramData`（仍不继承其他环境变量或 `BETTERNCM_PROFILE`）；新增回归覆盖。

### Verification

- 1.1.40：main **323 pass**；`npm run check` 191 文件 0 失败；`check:links` 46 文件；`build:examples` 10 个示例；`build:portable`（104.4 MB 目录；ZIP 41,550,653 B / 92 entries，88 文件；便携根目录含 `README-便携版.txt`）与 `build:installer`（Setup 31,070,809 B；VersionInfo 1.1.40，安装版 87 文件）本地构建通过；`a83d3fd` 的 CI 与 Windows build 通过；`%SystemDrive%` 修复复测与发行包精简实跑验证通过（宿主健康检查、10 项许可证、UI、fflate、helper、正常退出）。发布 tag `v1.1.40` → `fe9fb26`；Release run `52712314406`（dry-run `52711948066`），发布 2026-12-30T08:42:13Z；最终资产 Setup `4f237500…` 28,374,414 B / ZIP `60012c4b…` 37,763,516 B（92 entries，88 文件）/ SHA256SUMS `1b3475f5…` 186 B；`update.json` 由 `32b1c6f` 推回（842 B，sha256 `7ffb7a9c…`）。

## [1.1.39] - 2026-12-30

> 客户端兼容目标升级至网易云音乐 3.1.46.205697；v1 `app.exec` 子进程提供 BetterNCM 兼容数据目录（`BETTERNCM_PROFILE`），修复 skyline-lyric 等伴生程序启动；补充 BetterNCM 市场新增插件与 BetterMV 1.2.2 兼容记录；不改 v2 契约与插件 API。

### Changed

- 客户端兼容目标更新为网易云音乐 **3.1.46.205697**（完整基线仍为 3.1.41.205564）：CDP/document-start 注入、页面状态与 DOM 探针通过，P0 10/10 隔离加载/健康通过，6 插件隔离环境 smoke 16 pass / 1 skip；未重做完整人工功能矩阵。
- BetterNCM 市场新增插件抽测：`OriginalCoverDL` 0.1.1 加载与 3.1 hijack 生效；`FrontendPlay3` 1.01 / `NCMParametricEQ` 1.01 隔离加载通过（未做真实播放）；`skyline-lyric` 0.1.1 默认环境因 overlay 数据目录与 `BETTERNCM_PROFILE` 不一致启动失败（已通过 v1 `app.exec` 环境适配修复）；`ncm-tweaks` / `SettingsSaveFix` 仍为原生阻断；`BetterMV` 1.2.2 配置页与 MV 开关抽测通过。

### Fixed

- v1 `betterncm.app.exec` 子进程环境注入 `BETTERNCM_PROFILE=<ExtraNCM 数据目录>`，修复依赖 BetterNCM 数据根目录的伴生程序（如 `skyline-lyric` 0.1.1 的 `overlay.exe`）把 `port.json`/WebView2 写到 `C:\betterncm` 导致启动超时；默认环境实测「已启动（端口 60247）」且 `/health` 200；新增 `test/plugin-exec-env.test.mjs`（main **314 pass** / `check` 191 文件）。

### Verification

- 1.1.39：main **314 pass**；`npm run check` 191 文件 0 失败；`check:links` 46 文件；`build:examples` 10 个示例；`build:portable`（110.9 MB 目录）与 `build:installer`（VersionInfo 1.1.39）构建通过；`0e38748` 的 CI 与 Windows build 通过；默认环境（不设 `BETTERNCM_PROFILE`）实测 skyline-lyric 0.1.1 启动成功（端口 60247 / health 200）；3.1.46.205697 基线 smoke 16 pass / 1 skip、P0 10/10。发布 tag `v1.1.39` → `4c64506`；Release run `52568932221`（dry-run `52568607345`），发布 2026-12-29T17:01:07Z；ZIP `872f41c8…` 42,841,112 B（225 entries）/ Setup `613874e6…` 32,818,292 B / SHA256SUMS `fdf7b002…` 186 B；`update.json` `4d0de66`（837 B，sha256 `64fb7432…`）。

## [1.1.38] - 2026-12-29

> 管理器标题栏「…」更多菜单与深色「关于」弹窗、便携版启动器首次启动窗口轻量现代化、开源许可/更新日志弹窗加宽与全站深色细滚动条；不改插件契约与客户端兼容基线。

### Changed

- 便携版启动器首次启动的宿主选择窗轻量现代化：启用 Windows 视觉样式 / PerMonitorV2 DPI（150% 正常缩放）、`Microsoft YaHei UI` 字体、窗口图标与更简洁的间距/按钮布局；保持无额外依赖，选择逻辑与文案不变。

### Added

- 管理器标题栏最小化按钮左侧新增「…」更多菜单：使用 AntdUI 深色圆角菜单（带图标与悬停效果），支持「重新加载页面」（重载 WebView2 页面）与「关于 ExtraNCM 管理器」（简洁深色弹窗，系统深色标题栏 + 页面正文同色 `#17181B` 背景，AntdUI 主按钮，展示图标、版本/构建、简短说明与版权；不迁移完整关于页）。

### Fixed

- 标题栏「…」菜单已打开时再次点击按钮现在会收起菜单（此前关闭后又会重新弹出）；深色模式菜单底色提亮为 `#2A2B30`、悬停 `#3A3D46`，不再比标题栏/页面更暗。
- 开源许可声明弹窗改用宽版响应式尺寸（`min(860px, calc(100vw - 80px))`，解决 Arco Modal 不识别 `width` prop 导致仅 520px 的拥挤问题），左侧许可列表 200px；更新日志弹窗同步改为宽版（`min(760px, calc(100vw - 80px))`）。
- 全站滚动条统一为深色细滚动条（8px、圆角滑块、透明轨道；悬停/按下提亮），覆盖主内容、侧栏、插件详情抽屉、市场列表、弹窗和更新日志，不再出现白色系统原生滚动条。

### Verification

- 1.1.38：main **312 pass**；`npm run check` 189 文件 0 失败；`check:links` 46 文件；`build:examples` 10 个示例；`build:portable` 与 `build:installer` 构建通过；`34e5d2c` 的 CI 与 Windows build 通过；150% 下验证启动器首次启动窗、标题栏菜单开合/提亮/重复点击收起、深色关于弹窗、许可/更新日志宽版弹窗与全站深色滚动条。发布 tag `v1.1.38` → `f2d0a0a`；Release run `52523500129`（dry-run `52522618511`），发布 2026-12-29T12:55:30Z；ZIP `4d46c8c7…` 41,856,378 B（222 entries）/ Setup `e4bbf8ef…` 31,872,520 B / SHA256SUMS `46b952b3…` 186 B；`update.json` `16d592a`（782 B，sha256 `79398a92…`）。

## [1.1.37] - 2026-12-29

> 管理器 AntdUI 标题栏视觉与启动收口：三键图标统一 Windows 比例（150% 下 16×16）、激活态与窗口标题同为纯白；修复启动瞬间标题栏短暂透明；不改变插件契约与客户端兼容基线。

### Fixed

- 管理器标题栏按钮图标按 Windows 标准比例绘制（150% 下最小化 16×2、最大化/关闭 16×16，此前 AntdUI 自带图标为 20×16 / 14×15，视觉偏宽且大小不统一），并补齐最大化后的双框「还原」图标。
- 标题栏激活态按钮颜色与窗口标题统一为纯白（此前按钮为 85% 透明度白色、标题为纯白，聚焦时按钮偏暗）；悬停底色与关闭按钮红色保持与 AntdUI 深色主题一致。
- 修复启动瞬间标题栏短暂透明：窗口显示后先同步刷新标题栏，再初始化 WebView2，避免冷启动阻塞消息循环时暗色底板已出现、标题栏仍是未绘制状态。

### Verification

- 1.1.37：main **312 pass**；`npm run check` 189 文件 0 失败；`check:links` 46 文件；`build:examples` 10 个示例；`build:portable` 与 `build:installer` 构建通过；`b0d0f3a` / `53793f9` 的 CI 与 Windows build 通过；150% 下验证标题栏三键 16×16、激活态纯白、最小化/最大化悬停、Snap Layouts、最大化/还原，以及模拟慢 WebView2 启动时标题栏先于暗色底板完成绘制。发布 tag `v1.1.37` → `9a096e4`；Release run `52499166946`（dry-run `52498804001`），发布 2026-12-29T10:26:54Z；ZIP `cd1e50d4…` 41,832,068 B（222 entries）/ Setup `7653929e…` 31,865,932 B / SHA256SUMS `061cdbed…` 186 B；`update.json` `3b350a4`（783 B，sha256 `fc2fc58f…`）。

## [1.1.36] - 2026-12-29

> 管理器标题栏从 Krypton 切换为 AntdUI 2.5.2，补齐 Win11 原生系统菜单 / Snap Layouts / 图标菜单按钮 / 边缘缩放 / 圆角配色，并移除侧栏重复品牌行；Krypton 依赖全部移除，管理器宿主 18 文件 23.0 MiB → 6 文件 4.94 MiB；main 312 pass；不改变插件契约与客户端兼容基线。

### Changed

- 管理器标题栏从 Krypton 切换为 **AntdUI 2.5.2**（Apache-2.0，仅新增 `AntdUI.dll`，约 3.8 MB；`build:manager-host` 产物由 Krypton 的 18 个文件 / 23.0 MiB 降至 6 个文件 / 4.93 MiB，NuGet 依赖由 11 个降为 1 个）；构建脚本改为下载 `antdui.2.5.2.nupkg` 并只提取 `lib/net48/AntdUI.dll`，构建前清空旧产物。
- 标题栏按 Microsoft Office 风格排版：48 DIP 高度，应用图标约 24px、左内边距与图标→标题间距约 24px，标题 `Microsoft YaHei UI 9.5F Regular`；标题栏与窗口底/缩放边框统一为页头深色 `#1B1C21`，恢复 Win11 DWM 圆角。`ManagerForm` 使用 `AntdUI.Window` + 顶部 `AntdUI.PageHeader`，并保持手动 DPI 缩放（`AutoHandDpi=false`）。
- 补齐原生标题栏交互：右键标题栏/按钮弹出原生系统菜单（还原/移动/大小/最小化/最大化/关闭，按窗口状态动态置灰）；悬停最大化/还原按钮显示 Win11 Snap Layouts 并保持按钮高亮；标题栏图标恢复 Windows 3.x 系统菜单按钮语义（单击打开系统菜单、双击关闭窗口）；标题栏其余区域交还原生 `HTCAPTION` 拖动/双击最大化，四边/四角通过 `WM_NCHITTEST` 原生缩放。
- 管理器页面移除侧栏顶部重复的「ExtraNCM 管理器」品牌行（标题栏已含图标 + 标题），并清理对应 CSS（含窄屏 `NCM` 占位）；WebView2 四周保留 5 DIP（150% 下 8px）边框用于原生缩放命中，最小窗口尺寸仍为 1160×720 DIP。
- 修复 `AntdUI.Window` 最小化恢复后 `PageHeader` 子窗口被移到屏幕外（标题栏空白/按钮失效）的问题，恢复可见时用 `SetWindowPos` 复位标题栏位置；`AntdUI.Window` 的 1px DWM frame 会影响 Snap Layouts，改为重置 DWM 边距并显式设置圆角。
- 关于页开源许可补充 AntdUI（Apache-2.0，Copyright © Tom 2024-2030）条目与许可证文本（`third_party/antdui/LICENSE`）；便携版/安装版 `licenses/` 同步随附。

### Removed

- 移除 Krypton 实现与构建依赖（`Krypton.Toolkit` / `Krypton.Themes` 110.26.11.334 等 11 个 NuGet 包），不再下载或打包 Krypton 程序集。

### Verification

- 1.1.36：main **312 pass** / adapter 0.2.1 **104 pass**；`npm run check` 189 文件 0 失败；`check:links` 46 文件；`build:examples` 10 个示例；`build:portable` 109.9 MB（含 `licenses/antdui-LICENSE`）；管理器宿主 6 文件 / 4.94 MiB；发布 tag `v1.1.36` → `fcb7d63`；Release run `52482466673`（dry-run `52481130075`），发布 2026-12-29T08:44:21Z；ZIP `eea4d014…` 41,830,048 B（222 entries）/ Setup `ed273e25…` 31,869,762 B / SHA256SUMS `b6ac11ec…` 186 B；`update.json` `c526515`（887 B，sha256 `a504b29a…`）；6ca4758 的 CI 与 Windows build 通过。

## [1.1.35] - 2026-12-29

> 文档大检查/归纳 + `ctx.menu` 空颜色修复 + smoke 统计口径修正；README 382→147 行，内部资料移出公开 Git；main 311 pass / adapter 104 pass；adapter 0.2.1 同轮发布。

### Fixed

- `ctx.menu.setIconColor(null)` / `menu.update(id, { iconColor: null })` 现在真正清除图标颜色（删除 `image_color`），此前会回退到原菜单原始颜色而不是清除；补回归测试。
- 文档与脚手架：全部 `npx extrancm-pack` 示例改为可运行的 `npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack`（旧命令 E404）；`player-content` 隔离目标补全 voiceplay/userfm 三容器；`v2-gaps` 移除已修复的播客/语音覆盖矛盾；`stability`/`api-coverage` 日期与 `manager-ui` 兼容层导航更新。

### Docs

- 仓库大检查：主 README 从 382 行精简为约 147 行（移除逐版验证大表与重复清单，保留安装、状态、命令、文档入口）；`docs/README` 重写为公开用户/插件开发文档索引。
- 内部开发资料（archive / quality / 兼容历史 / 路线 / 发版流水账 / 设计研究）已移出公开 Git，存档到工作区 `ExtraNCM-internal-docs/NextNCM/`；公共 `docs/STATUS.md` 收敛为当前状态摘要；`AGENTS.md` 补内部归档路径。
- 公开文档链接清理至 `npm run check:links` 通过；补 CTX.menu 示例、版本源标记与短 `release.md`。
- ExtraNCM-plugins 审核：6 个示例 manifest 对齐 main 1.0 基线，示例构建改 UTC 确定性、`file-url` 改 JSON-relative；spectrum-overlay 1.1.2（清理早期返回泄漏、补 api_version/engines、调试存储改 ctx.storage）；新增 PR CI 与 examples guard。

### Added

- docs/plugin/examples/menu-custom 1.0.0：`ctx.menu` payload 级右键菜单可安装示例（`menu.kind` 区分歌曲/歌单，hide/update/addAfter/iconColor/onClick，不渲染 HTML）；已同步 ExtraNCM-plugins 与 Pages，官方 3.1.44 真机验证通过。
- 文档：v2-capabilities ctx.menu 片段与 examples 索引；真机验证证据已随内部资料归档。无核心代码/契约变更、未发版。

### Verification

- 1.1.35：main **311 pass** / adapter 0.2.1 **104 pass**；`npm run check` 189 文件 0 失败；`check:links` 46 文件；官方 3.1.44 smoke 新口径 **16 PASS / 1 SKIP**（LyricBar 未装，不再计通过）；隔离 P0 10/10。发布 tag `v1.1.35` → `e1a53d9`；Release run `52338592850`（dry-run `52338156571`）；ZIP `e5c1b48d…` 40,457,427 B / Setup `74d5dfec…` 30,855,578 B / SHA `646d2a07…`；update.json `bbb6a7c` 744 B sha `8840123f…`；ZIP 220 entries（文档移出后大幅缩小）。adapter 0.2.1 `v0.2.1` → `e226eee`，zip `a5a2394b…` 137,232 B。

## [1.1.34] - 2026-12-28

> ctx.menu 回归收口：原 `channel.call` 同步抛错不再二次调用；`window.channel` 对象替换后按 identity 重装 hook；smoke 的 RNP slug 大小写检查修复。官方 smoke 17/17、P0 10/10（Furigana 首轮源索引缺失后复跑 PASS）、main 309 pass / adapter 99 pass；adapter 0.2.0-alpha.10 同轮发布。

### Fixed

- `ctx.menu` 包装 `channel.call` 时，原调用同步抛错会进入 catch 再回退调用一次，导致特殊情况下原调用执行两次；把原调用移到 try/catch 外，保证只调用一次并原样抛错。
- `ctx.menu` 的早期 `channel.call` hook 仅以布尔判断已安装；`window.channel` 对象被整体替换后不会重新挂钩。现按 channel 对象 identity 重装并重置 menuclick bridge（v1 theme 同一对象包一层仍视为正常链，不重包）。
- `scripts/smoke.mjs` 的 RNP 检查大小写敏感（实际 slug `refinednowplayingnext`），导致 rnp 检查被跳过；改为大小写无关，使 hijack/body class 检查真正执行。

### Verification

- 1.1.34 回归：main **309 pass** / adapter **99 pass**；官方 3.1.44 smoke **17/17**；`compat:isolated` P0 10 插件实质 **10/10**（首轮 9/10 的 Furigana 为源索引临时缺失，单独复跑 PASS）。详见 ctx-menu-regression-2026-12-28.md。

## [1.1.33] - 2026-12-28

> v2 `ctx.menu` 收口：`onClick.info.appMode`（原 hotkey 更正）；early `channel.call` wrapper 修复与 v1 菜单主题（material-u-theme）顺序；md3e-glass 自绘接管；托盘/任务栏 appMode2 与 OO 0.22.4 真机验证；main 308 pass / adapter 99 pass；adapter 0.2.0-alpha.9 同轮发布。

### Fixed

- `ctx.menu` 收口：runtime 模块加载时提前安装 `channel.call` 透传 wrapper，让 v1 菜单主题 wrapper 在外、ctx.menu 修改后应用；实测 `material-u-theme-ncmv3` 1.0.8 下 iconColor 不再被主题覆盖（md3e-glass 自绘菜单仍由 theme 接管，ctx.menu 不参与，不双开）。
- `ctx.menu.onClick(info)` 的窗口参数名从 `hotkey` 更正为 `appMode`（实测歌曲=0、托盘=2）；托盘/任务栏菜单 (appMode2, kind tray) 的 hide/add/onClick 已实测。
- 文档记录 OO 0.22.4 的 MenuPanel 不消费 `image_color`：`iconColor`/`setIconColor` 只在官方客户端生效；OO 的 text/icon path/hide/add/onClick 生效。

## [1.1.32] - 2026-12-28

> v2 `ctx.menu`：payload-only 原生右键菜单改写（onOpen hide/update/add、iconColor/icon path、onClick；不自绘、不改原生菜单 CSS）；main 307 pass / adapter 99 pass；adapter 0.2.0-alpha.8 同轮发布。

### Added

- v2 `ctx.menu`：payload-only 改写 `winhelper.popupMenu`。`ctx.menu.onOpen(menu)` 可 hide / update / addAfter / addBefore / append / prepend，改 text、enabled、icon、iconColor（CSS 颜色 ↔ 客户端 `#AABBGGRR`）、hotkey；`add` 项支持 `onClick(info)`（追加 `pc-new` 的 `winhelper.onmenuclick` 监听，不覆盖页面 websdk 原菜单动作）；`ctx.menu.setIconColor(color)` 可统一所有图标着色。不渲染 HTML、不改变原生菜单 CSS；跳过 `push_*`；默认透传，无权限，v2 专属；main 307 pass / adapter 99 pass。

## [1.1.31] - 2026-12-28

> overlay 位置记忆显式 opt-in（`rememberPosition: true|key`，仅 x/y，`ctx.storage` 保存，越界经 host workArea 钳制）+ 外部 reload 冷启动清旧 helper owner/窗口；main 302 pass / adapter 97 pass；adapter 0.2.0-alpha.7 同轮发布。

### Added

- `ctx.host.overlay.showPage({ rememberPosition })` 显式 opt-in：true 按 page / 字符串自定义 key；仅记忆最后一次 setBounds/showPage 的 x/y（width/height 仍用请求值），恢复经 host workArea 钳制并回写纠正；不传则每次按请求位置显示且不读写 storage。overlay-board 示例两窗启用。

### Fixed

- 外部页面 reload（location.reload）绕过 host reload pre-release 清理导致旧 helper owner/窗口残留：页面冷启动在加载插件前立即发空 loaded 上报，host 立刻释放旧 owner/关闭旧窗口。

## [1.1.30] - 2026-12-28

> host lock 过渡收尾：旧版 per-root host.lock 检测（健康旧 host 复用 URL、不抢启动中 host）+ `npm run stop` 走 token 保护 `/api/host/shutdown` 优雅清理；main 301 pass / adapter 96 pass（adapter 0.2.0-alpha.6 不变）。

### Fixed

- 滚动升级：启动前扫描旧版 per-root `runtime/host.lock`（当前 root、同安装 app 目录、`%LOCALAPPDATA%\Programs\ExtraNCM\app\*`）；健康旧 host 直接复用 URL，正在启动的旧 host 不抢占（新→旧方向仍受旧代码限制）。
- `npm run stop` 改为优先 `POST /api/host/shutdown`（token）优雅退出并释放共享 host.lock/runtime.json；失败才回落 frameworks.ps1/taskkill，不再留 stale lock。

## [1.1.29] - 2026-12-28

> host 单例锁提升到共享用户数据目录：锁记录 runtimeFile/coreVersion，跨版本健康 host 复用，消除 app root 分家导致的双 host；main 300 pass / adapter 96 pass（adapter 0.2.0-alpha.6 不变）；1.1.28 发布后验收通过。

### Fixed

- host 单例锁从各版本 `runtime/host.lock` 提升到共享用户数据目录 `%LOCALAPPDATA%/ExtraNCM/host.lock`：锁记录带 `runtimeFile`/`coreVersion`，跨版本启动时用锁主 runtime.json 的健康检查与 URL 复用健康 host（不再按 app root 分家产生双 host）。
- 1.1.28 发布后验收：下载资产 sha256/size 与 SHA256SUMS/update.json 一致；远端 update.json==master（867 B / `87a5c068…`）；Setup VersionInfo=1.1.28；ZIP current.txt=1.1.28 / buildCommit=97ff6e9 / 452 entries。

## [1.1.28] - 2026-12-28

> overlay hardening follow-up：dev/manual reload 前释放旧 helper owner，消除 200ms loaded 上报 race；helper WebView2 renderer-only 崩溃 → onError + onClosed(crashed) + owner release；live uninstall 实测；1.1.27 发布后资产验收。main 299 pass / adapter 96 pass（adapter 0.2.0-alpha.6 不变）。

### Fixed

- dev-change/manual page reload 前先释放旧 helper owner 并关闭 overlay/audioFft（`releaseHelperResourcesBeforeReload`），消除页面 loaded 上报 200ms 防抖导致的「新插件 onLoad 被旧 owner 拒绝」race。
- helper WebView2 renderer-only 崩溃（ProcessFailed after ready）：先发 overlay.error，再 `ClosePageWindow(windowId, "crashed")`，onClosed(crashed) 并按 remaining 释放 owner；与 OO Page.crash 行为对齐。
- 补测窗口开着时 live uninstall（deleted/runtimeCleanup/owner null）；post-1.1.27 发布后验收：下载资产 sha/size、远端 update.json、Setup VersionInfo、ZIP current.txt/buildCommit 全一致。

## [1.1.27] - 2026-12-28

> overlay-board 窗口拖动 + 圆角方残留修复；OO partial setBounds 150% 漂移修复；helper 退出释放 owner；4 窗上限/启用禁用/host stop/OO crash hardening；main 299 pass / adapter 96 pass；adapter 0.2.0-alpha.6 同轮发布。

### Added

- overlay-board 示例窗口拖动：控制条 summary / 关穿透后的歌词条按 pointer capture 发送 dragStart/drag/dragEnd，main 排队 setBounds（显式 DIP x/y/width/height）；官方客户端真实 OS 鼠标拖动双窗通过；OO 0.22.4 真实拖动通过。

### Fixed

- 官方客户端 helper overlay 圆角外半透明方残留：根因 overlay-board 圆角卡片外扩 `box-shadow` 被矩形窗口裁切；改 `inset` 高光（圆角 corner pixel 243→255）。
- helper 进程崩溃/被杀后 owner 不释放（overlay/FFT 会永久挡住其他插件）：helper manager 增加 `onExit`，main 清 owner 并停 FFT；实测强杀 → owners null。窗口开着时 `plugins/toggle` disable → reload 释放 owner，reenable 两窗重开。
- OO overlay partial `setBounds({x,y})` 在 150% 缩放下因 `win.getBounds()` 漂移而逐次放大窗口（420×92 → 494×156）；改用 `cur.bounds` 后稳定；regression test，adapter **96 pass**。
- hardening：官方客户端 4 窗上限 / 5th reject、host stop 清 helper、dev reload 释放 owner、OO `Page.crash` → onError + onClosed crashed 联动清理；见 overlay-hardening-2026-12-28.md。
- overlay-board 已同步 ExtraNCM-plugins examples（commit `99604d1`；Pages `52246745151` success；在线 examples.json 9 项，overlay-board 7516 B / sha256 `8ea88f08…`）。

## [1.1.26] - 2026-12-28

> overlay 多屏混合 DPI（helper per-monitor-v2 + DIP 布局；合成多屏测试 + 单屏 150% 实机）+ overlay-board 双窗口示例（官方客户端 UIA 真按钮 / OO DOM click）；adapter v2 兼容基线 1.1.21→1.1.25；main 299 pass / adapter 95 pass；adapter 0.2.0-alpha.5 同轮发布。

### Added

- overlay 多屏混合 DPI：helper 切 per-monitor-v2 DPI awareness，新增 `OverlayGeometry` 按目标显示器有效 DPI 做 DIP↔物理像素换算（主屏为根的常见相邻显示器布局，含 workArea 钳制与跨屏 setBounds）；`--dpi-selftest` 合成多屏用例 + 单屏 150% 实机（720×230 DIP→1080×345 物理）；见 overlay-mixed-dpi-2026-12-28.md。
- overlay-board 示例插件：`docs/plugin/examples/overlay-board`（歌词条 + 控制条双窗口；handle id、page↔host、onReady/onClosed、ctx.dispose；官方客户端 3.1.44 UIA 真按钮 + OO Electron DOM click 实测）；adapter `V2_EXTRA_BASELINE` 1.1.21→1.1.25（否则 engines >=1.1.25 的示例在 OO 被拒）；main **299 pass** / adapter **95 pass**。见 overlay-board-dogfood-2026-12-28.md。

## [1.1.25] - 2026-12-28

> overlay 生命周期事件（onReady / onClosed / onError、页面 close）+ 同 owner 最多 4 个 page overlay 窗口（id 隔离、最后一个窗口关闭才释放 owner）；OO 与 main helper 双端实机验证；main 297 pass / adapter 95 pass；adapter 0.2.0-alpha.4 同轮发布。

### Added

- overlay 生命周期：`handle.onReady()` / `onClosed(reason)` / `onError()`，页面 `window.extrancmOverlay.close()`（onClosed reason=page），helper `overlay.ready/closed/error` 事件、owner 释放与 lifecycle 状态粘性缓存。见 overlay-lifecycle-2026-12-28.md。
- overlay 多窗口：同一 owner 最多 4 个 page 窗口，每次 `showPage` 返回带 `id` 的 handle；每窗口独立 message/lifecycle 路由与窗口方法；只关单个窗口时保留 owner，最后一个关闭才释放；`helperOwnership` 按 helper `remaining` 判断。见 overlay-multiwindow-2026-12-28.md。

## [1.1.24] - 2026-12-28

> 自定义 HTML overlay 页面：OO Electron + main helper WebView2 对齐（showPage/handle，透明/置顶/点透/DPI，onData 与 postMessage↔onMessage）；官方客户端 3.1.44 真机验证，跨宿主 720×230@1.5 几何一致。

### Added

- Open Orpheus adapter `0.2.0-alpha.3` WIP：`ctx.process.spawn` / `ctx.process.kill`（manifest 声明二进制、sha256/platform/path 校验、per-slug 生命周期）；OO Electron 自定义 overlay 页面窗口原型（showPage + handle）已跑通；adapter 90 pass。
- main helper 自定义 HTML overlay 页面：`ctx.host.overlay.showPage(options)` → handle（update/setBounds/setOpacity/setClickThrough/show/hide/close），`window.extrancmOverlay.onData` / `postMessage` ↔ `handle.onMessage` 共享页面契约，helper WebView2 透明/置顶/点透/DPI，page 路径校验与单 owner 清理；`overlayPage` capability；跨宿主视口/DPR 对齐（720×230@1.5 下 innerWidth/titleRect 一致）；main 292 pass；官方客户端 3.1.44.205670 真机通过 loader.evalPage → onMessage。见 helper-overlay-page-e2e-2026-12-28.md / overlay-official-client-e2e-2026-12-28.md。

## [1.1.23] - 2026-12-27

> Open Orpheus v2 管理接入补完：ctx.assets.url、config.page 与 pluginAssets；theme 冲突按启用顺序停旧启新；清理插件特判并改 URL 驱动 coverCors；修复 secret 列表 502 噪音。

### Fixed

- Open Orpheus v2 管理器只对声明 `secrets` 权限的插件调用 `list-plugin-secrets`，消除未声明权限插件的 502 控制台错误。

### Changed

- Open Orpheus v1/v2 主题槽位冲突改为「停用旧插件、启用新插件」：显式启用记录顺序，最近启用者获胜；无记录时按 name/slug 字典序兜底；落选的 v2 theme 持久 disabled 并写 `conflictWinner`。overview 的 `injection.disabled` 也纳入 v2 `state:'disabled'` 的插件。

### Added

- Open Orpheus v2 `ctx.assets.url`：adapter 以 capability loopback URL 提供插件包内只读资源；OO overview 透传 `pluginAssets` capability（adapter 80 pass，见 adapter 仓 `docs/v2-assets-evidence.md`）。
- Open Orpheus v2 `config.page`：OO v2 results/快照透传 `configPageUrl`；管理器 OO 模式用 capability iframe 加载自定义配置页，init/ready/save → OO config + `onConfigChange`；实机 UI E2E 通过（adapter 80 pass，见 adapter 仓 `docs/v2-config-page-evidence.md`）。

### Tests

- `npm test` 286 pass；adapter 80 pass。assets / config.page / theme 冲突 / URL 驱动 coverCors 实机验证；

## [1.1.22] - 2026-12-27

> Open Orpheus 管理模式开始接入 v2：管理器读取适配器 alpha-results-v2 的 v2 行与 slot/permission 元数据，允许本地校验安装 manifest_version:2 的 .plugin，并接入 v2 config.schema 表单保存/热更新；v1/v2 主题冲突按 v2 优先落地（自动停用已加载 v1 theme）；权限 host 服务 `files` / `net.fetch` / `local.net` / `secrets` 与 secret 字段已接（其余权限仍拒绝）；`ctx.pages` / `ctx.layers` 已接。

### Added

- Open Orpheus 管理概览合并 `alpha-results-v2.json`：`injection.loaded` / `pluginCount` / `loadOrder` / runtime errors 合并 v1 与 v2；插件行带 `apiVersion:2`、`manifestVersion:2`、`slots`、`permissions`、`author`、`description`（v1 行形状不变）。
- `buildOpenOrpheusManagerSnapshot` 对 v2 行透传 apiVersion/manifestVersion/slots/permissions，不再硬编码 v1；现有 OO 管理页可以直接列出 v2 插件。
- OO 本地插件 `inspect-local-binary` / 安装路径接受通过 `validateV2Manifest` 的 `manifest_version:2` 包，返回 v2 的 type/slots/permissions；v1 安装行为不变。
- Open Orpheus v2 `config.schema`：快照带 `configSchema`/`config`，UI 仅对 OO v2 放开保存；`/api/plugin-config` 在 OO 模式按 v2 slug 走 `set-plugin-config` → 控制通道 `/v1/actions/plugin-config` → adapter `state.setConfig` 触发 `onConfigChange`，并写 results/app config。菜单展示「保存配置」按钮路径可用。
- Open Orpheus v1/v2 主题冲突：v2 theme 加载前自动停用已加载的 v1 `type:theme`（v1 `compat.disablePlugin`，持久 disabled），v2 results 报 `themesDisabled`；overview 过滤 loaded/loadOrder 并标记 v1 为 disabled。v2 主题卸载后不会自动恢复 v1 主题。
- Open Orpheus v2 `ctx.layers` / `ctx.pages`：移植 main layers/pages；OO DOM id 与 `page:vinylPage` store 兼容；实机 current/region/watchRegion/layers mount/pages content mount/player-content 隔离通过。详见 adapter `v2-pages-layers-evidence.md`。
- Open Orpheus v2 权限 host 服务：adapter 以 per-load capability ticket 校验 `files` → `ctx.fs`（slug 隔离 plugin-data）、`net.fetch` → `ctx.http.fetch`、`local.net` → `ctx.local.fetch`、`secrets` → `ctx.secrets`；其余权限仍 blocked。manager 增加 secret 字段的 list/set/remove actions（`list-plugin-secrets` / `set-plugin-secret` / `remove-plugin-secret`）与 OO v2 表单分流，不再把 secret 写进 main `/api/secrets`。v2 uninstall keepData:false 清 plugin-data 与 secrets 命名空间。

### Tests

- `npm test` 285 pass；adapter 72 pass。完成管理器 UI 点击 E2E（安装 modal→v2 row→secret schema 保存→toggle→详情→卸载），见 open-orpheus-v2-ui-e2e-2026-12-27.md。新增 v2 本地 inspect/install、`alpha-results-v2` 合并/快照、OO v2 config 保存接线、theme conflict 与 secret action 断言；另完成 manager-host HTTP E2E（安装→v2 row→config save→toggle→uninstall）、权限 host services + secret field live E2E。

## [1.1.21] - 2026-12-27

> 安装器/便携版首次启动可选宿主（官方客户端 / Open Orpheus）；Open Orpheus 模式不创建“网易云音乐（ExtraNCM）”入口；设置页新增“重新创建快捷方式”。

### Added

- Inno Setup 新增「选择宿主」向导页（官方客户端 / Open Orpheus）：默认读取上次的 `app.managerHostMode`，仍可改选；可用 `/HOSTMODE=open-orpheus|extrancm` 覆盖。Open Orpheus 模式跳过网易云客户端路径页，不创建「网易云音乐（ExtraNCM）」开始菜单/桌面入口并清理旧入口；官方客户端模式保持原入口与 `--takeover-shortcuts`。
- 未检测到所选宿主时仅信息提示，不再硬阻断：官方客户端路径为空/无效时可直接继续并清空路径，管理器启动会再走“配置网易云音乐位置”向导；选择 Open Orpheus 而未检测到其安装时同样只提示。
- 便携版首次启动（`app.managerHostMode` 缺失）弹出宿主选择对话框；无宿主安装时提示可继续，选择写入 config。Open Orpheus 模式下双击 `ExtraNCM.exe` 只打开管理器，不再错误启动官方客户端。
- 管理器「设置 → 快捷方式 → 重新创建快捷方式」：按当前管理模式重建开始菜单/桌面快捷方式（OO 模式只建管理器入口、并清理旧网易云入口）；新增 token 保护接口 `POST /api/shortcuts/recreate`。
- 启动器新增 CLI：`--set-host-mode <extrancm|open-orpheus>`、`--recreate-shortcuts`。

### Changed

- 官方客户端路径向导文案更新：不再只写“首次使用便携版”，并明确未安装可稍后再配置。
- 安装器开始菜单「网易云音乐（ExtraNCM）」与 `ncmicon` 任务只在官方客户端模式创建；OO 模式卸载/重建也清理对应旧入口。

### Fixed

- 修复 Open Orpheus 诊断页重复显示同一可用性警告：外层全局警告已负责展示，移除诊断页内重复的两条 Alert；诊断「运行时」新增「不可用原因」数据行（如 `adapter-not-installed`）保留内部原因。

### Tests

- `npm test` 281 pass（新增 `test/installer-host-mode.test.mjs` 4 条静态契约）；`npm run check` / `check:links` / `build` / `build:portable` / `build:installer` 通过；`/HOSTMODE=open-orpheus` 静默安装验证 AppID 模式、快捷方式省略与旧入口清理，`/HOSTMODE=extrancm` 恢复官方入口；`/api/shortcuts/recreate` 在 OO / 官方模式与启动器 CLI 均实机通过。

## [1.1.20] - 2026-12-26

> 插件可读取只读环境快照：v2 ctx.env / v1 betterncm.env，包含 framework / host 与版本；官方客户端与 Open Orpheus 兼容层均可判断。

### Added

- 插件环境探测：v2 `ctx.env` / v1 `betterncm.env` 提供同一形状的只读快照：`framework`（`'extrancm'`）、`frameworkVersion`、`host`（`'ncm' | 'open-orpheus' | 'unknown'`）、`hostVersion`、可选 `adapterVersion`；对象 `Object.freeze`。官方客户端为 `host:'ncm' / hostVersion:客户端版本`；Open Orpheus 兼容层为 `host:'open-orpheus' / hostVersion:Open Orpheus 版本`，`frameworkVersion` 与 `adapterVersion` 为该适配层版本。用于宿主差异分支，不替代能力 feature-detect。
- 类型声明新增 `ExtraNCMPluginEnv`（`ctx.env`、`betterncm.env`），并同步脚手架 types 副本与 v2 规范 / API reference / API coverage / stability 文档。

### Tests

- `npm test` 276 pass（新增 `test/plugin-env.test.mjs` 3 条：官方/OO 快照、未知 host 与缺失版本、v1/v2 接线与类型）；`npm run build` / `check` / `check:links` 通过。

## [1.1.19] - 2026-12-25

> 修复 Windows 休眠/唤醒后 boot-mask 将睡眠墙钟误判为页面 15s 未渲染、触发自动重启客户端的问题；增加 30s 唤醒恢复宽限与 45s 失联 watchdog。

### Fixed

- 修复 Windows 休眠/唤醒后页面 watchdog 把睡眠墙钟误判为 15 秒未渲染、触发 `recoverRuntime` 自动重启网易云的问题：boot-mask 检测 >30s 墙钟跳变后重置 15s 宽限并清除 recover 标记；host 在 >90s 休眠 gap 后 30s 内拒绝自动重启，并在 45s 后仍未 attached 时自动以注入模式重启一次（恢复 12:22 后 CDP 目标卡死的失联）。详见 sleep-resume-incident-2026-12-25.md。

### Tests

- `npm test` 273 pass（新增 `test/sleep-resume-recovery.test.mjs` 3 条：sleep gap helper、30s resume grace、45s attach watchdog 接线）；`npm run build` / `check` / `check:links` 通过；页面侧 CDP 35s freeze/thaw 模拟后无「页面长时间未渲染」/自动重启，attached=true、3 插件 loaded（该模拟会留 `visibilityState=hidden` 白屏，已 `client/start` 恢复；host 侧 grace/watchdog 仅单测/source 断言）。

## [1.1.18] - 2026-12-25

> v2 config.schema 支持 visibleWhen 条件显隐与可折叠分组；schema-showcase 1.2.0 新增示例；隐藏字段不参与校验但保留值，组内出错自动展开定位。

### Added

- v2 `config.schema` 新增 `visibleWhen` 条件显隐：`{ field, equals }`（另支持 `notEquals` / `in` / `truthy`）；基于同 schema 字段当前值和默认值判断，隐藏字段跳过 required 等校验，但值保留并随保存写入。
- v2 `config.schema` 新增可折叠分组：`config.schema.groups.<组名> = { collapsible: true, defaultOpen: false, description? }`；默认展开，`defaultOpen:false` 时收起，点组标题展开/收起；组内字段校验失败保存时会自动展开并定位。
- `schema-showcase` 1.2.0（`engines.extrancm >=1.1.18`）加入 `visibleWhen` 示例（显示补充说明 / 补充说明）与默认收起的「高级设置」分组（notes / apiToken / advanced）；主 JS 在 `showExtraDetail` 开启时展示补充文案。

### Tests

- `npm test` 270 pass（新增 `test/config-schema-conditional.test.mjs` 2 条）；`check` / `check:links` / `build:ui` / `build:examples` 通过；source host + schema-showcase 1.2.0 browser smoke：默认不渲染 `extraDetail`、打开「显示补充说明」后出现并可切回隐藏；「高级设置」默认 `open=false`，点击后展开 notes/apiToken/advanced；切回后 dirty 回到 false；详见 config-schema-conditional-evidence-2026-12-25.md。
- schema-showcase 1.2.0 已同步 ExtraNCM-plugins（commit `da12226`；Pages run `51702902360` success；在线 2,947 B / sha256 `317b6be5…`）。

## [1.1.17] - 2026-12-25

> 「兼容层」管理页（原 Orpheus 页）状态与操作层级优化，页名移到「诊断」前并去掉重复徽章；关于页软件更新自动检查、可折叠更新说明、统一行式信息表及版本标签；修复预发布版本排序与 GitHub API 403 限流缓存。

### Changed

- 优化「兼容层」管理页（原 Orpheus 页）信息层级：顶部显示用户态状态（未安装 / 已安装未连接 / 已连接等待注入 / 运行中 / 版本不匹配 / 等待生效）与下一步说明；按状态提供「安装最新版本 / 更新到 vX」主按钮；进入页面自动检查兼容层更新（10 分钟窗口 + 宿主缓存），并把「最新版本 / 已是最新 / 有可用更新」放在同一行；ID / 控制通道 / 路径折叠到「详细状态与目录」；卸载单独分隔并说明保留 v1 插件文件。

- 「兼容层」页命名与导航：侧栏和页标题 `Orpheus` 改为「兼容层」并移到「诊断」之前；去掉状态标题前重复的「已安装，未连接」等徽章，直接用状态标题作主标题。
- 关于页「软件更新」改自动检查：进入页面最多每 10 分钟自动 `GET /api/update/check`（宿主自带 5 分钟缓存），显示「当前已是最新版本 / 发现新版本 vX」和 当前版本 · 最新版本 · 通道 · 检查时间；该标题不再加粗，更新说明改为可折叠 `<details>`（默认收起，且只要最新 release 带 notes 就显示，当前已是最新时也能展开）；有更新时「检查更新」降为普通按钮，下载/安装仍是主动作；手动点「检查更新」带 `?refresh=1`，顶栏「刷新」也顺带重新检查。

- 关于页 ExtraNCM 信息表改为与诊断 / 兼容层一致的 `ncm-row` 样式（无外框、156px 标签列），不再使用 detail-grid 表格外观。

- 关于页信息表的 `Node.js` / `WebView2` 标签在改用 156px 标签列后补上「版本」：`Node.js 版本`、`WebView2 版本`。

### Fixed

- 修复自动检查更新触发 GitHub API 403：此前每次进入 Orpheus 页都会无缓存请求 GitHub Releases API，未登录每小时仅 60 次，反复进入会耗尽额度。现在宿主 `adapter/latest` 成功结果缓存 10 分钟、失败退避 60 秒并保留上次成功结果；UI 自动检查也限制为 10 分钟一次，只有手动「检查更新」带 `refresh=1` 强制请求；403 显示明确限流说明并提示「从本地 ZIP 安装…」可用。
- 修复 Open Orpheus 兼容层预发布版本排序：`src/shared/semver.mjs` 的 prerelease 段按 semver 数字标识符比较（`alpha.15 > alpha.9`），修复更新检查把已安装 `0.1.0-alpha.15` 误判为可更新到旧版 `0.1.0-alpha.9`；Orpheus 页「已是最新」判断改用同一共享比较器。

### Tests

- `npm test` 268 pass（新增 orpheus-status 状态映射 2 条、adapter 预发布排序与 latest 缓存/403 回归 2 条、about-update 自动检查 UI 守卫 1 条）；`check` / `check:links` / `build:ui` 通过；source host + 真实 OO overview browser smoke：latest 现为 `0.1.0-alpha.15`，页面显示「已安装，未连接」「已是最新」，无错误更新按钮，进入页自动 latest 请求 1 次、详细状态可展开；截图见 `docs/assets/screenshots/orpheus-ux-before-2026-12-24.png` / `orpheus-ux-after-2026-12-24.png`，详见 orpheus-manager-ux-evidence-2026-12-24.md。

## [1.1.16] - 2026-12-23

> v2 config.schema 新增 format: "font" 字体选择器（可搜索/预览系统字体，也支持手动输入 font-family）；schema-showcase 1.1.0 新增「徽标字体」字体示例并要求 ExtraNCM ≥1.1.16。

### Added

- v2 `config.schema` 新增 `format: "font"`：string 字段使用可搜索的系统字体选择器（复用 `FontFamilySelect` + `GET /api/app/fonts`），下拉项按各自字体预览，也可手动输入 CSS font-family；值仍为普通字符串，留空表示默认字体，`required` / allowClear 正常工作。
- `schema-showcase` 示例升级为 1.1.0（`engines.extrancm >=1.1.16`）：新增 `fontFamily`（`format: "font"`，默认「微软雅黑」），徽标应用所选字体；同步示例 README 与示例守卫；已同步 ExtraNCM-plugins（commit `f2dba17`，Pages run `51325565772` success，在线 `schema-showcase` 1.1.0 / 2,658 B / sha256 `b401da60…`）。

### Tests

- `npm test` 263 pass（新增 `format: "font"` 字段类型 / 校验 / 渲染接线断言）；`check` / `check:links` / `build:ui` 通过；`npm run build:examples` 8 包（`schema-showcase-1.1.0.plugin` 2,658 B）。隔离 source host + 官方客户端真实加载 `schema-showcase`：徽标字体「微软雅黑」→ 搜索选「宋体」→ 保存 host 落盘 `fontFamily="宋体"`，CDP 读回徽标 `fontFamily` 已应用，dirty 清空；详见 config-schema-ux-evidence.md。

## [1.1.15] - 2026-12-23

> 启动遮罩体验升级：未保存改动提示与三选一离页确认、背景图/进度圈文件选择、系统字体预览选择；同时修复 helper 文件框永久置顶，管理器禁止缩放并在关于页显示 WebView2 版本，修正安全模式按钮间距。

### Added

- 关于页新增「WebView2」行（列宽不足时「版本」会换行，直接用产品名）：ManagerHost 通过 `CoreWebView2.Environment.BrowserVersionString` 读取运行时版本并随管理器 URL 的 `wv2` 参数传给页面（host → 管理器每次导航均保留），不依赖 UA 猜测。
- 启动遮罩设置：背景图片与动图（进度圈）输入框旁新增「选择文件…」按钮，经 `POST /api/app/pick-bootmask-image` 调 helper 原生文件选择框（png / jpg / jpeg / webp / gif / bmp / apng，≤8 MB），回填本地绝对路径。
- 启动遮罩文本字体改为可搜索的系统字体选择框：`GET /api/app/fonts` 从 Windows InstalledFontCollection 枚举并缓存字体家族；选项按各自字体样式预览并保留手动输入；可复用 `FontFamilySelect` 组件预留给后续 v2 `config.schema`。

### Changed

- WebView2 管理器禁止用户缩放：关闭 `IsZoomControlEnabled`（Ctrl+滚轮 / Ctrl+±）与 `IsPinchZoomEnabled`（触控板双指 / 触屏 pinch），初始化时将 `ZoomFactor` 归位 1.0。
- 启动遮罩设置复用配置页的 dirty 三选一离页守卫：初次打开记录基线，改动后显示「有未保存的更改」并启用保存，未改动时保存禁用；点侧栏 / ← 返回会弹「留在此页 / 放弃并离开 / 保存并离开」，放弃会丢弃草稿，保存成功才离开。
- 精简启动遮罩设置文案：概述改为“对客户端启动 / 重载时显示的遮罩进行自定义；官方客户端与 Open Orpheus 共用此设置。”，去掉重复的共用提示，把开关/位置/背景可用性说明缩短；底部说明校正为包含系统字体选择与「选择文件…」的当前行为；删除预览下方的「模拟预览（缩小版）/ 已关闭…」状态文案。

### Fixed

- 修复插件页头部「安全模式」标签 / 开关 / 「以注入模式重启」按钮挤在一起：去掉 Space 中的 Fragment，三项作为直接子项各获得标准间距。
- 修复 helper 文件选择框打开后长期 TOPMOST：首次出现时临时置顶并聚焦，对话框成为前台（或最多约 1.2s）后清除对话框与 owner 的 topmost，恢复普通 z-order，右键菜单可正常显示。

### Tests

- `npm test` 262 pass（新增 boot-mask dirty guard / picker / font-family / helper 文件框 topmost / 管理器右键菜单与缩放守卫 / WebView2 版本透传 / 头部安全模式间距断言）；`npm run build:ui` 通过；隔离 source manager UI 冒烟通过（见 boot-mask-settings-evidence.md 第六、七轮）。

## [1.1.14] - 2026-12-23

> 修复 3.1.44 播客/语音播放页：player-content 隔离覆盖 voiceplay / userfm 容器，解决与原生播客详情的叠层；getPlayingSong 从 curVoice 回填封面与主播元数据；另新增 v2 config.schema 全控件示例 schema-showcase。

### Added

- 正式 v2 `config.schema` 全控件示例 [`docs/plugin/examples/schema-showcase`](docs/plugin/examples/schema-showcase)：`notice` / `required` / `date` / `file` / `slider` / `textarea` / `secret`，以及 dirty 与三选一离页确认；要求 ExtraNCM ≥ 1.1.13，权限 `files`（pick-file）与 `secrets`；已同步 ExtraNCM-plugins `3e93a6f`（Pages run `51232240013`，`examples.json` 共 8 项）。

### Fixed

- 修复 3.1.44 播客/语音播放页 player-content 隔离遗漏：player-content 现在同时隐藏 `#vinyl-page-container` 内的 `page_pc_songplay` / `page_pc_voiceplay` / `page_pc_userfm_songplay`，并逐元素恢复 visibility / aria-hidden / inert；修复 player-takeover 与原生播客详情叠层。
- 修复播客/语音 `getPlayingSong()` 元数据：从 `curVoice.coverUrl` / `resourceCoverUrl` 回填 `data.picUrl`，`data.album.name` 取 `curVoice.audio.name`，`artists` 回退 `creator.nickname`；修复 player-takeover 封面 ♪ 占位。

### Tests

- `npm test` 255 pass（新增 schema-showcase 守卫与 playing-song 归一化测试）；`npm run build:examples` 产出 8 个示例包；用户实机安装 `schema-showcase` 已测试并保存，dirty 时导航拦截正常。
- 3.1.44 真机播客：叠层修复后 `page_pc_voiceplay` 隐藏/退出恢复，`data.picUrl` 回填后封面自然宽 1080、主播正常；漫游正常；一起听因无房间/双端环境未能测试（未覆盖）。

## [1.1.13] - 2026-12-22

> 管理器 v2 `config.schema` 表单 UX：description 行内展示、字段级校验与错误定位、dirty 状态和三选一离页确认；新增 `date` / `file` / `slider` / `textarea` / `notice` 控件与 allowClear；官方客户端隔离真机验收通过。

### Added

- 管理器 v2 `config.schema` 表单 UX：`description` 行内展示；字段级校验（`required`、数值范围、`pattern`、`color`、`date`、`enum`）与错误定位；dirty 状态、放弃更改、无变更时禁用保存；离开前「留在此页 / 放弃并离开 / 保存并离开」三选一。
- 新增 schema 控件：`format:"date"` 日期选择器、`format:"file"` 文件选择器（走 `/api/plugin-data/pick-file`，需 files 权限）、`format:"slider"` 滑块 + 数字输入、`format:"textarea"`、`format:"notice"` 只读提示（不写入配置）；文本 / 密码 / 颜色文本 / 文件路径 / 日期 / 下拉启用 allowClear。

### Tests

- `npm test` 252 pass（新增 `test/config-schema-ux.test.mjs`）；`npm run build:ui` / `check` / `check:links` 通过。
- OO 不支持 v2：使用本地 mock host + 真实构建 UI 的浏览器 smoke 覆盖 12 字段表单、字段错误阻断、三种离页选择、保存/放弃、文件选择、allowClear 与 secret 保存；见 config-schema-ux-evidence.md。
- 官方客户端 3.1.44.205670 隔离真机验收通过：临时 LOCALAPPDATA + v2 `schema-lab` 测试插件；required 阻断、三选一保存并离开、DatePicker 选日、secret、onConfigChange DOM 均验证，恢复正常 host 后原 2 插件重新 loaded。见 config-schema-ux-evidence.md。

## [1.1.12] - 2026-12-22

> 管理器 WebView2 右键菜单定制：空白位置 / 普通页面不再弹浏览器菜单；输入框只保留文本编辑项（撤消 / 恢复 / 剪切 / 复制 / 粘贴 / 粘贴为纯文本 / 全选），不再出现表情符号、导入密码、书写方向、更多工具等浏览器功能。

### Changed

- 管理器 WebView2 右键菜单定制：空白位置 / 普通页面不再弹浏览器菜单（返回、前进、刷新、另存为、打印、更多工具）；输入框只保留撤消、恢复、剪切、复制、粘贴、粘贴为纯文本、全选（按 WebView2 `ShortcutKeyDescription` 白名单筛选，不按本地化 Label）。粘贴仍可用。

### Tests

- `npm test` 248 pass（新增 `test/manager-context-menu.test.mjs`）；`npm run build:manager-host` / `check` 通过；本机 ManagerHost 实机：UIA 聚焦搜索框后右键，筛选后菜单只剩文本编辑项；空白 Page 菜单 `Handled=true`。

## [1.1.11] - 2026-12-22

> 管理器新增启动遮罩外观设置：独立子页 + 实时预览，支持显示开关、背景 / 文字 / 转圈色、本地或 URL 背景图 / 动图、字体、加载动画、提示位置、缩放、背景模糊 / 压暗；同时恢复 WebView2 默认右键菜单（输入框可右键粘贴）并给遮罩输入框启用 allowClear。

### Added

- 管理器「设置 → 启动遮罩」子页：从设置卡片按钮进入，带模拟预览、显示开关、背景 / 文字 / 转圈颜色、背景图片 URL、字体与恢复默认；保存到 `app.bootMask`，下次启动 / 重载生效。官方客户端与 Open Orpheus 共用，默认配色不变（`#17181b` / `#cfd2d6` / `#1db954`）。
- 启动遮罩扩展：背景图 / 动图支持本地绝对路径（≤8MB，主进程转 data URL）、可选 GIF 替代转圈、进度圈（转圈 / 动图）显示开关（关闭时 n/N 文案仍显示）、提示位置居中 / 右下角；UI 通过 `/api/app/bootmask-image` 读取本地预览。
- 启动遮罩第三轮：进度圈开关文案改为「加载动画」；右下角模式改为同一行，文案在左、加载动画在最右并整体靠右下；新增 `scalePercent`（50–200%，默认 100）按百分比缩放加载动画与提示文字。
- 启动遮罩第四轮：右下角模式文本与加载动画改为垂直居中对齐（外包 content 行）；新增「背景模糊」（背景层 blur(14px)+scale(1.08)，不影响文字/动画）与「背景压暗」（35% 黑色覆盖层）开关。
- 启动遮罩第五轮：背景模糊 / 压暗仅在设置了背景图片时可启用；normalize 在无 backgroundImage 时强制归 false；UI 开关禁用，清空背景图时自动关闭；预览与 runtime 同步。
- 回归 / 易用性：启动遮罩设置中的颜色 hex、背景图、动图、字体输入框启用 Arco Input `allowClear` 的 × 清空按钮。
- 修复管理器所有输入框无法右键粘贴：ManagerHost 的 WebView2 `AreDefaultContextMenusEnabled` 之前被设为 `false`（全局关闭原生右键菜单）；现改为 `true`，恢复输入框的剪切 / 复制 / 粘贴 / 全选（DevTools 仍关闭）。

### Tests

- `npm test` 247 pass（新增 `test/boot-mask-settings.test.mjs`）；adapter 39 pass；`npm run build:ui` 通过；官方客户端与 OO 实机验证自定义配色 / data 图 / 字体、enabled=false 与恢复默认（见 boot-mask-settings-evidence.md）。

## [1.1.10] - 2026-12-22

> 修复 Open Orpheus 管理器体验：客户端未注入时配置页显示「请先打开客户端」空态；关闭客户端后不再残留「已加载」；OO 模式停止重复 4 秒快照轮询；插件开关立即反馈并跨 reload 保持；未运行 OO 的 503 给出明确提示。

### Fixed

- Open Orpheus 模式插件开关不再等 snapshot 才变：`set-plugin-enabled` 成功返回后立即本地更新 `disabled` 状态（实测 96ms 内看到「已禁用 1」），并用 30 秒 pending 覆盖挡住 reload 期间到达的旧 snapshot，避免开关跳回去；快照确认 `disabled` 后移除 pending，超时兜底移除。实测连续 12 秒采样 disable 后保持 1、enable 后保持 0，均无回跳。未运行 OO 的 `HTTP 503` 改为明确提示「无法切换插件：Open Orpheus 未运行或尚未完成注入。请先启动 Open Orpheus 后再试。」
- 修复关闭客户端后插件仍显示「已加载」：宿主快照的 `plugins.runtime.loaded/statuses` 现在只在 `context.attached=true` 时输出，断线即返回空；`normalizeSnapshot()` 也对旧快照做同样防御，插件列表恢复「未加载」，重新 attach 后重新显示真实 loaded 状态。
- 管理器「配置」页在客户端未注入时不再挂载插件配置内容：`ctx.attached=false`（客户端未运行、未以调试端口附加，或 Open Orpheus 未完成注入）时，隐藏配置列表 / schema 表单 / config.page iframe / 旧版配置入口，显示「请先打开客户端」提示与重启按钮；客户端注入后配置页自动恢复。避免客户端未运行时显示占位配置页或「打开应用旧配置窗口」必败。

### Changed

- Open Orpheus 模式减少重复刷新：管理器 UI 通过 WebView2 `hostmode:<mode>` 消息通知 ManagerHost；OO 模式（`open-orpheus`）暂停 ManagerHost 自己的 4 秒 `/api/snapshot` 轮询，只保留 UI 的 5 秒 `/api/open-orpheus/snapshot` 轮询；切回官方模式立即恢复并清空 dedupe。自建测试服务器实测：`hostmode:open-orpheus` 后 4s/8s 没有 `/api/snapshot` 请求，10s 收到 `hostmode:extrancm` 后立即恢复并回到 4s 周期。

### Tests

- `test/ui-audit-fixes.test.mjs` 新增 config gate 断言；`test/manager-state-sync.test.mjs` 新增 detached snapshot runtime 清空断言；`npm test` 245 pass；`npm run build:ui` 通过；同源 UI 实测：未注入时无 iframe、显示 gate，客户端 attach 后配置列表恢复；关闭客户端后徽标从「已加载」变「未加载」，再 attach 恢复；`manager-state-sync` 补 `hostmode` 轮询暂停断言，`build:manager-host` 通过；`ui-audit-fixes` 补 OO toggle 乐观更新 / 503 提示断言，`manager-state-sync` 补 pending 覆盖（旧快照不翻回、确认清除、TTL）断言。

## [1.1.9] - 2026-12-22

> 修复 Open Orpheus 子页面 extra-target hijack 重载打断 pet-desktop 窗口的一次性 `modalReady`/runtime-input 握手，导致点击「唤醒」后出现「宠物渲染失败」；现对 `route=pet-desktop` 跳过 extra-target hijack，小欧窗口可正常渲染。该问题官方 ExtraNCM 1.1.8 同样复现。

### Fixed

- 子页面 extra-target hijack 不再 attach `route=pet-desktop` 宠物窗口：该窗口使用一次性的 `modalReady`/runtime-input 握手，hijack 后的 reload 会令它 `rendererFailed missing-input`（界面「宠物渲染失败」）。`isExtraTarget()` 现排除 pet-desktop；官方 1.1.8 同样复现该问题，修复后「小欧」窗口可正常渲染。其它 login / `/pub/*.html` subApp 不受影响。

### Tests / Docs

- `test/loader-targets.test.mjs` 新增 pet-desktop 排除断言；`npm test` 240 pass。
- 兼容记录补第 23–24 轮；adapter `0.1.0-alpha.13` 同步排除 pet-desktop。

## [1.1.8] - 2026-12-21

> Open Orpheus 管理器补齐插件 `incompatibleWith`（含旧 `incompatible` 别名）声明透传：详情「不兼容声明」行与本地安装冲突提示在 OO 模式下可显示；v1 仍不自动推断播放页冲突（与官方一致）。

### Fixed

- Open Orpheus 管理器补齐插件 `incompatibleWith`（含旧 `incompatible` 别名）声明透传：`readOpenOrpheusOverview()`、`buildOpenOrpheusManagerSnapshot()` 与本地安装 inspect 现在会保留该字段，官方同款「不兼容声明」行与安装冲突提示在 OO 模式下可显示；v1 仍不自动推断播放页冲突（与官方一致）。

### Tests / Docs

- `test/open-orpheus-host.test.mjs`：fixture 加 `incompatibleWith` + 旧 `incompatible` 合并去重断言（overview / snapshot / local inspect）；`npm test` 239 pass。
- 兼容记录补第 18 轮；`COMPATIBILITY.md`、`docs/STATUS.md` 更新。

## [1.1.7] - 2026-12-21

> Open Orpheus 模式新增 hijack 插件重启提示（含 `hijacks.selected` / `hijackRestartRequired` 快照），并修复 pending 清空后残留的空重启提示弹窗。

### Added

- Open Orpheus 模式下，若已加载插件声明了 hijack 规则但本轮注入没有选中它的规则，管理器快照给插件加 `hijackRestartRequired` 并给出 `hijacks.selected`；UI 顶部警告条与插件详情提示「需要重启 Open Orpheus 以应用 Hijack」，弹窗列插件名，可「稍后」或复用现有重启确认/重启客户端流程。

### Fixed

- Hijack 重启提示在 pending 清空（例如 reload 后规则已选中）后仍残留原来的 Modal，插件名为空：`hijackRestartPromptOpen` 现随 `hijackRestartKey` 清空而复位，Modal 还要求 `hijackRestartPending.length > 0` 才显示。

### Tests / Docs

- `test/open-orpheus-host.test.mjs`、`test/ui-audit-fixes.test.mjs` 补 selected/restartRequired 与弹窗可见性断言；`npm test` 239 pass。
- 兼容记录补第 13–15 轮（hijack 重启提示真机 smoke、空弹窗修复、BGEnhanced/daily-recommend-history-30/AppleNowPlaying 隔离测试）；adapter 待发 `0.1.0-alpha.10`。

## [1.1.6] - 2026-12-20

> 修复 Open Orpheus 模式插件详情把已应用的 hijack 误报为「未应用」：OO manager snapshot 现映射 adapter hijackRuleStats 的 applied 列表和 manifest 的 hijackCount / hijackRanges。

### Fixed

- Open Orpheus 模式插件详情 `Hijack` 行误报「未应用」：`buildOpenOrpheusManagerSnapshot()` 原先把 `hijacks` 写死为 `{applied:[],errors:[]}`、每个插件写死 `hijackCount:0`，没有读 adapter `alpha-results.json` 的 `hijackRuleStats`，也没有从 manifest 提取 hijack 声明。现 `readOpenOrpheusOverview()` 增加 `hijack {rulesSelected, applied, errors}`，snapshot 仅在 attached 时映射 `hijacks.applied`；插件行映射 manifest 的 `hijackCount` / `hijackRanges`。以 RefinedNowPlayingNext 3.0.2 实测：adapter `hijackRuleApplied=1`、`hijackRuleStats["RefinedNowPlayingNext::redux-dispatch-hook"].applied=1`，修后 snapshot `hijacks.applied=["RefinedNowPlayingNext::redux-dispatch-hook"]`、`hijackCount=2`、`hijackRanges=[">= 2.10.4",">= 3.1.11"]` → 详情恢复显示 applied key 与「声明 Hijack」行，不再误报。

### Tests / Docs

- 扩 `test/open-orpheus-host.test.mjs` fixture：manifest hijacks、`hijackRuleStats`、snapshot applied/hijackCount/hijackRanges 断言；主仓 `npm test` 238 pass / 0 fail。
- 详见 Open Orpheus 兼容记录第 7 轮（docs/compatibility/open-orpheus-alpha-9.md）；adapter 已发 `v0.1.0-alpha.9`。

## [1.1.5] - 2026-12-20

> 统一官方客户端与 Open Orpheus 的插件卸载（await onUninstall、keepData、依赖保护、残留审计）；OO 配置页改为官方同款单插件 onConfig 页并新增默认关闭的「插件」排障面板；补齐 OO 窗口置顶、关闭 OO 时准确提示与设置文案。

### Added

- Open Orpheus 客户端内 UI 收口：删除 BNM 悬浮入口与「BetterNCM 兼容层」插件列表 Modal（不再有插件列表/数量/启停/重载/状态栏）；OO config host 改为照官方 `config-page.js` 的单插件页（640px、`<插件名> · 设置`、prefers-color-scheme + ncm-light-theme、×/Esc、onConfig DOM 原样、空态）。`app.showClientPanel` 对 OO 也开放且默认关闭：manager-link 加 `clientPanel`，OO bootstrap 安装官方同款「插件」排障面板（客户端版本/注入状态/运行时版本/本地服务/插件目录/已加载/插件状态 + 刷新/管理器窗口/重载页面），不启用时不创建 DOM；设置页去掉“仅官方客户端适用”。
- 为 Open Orpheus 原生配置页「打开管理器」补管理器侧支持：管理器在兼容层插件安装/更新及每次启动时写 `manager-link.json` 到兼容层插件目录（managerRoot / runtimeFile / managerHostExe / nodeExe / mainEntry / managerVersion），重装兼容层插件时保留该文件。配套 adapter alpha.7 的配置页优先读取它并调用 `/api/manager/open`；检测不到时提示管理器可能尚未安装。新增 manager-link 写/保留测试、config-theme 回归测试与 OO 卸载清理测试，当前全量 `npm test` 238 pass。
- Open Orpheus 模式插件卸载清理：管理器在删除 `.plugin` 前调用 adapter `/v1/actions/uninstall-plugin`（新 `pluginUninstall` capability）：依次执行插件 `onUninstall` hooks、`unloadPlugin`、从 `bnm-compat.disabledPlugins.v1` 移除该 slug，并清 `config.betterncm.<slug>` / `storage.betterncm.<slug>`；随后删除/备份 `.plugin` 并清 `extrancm-openorheus/unpacked/<NN>-<slug>`。控制通道不可用时仍继续卸载并返回 `cleanup.error`；插件自写的其他文件/键由 `onUninstall` 负责。UI 文案与 toast 已同步。
- 统一官方版 / Open Orpheus 的插件卸载体验：两模式共用同一个「卸载插件？」Modal 和「保留配置和插件数据（重装后恢复）」Checkbox，官方市场不再使用独立 Modal；OO 新增 `keepData`（true 时跳过 onUninstall/storage 清理并保留配置数据）、按插件 localStorage baseline 的残留审计与共用残留 Modal（`pluginStorageCleanup` capability + `/v1/actions/cleanup-storage-keys`）、OO 依赖保护（按 manifest `requirements` 拒绝卸载）。官方 `onUninstall` 改为通过提取的 `src/host/uninstall-page.mjs` 以 async IIFE await（原为 fire-and-forget），清理改为先依赖预检→hooks→宿主数据→文件删除；两模式结果统一补 `fileAction/dataCleaned/runtimeCleanup/storageResidue/cleanup`。live 验证 OO baseline/residue/keepData 与官方 async hook + residue 清理。

### Fixed

- Open Orpheus 已关闭时的「重启客户端」误报：此前因为 `controlAvailable=false` 导致 `capabilities.restart` 为 false，误提示「当前兼容层插件不支持重启（需要 alpha.6 或更新）」。现在先检查 `ctx.openOrpheus.available / controlAvailable / controlReason`：`no-control-file` 提示「Open Orpheus 未运行，或兼容层插件已停用/尚未完成注入；请先启动 Open Orpheus 后重试」，其它控制不可用提示控制通道原因；只有控制在线且 `restart !== true` 才提示兼容层版本旧。顶部黄色 Alert 同步区分 OO 未运行与控制通道不可用。
- Open Orpheus 打开 onConfig 配置页时适配官方客户端的窗口置顶/聚焦逻辑：管理器 UI 发送 `focus-client:open-orpheus`（0/600ms 两次）→ ManagerHost `FocusClientWindow` 选 `open-orpheus` 的 `Chrome_WidgetWin_1` 窗口并走 `ForceForeground`（已前台短路，仅最小化恢复，失败才临时 topmost）；host 的 `focusClientWindow` 也按 hostMode 用 `focus-client.ps1 -ProcessName open-orpheus`。官方客户端行为不变。
- 官方客户端模式：客户端由另一个实例/旧版本以随机 `--remote-debugging-port` 启动时，未注入轮询只探测旧端口与 9223，界面会显示「客户端正在运行，但没有以调试端口启动」而实际已被旧 host 注入。现在 `!attached` 时每 10 秒限频 `findClientDebugPort()`，发现实际端口后重新挂载；实测外部以 59641 端口启动 → ~4 秒 `attached=true`、loaded 3/3。
- 官方客户端模式的旧版 onConfig 配置页：面板主题改跟 `prefers-color-scheme`（与插件 CSS 的 `@media` 同源），并为 host/panel 设置匹配的 `color-scheme`。修复系统深色偏好 + 客户端浅色主题时 AppleNowPlaying 设置页的标题/分组标题为浅色字、面板却是浅色底（`rgb(232,239,247)` on `rgb(247,249,252)`）几乎看不清；实机面板变为 `rgb(27,28,33)`，标题对比度恢复。


### Tests / Docs

- 主仓 `npm test` 238 pass / 0 fail；`npm run check`、`npm run check:links`、`npm run build:examples` 通过；adapter `npm test` 13 pass。
- 适配器 `v0.1.0-alpha.7` 已发布；详见 docs/framework/open-orpheus-host.md。

## [1.1.4] - 2026-12-19

> 新增 Open Orpheus 管理模式（设置页在「官方客户端 / Open Orpheus」间切换，复用插件、配置、市场、诊断页）；新增 Orpheus 页管理兼容层插件安装/更新/卸载；支持 OO v1 插件本地安装卸载、市场安装、旧版配置占位、重启客户端与停用后状态刷新；统一两模式术语与诊断排版。

### Added

- 主管理器新增 Open Orpheus 管理模式：设置页全局切换「官方客户端 / Open Orpheus」（`app.managerHostMode` 仍为 `extrancm` / `open-orpheus`），OO 复用原插件、配置、市场、诊断、设置页面（`GET /api/open-orpheus/snapshot`、`POST /api/open-orpheus/action`；控制通道不可达回退只读）；左侧 Orpheus 页只在 OO 模式显示。
- 新增 **Orpheus 页**管理兼容层插件本身：状态/版本/控制通道/注入/路径；本地 zip 与 GitHub release 安装/更新（校验 id/version/必需文件，sha256/size 校验，staging 替换并保留 alpha 日志与 control.json；卸载保留用户插件）；新增 `src/host/open-orpheus-adapter.mjs` 与 lifecycle/路由测试。
- Open Orpheus 市场：复用原 `marketView` 与当前插件源；新增 `/api/open-orpheus/market/plan`（OO 已安装列表）与 `/api/open-orpheus/market/install`（依赖递归、下载校验、v1 `.plugin` 安装）；市场行卸载走 OO uninstall；兼容性沿用官方 `3.x 兼容` / `索引未声明 3.x` / `非 3.x（不兼容）` / `原生插件（不支持）` 文案（v2 尚未完成，不额外标注/不前置拦截）。
- Open Orpheus 配置：配置列表 `配置方式` 与官方一致为 `旧版应用内`；点「配置」进入官方旧版占位页，再点「打开应用旧配置窗口」调用 `open-config`；配置页不再直接弹出 OO 窗口。
- 兼容层插件 alpha.6 控制通道新增 `restart`（`app.relaunch`）：详情「重启客户端」、OO 顶栏「重启客户端」（对应官方「以注入模式重启」）与 Orpheus 页顶栏都复用同一确认框与重新注入轮询；旧 alpha.5 缺 capability 会提示更新。
- Open Orpheus 本地安装/卸载/备份、插件详情、目录打开、诊断、设置按 hostMode 收口；支持 `app.keepUninstallBackup` 的 OO 备份（`extrancm-openorheus/_uninstalled`）；OO 隐藏官方客户端专属路径/悬浮面板/安全模式等入口。
- 两模式诊断页统一排序：运行时 → 运行日志 → 客户端 / 注入器 → 插件 → 路径（官方模式保留 Hijack 与助手/管理器/热键）。OO 原「控制通道」并入客户端 / 注入器、「注入快照」改名「插件」；官方模式也显示自动刷新提示并增加带打开按钮的「路径」Card。
- 术语统一为官方口径：模式名 `官方客户端` / `Open Orpheus`；`兼容层插件` / `兼容层插件目录` / `插件目录` / `Open Orpheus 版本`；v1 权限提示统一为「v1 插件权限仅作提示，不限制调用；v2 插件未声明的调用会被拒绝」；删除冗余 OO 提示 Alert 与说明括号。

### Fixed

- 停用 Open Orpheus 兼容层插件后插件页状态不更新：detached snapshot 的 `bootId` 改由最近一次注入时间 `injection.at` 标识（避免被 snapshotGate 当成已见过的旧会话丢弃）；未注入时不再沿用旧 alpha-results 的 `loaded`/`statuses`，插件行改「未加载」并提示控制通道不可用。Orpheus 页在 control 不可用时显示「已安装 · 等待启用」。

### Tests / Docs

- 新增 Open Orpheus provider / 安装 / 市场 / adapter lifecycle / snapshot gate 回归等测试；`npm test` 228 pass / 0 fail；`npm run check` 158 文件 0 失败；`npm run check:links` 75 文件 OK；`npm run build:ui` 759 modules transformed。
- 详见 docs/framework/open-orpheus-host.md；适配器仓已发布 [v0.1.0-alpha.6](https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.1.0-alpha.6)。

## [1.1.3] - 2026-12-17

> 修复 loader 页面健康 watchdog 在 plugin-state / dev-change 触发的页面 reload 后未重置健康计时，避免重字体插件同装时误判 page root empty after load 并自动重启客户端；3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17。补跑 3.1.41 基线 smoke，并补充 Leafmy BetterNCM-v3 分支专属 API 边界文档。

### Fixed

- loader 页面健康 watchdog 在 plugin-state / dev-change 触发的页面 reload 后未重置 `loadAt`（18s 宽限），重字体插件同装时会把仍在加载的页面误判为 `page root empty after load` 并自动重启客户端。主框架 `Page.frameNavigated` 与 `loader.reloadPage` 现均重置健康计时；新增 `test/loader-reload-health.test.mjs`。修复后 3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17，清理 `v2-smoke` 后的 dev reload 不再触发自动重启；`npm test` 210 通过、`npm run check` 154 文件。详见 smoke-1.1.2.md。

### Docs

- 兼容文档补充 Leafmy BetterNCM-v3 分支专属 API 边界：`window.plugin` 与 Promise 形 `betterncm.ncm.call` 不属于 ExtraNCM v1 契约，`NCM Font Manager` 等 fork-only 插件不纳入兼容承诺，也不加兼容层；同步 `api-coverage` / `spec-v1`。
- 兼容记录补 3.1.41 基线 smoke 与全量 P0 10 同实例 smoke 结果，并记录 loader reload 健康计时根因与修复；见 smoke-1.1.2.md。

## [1.1.2] - 2026-12-17

> 兼容上游 BetterNCM 旧冲突字段 incompatible → incompatibleWith（manifest 与市场索引合并识别）；插件源管理：4 个内置源固定不可移除、Leafmy 源更名并改 main、人工源自动命名、添加前校验 plugins.json、按仓库去重并识别内置源。

### Changed

- 兼容上游 BetterNCM 的旧冲突字段 `incompatible`：manifest 与市场索引中的 `incompatible` 会并入 ExtraNCM 的 `incompatibleWith`（`incompatibleWith` 优先、合并去重、过滤非法 slug、上限 16）；市场安装计划、市场冲突提示与本地插件安装检查均生效。`requirements` / `loadAfter` / `loadBefore` 语义不变。
- 插件源管理：4 个内置源固定保留（UI 隐藏移除按钮，host 拒绝移除）；`BetterNCM 插件市场（社区镜像 / v3）` 更名为 `BetterNCM-v3 插件市场（Leafmy）` 并改用 `main` 分支；人工添加的源按 URL 自动生成可读名称（GitHub 取 owner/repo，其他取 host/path）；添加前用 `plugins.json` 校验源是否有效（404/非 JSON/非索引结构拒绝），按仓库/地址去重并识别已包含的内置源（main/master/GitHub repo URL 视为同源）；`plugins.json` 直链自动归一到源根目录。

## [1.1.1] - 2026-12-17

> 修复 helper 主消息窗在 Alt+Tab/窗口预览出现空白页、任务管理器把它归入前台 Apps；为 ExtraNCM.exe、ExtraNCMManager.exe、extrancm-helper.exe 补上 FileVersion/ProductVersion；1.1.0 的 local.net 与其它修复保留。

### Fixed

- helper 主消息窗 `HiddenForm` 之前 `WindowState=Minimized` + `Opacity=0` 但 `IsWindowVisible=true` 且无 `WS_EX_TOOLWINDOW`，Windows 将其当作可见应用窗口：Alt+Tab/窗口预览出现空白默认图标页面，任务管理器把 helper 归入前台 Apps。现重写 `SetVisibleCore` 只 `CreateHandle()` 并始终 `SetVisibleCore(false)`，`HiddenForm` / `OverlayForm` 的 `CreateParams` 追加 `WS_EX_TOOLWINDOW`；helper 的 RPC ping/quit、hotkey.register/unregister 与 overlay 路径不变。新增 `test/helper-hidden-window.test.mjs`。
- 原生 exe 版本资源缺失：launcher `ExtraNCM.exe`、`ExtraNCMManager.exe`、`extrancm-helper.exe` 之前 FileVersion/ProductVersion 都是 0.0.0.0（csc 编译未带 AssemblyInfo）。新增 `scripts/assembly-info.mjs`，从 `package.json` 生成程序集属性并接入三个 csc 构建，Explorer 显示 FileVersion=1.1.0.0 / ProductVersion=1.1.0 / ProductName=ExtraNCM / Company=wmrasw，FileDescription 分别为 ExtraNCM Launcher / Manager / Helper；新增 `test/exe-version.test.mjs`。

## [1.1.0] - 2026-12-16

> 新增 v2 声明式本地网络权限 `local.net` 与 `ctx.local.fetch`：声明后可经 host 代理用 HTTP/HTTPS 访问 localhost、私网 IP 与本地域名（拒绝公网目标，无逐主机白名单）；修复安装版遗漏 `scripts/*.ps1` 导致「打开目录」的 Explorer 窗口落在管理器后面。

### Added

- v2 新增声明式本地网络权限 `local.net` 与 `ctx.local.fetch`：声明后可通过 host 代理用 HTTP/HTTPS 访问本机/局域网服务（localhost、私网 IP、`.local`/`.lan` 等；按 DNS 解析校验，拒绝公网目标）；无逐主机白名单，仅 v2 capability + `local.net` 可调用；复用 `ctx.http.fetch` 的超时/大小/header/重定向限制；v1 `betterncm.host.net.fetch` 仍只走公网 HTTPS。同步权限文档、类型、权限确认 UI 与测试。

### Fixed

- 便携/安装包遗漏 host 运行时 PowerShell 脚本（`open-folder.ps1`、`focus-client.ps1`、`manager-window.ps1`）：安装版点击「打开目录」只能回退到 helper，Explorer 窗口可能压在管理器后面。现随 `app/scripts/` 打包；`open-folder.ps1` 改为等待新 `CabinetWClass` 窗口（EnumWindows + Shell.Windows 兜底，最长 6s）、逐级置顶并激活后返回；客户端聚焦与管理器窗口脚本也恢复可用。新增 `test/packaging-guard.test.mjs` 覆盖。

## [1.0.6] - 2026-12-16

> 紧急修复 1.0.5 的网络地址校验误伤 fake-IP/TUN 代理：恢复放行 198.18.0.0/15（Clash 等本地代理常用解析段），修复更新检查、市场访问等报 “private address not allowed”；其余 1.0.5 安全与健壮性修复保留；插件 API 与权限契约不变。

### Fixed

- 1.0.5 将基准测试保留段 198.18.0.0/15 当私网拦截，导致 Clash 等 fake-IP/TUN 代理下域名解析到 198.18.x 时 `net.fetch`/更新检查/市场访问报 `private address not allowed`；恢复放行该段，其余 IPv6/私网/映射地址校验不变；新增 `test/net.test.mjs` 回归用例。

## [1.0.5] - 2026-12-16

> 安全与健壮性版本：修复外链/DevTools 命令注入、插件 secrets 跨命名空间访问与响应包络、engines 未覆盖 startup/hijack/launchArgs、IPv6 私网绕过、市场依赖路径穿越与 WebView2 导航边界；修复状态同步乱序，补齐构建/发布门禁并同步插件文档、类型与示例；插件 API 与权限契约语义不变。

### Security

- 外部链接/客户端 DevTools 打开改用不经 shell 的 `rundll32 url.dll,FileProtocolHandler`（原 `cmd.exe /c start` 会把 URL 中 `&` 当命令分隔符，存在命令注入/链接截断）；Windows 管理器宿主增加 WebView2 顶层导航 origin 限制与 `NewWindowRequested` 拦截。
- `/api/secrets/*` 对带 slug 的调用强制 `plugin.<slug>.` 命名空间，并补齐 `result` 响应包络，使 v2 `ctx.secrets` 与 v1 `betterncm.host.secrets` 的 get/set/remove/list 真正可用；无 slug 的 v1 legacy 通道保持原行为。
- `net` 代理拒绝 ULA/link-local/IPv4-mapped 等私网 IPv6 与保留地址；市场依赖 slug 做安全校验并拒绝越界写入；`/api/runtime/plugin-status` 做形状/数量上限校验；请求体断连/超限不再产生 unhandled rejection 或丢失 413 响应。

### Fixed

- `engines` 不满足时，`startup_script`、`hijacks`、`client.launchArgs` 同样不生效（与 `pluginsReport`/页面加载一致）。
- `helper.overlay` owner 改为 helper 调用成功后才占用，失败/超时回滚，不再污染其它插件；update 下载 `start()` 增加并发互斥；移除 loader 泄漏的空 `setInterval`。
- 管理器状态同步按 `bootId` + `eventLoop.samples/at` 排序并为每次 `load()` 分配 token，乱序旧快照/旧响应不再把新状态回退；插件搜索框与过滤词同步、市场源切换旧响应丢弃、非 2xx 错误保留 host 文案。
- 便携版构建在 UI 缺失或过期时正确重建 UI（不再只重建 runtime 后失败/打包旧 UI）；`packaging/ExtraNCM.iss` 的默认 `SourceDir` 由 `AppVersion` 派生，`check:release:source` 增加 `VersionInfoVersion` 与 `SourceDir` 校验。
- `release.yml` / `release-dry-run.yml` 增加 master guard（非 master 直接失败，不再假绿跳过）；CI 显式只读权限，Windows CI 固定 Inno Setup 6.7.1。

### Changed

- 按 6 路只读审计（文档、核心后端、UI/宿主、测试发布、插件 API、安全）修正文档与契约：文档当前版本/计数/日期/章节/表格与 CI 说明对齐；示例 engines 统一 ≥1.0.0；`/pub/app.html` 主入口键与 validator 对齐；`types/extrancm-plugin.d.ts` 与运行时同步；补全 library 示例、`ctx.secrets`/secret 配置字段说明、market 示例与稳定性分级口径。
- 测试：`npm test` 191 通过、`npm run check` 146 文件 0 失败、`check:links` 71 文件通过；新增安全/状态同步/构建/发布校验契约测试。

## [1.0.4] - 2026-12-16

> 补丁版本：修正 ENCM 图标因四周 48px 透明留白导致显示偏小的问题：用 viewBox 裁到圆角底板边界，图形等比铺满 1024 画布，重导全部 PNG/ICO/favicon；32px 实测可见范围 100%、实色覆盖约 93.8%，与网易云（95.3%）/B站（94.5%）一致；运行时、插件 API、helper、安装器与更新逻辑未变，1.0.0–1.0.3 兼容结论沿用。

### Fixed

- 软件图标显示偏小：`assets/extrancm.svg` 的 1024 画布四周原有 48px 透明边距（底板 928×928，占 90.6%），Windows 不裁透明边，导致 32px 图标位实际可见约 30×30、实色覆盖仅 73.4%；将 `viewBox` 改为 `48 48 928 928` 等比铺满画布（圆角半径随之为 256），重导 16/20/24/32/40/48/64/128/256 ICO、`extrancm-256.png` 与 favicon；32px 可见 32×32、实色覆盖 93.8%。

## [1.0.3] - 2026-12-16

> 补丁版本：关于页新增构建提交（可跳转对应 commit）与开发者B站主页，版权改为 wmrasw；替换为正式 ENCM 软件图标（安装器仅向导右上角使用新图标）；更新简介改由 CHANGELOG 当前版本段摘要生成；框架运行时、插件 API、helper 与更新流程未变，1.0.0–1.0.2 的插件兼容矩阵结论沿用。

### Added

- 关于页：新增“构建提交”行（Actions 构建注入 `EXTRANCM_BUILD_COMMIT=github.sha`，本地构建回退 `git HEAD`；显示短 hash，可点击跳转 GitHub commit）；按钮区新增“开发者B站主页”（`https://space.bilibili.com/384790552`）；版权行改为 `© 2026 wmrasw · Apache License 2.0`，`NOTICE` 同步。

### Changed

- 软件图标：替换临时占位 `assets/extrancm.ico` 为正式 ENCM 图标（源 `assets/extrancm.svg`，含 16/20/24/32/40/48/64/128/256 九尺寸 ICO）；管理器窗口/宿主 exe、便携版启动器、应用快捷方式、管理器 favicon 与 README 顶部展示接入新图标，关于页标题不显示图标；安装器仅向导右上角用新图标（`WizardSmallImageFile`），Setup 程序图标保持 Inno 默认；旧占位图标已清理。

### Fixed

- 更新简介：`update.json` 的 `notes` 改为从 CHANGELOG 当前版本段摘要生成（`buildUpdateNotes`），不再写死 `ExtraNCM x.y.z`；已回填 1.0.2 的更新简介，管理器“软件更新”卡片在提示新版本时展示实际摘要；完整说明仍写入 GitHub Release。

## [1.0.2] - 2026-12-16

> 补丁版本：修复管理器输入卡死，并统一管理器状态刷新；框架运行时、插件 API、helper、安装器与更新逻辑未变，1.0.0/1.0.1 的插件兼容矩阵结论沿用。

### Changed

- 管理器主状态同步统一：首次加载、手动刷新与宿主快照推送共用 `/api/snapshot` payload、解析与 revision 去重（新增 `ui/src/state-sync.js`）；不再分别请求 context/plugins/hijacks；移除页面重复的 `/api/manager/presence` 心跳，presence 仅由宿主独立发送；诊断页保留按页 5 秒诊断轮询。新增 `test/manager-state-sync.test.mjs`。

### Fixed

- 修复管理器打开片刻后触屏点击、滚轮滑动、鼠标悬浮全部失效、需鼠标点击才恢复的问题：管理器宿主与聚焦脚本在窗口已前台时仍注入孤立 Alt，触发 WinForms 隐藏菜单循环（`WM_SYSCOMMAND/SC_KEYMENU`，`GUI_INMENUMODE`）；移除 Alt 注入，聚焦前检查前台/仅恢复最小化，`ManagerForm.WndProc` 吞掉 `SC_KEYMENU`，并移除 repaint/focus 定时器中的重复聚焦；新增 `test/manager-focus-guard.test.mjs`。记录见 incidents.md 与 [manager-ui.md](docs/framework/manager-ui.md)。

## [1.0.1] - 2026-12-16

> 补丁版本：框架运行时、v2 API、helper、安装器与更新逻辑未改变，仅版本号与打包产物更新；主要变更是脚手架模板现代化，并已作为 `create-extrancm-plugin@1.0.1` 发布到 npm。

### Changed

- 脚手架模板现代化：`create-extrancm-plugin@1.0.1` 已发布到 npm（2026-12-16）；`theme` / `player` / `combo` 改用 1.0 稳定 API——`ctx.theme.registerStyle` + `onOwnerChange`、`ctx.pages.onChange`/`mount(layer:'takeover')`、`ctx.ncm`/`ctx.events`、`ctx.pages.back()`；移除固定几何、超大 z-index、原生关闭按钮选择器和旧 `dismissed` 逻辑；模板静态回归与 1.0.0 隔离真机验证通过。

## [1.0.0] - 2026-12-15

> 1.0.0 起 v2 API 2.0 按 [稳定性约定](docs/plugin/stability.md) 提供兼容承诺；0.14 及更早的 v2 属于内部实验期，没有外部 0.14 v2 插件，以下清理直接按最终契约收口，不保留旧选项、旧框架兼容分支或迁移垫片。v1 插件继续走信任模式，行为不变。

### 升级注意

- `player-content` 插槽只保留插入/隔离/清理；0.14 的 `fullBleed`/`hideFooter`/chrome 同步、`ctx.host.netFetch`、v2 旧版 `onConfig` 配置页均已移除/拒绝。
- 示例 `player-takeover` 升为 2.0.0，要求 ExtraNCM ≥1.0.0；0.14 时期的 `player-takeover-1.0.0.plugin` 请替换（安装器/便携版不内置示例包）。`theme-accent` 保持 2.0.0。
- helper 悬浮窗/FFT 改为独占 owner；`helper.overlay` 仅能调用 `overlay.*`；第二个插件会收到明确占用错误，owner 关闭/卸载后释放。
- 1.0 发布时未重跑的外部矩阵保持记录为未覆盖：3.1.41 真机布局、十插件环境 smoke、干净 VM/全新用户安装、FM/语音/一起听真实回退页；详见 [STATUS](docs/STATUS.md)。

### Added

- **1.0 稳定性约定**：新增 [stability.md](docs/plugin/stability.md)，按 Stable / Experimental / 高风险不承诺 / 明确不支持分级，并在 API 参考、规范与覆盖表互相链接；明确 1.0 是 v2 兼容承诺起点、0.x v2 不承诺，hijack 规则/直接原始全局/helper 设备级采集等不在稳定承诺内。
- **发布与回归门禁**：`check:release` 增加 CHANGELOG 当前版本段校验；`release.yml` 限定 master、串行发布、构建与发布锁定同一 `github.sha`，Release 附带 `SHA256SUMS.txt`；CI/Windows/Release 增加 `build:examples`；新增 release full 模式、workflow 静态门禁、运行时钩子/FFT 字段、示例 engines 与校验器回归测试。

### Fixed

- 修复 `plugin.onAllPluginsLoaded(fn)` 未向回调传入 `ctx`（首次加载与热加载两处只绑定了 `this`），导致按类型/文档/脚手架使用 `ctx` 的插件拿不到上下文；现统一 `cb.call(ctx, ctx)`。
- 修复 `validateV2Manifest` 未校验 `manifest_version === 2`，导致独立打包器可能把 v1 manifest 当 v2 打包；现在缺失/非 2 均拒绝，并补打包拒绝用例。
- 修复 `getBetterNCMVersion()` / `betterncm.version` / `betterncm_native.app.version` 仍返回硬编码 `0.3.0` 的问题：运行时版本改由 `scripts/build.mjs` 从 `package.json` 注入，自 1.0.0 起与框架版本一致。
- 修复 `ctx.audio.openFFT` 在 helper 被占用时丢弃 host 返回的 `busy` / `owner` 字段，现原样保留，插件可区分“helper 缺失”和“被其它插件占用”。
- 修正 UI 权限说明中 `process.spawn` 仍写“运行时 API 待实现”的过期文案。

- 修复 `player-takeover` 播放页未完全展开时内容“小一圈”：`opening` 期间 `ctx.pages.region` 被视口 clamp 成小矩形，旧逻辑在 `applyRegion` 中据此加上 `is-compact`，导致紧凑布局先出现、`opened` 后再跳回；现在只在 `opened` 后按自绘页实际容器尺寸计算 `is-compact` / `is-narrow`，`opening` 期间不套紧凑布局，`closing` 保持上一次布局。

### Changed

- **helper 权限范围与单实例归属收口**：被识别的插件（v2 能力票据/带 slug）通过 `/api/helper/rpc` 只能调用 `overlay.*`，`helper.overlay` 不再能顺带调用 `app.captureScreen`、`app.openFileDialog`、`app.openFolder`、`hotkey.register`、`audio.fft.*` 等（v1 原始 token 通道保持兼容）；helper 悬浮窗与 FFT 改为**独占 owner**——第二个插件获得“正被插件 X 占用”的明确错误，owner close/stop 或插件卸载/禁用/页面重载后自动释放；`/api/helper/status` 启动后探测并返回 `capabilities`（含版本 0.4.0）与 `owners`；owner 状态机抽为纯模块 `src/host/helper-ownership.mjs` 并补 5 条单测；新增 [helper.md](docs/framework/helper.md)。

- **新增 v2 的 v1 兼容桥守卫**（`src/page/runtime/v2-compat-guard.js`）：v2 插件通过词法参数拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` / `require('betterncm')` 按 allow/block/warn 分级——安全能力（`ncm` 播放/歌词、`services`、`utils`、`app` 只读信息、`dom` 等）照常放行；高风险 v1 能力（`app.exec`、`app.openFileDialog`、任意路径 `betterncm.fs.*`、原始 `betterncm.host.*`、`betterncm.plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`）抛出 `EXTRANCM_V2_COMPAT_BLOCKED` 并给出简短替代指引；中等风险（`ncm.dispatch/call/findApiFunction...`、`app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot`、`native.app.restart/reloadIgnoreCache`）首次调用向插件开发者控制台输出 `[v2-compat]` 提醒（不进用户界面）。v1 插件完全不受影响；直接访问 `window.betterncm` 等仍可绕过，守卫不是沙箱。详见 [v2-compat-guard.md](docs/plugin/v2-compat-guard.md)。
- **v2 定位澄清（v1 的扩展，不是全能框架）**：v2 与 v1 兼容层、页面 DOM 共享上下文；安全/通用的 v1 能力可直接使用，但高风险 v1 能力受兼容桥守卫约束（见上）；`ctx.ncm` / `ctx.services` 是同一对象的便利别名。框架只封装高频、需要生命周期/权限/宿主协作或客户端兼容集中修复的能力；新增 API 需满足多插件共性需求，不为单个示例/UI 偏好加开关。详见 [boundary.md](docs/framework/boundary.md) 第 8 节、[spec-v2.md](docs/plugin/spec-v2.md) 与 [api-reference-v2.md](docs/plugin/api-reference-v2.md)。
- **权限/安全表述纠正**：权限声明与托管路径检查（`ctx.fs` / `ctx.http.fetch` / `ctx.secrets` / `ctx.host.overlay` 等）继续保留，但明确不是安全沙箱；v1 兼容全局、DOM 与页面 token 不受其约束。注入客户端项目依赖同页面上下文，保留必要放权；安全边界是来源校验、安装确认与只安装可信插件。同步 [permissions.md](docs/plugin/permissions.md) / [development-guide.md](docs/plugin/development-guide.md) / [spec-v2.md](docs/plugin/spec-v2.md)。
- **`player-content` 插槽精简**：`ctx.pages.mount(node, { slot:'player-content' })` 只负责把节点插入原生播放页容器、隔离原生内容、卸载清理；不写节点几何/inset，不修改原生页头/页脚/底栏/wrapper 样式，也不隐藏底栏；`fullBleed` / `hideFooter` 及框架 chrome 同步已移除。`player-takeover` 示例自己用 DOM/CSS 铺满容器、透明化 chrome、关闭 wrapper `backdrop-filter`、按配置隐藏底栏并计算安全区 padding；纯主题播放页行为不变。
- **移除重复封装 `ctx.host.netFetch`**：统一使用 `ctx.http.fetch`（带 slug/权限检查的 v2 托管封装）或原始 `betterncm.host.net.fetch`；`ctx.ncm` / `ctx.services` 保留为直接别名。
- **v2 旧版配置页硬拒绝**：v2 规范原本已禁止旧版 `onConfig` 配置页；现在运行时也强制一致——v2 调用 `plugin.onConfig(fn)` 会被忽略，并向插件开发者控制台输出一次 `[v2-compat]` 提醒；管理器 `hasConfigPage` 仍为 false；旧版配置页渲染器对 v2 直接拒绝并提示使用 `config.schema` / `config.page`（即使通过原始 host 动作触发）。v1 的旧配置页行为不变。
- **类型与脚手架同步**：`types/extrancm-plugin.d.ts` 补全 `ctx.process`、v1 兼容全局（`betterncm` / `betterncm_native` / `betterncmFetch` / `dom` / `h` / `f` / `require` / `APP_CONF` / `BETTERNCM_*`）与对应 Window 声明，并标注哪些 v1 能力在 v2 下被拦截/提醒；`packages/create-extrancm-plugin/types/extrancm-plugin.d.ts` 与根类型保持同步并加入测试防漂移。
- **示例与文档**：`player-takeover` 改为最小插槽 + 自管 chrome/底栏/安全区；`theme-accent` 纯主题播放页说明同步；新增边界与反臃肿原则、权限不是沙箱的诚实表述；0.14 的 v2 实验期兼容分支与迁移垫片不保留。
- **1.0 示例/脚手架对齐**：`player-takeover` 升为 2.0.0 并声明 `engines.extrancm: ">=1.0.0"`；`theme-accent` 保持 2.0.0；`create-extrancm-plugin` 升为 1.0.0，7 个模板统一 `engines.extrancm: ">=1.0.0"`；pickfile 模板说明改为“模板自限 64MB、宿主硬上限 256MB”。
- **类型/实现对齐**：补全 `ctx.ncm` 的客户端版本/查找/歌词方法与 `ctx.mainPlugin`，补全 manifest/FFT/HTTP/process 字段，修正 `onAllPluginsLoaded`、清理钩子（仅 `onLoad` 会被 await）与 `onUnload` 回调类型；types 与脚手架副本保持同步；`ctx.market.addSource` 类型改为返回 `source.id`；`ctx.http.body` 改为字符串/JSON 可序列化对象。

## [0.14.0] - 2026-12-15

### Changed

- 0.14 路线调整：不把 `docs/plugin/examples/` 批量提升为官方插件；官方只长期维护频谱插件 `spectrum-overlay`（后续按需优化），其他插件欢迎社区按 [publishing.md](docs/plugin/publishing.md) 提交；维护重点保持在框架与兼容性。

### Added

- `ctx.pages.mount(node, { slot:'player-content', hideFooter:true })`：播放页内容插槽可选隐藏原生底栏（`.page-footer` `display:none`，`inset-bottom` 归零，卸载/重建/关闭选项时恢复）；`player-takeover` 配置新增 `hideFooter`（默认 `true`，管理器默认开启），切换时自动重挂载；隐藏后原生底栏的音量/播放列表/歌词/音质入口不可用，可在管理器关闭恢复。
- `ctx.pages.mount(node, { slot:'player-content', fullBleed:true })`：播放页内容插槽可选整页模式——节点铺满 `#vinyl-page-container`（位于原生页头/页脚下方），节点上提供 `--extrancm-player-inset-top` / `--extrancm-player-inset-bottom` 避让 chrome；框架挂载期间临时透明化原生页头/页脚/`#page_pc_mini_bar` 背景并关闭底栏 `VinylPageBarWrapper` 的 `backdrop-filter`，卸载或元素重建时恢复。`player-takeover` 示例改用该模式，播放页背景从页头到页脚连续，修复上下截断与鼠标划过底栏时左侧偶发变亮（透明底栏上 blur 对整页渐变/光晕的不确定采样）。
- `theme-accent` 纯主题播放页背景协调：不再强制 `#121724` 不透明页脚或关闭原生底栏毛玻璃；页脚透明、保留封面派生背景与 `VinylPageBarWrapper` 的 `blur(120px)`/3% 白底，修复封面暖色背景上出现深蓝底栏色带的问题；容器深色渐变仅作兜底。`fullBleed` 接管时的透明化/关闭 blur 由框架负责。
- `theme-accent` 重写为 2.0.0：默认浅色 + 可选深色；完整桥接客户端 `--color*` 强调色族（Primary/Secondary1-3/Sidebar9-12/Function11-12），修复旧版红/蓝混用、tab 整条色块、搜索框整块填充、主页搜索框与听歌识曲按钮粉紫渐变残留、搜索框原生 `::after` 圆角导致的“方套圆”、Sidebar 透明度阶梯错用导致的内部叠加层变深、歌单页封面暖色背景残留、泛匹配 `CardWrapper_` 误伤 `MetaCardWrapper_` 导致单曲/收藏列表每行变成白色卡片、右下角原生弹层热区白块、心形仍为原生红等显示问题；主题生效时隐藏原生换肤入口（禁用/卸载后恢复）；选中导航/搜索/列表/播放栏/输入/浮层统一收敛；使用 `ctx.theme.isActive/onOwnerChange` 管理归属；新增 `test/theme-accent.test.mjs`；原生右键菜单不可由页面 CSS 主题化，已记录为 v2 缺口。
- 播放页原生内容插槽（`slot: 'player-content'`）：`ctx.pages.mount(node, { slot:'player-content' })` 把节点挂进原生 `#vinyl-page-container`（页头/页脚之间）、隐藏原生播放页内容 `#page_pc_songplay`，由原生约 450ms `translateY` 展开/收起动画直接带动；`ctx.pages.region('content')` 在 opening/closing 以约 16ms 跟随原生栏位，`mount` 新增 `isolate:'player'`；player-takeover 改用内容插槽并保留旧式/FM/语音回退页的 takeover 分支，修复全屏切换后页头/页脚重建时的插槽几何；真机验证见 player-takeover-0.14.md 与 player-takeover-0.13.2.md。
- 播放页进度/状态同步加固：优先通过客户端 `AudioPlayer.subscribePlayStatus` 订阅 `seek` / `playprogress` / `playstate`（webpack 模块缓存查找，旧版事件桥 `legacyNativeCmder` 仅作回退），按 Seek 目标校准 offset、播放中持续对齐、状态事件即时同步；真机用 Windows 真实鼠标验证原生拖动（播放中/暂停中）、自绘 seek 后原生拖动、暂停/恢复、自绘 seek 与自绘暂停/播放均同步。
- 布局验证补充（3.1.44）：窗口全屏通过（region 随 header/footer 自动隐藏铺满，Esc 恢复）；播客页可达但未触发语音播放；一起听需登录房间未测；3.1.41 环境未安装。
- ExtraNCM-plugins：新增「提交插件」指南、CONTRIBUTING 与 PR 模板，明确社区提交入口、自检清单与审查范围。
- README / publishing：补充社区插件三种分发方式（本地 `.plugin`、自建市场源、官方源 PR）与官方源提交自检清单，明确官方源基址与 `plugins/` / `examples/` 区别。
- README 重写：用户 / 插件开发者双入口，新增管理器截图（`docs/assets/screenshots/`）、安装与 5 分钟上手、常见问题、架构与源码构建、文档地图、已知限制与安全说明。
- `create-extrancm-plugin` 0.2.0 新增 `page`（`config.page` 自定义设置页 + postMessage）与 `pickfile`（`ctx.fs.pickFile` 本地图片 + `files` 权限 + 清理）模板；7 个模板均可生成/校验/打包，并在 0.13.2 真机加载、配置热更新。
- 文档：development-guide 模板表、脚手架 README、CHANGELOG 与真实加载记录。

### Fixed

- 修复原生进度条拖动后自绘进度不同步：`ctx.ncm.getPlayingProgress()`/`progress` 事件只校正 `ctx.ncm.seek` 的 offset，用户直接拖动原生 footer/进度条时 `getPlayedTime` 仍返回旧时间轴，恢复播放后也停在旧值；现在按前述 AudioPlayer 事件对齐真实位置，`playId` 先于 store 快照切换时用 pending target 等快照追上，`ctx.ncm.seek` 与原生 Seek 的重复回传做去重。详见 player-takeover-0.13.2.md 与 player-takeover-0.14.md。
- 修复客户端页面重载后首次点击播放页插件播放按钮无反应：`ctx.ncm.play` / `togglePlay` 的 `playing/resume` 未带 `triggerScene` payload；当 `playId` 为空时原生 resume saga 走 `nativePlay` 回退并读取 `payload.triggerScene`，缺失会抛异常导致静默失败（需先点一次原生播放才有 playId）。现在统一通过 `resumePlaying()` 传 `{ triggerScene: 'unknown' }`；`next`/`prev` 的 `triggerScene` 也从非法 `'user'` 改为合法 `'unknown'`。

## [0.13.2] - 2026-12-14

### Added

- 新增 `docs/compatibility/player-takeover-0.13.2.md`：3.1.44 黑胶页/FM（经黑胶页）/回退页验证与未覆盖布局清单。

### Fixed

- 修复打开/关闭播放页后主界面空白：客户端关闭 vinyl 后可能残留 `body.vinyl-mode` / `vinyl-mainpage-hidden`（隐藏主内容）；`ctx.pages` 在播放页 closed 且 vinyl 容器不可见时自动清理；根因与验证见 player-takeover-0.13.2.md。
- player-takeover：`closing` 期间保留接管层，并在退出后短时拦截点击（overlay 点击盾），避免关闭瞬间点击穿透底层页面导致重复打开。

- 修复 seek 后 `getPlayingProgress()`/`progress` 事件回读滞后：原生 seek 已生效，但 `audioplayer.getPlayedTime` 返回旧时间轴；现在 `ctx.ncm.seek` 累计记录 offset 并按目标位置校正回读。player-takeover 恢复点击进度条/←→跳转。
- 修复 `ctx.pages.mount` 挂载过程中触发同步 onChange 导致重复挂载、退出后 takeover 隔离不恢复的问题。

### Changed

- player-takeover 改用 `ctx.pages.mount(root, { area:'content', layer:'takeover' })`，删除手动 takeover 挂载与几何设置。

## [0.13.1] - 2026-12-14

### Added

- `ctx.pages.mount(node, { area:'content', layer })`：自动按安全内容区挂载/更新元素；`ctx.theme.isActive()` / `owner()` / `onOwnerChange()` owner 信号。
- 配置变更改为 SSE 推送：`/api/runtime/actions/stream` + 页面 EventSource，约 150ms 生效；保留 1.5s 轮询回退。

### Changed

- player-takeover 进度暂时改回只读：当时误判 seek 不生效（实际为进度回读滞后）；0.13.2 已修复并恢复跳转。

## [0.13.0] - 2026-12-14

### Added

- 主题运行时槽位守卫：加载新 theme 槽插件前先卸载旧 theme，消除热切换短暂双主题；`config.schema` 补 `pattern` 与 `format: color`（取色器 + 保存前校验）；`ctx.ncm` 类型/返回语义收口。
- `ctx.pages` 补旧式/FM/语音回退页检测（`source:'page'`、`pageId`、`footerHidden`）；`takeover` 挂载时框架隔离底层原生内容（visibility/inert/aria-hidden），卸载恢复，保留原生顶/底栏。
- 示例迁移：`theme-accent` 改用 `ctx.theme.registerStyle`；`player-takeover` 改用 `ctx.pages` + `takeover` 层 + `region`/`back` + `seek`，删除 MutationObserver/几何计算/原生关闭控件选择器，并在真实客户端 3.1.44 复测通过。
- 新增 `ctx.theme.registerStyle(css, {id})`：theme 槽位样式托管（替换、热更新、卸载/禁用自动清理）；`ctx.layers.underlay` 改为真背景（z-index -1），新增 `takeover` 层（1500）。
- 新增 `ctx.pages`：`current()` / `onChange()` / `region('content')` / `watchRegion('content')` / `back()`；播放页状态读取 `page:vinylPage`，内容区自动避让原生栏位，`back()` 由框架适配原生关闭控件。
- `ctx.ncm` 新增 `getPlaybackState()` 与 `seek(seconds)`；`getPlayingProgress()` 增加 `position` 别名；补充 types 与 API 文档；player-takeover 支持点击进度条/←→ 跳转与初始状态快照。`seek` 标记 experimental：AI/试听曲目实测不跳转，待普通曲目复测。
- `config.schema` 的 number/integer 支持 `minimum` / `maximum` / `multipleOf` 并传入管理器 InputNumber；theme-accent 使用 0–24 范围。
- 新增两个真实示例：`theme-accent`（全局背景/按钮/选中态/播放栏配色主题）与 `player-takeover`（播放页接管，保留原生顶/底栏，支持退出与恢复）；已在真实客户端 3.1.44 验证。
- 新增 `docs/plugin/v2-gaps.md`，记录真实示例暴露的 16 项 v2 能力缺口与修复建议。
- `ctx.manifest` 补齐 slots、userVisible、incompatibleWith、engines、manifest_version、api_version；onUnload/onDisable 类型补 ctx 参数。
- v2 支持通过 `permissions: ["client.hijack"]` 声明使用 hijacks；未声明的 v2 hijacks 校验拒绝且 loader 忽略；安装/详情显示高风险警告。
- v1 插件 hijack 规则可静态扫描并在插件列表/详情/本地安装确认中提示；不改变 v1 不拦截语义。

### Fixed

- 脚手架 extension 模板修正 `onConfigChange(ctx, next)` 签名与 `enabled=false` 早退问题；独立打包器接入完整 manifest 校验并对齐 slug 规则。
- `ctx.fs.pickFile` 返回的 `name` 改为用户原始文件名（`storedName` 为随机存储名）。
- v2 卸载默认清理 `storage.betterncm.<slug>`，并同步 storage/docs 说明。
- `background-picker` 示例补 engines、onUninstall、取消/坏图处理、旧 imports 清理、透明度写入节流和 `ctx.layers` 控件挂载。
- `wooden-fish` / `wooden-fish-page` 互相声明 `incompatibleWith`；config.page 补 source 校验、ready 协议与 theme/colorScheme 消费。
- `hello-v2` 配置实际生效并支持 onConfigChange；`permission-demo` 改走 `ctx.layers`；player 模板改用 `ctx.events` 降低轮询；v2-capabilities 纯库片段补 `library.apiVersion`。

### Added

- 新增 `background-picker` v2 示例：用 `ctx.fs.pickFile` 选择本地图片、`ctx.fs.readFile` 恢复背景，并在真机验证了选图/恢复/清除。

### Changed

- 客户端兼容验证状态不再作为插件页常驻横幅，改在“诊断 → 客户端 / 注入器”显示为“兼容状态”一项。

## [0.12.0] - 2026-12-14

### Fixed

- 请求体过大返回 413 并正确 destroy/报错，JSON body 改为按 Buffer 收集，避免无限字符串与挂起。
- 启动器强杀 runtime PID 前校验进程名与 app/<version> 路径边界；路径前缀判断加目录分隔符。
- loader CDP connect/send 统一 10 秒超时，socket 关闭时拒绝所有 pending。
- helper stdout 缓冲区上限 1MB，异常膨胀时重启 helper。
- 构建 manager-host 时只结束 ExtraNCM 自己的 WebView2 进程，不再全局 taskkill `msedgewebview2.exe`。
- 更新包下载增加 30 秒读空闲超时，并监听写流错误，磁盘错误/卡住会清理临时文件而不是挂起或杀 host。

### Added

- 0.11.1 人工功能抽样 5 个插件全部通过，记录见 `docs/compatibility/manual-sampling-0.11.1.md`。
- `compat:isolated` 报告增加框架版本、git commit、客户端版本；新增 `compat:matrix` 从报告生成 Markdown 兼容页。
- 管理器对未记录/部分验证的客户端版本显示兼容性提示（读取 `data/client-matrix.json`）。
- 0.11.1 × 3.1.44 全量自动隔离复测 29/30 通过（amll-ws-connector 因原生依赖 InfLinkrs 预期失败），报告见 `docs/compatibility/isolated-0.11.1.md`。

## [0.11.1] - 2026-12-14

### Fixed

- 配置、插件状态、密钥、current.txt 改为同目录临时文件 + rename 原子写。
- 流式上传先写临时文件，失败保留旧文件，不再直接截断目标。
- host 单例锁在存活实例健康检查超时时不再立即接管；只有明显过期的锁才清理，避免双 host。
- `/api/snapshot` 增加 revision 并去除重复 plugin 扫描；管理器跳过未变化快照，UI 用 epoch 阻止旧 load 覆盖新快照。
- 管理器通知 API 用 ref 保持稳定，避免每次 busyTick/snapshot 重订阅和闭包持有旧 Message/Notification 实例。
- `config.page` init 增加 theme/colorScheme，加载后聚焦 iframe；通知区下移避免与 Message 重叠。
- 安装版不再打包便携版专用 `README-便携版.txt`，升级时删除旧安装残留。
- GitHub Release 说明改为从 `CHANGELOG.md` 对应版本段生成，不再只显示自动生成的 Full Changelog 链接。

## [0.11.0] - 2026-12-14

### Added

- v2 `ctx.fs.pickFile({ accept, maxBytes })`：系统文件选择框，用户主动选择单个文件后复制到 `plugin-data/<slug>/imports/`，返回相对路径；`accept` 必填，限制大小，不暴露源路径。
- host 常驻日志：`%LOCALAPPDATA%\ExtraNCM\logs\extrancm.log`，5MB 轮转、保留最近文件、基础脱敏；诊断页支持打开日志目录/查看最近 300 行。
- `check:release` 支持 `--source` / `--expect-version` / `--manifest`，用于发版前和生成清单后的分阶段校验。
- `prepare:release` 从构建产物生成 `update.json` 和 `SHA256SUMS.txt`。
- GitHub Actions `release-dry-run.yml`：手动触发，构建并校验发布资产，不创建 tag/Release、不提交清单。

## [0.10.1] - 2026-12-14

### Security

- `net.fetch` 的 `savePath` 仅允许宿主内部调用；插件请求携带 `savePath`/`allowSavePath` 会被拒绝，避免 `net.fetch` 权限越界写任意文件。

### Fixed

- 管理器全屏 `config.page` 只由 `view === 'config'` 触发，切到插件/市场/诊断/设置会退出全屏配置页。
- v2 `ctx.storage` 使用独立 `storage.betterncm.<slug>` key，并迁移旧 key 中不在 `config.schema` 内的值，避免保存配置覆盖插件存储。
- 本地安装检查失败或提前返回时清空 file input，允许重新选择同一文件。
- 启动器 health 探测改用 `/api/health` 并放宽到 2 秒；`current.txt` 缺失时按 semver 选择有效版本目录，避免 0.9.0 排在 0.10.0 前面。

## [0.10.0] - 2026-12-13

### Added

- v2 `ctx.fs.rename(path, dest)`，作用域限定在 `plugin-data/<slug>/`。
- v2 `ctx.fs.writeFile` 改为流式二进制上传，大文件不再经过 base64/JSON。
- 管理器自动更新调用安装器时增加 `/NOCANCEL`，更新开始后不再允许中途取消，避免留下半安装状态。
- 管理器本地安装改为二进制流式上传 `/api/plugins/inspect-local-binary`、`/api/plugins/install-local-binary`，不再经过 base64/JSON，去掉约 192MB 有效上限。
- 市场安装改为 host 流式下载到临时文件，单包上限 64MB → 512MB；保留自定义 netFetch/base64 兼容路径。

## [0.9.1] - 2026-12-13

### Fixed

- 注入启动客户端时使用客户端安装目录作为工作目录，避免网易云内嵌 Chromium 把 `debug.log` 写进 ExtraNCM 的 `app/<version>` 目录。
- 旧版本目录改为逐文件清理：单个文件被客户端占用时清掉其余文件，目录留待下次启动重试，不再整目录残留。

## [0.9.0] - 2026-12-13

### Added

- 新增 `/api/snapshot` 管理器快照接口。
- 管理器宿主定时拉取快照并通过 WebView2 `PostWebMessage` 推送给页面，页面静默更新插件、客户端和 Hijack 状态。

### Fixed

- 移除管理器页面 5 秒自动轮询，避免 WebView2 后台第二次 fetch 触发长转圈；自动更新改由宿主侧完成。

## [0.8.4] - 2026-12-13

### Changed

- 管理器提示统一迁移到 Arco `Message`；长错误/多行信息使用 `Notification`，移除自定义 `.ncm-toast` 样式。
- 管理器 API 默认 15 秒超时，避免旧 host 端口失效时刷新按钮永久转圈。
- 修复 React 19 下 Arco 静态 `Message`/`Notification` 不渲染的问题，改用 `useMessage` / `useNotification` hooks。
- 多条 Arco Message 改为纵向堆叠，避免短消息横向挤在一起。
- 同一时刻连续触发的通知改为串行入队，避免 Arco 在首个 Message 挂载前创建多个 fixed wrapper 导致重叠。

### Fixed

- `getSucceededHijacks()` 兼容 BetterNCM 插件：在 slug 标识之外同时返回插件显示名，修复 RefinedNowPlayingNext 只匹配 `RefinedNowPlaying` 而误报“Hijack 错误”。
- 安装器升级时根据现有桌面快捷方式和图标标记自动勾选附加任务，避免每次升级都回到默认未勾选。
- 修复已安装插件 `hasExecutables` 扫描：`entryNames` 数组被当成对象取 key，导致“含外部程序”徽章不显示。
- 本地安装确认弹窗新增依赖缺失提醒；inspect-local 同时返回 `requirements`。
- 启动器校验 runtime 中 host 的 pid 和 `/api/context` 健康状态，自动清理失效 runtime，避免升级后管理器打开旧端口、刷新一直转圈。
- 安装器升级时先调用 `ExtraNCM.exe --stop` 优雅停止 host，再强制关闭仍占用 `node.exe` / `ExtraNCMManager.exe` / `extrancm-helper.exe` 的 ExtraNCM 进程，避免 `node.exe` 被占用导致 DeleteFile 错误 5；不触碰 `cloudmusic.exe`。
- 本地安装 `.plugin` 的请求体上限从 4MB 提高到 64MB，修复 4MB 以上插件（如 ncm-better-mv、jp-furigana）在管理器提示“本地安装失败：Failed to fetch”。
- 对齐包等大文件写入请求体上限提高到 256MB，覆盖 BetterMV 的 99MB 模型分片。
- v1 `betterncm.fs.rename` 补齐，修复 jp-furigana 等插件提示“当前 BetterNCM 缺少文件替换接口”。
- 新增 `/api/fs/writeFileBinary` 流式二进制写入，`betterncm.fs.writeFile` 对 Blob/ArrayBuffer 不再走 base64 JSON；BetterMV 对齐包等大文件不再触发请求体限制。

## [0.8.3] - 2026-12-13

### Fixed

- 插件配置页打开时由管理器宿主直接聚焦网易云窗口；此前 host 侧聚焦在管理器保持前台时可能被 Windows 前台锁拒绝。

## [0.8.2] - 2026-12-13

### Fixed

- 插件旧版配置页打开时自动把网易云切到前台，不再停留在管理器后面。
- 透明/玻璃主题下配置页主题判断：背景透明时按正文颜色亮度选择浅色/深色面板，避免深色面板配深色文字。

## [0.8.1] - 2026-12-13

### Fixed

- 启动遮罩隐藏不再依赖 `requestAnimationFrame`：客户端窗口被管理器遮挡/不可见时 rAF 暂停会导致“正在加载插件…”永久卡住；改为定时器淡出，并增加插件已加载但遮罩未释放的兜底。

## [0.8.0] - 2026-12-12

### Added

- 关于页：版本/版权/许可证、客户端与运行环境、项目链接、数据目录，以及可滚动的开源许可证查看器。
- M2.2 自动更新：`update.json`、检查更新、下载/进度/取消、SHA256 校验、便携版 `current.txt` 切换、安装版 Inno 升级；不提供自动回滚。
- 客户端 CDP 端口自动发现：客户端由其他实例随机端口启动时，管理器可重新附加。
- 更新失败日志：`update-setup.log`、`update-error.txt`，管理器重启后提示。
- 更新成功后延迟清理旧 `app/<version>`、暂存和旧备份目录。

### Changed

- Inno 更新显示进度窗口，不再全程隐藏。
- 静默更新保留用户选择的网易云图标；桌面“网易云音乐（ExtraNCM）”优先使用客户端图标。
- 第三方声明去掉 Markdown 表格，改用普通列表，兼容 Inno/关于页纯文本展示。
- 版本提升到 0.8.0。

### Fixed

- 安装版更新不再由正在运行的 `ExtraNCM.exe` 直接启动 Setup：先复制到临时目录运行，停止该目录下 manager/helper/host，避免 Setup 覆盖自身失败。
- 管理器重启后 WebView2 灰屏/数据目录占用：导航失败和渲染进程失败自动重载，重启前结束管理器并等待 WebView2 释放。
- 关于页底栏“关于”与主菜单样式/贴底对齐。

## [0.7.4] - 2026-12-12

### Fixed

- 管理器窗口在后台/最小化一段时间后 host 自动退出的问题：WebView UI 的 5 秒心跳会被 WebView2 后台节流；管理器宿主现在独立发送 `/api/manager/presence` 心跳。
- WebView2 增加 `--disable-background-timer-throttling`、`--disable-renderer-backgrounding`、`--disable-backgrounding-occluded-windows`，避免后台窗口计时器被暂停。

## [0.7.3] - 2026-12-12

### Fixed

- 修复陈旧 `runtime/host.lock` 的 PID 被系统复用（例如 msedge）后，健康检查失败但 host 仍等待/退出，导致 `npm run manager` 卡住无响应。现在健康检查失败的存活 PID 锁会被清理并重新获取。

## [0.7.2] - 2026-12-11

### Fixed

- 安装器执行 WebView2 Runtime 安装时显示“正在安装…请耐心等待”，避免进度页底部空白。
- 快捷方式改为官方语义：客户端已运行时只恢复/置顶窗口，不重启、不重载；未运行时才启动并注入。支持最小化/托盘窗口恢复。

## [0.7.1] - 2026-12-11

### Added

- 便携版首次启动向导：没有 `client-path.txt` 时启动器打开管理器，自动检测/浏览/手动填写网易云路径并保存。
- 管理器「设置 → 网易云客户端路径」：自动检测、浏览选择、保存后立即生效。
- 管理器前台修复：强制恢复/置顶已有窗口，并支持已有窗口切换到新的 host URL。

## [0.7.0] - 2026-12-11

### Added

- 插件详情：支持包根目录 `CHANGELOG.md` 更新日志（版本行按钮 + Modal），以及 manifest `homepage`/`repository` 与市场 `repo` 的主页/源码链接。
- 本地安装 `.plugin` 统一先显示插件身份确认（名称、作者、版本、slug、文件大小、权限、可执行文件）。

## [0.6.1] - 2026-12-11

### Fixed

- 便携版/安装版补齐 Node.js、fflate、React、React DOM、Arco Design、WebView2 SDK、NAudio 的许可证与 NOTICE；构建缺少许可证时直接失败。
- 修正 Arco Design 许可证文档（MIT，而非 Apache-2.0）。
- 修正便携版 README 中“启动后自动打开管理器”的错误描述。

## [0.6.0] - 2026-12-11

### Added

- M2.0 便携版：`npm run build:portable` 生成内置 Node 的版本化 ZIP 与 `ExtraNCM.exe` 启动器；用户数据继续放在 `%LOCALAPPDATA%\ExtraNCM`。
- M2.1 per-user Inno Setup 安装器：安装到 `%LOCALAPPDATA%\Programs\ExtraNCM`，不需要管理员权限；开始菜单/可选桌面入口；首次安装打开管理器。
- 独立的“网易云音乐（ExtraNCM）”启动入口，不修改公共桌面官方快捷方式；可选使用网易云音乐图标；桌面“ExtraNCM 管理器”入口。
- 安装器“网易云位置”页：自动读取注册表/已有 `client-path.txt`，支持浏览 `cloudmusic.exe`；host 启动时优先使用该路径。
- 安装器/启动器 WebView2 Runtime 检查；GUI 安装使用 Inno `CreateDownloadPage` 下载官方 Evergreen Standalone Installer，显示进度、已下载数据并支持取消；静默安装保留内置 Bootstrapper fallback。
- 管理器长操作遮罩：市场安装/更新/卸载、安装计划、本地安装检查期间显示操作名称、已用时间和慢网络提示，阻止重复操作。
- 请求超时：安装 180 秒、安装计划 90 秒、卸载 60 秒、本地检查 60 秒、本地安装 120 秒；超时后提示操作可能仍在后台进行。
- host 生命周期：客户端退出且管理器关闭后，管理器心跳超过 15 秒未更新，再等 30 秒宽限期后静默退出，释放 Node/helper/热键/插件进程。

### Changed

- 安装器附加任务合并为“创建桌面快捷方式”（管理器 + 网易云入口），并新增可选的“使用网易云音乐图标”任务。
- 长操作遮罩改为 Arco Modal + Spin，沿用 Arco 深色主题、4px 圆角和遮罩层，不再手写独立卡片样式。
- 启动器默认模式启动 host + 客户端；`--manager` 打开管理器；`--stop` 停止 host。

### Fixed

- 修复安装器同时创建两个同名绿色网易云快捷方式的问题；现在只创建一个独立启动入口。
- 修复卸载后快捷方式残留和公共桌面误修改风险：公共桌面原快捷方式不再被接管/备份/恢复。

## [0.5.0] - 2026-12-11

### Added

- v2 受控 UI 层级：`ctx.layers.mount/z`，underlay/content/floating/overlay/modal/toast，每层独立 stacking context。
- 插件 manifest 新增提示性 `incompatibleWith` 声明；本地/市场安装时若冲突插件已安装，管理器显示作者警告（不阻止安装）。

### Changed

- `incompatibleWith` 安装提示增加反向检查和同批安装检查；插件详情页展示作者声明的冲突插件。

### Fixed

- 启动遮罩不再在客户端原始界面首帧后立即消失：改为等待插件加载完成（含 onLoad Promise，最长 3 秒收尾）再淡出，并显示“正在加载插件 n/N…”，避免先看到未套主题的原生界面再静默变化。
- 管理器刷新变慢：插件扫描此前会解压整个 `.plugin` 包来检查可执行文件，15MB 级插件导致每次 `/api/plugins` 数百毫秒；改为只读取 manifest/central directory 文件名，并按文件签名缓存扫描结果（实测冷请求约 420ms→137ms，缓存后约 21ms）。

## [0.4.0] - 2026-12-11

### Added

- v2 语义播放事件：`ctx.events` 的 `song-changed` / `playback-state` / `progress`，共享轮询器、事件隔离与自动退订。
- v2 库导出契约：`library.apiVersion`、`ctx.library.export()`、`ctx.libraries.require/get()`；依赖方必须在 `requirements` 中声明库。
- v2 `ctx.process.spawn` 基础实现：声明二进制、sha256/平台校验、宿主代启、进程生命周期清理。
- v2 外部可执行文件策略：支持 `binaries` + `process.spawn` 声明和未声明文件校验；预留高风险 `exec` 权限；v1 兼容包允许外部程序并显示风险标记。

### Changed

- localStorage 残留提示增加实验性/多插件误判警告，清理按钮改为危险操作，避免用户盲目清理。

### Fixed

- 市场安装含外部可执行文件但无其他权限的插件时，安装确认弹窗被跳过；现在 `hasExecutables` 也会强制打开确认弹窗。
- v1 含外部可执行文件的插件在本地安装/市场安装确认中显示风险提示。

## [0.3.2] - 2026-12-10

### Added

- 管理器增加 v1 插件 localStorage 残留检测：安装前记录 key 基线，卸载时提示用户清理本次新增的残留 key；只处理差异 key，并过滤已知网易云客户端前缀，不碰客户端已有数据。

### 文档

- 补充 v2 插件存储建议：不建议使用客户端 `localStorage`，改用 `ctx.storage` / `ctx.config` / `ctx.fs` / `ctx.secrets`；示例木鱼同步改用 `ctx.storage`。
- 补充开发目录 `plugins_dev/` 的扫描、监听、防抖重载、`noDevReload` 和清理说明。
- 修复文档重组后 `build:examples` 的示例路径。

## [0.3.1] - 2026-12-10

### 修复

- 页面切换时头部两个按钮偶发颜色互换：为条件渲染的搜索框和工具按钮补稳定 key，避免 React 重新挂载错位。
- 管理器窗口匹配改为精确标题，避免 Edge 页面标题包含 `ExtraNCM` 时全局快捷键聚焦到浏览器而不是管理器。
- 去掉注入状态卡片下冗余提示。
- 修复 npm 发布包缺少 `pack.mjs` 导致 `npx extrancm-pack` 失败；发布 `create-extrancm-plugin@0.1.1`。

### 文档

- 文档按 `plugin/`、`framework/`、`quality/`、`compatibility/`、`archive/` 重组，新增当前状态页与链接检查。
- 新增根目录 `AGENTS.md`，面向 LLM coding agent。
- 校对 v1/v2 规范、API 覆盖、边界、兼容状态与示例版本。
- CI 增加文档链接检查。

格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本号遵循 SemVer。

## [0.3.0] - 2026-12-10

本版本把 v2 能力从「规范」推进到可实际使用，并完成一轮 host 性能与实时数据稳定性修复。

### Added

- v2 槽位模型：`slots: ["theme" | "player"]`、主题+播放页组合、启动/安装/启用时槽位冲突处理、管理器分组、v1 `type: theme` 兼容映射。
- v2 插件元数据 `type: "library"` / `userVisible: false`，依赖/库分组与市场类型筛选。
- v2 `client.launch` 受控启动参数：白名单 `--force-device-scale-factor`，由宿主启动客户端时应用；管理器展示参数和冲突。
- v2 `market.sources` 受控插件源：HTTPS-only、ownerSlug、数量限制、插件禁用/卸载自动清理。
- v2 `audio.fft`：可选 helper 通过 WASAPI/NAudio 采集并计算 FFT bins；`ctx.audio.openFFT` 支持 SSE 实时数据、streamId 和 metadata。
- 管理器 v2 徽章与「v2 插件」市场筛选；原生插件依赖阻断（安装计划置灰并说明原因）。
- 插件仓库示例：最上层频谱插件 `spectrum-overlay`，含自动增益、峰值帽和调试浮窗。
- 性能监控：`/api/context.eventLoop`、诊断报告事件循环字段、性能保护测试。
- 文档：`docs/quality/performance.md`、`docs/quality/regression.md`、v2 能力示例、市场/权限/分类状态更新。
- `npm run compat:isolated`：每个插件独立数据目录/host/client 的隔离兼容测试，输出 JSON/Markdown 报告。
- `npm run create:plugin`：v2 插件脚手架（extension/theme/player/combo/library）与 `types/extrancm-plugin.d.ts` 类型声明。
- 独立脚手架包 `packages/create-extrancm-plugin`：`create-extrancm-plugin` + `extrancm-pack`，可脱离 ExtraNCM 仓库生成和打包插件。
- 真实 theme/player/combo 模板：theme 提供启用/强调色/强度表单；player 提供启用/显示进度/显示专辑名/强调色表单；player 模板改为**播放页接管**（仅在 `#vinyl-page-container` 可见时覆盖播放页区域）；生成产物已在真实客户端加载验证。
- 播放页模板修复：覆盖层改为完全不透明；收起时立即隐藏覆盖层，并尝试点击客户端原生 `.close-btn`/标题控件与 Escape，避免“闪一下又出现”。
- `npm run pack:plugin`：manifest 校验 + `.plugin` 打包。
- 新插件开发指南：`docs/plugin/development-guide.md`；v2 API 参考：`docs/plugin/api-reference-v2.md`；打包/上架：`docs/plugin/publishing.md`。
- 文档授权改为 CC BY 4.0：新增 `LICENSE-DOCS`；代码仍为 Apache-2.0。

### Changed

- 插件市场安装计划只在存在真实依赖时展示依赖列表；仅权限确认不再显示安装列表。
- 圆角 API 降级为 v1 兼容占位：始终返回成功，不执行 DWM/PowerShell/helper 操作；v2 不提供。
- 管理器源列表显示插件 owner 标记。
- 版本号提升到 **0.3.0**。

### Fixed

- 修复 v2 FFT 旧 stream 关闭请求误停新 stream（streamId guard）。
- 修复逐帧 HTTP 轮询积压、SSE 数据延迟和 FFT 缓存不同步。
- 修复启动时已启用的多个槽位冲突插件不会自动处理。
- 修复 host 每 3 秒同步执行 `tasklist` 阻塞事件循环（改为异步 + 缓存）。
- 修复 `/api/context` / 客户端状态查询中的同步进程探测阻塞。
- 修复管理器打开/目录/圆角等 PowerShell 同步调用阻塞 host。
- 修复配置页示例 `wooden-fish-page` 缺少 `extrancm:ready` 导致握手超时。
- 修复安装确认框把目标插件描述成“依赖”。
- 修复 `require_restart` 插件安装时被错误触发页面重载，导致 jp-furigana 等插件安装后页面空白/客户端退出。
- 修复进程状态缓存导致客户端重启时 `waitClientExit` 误判，重启失败后不再错误地跳过实际退出检测。

## [0.2.0] - 2026-12-09

本版本完成从「可运行骨架」到「可日常使用的插件框架 + 管理器」的阶段目标：v1 兼容与 v2 规范并行、WebView2 独立管理器、插件市场与配置/诊断闭环。

### Added

**注入与运行时**

- CDP 注入、document-start 注入、断线重连、启动遮罩、页面健康检查、渲染进程崩溃检测与自动恢复。
- hijack：通过 CDP Debugger 改写客户端脚本（版本区间 / URL 前缀 / replace / regex / append / prepend），内置规则 `data/hijack-builtins.json`，`getSucceededHijacks` 查询结果。
- 多 target 注入：主页面 + `orpheus://orpheus/pub/*.html` 其它页面（subApp、桌面歌词、迷你窗等），每个 target 独立运行时与 hijack。
- BetterNCM v1 兼容层：`betterncm.*`、`plugin` 生命周期、`loadedPlugins`、`startup_script`、`hijacks`、`requirements/loadAfter/loadBefore` 稳定拓扑排序、插件热启用/禁用与资源清理。
- v2 插件规范：严格 manifest 校验（slug / semver / 入口 / injects 路径 / config / 权限 / engines）、`injects.Main` 入口、`ctx`（logger / storage / config / http / ncm / services / assets / fs / dispose）、`ctx.fs` 按插件隔离、`config.page` iframe 沙箱、`engines.ncm` / `engines.extrancm` 强制校验。
- 权限模型重构：manifest 声明即申请，安装/更新时确认；安装后不再逐项授权，也不再因未授权阻止加载。v2 运行时只允许调用声明过的能力，v1 仅提示不限制。安装计划/本地安装弹窗展示权限与新增/移除变化；详情改为只读权限列表。
- `engines.api` 校验（当前 API 2.0.0）。
- 示例 `permission-demo` 改为演示安装时权限确认与 `ctx.fs`。
- 示例打包：新增 `npm run build:examples`，把 `docs/plugin-examples` 的 v2 示例输出到 `build/examples/*.plugin`；新增示例索引并明确两个木鱼二选一安装。
- v2 示例插件：`docs/plugin-examples/wooden-fish/` 电子木鱼（schema 配置、`onConfigChange` 热更新、Shadow DOM、音效、计数）；新增 `ctx.onConfigChange`。
- 管理器 schema / 旧版配置提示卡片取消固定最小高度，卡片高度随内容收缩；自定义 `config.page` 仍按全区域布局。
- v2 自定义配置页布局：`config.page` 使用右侧全区域，外层不滚动，内边距/内部滚动由插件页面控制；增加 `wooden-fish-page` 示例。
- 开发期能力：`plugins_dev` 递归监听 + 防抖自动重载、`manifest.noDevReload`、管理器安装本地 `.plugin`。
- API 覆盖：播放状态与控制（`getPlayingSong/getPlaying/getPlayingProgress/play/pause/togglePlay/next/prev`）、歌词控制、原生 `fs`（含二进制、`unzip`、`mountFile/mountDir`、`watchDirectory`）、`app.exec`、helper 提供截图/窗口位置/文件对话框/圆角/悬浮窗/全局热键。
- 稳定性与测试：`npm run smoke` 17 项冒烟回归（含临时 v2 插件端到端）、`npm run soak` 长时间巡检（可自动恢复）、node:test 单元测试、GitHub Actions CI（Node 22/24）。

**管理器与市场**

- 管理器改为 **WebView2 WinForms 独立宿主**（`ExtraNCMManager.exe`），单实例、重复打开聚焦已有窗口；WebView2 进程失败自动 reload。
- 管理器页面：插件 / 配置 / 市场 / 诊断 / 设置；插件列表、搜索、分类、启用开关、详情抽屉、卸载（确认 + 依赖保护）、本地安装、主题单例、依赖与市场来源展示。
- 市场：多插件源、当前源选择、索引缓存与刷新、安装/更新/卸载/回滚、依赖递归安装与成环/缺失检测、主题互斥、安全更新判定、预览图、安装/更新权限确认。
- 配置：manifest `config.schema` 自动表单（含分组、secret/password 字段）、v2 `config.page` 沙箱；v1 旧插件 `onConfig` 兼容保留。
- 诊断/设置：诊断导出 JSON、打开客户端 DevTools、安全模式、全局热键配置、打开插件/数据/管理器目录、以注入模式重启客户端、重载页面、卸载保留备份。
- 全局热键（默认 `Ctrl+Alt+Shift+M`）：helper 全局注册 + 客户端页面 DOM 兜底，设置页修改后 5 秒内生效。

### Changed

- 页面运行时拆分为模块（core / webpack / betterncm / plugins / store / services / ui / config-page 等），由 esbuild 构建为单文件注入。
- 管理器由浏览器 Edge/Chrome app 模式迁移为 WebView2 独立宿主；UI 使用 Vite + React + Arco Design。
- 版本号提升到 **0.2.0**；`engines` / v2 校验失败会在加载前拦截。
- 兼容基线收敛：RefinedNowPlayingNext 3.0.2；MaterialYouTheme 固定 v1.0.4 兼容构建（官方 v1.0.8 设置菜单在 3.1.41 无法渲染）；LyricBar 移出基线，等待插件自身 3.x 适配。
- 运行时 API 从「最小集」补齐到可支撑真实插件的覆盖范围，旧版占位 API（播放状态、截图、文件对话框、`fs.mount*`、hijacks 等）已实现或由 helper 承接。
- 插件变更/手动重载时，启动遮罩显示对应的重载原因文案（如“正在应用插件状态…”）；未识别原因使用通用重载文案。重载前刷新注入配置，避免页面取到旧原因。
- 修复管理器「重载客户端页面」实际已重载但提示“重载失败：客户端未注入”的问题：host 正确等待异步重载结果。
- 修复 Arco Drawer 自动聚焦首个可聚焦元素导致详情打开时向下跳动：关闭 Drawer autoFocus，详情从顶部开始。
- 管理器 schema 表单按 `schema.default` 补齐缺失配置并合并保存，避免空配置显示成关闭/空选项（插件端仍应自行做默认值归一化）。
- 卸载清理流程：默认删除插件文件、配置、权限、密钥、`plugin-data` 与框架缓存的插件存储；新增 `plugin.onUninstall` 供插件清理自定义数据；卸载确认框可勾选保留配置/数据。
- 管理器插件页「安装本地插件」移入列表右上角操作区；配置页底部增加“无配置界面插件不会显示”的提示。
- 修复市场表头与内容错位：去掉自定义 `.arco-table-td` 左右 padding，避免 body 8px 与 header inner 16px 不一致；表格列与表头统一对齐。
- config.page 硬化：`/local/plugins/**` 增加 CSP（禁网络/frame/object）、`nosniff`、`no-referrer`；管理器增加 HEAD 预检、12s 超时、错误提示/重试；save/notify 增加类型/大小校验；插件更新后本地配置页资源按签名重新复制。
- 客户端生命周期加固：重启前等待旧进程退出；并发重启/重载互斥；loader 附加失败关闭旧连接并退避重试，不再每 15 秒重建 loader；context 暴露 attachState/attachError/clientPids；自动恢复最多两次后暂停，等待手动重启。
- 修复市场 Tabs 计数：全部/可更新/已安装改为在当前类型、兼容性、搜索条件下统计，不再把当前选中 Tab 混入分母。
- 市场表格对齐：预览列缩到 72px（标题不换行），插件列增至 292px，所有列左对齐。
- 市场行操作收敛：安装/更新 + 卸载直接展示，不再放「更多」菜单；不兼容更新改为黄色「更新」并走既有兼容确认，状态列显示“更新受限”；预览列加宽。
- 市场表格列宽压缩：预览/插件/版本/作者/状态/操作改为紧凑宽度，默认窗口下不再横向滚动；搜索框缩短为 180px。
- 市场 UI 调整：搜索框收窄以保持筛选栏单行；插件源列表默认折叠到「管理插件源」按钮；插件页移除版本来源副标题，统一统计卡高度。
- 市场筛选重构：顶部仅保留全部/可更新/已安装，类型、兼容性改为筛选栏并支持组合筛选与关键词搜索；市场表格增加类型标签；列表名称下换行显示包名，描述单行截断避免挤压表格；无预览图但有描述时仍可打开文本预览，无图无描述时显示灰色禁用预览按钮；类型/兼容性选项实时显示数量，无结果时显示空状态并提供重置；筛选栏支持默认/名称/版本/已安装优先排序（筛选与排序均不持久化）。
- 客户端内悬浮面板改为默认关闭，放入「设置 → 开发者选项」；框架默认不注入任何可见客户端 UI，入口统一为管理器/全局热键。

### Removed

- 移除 Edge/Chrome app 模式的管理器窗口与对应 profile 逻辑。
- 移除 popup shim、`/local` 的 `window.opener` 注入、LyricBar DOM 锚点等不再需要的兼容代码。
- 通用「插件设置页在客户端内打开」仅保留给 v1 旧插件；v2 插件不再提供旧版 `onConfig` 配置页。

### Known issues / limitations

- 仅支持 Windows + 网易云音乐 3.1.x；3.1.44 尚未复验；不支持 2.x。
- 不支持原生 DLL 插件（`native_plugin`），依赖原生 DLL 的插件无法使用。
- `config.page` 仍是基础沙箱（sandbox iframe + postMessage 保存/通知），复杂自定义交互能力有限。
- 暂无安装器/便携包，运行框架需要 Node.js（>= 20）。
- 权限模型是透明展示 + API 生效点检查，不是安全沙箱；插件属于可信本地代码。
- hijack 与 DOM 兼容依赖客户端内部实现，客户端升级后可能失效，需要更新 `data/` 适配数据与兼容矩阵。
- helper 为可选组件，需要 `npm run build:helper` 构建；缺失时相关 API 返回 `available:false`。
- 管理器宿主首次构建需要联网下载 WebView2 SDK（缓存到 `.cache/`）。
- 不提供去广告、绕过会员/DRM、破解类能力。
