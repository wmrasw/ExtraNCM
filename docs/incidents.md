# 事故与规则（Incidents & Rules）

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
