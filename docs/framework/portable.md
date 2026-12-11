# 便携版发行包（M2.0）

> 状态：M2.0 已完成基础打包与启动器；安装器 / 自动更新尚未实现。

## 生成

~~~bash
npm run build:portable
~~~

输出：

~~~text
dist\portable\ExtraNCM-<version>-win-x64\
dist\ExtraNCM-<version>-win-x64.zip
~~~

Windows CI 会执行 `npm run build:portable` 并上传 `extrancm-portable` artifact。

构建脚本会检查/生成 \`build/runtime.js\`、管理器宿主、helper，然后打包：

- \`node.exe\`（内置 Node 运行时，不要求用户安装 Node）
- \`src/\`
- \`build/runtime.js\`
- \`build/manager-host/\`
- \`helper/bin/\`
- \`ui/dist/\`
- \`data/\`
- \`types/\`、\`docs/\`、许可证与项目文档
- \`node_modules/fflate\`

## 目录

~~~text
ExtraNCM-<version>-win-x64\
  ExtraNCM.exe          启动器
  current.txt           当前版本
  app\
    <version>\
      node.exe
      src\
      build\
      ui\dist\
      helper\bin\
      data\
      node_modules\fflate
  README-便携版.txt
~~~

用户数据不在程序目录：

~~~text
%LOCALAPPDATA%\ExtraNCM\
  plugins\
  plugins_dev\
  plugin-data\
  config.json
  ...
~~~

## 启动器

\`ExtraNCM.exe\`：

1. 读 \`current.txt\`，找不到时选择 \`app/\` 下最大的版本目录；
2. 以隐藏窗口启动 \`node.exe src/main.mjs\`；
3. 等待 \`app/<version>/runtime/runtime.json\`；
4. 读取 host 端口/token；
5. 启动 WebView2 管理器并传入管理器数据目录。

支持转发参数，便于测试：

~~~powershell
.\ExtraNCM.exe --no-launch --port=59123
~~~

## 升级与卸载（当前手动）

升级：

1. 解压新版本到 \`app/<new-version>/\`；
2. 修改 \`current.txt\`；
3. 重启 \`ExtraNCM.exe\`。

卸载：

1. 关闭 ExtraNCM / 管理器；
2. 删除程序目录；
3. 如需清理配置，再删除 \`%LOCALAPPDATA%\ExtraNCM\`。

自动更新、版本回滚、安装器在 M2.2/M2.3 实现。

## 退出与常驻

host 的退出条件：

- 客户端退出；
- 管理器已关闭（UI 心跳超过 15 秒未更新）；
- 再等待 30 秒仍没有客户端/管理器活动；
→ 静默退出，释放 Node、helper、热键和插件进程。

管理器打开期间 host 保持运行。下次从网易云快捷方式启动时会重新拉起 host。

## 网易云位置

host 读取 `%LOCALAPPDATA%\ExtraNCM\client-path.txt`；不存在时查注册表 `Netease\cloudmusic\install_dir` 和常见路径。非默认安装目录也能找到。

## 依赖

- Windows 10/11；
- Microsoft Edge WebView2 Runtime（Win10/11 通常已安装）；
- 网易云音乐 3.1.x；
- 不需要系统 Node.js。

## 无代码签名

便携版未签名，首次运行可能出现 SmartScreen 提示。不要在文档或 UI 中承诺“已签名”或“无警告”。
