# ExtraNCM 当前状态

> 本页是**当前状态唯一事实源**；其他文档只链接这里，不复制整段状态。
> 更新于 2026-12-12。

## 版本

| 项 | 值 |
|---|---|
| 框架版本 | **0.8.4** |
| 目标客户端 | 网易云音乐 3.1.x；完整验证基线 **3.1.41.205564**；当前目标 **3.1.44.205670 P0 10/10 + smoke 17/17** |
| 兼容 API | v2 API 2.0 / v1 BetterNCM 兼容 |
| 市场源 | 官方源只收录 `spectrum-overlay` |

## 验证状态

| 项 | 状态 |
|---|---|
| `npm run check` | 0 failed |
| `npm test` | 82 pass / 0 fail |
| `npm run smoke` | 17/17（3.1.44 十插件环境） |
| CI / Windows build | v0.8.4 发布构建 success |
| 隔离兼容 | 22 个安全插件加载/页面健康 PASS；P0 10/10 通过（0.3.1），功能抽测全部通过；3.1.44 P0 10/10 + smoke 17/17 |
| 完整功能矩阵 | 3.1.44：P0 10/10 加载/健康通过，smoke 17/17；0.8.0 + 3.1.44 P0 自动隔离 10/10 通过；P0 功能/配置手工复测 10/10 完成（5 ✅ / 5 ⚠️，⚠️ 均为插件侧或已记录兼容限制），清单见 [matrix-0.8.0.md](compatibility/matrix-0.8.0.md) |
| 干净环境安装 | Windows 10 22H2 + WebView2 158.0.4370.61 + 3.1.44.205670 干净 VM：0.8.0 更新成功、卸载成功、插件保留/加载、客户端运行中更新、下载取消、全局热键通过；WebView2 缺失场景已实测自动安装成功 |

## 已实现能力

- v1：BetterNCM 插件、配置页兼容、hijacks、热启用/禁用；
- v2：manifest 校验、ctx 能力票据、slots、library、`ctx.events` 语义事件、库导出契约、`ctx.layers` 受控层级、`incompatibleWith` 冲突提示、client.launch、market.sources、audio.fft、process.spawn（声明二进制）；
- 管理器：插件/配置/市场/诊断/设置、槽位冲突、v2 徽章、权限确认、原生依赖阻断、长操作遮罩/超时；插件详情支持主页/源码与包内更新日志，本地安装先确认插件身份；关于页含检查更新、下载进度/取消、SHA256 校验和安装更新；
- 工具：插件脚手架、打包器、隔离兼容工具、便携版构建（M2.0）、per-user 安装器（M2.1）、WebView2 Runtime 检查/自动安装下载页；
- 性能：事件循环监控、异步进程探测、SSE FFT；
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
- 安装版更新（M2.2）：安装器静默/进度升级，更新失败提示；不提供自动回滚。
- 安装器/便携包未签名。
- v2 `ctx.fs` 能力仍不完整：`writeFile` 走 base64 + `/api/plugin-data`，未接入 v1 的流式二进制写入；没有 `rename`、`mountFile`、`mountDir`。v2 补全列为 0.8.4 收口后的下一步，不与当前 P0 v1 兼容复测混在一起。
- 管理器“本地安装插件”仍使用 base64 JSON（有效原始文件约 192MB 上限），未接入流式上传；市场安装走 host 下载，单包上限仍为 64MB。两者都列为后续优化。

## 权威文档

- API 能力：[plugin/api-coverage.md](plugin/api-coverage.md)
- v2 实现状态：[plugin/spec-v2.md](plugin/spec-v2.md)
- 兼容矩阵：[../COMPATIBILITY.md](../COMPATIBILITY.md)
- 发行流程：[framework/release.md](framework/release.md)
- 回归：[quality/regression.md](quality/regression.md)
- 性能：[quality/performance.md](quality/performance.md)
