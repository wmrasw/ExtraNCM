# 电子木鱼（v2 示例插件）

右下角木鱼，点击积攒功德。用于验证 v2 插件：

- v2 manifest / engines；
- `plugin.onLoad(ctx)`；
- `config.schema` 管理器配置；
- `plugin.onConfigChange` 热更新；
- 独立 localStorage key 保存功德数（避免和配置对象互相覆盖）；
- `ctx.dispose` 清理 DOM 与音频上下文；
- `plugin.onUninstall` 清理功德数；
- Shadow DOM 隔离样式。

## 安装

把 `manifest.json` 和 `main.js` 放到：

```text
%LOCALAPPDATA%\\ExtraNCM\\plugins_dev\\wooden-fish\\
```

或在管理器里打包成 `.plugin` 后本地安装。
