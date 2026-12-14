# 电子木鱼（config.page 版）

同一个电子木鱼插件，改用 v2 `config.page` 自定义设置页。

演示：

- 管理器全区域 iframe；
- 插件自己控制 padding、布局和滚动；
- `extrancm:init` / `ready` / `save` / `notify` 协议；
- 校验消息来源、消费 init 的 `theme` / `colorScheme`；
- 与 `wooden-fish` 通过 `incompatibleWith` 互斥；
- `plugin.onConfigChange` 保存后实时更新。

安装：把本目录复制到 `%LOCALAPPDATA%\\ExtraNCM\\plugins_dev\\wooden-fish-page\\`。
