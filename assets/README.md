# 软件图标

- `extrancm.svg`：1024×1024 源文件（圆角方块、`#FEB692 → #EA5455` 渐变、拼图底纹、白色 ENCM 字标）。
- `extrancm-256.png`：文档/README 用 256×256 预览。
- `extrancm.ico`：Windows 图标，含 16/20/24/32/40/48/64/128/256 九个尺寸；供便携版启动器、管理器宿主、应用/快捷方式使用。
- 管理器页面 favicon：`ui/public/favicon.png`（64×64）；关于页标题不显示图标。
- 安装器：Setup 程序图标保持 Inno 默认（不设 `SetupIconFile`）；仅向导右上角通过 `WizardSmallImageFile=..\assets\extrancm-256.png` 使用新图标。

## 更换图标

1. 用 `@resvg/resvg-js` 将 `extrancm.svg` 渲染为 16/20/24/32/40/48/64/128/256 PNG；
2. 用 `png-to-ico` 合并为 `extrancm.ico`，并同步 `extrancm-256.png` 与 `ui/public/favicon.png`；
3. 运行 `npm run build:manager-host` 重建管理器宿主（`win32icon`）；打包时便携版启动器自动读取 `assets/extrancm.ico`，安装器向导右上角读取 `assets/extrancm-256.png`（Setup 程序图标保持 Inno 默认）。

旧 `extrancm.ico` 为临时占位图标，已被本图标替换。
