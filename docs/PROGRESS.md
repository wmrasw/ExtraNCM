# 项目进度

> 更新于 2026-12-10。历史归档：[PROGRESS-2026-12-08](archive/PROGRESS-2026-12-08.md)。

## 当前状态

- 版本：**0.3.0**
- 目标客户端：网易云音乐 **3.1.41.205564**（CEF 91）
- 定位：独立的 BetterNCM 兼容框架 + WebView2 管理器 + 可选伴生助手
- 测试：`npm test` 59 pass / `npm run check` 0 failed
- 冒烟：`npm run smoke` 17 项通过（0.3.0 测试实例，7 个基线插件 + hijack + 管理器 UI）
- CI：v0.3.0 的 CI / Windows build 均通过
- 隔离抽测：DSTrans 配置页通过、JapaneseFonts 加载通过、jp-furigana 修复后通过、StyleSnippet/TinyNCM 加载通过
- 隔离工具：`npm run compat:isolated` 已实现；22 个安全插件隔离加载/页面健康全部 PASS
- 脚手架：`npm run create:plugin` + `npm run pack:plugin` + `types/extrancm-plugin.d.ts` + `docs/plugin-dev-guide.md`；生成插件已端到端安装/加载验证
- 独立脚手架包：`packages/create-extrancm-plugin`（create + pack）
- 真实模板：theme tint、player 播放页接管（仅播放页打开时覆盖）、combo 组合；两者带 schema 表单（强调色/强度/进度/专辑名），覆盖层不透明
- API 文档：`docs/api-reference-v2.md` 已补齐；打包/上架：`docs/plugin-publishing.md`
- 许可：代码 Apache-2.0；文档 CC BY 4.0（`LICENSE-DOCS`）

## 已完成

### 兼容内核

- CDP 注入、document-start、脚本 hijack、多 target 页面注入；
- BetterNCM v1 API、插件生命周期、配置页兼容层、热启用/禁用；
- v2 manifest 严格校验、权限票据、`ctx` API、config.schema / config.page；
- v2 槽位（theme/player/combo）、library/userVisible、`client.launch`、`market.sources`、`audio.fft`；
- 插件市场：多源、依赖计划、权限确认、原生依赖阻断、v2 徽章/筛选、安装/更新/卸载/回滚。

### 管理器与 helper

- WebView2 独立管理器宿主、单实例、全局热键；
- 插件/配置/市场/更新/诊断/设置页面；
- helper：悬浮窗、截图、窗口位置、文件对话框、全局热键、WASAPI FFT；
- 管理器与客户端焦点、圆角兼容占位、外部页面注入边界。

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

注意：矩阵结果主要在 0.2.x 上收集，0.3.0 的 host/运行时改动后建议抽测并更新日期。

## 已知限制

- 不支持 `native_plugin`；依赖原生插件的插件会被市场阻断；
- 不支持 2.x 降级、客户端本体修改、替换型插件管理器；
- v1 是信任模式，raw fs/exec 不做沙箱；v2 才做权限收窄；
- helper 为可选组件；音频 FFT 依赖 NAudio 和本机音频输出；
- 网易云圆角为客户端自绘，DWM 圆角 API 仅为 v1 兼容占位；
- 完整兼容矩阵仍需在 0.3.0 上逐插件复测；批量同时安装不能作为矩阵结论。
- 0.3.0 的 7 插件基线 smoke 已通过。
- 修复 `require_restart` 插件安装时被错误页面重载导致 jp-furigana 客户端退出；修复后安装/加载正常。

## 下一步

1. 使用 [regression.md](regression.md) 在 0.3.0 上做完整回归；
2. 更新 [COMPATIBILITY.md](../COMPATIBILITY.md) 的复测日期/状态；
3. 发布 0.3.0：CHANGELOG、CI、示例和文档同步；
4. v2 SDK 类型/脚手架与更多示例插件。