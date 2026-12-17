# 0.11.1 人工功能抽样记录

> 测试时间：2026-12-14
> 框架：0.11.1
> 客户端：3.1.44.205670
> 测试数据：独立临时数据目录，不影响日常数据

> **2026-12-17 更正**：下文 Material You 的「自动隔离假阴性」判断不成立。该空容器由插件 v1.0.8 的配置缓存再次 `JSON.parse` 抛错导致（`custom-scheme` 对象 / `custom-dynamic-theme-color` 数组），并非隔离环境时序或后台节流。详见 [notes.md](./notes.md#material-u-theme-ncmv3)；本文其余抽样记录保留。

## 抽样名单

| 插件 | 版本 | 抽测项 | 结果 |
|---|---|---|---|
| BGEnhanced | 0.3.8 | 背景 DOM 注入、设置弹窗 | ✅ 通过 |
| StyleSnippet | 0.2.2 | 配置页、样式片段实际应用 | ✅ 通过 |
| HideLyric | 1.1.3 | 配置页、选项渲染 | ✅ 通过（预览图缺失为已知插件问题） |
| JapaneseFonts | 1.0.3 | 配置页、失效项提示 | ✅ 通过（失效项为插件/外部服务问题） |
| material-u-theme-ncmv3 | v1.0.8 | 主题注入、设置入口 | ✅ 通过（用户手动确认设置面板正常） |

## 详细记录

### BGEnhanced

- `BGEnhanced-BackgoundDom` 已插入，Body 带有 `BGEnhanced` 类；
- 管理器的“旧版应用内设置”可打开 BGEnhanced 设置弹窗，能看到视频/CSS/图片/随机二次元等背景来源和缩放/模糊/明度控件；
- 背景默认未配置，因此主页面没有实际背景图，符合插件默认行为。

### StyleSnippet

- 配置页可打开，显示“悬浮底栏”开关及 External/Local 片段列表；
- 页面中存在 `#StyleSnippetStyles`，实际包含 `300-floating-playbar` 规则，说明片段已应用；
- 取消本地片段生成的 `null.less` 问题仍是插件侧已知问题，未在本次抽样中触发。

### HideLyric

- 配置页可打开；自动隐藏无歌词桌面歌词、暂停时隐藏、切歌检查延迟、无意义字符阈值控件均正常渲染；
- `preview.png` 加载 404，属于插件包内缺失，和矩阵记录一致。

### JapaneseFonts

- 设置页可打开并渲染日文字体样例；
- 插件自身把“日文振假名/逐字歌词/注音字体尺寸/汉字修正”标为失效，远程注音服务不可用，属于插件侧限制；
- 本次未播放带日语歌词的歌曲，未对歌词字体替换做进一步确认。

### material-u-theme-ncmv3

- 主题样式已应用：Body 带有 `material-you-theme md-dynamic-theme md-light`；
- 用户在实际客户端手动测试，设置面板正常打开，Material You 配色/方案选择可见；
- 自动隔离截图中 `#md-settings-menu-container` 为空，判断为测试环境限制，不作为失败结论；以手动结论为准。

## Material You 假阴性原因分析

自动隔离环境观察到设置按钮为空后，做了补充核查：

1. 插件源码先等待 `#page_pc_main_nav`，创建 `#md-settings-menu-container`，再轮询等待 `window.ReactDOM` 和 `window.React`，最后调用 `ReactDOM.render` 挂载按钮；
2. 测试页里 `React/ReactDOM` 全局存在，`ReactDOM.render` 单独渲染测试元素也成功，说明框架没有移除这些全局能力；
3. 同一插件在真实客户端正常启动后，`#md-settings-menu-container` 内已经出现 `#md-theme-setting-btn`，与用户手动测试一致；
4. 自动隔离环境经历了多次安装/重载，且客户端窗口不一定处于前台，插件异步挂载可能被时序或后台节流影响。

~~结论：这是自动隔离环境的假阴性，不能据此判定 Material You 或框架失败。后续自动截图若再遇到空容器，应同时在真实前台客户端复核，或在插件挂载处加日志。~~（2026-12-17 更正：非假阴性，见文首说明。）

## 结论

- 5 个抽样全部通过；
- 自动隔离健康通过不等于人工功能正常，本记录只覆盖上述抽测项；
- ~~Material You 设置入口在真实客户端已确认正常；自动隔离空容器为假阴性，不作为结论。~~ 2026-12-17 更正：设置入口时有时无来自插件 v1.0.8 的配置缓存 `JSON.parse` bug，见 notes。
