# overlay-board 示例插件 dogfood（2026-12-28，1.1.26 / adapter 0.2.0-alpha.5）

目标：用真实 v2 示例插件把多窗口 + 生命周期 + page↔host 消息从“协议探针”提升为可用范例。新示例：[docs/plugin/examples/overlay-board](../plugin/examples/overlay-board/README.md)。

## 示例

- 同 owner 两个 page 窗口：`lyric.html`（默认底部居中 760×150、初始 clickThrough true）+ `controls.html`（40,40 420×92）。
- handle id：`lyric=w1`、`controls=w2`；各自注册 `onMessage/onReady/onClosed/onError`。
- 控制条 DOM 按钮：上一句 / 播放暂停 / 下一句 / 穿透开关 / 关闭；按钮 `postMessage` → main；关闭按钮走 `window.extrancmOverlay.close()`（page close）。
- main 用 `ctx.events` 的 song-changed / playback-state / progress + `ctx.ncm` 初始快照；页面向 main 回传 ack，验证 update 到达；`ctx.dispose` 关闭两窗并清理 timer/unsubscribe。
- 构建：`npm run build:examples` → `build/examples/overlay-board-1.0.0.plugin`，6,419 B（6.3 KB）；manifest 校验通过。

## 官方客户端 3.1.44.205670（main helper WebView2）

- 隔离 LOCALAPPDATA host，plugins loaded:1；`window.__overlayBoard.ids()={lyric:'w1',controls:'w2'}`，`ready=['lyric','controls']`。
- 真实歌曲快照：`song:'AIR', artist:'SHIKI'`；首屏 ack 来自 lyric 与 controls（page→main 通路）。
- 实际 UIA 点击控制条按钮：
  - 「下一句」→ state.index 0→1，再次收到 lyric `{line:'沿着你哼的旋律靠岸'}` 与 controls ack；
  - 「穿透：关」→ state.clickThrough true→false，controls ack clickThrough:false，按钮文案变 `穿透：开`；
  - 「关闭」→ `closed=[['controls','page'],['lyric','plugin']]`；/api/helper/status `owners.overlay:null`；overlay targets 全消失。
- 桌面截图确认：歌词条位于屏幕底部居中、控制条位于左上；均覆盖在客户端上。screenshot 仅留 runtime，不提交。

## Open Orpheus 0.22.4（Electron）

- 先把 adapter 的 v2 兼容基线从 `1.1.21` 上调到 **`1.1.25`**（overlay 生命周期/多窗口已移植）；否则示例 `engines.extrancm: ">=1.1.25"` 在 OO 被 engine gate 拒（最初实测 error: 当前兼容基线 1.1.21）。
- 重新 install-dev alpha4 code 后：`alpha-results-v2` → `pluginCount:1, loadedPluginsAfter:['overlay-board'], runtimeErrors:[]`，state 为 loaded。
- `window.__overlayBoard`: ids `w1/w2`，ready 两个，真实歌曲快照 `Petrichor / void (Mournfinale)`；初始 ack 两份。
- 在 controls Electron target 上真实 DOM click：next → index 1，两个 ack；through → clickThrough false、按钮文案 `穿透：关`；close → listed `closed=[['controls','page'],['lyric','plugin']]`，targets 仅剩 app + pet-desktop。
- OO 侧无需改动窗口代码（沿用 Electron screen DIP/屏幕布局）；这次只改 v2 baseline 门禁。

## 结果

- main **299 pass**（新增 examples-guard overlay-board 断言）；adapter **95 pass**（baseline 测试 1.1.25）。
- 示例可被 `npm run build:examples` 打包、可被 OO 与官方客户端加载并用真实按钮驱动。
- 已随 adapter **0.2.0-alpha.5** 发布：`V2_EXTRA_BASELINE: 1.1.21 → 1.1.25`；`docs/v2-compat-scope.md` 同步。
