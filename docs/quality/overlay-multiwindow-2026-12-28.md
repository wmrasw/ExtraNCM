# overlay 多窗口（2026-12-28，Unreleased）

状态：已实现并实机验证；**不在 1.1.24 / adapter 0.2.0-alpha.3 内**，与 lifecycle 一起等待下一版。

## 契约

- 同一 owner 可同时 `showPage()` **最多 4 个 page 窗口**；第 5 个 reject。
- 每次 `showPage` 返回带 `id`（如 `w1`）的 handle；`state.id/state.windowId` 同一值。
- `update / setBounds / setOpacity / setClickThrough / hide / show / close`、`onMessage/onReady/onClosed/onError` 全部按窗口隔离。
- `handle.close()` / 页面 `window.extrancmOverlay.close()` 只关该窗口；`ctx.host.overlay.close()`（无 id）关该 owner 全部窗口。
- owner 仍按 slug 全局单实例：只要该 owner 还有任意 page 窗口存活就不释放；最后一个关闭才释放。page 与 legacy text 互斥（不混用）。
- OO Electron service 从 single current → `Map<id, window>`；helper 从 single webOverlay → `Dictionary<id, WebOverlayForm>`，事件/快照都带 windowId 与 remaining。
- host `helperOwnership`：close 用 `keepOwnerOnClose`，根据 helper 的 `remaining` 决策是否释放 owner。

## 实机

### OO 0.22.4（multi-window-probe）

- 2 个 page 窗口：`w1` x100 y100 400×120，`w2` x160 y160 400×120；`ready=['w1','w2']`，state 的 windowCount 为 1→2。
- CDP 从 window-0 发 `postMessage({from:0})` → main `msgs=[['w1',{from:0}]]`（没有发给 w2）。
- `windows[0].close()` 返回 `{ok:true,closed:true,closedCount:1}`；target 剩 1，`closed=[['w1','plugin']]`。
- 随后 `windows[1].update({title:'second updated'})` 成功、页面标题变为 second updated（windowCount=1）。
- 页面 `window.extrancmOverlay.close()` → 0 targets，`closed=[['w1','plugin'],['w2','page']]`。
- 全部关闭后再 `showPage` 成功拿到 `w3`（owner 已正确释放/可重用）。

### helper 直连（extrancm-helper.exe）

- 两次 `overlay.showPage` → `w1` / `w2`（windowCount 1→2）；`overlay.ready` 与初始 `overlay.message` 各自带正确 windowId。
- `overlay.updatePage {id:w1}` → 只有 w1 message；`overlay.close {id:w1}` → `{closed:true,closedCount:1,remaining:1}`，closed 事件 windowId=w1 reason=plugin remaining=1。
- w2 继续 update 成功；w2 页面 close → closed 事件 windowId=w2 reason=page remaining=0。
- 全部关闭后重新 opens 得 w3/w4；`overlay.close {}` → `{closed:true,closedCount:2,remaining:0}`，最后一条 closed 的 remaining=0。
- 单测覆盖：同 owner 4 上限 / 第 5 个 reject、text 与 page 互斥、无 id 且多窗口时报 ambiguous、helperOwnership 非最终 close 保留 owner。

## 测试

- main **297 pass**（295+2），adapter **95 pass**（92+3）。
- 覆盖文件：`test/v2-overlay.test.mjs`、`test/helper-overlay-page.test.mjs`、`test/helper-ownership.test.mjs`、`test/overlay-page.test.mjs`。
