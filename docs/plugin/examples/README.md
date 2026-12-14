# 插件示例

这里的示例用于演示 v2 插件规范和不同配置方式，不是核心内置插件。

## 示例列表

| 目录 | 内容 |
|---|---|
| [hello-v2](./hello-v2) | 最小 v2 插件：manifest + onLoad |
| [wooden-fish](./wooden-fish) | 电子木鱼：schema 表单配置、onConfigChange、Shadow DOM |
| [wooden-fish-page](./wooden-fish-page) | 同一个电子木鱼，改用 config.page 自定义全区域设置页 |
| [permission-demo](./permission-demo) | 声明 files 权限：安装弹窗确认，安装后写入 plugin-data |
| [background-picker](./background-picker) | 使用 `ctx.fs.pickFile` 选择本地图片作为背景，`ctx.fs.readFile` 读取副本 |
| [v2-capabilities.md](./v2-capabilities.md) | v2 能力片段索引（非可运行插件） |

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
