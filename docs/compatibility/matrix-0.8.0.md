# ExtraNCM 0.8.x × 网易云 3.1.44 兼容复测

> 目标客户端：**3.1.44.205670**
> 框架版本：**0.8.0 自动隔离基线；0.8.3 / 0.8.4 本地构建手工复测**
> 状态：P0 自动隔离 10/10 通过；P0 功能/配置手工复测 10/10 完成（5 ✅ / 5 ⚠️）。⚠️ 均为插件侧问题或已记录兼容限制，详见 [notes.md](./notes.md)。

## 原则

- 每插件独立数据目录、独立 host；
- 只安装目标插件及其已声明依赖；
- 加载成功不等于功能正常，必须检查界面/交互/配置/卸载；
- 主题、播放页、combo 插件分别测，不能批量同装；
- 卸载后确认客户端原生功能恢复。

## 工具

~~~bash
npm run smoke
npm run compat:isolated -- --plugins <slug1>,<slug2>
~~~

说明：`compat:isolated` 只验证安装/加载/页面健康，不能代替人工功能结论。

## P0 优先级

| # | 插件 | 版本 | 历史结论 | 0.8.0 + 3.1.44 | 必测点 |
|---|---|---|---|---|---|
| 1 | advanced-playbar | 1.3.0 | ✅ | ✅ 功能/配置 | 底部迷你播放栏、播放控制、卸载恢复 |
| 2 | AppleNowPlaying | 0.5.70 | ✅ | ⚠️ 加载/配置正常；歌词 seek 偏移 | 播放页动画、设置、歌词行定位 |
| 3 | ncm-better-mv | 1.1.0 | ✅ | ⚠️ MV/对齐包下载删除正常；OBS 兼容限制不修 | MV 打开/播放、对齐包、配置页 |
| 4 | FuriganaapifixedJanpaneseFonts | 1.2.0 | ✅ | ✅ 功能/配置 | 本地词典注音、字体、逐字歌词 |
| 5 | md3e-glass-theme | 1.0.12 | ✅ | ⚠️ 主题/配置正常；播放页收起+切页 bug | 主界面主题、设置入口、播放页收起/切页 |
| 6 | RefinedNowPlayingNext | 3.0.2 | ✅ | ⚠️ 可用；进度拖动歌词略偏、首次音量显示50% | 播放页、歌词、主题、设置 |
| 7 | TinyNCM | 1.0.3 | ✅ | ⚠️ 字体/屏蔽正常；颜色不可用 | 配置页、隐藏组件、字体修改、颜色修改 |
| 8 | daily-recommend-history-30 | 2.2.1 | ✅ | ✅ 功能/配置 | 每日推荐写入、账号/日期统计、30 天清理 |
| 9 | jp-furigana | 1.2.1 | ✅ | ✅ 功能/配置 | 振假名、编辑模式、本地歌词管理、UtaTen |
| 10 | jp-furigana-plus | 1.6.5 | ✅ | ✅ 功能/配置 | 振假名、RNP 歌词、设置、依赖 RNP |

### P0 自动隔离结果（2026-12-12）

- 框架：0.8.0；客户端：3.1.44.205670；
- 工具：`npm run compat:isolated`，每插件独立数据目录 + host/client；
- 结果：**10 / 10 安装 / 加载 / 页面健康 PASS**；
- 版本：advanced-playbar 1.3.0、AppleNowPlaying 0.5.70、ncm-better-mv 1.1.0、FuriganaapifixedJanpaneseFonts 1.2.0、md3e-glass-theme 1.0.12、RefinedNowPlayingNext 3.0.2、TinyNCM 1.0.3、daily-recommend-history-30 2.2.1、jp-furigana 1.2.1、jp-furigana-plus 1.6.5；
- 这轮**不证明具体功能正常**，功能/配置/视觉仍需手工复测。

### 手工复测记录

- md3e-glass-theme 1.0.12：主题/设置功能正常；配置页可读；配置页打开时网易云可切到前台（0.8.3 本地修复托盘聚焦）。
- md3e 播放页收起后切页异常：插件 keep-alive 状态机问题，已定位到 `main.js` keepAlive/observer 逻辑，详见 [notes.md](./notes.md#md3e-glass-theme)。
- advanced-playbar 1.3.0：加载正常；主页播放栏修改正常；旧设置页正常。
- AppleNowPlaying 0.5.70：加载正常；配置页正常；拖动进度条/点击歌词跳转后歌词定位不准确，已定位为插件 transport/歌词 clock 同步问题，详见 notes。
- ncm-better-mv 1.1.0：加载/MV 播放正常；对齐包下载/安装/删除正常（流式写入修复）；OBS 输出参数引用问题记录为兼容限制。
- TinyNCM 1.0.3：配置页正常；预设屏蔽项、自定义屏蔽、字体修改正常；颜色修改因旧 skin.ls.css 404 不可用（插件侧）。
- daily-recommend-history-30 2.2.1：日推记录正常；配置页正常；30 天保留设置正常。
- jp-furigana 1.2.1：配置/振假名正常；`betterncm.fs.rename` 已由框架补齐；UtaTen 获取、注音编辑、本地歌词管理正常。
- jp-furigana-plus 1.6.5：依赖 RNP 已安装；加载、振假名/RNP 歌词、设置正常；依赖缺失提醒和含外部程序徽章已验证。
- FuriganaapifixedJanpaneseFonts 1.2.0：本地词典注音、字体、逐字歌词、配置正常。
- RefinedNowPlayingNext 3.0.2：加载/播放页正常；Hijack 误报已由框架修复；遗留进度拖动歌词轻微偏移与首次音量显示 50%，均为插件侧，详见 notes。
- 测试中移除主题时出现过一次主界面空白，属于测试过程中主题层切换残留，重新加载后恢复；未复现为正常启动问题。

P0 通过标准：安装、加载、核心功能、配置、卸载全部正常；出现框架回归则阻断 0.8.x。

## 高价值非 P0

| # | 插件 | 版本 | 历史结论 | 0.8.0 + 3.1.44 | 重点 |
|---|---|---|---|---|---|
| 11 | BGEnhanced | 0.3.8 | ⚠️ | 待测 | 背景、设置入口、恢复默认（插件侧已知缺陷） |
| 12 | DSTrans | 0.7.2 | ⚠️ | 待测 | 配置对比度、RNP 翻译链路（需外部 API） |
| 13 | JapaneseFonts | 1.0.3 | ⚠️ | 待测 | 字体替换、外部注音服务状态 |
| 14 | MiniLyrics | 0.9.11 | ⚠️ | 待测 | 小窗/歌词/控制、无时间戳歌词 |
| 15 | HideLyric | 1.1.3 | ⚠️ | 待测 | 桌面歌词开关、卸载时序 |
| 16 | ncm-comment-filter | 0.2.5 | ⚠️ | 待测 | 评论过滤面板、黑名单（如可测） |
| 17 | StyleSnippet | 0.2.2 | ⚠️ | 待测 | 配置页、片段编辑/应用、取消空片段 |
| 18 | material-u-theme-ncmv3 | 1.0.8 | ⚠️ | 待测 | 主题、设置入口是否仍消失 |
| 19 | ncm-yotiman | 0.1.9 | ⚠️ | 待测 | 配置页、Yomitan 查词（需词典/外部进程） |
| 20 | rnp-video-background | 0.2.2 | ⚠️ | 待测 | RNP 视频背景、launcher.vbs/卸载 |

## 暂不复测

- `amll-ws-connector`：依赖原生插件 InfLinkrs，框架不支持；
- `DowngradeOK`、`PluginMarket`：永久不支持；
- `RevivedSource`：依赖 PluginMarket；
- 其余 ❌ 插件按历史结论保留，等上游适配或框架 API 变化后再测。

## 记录模板

每个插件完成后补：

~~~text
插件 / 版本：
安装：PASS/FAIL
加载：PASS/FAIL
页面健康：PASS/FAIL
核心功能：PASS/FAIL（说明）
配置页：PASS/FAIL
卸载恢复：PASS/FAIL
框架问题：是/否（链接 issue）
插件问题：是/否（说明）
~~~

## 发版门槛

- P0 10/10 通过；
- smoke 通过；
- 高价值非 P0 至少覆盖 5 个；
- 任何框架回归先修，不用插件侧问题阻塞发版。
