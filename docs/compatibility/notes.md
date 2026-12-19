# BetterNCM v1 插件问题笔记

> 配套矩阵：[COMPATIBILITY.md](../../COMPATIBILITY.md)
> **历史记录说明**：本页主要是跨版本（ExtraNCM 0.2.0–0.11.x / 客户端 3.1.41–3.1.44）的插件问题与复测笔记，保留当时的观察与修法；文中“当前/现在”等措辞指记录时点，不代表 1.0 现状。当前状态唯一事实源：[STATUS.md](../STATUS.md)；当前兼容结论以 [COMPATIBILITY.md](../../COMPATIBILITY.md) 为准。
> 环境（原始记录）：网易云音乐 3.1.41.205564 / ExtraNCM 0.2.0。3.1.44 后续验证：2026-12-11 P0 10/10 + smoke 17/17；0.8.0 P0 手工复测 10/10（5 ✅ / 5 ⚠️）；0.11.1 自动隔离 29/30（1 个为原生依赖预期失败）；完整 30 项功能矩阵仍待逐项复测。

## Leafmy BetterNCM-v3 分支专属 API 边界

> 2026-12-17 记录。以下不是 ExtraNCM v1 契约，也不为单个插件增加兼容补丁。

BetterNCM-v3（Leafmy 分支）的部分自研插件使用该分支自己的 v1 兼容层约定，例如 `NCM Font Manager` 0.1.3：

- **`window.plugin` 全局**：ExtraNCM 的 v1 入口只把 `plugin` 作为入口参数传入，不挂 `window.plugin`。插件应使用入口参数 `plugin.onLoad` / `plugin.onConfig`。依赖 `window.plugin` 的插件可能注册不了 `onConfig`，管理器因此没有配置入口。
- **Promise 形 `betterncm.ncm.call(cmd, ...args)`**：ExtraNCM 的 `ncm.call` 只同步透传 `window.channel.call`（见 [api-coverage](../plugin/api-coverage.md)），不是 Leafmy 分支把回调结果解包成 Promise 的包装。原生调用应使用 `channel.call(cmd, callback, args)` 或插件自行包装 Promise。
- **影响**：这类插件仍可通过 `manifest_version: 1` 扫描并 loaded（例如 NCM Font Manager 扫描 `ok: true`），但配置入口、字体枚举和原生 `player.setFont` / `player.setLRCFont` 等依赖会缺失或回退。ExtraNCM 不把它算作 v1 兼容层 bug，也不为 fork-only API 加兼容层；修法在插件侧。

以下按插件记录具体原因和插件侧修法。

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

插件用 app.exec 启动 HideLyric.exe daemon；daemon 被 kill 后 show 请求无法到达，窗口区域会保持隐藏。

建议：插件在启动 daemon 时记录 PID，在设置切换时确认 daemon 存活；app.exec 现在支持长期运行的 daemon。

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

BetterNCM 的 app.getNCMPath() 约定返回安装目录，当前 ExtraNCM 已按这个约定提供。插件侧问题：写出的重启 .bat 使用 LF 换行。cmd.exe 对 LF-only 批处理解析异常，出现变量为空、快捷方式参数为空；转成 CRLF 后同样的 bat 可以正确生成快捷方式。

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

补充（2026-12-15 更正）：v1 兼容层确实暴露了这些底层操作——`betterncm.fs.*` 可读写 ExtraNCM 数据目录（包括 `plugins/`）、`betterncm.app.exec` 可执行命令、`betterncm_native.app.restart` 可触发启动。PluginMarket 正是用这些原始 API 自己实现安装/卸载，而不是调用官方管理器 API。v1 是信任兼容模式，不能当安全边界。v2 通过词法兼容桥守卫拦截 v2 插件经词法参数拿到的 `betterncm.fs.*` / `app.exec` / 原始 `host.*` 等高风险入口，并给出替代指引；托管 `ctx.fs` 也限制在 `plugin-data/<slug>/`。但直接访问 `window.betterncm` 等原始全局仍可绕过，v2 不是安全沙箱；完整规则见 [v2-compat-guard.md](../plugin/v2-compat-guard.md) 与 [permissions.md](../plugin/permissions.md) §8。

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

ExtraNCM 的 v1 配置浮层会挂到 `<body>` 下，并根据客户端背景亮度同步浅色主题类，因此插件使用 `body.ncm-light-theme` 分支即可正确显示。当前 DSTrans 配置文字为深色，和浅色面板匹配。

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


#### rnp-video-background：卸载竞态（doctor / launcher.vbs）

问题：加载后自动执行 doctor 检查，会启动：

~~~text
tools/launcher.vbs
~~~

如果检查完成前插件被卸载，脚本文件已被删除，Windows Script Host 会弹“找不到脚本文件”。

建议：在 onUnload/onUninstall 中取消正在运行的 worker；启动前检查脚本是否存在，并处理失败而不是弹出 WSH 错误。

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

### StyleSnippet

配置页能渲染；取消本地“+”的 prompt 时会生成 null.less，并被当成名为 null 的本地片段。

编辑器 URL 依赖旧的 pluginPath/BETTERNCM_FILES_PATH 假设；当前框架提供的是本地绝对路径，不能直接拼出 editor.html。

建议：prompt 结果为空/null 时直接返回；改用正确的插件资源 URL。

### TinyNCM

默认关闭功能，需要用户配置后生效。

颜色修改区只有“重置”按钮：插件请求旧的 skin.ls.css 返回 404，解析不到颜色列表。

2026-12-13 / 3.1.44 复测确认：`orpheus://orpheus/style/res/less/default/css/skin.ls.css` 仍返回 404；字体修改、预设/自定义屏蔽正常，颜色修改不可用。

建议：改读当前客户端颜色来源；失败时隐藏颜色区或显示说明。

### material-u-theme-ncmv3

**2026-12-17 更正（ExtraNCM 1.1.2 / 3.1.44.205670，官方 v1.0.8）：** 之前「3.1.41 设置入口消失（3.1.44 已恢复）」和「自动隔离环境假阴性」的归因不成立。实际是插件 v1.0.8 自身的配置读取 bug，与客户端页面结构、RNP 的 `loadedPlugins.MaterialYouTheme` 检测和 ExtraNCM 的设置入口逻辑无关。

复现与证据：

- 主题本身生效；`#md-settings-menu-container` 已创建但为空，`#md-theme-setting-btn` 没有渲染。
- `ReactDOM.render` 插桩显示：渲染 `MDSettings` 时抛出 `SyntaxError: Unexpected token o in JSON at position 1`。
- v1.0.8 新增 `loadSettingsFromDisk`，从 `material-you-theme-config.json` 读入 `custom-scheme`（对象）和 `custom-dynamic-theme-color`（数组）并放入 `cachedConfig`；设置面板构造函数仍 `JSON.parse(getSetting('custom-scheme', ...))`，动态取色区和 main 仍 `JSON.parse(getSetting('custom-dynamic-theme-color', ...))`。对对象/数组再次解析时，`"[object Object]"` 触发上述报错。
- 把这两项按 JSON 字符串写回配置后，设置入口出现、设置面板可打开（3 个分区），刷新后仍正常；该操作仅用于确认归因，不是框架补丁。只改其中一项不完整，另一处同样会报错。
- 对照 Leafmy 的 `MaterialYouTheme` v1.0.4：它没有磁盘配置缓存，读 localStorage 原字符串，因此设置入口正常。给 `loadedPlugins.MaterialYouTheme` 加回别名（去掉 RNP 的 `no-material-you-theme` 类）仍不显示按钮，可排除 RNP 检测与本问题有关。

**2026-12-19 复验：** 该故障可逆，取决于配置值形态。12-17 排障时把 `material-you-theme-config.json` 的 `custom-scheme` / `custom-dynamic-theme-color` 按 JSON 字符串写回后，文件一直保持字符串形态。12-19 22:37 卸载 Leafmy v1.0.4 并重装官方 v1.0.8 后，v1.0.8 读到字符串值，设置入口与「Material You Theme (NCM v3)」设置面板正常显示。v1.0.8 bundle 仍调用 `JSON.parse(getSetting("custom-scheme"...))` / `JSON.parse(getSetting("custom-dynamic-theme-color"...))`，代码未修；若文件被写回对象/数组形态，设置入口仍会消失。所以不是「现在突然好了」，是配置文件正好已修成字符串形态。

修复方向（插件侧，框架不为其加兼容）：

- 读取 `custom-scheme` / `custom-dynamic-theme-color` 时兼容两种类型：`typeof value === 'string'` 才 `JSON.parse`；已是对象/数组直接使用。
- 或让 `loadSettingsFromDisk` 不再预先把这两项解析为对象/数组，保持旧 localStorage 的 JSON 字符串形态。
- 补回归：已有旧版 localStorage 或对象/数组型 `material-you-theme-config.json` 时 reload，设置入口和设置面板都应正常，不要求用户清配置。

ExtraNCM 侧无需改：v1 插件正常 loaded，`hasConfigPage=true`，主题槽位/权限也正常；缺的是主题自己挂载的顶栏按钮，不是管理器的「打开配置」入口。

### BGEnhanced

问题：仅主页背景生效、配置按钮对比度低、删除/选中按钮只在悬停时出现、选中后不能恢复默认。

这些来自插件自身：

- 背景 DOM 用 position: fixed; z-index: -1，只覆盖主页；
- 预览按钮 CSS 为 .bg-block .info { opacity: 0 }，只有 hover 才显示；
- 配置里只有 removeBackground，没有恢复默认/取消选中。

建议：如果需要全页面背景，补充页面容器适配；给配置按钮增加可见提示和恢复默认操作。

### advanced-playbar

不是 bug：插件只处理底部迷你播放栏：

~~~js
const SCOPE = '#page_pc_mini_bar';
~~~

正在播放页不在设计范围内；需要支持时再增加对应页面的选择器。


### 3.1.44.205670 / RNP 初测修正

2026-12-11 首轮测试中曾出现启用 RNP 后 `#root` 为空。后续隔离复测：

- 单独 RNP：加载正常；
- RNP 的 core-only / vendors-only / both 三种规则变体：页面均正常；
- 清理重复 RNP 安装、`plugins_dev` 监听与连续安装造成的多次重载后，整组 10 个 P0 插件 + RNP hijack 稳定，smoke 17/17；未进行完整功能矩阵逐项复测。

结论：首轮空白是测试环境干扰，不是 3.1.44 上 RNP 规则本身的必然崩溃；后续仍应避免重复安装同名插件和并发重载。

## md3e-glass-theme

版本：1.0.12；客户端：3.1.44.205670；框架：0.8.x。

### 现象

1. 打开播放页后收起；
2. 点击任意按钮切页；
3. 播放页短暂显示后立即收起；
4. 之后切页不再显示播放页，直到再次打开/收起播放页。

禁用 MD3E 后不再出现，确认是插件侧问题。

### 定位

MD3E 的 Vinyl keep-alive stage 逻辑（插件 `main.js`，v1.0.12）：

- `keepAliveCollapsed`（约 L5818）；
- `isVinylOpenNow()`（约 L6262）：`keepAliveCollapsed=true` 时始终返回 false；
- `canUseKeepAliveStage()`（约 L6939）；
- `collapseKeepAliveStage()`（约 L6962）：收起时设置 `md3e-stage-keepalive-*` 并剥离网易云原生 `vinyl-mode`/`vinyl-mainpage-hidden` 类；
- `htmlMinibarObserver` / `bodyClassObserver`（约 L7720、L7752）：在 `keepAliveCollapsed` 时持续调用 `stripNcmVinylShellClassesForKeepAlive(false)` 剥离原生类；
- 点击处理（约 L8269）：收起状态只处理特定播放栏/展开目标。

切页时网易云原生会重新添加 `vinyl-mode`/`vinyl-mainpage-hidden`，插件的 MutationObserver 立即再次剥离；这会造成播放页一帧显示后收起，并把原生 vinyl shell 状态留在不一致状态。`keepAliveCollapsed` 仍为 true，后续普通切页不会触发展开，只有重新打开/收起播放页才会重置。

### 插件侧修法建议

- `keepAliveCollapsed` 期间不要在每次 DOM mutation 上无条件剥离原生 vinyl 类；只处理明确的收起动画帧；
- 检测到页面/路由切换时调用 `exitKeepAliveState(true)` 或 `expandKeepAliveStage()`，重置 keep-alive 状态；
- 或给 keep-alive 加短期抑制标记，避免插件自己触发的类变化反复进入 observer。

### 结论

插件功能主体可用；播放页收起 + 切页存在插件侧状态机 bug。框架不接管播放页路由，暂不在框架侧打补丁。

（补记：该结论基于 0.8.x；0.13 起框架提供 `ctx.pages` 状态 API，但仍不接管播放页路由与插件 keep-alive 状态机。）

## AppleNowPlaying

版本：0.5.70；客户端：3.1.44.205670；框架：0.8.x。

### 现象

- 加载正常；配置页正常；
- 播放页歌词在拖动进度条或点击歌词跳转后定位不准确，当前行与实际播放位置不一致。

### 定位

插件使用自己的歌词播放器和 transport 时钟（`main.js` v0.5.70）：

- `progress` 共享流与 `seekSequence`：约 L5164–L5261；
- 位置/时长换算与 native progress 选择：约 L5278–L5314；
- `seek(id, seconds)`：约 L5456；
- 歌词 clock / `pendingSeek` / `deferredSeek` / `seekAlignment`：约 L6091 起；
- `setCurrentTime(time, seek)`：约 L3884。

拖动/点击歌词后，插件先发起 seek，但歌词播放器仍可能保留旧的 spring/clock 位置，等下一次 progress 才对齐；`seekSequence`/`seekAlignment` 没有在 seek 返回时用实际位置强制重同步，导致短暂/持续的歌词行偏移。

### 插件侧修法建议

- seek 发起时立即把目标秒数换算成毫秒并调用 `setCurrentTime(targetMs, true)`；
- 清空 `pendingSeek`/`deferredSeek`/`seekAlignment`，避免旧的延迟同步覆盖；
- seek 返回后以实际 `position` 再同步一次，而不是只依赖下一条 progress；
- 校验 plugin position 单位（秒/毫秒）与 native progress 一致。

### 结论

加载/配置正常，歌词 seek 对齐存在插件侧时钟同步缺陷；框架不接管歌词行渲染，暂不在框架侧打补丁。
## RefinedNowPlayingNext

版本：3.0.2；客户端：3.1.44.205670；框架：0.8.4 本地构建。

### 已确认

- 加载正常，播放页可用；
- 早期 Hijack 错误是框架 `getSucceededHijacks()` 只返回小写 slug、插件匹配 `RefinedNowPlaying` 大小写失败导致的误报；0.8.4 已同时返回插件显示名。

### 遗留小问题

1. 拖动进度条后歌词行定位略有误差；点击歌词行跳转正常。
2. 首次进入播放页时音量条显示中间位置，即使客户端实际音量为 100%；调整音量功能正常。

### 定位

插件 `main.js` v3.0.2 的 volume/lyric 组件：

- 音量初始值：`Pm()` 读取 `localStorage.NM_SETTING_PLAYER.volume`，失败时 fallback `.5`：
  `var v=xm(function(){var e=Pm();return null!==e?e:.5}())`；
- `Pm` 只读 localStorage，不读取当前 native/宿主音量，所以首次进入显示 50%；
- 进度条 `onAfterChange` 调用 native `audioplayer.seek` 并更新本地 `f(t)/h(t)`，但歌词 clock 的 `_.current` 仍来自后续 `PlayProgress` 事件，没有在 seek 时立即重同步；
- 点击歌词行走另一条 jump 路径，因此定位正常。

### 结论

两个都是 RNP 插件自身的初始状态/seek 同步问题，不是框架接管了音量或歌词。框架暂不改。

## ncm-better-mv

版本：1.1.0；客户端：3.1.44.205670；框架：0.8.4 本地构建。

### 已验证

- 插件加载、MV 播放正常。

### 对齐包安装失败

- BetterMV 对齐包约 485MB，分片模型单个约 99MB；
- 旧 host 的 JSON/base64 请求体上限 64MB，写入 48.5MB 的 `aligner-runtime.zip` 时 base64 已超过限制，请求被销毁，页面显示 `Failed to fetch`；
- 已提高到 256MB，并新增流式二进制写入接口；本地 0.8.4 重新构建后实测**对齐包下载、安装、删除均正常**。流式写入已实测 100MB 成功，不再依赖 base64 JSON。
   （注：这里的 256MB 指当时 JSON 请求体上限；后续管理器本地安装改为二进制流式上传、市场单包上限提高到 512MB，见 [STATUS.md](../STATUS.md)。）

### OBS 输出失败

- `bettermv-obs.exe` 已复制并启动，端口 32109 在监听；
- 但启动参数 `--root` 被传入为 `"C:\...\ncm-better-mv\"`（带一层引号），服务根路径无效；
- 手工用正确 `--root C:\...\ncm-better-mv` 启动同一 exe，`GET /` 返回 200；
- 插件命令构造使用 `QD()` 双重引号，与当前框架 `app.exec` 的 cmd 命令解析不一致；这是插件/兼容层参数引用问题。
- 决定：记录为**兼容性限制，不修**；OBS 输出为可选功能，不在框架侧改写通用 app.exec 命令解析。

### 结论

MV 主体正常；对齐包失败已由框架请求体上限修复；OBS 输出需插件修正命令引号或后续兼容层适配。
## jp-furigana

版本：1.2.1；客户端：3.1.44.205670；框架：0.8.4 本地构建。

### 现象

- 配置页提示：`当前 BetterNCM 缺少文件替换接口，请更新 BetterNCM`；
- 外部歌词来源报：`获取失败: UtaTen: 未找到同名歌曲`。

### 定位

- 插件保存外部歌词缓存时优先调用 `betterncm.fs.rename`；框架 v1 兼容层漏了 `rename`，插件才回退到 `betterncm.betterncmFetch`，两者都没有就报“缺少文件替换接口”。host 端 `/api/fs/rename` 本来已存在，补上客户端封装即可。已在本地 0.8.4 补 `betterncm.fs.rename`。
- UtaTen 的“未找到同名歌曲”是外部检索匹配失败：插件先按歌名+歌手严格匹配，再放宽歌手。后续复测该曲已成功获取 UtaTen 振假名；编辑模式、本地歌词管理也正常。

### 结论

文件替换接口问题已由框架修复；UtaTen 单曲未匹配属于外部歌词源，继续观察。
