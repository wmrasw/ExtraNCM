# Windows 安装器（M2.1）

> 状态：per-user Inno Setup 安装包已可构建并实测安装/卸载；无代码签名。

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
2. 查找 ISCC.exe（环境变量 ISCC / 当前用户 Inno / Program Files）；
3. 用 packaging/ExtraNCM.iss 编译安装器。

## 安装行为

- 仅当前用户安装：
  - 程序：%LOCALAPPDATA%\Programs\ExtraNCM
  - 数据：%LOCALAPPDATA%\ExtraNCM
- 不需要管理员权限；
- 安装开始菜单：
  - ExtraNCM 管理器 -> ExtraNCM.exe --manager
  - 网易云音乐（ExtraNCM）-> ExtraNCM.exe
- 可选桌面快捷方式。

## 网易云快捷方式接管

安装时默认勾选“替换当前用户的网易云音乐快捷方式”：

- 备份当前用户桌面/开始菜单的网易云音乐.lnk 到：
  ~~~
  %LOCALAPPDATA%\ExtraNCM\shortcut-backup
  ~~~
- 把这两个入口的目标改成 ExtraNCM.exe；
- 之后点击网易云入口会：
  ~~~
  ExtraNCM.exe
    -> 启动 host
    -> 以调试模式启动网易云
    -> 注入并加载框架/插件
  ~~~
- 卸载时自动恢复原快捷方式；若原本没有快捷方式，则删除接管入口。

仅处理当前用户可写入口，不修改：

- 客户端安装目录；
- 系统级开始菜单；
- 任务栏固定项（可能需重新固定）。

## 首次启动与后续

客户端退出且管理器关闭后，host 会在约 45 秒内静默退出；下次启动入口会重新拉起。

- 安装完成后打开一次管理器；
- 以后正常通过“网易云音乐”入口启动，不再自动弹管理器；
- 需要管理器时用开始菜单/桌面 ExtraNCM 管理器或全局热键。

## 卸载

- 先恢复接管快捷方式；
- 停止 host；
- 删除程序目录；
- 询问是否删除 %LOCALAPPDATA%\ExtraNCM 用户数据，默认保留。

## 无签名

安装器未做代码签名，Windows SmartScreen 可能提示未知发布者。不要承诺“已签名/无警告”。
