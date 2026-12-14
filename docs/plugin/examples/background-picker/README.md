# 本地背景选择（background-picker）

v2 示例：使用 `ctx.fs.pickFile` 选择本地图片，再用 `ctx.fs.readFile` 读取副本并作为背景。

- 需要 `files` 权限；
- 只允许用户主动选择图片；
- 图片复制到 `plugin-data/background-picker/imports/`；
- 路径和透明度保存在 `ctx.storage`；
- 卸载时由 host 清理插件数据。
