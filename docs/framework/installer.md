# Windows 安装器（M2.1）

> 状态：M2.1 per-user Inno Setup 安装包已可构建并实测安装/卸载；M2.2 管理器内更新已随 0.8.0 交付。无代码签名，不提供自动回滚。

## 构建

前置：

- Inno Setup 6（示例：%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe）；
- 已生成便携版 source（npm run build:portable -- --no-zip）。

命令：

~~~powershell
npm run build:installer
~~~

输出：

~~~text
dist\installer\ExtraNCM-Setup-<version>.exe
~~~

scripts/build-installer.mjs 会：

1. 检查 dist\portable\ExtraNCM-<version>-win-x64，不存在则构建；
2. 下载 WebView2 Bootstrapper 到 `dist/webview2/`，作为静默安装 fallback；
3. 查找 ISCC.exe（环境变量 ISCC / 当前用户 Inno / Program Files）；
4. 用 packaging/ExtraNCM.iss 编译安装器。

## 安装行为

- 仅当前用户安装：
  - 程序：%LOCALAPPDATA%\Programs\ExtraNCM
  - 数据：%LOCALAPPDATA%\ExtraNCM
- 不需要管理员权限；
- 安装开始菜单：
  - ExtraNCM 管理器 -> ExtraNCM.exe --manager
  - 网易云音乐（ExtraNCM）-> ExtraNCM.exe
- 附加任务：
  - 创建桌面快捷方式：同时创建 ExtraNCM 管理器和网易云启动入口；
  - 网易云启动入口使用网易云音乐图标：可选，默认勾选；
- 不修改公共桌面的官方网易云快捷方式。

## WebView2 Runtime

管理器宿主依赖 Microsoft Edge WebView2 Runtime。官方检测方式：

- 检查 `pv` 注册表值：
  ~~~
  HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}
  HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}
  HKCU\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}
  ~~~
- `pv` 为空 / `0.0.0.0` 视为未安装。

安装器行为：

- 已安装 → 直接继续；
- GUI 安装且未安装 → 使用 Inno Setup 6 的 `CreateDownloadPage` 下载微软官方 Evergreen Standalone Installer，显示下载字节数/进度和取消按钮；
- 下载完成后执行 `MicrosoftEdgeWebView2RuntimeInstallerX64.exe /silent /install`，安装期间状态栏显示“正在安装 WebView2 Runtime，请耐心等待…”；
- 静默安装（`/VERYSILENT`）无法显示下载页时，使用安装器内嵌的 Evergreen Bootstrapper 作为 fallback；
- 下载取消或安装失败 → 中止，不继续安装 ExtraNCM；
- 启动器打开管理器前也会再次检查，缺失时提示并打开微软官方下载页。

参考：

- [Microsoft Edge WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- [WebView2 Runtime 下载](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)
- [Inno Setup CodeDownloadFiles example](https://jrsoftware.org/ishelp/topic_isxfunc_createdownloadpage.htm)

## 网易云位置

安装器会自动检测网易云位置，并提供一个文件选择页：

- 优先读取 `%LOCALAPPDATA%\ExtraNCM\client-path.txt`（升级时保留）；
- 其次读取注册表：
  ~~~
  HKLM\Software\WOW6432Node\Netease\cloudmusic\install_dir
  HKLM\Software\Netease\cloudmusic\install_dir
  HKCU\Software\Netease\cloudmusic\install_dir
  ~~~
- 再回退到常见安装路径；
- 如果都没找到，用户可浏览选择 `cloudmusic.exe`。

安装完成后路径写入：

~~~
%LOCALAPPDATA%\ExtraNCM\client-path.txt
~~~

host 启动时优先使用这个路径，再查注册表和常见路径。安装后可在管理器「设置 → 网易云客户端路径」修改并保存，不需要重装。

## 网易云启动入口

安装器的“附加任务”页包含：

- `创建桌面快捷方式`：同时创建 ExtraNCM 管理器和网易云启动入口；
- `网易云启动入口使用网易云音乐图标`：可选，默认勾选。

如果勾选图标选项，桌面/开始菜单的网易云启动入口使用网易云客户端图标；否则使用 ExtraNCM 图标。

安装时会创建独立的桌面入口：

~~~text
网易云音乐（ExtraNCM）
~~~

点击后会通过 ExtraNCM 启动网易云并自动注入。

注意：

- 官方网易云快捷方式通常位于 Public Desktop（公共桌面）；
- per-user 安装器**不会修改公共桌面原快捷方式**；
- 因此桌面可能同时存在原“网易云音乐”和新“网易云音乐（ExtraNCM）”；
- 原快捷方式由用户自行决定是否删除/忽略；
- 安装器不会备份或恢复原快捷方式。

开始菜单会创建：

~~~text
ExtraNCM 管理器
网易云音乐（ExtraNCM）
~~~

桌面选择“创建桌面快捷方式”时，还会创建“ExtraNCM 管理器”。

## 首次启动与后续

- 安装完成后打开一次管理器；
- 以后通过“网易云音乐（ExtraNCM）”入口启动，不再自动弹管理器；
- 需要管理器时用开始菜单/桌面 ExtraNCM 管理器或全局热键；
- 客户端退出且管理器关闭后，host 会在约 45 秒内静默退出；下次启动入口会重新拉起。

## 升级

管理器内更新已可用；手动升级仍可重新运行新版安装器：

1. 下载/运行 `ExtraNCM-Setup-<new>.exe`；
2. 停止 host/管理器；
3. 按向导覆盖安装（同一 AppId，保留用户数据）；
4. 安装器更新注册表、卸载信息和快捷方式。

不要只替换 `app/` 文件，否则 Inno 的注册表版本和卸载信息会与实际不一致。管理器内检查/下载/升级流程见 [release.md](release.md)。

## 卸载

- 卸载器先调用启动器清理自己创建的桌面快捷方式；
- 停止 host；
- 删除程序目录和开始菜单/桌面快捷方式；
- 询问是否删除 %LOCALAPPDATA%\ExtraNCM 用户数据，默认保留；
- 不恢复/修改公共桌面的官方网易云原快捷方式（安装器从未修改它）。

## 无签名

安装器未做代码签名，Windows SmartScreen 可能提示未知发布者。不要承诺“已签名/无警告”。
