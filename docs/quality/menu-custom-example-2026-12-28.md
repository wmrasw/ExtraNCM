# menu-custom ctx.menu 示例真机验证（2026-12-28）

- 示例：[docs/plugin/examples/menu-custom](../plugin/examples/menu-custom/README.md)（1.0.0，engine `extrancm >=1.1.33`）
- 环境：ExtraNCM 1.1.34（HEAD 6685c7c + docs）、官方云音乐 3.1.44.205670、隔离 `LOCALAPPDATA`、仅安装 `menu-custom-1.0.0.plugin`。
- 页面 `loadedPlugins` = `['menu-custom']`，无加载错误。

## 歌曲菜单（kind song）

右击歌单内歌曲行（`沙滩(钢琴…`，appMode 0）。截图：[song](menu-custom-example-2026-12-28-song.png)。

- 「下载」已隐藏；「收藏」更新为「收藏（示例）」。
- 「收藏」后出现新项「菜单示例」，图标复用 `share` 的图标；所有非分隔项图标色为 `#e11d48`（`menu.setIconColor`）。
- 用菜单坐标点击该新项后，页面 toast 文本出现：`ctx.menu onClick：extrancm.menu-custom.song-tip（appMode 0）`。

## 歌单菜单（kind playlist）

右击左侧歌单「跳舞的线所有歌曲」。截图：[playlist](menu-custom-example-2026-12-28-playlist.png)。

- 「下载全部」已隐藏（不出现在菜单）；「播放」后出现「菜单示例」。
- 图标色为 `#2563eb`。

## 说明

- OO 0.22.4 未单独重测 menu-custom；其 ctx.menu add/hide/text/onClick 在 1.1.33 已由另一份临时 probe 真机验证；iconColor 在 OO 不生效的边界见 [api-reference-v2.md](../plugin/api-reference-v2.md)。
- 菜单截图为 1.5x DPI 下的 `MenuWnd` PrintWindow 图；测试脚本/隔离 profile 在 runtime 临时目录，完成后清理。

## ExtraNCM-plugins 同步

- 源 commit `8135c45`；Pages run `52327147406` success。
- 在线 `examples.json` 含 10 个示例；`menu-custom` 条目 size **1835 B** / sha256 **4f4781ea9dab730cf428ecd23470ea1ebee94417ee144c82999bd0a4eb17b75d**；下载的 `.plugin` 与线上条目 digest 一致。
