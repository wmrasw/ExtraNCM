# helper WebView2 overlay 可行性 spike（2026-12-28）

> 只写 `runtime/helper-webview2-spike/`（未提交、未改生产代码）。本记录保留结论与复现入口，供 main 侧正式实现参考。**后续已生产实现**：见 [helper-overlay-page-e2e-2026-12-28.md](helper-overlay-page-e2e-2026-12-28.md)。

## 结论

**可行。** 用 .NET Framework `csc` 编译的 WinForms `Form` + `Microsoft.Web.WebView2.WinForms.WebView2` 已实机跑通无边框置顶窗口、透明背景 + CSS 圆角、自定义 HTML/JS、点击穿透切换、Form.Opacity、不抢焦点、关闭清理。

环境：Windows 11 build 10.0.26300.10253；WebView2 Runtime 159.0.4402.78；SDK 1.0.4370.26；x64；DPI 144（150%）。

## 已验证

| 能力 | 结果 | 关键做法 / 证据 |
|---|---|---|
| 无边框置顶 | OK | `FormBorderStyle=None` + TopMost + `WS_EX_TOOLWINDOW\|WS_EX_NOACTIVATE`；`ExStyle=0x08010088`；同 rect 非 topmost 窗口置前后 `WindowFromPoint` 仍是 overlay 的 WebView2 HWND |
| 自定义 HTML | OK | `NavigateToString`；`window.chrome.webview.postMessage` 收到 ready/click/heartbeat |
| 透明 + 圆角 | OK | `DefaultBackgroundColor=Transparent` + `Form.BackColor=Black` + `DwmExtendFrameIntoClientArea(-1)` + HTML transparent；截图像素确认圆角外可透出 checker；只设 WebView2 透明不够 |
| 点击穿透 | OK | 只改顶层 Form：`WS_EX_LAYERED\|WS_EX_TRANSPARENT` + `SetLayeredWindowAttributes(0,255,LWA_ALPHA)`；**不需要动 WebView2 子 HWND**；真实 SendInput：off→WebView JS click=1/catcher=0；on→JS 不变/catcher 收到 2 个事件；off again→JS=2。可逆 |
| 不抢焦点 | 跨进程场景 OK | `ShowWithoutActivation=true` + `WS_EX_NOACTIVATE`；独立进程 catcher 为前台时，显示/点击 overlay 后 GetForegroundWindow 仍为 catcher。注意 `Form.Activated` 仍触发 1 次，不能用它判断是否抢焦 |
| 透明度 | OK | `Form.Opacity` 0.85→layered alpha 216；0.5→127；卡片像素随 alpha 变化；1.0 移除 LAYERED |
| 关闭清理 | OK | Form.Close→IsDisposed；WebView2 browser process 264–294ms 内退出；UDF 目录删除成功；无 OverlaySpike 残留 |
| 窗口 owner | 注意 | `GetWindow(GW_OWNER)` 是 WinForms 的 6×6 隐藏任务栏 owner，不是 helper HiddenForm；`Form.Owner` 为 null |

## 踩坑

1. **透明必须有 DWM extend**（只设 WebView2 透明背景不足）。
2. **DPI 144**：480 物理 px = 320 CSS px；按 480 CSS 排版会裁切；生产要做 DIP 换算/响应式。
3. 点击穿透需保证 layered 且已经 `SetLayeredWindowAttributes`；整窗穿透可逆，但透明像素本身不穿透。
4. `Form.Activated` 不可靠；lastError=183 是残留，不表示失败。
5. 结果依赖 **WinForms Form + WebView2 控件** 就够本场景；未走 NativeWindow + CoreWebView2Controller。全屏游戏、多屏、其他 DPI、长跑、多 overlay 未测。
6. 不复用 `helper/ExtraNCMHelper.cs` 的 Label overlay；这是独立新窗口 + WebView2。

## 生产集成最小步骤

1. `scripts/build-helper.mjs` 引用 WebView2 Core/WinForms（复用 build/manager-host 或 .cache 的 1.0.4370.26）并复制 3 个 DLL（x64）；缺 WebView2 Runtime 时回退现有 Label overlay 或返回 unavailable。
2. helper 新增 WebView overlay 宿主（无边框/TopMost/NOACTIVATE/DWM extend/WebView2 透明），用共享 `CoreWebView2Environment`；`NavigateToString` 或宿主 URL + WebMessageReceived。
3. 现有 `overlay.*` RPC 扩展为 page 模式；`setClickThrough` 改顶层 ExStyle；Opacity 用 Form.Opacity；关闭清理 UDF。
4. **先把共享 API/页面协议在 main helper 实现，再发布 OO 的 overlay 页面扩展**（用户要求官方客户端优先、不能只有 OO 版）。
5. 真机回归点击穿透、透明度、置顶、残留进程后再合入。

复现（源仍在 `runtime/helper-webview2-spike/`，未提交）：

```
powershell -NoProfile -ExecutionPolicy Bypass -File runtime\helper-webview2-spike\build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File runtime\helper-webview2-spike\run.ps1 -scenario basic -timeoutSec 90
powershell -NoProfile -ExecutionPolicy Bypass -File runtime\helper-webview2-spike\run.ps1 -scenario clickthrough -timeoutSec 100
```
