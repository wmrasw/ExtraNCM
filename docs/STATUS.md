# ExtraNCM 当前状态

> 本页是**当前状态唯一事实源**；其他文档只链接这里，不复制整段状态。
> 更新于 2026-12-15（0.14.0 已发布）。

## 版本

| 项 | 值 |
|---|---|
| 框架版本 | **0.14.0** |
| master 未发布 | 1.0 前清理：v2 边界澄清、player chrome 去耦合、v2 v1 兼容桥守卫（拦截/提醒）、`ctx.host.netFetch` 去重、v1 兼容全局类型补全 |
| 目标客户端 | 网易云音乐 3.1.x；完整验证基线 **3.1.41.205564**；当前目标 **3.1.44.205670 P0 10/10 + smoke 17/17** |
| 兼容 API | v2 API 2.0 / v1 BetterNCM 兼容 |
| 市场源 | 官方源只收录 `spectrum-overlay` |

## 验证状态

| 项 | 状态 |
|---|---|
| `npm run check` | 0 failed |
| `npm test` | 126 pass / 0 fail |
| helper 权限/归属 | 真机探针（3.1.44，helper 0.4.0）：v2 带票据调用 `app.captureScreen` 被拒（仅允许 `overlay.*`）；A 占用 overlay/FFT 时 B 收到明确占用错误；A close 后 B 可接管；A 禁用/页面重载后 owner 自动释放、B 可接管；`/api/helper/status` 返回 capabilities 与 owners；v1 原始通道保持兼容；owner 状态机抽为 `src/host/helper-ownership.mjs`，`test/helper-ownership.test.mjs` 5 条单测覆盖首占/busy/close/stop/卸载释放/v1 抢占/互不干扰 |
| v2 兼容桥守卫 | 旧版配置页：v2 `onConfig` 忽略 + 开发者提醒 + 渲染器拒绝；v1 旧配置页仍可渲染（真机探针）。其余：真机探针（3.1.44）：10 项高风险 v1 调用被 `EXTRANCM_V2_COMPAT_BLOCKED` 拦截且未触达原始实现；`readConfig`/`findApiFunction` 首次调用输出 `[v2-compat]` 开发者提醒（重复调用不刷屏）；`ncm`/`services`/`app` 只读/`dom`/`require` 正常；v1 探针原始 `exec`/`fs`/`host`/`native fs`/`betterncmFetch` 仍可用且读文件成功；两个示例与纯主题无回归 |
| `npm run smoke` | 0.14.0 示例环境（2 插件）：16/17 通过；host/attach/page/runtime/api-surface/v2/diagnostics 全过，唯一失败为 `hijack` 0 规则（未安装带 hijack 的 v1 插件，非回归）；10 插件 17/17 为 0.13.2 记录 |
| CI / Windows build | v0.14.0 发布构建 success（Release workflow run 49533862376；tag v0.14.0） |
| 隔离兼容 | 0.11.1 × 3.1.44 全量自动隔离 29/30 通过（1 个为原生依赖预期失败），报告见 docs/compatibility/isolated-0.11.1.md |
| 完整功能矩阵 | 3.1.44：P0 10/10 加载/健康通过，smoke 17/17；0.8.0 + 3.1.44 P0 自动隔离 10/10 通过；P0 功能/配置手工复测 10/10 完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录兼容限制），清单见 [matrix-0.8.0.md](compatibility/matrix-0.8.0.md) |
| 干净环境安装 | Windows 10 22H2 + WebView2 158.0.4370.61 + 3.1.44.205670 干净 VM：0.8.0 验收更新/卸载/插件保留/客户端运行中更新/下载取消/全局热键/WebView2 缺失自动安装；0.9/0.10 未在干净 VM 重跑，已在本机验证 0.8.4→0.9.0、0.9.1→0.10.0、0.11.1→0.12.0、0.12.0→0.13.0、0.13.0→0.13.1、0.13.1→0.13.2、0.13.2→0.14.0 更新；0.14.0 升级后 current.txt/卸载项为 0.14.0、插件与配置保留、安装版 runtimeVersion=0.14.0、客户端 3.1.44 注入与 theme/player 示例验证通过、更新检查 current=latest；便携版 0.14.0 在隔离 `LOCALAPPDATA` 下启动 host 成功（runtimeVersion=0.14.0）；干净 VM 未重跑 |

## 已实现能力

- v1：BetterNCM 插件、配置页兼容、hijacks、热启用/禁用；
- v2：manifest 校验、ctx 能力票据、slots、library、`ctx.events` 语义事件、库导出契约、`ctx.layers` 受控层级（underlay 真背景 / takeover 整页接管与底层隔离）、`ctx.pages` 页面状态/安全内容区/自动挂载/返回、`ctx.theme` 托管样式与 owner 信号、SSE 配置推送、`ctx.ncm.getPlaybackState`/`seek`（0.13.2 修复 seek 后回读偏移；0.14 接入 `AudioPlayer.subscribePlayStatus` 同步原生拖动/恢复播放/状态，并修复重载后首次播放）、`incompatibleWith` 冲突提示、client.launch、market.sources、audio.fft、process.spawn（声明二进制）、`ctx.fs.pickFile` 受限文件导入、config.schema min/max/pattern/format:color；
- 播放页插槽：`ctx.pages.mount(node, { slot:'player-content' })` 只保留“插入原生容器 + 隔离原生内容 + 卸载清理”，随原生动画展开/收起；布局、原生 chrome 透明化/隐藏与安全区 padding 由 `player-takeover` 示例用 DOM/CSS 自行处理；`theme-accent` 2.0 重写（完整 `--color*` 桥接、浅色默认/深色可选、纯主题播放页协调）；历史 0.14 记录见 [player-takeover-0.14.md](compatibility/player-takeover-0.14.md)；
- v2 边界（1.0 前清理）：明确 v2 是 v1 的扩展；安全/通用 v1 能力（`ncm`、`services`、`utils`、`app` 只读信息、`dom` 等）继续放行；**v2 词法兼容桥守卫**拦截 `app.exec`/任意路径 `fs`/原始 `host.*`/`plugin.*`/`betterncmFetch`/`native.fs`，对 `ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用给插件开发者控制台提醒；直接访问 `window.betterncm` 等仍可绕过，不是沙箱；v1 插件不受影响；`ctx.ncm` / `ctx.services` 是原始对象别名；`ctx.host.netFetch` 重复封装已移除；旧版 `onConfig` 配置页对 v2 忽略并提醒、渲染器拒绝，v1 保留；详见 [v2-compat-guard.md](plugin/v2-compat-guard.md) 与 [boundary.md](framework/boundary.md) 第 8 节；0.14 的 v2 属内部实验期，不保留旧选项/旧框架兼容分支；
- 管理器：插件/配置/市场/诊断/设置、槽位冲突、v2 徽章、权限确认、原生依赖阻断、长操作遮罩/超时；宿主每 4 秒拉取 `/api/snapshot` 并通过 WebView2 消息静默更新；插件详情支持主页/源码与包内更新日志；本地安装改为二进制流式上传；市场安装流式下载；关于页含检查更新、下载进度/取消、SHA256 校验和安装更新；
- helper：可选伴生进程，提供悬浮窗、系统输出 FFT、主屏截图、NCM 窗口外框、文件选择框、资源管理器定位、管理器全局热键；v2 单实例独占、`helper.overlay` 仅 overlay.*；详见 [helper.md](framework/helper.md)；
- 工具：插件脚手架（extension/theme/player/combo/page/pickfile/library）、打包器、隔离兼容工具、便携版构建（M2.0）、per-user 安装器（M2.1）、WebView2 Runtime 检查/自动安装下载页；
- 性能：事件循环监控、异步进程探测、SSE FFT；host 常驻日志（5MB 轮转、脱敏、诊断页读取）；
- 生命周期：客户端退出且管理器关闭后 host 静默退出；管理器通过 5 秒心跳保活；
- 快捷方式：独立“网易云音乐（ExtraNCM）”入口 + 可选网易云图标 + 管理器桌面入口；不修改公共桌面原快捷方式；
- 网易云位置：安装器自动检测/浏览选择 `cloudmusic.exe`；便携版首次启动向导；设置页可修改保存；
- 分发：便携 ZIP + per-user 安装器；均未签名；
- 文档：Apache-2.0 代码、CC BY 4.0 文档；`check:release:source` 校验 package/lock/Inno 与 README/STATUS/COMPATIBILITY/release.md 当前版本一致（进入 CI）。

## 已知限制

- 不支持 native DLL 插件、2.x、客户端本体修改/降级/替换型市场；
- v1 插件是信任模式；v2 权限是声明 + 托管路径检查，也不是安全沙箱；v1 兼容全局/DOM/页面 token 不受其约束（保留必要放权）；
- helper 可选；audio.fft 依赖 helper/NAudio；
- 圆角 API 仅为 v1 兼容占位；
- P0 10 个插件在 3.1.44 的功能/配置手工复测已完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录限制）；非 P0/30 插件完整功能矩阵仍需继续；
- 0.13 新增 `ctx.pages` 的回退页目前覆盖黑胶页与旧式/FM/语音可见容器；这些页面的 `back()` 只能尝试 Esc，可能不支持；一起听/语音/3.1.41 等布局矩阵仍待补（窗口全屏已在 0.14 验证）；
- `ctx.ncm.seek`：0.13.2 修复 seek 后进度回读偏移；0.14 通过 `AudioPlayer` 事件同步原生进度条拖动与恢复播放，一起听/语音页未覆盖；
- 原生右键菜单由原生层绘制，主题 CSS 无法覆盖；`theme-accent` 默认浅色与原生菜单协调，深色背景时菜单仍为浅色（v2-gaps #17）；
- `theme-accent` 2.0 默认浅色；纯主题播放页保留原生封面背景与毛玻璃底栏；`player-takeover` 默认隐藏原生底栏，音量/播放列表/歌词/音质入口不可用，可在管理器关闭 `hideFooter` 恢复；
- `player-takeover` 的整页布局、原生 chrome 透明化与隐藏底栏由示例自己用 DOM/CSS 处理（依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper`）；客户端升级改动 chrome 结构时需随示例更新；
- 安装版更新（M2.2）：安装器静默/进度升级，更新失败提示；不提供自动回滚。
- 安装器/便携包未签名；自动更新不做独立清单签名，信任 GitHub 发布源（详见 SECURITY.md）。
- v2 `ctx.fs` 已补齐 `rename` 和流式 `writeFile`；未提供 `mountFile`/`mountDir`，按真实插件需求再评估。
- 管理器“本地安装插件”已改为二进制流式上传；市场安装改为 host 流式下载到临时文件，单包上限提高到 512MB。旧 base64/64MB 路径保留兼容。

## 权威文档

- API 能力：[plugin/api-coverage.md](plugin/api-coverage.md)
- v2 实现状态：[plugin/spec-v2.md](plugin/spec-v2.md)
- 兼容矩阵：[../COMPATIBILITY.md](../COMPATIBILITY.md)
- 发行流程：[framework/release.md](framework/release.md)
- 回归：[quality/regression.md](quality/regression.md)
- 性能：[quality/performance.md](quality/performance.md)
