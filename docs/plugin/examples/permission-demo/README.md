# 权限演示（files）

演示 v2 权限声明与安装确认：

- manifest 声明 `permissions: ["files"]`；
- 安装时会弹窗展示 `files` 权限；确认安装后即可使用；
- 安装后插件可以直接加载，不需要再手动授权；
- 加载后使用 `ctx.fs` 读写 `plugin-data/permission-demo/demo.txt`；
- 左下角显示加载次数。

安装：复制到 `%LOCALAPPDATA%\\ExtraNCM\\plugins_dev\\permission-demo\\`，或运行 `npm run build:examples` 后安装打包版。
