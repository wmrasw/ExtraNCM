# 电子木鱼（v2 示例插件）

右下角木鱼，点击积攒功德。用于验证 v2 插件：

- v2 manifest / engines；
- `plugin.onLoad(ctx)`；
- `config.schema` 管理器配置；
- `plugin.onConfigChange` 热更新；
- `ctx.storage` 保存功德数（插件命名空间，不污染客户端 localStorage）；
- `ctx.dispose` 清理 DOM 与音频上下文；
- `plugin.onUninstall` 清理功德数；
- Shadow DOM 隔离样式。

## 安装

把 `manifest.json` 和 `main.js` 放到：

```text
%LOCALAPPDATA%\\ExtraNCM\\plugins_dev\\wooden-fish\\
```

或在管理器里打包成 `.plugin` 后本地安装。
