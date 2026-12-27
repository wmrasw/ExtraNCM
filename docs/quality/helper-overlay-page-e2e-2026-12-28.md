# main helper：自定义 HTML overlay 页面端到端（2026-12-28）

状态：**已实现**。与 OO Electron 的 `ctx.host.overlay.showPage` / handle 对齐；旧 `showText/update/hide/close` 保留。补充 page→host `postMessage` ↔ `handle.onMessage`，跨宿主几何一致性见 [overlay-parity-2026-12-28.md](overlay-parity-2026-12-28.md)。共享提案见 [overlay-window-proposal.md](../plugin/overlay-window-proposal.md)。

## 落地内容

- `helper/WebOverlayForm.cs`：WinForms `Form` + 微软 WebView2 控件
  - 无边框、topmost、`WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE`、`ShowWithoutActivation`
  - `DwmExtendFrameIntoClientArea(-1)` + `WebView2.DefaultBackgroundColor=Transparent` + 透明 HTML
  - 顶层 Form 的 `WS_EX_LAYERED|WS_EX_TRANSPARENT` 点击穿透（+ `SetLayeredWindowAttributes`）
  - `AddScriptToExecuteOnDocumentCreatedAsync` 注入 `window.extrancmOverlay.onData/ready` 共享 shim；`PostWebMessageAsJson` 推数据
  - x/y/width/height 以 DIP 进入，按 `GetDpiForSystem()` 换算成物理像素；`Screen` workArea 钳制
- `helper/ExtraNCMHelper.cs`：新 RPC `overlay.showPage/updatePage/setBounds/setOpacity`；`overlay.close/hide/show/setClickThrough` 在页面模式/旧文本模式间分派；`capabilities.overlayPage=true`；旧 Label 文本路径保留
- `scripts/build-helper.mjs`：从 WebView2 NuGet 1.0.4370.26 提取 Core/WinForms/Loader 三个 DLL 到 `helper/bin`（~938KB）；csc 引用两个 managed DLL
- `src/main.mjs`：`helperCall` 拦截 `overlay.showPage`：用 `resolveOverlayPage` 校验插件包内 .html/.htm 相对路径 → 生成 `http://127.0.0.1:<hostPort>/local/plugins/<slug>/...` URL；`timeoutMs=60000`
- `src/shared/overlay-page.mjs`：page 路径/URL 纯校验（拒绝对路径、`..`、外部 URL、非 HTML、slug 非法、文件不存在）
- `src/page/runtime/plugins.js`：`ctx.host.overlay.showPage(options)` 返回 handle
  - `state, update(data), setBounds(partial), setOpacity, setClickThrough, hide, show, close`
- `types/extrancm-plugin.d.ts`：`ExtraNCMOverlayPageOptions/State/Handle` 与 `showPage` 类型
- UDF 默认 `%LOCALAPPDATA%\ExtraNCM\helper-webview2`；失败时依次回退 `<app>/runtime/helper-webview2`、`%TEMP%\ExtraNCM-helper-webview2`；`EXTRANCM_HELPER_WEBVIEW_DIR` 可覆盖（测试/排障）；成功后同一 helper 进程复用 `CoreWebView2Environment`

## 实机验证

### 1. 隔离 main host 的完整 host→helper→page 链路

用临时 profile 启动 `node src/main.mjs --no-launch --keep-alive`，dev 插件 `overlay-host-probe` 声明 `helper.overlay`；直接 POST `/api/helper/rpc`（slug 走权限扫描）调用：

- `overlay.showPage {page:'overlay.html', x:100,y:100,width:720,height:230,opacity:0.95,data:{...}}` → 200，`{ok:true,kind:'page',visible:true,x:100,y:100,width:720,height:230,opacity:0.95,hwnd:9770482}`
- `overlay.updatePage {data:{title:'host → helper 数据更新成功 ✓',...}}` → 200；桌面截图确认 `window.extrancmOverlay.onData` 收到并更新了卡片标题
- `overlay.setBounds {x:120,y:120,width:760,height:240}` → 返回 760×240@120,120
- `overlay.setOpacity {opacity:0.85}` → 0.85；`setClickThrough true → true → false`
- `overlay.hide` visible:false → `overlay.show` visible:true → `overlay.close` `{closed:true}`
- **非法页面被拒**：`overlay.showPage {page:'../package.json', url:'http://evil.test/x.html'}` → `{ok:false,error:'非法 overlay 页面路径'}`（未触达 helper）
- 结束时 `/api/helper/status` → `available:true,running:true,lastError:null,owners.overlay:null`

截图（runtime，未提交）：`runtime/helper-main-host-e2e.png`。可见透明圆角卡片，标题「host → helper 数据更新成功 ✓」。

### 2. 生产 helper 直连（不经 main host）

- 新 helper exe（48,640B）在 DSH 沙箱的 `%LOCALAPPDATA%\ExtraNCM\helper-webview2` 上遇到 WebView2 `CreateCoreWebView2ControllerAsync` HRESULT `0x800700AA`；自动回退到 app `runtime/helper-webview2` 后成功（同一逻辑 1.5× DPI：请求 720×230 DIP → 物理 1080×345）。
- 连续两次 showPage（close 后重新 open）复用同一 env 成功：第一次 720×230@80,80 → bounds 760×240@120,120 → opacity .85 → clickThrough true/false → hide/show → close；再次 480×180 打开成功。
- override 路径 `runtime/helper-webview2-prod-test` 同样成功，`window.extrancmOverlay.onData` 收到初始/更新两条数据并显示「数据实时推入成功 ✓」。
- 旧文本路径回归：`overlay.create` → `hwnd:6294220,visible:true,left:100,top:100,width:400,height:80` → `overlay.close`；capabilities 含 `overlayPage:true`。

### 3. 自动测试

- 新增：`test/overlay-page.test.mjs`（路径/URL 校验 + dispatch expression）、`test/helper-overlay-page.test.mjs`（runtime/RPC/打包/DWM/DIP/UDF/消息静态契约）；main **292 pass**（原 286 +6），adapter **90 pass**。

## 已知限制

- 单窗口、单 owner；`setClickThrough(true)` 时整窗穿透（透明像素也不单独放行）。
- page→host 消息：helper 发送 `overlay.message` stdout 事件（`dataJson` + `ownerSlug`），main `handleHelperEvent` 经 `loader.evalPage` 调 `window.__extrancmV2OverlayDispatch[slug]`；OO 走 preload IPC → main → executeJavaScript 同一 dispatch 表；JSON-only、onMessage 注册前最多缓 100 条。若 loader 未 attach，main 日志会写 `overlay message skipped`（best-effort）。
- DIP 换算是系统级 DPI（`GetDpiForSystem`）；混合 DPI 多屏未精细适配；独占全屏游戏上 topmost 不保证。
- WebView2 首实例约 ~96MB 内存（FullWidget M0 报告）；只在 showPage 时启动；WebView2 runtime 缺失时 showPage reject。
- 上述 DSH 沙箱 UDF 回退路径是为本地验证；正常用户环境应走默认 LocalAppData 路径。
- 自动测试未做真实像素/鼠标穿透（见 [helper-webview2-overlay-spike-2026-12-28.md](helper-webview2-overlay-spike-2026-12-28.md) 的实机证据）。

## page→host 消息（2026-12-28 补充）

- direct helper：测试页 `setTimeout(() => window.extrancmOverlay.postMessage({type:'hello', n:7}), 700)` → stdout 收到
  `{"event":"overlay.message","data":{"dataJson":"{\"type\":\"hello\",\"n\":7}","ownerSlug":"test-owner"}}`。
- OO 实机：同一 probe 页 `setTimeout(metrics postMessage,300)` 与按钮点击 `postMessage({type:'click',n:1})` 均到插件 `handle.onMessage`：main `window.__parity.messages` 从 `[metrics]` 变为 `[metrics, click]`，最后一条 `{type:'click',n:1}`；早到消息缓存与 unsubscribe 有单测。
- main host 的 helper 事件解析 + dispatch expression 已接（`handleHelperEvent` / `loader.evalPage`）；**随后官方客户端 3.1.44.205670 真机已验通**：见 [overlay-official-client-e2e-2026-12-28.md](overlay-official-client-e2e-2026-12-28.md)。
