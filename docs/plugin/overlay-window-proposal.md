# 自定义页面 overlay 窗口（设计记录）

状态：**已采纳并实现**（2026-12-28）。同一份 v2 契约已在官方客户端（main helper + WebView2）与 Open Orpheus（Electron BrowserWindow）两侧落地。正式 API/边界见 [api-reference-v2.md](api-reference-v2.md) 的 `ctx.host.overlay` 段。

## 实现状态（2026-12-28）

- OO 侧 Electron 原型已实机跑通并在 adapter 仓完成 `showPage`/handle：见 adapter 仓 `docs/v2-overlay-window-evidence.md`。
- main 侧 helper WebView2 已生产实现并与 host 端到端验证：见 [helper-overlay-page-e2e-2026-12-28.md](../quality/helper-overlay-page-e2e-2026-12-28.md)；spike 记录见 [helper-webview2-overlay-spike-2026-12-28.md](../quality/helper-webview2-overlay-spike-2026-12-28.md)。
- 尚未发版；本文件保留设计记录与阶段背景，当前行为以 api-reference-v2 / helper.md / stability.md 为准。

## 动机

现有 `ctx.host.overlay.showText/update` 只有单行纯文本、固定样式、单实例，能表达的东西极少。把它扩展为：

- 插件包内自绘 HTML/CSS/JS 页面
- 插件控制位置、大小、窗口透明度、鼠标穿透
- 插件主页面向 overlay 页面推送数据（不整页 reload）
- 保留旧 `showText/update/hide/close` 为内置纯文本模板的兼容壳

## 拟议 API（v2 扩展，draft）

```js
const ov = await ctx.host.overlay.showPage({
  page: 'overlay.html',      // 必须为插件包内 HTML 相对路径
  x: 40, y: 700,              // 可选；默认主屏用工作区底部居中
  width: 420, height: 120,
  opacity: 0.9,               // 0.05..1，窗口整体透明度
  clickThrough: false,        // true 时 setIgnoreMouseEvents(true,{forward:true})
  data: { lyric: '...' }      // 初始数据
});

await ov.update({ lyric: '下一句' });
await ov.setBounds({ x: 50, y: 680, width: 500, height: 140 });
await ov.setOpacity(0.6);
await ov.setClickThrough(true);
await ov.hide();
await ov.show();
await ov.close();
```

- 复用现有 `helper.overlay` 权限与全局单实例 owner（第一个 showPage/showText 的插件占用；close/禁用/卸载/页面 reload 释放）。
- 旧 four methods 保持原签名，内部可用内置文本模板；不改变现有调用。
- 边界：x/y/width/height 经显示器 workArea 钳制；宽/高有合理最小值与上限；`opacity` clamp 到 0.05..1。

## overlay 页面协议（同一份页面可跨 host）

页面内由 host 注入：
```js
window.extrancmOverlay.onData((data) => { ... });  // host -> page
window.extrancmOverlay.ready();                    // 可选：页面就绪
window.extrancmOverlay.postMessage(payload);       // page -> host；handle.onMessage(fn) 接收（已实现）
```

- 数据只走 JSON；Electron 用 contextBridge preload，WebView2 用 `AddScriptToExecuteOnDocumentCreatedAsync` 注入等价 shim + `PostWebMessageAsJson`。
- 初始 data 与尚未注册 `onData` 时到达的 update，由 shim 缓存最后一条；页面注册回调时补发。
- 所有页面脚本必须按“无 Node / 无宿主 token”环境写。

## 安全约束

- Electron：`BrowserWindow { frame:false, transparent:true, hasShadow:false, skipTaskbar:true, alwaysOnTop:true, show:false }`；`webPreferences { sandbox:true, contextIsolation:true, nodeIntegration:false, preload }`。
- 只加载 host 解析出的插件包内页面 URL（OO 走 capability asset URL；main 走同源 `/local/plugins/<slug>/...`），不接受任意外部 URL。
- 禁止导航跳转与新窗口；不暴露 Node/宿主 token；CSP 沿用插件页面策略。
- WebView2 helper 只接受页面 URL/参数 RPC；禁止用户提供的 JS 字符串执行宿主命令。

## 生命周期 / 可恢复性

- 插件禁用/卸载、主页面 reload、adapter deactivate、应用退出时销毁 overlay；解除 owner。
- 点击穿透时窗口无法接收鼠标，**必须保留退出路径**：管理器 disable/uninstall、或预留取消穿透入口。不能让插件把用户锁死。
- 2026-12-28 已扩展为同 owner 最多 4 个 page 窗口（每个 handle 带 id；owner 语义不变）；原提案的“单窗口”限制已解除。

## 两宿主实现映射

| 项 | Open Orpheus（Electron） | 官方客户端（helper + WebView2） |
|---|---|---|
| 窗口 | `BrowserWindow` 无边框透明 | WinForms/NativeWindow 内嵌 WebView2 |
| 页面 URL | adapter capability asset URL | main host `/local/plugins/<slug>/...` |
| 数据通道 | preload `ipcRenderer` / `webContents.send` | WebView2 WebMessage + `ExecuteScriptAsync` |
| 透明 | transparent + backgroundColor #00000000 | `DefaultBackgroundColor=Transparent` + DWM/分层窗口（需按 FullWidget spike 的 NativeWindow 方式，不直接用 Form） |
| 点击穿透 | `win.setIgnoreMouseEvents(true,{forward:true})` | `WS_EX_LAYERED|WS_EX_TRANSPARENT` 并同步到 WebView2 子 HWND |
| 置顶 | `alwaysOnTop` / `setAlwaysOnTop(true,'screen-saver')` | `WS_EX_TOPMOST` |
| 位置 | `win.setBounds` + `screen` workArea 钳制 | `SetWindowPos` + `Screen.WorkingArea` |

## 已知风险 / 待验证

- Windows 独占全屏游戏上 always-on-top 不保证（borderless windowed 才可靠）。
- WebView2 多子 HWND 点击穿透、DWM 透明、焦点/激活等必须实机 spike（FullWidget / YUI PR 已有成功路径）。
- Electron 透明窗口 + 窗口 opacity 的组合行为需实机确认；必要时用页面 CSS alpha 代替整体 opacity。
- 跨屏/DPI 150% 下坐标与钳制；需要实测。
- helper WebView2 每实例内存约 ~96MB（FullWidget M0 报告）；比单 Label 重很多，默认只在声明 helper.overlay 时启动。
- 需要同步修改主仓 docs/plugin、types、api-coverage；不能只落在 adapter。

## 分阶段

1. spike：OO Electron 自定义页面窗口（透明/定位/点透/数据更新/生命周期）+ main helper WebView2 同款最小验证；
2. 两份都通过后，在主仓定稿 API 并新增 v2 类型/文档/测试；
3. 接 `showText` 兼容壳与 owner/清理；
4. 再考虑 page→host 消息和多个窗口。
