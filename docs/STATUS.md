# ExtraNCM 当前状态

> 本页是**当前状态唯一事实源**；其他文档只链接这里，不复制整段状态。
> 更新于 2026-12-14。

## 版本

| 项 | 值 |
|---|---|
| 框架版本 | **0.13.2** |
| 目标客户端 | 网易云音乐 3.1.x；完整验证基线 **3.1.41.205564**；当前目标 **3.1.44.205670 P0 10/10 + smoke 17/17** |
| 兼容 API | v2 API 2.0 / v1 BetterNCM 兼容 |
| 市场源 | 官方源只收录 `spectrum-overlay` |

## 验证状态

| 项 | 状态 |
|---|---|
| `npm run check` | 0 failed |
| `npm test` | 112 pass / 0 fail |
| `npm run smoke` | 17/17（3.1.44 十插件环境） |
| CI / Windows build | v0.13.2 发布构建 success |
| 隔离兼容 | 0.11.1 × 3.1.44 全量自动隔离 29/30 通过（1 个为原生依赖预期失败），报告见 docs/compatibility/isolated-0.11.1.md |
| 完整功能矩阵 | 3.1.44：P0 10/10 加载/健康通过，smoke 17/17；0.8.0 + 3.1.44 P0 自动隔离 10/10 通过；P0 功能/配置手工复测 10/10 完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录兼容限制），清单见 [matrix-0.8.0.md](compatibility/matrix-0.8.0.md) |
| 干净环境安装 | Windows 10 22H2 + WebView2 158.0.4370.61 + 3.1.44.205670 干净 VM：0.8.0 验收更新/卸载/插件保留/客户端运行中更新/下载取消/全局热键/WebView2 缺失自动安装；0.9/0.10 未在干净 VM 重跑，已在本机验证 0.8.4→0.9.0、0.9.1→0.10.0、0.11.1→0.12.0、0.12.0→0.13.0、0.13.0→0.13.1、0.13.1→0.13.2 更新 |

## 已实现能力

- v1：BetterNCM 插件、配置页兼容、hijacks、热启用/禁用；
- v2：manifest 校验、ctx 能力票据、slots、library、`ctx.events` 语义事件、库导出契约、`ctx.layers` 受控层级（underlay 真背景 / takeover 整页接管与底层隔离）、`ctx.pages` 页面状态/安全内容区/自动挂载/返回、`ctx.theme` 托管样式与 owner 信号、SSE 配置推送、`ctx.ncm.getPlaybackState`/`seek`（0.13.2 修复 seek 后回读偏移）、`incompatibleWith` 冲突提示、client.launch、market.sources、audio.fft、process.spawn（声明二进制）、`ctx.fs.pickFile` 受限文件导入、config.schema min/max/pattern/format:color；
- 管理器：插件/配置/市场/诊断/设置、槽位冲突、v2 徽章、权限确认、原生依赖阻断、长操作遮罩/超时；宿主每 4 秒拉取 `/api/snapshot` 并通过 WebView2 消息静默更新；插件详情支持主页/源码与包内更新日志；本地安装改为二进制流式上传；市场安装流式下载；关于页含检查更新、下载进度/取消、SHA256 校验和安装更新；
- 工具：插件脚手架（extension/theme/player/combo/page/pickfile/library）、打包器、隔离兼容工具、便携版构建（M2.0）、per-user 安装器（M2.1）、WebView2 Runtime 检查/自动安装下载页；
- 性能：事件循环监控、异步进程探测、SSE FFT；host 常驻日志（5MB 轮转、脱敏、诊断页读取）；
- 生命周期：客户端退出且管理器关闭后 host 静默退出；管理器通过 5 秒心跳保活；
- 快捷方式：独立“网易云音乐（ExtraNCM）”入口 + 可选网易云图标 + 管理器桌面入口；不修改公共桌面原快捷方式；
- 网易云位置：安装器自动检测/浏览选择 `cloudmusic.exe`；便携版首次启动向导；设置页可修改保存；
- 分发：便携 ZIP + per-user 安装器；均未签名；
- 文档：Apache-2.0 代码、CC BY 4.0 文档。

## 已知限制

- 不支持 native DLL 插件、2.x、客户端本体修改/降级/替换型市场；
- v1 插件是信任模式；v2 权限也不是安全沙箱；
- helper 可选；audio.fft 依赖 helper/NAudio；
- 圆角 API 仅为 v1 兼容占位；
- P0 10 个插件在 3.1.44 的功能/配置手工复测已完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录限制）；非 P0/30 插件完整功能矩阵仍需继续；
- 0.13 新增 `ctx.pages` 的回退页目前覆盖黑胶页与旧式/FM/语音可见容器；这些页面的 `back()` 只能尝试 Esc，可能不支持；全屏/一起听/3.1.41 等布局矩阵仍待补；
- `ctx.ncm.seek`：0.13.2 修复 seek 后进度回读偏移；直接拖动原生 footer 不在 offset 校正范围；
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
