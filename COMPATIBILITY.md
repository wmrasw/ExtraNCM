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
| ⛔ | 永久不支持 / 不建议运行 |

> **重要：加载成功不等于功能正常。**
> 下表的“加载”列只代表 ExtraNCM 能安装并执行插件；是否真的可用看“手动验证”列。

## 结果概览

| 手动结果 | 数量 |
|---|---|
| ✅ 功能正常 | 10 |
| ⚠️ 可用但有缺陷/未完整验证 | 11 |
| ❌ 不可用 | 7 |
| ⛔ 永久不支持 | 2 |

总计 30 个插件，全部完成安装/加载检查；其中 28 个完成至少一次手动界面或功能检查。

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

## 详细插件问题

按插件的具体原因、修法和复现说明见 [docs/compat-notes.md](docs/compat-notes.md)。

## 未声明 3.x 的插件

- 市场索引未声明 `ncm3-compatible: true` 的条目不纳入本兼容矩阵；
- 允许安装时只做二次确认，不承诺兼容；
- 不批量手动测试“未声明”插件，避免把 2.x/原生/废弃插件混进兼容结论；
- 如确实要测，单独标为“探索性”，不写成已支持。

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
