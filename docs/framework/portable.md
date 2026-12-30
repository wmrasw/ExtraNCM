# 便携版发行包（M2.0）

> 状态：M2.0 便携版与启动器已完成；安装器见 [installer.md](installer.md)。M2.2 管理器内更新已交付，不提供自动回滚。

## 生成

~~~bash
npm run build:portable
~~~

输出：

~~~text
dist\portable\ExtraNCM-<version>-win-x64\
dist\ExtraNCM-<version>-win-x64.zip
~~~

Windows CI 会执行便携版构建并上传 `extrancm-portable` artifact。

构建脚本会检查/生成 `build/runtime.js`、管理器宿主、helper，然后打包。发行包只保留运行必需与合规必需文件：

- `node.exe`（内置 Node 运行时，不要求用户安装 Node）
- `src/`（仅 `src/main.mjs` 可达的宿主代码；`src/page/` 已内建进 `build/runtime.js`，构建期/页面运行时源码不随包复制）
- `build/runtime.js`、`build/build-info.json`
- `build/manager-host/`
- `helper/bin/`
- `ui/dist/`
- `data/`（仅宿主读取的 `hijack-builtins.json`、`client-matrix.json`；`selectors.json` 仅供开发期脚本）
- `scripts/` 中 host 运行时直接调用的 PowerShell 脚本
- `node_modules/fflate`（仅 `package.json`、`esm/index.mjs`、`LICENSE`）
- `package.json`（宿主读取框架版本）
- 合规文件：`LICENSE`、`LICENSE-DOCS`、`NOTICE`、`THIRD-PARTY-NOTICES.md`、`licenses/`
- 便携版根目录另附精简的 `README-便携版.txt`（运行/升级/卸载/许可指引；安装器排除该文件）

完整文档 `README.md`、`CHANGELOG.md`、`COMPATIBILITY.md`、`docs/`、`types/`，以及仅供构建/文档使用的 `assets/` 源图不进入发行包；仅在便携包根目录保留精简 `README-便携版.txt`，完整文档与类型在仓库/发布页查看，图标在构建时嵌入启动器、管理器宿主与 UI 产物。

## 目录

~~~text
ExtraNCM-<version>-win-x64\
  ExtraNCM.exe          启动器
  current.txt           当前版本
  README-便携版.txt     简短使用说明
  app\
    <version>\
      node.exe
      package.json
      src\
      scripts\
      build\
      ui\dist\
      helper\bin\
      data\
      node_modules/fflate
      licenses\
      LICENSE
      LICENSE-DOCS
      NOTICE
      THIRD-PARTY-NOTICES.md
~~~

用户数据不在程序目录：

~~~text
%LOCALAPPDATA%\ExtraNCM\
  plugins\
  plugins_dev\
  plugin-data\
  config.json
  client-path.txt
  ...
~~~

## 启动器

`ExtraNCM.exe` 默认启动 host；客户端未运行时启动并注入，客户端已运行时只恢复/置顶窗口，不重启、不重载。默认不会自动打开管理器。

**首次启动**：如果 `app.managerHostMode` 尚未配置，启动器会先弹出「选择宿主」对话框（官方客户端 / Open Orpheus）并写入 `config.json`；未检测到所选宿主时只给提示、允许继续。选择官方客户端且没有 `client-path.txt` 时，启动器会自动打开管理器并进入“配置网易云音乐位置”向导；选择 Open Orpheus 时不需要 `client-path.txt`，之后默认启动只打开管理器（不会启动官方客户端）。

模式：

~~~powershell
.\ExtraNCM.exe                  # host + 客户端
.\ExtraNCM.exe --manager        # host + WebView2 管理器
.\ExtraNCM.exe --set-host-mode open-orpheus  # 写入宿主模式（extrancm|open-orpheus）
.\ExtraNCM.exe --recreate-shortcuts         # 按当前宿主重建开始菜单/桌面快捷方式
.\ExtraNCM.exe --stop           # 停止 host
.\ExtraNCM.exe --no-launch      # 只启动 host，不启动客户端
.\ExtraNCM.exe --port=59123     # 指定 host 端口，便于测试
~~~

启动器行为：

1. 读 `current.txt`，找不到时选择 `app/` 下最大的版本目录；
2. 以隐藏窗口启动 `node.exe src/main.mjs`；
3. 等待 `app/<version>/runtime/runtime.json`；
4. 读取 host 端口/token；
5. 默认模式补发客户端启动请求；`--manager` 模式打开 WebView2 管理器。

安装版通过安装器创建快捷方式；便携版用户可手动固定 `ExtraNCM.exe`。

## 网易云位置

仅官方客户端模式需要：首次启动可在管理器向导中自动检测/浏览选择/手动填写；之后可在「设置 → 网易云客户端路径」修改并保存。

host 读取 `%LOCALAPPDATA%\ExtraNCM\client-path.txt`；不存在时查注册表：

~~~text
HKLM\Software\WOW6432Node\Netease\cloudmusic\install_dir
HKLM\Software\Netease\cloudmusic\install_dir
HKCU\Software\Netease\cloudmusic\install_dir
~~~

再回退到常见路径。便携版没有安装器的路径选择页，必要时手动创建 `client-path.txt`。

## WebView2

管理器需要 Microsoft Edge WebView2 Runtime。

- 安装版：安装器检测、下载（带进度/取消）并安装；
- 便携版：通常依赖系统已有 Runtime；缺失时启动器会提示并打开微软官方下载页。

## 升级与卸载

升级：

1. 解压新版本到 `app/<new-version>/`；
2. 修改 `current.txt`；
3. 重启 `ExtraNCM.exe`。

更新成功后新 host 会保留当前 `app/<version>`，清理旧版本目录；更新暂存/旧备份目录也会清理，并用更新包内的精简 `README-便携版.txt` 刷新根目录说明（不写死版本号）。不提供自动回滚。

卸载：

1. 关闭 ExtraNCM / 管理器；
2. 删除程序目录；
3. 如需清理配置，再删除 `%LOCALAPPDATA%\ExtraNCM`。

管理器内更新与安装版升级策略见 release.md；不提供自动回滚。

## 退出与常驻

host 的退出条件：

- 客户端退出；
- 管理器已关闭（UI 心跳超过 15 秒未更新）；
- 再等待 30 秒仍没有客户端/管理器活动；
→ 静默退出，释放 Node、helper、热键和插件进程。

管理器打开期间 host 保持运行。下次从启动器启动时会重新拉起 host。

## 依赖

- Windows 10/11；
- Microsoft Edge WebView2 Runtime；
- 网易云音乐 3.1.x；
- 不需要系统 Node.js。

## 无代码签名

便携版未签名，首次运行可能出现 SmartScreen 提示。不要在文档或 UI 中承诺“已签名”或“无警告”。
