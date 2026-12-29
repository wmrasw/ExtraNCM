# Third-Party Notices

ExtraNCM 的代码以 Apache-2.0 发布；发行包中内置或链接的第三方组件如下。

## 运行时与原生组件

- Node.js
  - 版本：v24.21.0（构建机）
  - 许可证：MIT + 内置第三方许可证
  - 许可证文件：`app/<version>/licenses/node-LICENSE`
  - 来源：https://github.com/nodejs/node
- fflate
  - 版本：0.8.4
  - 许可证：MIT
  - 许可证文件：`licenses/fflate-LICENSE`
  - 来源：https://github.com/101arrowz/fflate
- React / React DOM
  - 版本：19.3.1
  - 许可证：MIT
  - 许可证文件：`licenses/react-LICENSE`、`licenses/react-dom-LICENSE`
  - 来源：https://github.com/facebook/react
- Arco Design React
  - 版本：2.66.19
  - 许可证：MIT
  - 许可证文件：`licenses/arco-LICENSE`
  - 来源：https://github.com/arco-design/arco-design
- Microsoft Edge WebView2 SDK
  - 版本：1.0.4370.26
  - 许可证：Microsoft 许可证
  - 许可证文件：`licenses/webview2-LICENSE.txt`、`licenses/webview2-NOTICE.txt`
  - 来源：https://www.nuget.org/packages/Microsoft.Web.WebView2
- AntdUI
  - 版本：2.5.2
  - 许可证：Apache-2.0
  - 版权：Copyright © Tom 2024-2030
  - 许可证文件：`licenses/antdui-LICENSE`
  - 来源：https://github.com/AntdUI/AntdUI
- NAudio
  - 版本：1.10.0
  - 许可证：MIT
  - 许可证文件：`licenses/naudio-LICENSE`
  - 来源：https://github.com/naudio/NAudio

## 说明

- Node.js 完整许可证包含 Node 本体及其内置第三方库的许可证；便携版/安装版必须随附，不能只放一个链接。
- WebView2 Runtime 本身不随包分发；安装器按需下载并安装 Evergreen Runtime。
- NAudio 只随可选的 helper 分发；未构建 helper 时不存在。
- AntdUI 只随管理器宿主分发（`build/manager-host/AntdUI.dll`）；未构建管理器宿主时不存在。
- 构建产物中的 `licenses/` 目录由 `scripts/build-portable.mjs` 从 `third_party/` 复制，缺少许可证会直接构建失败。

## JavaScript / 构建依赖

开发与构建依赖见 `package-lock.json`，按各自许可证使用；其中会进入管理器 UI 产物的是 React、React DOM、Arco Design 和 fflate。

## 第三方代码

当前仓库不包含来自 BetterNCM / chromatic 的源码或文档原文。引入新的第三方原生/运行时组件时，必须在本文件补充名称、版本、许可证与来源链接，并把许可证放入 `third_party/`。
