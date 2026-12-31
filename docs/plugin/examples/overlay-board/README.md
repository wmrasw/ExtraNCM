# overlay-board — 桌面歌词看板（overlay 多窗口示例）

演示 `ctx.host.overlay.showPage` 的真实多窗口用法：**一个歌词条 + 一个控制条**，两窗口属于同一个 owner，共享 owner 但各自用 handle id 路由消息和生命周期。

> 需要 **ExtraNCM ≥ 1.1.25**（overlay 生命周期 + 多窗口）与权限 `helper.overlay`。
> 官方客户端需要 main helper 的 WebView2 runtime；Open Orpheus Electron 侧直接可用。不是市场官方插件。

## 功能

- 歌词条：底部居中 760×150、透明置顶、默认鼠标穿透；显示当前歌名/歌手、示例歌词句子、歌词序号与进度条。
- 控制条：左上角 420×92；**上一句 / 播放暂停 / 下一句 / 穿透开关 / 关闭**。
- 真事件：读取 `ctx.ncm` 初始状态并订阅 `ctx.events` 的 `song-changed` / `playback-state` / `progress`；无播放时也能用按钮翻示例歌词。
- 拖动：按住控制条顶部 summary 区可拖动窗口；关闭歌词条鼠标穿透（`clickThrough=false`）后歌词条也可拖动。页面用 pointer capture → `dragStart/drag/dragEnd` → main 排队调用 `handle.setBounds`；拖动中窗口 bounds 保持在 main 的 `state.bounds`。
- 位置记忆：示例对两窗显式传 `rememberPosition: 'lyric' / 'controls'`（插件选择）；之后再 `showPage` 会用上次 setBounds 的 x/y（仅 x/y，宽高仍用请求值；宿主自动按 workArea 钳制）。不传该字段的插件每次按请求位置显示，不读写记忆。
- 关闭：控制条右上「关闭」调用页面 `window.extrancmOverlay.close()`（`onClosed('page')`）；任一窗口被关闭时另一个跟着关闭；`ctx.dispose` 清理两个窗口和事件订阅。
- 演示 `handle.id`：`lyric.id` / `controls.id` 分别绑定 `onMessage / onReady / onClosed / onError` 与 `update / setClickThrough / close`。

> 歌词是演示句子，不是真实 LRC；此示例故意不依赖未承诺的歌词抓取接口。

## 文件

| 文件 | 作用 |
|---|---|
| `manifest.json` | v2 manifest；`permissions:['helper.overlay']`；`engines.extrancm: >=1.1.25` |
| `main.js` | 开两个 showPage；合并 ncm 事件；控制消息；生命周期；dispose |
| `lyric.html` | 歌词条页面：`onData` 更新 DOM，`ready()`，回传 ack |
| `controls.html` | 控制条页面：按钮 → `postMessage({type:'next'...})`；`close()` 走 page close |

## 使用

仓库根目录：

```bash
npm run build:examples
```

得到 `build/examples/overlay-board-1.0.0.plugin`，在管理器「插件 → 安装本地插件」选择它；或把本目录直接放到：

```text
%LOCALAPPDATA%\ExtraNCM\plugins_dev\overlay-board\
```

开发目录会被监听并自动 reload。启用后同时出现歌词条（屏幕底部居中）与控制条（40,40）。page overlay 支持多 owner 并发（每 owner 最多 4 个、全局最多 8 个活跃 page 窗口），可与其它 overlay 插件同时启用；各插件只能操作自己的窗口，旧文本 overlay 仍为单实例。Open Orpheus 兼容层 0.2.x 目前仍为单 owner/旧语义，需等待后续版本对齐。

## 消息协议（示例内）

| 方向 | 消息 |
|---|---|
| controls → main | `{type:'prev'|'next'|'toggle'|'clickThrough'}` |
| 两页面 → main | `{type:'dragStart'}` / `{type:'drag',dx,dy}` / `{type:'dragEnd'}`（DIP 相对位移） |
| 任一页面 → main | `{type:'ack', from, index, ...}`（调试/验证用；main 存到 `window.__overlayBoard.acks`） |
| controls → main | `{type:'hello'}`（页面加载时发） |
| main → lyric | `{song, artist, line, index, count, playing, progress, clickThrough}` |
| main → controls | `{song, index, count, playing, clickThrough}` |

页面侧只使用 `window.extrancmOverlay.onData / postMessage / ready / close`，没有 Node、没有宿主 token、没有外链资源。

> 圆角 overlay 的窗口仍是矩形：不要给圆角卡片加向外扩散的 `box-shadow`，否则阴影会被窗口矩形边界裁成「半透明方残留」。只用 `inset` 高光 / 边框做层次（本示例已改）。

## 调试

插件主页面的 `window.__overlayBoard` 暴露只读/调试入口（不是公开 API）：`state`（含 `bounds:{lyric:{x,y}, controls:{x,y}}` 与 `errors`）、`ids()`、`acks`、`closed`、`step(n)`、`togglePlayback()`、`toggleClickThrough()`、`closeAll()`。用于自动化验证页面→main 消息与状态流。

## 验证（2026-12-28，1.1.26 发布轮）

- ExtraNCM **1.1.26**（示例 engines 最低 1.1.25） + 官方客户端 3.1.44.205670（helper WebView2）与 Open Orpheus 0.22.4（Electron）分别在真机加载。
- 两窗口 `id` 为 `w1` / `w2`，`ready` 各自到达；页面 ack 与 `lastMessage` 验证 page→main；`step` / `toggleClickThrough` 验证 main→两页更新；关闭控制条走 page close 并联动关闭歌词条。
- 窗口拖动：官方客户端真实鼠标拖动控制条 summary、OO CDP 指针拖动均验证 `bounds` 从 40,40 更新（详见 quality evidence）。
- 主仓 `npm test` 299 pass；`npm run build:examples` 通过；证据见 overlay-board-dogfood-2026-12-28.md。
