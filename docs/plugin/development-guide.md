# ExtraNCM v2 插件开发指南

> 面向第一次写 ExtraNCM 插件的开发者。目标：从脚手架生成一个能运行、能打包、能安装、能调试的 v2 插件。

## 0. 参考

- [BetterNCM Plugin Library](https://github.com/BetterNCM/BetterNCM-Plugins) / [manifest 格式](https://raw.githubusercontent.com/BetterNCM/BetterNCM-Plugins/master/README.md)：v1 manifest 的历史语义来源；
- [BetterNCM Wiki](https://github.com/MicroCBer/BetterNCM/wiki)：BetterNCM JavaScript / Native API 对照；
- [VS Code Extension API](https://code.visualstudio.com/api)：成熟的插件生命周期、激活事件、命令/配置分层思路；
- ExtraNCM 自身文档：[v2 规范](./spec-v2.md)、[v2 API 参考](./api-reference-v2.md)、[稳定性分级](./stability.md)、[v1 兼容规范](./spec-v1.md)、[API 覆盖](./api-coverage.md)、[权限](./permissions.md)、[配置](./config.md)、[伴生 helper](../framework/helper.md)。

ExtraNCM 不复制 BetterNCM 源码；manifest 和 v1 API 是为了兼容存量插件，v2 则是独立规范。

## 1. 环境与脚手架

要求：

- Node.js >= 20；
- Windows；
- 已构建 ExtraNCM（`npm run build`）；
- 调试时客户端以注入模式启动。

仓库内置脚手架：

~~~bash
npm run create:plugin -- --slug my-plugin --name "My Plugin" --template extension --dir plugins_src/my-plugin
~~~

独立脚手架包 **create-extrancm-plugin 1.0.1+** 已发布到 npm（生成模板默认 engines.extrancm 为 >=1.0.0；1.0.1 起 theme/player/combo 模板使用 1.0 稳定 API）：

~~~bash
npm create extrancm-plugin@latest my-plugin -- --template extension
# 或
npx create-extrancm-plugin@latest my-plugin --template theme
~~~

模板：

| 模板 | 用途 | manifest 特征 |
|---|---|---|
| `extension` | 普通功能插件 | `type: extension` + `config.schema` 示例 |
| `theme` | 主题：schema 表单（启用/强调色/强度）；`ctx.theme.registerStyle` 托管 CSS、`onOwnerChange` 根类、`onConfigChange` 热更新 | `type: theme`, `slots: ["theme"]` |
| `player` | 播放页接管：schema 表单（启用/进度/专辑名/强调色）；`ctx.pages.onChange` + `mount(layer:'takeover')` 自动内容区、`ctx.ncm`/`ctx.events`、`ctx.pages.back()` 退出 | `slots: ["player"]` |
| `combo` | 主题托管样式 + 播放页接管组合 | `slots: ["theme", "player"]` |
| `page` | 自定义配置页（`config.page` 全屏 iframe + postMessage） | `config.page: "settings.html"`；含 `settings.html` |
| `pickfile` | `ctx.fs.pickFile` 本地图片选择 + `ctx.storage` + 清理 | 权限 `files`；`config.schema`（启用/maxMb） |
| `library` | 纯共享库 | `type: library`, `userVisible: false`, `slots: []` |

生成目录：

~~~text
plugins_src/my-plugin/
  manifest.json
  main.js
  (page 模板额外包含 settings.html)
  jsconfig.json
  types/extrancm-plugin.d.ts
  README.md
~~~

`types/extrancm-plugin.d.ts` 提供 `ctx` 的 TypeScript 类型；即使写 JS，也可以让编辑器获得补全。

> `page` 与 `pickfile` 模板已用 0.13.2 安装版真机加载：自定义页角标与 pickFile 面板正常渲染，`onConfigChange` 热更新生效（`enabled` 切换隐藏）；`config.page` 设置页与 pickFile 系统对话框按协议/宿主能力工作。
>
> 1.0.1 起 `theme`/`player`/`combo` 模板改用 1.0 稳定 API：不再手写固定几何、超大 z-index 或原生关闭按钮选择器；已用 1.0.0 隔离环境（3.1.44）真机验证——theme 的样式/根类/热更新，player 的 takeover 内容区（保留原生页头/页脚）、配置开关、禁用卸载与 `back()` 退出，combo 两者兼有。

## 2. manifest 最小结构

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0",
  "author": "you",
  "description": "What it does",
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

字段说明：

| 字段 | 必填 | 说明 |
|---|---|---|
| `manifest_version` | 是 | v2 固定为 2 |
| `api_version` | 建议 | 当前 `2.0` |
| `slug` | 是 | 小写字母或数字开头，只含 `a-z0-9._-`，长度 2–64，安装后不能改 |
| `version` | 是 | 严格 semver |
| `name` / `author` / `description` | 建议 | 管理器显示用 |
| `injects.Main` | 是 | 主页面入口，可多个文件按顺序注入 |
| `injects.<page>` | 否 | 其它页面脚本，如 `subApp` |
| `type` | 否 | `extension` / `theme` / `dependency` / `library` |
| `slots` | 主题/播放页 | `theme` 或 `player`；组合插件两个都写 |
| `userVisible` | 否 | 默认 `true`；`false` 表示依赖库/不直接展示，归入依赖/库分组 |
| `config.schema` / `config.page` | 否 | 二选一配置方式 |
| `permissions` | 否 | 只写实际需要的能力 |
| `requirements` | 否 | 依赖插件 slug 数组 |
| `require_restart` | 否 | 需要完整重启客户端才生效 |

## 包内建议文件

~~~text
manifest.json
main.js
CHANGELOG.md       可选，管理器插件详情会显示
~~~

`CHANGELOG.md` 放在包根目录，按版本倒序写；没有该文件时详情页不显示更新日志按钮。

## 3. 生命周期

`main.js` 使用全局 `plugin` 注册回调：

~~~js
plugin.onLoad(async function (ctx) {
  ctx.logger.info('loaded on', ctx.target);

  // 初始化 UI、事件、服务
  // ctx.onConfigChange(...)

  ctx.dispose(function () {
    // 清理定时器、监听器、DOM、网络流
  });
});

plugin.onAllPluginsLoaded(function (ctx) {
  // 所有插件加载完成后再做跨插件操作；回调会收到 ctx
});
~~~

可用钩子：

| 钩子 | 用途 |
|---|---|
| `plugin.onLoad(fn)` | 主初始化；支持 async |
| `plugin.onAllPluginsLoaded(fn)` | 所有插件加载完成；回调收到 ctx |
| `plugin.onConfigChange(fn)` | 管理器保存配置后热更新，参数 `(ctx, next)` |
| `plugin.onUninstall(fn)` | 卸载前清理插件自定义外部数据 |
| `plugin.onUnload(fn)` / `ctx.dispose(fn)` | 禁用/卸载清理 |

**清理是硬要求**：插件可能被禁用、更新、卸载而不重启客户端。所有 DOM、事件、定时器、MutationObserver、网络流都必须在 dispose/onUnload 中释放。只有 `onLoad` 会被等待/跟踪（返回 Promise 时启动遮罩最多等 3 秒）；`onAllPluginsLoaded` / `onConfigChange` / `onUnload` / `onUninstall` / `ctx.dispose` **同步调用、不等待 Promise**（例外：用户卸载清理路径会 await `onUninstall`，2s 总超时），关键清理必须在同步阶段完成。

## 4. ctx API

| 成员 | 说明 | 权限 |
|---|---|---|
| `ctx.slug` / `ctx.apiVersion` / `ctx.manifest` | 身份信息 | - |
| `ctx.logger` | debug/info/warn/error | - |
| `ctx.storage` | 插件命名空间键值 | - |
| `ctx.config` / `ctx.getConfig` / `ctx.setConfig` | 配置 | - |
| `ctx.saveConfig(next)` | 保存配置 | - |
| `ctx.assets.url(file)` | 插件包内只读资源 URL | - |
| `ctx.fs` | 插件数据目录读写 | `files` |
| `ctx.http.fetch` | HTTPS 公网请求 | `net.fetch` |
| `ctx.local.fetch` | 本机/局域网 HTTP(S) 请求（localhost、私网 IP、`.local`/`.lan` 等） | `local.net` |
| `ctx.secrets` | 插件命名空间密钥 | `secrets` |
| `ctx.fs.pickFile` | 用户选择单文件副本到 imports/（accept 必填数组） | `files` |
| `ctx.host.overlay` | 桌面悬浮窗：showText/update/hide/close（旧文本单实例）+ showPage 自定义 HTML handle（多 owner；每 owner 最多 4 个、全局最多 8 个，id 隔离并做 owner 校验，可与旧文本共存） | `helper.overlay` |
| `ctx.audio.openFFT` | 实时 FFT bins（helper 可选；多订阅共享采集；默认网易云进程树 loopback，失败回退系统输出；帧 `at/seq`、`onError/onClosed`、`getSnapshot`） | `audio.fft` |
| `ctx.audio.openStream` | PCM 流（Float32LE、mono/stereo、chunkMs 20–250、不重采样；插件自行 FFT/波形/节拍；与 openFFT 共享采集；含原始音频） | `audio.stream` |
| `ctx.process.spawn` / `kill` | 运行 manifest.binaries 声明的包内程序 | `process.spawn` |
| `ctx.market.addSource` 等 | 插件源管理（id 由宿主生成） | `market.sources` |
| `ctx.pages` | 页面状态/region/返回/挂载（黑胶+主页面 Stable；回退页 Experimental） | - |
| `ctx.theme` | 主题样式托管与 owner 信号（仅 theme 槽位） | - |
| `ctx.layers` | 受控 UI 层级（约定/推荐，非强制） | - |
| `ctx.events` | 播放语义事件 on/once（约 250ms 原生 / 约 1Hz 回退） | - |
| `ctx.library` / `ctx.libraries` | 库导出与依赖方 require/get | - |
| `ctx.hasPermission` | 权限判定（`Promise<boolean>`） | - |
| `ctx.ncm` / `ctx.services` | v1 兼容能力（与 `betterncm.*` 同一对象）；`ctx.ncm` 播放读取/控制/seek 为 Stable 契约，旧 v1 方法不承诺 | 视调用而定 |
| v1 兼容全局（`betterncm.*` / `betterncm_native.*` / `betterncmFetch` / `dom` / `require`） | v2 走兼容桥守卫：安全能力直接用，高风险拦截/提醒 | 见 [v2-compat-guard.md](v2-compat-guard.md)；不经过托管权限检查 |

权限说明：v2 未声明的托管能力（`ctx.fs` / `ctx.http.fetch` / `ctx.secrets` / `ctx.host.overlay` 等）会在 host 侧被拒绝。v2 兼容桥对高风险 v1 能力做了词法守卫：`app.exec`、`app.openFileDialog`、任意路径 `fs`、原始 `host.*`、`plugin.*`、`betterncmFetch`、`native.fs` 会被拦截；`ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用会给插件开发者控制台提醒。**但守卫不是安全沙箱**：直接访问 `window.betterncm` / `window.__EXTRANCM_CONFIG__` / DOM 仍可绕过；v1 插件不受此守卫影响。安全边界是只安装可信插件；v2 保留必要的放权，但不再允许“改个 manifest 就继承 v1 高风险能力”。完整稳定性分级与 1.x 承诺见 [stability.md](./stability.md)。

## 5. 配置

> v2 不使用旧版 `onConfig` 配置页：调用会被忽略并向开发者控制台提醒；管理器也不会显示旧配置入口。请使用 `config.schema` 或 `config.page`。v1 插件保留旧配置页。

### schema 配置

~~~json
"config": {
  "schema": {
    "type": "object",
    "properties": {
      "enabled": { "type": "boolean", "title": "启用", "default": true },
      "message": { "type": "string", "title": "消息", "default": "Hello" }
    }
  }
}
~~~

管理器自动生成表单；`ctx.getConfig(key, default)` 读取，`onConfigChange` 热更新。

`secret: true` / `format: "password"` 字段由管理器写入 host secrets（`plugin.<slug>.<name>`），不会进入 `ctx.config`；插件需声明 `secrets` 权限并用 `ctx.secrets.get(name)` 读取，表单留空保持原值（详见 [config.md](./config.md) §2.1）。

### config.page

复杂 UI 使用 `config.page`，页面在 sandbox iframe 中加载；协议与 CSP 见 [config.md](./config.md)。同时声明 `config.schema` 与 `config.page` 时管理器优先渲染 schema，建议二选一。

~~~json
"config": { "page": "settings.html" }
~~~

页面必须发送：

~~~js
window.parent.postMessage({ type: 'extrancm:ready' }, '*');
~~~

并处理 `extrancm:init` / 发送 `extrancm:save` / `extrancm:notify`。

## 6. 主题、播放页和库

- 普通功能插件：不写 `slots`；
- 主题：`type: "theme"`, `slots: ["theme"]`；
- 播放页：`slots: ["player"]`，语义是**播放页接管**，不是常驻小卡片；推荐通过 `ctx.pages.current()` / `onChange` 判断播放页，插槽 `ctx.pages.mount(node, { slot:'player-content' })` 只负责插入/隔离/清理（布局与 chrome 由插件自管）；0.14 旧插槽选项不兼容；
- 组合：`slots: ["theme", "player"]`；
- 库：`type: "library"`, `userVisible: false`, `slots: []`；仍需入口（`injects.Main` 或 `entry.main`）和 `library.apiVersion`。

槽位是独占的：同时启用同槽位插件时，最近安装的会停用旧的；安装前市场会展示冲突计划。

主题/播放页的组合兼容性由插件自己负责；ExtraNCM 只保证槽位互斥。

## 6.1 播放事件

v2 插件用 `ctx.events` 接收语义事件，不要自己轮询；支持 `on` 与 `once`（未知事件/非函数抛错）：

~~~js
ctx.events.on('song-changed', function (song) {});
ctx.events.on('playback-state', function (state) {});
ctx.events.on('progress', function (p) {});
~~~

返回 unsubscribe；插件卸载/禁用时会自动清理。`progress` 播放中由原生 `playprogress` 驱动并约 250ms 节流，回退轮询约 1Hz；不是逐帧事件。

## 6.2 库插件导出

v2 库插件在 manifest 声明 `library.apiVersion` 与入口，加载时调用 `ctx.library.export(api)`（只能导出一次）；依赖方在 `requirements` 中声明后通过 `await ctx.libraries.require('slug', { apiVersion: '1' })` 获取（最长等 10 秒）。`ctx.libraries.get` 在依赖未声明/库未加载时抛错，已加载未导出返回 `undefined`。v1 库仍只能使用全局变量。

## 6.3 界面层级

浮层推荐不要直接写全屏 `z-index`，用 `ctx.layers.mount('overlay', el)` / `'modal'` / `'toast'`。每个层级是独立 stacking context，挂载到层根内的元素不会越过本层；但这是**约定/推荐，不是强制，也不是沙箱**（框架不阻止直接操作 DOM/body）。未知层级名会抛错。

## 6.4 声明不兼容插件

如果确认与某些插件功能冲突，可在 manifest 写 `incompatibleWith: ["slug"]`。管理器安装时会提示；它只是提示，不会强制禁用。

兼容上游 BetterNCM 旧字段 `incompatible: ["slug"]`：ExtraNCM 会把它当作 `incompatibleWith` 的别名读取（两处合并去重）；新插件仍推荐写 `incompatibleWith`。

## 7. 打包

在 ExtraNCM 仓库中：

~~~bash
npm run pack:plugin -- plugins_src/my-plugin
npm run pack:plugin -- plugins_src/my-plugin --out build/plugins/my-plugin-0.1.0.plugin
~~~

使用独立脚手架包时（create-extrancm-plugin 1.0.1+）：

~~~bash
npx --yes --package=create-extrancm-plugin@1.0.1 extrancm-pack plugins_src/my-plugin --out build/plugins/my-plugin-0.1.0.plugin
~~~

仓库内 `npm run pack:plugin` 会运行完整 `validateV2Manifest`；独立 npm 包的 `extrancm-pack` 只做基础校验（manifest_version/slug/严格 semver/api_version/入口存在），权限白名单、config、engines、binaries、hijacks、library 等完整校验由安装/加载时的 host 执行。输出 `.plugin` 是 ZIP，根目录必须有 `manifest.json`。


## 8.1 开发目录机制

开发期可以把未打包的插件目录放在：

~~~text
%LOCALAPPDATA%\ExtraNCM\plugins_dev\<slug>\
  manifest.json
  main.js
~~~

机制：

- host 递归监听 `plugins_dev/`，打包插件目录 `plugins/` 与开发目录同时参与扫描；
- 文件变化经过约 700ms 防抖后自动重载客户端页面；
- 开发目录中的 manifest 同样要符合 v1/v2 校验；`manifest_version` 只接受 1 或 2（缺失/其它值会报错，不按 v1 处理）；
- 插件声明 `"noDevReload": true` 时，host 跳过该目录的自动重载；
- 开发目录插件没有管理器卸载入口，删除对应目录即可；
- 调试时建议使用独立 `LOCALAPPDATA`，避免污染日常插件数据；
- 发布前仍然要打包成 `.plugin`，开发目录不是发行形态。

## 8. 调试

1. 把目录放到数据目录的 `plugins_dev/`；host 会监听变化并自动重载；
2. 管理器「插件」页看状态和加载错误；
3. 管理器「诊断」页看注入/hijack/事件循环；
4. 客户端 DevTools：管理器诊断页「打开客户端 DevTools」；
5. 开发插件可以声明 `"noDevReload": true` 自己控制重载。

## 9. 安全与边界

- 不修改客户端安装目录、DLL、更新器；
- 不 taskkill 客户端、不自建快捷方式；
- 客户端启动参数用 `client.launch`（白名单 `--force-device-scale-factor`；详情页展示冲突提示，启动时先声明者胜并写日志）；
- 需要运行包内程序时用 `process.spawn` + `manifest.binaries`（宿主代启、校验 sha256/平台、负责生命周期）；v2 不提供任意命令执行（`ctx.process.exec` 未实现）；
- 插件数据只写 `plugin-data/<slug>/`；
- v2 插件应使用 `ctx.storage` / `ctx.config` / `ctx.fs` / `ctx.secrets`，不要用客户端 `localStorage` 做持久化；
- 不把密钥写入 localStorage/插件包；
- 插件是可执行可信代码，权限不是安全沙箱；
- 原生 DLL 插件（`native_plugin`）不受支持；helper 是可选伴生进程（缺失时应降级），不是通用系统代理；完整限制见 [helper.md](../framework/helper.md)。

## 10. 发布

插件仓库通常需要：

- v2 manifest；
- 构建后的 `.plugin`；
- 预览图（可选）；
- README / 许可；
- 索引字段：`slug`, `name`, `version`, `type`, `ncm3-compatible`, `manifest_version`, `slots`。

市场会显示 v2 徽章、权限声明、依赖和槽位冲突。
