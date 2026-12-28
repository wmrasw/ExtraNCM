# create-extrancm-plugin

ExtraNCM v2 插件脚手架与 `.plugin` 打包器。

## 创建插件

不需要克隆 ExtraNCM 仓库：

~~~bash
npx create-extrancm-plugin my-plugin --template theme
~~~

或：

~~~bash
npm create extrancm-plugin@latest my-plugin -- --template theme
~~~

模板：

- `extension`：普通扩展；
- `theme`：主题槽位 + schema 配置；`ctx.theme.registerStyle` 托管样式，`onOwnerChange` 管理根类；
- `player`：播放页接管 + schema 配置；`ctx.pages` + `takeover` 自动内容区，`ctx.events`/`ctx.ncm`，`ctx.pages.back()` 退出；
- `combo`：主题托管样式 + 播放页接管；
- `page`：自定义配置页（`config.page` + postMessage 协议）；
- `pickfile`：`ctx.fs.pickFile` 本地图片选择（`files` 权限 + 清理）；
- `library`：依赖库。

> 当前 npm 版本：`1.0.1`。`theme` / `player` / `combo` 模板使用 ExtraNCM 1.0 稳定 API（`ctx.theme.registerStyle`、`ctx.pages`、`ctx.ncm`/`ctx.events`、`ctx.pages.back()`）；模板默认 `engines.extrancm >=1.0.0`。

## 打包 .plugin

~~~bash
npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack ./my-plugin
~~~

输出：

~~~text
dist/my-plugin-0.1.0.plugin
~~~

## 规范

- manifest_version: 2
- engines.extrancm：模板默认 `>=1.0.0`（按实际使用的最低 API 版本可调低；1.0 起新插件不应写 0.x）
- 仓库内打包会运行完整 `validateV2Manifest`；独立 npm 包带的 `extrancm-pack` 只做基础校验（manifest_version=2、slug、严格 semver、api_version、入口存在），不校验权限白名单、injects 其它页面、config、engines、binaries、hijacks、library 等；完整校验由 ExtraNCM 安装/加载时的 host 执行，发布前建议在仓库内再跑一次完整校验
- 可选 `config.schema` / `config.page`
- 插件权限按需声明

详细文档：

- https://github.com/wmrasw/ExtraNCM/blob/master/docs/plugin/development-guide.md
- https://github.com/wmrasw/ExtraNCM/blob/master/docs/plugin/spec-v2.md

代码 Apache-2.0。
