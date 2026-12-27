# overlay 生命周期事件 + page 主动关闭（2026-12-28，Unreleased）

状态：已实现并实机验证；**不在 1.1.24 / adapter 0.2.0-alpha.3 内**，等待下一版。

## 新增

- `handle.onReady(fn)`：页面 `window.extrancmOverlay.ready()` → host；ready 状态粘性，注册前已 ready 会立即回调。
- `handle.onClosed(reason)`：`plugin`（handle.close / 顶层 close）、`page`（页面 close）、`host`（disable/reload/quit 等清理）、`crashed`（renderer/WebView2 process gone）。已关闭会立即回调。
- `handle.onError({message})`：WebView2/Electron renderer process failure；最后一次 error 粘性补发。`showPage` 加载失败仍是 Promise reject，不走 onError。
- `window.extrancmOverlay.close()`：页面请求关闭自己的 overlay，触发 `onClosed('page')`。
- page/host/lifecycle 共用一个 `__extrancmV2OverlayDispatch[slug]` 派发器（参数 data、kind）；ready/closed/error 状态在 bootstrap 闭包中缓存。
- main helper：`overlay.ready` / `overlay.closed` / `overlay.error` stdout 事件 → `handleHelperEvent` → `loader.evalPage`；`helperOwnership.releaseOverlay(slug)` 处理 page 主动关闭后的 owner 释放；`overlay.close` 支持 reason。
- OO：preload `ready` / `close` IPC → service `onLifecycle` → main executeJavaScript；`close(reason)` / `stopSlug/stopAll` 透传原因；首开 720 DIP 归一保留。

## 实机 / 单测

- OO 0.22.4：lifecycle probe，`showPage` 时页面先 `ready()`（此时 handle 尚未返回）→ 注册 `onReady` 后 `window.__life.ready=1`。
- OO 页面调用 `window.extrancmOverlay.close()` → CDP target 消失，`window.__life.closed=['page']`；reload 后新 showPage 正常，`handle.close()` → `closed=['plugin']`。
- direct helper：页面 `ready()` + 400ms 后 `close()` → stdout 唯一 2 条事件：`overlay.ready {ownerSlug}`、`overlay.closed {ownerSlug,reason:'page'}`（无循环）。
- 未做 `onError` 的 live crash 注入（单测覆盖 service 的 render-process-gone 事件与 bootstrap 状态）。
- 测试：main **295 pass**（292+3），adapter **92 pass**（90+2）。
