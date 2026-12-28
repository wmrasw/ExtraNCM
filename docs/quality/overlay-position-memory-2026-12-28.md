# overlay 位置记忆 opt-in + 外部 reload 清理（2026-12-28，已随 1.1.31 发布）

## API（由插件选择）

`ctx.host.overlay.showPage({ rememberPosition })`：

- 不传 / falsy：**不读不写**位置；每次按本次请求的 x/y（或默认居中）显示。
- `true`：按 `page` 作为 key 记忆；`'lyric'` 等字符串：同页多窗口自定义 key。
- 有保存值时，`showPage` 用上次 `setBounds` / `showPage` 成功返回的 x/y 覆盖请求 x/y；仅记 x/y，width/height 仍用请求值。
- 保存于 `ctx.storage` 的保留 key `__extrancm.overlayPositions`（map: key → {x,y}）；卸载随 ctx.storage 清理。
- 恢复的坐标仍经 host 的 workArea 钳制；`showPage` 返回的已钳制 x/y 会写回，因此越界记忆会被纠正。

实现：`src/shared/overlay-position.mjs` + main runtime（`src/page/runtime/plugins.js`）与 OO `plugin/bootstrap-v2.js` 对称包装 showPage/setBounds。overlay-board 示例两窗显式 `rememberPosition:'lyric'/'controls'`。

## 验证

- main **302 pass**（overlay position memory 单测 + helper wiring 断言）/ adapter **97 pass**（OO bootstrap 行为测试：无 opt-in 用请求值，opt-in 恢复 444/333）。
- 官方客户端 3.1.44.205670（helper）实机：
  - 首开：bounds `lyric 473,809,760,150 / controls 40,40,420,92`；ctx.storage 位置 map 同步 `{lyric:{473,809}, controls:{40,40}}`。
  - 真实 OS 鼠标拖动 controls 40,40 → **120,70**；storage 更新 controls 120,70。
  - host reload（`POST /api/runtime/reload`）→ 状态 w3/w4，controls 仍 **120,70**（歌词条 473,809）。
  - 把 storage 的 controls 改为 `x:99999,y:-9999` 后重启 host → 恢复为 **1287,0**（1287+420=1707 workArea 右缘），storage 也被写回 1287,0（越界纠正）。
  - 再次 host reload → 仍 1287,0；ids w5/w6。
- **外部 reload 修复**：测试中发现 CDP `location.reload()` 不走 host reload 的 pre-release 清理；页面 cold boot 现在在加载插件前立即发空 loaded 上报，host 立即释放旧 owner/关闭旧窗口。复测日志：`helper.overlay owner released: overlay-board` 在 `plugins loaded: 1` 之前，ids w5/w6，bounds 保持 1287,0，未累积旧窗口/未撞 4 窗上限。
- 非记忆路径由 main/adapter 两边 runtime 单测覆盖（请求值原样；storage 无写）。
