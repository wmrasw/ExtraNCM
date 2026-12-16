# 软件图标

- `extrancm.svg`：1024×1024 源文件（圆角方块、`#FEB692 → #EA5455` 渐变、拼图底纹、白色 ENCM 字标）；`viewBox="48 48 928 928"` 裁到圆角底板边界，去掉四周 48px 透明留白，导出时图形铺满画布（与网易云/B站等全铺满图标视觉尺寸一致）。
- `extrancm-256.png`：文档/README 用 256×256 预览。
- `extrancm.ico`：Windows 图标，含 16/20/24/32/40/48/64/128/256 九个尺寸；供便携版启动器、管理器宿主、应用/快捷方式使用。
- 管理器页面 favicon：`ui/public/favicon.png`（64×64）；关于页标题不显示图标。
- 安装器：Setup 程序图标保持 Inno 默认（不设 `SetupIconFile`）；仅向导右上角通过 `WizardSmallImageFile=..\assets\extrancm-256.png` 使用新图标。

## 更换图标

1. 用 `@resvg/resvg-js` 将 `extrancm.svg` 渲染为 16/20/24/32/40/48/64/128/256 PNG；
2. 用 `png-to-ico` 合并为 `extrancm.ico`，并同步 `extrancm-256.png` 与 `ui/public/favicon.png`；
3. 运行 `npm run build:manager-host` 重建管理器宿主（`win32icon`）；打包时便携版启动器自动读取 `assets/extrancm.ico`，安装器向导右上角读取 `assets/extrancm-256.png`（Setup 程序图标保持 Inno 默认）。

> 1.0.3 的图标源在 1024×1024 画布内保留了 48px 透明边距（底板仅 928×928），在 Windows 固定图标位里可见范围约 30×30@32，小于网易云/B站的全铺满图标；1.0.4 起用 `viewBox` 裁掉透明边距，图形等比放大到 100% 画布（32px 实色覆盖约 93.8%，与网易云 95.3% / B站 94.5% 对齐）。

旧 `extrancm.ico` 为临时占位图标，已被本图标替换。
