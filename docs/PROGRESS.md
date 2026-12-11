# 项目进度

> 更新于 2026-12-11。历史归档：[PROGRESS-2026-12-08](./archive/PROGRESS-2026-12-08.md)。

## 当前状态

当前版本与验证状态统一见 [STATUS.md](./STATUS.md)。本页只记录里程碑和后续计划，不复制状态表。

## 已完成

### 兼容内核

- CDP 注入、document-start、脚本 hijack、多 target 页面注入；
- BetterNCM v1 API、插件生命周期、配置页兼容层、热启用/禁用；
- v2 manifest 严格校验、权限票据、`ctx` API、config.schema / config.page；
- v2 槽位（theme/player/combo）、library/userVisible、`client.launch`、`market.sources`、`audio.fft`；
- 插件市场：多源、依赖计划、权限确认、原生依赖阻断、v2 徽章/筛选、安装/更新/卸载/回滚。

### 管理器与 helper

- WebView2 独立管理器宿主、单实例、全局热键；
- 插件/配置/市场/诊断/设置页面；
- helper：悬浮窗、截图、窗口位置、文件对话框、全局热键、WASAPI FFT；
- 管理器与客户端焦点、圆角兼容占位、外部页面注入边界。

### v2 外部进程

- 声明二进制 `binaries` + `process.spawn` 基础实现：sha256/平台校验、宿主代启、进程生命周期清理；`exec` 仍未实现。

### 分发与生命周期

- M2.0 便携版：内置 Node、版本化 `app/<version>`、`current.txt` 与启动器；
- M2.1 per-user Inno 安装器：独立网易云入口、可选网易云图标、网易云位置页、WebView2 检测/下载/静默 fallback；
- host 生命周期：管理器 5 秒心跳，客户端和管理器都关闭后宽限退出；
- 管理器长操作 Arco Modal + Spin 遮罩与请求超时。

### 文档与示例

- 文档重组为 plugin/framework/quality/compatibility/archive；
- 根目录 AGENTS.md 面向 LLM coding agent；
- v2 示例插件 theme-example / player-example 打包到插件仓库 examples；
- 文档链接检查进入 `npm run check:links` 与 CI。

### 兼容复测

- 2026-12-10：0.3.1 P0 10 个插件隔离安装/加载/页面健康全部 PASS；功能抽测全部通过。

### 稳定性

- 启动遮罩、页面健康检查、崩溃/卡死恢复；
- 启动/安装/启用时的槽位冲突处理；
- FFT streamId 生命周期、SSE 推送、调试浮窗；
- host 事件循环监控、异步进程探测、性能保护测试。

## 兼容性

30 个手工验证插件，结果见 [COMPATIBILITY.md](../COMPATIBILITY.md)：

| 状态 | 数量 |
|---|---|
| ✅ 功能正常 | 10 |
| ⚠️ 可用但有缺陷/未完整验证 | 11 |
| ❌ 不可用 | 7 |
| ⛔ 永久不支持 | 2 |

注意：矩阵结果部分在 0.2.x–0.3.x 上收集；3.1.44 已完成 P0 10/10 与 smoke 17/17，完整功能矩阵仍需逐项复测。

## 已知限制

- 不支持 `native_plugin`；依赖原生插件的插件会被市场阻断；
- 不支持 2.x 降级、客户端本体修改、替换型插件管理器；
- v1 是信任模式，raw fs/exec 不做沙箱；v2 才做权限收窄；
- helper 为可选组件；音频 FFT 依赖 NAudio 和本机音频输出；
- 网易云圆角为客户端自绘，DWM 圆角 API 仅为 v1 兼容占位；
- 完整兼容矩阵仍需在 3.1.44 上逐插件复测；批量同时安装不能作为矩阵结论。
- 0.3.x 的 7 插件基线 smoke 已通过。
- 修复 `require_restart` 插件安装时被错误页面重载导致 jp-furigana 客户端退出；修复后安装/加载正常。

## 下一步

1. 发布 v0.6.0（便携版 + 安装器 + WebView2 + 生命周期 + 遮罩）；
2. M2.2：检查更新、安装版 Inno 升级、便携版 `current.txt` 切换、回滚；
3. 干净环境验收：无 WebView2 安装、快捷方式、退出、卸载；
4. 完整功能矩阵按需在 3.1.44 上逐项复测；
5. 后续评估 `ctx.process.exec` 与 Open Orpheus 适配。
