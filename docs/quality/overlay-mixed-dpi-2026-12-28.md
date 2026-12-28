# overlay 多屏混合 DPI（2026-12-28，Unreleased，post-1.1.25）

目标：修掉 helper 的 `GetSystemDpi()` 全局换算法——以前主屏 150%、副屏 100% 时，副屏上的 overlay 宽高与 x/y 会按系统 DPI 错位。

## 实现

- helper 启动从 `SetProcessDPIAware()` 改为 `SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)`；失败才回退旧系统级 DPI。
- 新增 `helper/OverlayGeometry.cs`：
  - `ReadDisplays()`：`Screen.AllScreens`（PMv2 下为物理像素） + `MonitorFromPoint` / `GetDpiForMonitor(MDT_EFFECTIVE_DPI)` 得到每显示器 DPI。
  - `BuildDipLayout()`：以主屏 DIP 原点为 0，按物理相邻边把显示器排成树并建立 DIP 矩形（Chromium 常见布局思路）；同屏缩放使用各显示器 DPI；未相邻的显示器以主屏 scale 做 fallback（best-effort）。
  - `NormalizeRect()`：按 DIP 点选目标显示器（含最近的 display / workArea 钳制 / 默认底部居中），`ToPixels()` 用 `BoundsPx + (dip - display.BoundsDip) * scale`（不再直接把全局 DIP 乘一个 system scale）。
  - `ToDip()`：Window Snapshot 反向换算，保留 DIP 读回一致。
- `WebOverlayForm` 持有自己的 `OverlayDisplayInfo` / DPI；`setBounds` 跨到另一个 DPI 的显示器时更新目标 display 与 `DpiScale`。
- helper 内新增 `--dpi-selftest`（内部验证用）：输出合成显示器布局的 targetDpi/dip/px，便于纯逻辑回归。

## 验证

### 合成多屏（`helper/bin/extrancm-helper.exe --dpi-selftest`，Node test）

- 单屏 150%：dip `[100,100,720,230]` → px `[150,150,1080,345]`。
- 主 150%（1920px→DIP 1280）右接 100% 1920px：x=1400 → target dpi96，px `[2040,100,720,230]`。
- 主 100% 右接 150% 3840px：x=2200 → target dpi144，px `[2340,150,1080,345]`（而非全局乘 1.5）。
- 左侧 100% 屏 x=-1800 → px -1800；上方 100% 屏 y=-500 → px y=-500。
- 越界 x=5000 → 钳制到右屏 DIP x=1280（px 1920），width 5000 → 1920。
- 覆盖单屏、左右、上下、缩放方向、钳制；新增 `test/helper-overlay-dpi.test.mjs`，main **298 pass**。

### 单屏 150% 真机（本机只有一块屏）

- 当前显示器：`\\.\DISPLAY19`，物理 2560×1600，workArea 2560×1528，effective DPI **144**（`GetDpiForMonitor` 与 `GetDpiForWindow` 一致）。
- 用 PMv2 的 GetWindowRect 读回：showPage(100,100,720,230) → snapshot 100/100/720/230，物理窗口 **150,150,1080,345**。
- setBounds(50,50,500,140) → snapshot 50/50/500/140，物理窗口 **75,75,750,210**。
- 默认 showPage（无 x/y）→ snapshot 613/819/480/140（workArea DIP 1706.67×1018.67 内底部居中/下方 60）。

## 限制

- **本机只有一块屏，混合 DPI 多屏没有实机验证**；layout 为常见相邻布局的合成模型，复杂非对齐/负坐标/交叠组合未逐一实机。
- 跨屏拖动/运行时 DPI 变化（WM_DPICHANGED）没有动态重新布局验证；本轮只验证初始 showPage 与 setBounds。
- OO（Electron）侧沿用 Electron screen DIP 语义，未改代码；单屏 150% 的 DIP 行为与 helper 仍一致（此前 parity 证据 + 本轮单屏回归）。
