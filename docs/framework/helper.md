# 伴生助手（helper）

> 可选的原生 Windows 小助手，补齐页面/CEF 做不到的桌面能力；不是通用系统代理。
> 源码：[helper/ExtraNCMHelper.cs](../../helper/ExtraNCMHelper.cs)；host 管理：[src/host/helper.mjs](../../src/host/helper.mjs)、归属/订阅状态机：[src/host/helper-ownership.mjs](../../src/host/helper-ownership.mjs)。
> 稳定性：v2 的 `ctx.host.overlay` / `ctx.audio.openFFT` 为 **Stable 契约**（helper 可选；overlay page 多 owner、旧文本单实例；FFT 多订阅共享采集；能力不承诺），见 [stability.md](../plugin/stability.md) §15。

## 现在能干什么

| 能力 | helper RPC | v2 暴露 / 入口 | v1 / 内部入口 | 限制 |
|---|---|---|---|---|
| 置顶悬浮窗（文本 / HTML） | `overlay.create/update/show/hide/close/setClickThrough` + `overlay.showPage/updatePage/setBounds/setOpacity` | `ctx.host.overlay`：旧 `showText/update/hide/close`；新 `showPage(options)` → handle | v1 `betterncm.host.overlay.*`（含 `setClickThrough`）；其余为底层 RPC | page 多 owner（每 owner 最多 4 个、全局最多 8 个活跃窗口；`id` 独立路由并做 owner 校验）；旧文本 overlay 单实例（已有文本 owner 时阻塞其它 owner 的文本调用）；page 可与旧文本共存；无 id 的旧文本方法只作用于文本 overlay，无 id `close()` 只关闭本 owner 的文本 overlay 与自己的 page 窗口；旧模式单 Label 文本；page 为 WebView2 自定义 HTML（透明 DWM、置顶、整窗点击穿透、bounds/opacity、`window.extrancmOverlay.onData` / `postMessage` / `ready` / `close`（page→host 经 helper stdout 事件 → host → 插件页 `handle.onMessage` / `onReady` / `onClosed` / `onError`））；事件带 `ownerSlug` / `windowId`，`overlay.closed` 新增 `ownerRemaining`；per-monitor-v2 DPI 换算（按目标显示器 DIP；常见混合 DPI 布局，合成测试）；WebView2 runtime 缺失时 showPage reject |
| 音频 FFT（系统输出 / 网易云进程树） | `audio.fft.start/read/stop` | `ctx.audio.openFFT`（`/api/audio/fft` + SSE `/api/audio/fft/stream`） | host 内部 / 诊断 | 一路 helper 采集、多插件/多订阅共享（各自唯一 `streamId`）；采集帧带 `at`/`seq`（helper 0.6.0，FFT 在采集锁外计算）；`meta` 透传 `at/seq/sampleRate/channels/sourceUsed/fallback`，`onError/onClosed`/`getSnapshot`；
| PCM 音频流（`openStream`，与 FFT 共用采集） | `audio.pcm.start/read/stop`（`audio.pcm.read` 返回 base64 Float32LE 块） | `ctx.audio.openStream`（`/api/audio/stream` + SSE `/api/audio/stream/events`） | host 内部 / 诊断 | 需 `audio.stream` 权限；Float32LE、mono/stereo 交错、`chunkMs` 20–250、不重采样（实际 `sampleRate` 上报）；与 FFT 共享采集和 source 仲裁，可同时启停；PCM 采集配置取活跃订阅 max channels/min chunkMs；队列有界（256 块 helper；host 每订阅 24 块，慢消费者丢旧块）；无宿主侧 FFT/波形/RMS；`source:'netease'`（默认）尝试调用 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（含子进程），`source:'system'` 显式捕获系统输出默认设备；进程 loopback 官方最低 Windows 10 build 20348（Windows 11 / Server 2022+），旧系统、缺少客户端/PID、激活或采集失败回退系统 loopback；start/read 结果带 `source`（请求的逻辑 source）、`sourceUsed`（实际来源）、`fallback`、`fallbackReason`；8–256 bins、1–30fps（host 上限；helper 支持到 60）；固定 1024 点 FFT、对数幅度 0–1；要求输出格式为 32-bit float；无输入源/设备选择、无原始 PCM |
| 主屏截图 | `app.captureScreen` | - | v1 `app.takeBackgroundScreenshot()`；host 内部 | 仅主屏；PNG base64；可按 maxWidth 缩放；无单窗口/光标/区域；v2 被识别插件调用会被拒 |
| 网易云窗口外框 | `app.windowRect` | - | v1 `app.getNCMWinPos()`；host 内部 | 按客户端 PID / 进程名 / 标题查找；只返回外框 rect；无客户区/显示器/DPI/最小化状态 |
| 文件选择框 | `app.openFileDialog` | `ctx.fs.pickFile`（v2 走 host 内部调用） | v1 `app.openFileDialog`；管理器选客户端路径 | 单文件；模态；取消返回空路径；v2 被识别插件不能直接调 `app.openFileDialog` |
| 在资源管理器中显示 | `app.openFolder` | - | 管理器打开日志/数据目录 | Shell 选中优先，explorer/cmd 回退 |
| 管理器全局热键 | `hotkey.register/unregister` | - | host 管理器热键 | 仅一个 `RegisterHotKey`；触发时带 token 回调 host；插件热键仍走客户端 `winhelper` |
| 圆角底层方法 | `app.setRoundedCorner` | - | 保留的底层能力 | 页面桥 `app.setRoundedCorner` 当前为兼容 no-op，未接入 |
| 协议/状态 | `ping` / `capabilities` / `quit` | host / `/api/helper/status` | 同左 | 启动后由 host 探测一次 capabilities；helper 版本 `0.6.0`；capabilities 含 `overlayPage`、`audioFft`、`audioFftProcess:true`、`audioFftSources:['netease','system']`、`audioFftFrameMeta:true`、`audioStream:true`、`audioStreamFormat:'f32le'`、`audioStreamMaxChannels:2`、`audioStreamChunkMsMin:20`、`audioStreamChunkMsMax:250`、`overlayPageMaxPerOwner:4`、`overlayPageMaxGlobal:8` |

## 协议与生命周期

- host 按需启动 `helper/bin/extrancm-helper.exe`（可选；缺失时请求报错，插件应降级）；
- 通信为 stdin/stdout 每行一个 JSON：`{id, method, params}` → `{id, ok, result|error}`；helper 不监听网络端口；
- 管理器全局热键通过 helper 的 `RegisterHotKey` 触发；helper 只向 host 传入的本地 URL 带 token POST；
- helper 退出/缺失时：`ctx.audio.openFFT` resolve 为 `{ available:false, error, close }`；`ctx.host.overlay.*` 调用 reject；`ctx.fs.pickFile` reject；截图/窗口外框有调用方回退；系统输出采集要求设备格式为 32-bit float（否则回退失败）；`source:'netease'` 进程 loopback 使用官方示例的 16-bit PCM 44.1kHz 立体声并由 helper 转为 float32 供 FFT；
- helper 运行中被杀/崩溃时：host 释放全部 overlay owner 与 FFT 订阅并停止采集轮询（helper 管理器处理 stdin/子进程错误，不会让 host 崩溃），并向仍存活的 page handle 补发 `onClosed('host')`（loader 不可达/页面已销毁时可能收不到）；重新调用 `openFFT` / `openStream` / overlay 会自动拉起新 helper；插件侧旧 handle 不再可用，应按不可用降级并重新订阅/打开；正在进行的音频流会收到 `onError`/`onClosed('error')`（SSE 终态错误）——helper 退出时 host 释放全部 FFT **与 PCM** 订阅并停止采集轮询；
- `/api/helper/status` 返回 `available` / `running` / `lastError` / `capabilities` / `owners`：
  - `owners.overlay`：`{ text: string|null, pages: { [slug]: count }, pageCount }`；`text` 为当前旧文本 overlay 的 owner slug（无则 `null`），`pages` 为各 owner 的活跃 page 窗口数，`pageCount` 为全局活跃 page 窗口总数；
  - `owners.audioFft`：`{ subscribers: [{ streamId, slug, bins, fps, source }], capture: { bins, fps, source } | null }`；`source` 为请求的逻辑采集源；`capture` 为当前实际共享采集配置（升档后单个订阅离开不降档，直到全部订阅停止；重启采集的短暂窗口可能为 `null` 或仍为旧配置），无活跃订阅时 `capture` 为 `null`；
  - `owners.audioStream`：`{ subscribers: [{ streamId, slug, channels, chunkMs, source }], capture: { channels, chunkMs, source } | null }`；`/api/audio/stream/status` 额外含 `timer`/`busy`/`latestSeq`/`latestError`；
  - helper 0.6.0 音频 RPC：`audio.pcm.start { channels, chunkMs, source, pids? }` / `audio.pcm.read { afterSeq }` / `audio.pcm.stop`；`audio.fft.*` 与 `audio.pcm.*` 共用一路 capture，同一 source；任一输出 stop 仅在另一输出无订阅时真正停止采集；重新配置/停止以 generation/token 丢弃旧回调；
  - `/api/audio/fft/status` 包含 `subscribers`、`capture` 与最新帧状态（`latestAt` / `latestSeq` / `latestAge` / `latestError`）等字段；其中 `capture` 另带 `sourceUsed` / `fallback` / `fallbackReason`。
  - 音频 FFT 帧元数据：`audio.fft.read` 返回 `at`（helper 采集帧 UTC ms，0 表示尚无帧）与递增 `seq`；`StartResult`/`read` 均带 `at/seq`；FFT 计算在采集锁外执行，旧 capture 的迟到回调通过 generation/token 丢弃；host/runtime 的 `meta` 透传见 [api-reference-v2.md](../plugin/api-reference-v2.md)。

## 权限与可调用范围

- v2 插件调用 `/api/helper/rpc` 需要 `helper.overlay`；**被识别的插件（能力票据或带 slug）只允许 `overlay.*` 方法**，调用 `app.captureScreen`、`app.openFileDialog`、`app.openFolder`、`hotkey.register`、`audio.fft.*` 等会直接报错；
- `ctx.host.overlay` 是唯一暴露给 v2 的 overlay 入口：旧 `showText` / `update` / `hide` / `close`，以及 `showPage(options)` → `OverlayPageHandle`（`id`；`update` / `setBounds` / `setOpacity` / `setClickThrough` / `hide` / `show` / `close`）；page 窗口多 owner 并发（每 owner 最多 4 个、全局最多 8 个），`handle.id` 独立路由消息/生命周期，page 控制方法按 owner 校验；旧文本 overlay 单实例，无 id 的旧文本方法只作用于文本 overlay，无 id `close()` 关闭本 owner 的文本 overlay 与全部 page 窗口；page 与 legacy 文本可以共存；`overlay.show` / `overlay.setClickThrough` 顶层 RPC 仅 v1/底层可用（页面 handle 提供控制方法）；`ctx.audio.openFFT` 走独立的 `/api/audio/fft` + `audio.fft` 权限；
- v1 兼容通道只带 host token、不带插件身份：v1 原始 overlay 通道在存在任意 v2 overlay owner（旧文本或 page）时被拒绝，避免覆盖 v2 窗口；没有 v2 overlay owner 时保持原 legacy 行为（v1 为信任模式；语义与限制见 [api-coverage.md](../plugin/api-coverage.md)）；
- 文件选择、截图、窗口、打开目录、管理器热键等由 host 内部直接调用，不经插件 helper 路由；
- `ctx.fs.pickFile` 只把用户主动选择的单文件复制到 `plugin-data/<slug>/imports/`，不向插件暴露源路径。

## 归属与订阅语义（多 owner / 共享采集 / 文本独占）

overlay page 与 FFT 不再按全局单实例独占管理；旧文本 overlay 仍是单实例：

- **overlay page（多 owner）**：`ctx.host.overlay.showPage` 可被多个 v2 插件同时使用；每个 owner 最多 4 个活跃 page 窗口，全局最多 8 个，超出时 `showPage` reject。每个 handle 带独立 `id`，消息/生命周期按窗口隔离；带 `id` 的 page 控制方法（`update` / `setBounds` / `setOpacity` / `setClickThrough` / `hide` / `show` / `close`）由 helper 按 owner 校验，其它 owner 不能关闭/修改该窗口。page 窗口可与 legacy 文本 overlay 共存（不再互斥）；某个插件卸载/禁用/页面重载时只清理它自己的 page 窗口与文本 overlay；`ctx.host.overlay.close()`（无 id）只关闭本 owner 的文本 overlay 与全部 page 窗口，不影响其它 owner；`handle.close()` / 页面 `window.extrancmOverlay.close()` 只关该窗口。
- **legacy 文本 overlay（单实例）**：`showText` / `update` / `hide` / `close`（及底层无 id `overlay.show` / `setClickThrough`）为旧文本接口；同一时间只允许一个 owner 持有文本 overlay。已有文本 owner 时，其它 owner 调用 `showText` / `update` / `hide` / `show` / `setClickThrough` 这些无 id 文本方法（含 `update`）会抛占用错误（`helper.overlay 正被插件 <slug> 占用`），但不影响其打开/操作自己的 page 窗口。无 id 的 `hide()` / `show()` / `setClickThrough()` / `update()` 对 v2 非空 owner 只作用于 legacy 文本 overlay（page 窗口控制必须走带 `id` 的 handle 方法）；无人持有文本 overlay 时 `update()` / `show()` 可创建并占用文本 overlay（沿用旧 `EnsureOverlay` 语义），成功后 `text` owner 归当前 slug；仅 page 的插件调用 `hide()` / `setClickThrough()` 时若文本不存在则直接 no-op（不创建文本窗口、不占用文本槽，分别返回 `{hidden:true}` / `{clickThrough:enabled}`）。无 id 的 `close()` 只关闭本 owner 的旧文本 overlay 与全部 page 窗口，不触碰其它 owner；`hide()` 不释放文本 owner。helper 请求失败/超时不会留下 owner 状态。
- **PCM 流（`openStream`）**：`ctx.audio.openStream` 需要 `audio.stream` 权限；helper 只做采集、声道适配与分块（Float32LE），插件自行做 FFT/波形/节拍；与 FFT 共用采集；`audio.pcm.*` 内部 RPC 的 `pcm` 为 base64；host 每订阅队列有界；源冲突按逻辑 source 跨 FFT/PCM 统一仲裁。
- **FFT（多订阅共享采集）**：`ctx.audio.openFFT` 不再有单实例 owner / 占用错误；帧带采集侧 `at`/`seq`（helper 0.6.0），host 按 `seq` 去重；`onError`/`onClosed`/`getSnapshot` 为增量能力；多个插件、同一插件多次调用可同时订阅，每次获得唯一 `streamId`。所有订阅共享一路 helper 采集；采集配置取活跃订阅请求的最大 bins（≤256）/ 最大 fps（≤30）；新订阅需要更高 bins/fps 时 host 以更高配置重启采集；单个订阅离开不收缩配置，直到所有订阅都停止；每个订阅的数据按请求 bins 平均降采样、按请求 fps 节流后经 SSE 推送（SSE 含 `streamId`）。`close()` / 插件卸载 / 禁用 / 页面重载只移除该插件（该订阅）的订阅；最后一个订阅离开才停止 helper 采集。
- **FFT 采集源（capture 级）**：采集源按请求的**逻辑 source** 比较。已有采集以逻辑 source X 运行时，新订阅请求不同 source 会得到 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource: X, close }`（`activeSource` 为逻辑 source；例如首个订阅请求 `netease` 已回退 `system` 时，第二个订阅请求 `system` 仍与逻辑 source `netease` 冲突）；请求相同 source 则加入共享采集。
- **SSE 订阅**：`GET /api/audio/fft/stream` 必须带 capability token 与 `streamId` 查询参数，只能订阅本插件自己的 stream；由 host 按订阅 fps 调度推送降采样后的 bins；订阅失效或不属于该插件时发送 `available:false` 终态帧并结束 SSE 流。
- **v1 原始通道无身份**：overlay 在存在任意 v2 overlay owner（旧文本或 page）时拒绝 v1 原始通道；没有 v2 overlay owner 时保持 legacy 行为（v1 信任模式）；v1 自己先占用的资源不记录 owner。
- **状态查询**：`/api/helper/status` 的 `owners.overlay` 为 `{ text, pages, pageCount }`，`owners.audioFft` 为 `{ subscribers, capture }`（见上）；`/api/audio/fft/status` 含 `subscribers`、`capture` 与最新帧状态（`latestAt` / `latestAge` / `latestError`），采集配置另带 `sourceUsed` / `fallback` / `fallbackReason`；`capabilities` 暴露 overlay 页面上限与 FFT 来源字段。状态机在 [helper-ownership.mjs](../../src/host/helper-ownership.mjs)，单测 [helper-ownership.test.mjs](../../test/helper-ownership.test.mjs)。

## 已知限制 / 暂不补的功能

- 截图只支持主屏；FFT 只支持 `source:'netease'`（网易云客户端进程树 loopback）与 `source:'system'`（全系统输出）两种来源；`openStream` 提供 PCM（Float32LE，mono/stereo）但不重采样，不提供麦克风/任意进程/设备选择；宿主不预计算波形/RMS/节拍；
- **进程 loopback（`source:'netease'`，默认）**：使用 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（包含目标进程树），其它应用音频被排除；官方最低要求 Windows 10 build 20348（Windows 11 / Server 2022+）。更旧的 Windows、缺少客户端/PID、PID 不存在或不可验证（存活校验失败）、激活或采集失败时，helper 回退到全系统 loopback，结果通过 `sourceUsed:'system'`、`fallback:true` 与 `fallbackReason` 告知（如 `no client pids` / `client pids not running`）；不会把未验证/已退出的 PID 当作 netease 成功。限制：只捕获目标进程树；目标没有活跃渲染流时输出静音；独占模式/受保护流可能无法捕获；客户端重启后 PID 变化：当前未实现自动重绑，进程 loopback 失效时流收到 `onError`/`onClosed('error')`，插件应重新 `openFFT`/`openStream` 或降级；host 会把 cloudmusic PID 列表传给 helper，由 helper 做存活校验并解析根进程树（受限 Toolhelp 快照下只从已验证存活的候选中按启动时间选择，完整快照下按进程树关系选择）。`source:'system'` 显式捕获全系统输出（之前的行为）；
- 旧文本 overlay 只有单行/文本样式（Label）；`showPage` 自定义 HTML 是独立 WebView2 窗口（多 owner；每 owner 最多 4 个、全局最多 8 个，支持 page→host 消息与生命周期）；仍未做锚定网易云窗口、独占全屏 topmost、复杂非对齐跨屏布局；
- `showPage` 需要 WebView2 Runtime（SDK 1.0.4370.26；`build:helper` 会把 3 个 DLL 放进 `helper/bin`）；缺失时 showPage reject、旧 Label 文本 overlay 不受影响；helper `capabilities` 含 `overlayPage:true`、`overlayPageMaxPerOwner:4`、`overlayPageMaxGlobal:8`；
- WebView2 用户数据目录默认 `%LOCALAPPDATA%\ExtraNCM\helper-webview2`，失败时回退 app 的 `runtime/helper-webview2` 再回退 `%TEMP%\ExtraNCM-helper-webview2`；可用 `EXTRANCM_HELPER_WEBVIEW_DIR` 覆盖（测试/排障）；
- helper 使用 `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)`；按目标显示器有效 DPI 做 DIP↔物理像素换算，混合 DPI 常见相邻布局用主屏为根的显示器树建立 DIP 坐标（多屏为合成测试，未实机多屏复核；跨屏 WM_DPICHANGED 动态切换仍建议复核）；
- 不提供任意命令执行、注册表/开机启动/计划任务、输入 hook、窗口注入、网络监听、托盘/热键第二套实现；
- 新能力需有真实插件需求，且保持 helper 可选、可缺失降级；不为单个界面偏好堆参数。

## 相关

- 稳定性分级：[stability.md](../plugin/stability.md)
- 权限模型：[permissions.md](../plugin/permissions.md)
- v2 API：[api-reference-v2.md](../plugin/api-reference-v2.md) 的 `ctx.host.overlay` / `ctx.audio.openFFT`
- 边界原则：[boundary.md](boundary.md)
