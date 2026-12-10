# Third-Party Notices

ExtraNCM 的第三方依赖分为：

- JavaScript / 构建依赖：见 `package-lock.json`，按各自许可证使用；
- C# helper / manager-host 依赖：构建时从 NuGet 下载（如 NAudio、WebView2），不把二进制提交进仓库；
- 插件示例中的第三方代码：优先只使用项目自有代码或 Apache-2.0/MIT 兼容代码。

当前仓库不包含来自 BetterNCM / chromatic 的源码或文档原文。若后续引入第三方原生/运行时组件，必须在本文件补充名称、版本、许可证与来源链接。
