# 插件示例

这里的示例用于演示 v2 插件规范和不同配置方式，不是核心内置插件。

> 本目录是**教学与验证示例**，由 `npm run build:examples` 打包；并同步发布到 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) 的 [`examples/`](https://github.com/wmrasw/ExtraNCM-plugins/tree/master/examples)（**不进入市场索引**），可由 Pages 的 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) 下载 `.plugin`。不作为市场插件上架官方源，也不计划批量提升为官方插件。社区插件欢迎按 [publishing.md](../publishing.md) 提交。

## 示例列表

| 目录 | 内容 |
|---|---|
| [hello-v2](./hello-v2) | 最小 v2 插件：manifest + onLoad |
| [wooden-fish](./wooden-fish) | 电子木鱼：schema 表单配置、onConfigChange、Shadow DOM |
| [wooden-fish-page](./wooden-fish-page) | 同一个电子木鱼，改用 config.page 自定义全区域设置页 |
| [permission-demo](./permission-demo) | 声明 files 权限：安装弹窗确认，安装后写入 plugin-data |
| [background-picker](./background-picker) | 使用 `ctx.fs.pickFile` 选择本地图片作为背景，`ctx.fs.readFile` 读取副本 |
| [schema-showcase](./schema-showcase) | `config.schema` 全控件：notice / font / required / date / file / slider / textarea / secret + `visibleWhen` / 可折叠分组，dirty 与三选一离页确认（v1.2.0 需 ExtraNCM ≥ 1.1.18） |
| [theme-accent](./theme-accent) | 真实主题（2.0）：默认浅色，完整桥接原生 `--color*` 强调色族；统一导航/tab/搜索/列表/播放栏/心形/弹层，播放页深色底；`ctx.theme` 托管 + owner 信号 + 热更新 |
| [menu-custom](./menu-custom) | `ctx.menu` payload 级原生右键菜单：按 `menu.kind` hide/update/addAfter/onClick/iconColor，不渲染 HTML；需 ExtraNCM ≥1.1.33 |
| [overlay-board](./overlay-board) | overlay 多窗口：桌面歌词条 + 控制条，handle id 隔离、page↔host 消息、窗口拖动、位置记忆 opt-in、onReady/onClosed；需 ExtraNCM ≥ 1.1.25 |
| [player-takeover](./player-takeover) | 真实播放页接管：最小 `player-content` 插槽（框架只插入/隔离/清理）+ 插件自己用 DOM/CSS 铺满整页、透明化原生 chrome、按配置隐藏底栏并计算安全区；进度/状态通过 `AudioPlayer` 同步；旧式页回退 takeover |
| [v2-capabilities.md](./v2-capabilities.md) | v2 能力片段索引（非可运行插件） |
| [v2-gaps.md](../v2-gaps.md) | 真实示例暴露的 v2 能力缺口与修复建议 |

> **两个木鱼功能相同，manifest 已互相声明 `incompatibleWith`；二选一安装，不要同时装两个。**

## 打包

在仓库根目录运行：

```bash
npm run build:examples
```

输出：

```text
build/examples/hello-v2-1.0.0.plugin
build/examples/wooden-fish-1.0.0.plugin
build/examples/wooden-fish-page-1.0.0.plugin
build/examples/permission-demo-1.0.0.plugin
build/examples/background-picker-1.0.0.plugin
build/examples/schema-showcase-1.2.0.plugin
build/examples/theme-accent-2.0.0.plugin
build/examples/player-takeover-2.0.0.plugin
build/examples/overlay-board-1.0.0.plugin
build/examples/menu-custom-1.0.0.plugin
```

然后在管理器「插件」页点「安装本地插件」选择对应 `.plugin`。

2026-12-23：`schema-showcase` 已同步 ExtraNCM-plugins（commit `3e93a6f`），Pages run `51232240013` success；在线 `examples.json` 现含 8 个示例，`schema-showcase` 2,527 B / sha256 `df6b47eb…`。

2026-12-25（1.1.18 已发布）：`schema-showcase` 1.2.0 已同步 ExtraNCM-plugins（commit `da12226`），Pages run `51702902360` success；在线 `examples.json` 该条为 1.2.0、2,947 B / sha256 `317b6be5…`。

2026-12-23（1.1.16 未发布）：`schema-showcase` 1.1.0 已同步 ExtraNCM-plugins（commit `f2dba17`），Pages run `51325565772` success；在线 `examples.json` 该条为 1.1.0、2,658 B / sha256 `b401da60…`，旧 1.0.0 URL 404。

2026-12-28：`overlay-board` 1.0.0 已再同步 ExtraNCM-plugins（commit `3e0a98c`；Pages run `52295894185` success；在线 overlay-board 7534 B / sha256 `b45c472f…`；含窗口拖动、圆角修复与 `rememberPosition` opt-in）。

这些示例同时镜像到 ExtraNCM-plugins 的 `examples/`；合并到该仓库后由 Pages workflow 重新生成 `examples/examples.json` 与 `.plugin` 下载（不进入市场索引）。1.0.0 已在安装版中实测：7 个 Pages 包的 size/sha256 与 `examples.json` 一致，逐个安装/加载；`player-takeover` 2.0.0 开合布局/hideFooter/退出恢复与 `theme-accent` 2.0.0 通过（6 插件环境 smoke 16/17）。

## 开发调试

也可以把示例目录直接复制到：

```text
%LOCALAPPDATA%\ExtraNCM\plugins_dev\<slug>\
```

开发目录会递归监听并自动重载；调试完成后在管理器里安装打包版即可。

## 注意

- 示例插件默认不随核心框架安装；
- 示例只演示规范，不是官方功能；
- v2 示例使用 `ctx.storage` / `ctx.config` / `ctx.fs`，不要使用客户端 `localStorage` 做持久化；
- 自定义配置页示例使用 sandbox iframe + postMessage，页面自己控制 padding 和滚动。
- 示例默认以 ExtraNCM 1.0 为基线：`engines.extrancm: ">=1.0.0"`、`engines.ncm: ">=3.1.41"`、`engines.api: ">=2.0"`；`schema-showcase` v1.2.0 因使用 1.1.18 新增的 `visibleWhen` / 可折叠分组与 1.1.16 的 `format: "font"`，要求 `engines.extrancm: ">=1.1.18"`；`overlay-board` 使用 1.1.25 的 overlay 生命周期/多窗口，要求 `engines.extrancm: ">=1.1.25"`；`menu-custom` 使用 1.1.33 收口后的 `ctx.menu`，要求 `engines.extrancm: ">=1.1.33"`。下方 0.14 / 0.13 验证记录仅为历史快照，0.x v2 不享有兼容承诺；

## 真实客户端验证（历史记录）

### 0.13.0 开发期（2026-12-14，历史）

2026-12-14 在真实客户端 3.1.44（临时 LOCALAPPDATA，仅装 theme-accent + player-takeover）验证：

- theme-accent（迁移后）：`ctx.theme.registerStyle` 托管 style；body 背景与 .cmd-button 强调色生效；热更新浅色/橙色成功；`enabled=false` 后用同一 handle 重新启用可重建；禁用插件后无残留。
- player-takeover（迁移后）：点击底栏封面进入黑胶页后，自绘页挂载到 `takeover` 层（z-index 1500），region (0,72) 1058x587；原生 header/footer 保留；不再隐藏原生内容；自绘“退出播放页”与原生返回按钮都能关闭并恢复。
- 截图确认封面、标题、进度、控制按钮与主题配色正常；详见 [v2-gaps.md](../v2-gaps.md)。
- 2026-12-14 框架能力复测：`ctx.pages` 首页/播放页状态、region 与 back 通过；`underlay` 渐变在透明主内容后可见；`takeover` 层 z-index 1500 覆盖黑胶页；`ctx.theme.registerStyle` 新增/更新/移除与禁用清理通过。
- 2026-12-14 回退页/隔离验证：注入 #page_pc_voiceplay 后 ctx.pages 返回 source=page、region 主模式；takeover 挂载时原生内容被隐藏/inert，header/footer 保留；移除回退页后自动恢复。
- 2026-12-14 示例已迁移到新 API：theme-accent 改用 `ctx.theme.registerStyle`；player-takeover 改用 `ctx.pages` + `takeover` + `region`/`back`（进度只读，seek experimental 未启用）；迁移后重新真机复测（见下方）。

> 1.0.1 起 theme/player/combo 脚手架模板已改用 1.0 稳定 API（`ctx.theme.registerStyle` + `onOwnerChange` / `ctx.pages` + `takeover` + `ctx.ncm`/`ctx.events` + `ctx.pages.back()`），不再是手写固定几何/超大 z-index/原生关闭选择器；完整主题与整页 chrome 自管仍以本目录 theme-accent / player-takeover 为准。

### 0.14 主题重写与播放页插槽（2026-12-15；1.0.0 清理为最小插槽并升 player-takeover 2.0.0）

- `theme-accent` 2.0.0：默认浅色；完整桥接 Primary/Secondary1/2/3、Sidebar9-12、Function11/12 等强调色变量，修复旧版红/蓝混用、tab 整条色块、搜索框整块填充、主页搜索框与听歌识曲按钮粉紫渐变残留、搜索框“方套圆”、歌单页粉橘背景残留、搜索/收藏列表每行被误染成白色卡片、右下角原生弹层热区白块、心形仍为原生红等问题；主题生效时隐藏原生换肤入口并在禁用后恢复；播放页底栏动态进度条统一为强调色；播放页固定深色底以匹配原生白色 chrome；`ctx.theme.isActive/onOwnerChange` 管理归属；原生右键菜单不可由页面 CSS 覆盖，默认浅色与其一致，深色背景的限制记录在 [v2-gaps.md](../v2-gaps.md)。
- `player-takeover`：框架只保留最小 `player-content` 插槽（插入容器 + 隔离原生内容 + 清理）；整页背景、原生 chrome 透明化、关闭底栏 wrapper `backdrop-filter`、隐藏底栏（`hideFooter`，默认开）与安全区 padding 由示例自己用 DOM/CSS 处理；进度/状态由 `AudioPlayer.subscribePlayStatus` 同步，真实鼠标验证原生拖动、暂停中拖动、恢复播放与自绘 seek 均同步。
- 回归：`test/theme-accent.test.mjs`（manifest、变量桥接、热更新、禁用/启用、owner/清理、对比度）与 `test/examples-guard.test.mjs` 更新；`npm test` 115 项通过（当时；当前 201 项）。

2026-12-28：`menu-custom` 1.0.0 已同步 ExtraNCM-plugins（commit `8135c45`；Pages run `52327147406` success；在线 `examples.json` 共 10 个示例，该条 1,835 B / sha256 `4f4781ea…`，下载 `.plugin` 与 digest 一致）；官方 3.1.44 真机验证歌曲菜单与歌单菜单（验证证据已归档）。

2026-12-29：示例再次同步与构建修复（ExtraNCM-plugins commit `3652f98`；Pages `52335785470` success）：6 个示例 manifest 与 main 1.0 基线对齐；`file-url` 改为 JSON-relative `./<file>`；构建改为 UTC 确定性；spectrum-overlay 1.1.2 同轮发布（4,937 B / sha256 `b578246e…`）。
