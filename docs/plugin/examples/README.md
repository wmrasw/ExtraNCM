# 插件示例

这里的示例用于演示 v2 插件规范和不同配置方式，不是核心内置插件。

> 本目录是**教学与验证示例**，由 `npm run build:examples` 打包，不自动上架官方源，也不计划批量提升为官方插件。社区插件欢迎按 [publishing.md](../publishing.md) 提交。

## 示例列表

| 目录 | 内容 |
|---|---|
| [hello-v2](./hello-v2) | 最小 v2 插件：manifest + onLoad |
| [wooden-fish](./wooden-fish) | 电子木鱼：schema 表单配置、onConfigChange、Shadow DOM |
| [wooden-fish-page](./wooden-fish-page) | 同一个电子木鱼，改用 config.page 自定义全区域设置页 |
| [permission-demo](./permission-demo) | 声明 files 权限：安装弹窗确认，安装后写入 plugin-data |
| [background-picker](./background-picker) | 使用 `ctx.fs.pickFile` 选择本地图片作为背景，`ctx.fs.readFile` 读取副本 |
| [theme-accent](./theme-accent) | 真实主题：`ctx.theme.registerStyle` 托管样式，全局背景/按钮/选中态/播放栏配色，schema 热更新 |
| [player-takeover](./player-takeover) | 真实播放页接管：`ctx.pages` + `takeover` 层 + `region`/`back`，自绘播放页与只读进度 |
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
build/examples/theme-accent-1.0.0.plugin
build/examples/player-takeover-1.0.0.plugin
```

然后在管理器「插件」页点「安装本地插件」选择对应 `.plugin`。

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

## 真实客户端验证（0.13.0 开发期）

2026-12-14 在真实客户端 3.1.44（临时 LOCALAPPDATA，仅装 theme-accent + player-takeover）验证：

- theme-accent（迁移后）：`ctx.theme.registerStyle` 托管 style；body 背景与 .cmd-button 强调色生效；热更新浅色/橙色成功；`enabled=false` 后用同一 handle 重新启用可重建；禁用插件后无残留。
- player-takeover（迁移后）：点击底栏封面进入黑胶页后，自绘页挂载到 `takeover` 层（z-index 1500），region (0,72) 1058x587；原生 header/footer 保留；不再隐藏原生内容；自绘“退出播放页”与原生返回按钮都能关闭并恢复。
- 截图确认封面、标题、进度、控制按钮与主题配色正常；详见 [v2-gaps.md](../v2-gaps.md)。
- 2026-12-14 框架能力复测：`ctx.pages` 首页/播放页状态、region 与 back 通过；`underlay` 渐变在透明主内容后可见；`takeover` 层 z-index 1500 覆盖黑胶页；`ctx.theme.registerStyle` 新增/更新/移除与禁用清理通过。
- 2026-12-14 回退页/隔离验证：注入 #page_pc_voiceplay 后 ctx.pages 返回 source=page、region 主模式；takeover 挂载时原生内容被隐藏/inert，header/footer 保留；移除回退页后自动恢复。
- 2026-12-14 示例已迁移到新 API：theme-accent 改用 `ctx.theme.registerStyle`；player-takeover 改用 `ctx.pages` + `takeover` + `region`/`back`（进度只读，seek experimental 未启用）；迁移后重新真机复测（见下方）。

> theme/player 脚手架模板仍是最小骨架；真实实现以本目录两个示例为准。
