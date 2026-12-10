# BetterNCM v1 / 3.x 插件兼容测试

> 测试环境：网易云音乐 3.1.41.205564，ExtraNCM 0.2.0，独立数据目录。
> 测试方式：每次只安装一个插件（依赖除外），安装后检查客户端页面是否加载，再卸载。
> 自动结果只代表**加载成功**，不代表插件功能、UI、配置页完全正常。

## 自动加载结果

| # | 插件 | 版本 | 依赖 | 加载 | 手动功能 | 备注 |
|---|---|---|---|---|---|---|
| 1 | `amll-ws-connector` | 0.1.4 | InfLinkrs | ✅ | ⏳ | 依赖 InfLinkrs；需要 AMLL 外部播放器环境 |
| 2 | `ActionEnhancement` | 0.1.9 | - | ✅ | ⏳ | 右键/搜索增强 |
| 3 | `advanced-playbar` | 1.3.0 | - | ✅ | ⏳ | 播放栏 |
| 4 | `AppleNowPlaying` | 0.5.70 | - | ✅ | ⏳ | 播放页视觉 |
| 5 | `BGEnhanced` | 0.3.8 | - | ✅ | ✅ | 功能通过；仅主页生效、删除按钮隐蔽、设置无法撤销，判断为插件自身设计/适配问题，不修 |
| 6 | `ncm-better-mv` | 1.1.0 | - | ✅ | ⏳ | MV 页面增强 |
| 7 | `DSTrans` | 0.7.2 | - | ✅ | ⏳ | 需要 LLM API / 配置 |
| 8 | `DowngradeOK` | 0.0.5 | - | ✅ | ⏳ | 涉及客户端降级行为 |
| 9 | `easy-audio-visualizer` | 0.3.2 | - | ✅ | ⏳ | 视觉/音频可视化 |
| 10 | `FluentProgressBar-Optimized` | 1.0.5 | - | ✅ | ❌ | 安装后进度条不动、拖动不跳转；卸载后立即恢复。插件按旧版 `.prg .has` 结构做视觉/指针接管，未适配 3.1.41 的 `.slider-default`，判断为插件自身问题 |
| 11 | `JapaneseFonts` | 1.0.3 | - | ✅ | ⏳ | 日文字体 |
| 12 | `FuriganaapifixedJanpaneseFonts` | 1.2.0 | - | ✅ | ⏳ | 日语歌词注音 |
| 13 | `HideLyric` | 1.1.3 | - | ✅ | ⏳ | 隐藏歌词 |
| 14 | `LyricBarNext` | 1.3.0 | - | ✅ | ⏳ | 歌词栏视觉 |
| 15 | `md3e-glass-theme` | 1.0.12 | - | ✅ | ⏳ | 主题，需检查整体视觉与切换 |
| 16 | `material-u-theme-ncmv3` | v1.0.8 | - | ✅ | ⏳ | 主题，需检查整体视觉与切换 |
| 17 | `MiniLyrics` | 0.9.11 | - | ✅ | ⏳ | 歌词显示 |
| 18 | `PluginMarket` | 0.8.4 | - | ✅ | ⏳ | 插件市场 UI；会与当前管理器功能重叠 |
| 19 | `rnp-video-background` | 0.2.2 | RefinedNowPlayingNext | ✅ | ⏳ | 依赖 RefinedNowPlayingNext；需要视频文件。加载时自动 doctor 会启动 `tools/launcher.vbs`，快速卸载会触发 WSH 找不到脚本（插件清理时序问题，待复测） |
| 20 | `RefinedNowPlayingNext` | 3.0.2 | - | ✅ | ⏳ | 启动后安装时 hijack 断点未刷新，已修复；待复测 | 正在播放页核心视觉插件 |
| 21 | `remove-tracking-attribute` | 1.0.2 | - | ✅ | ⏳ | 分享链接清理 |
| 22 | `RevivedSource` | 0.1.1 | - | ✅ | ⏳ | 音源恢复功能 |
| 23 | `StyleSnippet` | 0.2.2 | - | ✅ | ⏳ | CSS 片段 / 配置页 |
| 24 | `TinyNCM` | 1.0.3 | - | ✅ | ⏳ | 布局缩放 |
| 25 | `ZoomNCM` | 0.2.0 | - | ✅ | ⏳ | 界面缩放 |
| 26 | `daily-recommend-history-30` | 2.2.1 | - | ✅ | ⏳ | 日推记录功能 |
| 27 | `jp-furigana` | 1.2.1 | - | ✅ | ⏳ | 日语歌词注音 |
| 28 | `jp-furigana-plus` | 1.6.5 | RefinedNowPlayingNext | ✅ | ⏳ | 依赖 RefinedNowPlayingNext |
| 29 | `ncm-comment-filter` | 0.2.5 | - | ✅ | ⏳ | 评论过滤功能 |
| 30 | `ncm-yotiman` | 0.1.9 | RefinedNowPlayingNext | ✅ | ⏳ | 需要 Yomitan 外部词典环境 |

## 手动检查清单

按类别逐个安装，确认功能后把「手动功能」改为 ✅ 或 ❌：

### 视觉 / 主题

- `RefinedNowPlayingNext`：正在播放页布局、歌词、封面；**已发现框架问题：启动后安装带 hijack 规则的插件不会刷新断点，导致 Hijack 错误；已修复，待复测。**
- `rnp-video-background`：需要 RNP + 视频文件；加载时自动 doctor 会启动 `tools/launcher.vbs`，测试时不能在它完成前卸载；
- `md3e-glass-theme`：主题切换、整体视觉；
- `material-u-theme-ncmv3`：主题切换、动态取色；
- `BGEnhanced`：背景显示；**已发现框架问题：v1 插件 index.css 未注入，修复后复测。**
- `AppleNowPlaying`：播放页视觉；
- `advanced-playbar`：播放栏布局；
- `TinyNCM` / `ZoomNCM`：缩放是否正常；
- `FluentProgressBar-Optimized`：进度条；
- `LyricBarNext` / `MiniLyrics` / `HideLyric`：歌词行为。

### 功能

- `remove-tracking-attribute`：分享链接是否去掉追踪参数；
- `ActionEnhancement`：右键 / 搜索增强；
- `ncm-comment-filter`：评论过滤；
- `daily-recommend-history-30`：日推记录；
- `ncm-better-mv`：MV 页面。

### 外部环境 / 配置

- `amll-ws-connector`：需要 AMLL 环境；
- `DSTrans`：需要 LLM API；
- `ncm-yotiman`：需要 Yomitan；
- `PluginMarket`：可能与 ExtraNCM 管理器功能重叠；
- `StyleSnippet`：打开配置页；
- `DowngradeOK` / `RevivedSource`：涉及客户端/音源行为，需单独确认。

## 分类规则

- 框架问题：ExtraNCM 加载/ctx/宿主 API/管理器导致；修。
- 客户端更新问题：网易云版本变化导致选择器/API 失效；记录。
- 插件自身问题：插件代码/配置/外部依赖；记录，等上游更新。
