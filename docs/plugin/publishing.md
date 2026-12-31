# 插件打包与上架

> 面向准备把插件发布到 ExtraNCM 官方插件源或自建源的作者。
>
> 官方源保持轻量：官方长期维护的插件只有 `spectrum-overlay`（频谱），后续按需优化；欢迎社区提交插件；`docs/plugin/examples/` 中的示例仅用于教学与验证，会镜像到 ExtraNCM-plugins 的 `examples/`（不进入市场索引，Pages 生成 `examples/examples.json` 供手动下载），不会自动作为市场插件上架，也不计划批量提升为官方插件。
> 开发流程见 [development-guide.md](./development-guide.md)；v2 API 见 [api-reference-v2.md](./api-reference-v2.md)；稳定性分级与 1.x 兼容承诺见 [stability.md](./stability.md)。

## 1. 产物结构

插件发布物是一个 `.plugin` 文件（ZIP），根目录必须有：

~~~text
my-plugin/
  manifest.json
  main.js
  ...其它运行所需文件
~~~

打包后：

~~~text
my-plugin-0.1.0.plugin
  manifest.json
  main.js
  ...
~~~

不要包含：

- `node_modules/`；
- 源码仓库的 `.git/`；
- 与本插件无关的大文件；
- 客户端安装目录或系统路径下的文件。

## 2. manifest 必需信息

v2 最小示例：

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0",
  "author": "your-name",
  "description": "What it does",
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

可选：

| 字段 | 用途 |
|---|---|
| `type` | `extension` / `theme` / `dependency` / `library` |
| `slots` | `theme` / `player`，主题/播放页插件必填 |
| `userVisible` | 默认 true；纯依赖库显式设为 false |
| `config.schema` / `config.page` | 配置方式 |
| `permissions` | 只声明实际能力 |
| `requirements` | 依赖插件 slug |
| `require_restart` | 需要重启客户端才生效 |
| `preview` | 预览图相对路径 |
| `homepage` / `repository` | 主页/源码链接（http/https） |
| `incompatibleWith` | 已知冲突插件 slug（仅提示，最多 16 项） |
| `library` / `binaries` / `client.launchArgs` | 分别为库 API 版本、包内二进制、受控启动参数（各自需配套类型/权限，见 spec-v2） |

## 3. 打包

在 ExtraNCM 仓库：

~~~bash
npm run pack:plugin -- plugins_src/my-plugin
npm run pack:plugin -- plugins_src/my-plugin --out dist/my-plugin-0.1.0.plugin
~~~

独立脚手架包（create-extrancm-plugin 1.0.1+）：

~~~bash
npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack plugins_src/my-plugin --out dist/my-plugin-0.1.0.plugin
~~~

仓库内打包命令会运行完整 manifest 校验，并检查入口、配置页等文件存在；独立 npm 包的 `extrancm-pack` 只做基础校验（manifest_version/slug/严格 semver/api_version/入口存在，见 `create-extrancm-plugin` README），其余完整校验由安装/加载时的 host 执行。模板默认 `engines.extrancm` 为 `>=1.0.0`。

## 4. 官方插件源结构

ExtraNCM 官方插件仓库大致结构：

~~~text
plugins/my-plugin/
  manifest.json
  main.js
  README.md
  preview.png
previews/my-plugin.png
scripts/build.mjs
dist/
  plugins.json
  plugins/
  previews/
~~~

构建脚本会为每个 `plugins/<slug>/` 生成：

- zip 包；
- `plugins.json` 索引；
- `manifest_version` / `api_version`；
- `ncm3-compatible`；
- `slots` / `userVisible`；
- `requirements`；
- `sha256` / `size`。

索引条目示例：

~~~json
{
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0",
  "type": "extension",
  "manifest_version": 2,
  "api_version": "2.0",
  "slots": [],
  "userVisible": true,
  "file": "my-plugin-0.1.0.plugin",
  "file-url": "plugins/my-plugin-0.1.0.plugin",
  "preview": "previews/my-plugin.png",
  "requirements": [],
  "ncm3-compatible": true,
  "native": false,
  "bundled": false,
  "sha256": "...",
  "size": 12345
}
~~~

## 5. 上架检查表

~~~text
[ ] manifest_version = 2
[ ] slug 稳定，版本升级只改 version
[ ] engines 声明合理（新插件 extrancm >=1.0.0、ncm >=3.1.41、api >=2.0）
[ ] 入口文件都能在包里找到
[ ] 没有越权读客户端安装目录
[ ] 没有 taskkill / 自建启动器
[ ] 没有修改 cloudmusic.exe / DLL / update
[ ] 没有 native_plugin 依赖
[ ] 主题/播放页插件正确声明 slots
[ ] v2 权限与实际调用一致
[ ] 清理了所有 DOM/监听器/定时器/流
[ ] 有 README 和可复现的测试说明
[ ] 有预览图（建议 16:9）
~~~

## 6. 原生依赖

ExtraNCM 不支持 `native_plugin`：

- 市场安装计划会阻断原生依赖；
- 不要发布依赖 `backend.dll` 等原生组件的插件；
- 需要音频/窗口等能力时，优先使用受控 `audio.fft` / `helper.overlay` / `ctx.fs.pickFile`（helper 可选，缺失时须降级；overlay page 多 owner、旧文本单实例；FFT 多订阅共享采集，默认网易云进程树 loopback、失败回退系统输出），或向框架提能力需求；
- 需要运行包内程序时使用 `process.spawn` + `manifest.binaries`（sha256/平台校验、宿主代启与生命周期清理）；v2 不提供任意命令执行（`ctx.process.exec` 未实现）。

## 7. 版本与更新

- 使用 semver：`1.0.0` / `1.0.1` / `1.1.0`；
- 插件更新可以改行为，但不要改 `slug`；
- `require_restart` 的变化要在更新说明里写清楚；
- `engines.extrancm` / `engines.ncm` 要如实声明；1.0 起新插件与示例/模板使用 `extrancm: ">=1.0.0"`、`ncm: ">=3.1.41"`、`api: ">=2.0"`（不要写 0.x 版本）；
- 已安装 v1 插件不会被自动更新到未声明 3.x 的目标版本；
- 主题/播放页的槽位声明变化可能影响用户既有配置，发版前说明；
- 1.0 起 v2 API 2.0 冻结：Stable 能力在 1.x 内保持兼容，新增只做可选扩展；Experimental / 高风险项（如 `ctx.pages` 回退页、`ctx.ncm` 旧 v1 方法、`client.hijack`）不承诺，请在 README 说明依赖与限制；
- 使用 `client.hijack` 的插件：规则依赖客户端内部结构，**不保证跨客户端版本生效**，上架时需在 README 写明支持的客户端版本与失效降级；
- 0.x 时期的 v2 插件升级到 1.0 前需按 1.0 文档核对并重测（0.x v2 无兼容承诺，见 [stability.md](./stability.md) §17）。

## 8. 许可

插件作者保留自己插件的版权。

- ExtraNCM 框架代码：Apache-2.0；
- ExtraNCM 文档：CC BY 4.0；
- 插件自己的代码/资源：由插件作者决定，但必须在 README 或仓库中声明；
- 不要把来源不明的 BetterNCM 插件源码直接重新发布。

## 8.1 自建市场源与本地分发

不想进入官方源时，有两种方式：

- **本地 `.plugin`**：直接分发打包后的文件；用户通过管理器「安装本地插件」安装。适合早期测试和小范围分享，不提供自动更新。
- **自建市场源**：在 HTTPS 上托管索引与 `.plugin` 文件；索引兼容 BetterNCM PluginMarket 的 `plugins.json` 格式（条目字段见第 4 节）。用户在管理器「市场 → 管理插件源」添加基址后，即可浏览、安装与更新；源必须是 HTTPS，管理器不信任 HTTP / 本地源。 管理器添加源前会抓取校验 `plugins.json`（无效源不保存）；人工源名自动取 URL 的 owner/repo 或 host/path；4 个内置源不可移除。

官方源基址为 `https://wmrasw.github.io/ExtraNCM-plugins/`，由 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins) 的 Pages workflow 从 `plugins/` 构建；主仓库示例镜像到 `examples/`（不进入市场索引，Pages 生成 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json) 供手动下载）。提交入口：[README 提交插件](https://github.com/wmrasw/ExtraNCM-plugins#提交插件) · [PR 模板](https://github.com/wmrasw/ExtraNCM-plugins/blob/master/.github/PULL_REQUEST_TEMPLATE.md)。

## 9. 提交到 ExtraNCM 官方源

1. Fork [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)；
2. 在 `plugins/<slug>/` 放入源码（不是 `.plugin`），附 `README.md` 说明功能、权限、依赖、兼容客户端版本与测试方式；
3. 准备 `previews/<slug>.png`（建议 16:9）；
4. 运行 `npm ci && npm run build` 与 `npm run check`，确认 `plugins.json` 条目与包内容正确；
5. 使用官方仓库的 [PR 模板](https://github.com/wmrasw/ExtraNCM-plugins/blob/master/.github/PULL_REQUEST_TEMPLATE.md) 提交 PR，说明功能、权限、依赖、兼容客户端版本；提交说明见 [CONTRIBUTING.md](https://github.com/wmrasw/ExtraNCM-plugins/blob/master/CONTRIBUTING.md)；
6. 维护者检查 manifest、权限、打包结果、清理逻辑和兼容性；
7. 合并后由 GitHub Pages workflow 构建并更新市场索引；官方源基址为 `https://wmrasw.github.io/ExtraNCM-plugins/`。

提交前自检：

```text
[ ] 只改 plugins/<slug>/ 与 previews/<slug>.png（不要改 scripts/build.mjs）
[ ] manifest_version=2，injects.Main 存在，入口文件在包内
[ ] permissions 与实际调用一致，无未声明能力
[ ] 主题/播放页正确声明 slots；不与既有槽位冲突
[ ] 需要配置时使用 config.schema 或 config.page（未声明 config 则不需要）
[ ] 有 ctx.dispose 清理；无全局 localStorage 持久化；关键清理在同步阶段完成
[ ] 无 native DLL、无客户端本体修改/降级、无 taskkill/替换启动器
[ ] 本地 npm run build / npm run check 通过
[ ] README 写清配置项、权限用途、兼容客户端版本
```

## 10. 常见拒绝原因

- 包含原生 DLL；
- 修改客户端本体或更新器；
- taskkill / 替换启动器；
- 依赖另一个替换型插件管理器；
- 试图静默写市场源/插件目录；
- 没有清理逻辑；
- 未声明 v2 权限却调用受控能力；
- 主题/播放页槽位声明错误；
- 包内含无关大文件或来源不明内容。
