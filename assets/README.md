# 软件图标

- `extrancm.svg`：1024×1024 源文件（圆角方块、`#FEB692 → #EA5455` 渐变、拼图底纹、白色 ENCM 字标）。
- `extrancm-256.png`：文档/README 用 256×256 预览。
- `extrancm.ico`：Windows 图标，含 16/20/24/32/40/48/64/128/256 九个尺寸；供便携版启动器、管理器宿主、安装器/卸载器与快捷方式使用。
- 管理器页面图标：`ui/public/icon.png`（关于页标题，256×256）与 `ui/public/favicon.png`（favicon，64×64）。

## 更换图标

1. 用 `@resvg/resvg-js` 将 `extrancm.svg` 渲染为 16/20/24/32/40/48/64/128/256 PNG；
2. 用 `png-to-ico` 合并为 `extrancm.ico`，并同步 `extrancm-256.png`、`ui/public/icon.png`、`ui/public/favicon.png`；
3. 运行 `npm run build:manager-host` 重建管理器宿主（`win32icon`）；打包时启动器、安装器/卸载器自动读取 `assets/extrancm.ico`。

旧 `extrancm.ico` 为临时占位图标，已被本图标替换。
