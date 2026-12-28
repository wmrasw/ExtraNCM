# 伴生助手（helper）

> 可选的原生 Windows 小助手，补齐页面/CEF 做不到的桌面能力；不是通用系统代理。
> 源码：[helper/ExtraNCMHelper.cs](../../helper/ExtraNCMHelper.cs)；host 管理：[src/host/helper.mjs](../../src/host/helper.mjs)、单实例归属：[src/host/helper-ownership.mjs](../../src/host/helper-ownership.mjs)。
> 稳定性：v2 的 `ctx.host.overlay` / `ctx.audio.openFFT` 为 **Stable 契约**（helper 可选、单实例独占、能力不承诺），见 [stability.md](../plugin/stability.md) §15。

## 现在能干什么

| 能力 | helper RPC | v2 暴露 / 入口 | v1 / 内部入口 | 限制 |
|---|---|---|---|---|
| 置顶悬浮窗（文本 / HTML） | `overlay.create/update/show/hide/close/setClickThrough` + `overlay.showPage/updatePage/setBounds/setOpacity` | `ctx.host.overlay`：旧 `showText/update/hide/close`；新 `showPage(options)` → handle | v1 `betterncm.host.overlay.*`（含 `setClickThrough`）；其余为底层 RPC | owner 全局单实例；同 owner 最多 4 个 page 窗口（id 独立路由）；旧模式单 Label 文本；新模式 WebView2 自定义 HTML（透明 DWM、置顶、整窗点击穿透、bounds/opacity、`window.extrancmOverlay.onData` / `postMessage` / `ready` / `close`（page→host 经 helper stdout 事件 → host → 插件页 `handle.onMessage` / `onReady` / `onClosed` / `onError`））；仅最后一个窗口关闭时释放 owner；per-monitor-v2 DPI 换算（按目标显示器 DIP；常见混合 DPI 布局，合成测试）；WebView2 runtime 缺失时 showPage reject |
| 系统音频 FFT | `audio.fft.start/read/stop` | `ctx.audio.openFFT`（`/api/audio/fft` + SSE `/api/audio/fft/stream`） | host 内部 / 诊断 | WASAPI loopback（仅系统输出默认设备）；8–256 bins、1–30fps（host 上限；helper 支持到 60）；固定 1024 点 FFT、对数幅度 0–1；要求输出格式为 32-bit float；单路全局；无输入源/设备/进程选择、无原始 PCM |
| 主屏截图 | `app.captureScreen` | - | v1 `app.takeBackgroundScreenshot()`；host 内部 | 仅主屏；PNG base64；可按 maxWidth 缩放；无单窗口/光标/区域；v2 被识别插件调用会被拒 |
| 网易云窗口外框 | `app.windowRect` | - | v1 `app.getNCMWinPos()`；host 内部 | 按客户端 PID / 进程名 / 标题查找；只返回外框 rect；无客户区/显示器/DPI/最小化状态 |
| 文件选择框 | `app.openFileDialog` | `ctx.fs.pickFile`（v2 走 host 内部调用） | v1 `app.openFileDialog`；管理器选客户端路径 | 单文件；模态；取消返回空路径；v2 被识别插件不能直接调 `app.openFileDialog` |
| 在资源管理器中显示 | `app.openFolder` | - | 管理器打开日志/数据目录 | Shell 选中优先，explorer/cmd 回退 |
| 管理器全局热键 | `hotkey.register/unregister` | - | host 管理器热键 | 仅一个 `RegisterHotKey`；触发时带 token 回调 host；插件热键仍走客户端 `winhelper` |
| 圆角底层方法 | `app.setRoundedCorner` | - | 保留的底层能力 | 页面桥 `app.setRoundedCorner` 当前为兼容 no-op，未接入 |
| 协议/状态 | `ping` / `capabilities` / `quit` | host / `/api/helper/status` | 同左 | 启动后由 host 探测一次 capabilities；版本见 `capabilities.version` |

## 协议与生命周期

- host 按需启动 `helper/bin/extrancm-helper.exe`（可选；缺失时请求报错，插件应降级）；
- 通信为 stdin/stdout 每行一个 JSON：`{id, method, params}` → `{id, ok, result|error}`；helper 不监听网络端口；
- 管理器全局热键通过 helper 的 `RegisterHotKey` 触发；helper 只向 host 传入的本地 URL 带 token POST；
- helper 退出/缺失时：`ctx.audio.openFFT` resolve 为 `{ available:false, error, close }`；`ctx.host.overlay.*` 调用 reject；`ctx.fs.pickFile` reject；截图/窗口外框有调用方回退；FFT 输出格式非 32-bit float 时 start 失败；
- `/api/helper/status` 返回 `available` / `running` / `lastError` / `capabilities` / `owners`（`{ overlay, audioFft }`）。

## 权限与可调用范围

- v2 插件调用 `/api/helper/rpc` 需要 `helper.overlay`；**被识别的插件（能力票据或带 slug）只允许 `overlay.*` 方法**，调用 `app.captureScreen`、`app.openFileDialog`、`app.openFolder`、`hotkey.register`、`audio.fft.*` 等会直接报错；
- `ctx.host.overlay` 是唯一暴露给 v2 的 overlay 入口：旧 `showText` / `update` / `hide` / `close`，以及 `showPage(options)` → `OverlayPageHandle`（`id`；`update` / `setBounds` / `setOpacity` / `setClickThrough` / `hide` / `show` / `close`）；同 owner 最多 4 个 page 窗口，`handle.id` 独立路由消息/生命周期，所有窗口关闭才释放 owner；page 与 legacy 文本不混用；`overlay.show` / `overlay.setClickThrough` 顶层 RPC 仅 v1/底层可用（页面 handle 提供控制方法）；`ctx.audio.openFFT` 走独立的 `/api/audio/fft` + `audio.fft` 权限；
- v1 兼容通道只带 host token、不带插件身份，保持原始行为（v1 为信任模式；语义与限制见 [api-coverage.md](../plugin/api-coverage.md)）；
- 文件选择、截图、窗口、打开目录、管理器热键等由 host 内部直接调用，不经插件 helper 路由；
- `ctx.fs.pickFile` 只把用户主动选择的单文件复制到 `plugin-data/<slug>/imports/`，不向插件暴露源路径。

## 单实例归属（独占）

helper 的悬浮窗和 FFT 都是全局单例；从 v2 的 owner 视角按**独占**处理：

- **overlay**：第一个通过 v2 调用 `overlay.*` 的插件成为 owner；其它插件调用抛错/返回 `helper.overlay 正被插件 <slug> 占用`；owner `overlay.close()`、插件卸载/禁用/页面重载后自动释放（host 同时关闭 helper 悬浮窗）；owner 调 `overlay.hide()` 不会释放占用；
- **FFT**：`ctx.audio.openFFT` 首次成功 `start` 的插件成为 owner；第二插件 start 得到 `{ available:false, busy:true, owner:'<slug>', error:'audio.fft 正被插件 <slug> 占用…', close }`（v2 封装保留 `busy`/`owner`）；只有 owner 能订阅 `/api/audio/fft/stream`；`close()` / 插件卸载自动停止采集并释放；
- owner 信息可在 `/api/helper/status` 的 `owners: { overlay, audioFft }` 查看；状态机在 [helper-ownership.mjs](../../src/host/helper-ownership.mjs)，单测 [helper-ownership.test.mjs](../../test/helper-ownership.test.mjs)；
- v1 原始通道无身份：owner 为空时允许；已有 v2 owner 时会被拒绝，避免 v1 覆盖 v2 的悬浮窗/FFT；v1 自己先占用的资源不记录 owner（v1 信任模式）。

## 已知限制 / 暂不补的功能

- 只支持主屏截图与**系统输出** loopback；不提供麦克风、应用/进程级捕获、设备选择、原始波形；
- 旧文本 overlay 只有单行/文本样式（Label）；`showPage` 自定义 HTML 是独立 WebView2 窗口（同 owner 最多 4 个，支持 page→host 消息与生命周期）；仍未做锚定网易云窗口、独占全屏 topmost、复杂非对齐跨屏布局；
- `showPage` 需要 WebView2 Runtime（SDK 1.0.4370.26；`build:helper` 会把 3 个 DLL 放进 `helper/bin`）；缺失时 showPage reject、旧 Label 文本 overlay 不受影响；helper `capabilities` 新增 `overlayPage:true`；
- WebView2 用户数据目录默认 `%LOCALAPPDATA%\ExtraNCM\helper-webview2`，失败时回退 app 的 `runtime/helper-webview2` 再回退 `%TEMP%\ExtraNCM-helper-webview2`；可用 `EXTRANCM_HELPER_WEBVIEW_DIR` 覆盖（测试/排障）；
- helper 使用 `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)`；按目标显示器有效 DPI 做 DIP↔物理像素换算，混合 DPI 常见相邻布局用主屏为根的显示器树建立 DIP 坐标（多屏为合成测试，未实机多屏复核；跨屏 WM_DPICHANGED 动态切换仍建议复核）；
- 不提供任意命令执行、注册表/开机启动/计划任务、输入 hook、窗口注入、网络监听、托盘/热键第二套实现；
- 新能力需有真实插件需求，且保持 helper 可选、可缺失降级；不为单个界面偏好堆参数。

## 相关

- 稳定性分级：[stability.md](../plugin/stability.md)
- 权限模型：[permissions.md](../plugin/permissions.md)
- v2 API：[api-reference-v2.md](../plugin/api-reference-v2.md) 的 `ctx.host.overlay` / `ctx.audio.openFFT`
- 边界原则：[boundary.md](boundary.md)
