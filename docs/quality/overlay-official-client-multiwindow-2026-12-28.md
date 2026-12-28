# 官方客户端多窗口主链路 E2E（2026-12-28，1.1.25）

目标：补上 1.1.25 发布前的验证缺口——**官方客户端 3.1.44.205670 上 main host → helper → loader.evalPage → bootstrap 的 windowId 路由 / 生命周期 / owner 释放**此前只在 OO 0.22.4 与 helper 直连验证过。

## 环境

- Windows 11；网易云音乐 **3.1.44.205670**，CDP 9223（`poc/restart-debug.ps1`）。
- 隔离 `LOCALAPPDATA` 的 main host：`node src/main.mjs --no-launch --keep-alive --port=9223 --plugins-dev-dir=<temp>/plugins_dev`，hostPort 65331。
- helper WebView2 UDF：`EXTRANCM_HELPER_WEBVIEW_DIR=<repo>/runtime/official-mw-e2e/helper-webview2`。
- dev 插件 `official-mw-probe`（`manifest_version:2`、`permissions:['helper.overlay']`、Main 注入）：`onLoad` 连续两次 `showPage`（x120/180、y120/180、420×130），为每个 handle 注册 `onMessage/onReady/onClosed/onError`；页面 `onData` 自动回传 echo，收到 `{close:true}` 时调用 `window.extrancmOverlay.close()`。
- 日志：`attached to orpheus://orpheus/pub/app.html | client 3.1.44.205670 | hijack off`；`plugins loaded: 1`。

## 结果

1. 两个窗口同时打开：`window.__omw.ok=true`，ids `w1/w2`，`ready=['w1','w2']`，state 的 windowCount 1→2；`/api/helper/status` → `available:true, running:true, lastError:null, capabilities.overlayPage:true, version:0.4.0, owners.overlay:'official-mw-probe'`。
2. 初始消息已按窗口路由：`__omw.messages` = `[['w1',{hello:true}],['w1',{echo:'official window 0',index:0}],['w2',{hello:true}],['w2',{echo:'official window 1',index:1}]]`。
3. `windows[0].update({title:'updated window 0'})` → 只新增 `['w1',{echo:'updated window 0',index:0}]`（w2 没有新消息）；返回 windowCount=2。
4. `windows[0].close()` → `{closed:true,closedCount:1,remaining:1}`；`__omw.closed=[['w1','plugin']]`；owner 仍是 `official-mw-probe`（关一个窗口不释放 owner）。
5. `windows[1].update({title:'updated window 1'})` 成功（windowCount=1），新增 w2 echo；随后 `windows[1].update({close:true})` → 页面 `window.extrancmOverlay.close()` → `closed=[['w1','plugin'],['w2','page']]`；owner 变为 `null`。
6. 全部释放后通过 `window.__omw.ctx.host.overlay.showPage(...)` 重开 → `id:'w3'`、state 正常（windowCount=1）；`w3.close()` 返回 `{closed:true,closedCount:1,remaining:0}`；owner 再次为 null。
7. 全程 `__omw.errors=[]`；未做 onError 真机崩溃注入。

## 备注

- 官方客户端原有页面异常 `[native-rpc] There is already a winhelper.onclose callback...` 仍出现，未阻断注入/overlay（与此前单窗口 E2E 一致）。
- 原单窗口官方客户端 E2E：[overlay-official-client-e2e-2026-12-28.md](overlay-official-client-e2e-2026-12-28.md)。
- 清理：`npm run stop`；停止 cloudmusic；无 extrancm-helper 残留；临时 profile / dev 插件 / helper UDF 已删；OO 0.22.4 baseline 仍运行。
