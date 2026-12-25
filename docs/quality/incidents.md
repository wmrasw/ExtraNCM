# 事故与规则（Incidents & Rules）

## 2026-12-25 · Windows 反复休眠/唤醒触发自动重启，随后 CDP 失联

**现象**：用户报「网易云崩溃」。没有 cloudmusic 的 Application Error/WER/dump；实际是 Windows 反复 System Idle 睡眠（唤醒源 Realtek 网卡）后，boot-mask watchdog 把睡眠墙钟当成页面 15s 未渲染，触发 `/api/runtime/recover`；host 在 10:28:41 / 10:33:40 自动「以注入模式重启客户端」。之后 12:22 最后 `cdp closed` 起永久 `attached:false / loaded:[]`，CDP 端口 LISTENING 但请求超时。

**修复**：新增 [sleep-resume-incident-2026-12-25.md](sleep-resume-incident-2026-12-25.md) 的记录；boot-mask 检测 >30s 墙钟跳变时重置 15s 渲染计并清 RECOVER_KEY；host 在检测到 >90s 休眠后 30s 内 `recoverRuntime` 只 deferred，45s 后仍 attached=false 才自动以注入模式重启一次（`test/sleep-resume-recovery.test.mjs` 3 条；`npm test` 273 pass；页面侧 CDP 35s freeze/thaw 无自动重启日志（该法会留 visibility=hidden 白屏，已 client/start 恢复；host grace 仅单测）。

**规则**：Windows 睡眠会挂起页面定时器但推进 Date.now()，任何 watchdog 都先做墙钟 gap 检测，不能把休眠时长当页面卡死；唤醒后给 CDP/页面一个宽限窗口再决定是否重启；CDP 端口能连但 HTTP 超时要单独纳入恢复。见 [睡眠恢复事故记录](sleep-resume-incident-2026-12-25.md)。

## 2026-12-19 · 官方模式「已注入」却显示未注入（双 host）

**现象**：官方客户端模式里插件已加载（旧 host 的 `attached:true`），但管理器仍提示「客户端正在运行，但没有以调试端口启动：插件不会运行」，注入状态显示未注入。

**原因**：安装版 1.1.3 host（pid 36240，port 57101，CDP 52518）与源码 1.1.4 host（pid 14476，port 64280）并存；1.1.3 host 启动了客户端并注入。1.1.4 host 在客户端未运行时进入 host-only，其轮询只探测 currentCdpPort/9223，不会重新调用 `findClientDebugPort()`，所以一直 `attached:false`；它又和旧 host 看到同一个 `cloudmusic.exe`，于是出现 `clientRunning:true && attached:false`。host 单例锁在各自 app root 的 `runtime/host.lock`，跨版本不互斥。

**修复**：客户端 poll 循环在 `!attached` 且距上次 attach 尝试 >15s 时，每 10 秒限频发现客户端实际调试端口并挂载；随后人工结束残留 1.1.3 host、由 1.1.4 host `/api/client/start` 重新启动客户端并注入 3/3。回归：外部以 `--remote-debugging-port=59641` 启动 cloudmusic → ~4s 后 `attached:true`、`cdpPort:59641`、loaded 3/3。

**规则**：发版/验证后确认只剩一个 host（`npm test` 的 stop 脚本只杀源码 node 进程，不可假定会清安装版 host）；跨版本 host 单例锁后续需移到用户数据目录。

## 2026-12-17 · 重字体插件同实例 dev reload 误触发 loader 自动重启

**现象**：3.1.41 / 3.1.44 同装 P0 10（含 3 个重字体）时，`npm run smoke` 的 `v2-smoke` dev reload 刚清空页面，loader 健康 watchdog 即以 `page root empty after load` 触发 `recoverRuntime`、自动重启客户端；3.1.44 smoke 16/17（`v2 runtime 未加载`）。

**原因**：`loadAt` 只在 attach 与 loader 自身 reload 时更新；plugin-state / dev-change 触发的 `loader.reloadPage` 没有重置，watchdog 用旧时间戳把正在重载的页面判为卡死。

**修复**：主框架 `Page.frameNavigated` 与 `loader.reloadPage` 都重置 `loadAt`；新增 `test/loader-reload-health.test.mjs`。修复后 3.1.41 / 3.1.44 全量 P0 10 同实例 smoke 均 17/17，清理后的 dev reload 不再自动重启。详见 [smoke-1.1.2.md](../compatibility/smoke-1.1.2.md)。

**规则**：任何会重载页面导航的新路径都要刷新健康宽限计时；不要用陈旧 `loadAt` 判定页面卡死。

## 2026-12-07 · 页面主线程无界扫描导致渲染进程崩溃（2 次）

**现象**：在页面内执行“遍历 webpack 模块 / 深度递归遍历 exports 对象”的诊断脚本后，网易云渲染进程崩溃，弹出「云音乐异常崩溃，程序将终止运行」，客户端退出。

**原因**：诊断脚本在页面主线程做**无界递归遍历**（1862 个模块 exports、深层嵌套对象、可能包含 React/DOM 引用），单个 CDP `Runtime.evaluate` 长时间不返回，阻塞并最终拖垮渲染进程。

**恢复方式**：
1. `poc/restart-debug.ps1`：结束残留进程并以 `--remote-debugging-port=9223` 重新启动；
2. 骨架进程会自动重连（日志出现 `attached to ...`）；
3. 必要时刷新页面（loader 检测旧 bootId 会自动 reload 一次）。

**规则（写进开发纪律）**：

1. **禁止**在页面主线程做无界/递归的对象图遍历；
2. 所有页面侧扫描必须：**非递归**、有 **key 上限**、有 **时间预算**（当前 `findApiFunction` 预算 40ms、上限 2500 次函数检查）、每个对象 `Object.keys` 上限 80~2000；
3. 探索性诊断优先：先在**单个已知模块**上验证（例如按模块 id 定点检查），确认安全后再扩大到全量；
4. 高风险诊断不要在“用户正在使用的实例”上跑，或先重启到干净页面；
5. loader 已监听 `Inspector.targetCrashed` 并在日志中标记渲染进程崩溃。

**教训**：兼容层里的“找函数”本质上是全量搜索，必须在设计上就带预算；否则用户机器上会以崩溃的形式暴露。


## 2026-12-10 v1 兼容测试期间修复

以下问题只作为工程记录，不再放在公开兼容矩阵里：

这些是 ExtraNCM 自身的问题，已修复，不应当归到插件：

1. **启动后安装带 hijack 的插件，断点不刷新**
   之前先启动客户端、后安装 RefinedNowPlayingNext 会出现 Hijack 错误。
   已改为页面 reload 时重新注册 hijack 断点。

2. **v1 插件的 index.css 没有自动注入**
   影响 BGEnhanced 等插件：JS 执行了，但背景和设置页没有样式。
   现在运行时自动尝试注入 index.css / style.css / styles.css。

3. **v1 onConfig 配置浮层强制深色**
   在浅色主题下，插件自己的白色控件配浅色文字，看起来像空白。
   现在配置浮层继承客户端 body 的背景色和文字色。

4. **v1 配置浮层挂在 documentElement 下，插件 body 主题类选择器不生效**
   DSTrans 用 `body.ncm-light-theme .llmt-root` 切浅色文字；配置浮层原来 append 到 `<html>`，不在 body 内，选择器不匹配，导致白字浅底。
   已修复：浮层挂到 body，并根据客户端背景亮度临时补 `ncm-light-theme`，关闭时移除。

5. **客户端内置外部网页窗口被误注入 runtime，出现加载遮罩/触发重载**
   多 target 发现逻辑把其它以 app.html 打开的客户端外部页面窗口也当成可注入页面；这些窗口没有主应用 root，boot mask 15 秒后误触发 /api/runtime/recover，表现为黑色“正在加载网易云/页面加载失败”，并可能导致主客户端重载。
   已修复：runtime 只在顶层 frame 初始化（iframe 不再创建 boot mask）；额外 target 注入 config 标记 extraTarget，boot mask 对标记页面跳过，不再误触发全局 recover。仍保留 app.html#/desktop-lyrics 等合法额外 target。

6. **app.getNCMPath 返回了 exe 路径而不是安装目录**
   BetterNCM 约定 getNCMPath 返回网易云安装目录；ExtraNCM 之前返回 cloudmusic.exe 路径，导致 ZoomNCM 拼成 cloudmusic.exe\\cloudmusic.exe。已修正，并同步 betterncm_native.app.ncmpath。

7. **v1 配置页 z-index 盖住插件自绘 tooltip**
   Furigana 的提示框是 append 到 body 的 fixed 元素，z-index 99999；配置浮层原来的 z-index 是 2147483000，导致提示框在设置窗口下面。
   现在配置浮层降到 99990，低于常见插件 tooltip 的 99999，同时仍高于客户端 UI。

8. **管理器“打开配置”不能把客户端主窗口带到前台**
   focus-client.ps1 之前取 cloudmusic 的 MainWindowHandle，开启桌面歌词后可能选中 DesktopLyrics 窗口；同时脚本最后又把主窗口设回 not-topmost，桌面歌词会重新盖住。
   现在按窗口类名选择 OrpheusBrowserHost，用 HWND_TOP + SetForegroundWindow 临时抬起，活动结束后不会保持 topmost；已验证 exstyle 为 0（非始终置顶）。

9. **app.exec 启动的后台 daemon 被 30 秒超时杀掉**
   HideLyric 等插件用 app.exec 启动长期运行的 Rust daemon。旧实现使用带 30 秒 timeout 的 exec，daemon 被 hide 后又被杀，之后无法再 show，表现为桌面歌词永久消失。
   现在改为无 timeout 的隐藏 exec，并 drain stdout/stderr；既不会弹出 cmd，也不会在 30 秒后杀掉 daemon。

## 2026-12-16 · 管理器打开片刻后触屏/滚轮/悬浮全部失效（隐藏 WinForms 菜单循环）

**现象**：打开管理器约一小会后，界面仍正常渲染，但触屏点击、滚轮滚动、鼠标悬浮全部无响应；在管理器任意位置用鼠标点击一下后恢复。

**根因**：管理器宿主和聚焦脚本为绕过 Windows 前台限制，在 `ForceForeground` / `Focus` 中无条件注入孤立 Alt（`keybd_event(0x12, ...)` down/up）。管理器是无菜单栏的 WinForms 窗口；当它已经是前台时，孤立 Alt 被 WinForms 解释为 `WM_SYSCOMMAND / SC_KEYMENU (lParam=0)`，进入隐藏的模态菜单循环（`GUI_INMENUMODE | GUI_SYSTEMMENUMODE`）。此时 WebView2 收不到 hover/wheel/touch 输入，但画面保持正常；鼠标点击、Esc 或 Alt 结束菜单循环后恢复。

**触发链**：页面导航完成后 100/500/1500ms 的 repaint 定时器、350ms focus 定时器、宿主启动后 900ms 的 `manager-window.ps1 -Action focus` 都会调用聚焦；旧管理器打开 5 秒后实测 UI 线程 `flags=0xC`（`menuOwner=ExtraNCMManager`），旧构建的 WebView2 CDP 端点也挂起；同条件下新管理器全程 `flags=0x0`。

**修复**：
- `manager-host/ManagerHost.cs`：移除 `keybd_event` Alt 注入；`ForceForeground` 在目标已前台时直接返回，仅对最小化窗口 `SW_RESTORE`，`SetForegroundWindow` 失败时才用 topmost 兜底；移除 repaint/focus 定时器中的重复聚焦；`WndProc` 吞掉所有 `SC_KEYMENU`，即使真实用户按 Alt/F10 也不再进入菜单循环。
- `scripts/manager-window.ps1`、`scripts/focus-client.ps1`：移除 Alt 注入，聚焦前检查 `GetForegroundWindow() == h`；仅最小化/隐藏时恢复窗口，失败才 topmost 兜底。
- 回归测试：`test/manager-focus-guard.test.mjs` 禁止焦点脚本出现 `keybd_event`/VK_MENU；要求管理器宿主存在 `SC_KEYMENU` 守卫、已前台短路，且 repaint/focus 定时器不得再调用 `ForceForeground`。

**验证**：
- 旧构建打开 5s：`flags=0xC`（`GUI_INMENUMODE|GUI_SYSTEMMENUMODE`）；新构建启动、重开、聚焦脚本与 `focus-client` 全程 `0x0`。
- 新构建真实 OS 输入：鼠标移动/滚轮事件送达 WebView2（`mousemove`/`wheel` 计数与 `:hover` 命中正常），OS 点击可切换到市场页；旧构建 CDP 在菜单循环中不可用。
- `SC_KEYMENU` 守卫验证：直接投递 `WM_SYSCOMMAND/SC_KEYMENU` 与真实 Alt 敲击后 `flags` 仍为 0；聚焦脚本可正常在管理器与客户端之间切换前台。

**规则**：任何聚焦/置顶逻辑**禁止**合成 Alt 或其它按键；聚焦函数必须先判断是否已前台，只对最小化窗口恢复；无菜单栏的 WinForms + WebView2 宿主必须拦截 `SC_KEYMENU`。


## 2026-12-17 · 管理器「打开目录」Explorer 窗口总在管理器后面

**现象**：管理器点「打开数据目录 / 插件目录」后，Explorer 窗口出现在管理器后面，不主动抢焦点。

**原因**：
1. `scripts/build-portable.mjs` 打包时从未复制 `scripts/*.ps1`，安装版 `app/<version>/scripts/` 不存在；`main.mjs` 的 `openFolder` 跑 `open-folder.ps1` 时直接报找不到脚本，只能回退到 helper 的 `app.openFolder`（`SHOpenFolderAndSelectItems`，不负责置前）。同因 `focus-client.ps1` / `manager-window.ps1` 也都没打包。
2. `open-folder.ps1` 用 `Shell.Application.Open` 后只等 600ms，并用同一个 `Shell.Application.Windows()` 集合找窗口；冷启动或懒枚举时找不到就返回 `ok:false`，host 再次回退 helper，窗口依然在管理器后面。

**修复**：
- `build-portable.mjs` 导出 `RUNTIME_SCRIPTS`，把 `focus-client.ps1` / `manager-window.ps1` / `open-folder.ps1` 一起复制到 `app/<version>/scripts/`（便携/安装包共用）；新增 packaging guard 测试防回归；
- `open-folder.ps1` 先按路径找已有窗口；找不到则记录现有 `CabinetWClass` HWND 快照 → `Start-Process explorer.exe` → 轮询新窗口 HWND（EnumWindows）+ Shell.Windows 兜底，最长 6s；找到后 `ShowWindow(SW_RESTORE)` + AttachThreadInput + SetForegroundWindow，失败则 HWND_TOPMOST→HWND_NOTOPMOST 再置前，最后带 `focused` 返回；脚本保留 UTF-8 BOM（PS 5.1）。
- 真机探针：新目录冷开约 1.0s，`via:newwindow` / `focused:true` / 前台窗口为该 Explorer `CabinetWClass`；已有窗口走 `via:existing` 并聚焦。


## 2026-12-17 · helper 主窗在 Alt+Tab 出现空白预览、任务管理器归入前台 Apps

**现象**：helper 空闲时 Windows Alt+Tab / 窗口预览出现一个空白 WinForms 默认图标页；任务管理器把 `extrancm-helper.exe` 列在前台 Apps 而不是后台进程。

**原因**：`HiddenForm` 只是 `ShowInTaskbar=false; WindowState=Minimized; FormBorderStyle=None; Opacity=0`；但它的顶层窗口仍然 `IsWindowVisible=true`，且 ex-style 没有 `WS_EX_TOOLWINDOW`（实测 style=0x36010000, ex=0x90000）。Windows 因此仍将它当作可见应用窗口。

**修复**：`HiddenForm` 重写 `SetVisibleCore`（只 `CreateHandle()` 并 `base.SetVisibleCore(false)`，永不显示），并在 `HiddenForm`、`OverlayForm` 的 `CreateParams` 追加 `WS_EX_TOOLWINDOW`。重建 helper 真机：`IsWindowVisible=False`、`MainWindowHandle=0`、ex-style=0x90080；RPC ping/quit 返回正常，hotkey.register/unregister 均 true 并正常退出；`test/helper-hidden-window.test.mjs` 防回归。


## 2026-12-17 · 三个原生 exe 的版本资源缺失（Explorer 显示 0.0.0.0）

**现象**：Explorer 属性里 `ExtraNCM.exe` 的文件版本/产品版本都是 0.0.0.0；`ExtraNCMManager.exe`、`extrancm-helper.exe` 同样为 0.0.0.0。

**原因**：`scripts/build-portable.mjs` / `build-manager-host.mjs` / `build-helper.mjs` 的 csc 参数只有源码/图标/manifest，从未传 `AssemblyFileVersion` / `AssemblyInformationalVersion` 等 AssemblyInfo。

**修复**：新增 `scripts/assembly-info.mjs`：`assemblyVersionFrom('1.1.0') → 1.1.0.0`，从 package.json 生成带 UTF-8 BOM 的 `build/assembly-info-*.g.cs`，三个构建都将它加入 csc。重建便携版实测：ExtraNCM.exe / ExtraNCMManager.exe / extrancm-helper.exe → File=1.1.0.0, Product=1.1.0, ProductName=ExtraNCM, Company=wmrasw，Desc 分别为 ExtraNCM Launcher / Manager / Helper；`test/exe-version.test.mjs` 2 项回归。
