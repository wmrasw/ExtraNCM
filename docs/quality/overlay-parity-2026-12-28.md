# overlay 页面跨宿主视觉/几何一致性（2026-12-28）

目标：同一份 `overlay.html`（含 `window.extrancmOverlay.onData`、`postMessage`）在 OO Electron 与 main helper WebView2 尽量一致，不出现“换个宿主长得完全不一样”。

## 实测（同一份 overlay-parity probe 页面）

请求：`showPage({page:'overlay.html', x:100, y:100, width:720, height:230, opacity:0.95})`，系统 DPI 150%。同一 HTML / CSS 分别由 OO 0.22.4 Electron 与 main helper WebView2 159.0.4402.78 加载。

| 量 | OO（修复后） | helper |
|---|---:|---:|
| window.innerWidth | 720 | 720 |
| window.innerHeight | 230 | 230 |
| devicePixelRatio | 1.5 | 1.5 |
| clientWidth / clientHeight | 720 / 230 | 720 / 230 |
| h1 fontSize | 31px | 31px |
| body fontFamily | "Segoe UI", "Microsoft YaHei UI", sans-serif | 同 |
| h1 getBoundingClientRect [x,y,w,h] | 41,60,638,37.2 | 41,60,638,37.2 |
| snapshot x/y/width/height (DIP) | 100,100,720,230 | 100,100,720,230 |

同一份页面的 `postMessage({type:'metrics', metrics})` 在 OO 与 helper 都收到这两组完全一致的数值。

## 修掉的差异

- **OO 首次打开宽度 720 变 722**：Electron BrowserWindow 首次构造在 Windows 150% 下得到 722×230（高一致），innerWidth 也是 722；helper 是精确 720×230。
  - 修复：`plugin/v2-overlay.mjs` 在 new BrowserWindow 后立刻 `win.setBounds(bounds)`（用请求的 DIP bounds 归一），之后 innerWidth=720、titleRect=[41,60,638,37.2]，与 helper 完全一致。
  - 复测：修复后 OO showPage 初始 snapshot 即 100,100,720,230，不再需要二次 setBounds。
- **动画后台节流**：OO BrowserWindow 已有 `backgroundThrottling:false`；helper WebView2 增加同效 browser args（`--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows`）。
- 两边统一：DIP 输入（helper 按系统 DPI 换算物理像素）、同一份 onData/postMessage shim、透明/DWM/DWM 无边框、同源 capability / local URL 页面、相同默认 480×140 与 workArea 钳制。

## 写法约定（给插件作者）

- 用普通 HTML/CSS/JS；不要依赖 Electron `window.require`、Node、WebView2 专有 `window.chrome.webview`（请只用 `window.extrancmOverlay`）。
- 页面根节点用 `html,body{width:100%;height:100%;margin:0;background:transparent;overflow:hidden}`；尺寸用 CSS 相对布局或 `window.innerWidth` 自适应。
- 只按标准 Chromium CSS；两个宿主 Chromium 版本可能不同，新 CSS 特性要在两端各看一次。
- 同一个页面契约：`onData(fn)` 收 host 数据；`postMessage(payload)` 发 JSON 给 `handle.onMessage(fn)`；`ready()` 可选。

## 边界

- 已对比的是 720×230@150% 的测试页几何/字体/消息；不承诺任意 CSS 在两端像素级完全一致（Chromium 版本与 GPU 光栅化差异仍可能存在）。
- 混合 DPI 多屏仍未精细适配（helper 用系统 DPI）；独占全屏 topmost 不保证。
