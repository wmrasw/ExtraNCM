# overlay 稳定性 hardening + 窗口拖动（2026-12-28，1.1.27 / 1.1.28 发布）

背景：1.1.26 后按用户要求做 overlay hardening 与**真实窗口拖动**测试；用户只有一块屏，所以**不做多屏混合 DPI 实机**（仍只有合成测试）。

## 窗口拖动（overlay-board 示例）

- 示例新增拖动：控制条顶部 summary 区按住可拖；关闭歌词条鼠标穿透后可拖歌词条。页面用 pointer capture 发 `dragStart → drag(dx,dy) → dragEnd`，main 排队调用 `handle.setBounds`，`state.bounds` 记录 x/y/width/height；拖动过程同时带显式 width/height（DIP）。
- **官方客户端 3.1.44.205670（helper WebView2）**：用 Win32 鼠标事件（SetCursorPos + mouse_event）真实拖动控制条：
  - `bounds controls 40,40,420,92 → 120,70,420,92`；宽度/高度保持 420×92。
  - UIA 真点击「穿透：开」→ clickThrough=false；真实拖动歌词条 `473,809,760,150 → 533,839,760,150`，尺寸保持。
- **Open Orpheus 0.22.4**：真实 OS 鼠标拖动控制条 `40,40,420,92 → 160,70,420,92`；`innerWidth/innerHeight=420×92`，`screenX/screenY=160/70`。OO 拖动测试中发现并修复下面的核心 bug。
- **发现并修复**：OO 只传 `setBounds({x,y})` 时，`normalizeOverlayBounds(input, cur.win.getBounds())` 在 150% 缩放下 `getBounds()` 会漂移（420×92 → 494×156 一次拖动后增长）。修复：
  1. OO `plugin/v2-overlay.mjs::setBounds` 改用 `cur.bounds`（上次请求的 DIP）作为 partial 基准，不再用会漂移的 `win.getBounds()`；
  2. 示例拖动始终发送完整 x/y/width/height；
  3. 新增回归测试 `v2 overlay: repeated partial setBounds keeps DIP size stable even if win.getBounds drifts`（adapter 96 pass）。
  - 修复后 OO 真实拖动后 `innerWidth/innerHeight=420×92`、bounds `160,70,420,92`。

## 4 窗口上限 / reload / shutdown / crash

- 官方客户端 stress 插件：连续开 4 个 page 窗口（ready 全到；id w3-w6）；第 5 个被拒：`每个插件最多同时打开 4 个 page overlay 窗口`；关闭后 `/api/helper/status owners.overlay=null`。
- dev 目录改动触发页面 reload（overlay-board 窗口仍开）：日志 `helper.overlay owner released: overlay-board`；owner 释放后再次 reload，stress 可开 4 窗。
  - 首次 reload 时旧 owner 释放比新插件 onLoad 晚约 200ms 的 race 已在 post-1.1.27 修复，见下。
- host shutdown：overlay 窗口开着时 `npm run stop` → extrancm-helper 进程 0、客户端 CDP 仅剩 main target；之后停止 cloudmusic。无 helper 残留。
- OO 崩溃：对 lyric target 发 CDP `Page.crash` → `state.errors=[['lyric','render-process-gone']]`；`closed=[['lyric','crashed'],['controls','plugin']]`；两个 overlay target 消失。证明 onError + onClosed('crashed') + 联动清理在 OO 真机可用。
- 窗口开着时 **disable**：`POST /api/plugins/toggle {disabled:true}` → 自动 reload，`plugins loaded:0`，`helper.overlay owner released: overlay-board`；重新 enable → 两窗 reopen（w4/w5），owner=overlay-board。
- helper 强杀发现：原实现 owner 仍为 overlay-board 且 `running=false`，其他插件会被旧 owner 挡住。已修：`createHelperManager onExit` → main `handleHelperExit` 释放 overlay/audioFft owner 并停 FFT loop；复测 kill 后 owners 全 null，日志 `helper.overlay owner released on helper exit: overlay-board 1`。这是 helper 进程死亡，不是 WebView2 renderer-only 崩溃注入。
- 原三项未覆盖（renderer crash、live uninstall、reload race）已在 post-1.1.27 补测/修复，见下。

## post-1.1.27：reload owner race 修复

- 现象：dev change reload 后 `plugins loaded:1` 时新插件 onLoad 偶发 `helper.overlay 正被插件 overlay-board 占用`，数百 ms 后才 `helper.overlay owner released`。
- 根因：页面 `scheduleRuntimeStatus` 对 loaded 上报有 200ms 防抖；新页 onLoad 早于旧页 loaded 列表上报，旧 owner 还未释放。
- 修复：main 新增 `releaseHelperResourcesBeforeReload(reason)`；`schedulePluginReload` / `reloadPage` 在 `loader.reloadPage` 前调用 `releaseHelperResources([])`，同步清 owner 并把 `overlay.close` 先写入 helper stdin（同一管道顺序），避免新页 showPage 撞旧 owner/旧窗口。
- 验证：dev 目录把 overlay-board 换成 overlay-race（不同 slug）→ 日志 `helper owners released before page reload: dev-change:overlay-board` → 首次 reload 即 `window.__race={ok:true,ids:["w5"]}`，无 busy；改 overlay-race/main.js 触发 reload 仍成功（w9）。

## post-1.1.27：live uninstall + helper WebView2 renderer-only crash

- **live uninstall**：本地安装 overlay-board（w6/w7 窗口开着，owner=overlay-board）→ `POST /api/market/uninstall {slug:overlay-board}` → `deleted:true, runtimeCleanup:true, cleanup.ok:true`，owner null，插件列表只剩 disabled 的 overlay-race；日志 `helper owners released before page reload: uninstall:overlay-board`。
- **helper renderer crash**（只杀 WebView2 `--type=renderer` 子进程，不是 helper 整进程）：
  - 修前：onError `process-failed:RenderProcessExited` 到，但 `closed=[]`、owner 仍为 overlay-race；窗口卡在死 WebView2。
  - 修复：helper `WireOverlayEvents` 在 `PageReady` 后把 `process-failed:` 的 PageErrorEvent 接 `ClosePageWindow(windowId, "crashed")`；先发 overlay.error，再由 closed 释放 owner。
  - 修后：`errors=["process-failed:RenderProcessExited"]`、`closed=[["w1","crashed"]]`、`owners.overlay=null`（与 OO Page.crash 的 onError+onClosed(crashed) 对齐）。
- 原「未覆盖」三项（renderer crash、live uninstall、reload race）均已补测；renderer crash 只注入 renderer 子进程，helper 整进程强杀沿用上一轮。

## 1.1.27 发布后验收（Windows 本机 CLI）

- 下载 v1.1.27 Setup / ZIP / SHA256SUMS 到 runtime 临时目录；三份 sha256/size 与 release digest、`update.json`、`SHA256SUMS.txt` 一致：Setup `14bad6ed…` 51,110,754 B / ZIP `a8fc0185…` 61,505,064 B / SHA256SUMS `ac134558…` 186 B。
- 远端 `https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/update.json` 与本地 root `update.json` 字节相同：796 B / sha256 `a623214f…` / version 1.1.27。
- Setup `FileVersion` / `ProductVersion` = 1.1.27；ZIP `current.txt`=1.1.27、`build-info.json.commit=8ee4f41…`；ZIP 452 entries。
- 未重跑完整 `1.1.26 → 1.1.27` 安装器升级/覆盖重装（本轮做的是资产/元数据发布后验收）。

## 测试

- main **299 pass**（examples-guard 增 drag 断言；无新增顶层测试）；adapter **96 pass**（+partial setBounds 回归）。
- ExtraNCM-plugins 同步：overlay-board 已进 examples（第一次 sync 7402 B、第二版 7522 B）；Pages run `52245208266` success（head `b228950`）；在线 examples.json 9 项包含 overlay-board，下载文件 7522 B / sha256 `e1a61458…`（本地与线上 zip 内容相同，仅压缩字节不同）。

## 圆角外「半透明方残留」修复（官方客户端 helper）

- 用户报告官方客户端截图圆角边有半透明方残留；确认截图是 **official client 3.1.44 + main helper WebView2**（不是 OO）。
- 根因实测：空白透明页截图 corner=(152,152) 为 255（与背景同）；只加圆角 `#board` 的 **外扩 box-shadow** 后为 243/241——矩形窗口把扩散阴影裁成方角。与 WebView2 默认背景 / DWM 并非主因。
- 修复：overlay-board 的 lyric/controls 去掉外扩 box-shadow，改 `box-shadow: inset 0 1px 0 rgba(255,255,255,.08)`；README 增加圆角 overlay 不要用外扩阴影的注意。修复后同点 pixel=(152,152) 243→255（与背景一致）。
- 同步：主仓 `npm run build:examples` 重新构建；ExtraNCM-plugins 同步（commit 99604d1；Pages run 52246745151）；在线 examples.json `overlay-board` 7516 B / sha256 8ea88f08…（本地与线上 zip 内容相同，压缩字节不同）。
