# 项目进度（历史快照）

> **⚠️ 历史快照（2026-12-11，已严重过时）**：本页仅保留 2026-12-11 时点的里程碑记录，**不再维护，也不作为当前实现/进度依据**。
> 当前状态唯一事实源：[STATUS.md](./STATUS.md)；路线与验收：[roadmap.md](./framework/roadmap.md)；版本变更：[CHANGELOG.md](../CHANGELOG.md)。
> 更早的历史归档：[PROGRESS-2026-12-08](./archive/PROGRESS-2026-12-08.md)。以下“已完成 / 统计 / 下一步”为 2026-12-11 快照；明显与现状不符处已就地标注或更正（2026-12-15），保留历史记录价值。

## 当前状态

当前版本与验证状态统一见 [STATUS.md](./STATUS.md)。本页只记录 2026-12-11 时点的里程碑和当时的后续计划，不复制状态表。

## 已完成（2026-12-11 快照）

### 兼容内核

- CDP 注入、document-start、脚本 hijack、多 target 页面注入；
- BetterNCM v1 API、插件生命周期、配置页兼容层、热启用/禁用；
- v2 manifest 严格校验、权限票据、`ctx` API、config.schema / config.page；
- v2 槽位（theme/player/combo）、library/userVisible、`client.launch`、`market.sources`、`audio.fft`；
- 插件市场：多源、依赖计划、权限确认、原生依赖阻断、v2 徽章/筛选、安装/更新/卸载/回滚。

### 管理器与 helper

- WebView2 独立管理器宿主、单实例、全局热键；
- 插件/配置/市场/诊断/设置页面（后续新增“关于”页，见 STATUS）；
- helper：悬浮窗、截图、窗口位置、文件对话框、全局热键、WASAPI FFT；
- 管理器与客户端焦点、圆角兼容占位、外部页面注入边界。

### v2 外部进程

- 声明二进制 `binaries` + `process.spawn` 基础实现：sha256/平台校验、宿主代启、进程生命周期清理；`exec` 仍未实现（1.0 仍明确不提供）。

### 分发与生命周期

- M2.0 便携版：内置 Node、版本化 `app/<version>`、`current.txt` 与启动器；
- M2.1 per-user Inno 安装器：独立网易云入口、可选网易云图标、网易云位置页、WebView2 检测/下载/静默 fallback；
- host 生命周期：管理器 5 秒心跳，客户端和管理器都关闭后宽限退出；
- 管理器长操作 Arco Modal + Spin 遮罩与请求超时。

### 文档与示例

- 文档重组为 plugin/framework/quality/compatibility/archive；
- 根目录 AGENTS.md 面向 LLM coding agent；
- v2 示例插件：原文记作“theme-example / player-example 打包到插件仓库 examples”，这两个名字在当前仓库不存在；实际示例为 `docs/plugin/examples/` 下的 [theme-accent](./plugin/examples/theme-accent/README.md)、[player-takeover](./plugin/examples/player-takeover/README.md) 等 7 个（见 [示例列表](./plugin/examples/README.md)），由 `npm run build:examples` 打包；
- 文档链接检查进入 `npm run check:links` 与 CI。

### 兼容复测

- 2026-12-10：0.3.1 P0 10 个插件隔离安装/加载/页面健康全部 PASS；功能抽测全部通过。

### 稳定性

- 启动遮罩、页面健康检查、崩溃/卡死恢复；
- 启动/安装/启用时的槽位冲突处理；
- FFT streamId 生命周期、SSE 推送、调试浮窗；
- host 事件循环监控、异步进程探测、性能保护测试。

## 兼容性

30 个手工验证插件，结果见 [COMPATIBILITY.md](../COMPATIBILITY.md)。下表已按当前矩阵更正（2026-12-11 快照原表为 10 / 11 / 7 / 2）：

| 状态 | 数量 |
|---|---|
| ✅ 功能正常 | 7 |
| ⚠️ 可用但有缺陷/未完整验证 | 14 |
| ❌ 不可用 | 7 |
| ⛔ 永久不支持 | 2 |

注意：功能矩阵结论主要来自 0.2.x–0.8.x 的收集；3.1.44 的历史记录包括 P0 10/10 加载/健康、0.8.0 P0 手工复测 10/10（5 ✅ / 5 ⚠️）与 0.13.2 十插件环境 smoke 17/17（1.0.0 双示例环境为 16/17，hijack 0 规则非回归）；完整 30 项功能矩阵仍需逐项复测（当前见 [STATUS.md](./STATUS.md) 与 [COMPATIBILITY.md](../COMPATIBILITY.md)）。

## 已知限制（快照 + 2026-12-15 更正）

- 不支持 `native_plugin`；依赖原生插件的插件会被市场阻断；
- 不支持 2.x 降级、客户端本体修改、替换型插件管理器；
- v1 是信任模式，raw fs/exec 不做沙箱；v2 是“声明即申请 + 安装/更新确认 + 托管路径检查 + 词法兼容桥守卫”，仍**不是安全沙箱**（直接 `window.*`/DOM 可绕过），详见 [STATUS.md](./STATUS.md)；
- helper 为可选组件；FFT 依赖 NAudio 和本机音频输出；overlay 与 FFT 均为全局单实例独占 owner（1.0 收口）；
- 网易云圆角为客户端自绘，DWM 圆角 API 仅为 v1 兼容占位；
- 完整兼容矩阵仍需在 3.1.44 上逐插件复测；批量同时安装不能作为矩阵结论；
- 历史：0.3.x 的 7 插件基线 smoke 已通过；
- 历史：修复 `require_restart` 插件安装时被错误页面重载导致 jp-furigana 客户端退出；修复后安装/加载正常；
- 1.0 阶段补充：`player-takeover` 2.0.0 依赖 `.page-header` / `.page-footer` / `#page_pc_mini_bar` / `VinylPageBarWrapper`，客户端改 chrome 结构需随示例更新；3.1.41、FM/语音/一起听真实回退页、十插件 smoke 与干净 VM 未在 1.0 重跑（见 [STATUS.md](./STATUS.md)）。

## 下一步（2026-12-11 当时的计划，已全部过时或完成）

1. 发布 v0.6.0（便携版 + 安装器 + WebView2 + 生命周期 + 遮罩）——**已完成**（之后陆续发布至 0.14.0；本页为 2026-12-15 快照，当时最新为 1.0.0，当前版本见 [STATUS.md](./STATUS.md)）；
2. M2.2：检查更新、安装版 Inno 升级、便携版 `current.txt` 切换、回滚——**已完成更新流程**；软件更新不提供自动回滚（仅手动恢复/保留旧版本目录；插件市场另有备份回滚 API，管理器未提供回滚按钮）；
3. 干净环境验收：无 WebView2 安装、快捷方式、退出、卸载——0.8.0 已完成干净 VM 验收；0.14.0/1.0.0 未在干净 VM 重跑；
4. 完整功能矩阵按需在 3.1.44 上逐项复测——**仍待补**；
5. 后续评估 `ctx.process.exec` 与 Open Orpheus 适配——`ctx.process.exec` 与通用 `mountFile/mountDir` 已明确不做；Open Orpheus 仍为观察项（见 [host-portability.md](./framework/host-portability.md)）。

## 当时下一步（2026-12-15，1.0；历史快照）

> 以下为 2026-12-15 时点计划；1.0.0 已发布，后续 1.0.1–1.0.4 的发布与验证记录见 [STATUS.md](./STATUS.md)，当前路线见 [roadmap.md](./framework/roadmap.md)。

- 1.0.0 发布收尾与回填：Release workflow / tag `v1.0.0`、0.14.0→1.0.0 升级、便携版与安装版验证（状态以 [STATUS.md](./STATUS.md) 为准）；
- 1.0 后只做安全/兼容修复与文档/验证补齐，不新增 v2 通用能力；
- 补跑 3.1.41、十插件 smoke、干净 VM/全新用户安装、FM/语音/一起听真实回退页与 `compat:isolated` 矩阵；
- helper 原生增强（overlay 样式/多实例、FFT 设备/进程采集、多屏/DPI、单窗口截图）留到 1.x 按真实插件需求评估；
- 完整路线与验收标准见 [roadmap.md](./framework/roadmap.md)。
