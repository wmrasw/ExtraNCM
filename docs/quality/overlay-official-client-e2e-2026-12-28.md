# 官方客户端真机：helper HTML overlay + page→host 消息（2026-12-28）

目标：补上上一轮未覆盖的一跳——真实注入页经 `loader.evalPage` 收到 `handle.onMessage`。

环境：Windows 11；网易云音乐 **3.1.44.205670**（CDP 9223，`poc/restart-debug.ps1` 启动）；隔离 temp profile 的 `node src/main.mjs --no-launch --keep-alive --port=9223`（hostPort 51681）；dev 插件 `official-overlay-probe`（`permissions:['helper.overlay']`）。

## 结果

- host 日志：`attaching to CDP port 9223` → `attached to orpheus://orpheus/pub/app.html | client 3.1.44.205670` → `[ncm-ui] plugins loaded: 1`。
- 真实客户端页 `window.__overlayClient`：
  - `ok:true`
  - `state:{ok:true,open:true,page:'overlay.html',kind:'page',visible:true,x:100,y:100,width:720,height:230,opacity:0.95,clickThrough:false,hwnd:6427882}`
  - `messages:[{type:'metrics',innerWidth:720,innerHeight:230,dpr:1.5}]` —— 页面 300ms 后 `window.extrancmOverlay.postMessage(metrics)`，经 helper stdout `overlay.message` → main `handleHelperEvent` → `loader.evalPage` → `window.__extrancmV2OverlayDispatch['official-overlay-probe']` → `handle.onMessage`，真机验通。
- 再经 CDP 调 `handle.update({title:'官方客户端 overlay 实机成功 ✓',sub:'loader.evalPage → onMessage 验通'})`，桌面截图确认 helper WebView2 透明卡片覆盖在官方客户端上；截图：`runtime/official-client-overlay.png`（未提交）。
- 关闭后 `/api/helper/status`：`available:true,running:true,lastError:null,owners.overlay:null`，`capabilities.overlayPage:true`。
- 清理：`npm run stop` killed host 22960；停止 cloudmusic；无 extrancm-helper 残留；temp profile 已删。

## 备注

- 官方客户端启动日志出现一条原有页面异常：`[native-rpc] There is already a winhelper.onclose callback...`；未阻断注入（plugins loaded:1、overlay 成功）。与本 overlay 改动无关。
- 本轮没有用真实鼠标点页面按钮；message 走同一条 `postMessage → handle.onMessage` 路径（自动 metrics 消息已验），OO 端按钮点击已单独验证。
- 本轮未做 client 重载/禁用清理真机（此前 host HTTP 路径与 OO 端做过）。
