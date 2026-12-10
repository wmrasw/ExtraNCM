# ExtraNCM 插件兼容性

> 目标客户端：网易云音乐 **3.1.41.205564**
> 框架版本：ExtraNCM **0.2.0**
> 测试日期：2026-12-10
> 测试数据目录：独立目录，不影响日常数据

## 状态说明

| 标记 | 含义 |
|---|---|
| ✅ | 手动验证功能正常 |
| ⚠️ | 可以使用，但存在插件自身的设计/适配缺陷 |
| ❌ | 手动验证不可用或明显破坏客户端功能 |
| 📦 | 安装、加载成功；尚未做手动功能验证 |
| 🧪 | 正在测试 |

> **重要：加载成功不等于功能正常。**
> 下表的“加载”列只代表 ExtraNCM 能安装并执行插件；是否真的可用看“手动验证”列。

## 总览

| # | 插件 | 版本 | 依赖 | 加载 | 手动验证 | 结论 / 备注 |
|---|---|---|---|---|---|---|
| 1 | amll-ws-connector | 0.1.4 | InfLinkrs | ✅ | ❌ | 配置页正常，但依赖 InfLinkrs；InfLinkrs 是 native_plugin: backend.dll，ExtraNCM 不支持原生插件，连接会一直等待，功能不可用 |
| 2 | ActionEnhancement | 0.1.9 | - | ✅ | ❌ | 粘贴链接搜索、右键分享复制 ID 均未生效；插件仍用旧搜索框/分享按钮选择器和旧 React store 结构。滚轮音量是客户端自带，不算插件功能 |
| 3 | advanced-playbar | 1.3.0 | - | ✅ | ✅ | 底部迷你播放栏正常；设计上不支持正在播放页 |
| 4 | AppleNowPlaying | 0.5.70 | - | ✅ | ✅ | 动画、设置正常 |
| 5 | BGEnhanced | 0.3.8 | - | ✅ | ⚠️ | 背景/设置可用；仅主页生效、按钮隐蔽、无恢复默认，插件自身设计 |
| 6 | ncm-better-mv | 1.1.0 | - | ✅ | ✅ | 3D MV、流畅度、配置页正常 |
| 7 | DSTrans | 0.7.2 | RefinedNowPlayingNext | ✅ | ⚠️ | 配置页文本对比度已修复（v1 配置浮层挂到 body + 补 ncm-light-theme）；翻译未验证，需要 RNP + LLM API |
| 8 | DowngradeOK | 0.0.5 | - | ✅ | ⛔ 不支持 | 会下载并静默安装网易云 2.10.13、taskkill 客户端、二进制 patch cloudmusic.dll 禁用更新。ExtraNCM 只支持 3.x；且这类改客户端本体的插件按策略永久不支持。其 iframe 也因绝对 pluginPath + BETTERNCM_FILES_PATH 拼接错误而无法正常显示 |
| 9 | easy-audio-visualizer | 0.3.2 | LibFrontendPlay（未声明） | ✅ | ❌ | 配置页正常但无频谱。插件依赖 LibFrontendPlay.getFFTData 或 HTML audio 元素；当前客户端使用原生音频，DOM 中没有 audio/video，manifest 也未声明 LibFrontendPlay 依赖 |
| 10 | FluentProgressBar-Optimized | 1.0.5 | - | ✅ | ❌ | 进度条不更新、拖动不跳转；插件未适配 3.1.41 进度条 DOM |
| 11 | JapaneseFonts | 1.0.3 | - | ✅ | ⚠️ | 日文字体替换有效；振假名/逐字注音/汉字修正/缓存清除被插件标为失效，远程 furigana 云函数已不可用，属插件外部服务问题 |
| 12 | FuriganaapifixedJanpaneseFonts | 1.2.0 | - | ✅ | ✅ | 本地词典注音、字体、逐字歌词正常；设置页自绘提示框曾因配置浮层 z-index 过高被盖住，已修复 |
| 13 | HideLyric | 1.1.3 | - | ✅ | ⚠️ | 功能正常；配置预览图 preview.png 在包内缺失；客户端手动关闭桌面歌词后，daemon 仍会 show，出现卡一句的残留窗口 |
| 14 | LyricBarNext | 1.3.0 | - | ✅ | ❌ | 单独运行歌词不显示；与 RNPNext 同装会互相冲突 |
| 15 | md3e-glass-theme | 1.0.12 | - | ✅ | ✅ | 主题、设置正常 |
| 16 | material-u-theme-ncmv3 | v1.0.8 | - | ✅ | ⚠️ | 主题正常；设置入口在 3.1.41 消失，插件自身适配问题 |
| 17 | MiniLyrics | 0.9.11 | - | ✅ | ⚠️ | 小窗/歌词/控制正常；极少数非自动滚动歌词会把 JSON 原文显示出来，插件解析问题。悬浮窗使用自带 MiniLyricsHost.exe，不依赖 ExtraNCM helper |
| 18 | PluginMarket | 0.8.4 | - | ✅ | ⛔ 不支持 | 不是普通插件，而是另一套插件市场管理器：直接写/删 plugins 目录、重启客户端、绕过 ExtraNCM 的源/权限/主题/版本校验。配置页加载插件表失败，属于预期不兼容 |
| 19 | rnp-video-background | 0.2.2 | RefinedNowPlayingNext | ✅ | ⚠️ | 配置页、依赖状态正常；未选择视频/未装转换组件，播放背景未验证。加载时自动 doctor 会启动 launcher.vbs |
| 20 | RefinedNowPlayingNext | 3.0.2 | - | ✅ | ✅ | 播放页、歌词、主题正常；曾发现框架 hijack 刷新问题，已修复 |
| 21 | remove-tracking-attribute | 1.0.2 | - | ✅ | ❌ | 钩子已生效，但只移除 userid；当前分享链接使用 uct2 追踪参数，实际未净化，插件自身未适配新参数 |
| 22 | RevivedSource | 0.1.1 | PluginMarket（未声明） | ✅ | ❌ | 插件只调用 loadedPlugins.PluginMarket.addTemporaryCustomSource；依赖 PluginMarket 插件，没有独立能力，也不是 ExtraNCM 管理器插件源 API |
| 23 | StyleSnippet | 0.2.2 | - | ✅ | ⚠️ | 配置页可渲染；取消本地“+”的 prompt 会生成 null.less 并被当成 null 片段（插件缺少取消判断）；编辑器 URL 依赖旧 pluginPath/BETTERNCM_FILES_PATH 假设，未完整验证 |
| 24 | TinyNCM | 1.0.3 | - | ✅ | ✅ | 功能正常；默认关闭需配置。颜色修改只有重置，因插件请求的旧 skin.ls.css 返回 404，插件自身未适配 |
| 25 | ZoomNCM | 0.2.0 | - | ✅ | ⚠️（不推荐实现） | 配置页可打开，但“创建快捷方式并重启”未生效：插件生成的 .bat 使用 LF 换行，cmd 解析后变量为空。另：自建 bat/快捷方式并 taskkill 客户端的实现方式不推荐 |
| 26 | daily-recommend-history-30 | 2.2.1 | - | ✅ | ✅ | 配置、记录、当前账号/日期统计正常 |
| 27 | jp-furigana | 1.2.1 | - | ✅ | ✅ | 日语歌词振假名、配置页正常；插件包较大，首次加载会多等一会 |
| 28 | jp-furigana-plus | 1.6.5 | RefinedNowPlayingNext | ✅ | ✅ | 设置、振假名、RNP 歌词显示正常 |
| 29 | ncm-comment-filter | 0.2.5 | - | ✅ | ⚠️ | 评论界面过滤面板正常显示；黑名单实测未进行（用户不愿拉黑），功能待后续覆盖 |
| 30 | ncm-yotiman | 0.1.9 | RefinedNowPlayingNext | ✅ | ⚠️ | 配置页正常；自带 Yomitan/CloudmusicYomitan.exe，诊断 helperExists=true；实际查词未验证，需要启用并导入词典 |

## 框架已修复的问题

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

## 给插件开发者

### FluentProgressBar-Optimized

问题：安装后进度条不动，点击/拖动不跳转。

它仍针对旧版播放器结构：

~~~text
.m-player .prg .has
.m-player-fm .prg .has
#main-player .prg .has
~~~

3.1.41 的进度条已经改为：

~~~text
.slider-default
--track-precent
--cache-percent
~~~

插件通过给 .has 设置 width: 100% !important、transform 和绑定 pointerdown 来做顺滑动画；在新结构下找不到目标，却仍接管旧结构，最终让客户端进度表现异常。

建议：
- 先检测 .slider-default，新客户端走新实现；
- 不要再全局覆盖旧 .prg .has；
- 拖动应调用客户端原生 seek，而不是只改视觉 transform。

### LyricBarNext

问题：单独运行歌词不显示或只有一行；和 RNPNext 同装后，RNP 播放页歌词空白、歌词条卡死。

它使用了 RNPNext 的 DOM/CSS 约定：

~~~text
.rnp-lyrics-line
.rnp-lyrics-single-line-wrapper
.rnp-interlude
window.currentLyrics
~~~

但 manifest 的 requirements 是空的，只在 loadAfter 里写了 RNPNext。
单独安装时，这些歌词行缺少 RNPNext 的绝对定位样式，按普通文档流堆叠，被 overflow: hidden 裁掉。

建议：
- 二选一：声明 requirements: ["RefinedNowPlayingNext"]，或把所需布局 CSS 打包进自己；
- 与 RNPNext 协调 window.currentLyrics 和 .rnp-* 类名，避免同装时互相覆盖。

### HideLyric

问题 1：启用后桌面歌词不显示，关闭隐藏设置也不恢复。

原因不是窗口隐藏逻辑本身，而是插件用 app.exec 启动 HideLyric.exe daemon，框架旧实现会在 30 秒后杀掉它。daemon 先执行 hide，随后被 kill，后续 show 请求无法到达，窗口区域保持隐藏。

建议：插件侧也可以在启动 daemon 时记录 PID，在设置切换时确认 daemon 存活；不过 ExtraNCM 已修复 app.exec 的长进程行为。

问题 2：配置页预览图加载失败。

插件 manifest 写的是 preview.png，但 .plugin 包内没有这个文件，只有 HideLyric.exe 和 main.js。属于插件打包遗漏。

问题 3：客户端手动关闭桌面歌词后，播放音乐仍会冒出歌词窗口。

客户端关闭桌面歌词后，DesktopLyrics 窗口只是被客户端隐藏，窗口本身仍存在。HideLyric daemon 在 show 分支里直接调用 ShowWindow/SetWindowRgn 恢复窗口，不检查客户端桌面歌词开关，于是把已经停更的旧窗口重新显示出来；因为客户端不再更新内容，就会一直卡在最后一句。

建议：show 前检测客户端桌面歌词开关，或只在窗口本来就处于客户端允许显示状态时恢复；不要无条件 ShowWindow。

### JapaneseFonts

字体替换有效，但配置中多项被标为（失效）。

插件依赖的远程注音接口：

~~~text
https://convert-kuromoji-xhbfvqbgdc.cn-shenzhen.fcapp.run
~~~

当前返回 400 InvalidArgument（子域名无效），云函数已下线/失效。因此振假名、逐字注音、汉字修正、缓存清除都不可用。

这不是 ExtraNCM 的加载或 API 问题；插件需要换用可用接口，或明确标注仅支持字体替换。

### MiniLyrics

正常功能：小窗、逐字歌词、翻译、播放控制、置顶都可用。

问题：极少数音源返回的是无时间戳的 JSON 歌词（截图里形如 {"c":[{"tx":"作词: "},...]}），插件解析器没有识别这种格式，直接把它当成普通文本行显示。

建议：解析前检测 JSON/无时间戳格式；无法同步时过滤制作信息，或至少不要把原始 JSON 显示给用户。

补充：悬浮窗不依赖 ExtraNCM helper。它随包携带 MiniLyricsHost.exe，通过 app.exec 启动，再用 127.0.0.1 WebSocket 通信；点击小窗回主窗口时用的是客户端原生 winhelper.showWindow。

### ZoomNCM

配置页正常，但“创建快捷方式并重启网易云音乐”不生效。

框架侧发现并修复了一个兼容问题：BetterNCM 的 app.getNCMPath() 约定返回安装目录，ExtraNCM 之前返回 cloudmusic.exe 全路径，导致插件拼出 cloudmusic.exe\\cloudmusic.exe。

修复后仍有一个插件侧问题：插件写出的重启 .bat 使用 LF 换行。cmd.exe 对 LF-only 批处理解析异常，出现变量为空、快捷方式参数为空；转成 CRLF 后同样的 bat 可以正确生成快捷方式。

建议：插件生成 .bat 时使用 CRLF；或在写文件后自行验证快捷方式 Arguments。

**不推荐写法**：这个插件通过自建 .bat、创建 .lnk、taskkill 客户端、直接启动 exe 来实现缩放。即使功能修好，也不建议继续沿用：

- 绕过宿主启动流程，缩放参数只存在于快捷方式里；
- 杀客户端会让注入器、重连和恢复流程全部失效；
- 容易留下未清理的 bat/vbs/快捷方式；
- 无法被管理器感知、无法自动撤销。

v2 插件应申请 client.launch，由宿主校验启动参数并负责重启；不要自己操作进程/快捷方式。

### easy-audio-visualizer

配置页正常，但没有绘制频谱。

数据源有两种：

1. loadedPlugins.LibFrontendPlay.getFFTData()；
2. 页面里的 audio/video 元素。

当前客户端使用 C++ 原生音频后端，页面里没有 audio/video；同时未安装 LibFrontendPlay，manifest 的 requirements 也是空的。

结果：插件拿不到音频数据，只显示配置页。

建议：显式声明 LibFrontendPlay 依赖，或为 3.1.41 的原生音频后端提供数据源；没有数据源时应在配置页提示，而不是静默不显示。

### ActionEnhancement

插件描述的三项功能：

1. 粘贴歌曲链接自动搜索；
2. 右键“分享”复制歌曲 ID；
3. 鼠标在音量图标上滚轮调节音量。

实际检查：

- 粘贴搜索依赖 .j-search-input / .searchbox .cmd-input，当前客户端搜索框结构已经变化；
- 右键分享依赖 .btn-share / span[aria-label=morefunctions]，当前分享入口不再匹配；
- 获取 ID 还依赖 #root > *.__reactInst().pendingProps... 的旧 React 内部结构；
- 滚轮音量本来就是客户端自带功能，与插件无关。

所以三项都不应算插件能力；插件没有配置页，也没有其他可见功能。

建议：更新选择器，改用 betterncm.ncm 的播放/搜索 API，不要直接读 React 内部 store。

### PluginMarket

它不是普通扩展，而是 BetterNCM 自己的一套插件市场管理器。源码里直接做这些事：

- `betterncm.fs.writeFile("./plugins/" + file, blob)` 直接安装;
- `betterncm.fs.remove("./plugins/" + file)` 直接卸载;
- 直接删 `loadedPlugins[slug].pluginPath`;
- `betterncm_native.app.restart()` 重启客户端;
- 自己维护插件源、版本比较、依赖解析、安装状态；
- manifest 带 `hide: true` / `force-update: "*"`。

它绕过 ExtraNCM 管理器的市场源、权限确认、主题互斥、版本判定和插件状态记录。配置页加载插件表失败不是单纯 bug，而是这类“替代管理器”插件本身不应兼容。

结论：**不支持**。ExtraNCM 的插件安装/卸载必须由宿主管理器执行；v2 也不会提供插件直接写 plugins 目录、绕过市场确认的能力。

补充：v1 兼容层确实暴露了这些底层操作——`betterncm.fs.*` 可读写 ExtraNCM 数据目录（包括 `plugins/`）、`betterncm.app.exec` 可执行命令、`betterncm_native.app.restart` 可触发启动。PluginMarket 正是用这些原始 API 自己实现安装/卸载，而不是调用官方管理器 API。v1 是信任兼容模式，不能当安全边界；v2 用能力票据/宿主安装器收掉这些入口。

### DowngradeOK

这个插件不是普通功能插件，而是一个**降级/阻止更新工具**：

1. 从网易云 CDN 下载 2.10.13 安装包；
2. `Stop-Process -Name cloudmusic -Force` 杀掉客户端；
3. 静默安装到当前目录；
4. 读取 cloudmusic.dll，搜索 e8 81 f3 ff ff 并改成 b8 00 00 00 00，禁用更新调用；
5. 把 update 目录替换成只读文件；
6. 以管理员权限重启客户端。

问题：

- ExtraNCM 只支持 3.x，降到 2.10.13 后框架/注入全部失效；
- 直接修改客户端二进制，属于高风险非标准行为；
- 包内没有它引用的 7z.exe；
- 会反复尝试杀进程/管理员重启。

结论：**不支持，也不会支持**。这不是缺一个 iframe 路径兼容的问题，而是修改客户端安装目录/二进制/更新器的行为本身超出 ExtraNCM 的兼容与安全边界。即使修好 UI，也不应运行。

### DSTrans 配置页对比度

插件 CSS 有浅色分支：

~~~css
body.ncm-light-theme .llmt-root{color:#1f1f23}
~~~

但 ExtraNCM v1 配置浮层原来直接挂到 `document.documentElement`，不在 `<body>` 内，所以 `body.ncm-light-theme .llmt-root` 永远不匹配；同时浅色客户端也没有自动加 `ncm-light-theme` 类。

已修复框架侧：

- 配置浮层挂到 body；
- 根据客户端背景亮度临时加 `ncm-light-theme`；
- 关闭配置页时移除临时类。

现在 DSTrans 配置文字为深色，和浅色面板匹配。

### amll-ws-connector

配置页能打开，但一直显示：

~~~text
正在等待 InfLink-rs 插件加载...
~~~

InfLinkrs 3.4.0 的 manifest 是 native_plugin: backend.dll。ExtraNCM 当前不支持原生插件，所以 InfLinkrs 不会加载，AMLL connector 也就无法连接。

这不是外部 AMLL 播放器的问题；第一层依赖就已经不可用。

### DSTrans

配置页完整，能看到网易云版本、BetterNCM 版本、依赖检测、API 地址/Key/模型、测试连接等。

本次测试未安装 RNP、未提供 LLM API，所以：

- 配置页和依赖提示正常；
- 翻译功能未验证；
- 需要安装 RNPNext，并填入 OpenAI 兼容 API 后才能实际翻译。

### ncm-yotiman

配置页正常，自带 yomitan-host/CloudmusicYomitan.exe 和 WebView2 依赖，不依赖外部浏览器扩展。

运行诊断返回 helperExists=true、hasTrack=true；实际查词需要启用词典、导入 Yomitan 词典并划选歌词，本次未验证。

### rnp-video-background

配置页正常，能显示 RNP 依赖已加载、转换组件未安装、当前媒体未选择。

实际播放背景需要：

- 选择一个 MP4/WebM；
- 可选安装约 56 MB 转换组件；
- RNPNext 已安装。

本次只验证配置页和依赖状态，未验证视频播放。

### RevivedSource

插件全部逻辑只有一行：

~~~js
loadedPlugins.PluginMarket.addTemporaryCustomSource(
  'https://cdn.jsdelivr.net/gh/ReviveUnblockNCMInstaller/RevivedUnblockInstaller/'
);
~~~

它依赖 BetterNCM 的 PluginMarket 插件，而不是 ExtraNCM 管理器自己的插件源列表；manifest 也没有声明这个依赖。

所以单独安装时没有可见效果。这不是 ExtraNCM 缺少音源能力，而是插件设计为 PluginMarket 的附属源。

建议：要么声明并安装 PluginMarket 依赖，要么改用 ExtraNCM 的插件源 API/文档。

### remove-tracking-attribute

插件 hook 了 channel.call 的 winhelper.setClipBoardData，钩子确实生效，但只执行：

~~~js
replacedString.replace(/&?userid=\d+/, '')
~~~

当前网易云分享链接使用的是 uct2 等新追踪参数，例如：

~~~text
https://music.163.com/song?id=26115988&uct2=U2FsdGVkX1...
~~~

因此插件不会移除 uct2，链接看起来没有变化。

建议：改为用 URLSearchParams 移除已知追踪参数（userid、uct2 等），或提供可配置参数列表；不要只匹配 userid。

### material-u-theme-ncmv3

问题：主题和动态取色正常，但 3.1.41 下设置入口消失。

插件依赖旧版设置入口的选择器/插入位置。客户端更新后入口不再渲染，ExtraNCM 只是按 v1 方式加载插件，没有参与设置入口。

建议：更新打开设置的入口选择器，兼容 3.1.41 的页面结构。

### BGEnhanced

问题：仅主页背景生效、配置按钮对比度低、删除/选中按钮只在悬停时出现、选中后不能恢复默认。

这些来自插件自身：

- 背景 DOM 用 position: fixed; z-index: -1，只覆盖主页；
- 预览按钮 CSS 为 .bg-block .info { opacity: 0 }，只有 hover 才显示；
- 配置里只有 removeBackground，没有恢复默认/取消选中。

建议：如果需要全页面背景，补充页面容器适配；给配置按钮增加可见提示和恢复默认操作。

### rnp-video-background

问题：加载后自动执行 doctor 检查，会启动：

~~~text
tools/launcher.vbs
~~~

如果检查完成前插件被卸载，脚本文件已被删除，Windows Script Host 会弹“找不到脚本文件”。

建议：在 onUnload/onUninstall 中取消正在运行的 worker；启动前检查脚本是否存在，并处理失败而不是弹出 WSH 错误。

### advanced-playbar

不是 bug：插件只处理底部迷你播放栏：

~~~js
const SCOPE = '#page_pc_mini_bar';
~~~

正在播放页不在设计范围内；需要支持时再增加对应页面的选择器。

## 复测方法

1. 使用独立数据目录启动 ExtraNCM；
2. 只安装一个插件（依赖除外）；
3. 安装后等待插件初始化完成；
4. 手动检查功能、视觉、设置页；
5. 卸载后确认客户端原生功能恢复；
6. 涉及关机的插件（如 rnp-video-background）不要在初始化未完成时立即卸载。

## 分类规则

- 框架问题：ExtraNCM 的加载、API、CSS 注入、hijack、管理器导致；修。
- 客户端更新问题：网易云 3.1.41 的 DOM/API 变化导致插件失效；记录，等上游适配。
- 插件自身问题：插件代码、依赖声明、选择器、外部环境；记录，不在框架里做专用补丁。

## 不推荐的插件写法

以下写法即使能用，也不建议进入插件生态：

1. 直接写客户端安装目录、替换客户端文件/DLL；
2. 自建 bat/vbs/快捷方式启动或重启客户端；
3. 直接 taskkill 客户端进程或修改启动快捷方式；
4. 把配置写到客户端目录、系统目录或桌面；
5. 依赖客户端私有窗口类/私有进程路径做关键功能；
6. v2 插件使用任意 app.exec 或任意路径 fs 绕过宿主能力。

v2 的正确做法：

- 启动参数 → client.launch；
- 重启客户端 → 宿主受控重启；
- 插件数据 → plugin-data/<slug>/；
- 客户端本体 → 只读。

## 插件侧可以自行修复的问题

这些不需要框架改代码，插件改实现即可：

| 插件 | 插件侧问题 | 建议修法 |
|---|---|---|
| material-u-theme-ncmv3 | 3.1.41 设置入口消失 | 更新打开设置的选择器/插入点 |
| BGEnhanced | 只主页生效、按钮 hover 才显示、不能恢复默认 | 补页面容器适配、常显按钮、增加恢复默认 |
| LyricBarNext | 未声明 RNPNext 依赖、与 RNP 冲突 | 声明 requirements，或打包自己的布局 CSS；和 RNP 协调 |
| FluentProgressBar | 仍按旧 .prg .has 写样式/指针 | 改适配 .slider-default，不覆盖旧结构，拖动调用原生 seek |
| HideLyric | 关闭客户端桌面歌词后仍 show；卸载时序 | show 前检查客户端开关；卸载时取消 worker/检查 launcher |
| MiniLyrics | 无时间戳 JSON 歌词原样显示 | 解析 JSON/无时间戳格式，过滤制作信息 |
| JapaneseFonts | 远程注音云函数失效 | 换本地词典/新接口，或明确只保留字体功能 |
| TinyNCM | 颜色列表请求旧 skin.ls.css 404 | 改读取当前客户端颜色来源；失败时隐藏颜色区 |
| remove-tracking-attribute | 只删 userid，不删 uct2 | 用 URLSearchParams 删除已知追踪参数或可配置列表 |
| ActionEnhancement | 搜索/分享/React store 全是旧选择器 | 更新选择器，改用 betterncm.ncm API，不读 React 内部 |
| easy-audio-visualizer | 没有数据源 | 声明 LibFrontendPlay 依赖，或适配原生音频；无源时显式提示 |
| StyleSnippet | 取消 prompt 生成 null.less；editor URL 假设旧 pluginPath | 处理空 prompt；使用正确的插件资源 URL |
| rnp-video-background | 卸载竞态触发 WSH 找不到 launcher.vbs | onUnload 取消 worker；启动前检查文件是否存在 |
| RevivedSource | 依赖 PluginMarket 却未声明 | 声明依赖；或迁移到正式插件源 API（需框架能力） |
| ZoomNCM | 生成 LF 换行 .bat，变量为空 | 改用 CRLF；但更根本应改走宿主启动参数，不再自建 bat/快捷方式 |

### 不能通过“插件改实现”变成支持

- **PluginMarket**：它就是另一套管理器，要支持只能把它改成普通插件并调用宿主安装 API，不再是原插件；
- **DowngradeOK**：改客户端安装包/DLL 的行为本身不在支持范围，修 iframe 也没用。

### 有些仍然必须框架修

- RNPNext 启动后安装的 hijack 断点刷新；
- v1 index.css 自动注入；
- v1 配置浮层主题/body 挂载/z-index；
- app.exec 长进程不被超时杀掉；
- getNCMPath 返回安装目录；
- 外部网页窗口/iframe 不被误注入；
- 管理器打开配置时正确聚焦主窗口。

这些已经修掉，不应要求插件自己绕。
