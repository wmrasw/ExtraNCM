# BetterNCM v1 插件兼容规范

> 适用范围：存量 BetterNCM / BetterNCM v3 插件（**`manifest_version: 1`**）。
> 新插件请使用 [spec-v2.md](./spec-v2.md)；v1 插件是**信任模式**，没有 v2 的严格校验、权限票据和槽位声明。
> 扫描器**只接受 `manifest_version` 1 或 2**：缺失 `manifest_version` 或使用其它值会报“不支持的 manifest_version”，**不会按 v1 处理**；`manifest_version: 2` 走 v2 规范与严格校验。
> 本文只描述 v1 兼容层；早期 v2 草案和历史规格已移至 [archive](../archive/)。稳定性与 1.x 承诺见 [stability.md](./stability.md)。

## 1. 包结构

插件包解压后至少包含：

~~~text
<plugin>/
  manifest.json
  main.js
~~~

- `main.js` 默认由 `injects.Main` 指向；支持多个页面入口；
- 静态资源随包携带，路径相对插件目录；
- 包大小和解压上限由 host 校验（压缩 64MB、单文件 64MB、解压总计 256MB、条目 4096）；
- `manifest_version` 必须为 `1`；缺失或其它值会被扫描器判为不支持，不会加载。

## 2. manifest 字段

### 2.1 必填

| 字段 | 说明 |
|---|---|
| `name` | 展示名称 |
| `slug` | 唯一标识；安装后不可改。v1 缺省时由 name 生成（仅 v1 兼容；v2 必填且严格校验） |
| `version` | 版本号（v1 缺省时归一化为 0.0.0） |
| `manifest_version` | v1 为 `1` |
| `injects` | 入口映射，至少包含 `Main` |
| `injects.Main[].file` | JS 入口文件（相对包内路径） |

### 2.2 常用可选字段

| 字段 | 说明 |
|---|---|
| `author` / `author_link` | 作者与链接 |
| `description` | 简介 |
| `preview` | 市场预览图 |
| `type` | `extension` / `theme` / `dependency`（v1 没有 player 槽位声明；`type: "theme"` 会兼容映射为 `slots: ["theme"]` 参与主题互斥） |
| `requirements` | 依赖插件 slug，安装时检查 |
| `loadAfter` / `loadBefore` | 加载顺序 |
| `hijacks` | 页面脚本替换规则（v2 需 `client.hijack` 权限；v1 不受此约束，权限仅提示） |
| `startup_script` | 启动脚本注入 |
| `noDevReload` | 关闭开发目录防抖重载 |
| `require_restart` | 安装/升级后提示重启客户端 |
| `config` | v1 配置页声明（旧版 `onConfig`） |
| `incompatibleWith` | 已知冲突插件 slug（提示性，最多 16 项）；兼容上游旧字段 `incompatible`（合并去重） |

`native_plugin` 依赖**不支持**：市场会阻断，插件不会被启用。

## 3. 生命周期

`main.js` 通过入口参数 `plugin` 注册回调（也支持 `plugin.ctx` 访问当前上下文）：

~~~js
plugin.onLoad(function () {
  // 插件加载
});

plugin.onConfig(function () {
  // 旧版配置页返回 DOM，管理器在客户端内渲染
});

plugin.onAllPluginsLoaded(function () {
  // 所有插件加载完成
});

plugin.onUnload(function () {
  // 可选：清理定时器、监听器、DOM
});
~~~

- v1 入口实际会收到内部上下文参数，但 **v1 契约不保证 v2 的 `ctx.*` 能力**（`ctx.pages` / `ctx.theme` / `ctx.events` / `ctx.layers` / 兼容桥守卫等均为 v2 语义）；请按 v1 API 编写，不要依赖 v2 专属接口；
- ExtraNCM 的 v1 入口只保证入口参数 `plugin` 可用，不提供 `window.plugin`；`ncm.call` 是同步透传 `channel.call`，不是 Promise 包装。Leafmy BetterNCM-v3 分支的 fork-only 约定见 [notes](../compatibility/notes.md)。
- `plugin.onDisable` 是 `plugin.onUnload` 的别名；框架会对加载期间创建的定时器、DOM 监听器、`legacyNativeCmder` 订阅与 `document.head` 新节点做基础清理，但不保证覆盖异步创建的资源——v1 插件要**自行清理**定时器、监听器和 DOM；
- 热启用/禁用会卸载/重新加载页面入口；批量安装/禁用可能导致页面重载，属于兼容层已知行为；
- `require_restart` 插件安装后不会自动页面重载，由用户重启客户端。

## 4. 配置页

v1 使用 `config` 字段的旧版配置页协议：

- `plugin.onConfig` 返回一个 DOM 容器；
- 管理器在客户端内以兼容弹层渲染（管理器只显示“该插件使用旧版应用内设置页”并提供打开按钮）；
- 没有 schema 表单、没有 iframe 沙箱；
- v2 新插件应改用 [config.schema / config.page](./config.md)；v2 会忽略 `onConfig` 并给开发者提醒，渲染器也会拒绝 v2。

## 5. API

v1 兼容 API 包括：

- `betterncm.ncm`（含 v1 播放/歌词/路由/原生调用等）、`betterncm.services`、`betterncm.utils`、`betterncm.host.*`、`betterncm.fs`、`betterncm.app`、`betterncm.plugin`；
- `betterncm_native.*`、`betterncmFetch`、`dom` / `h` / `f`、`BETTERNCM_*` 全局；
- 原生 `legacyNativeCmder` / `channel.call` 等内部通道。

逐项实现状态、降级与不支持项见 [api-coverage.md](./api-coverage.md)。v1 API 的行为按“尽量兼容 BetterNCM”处理，但不承诺与上游每个版本完全一致；内部探测/原生命令/lyrics 等依赖客户端内部结构的能力不承诺跨客户端版本（见 [stability.md](./stability.md) §11）。v1 插件**不经过** v2 兼容桥守卫。

## 6. 信任模型与限制

- v1 插件和客户端页面同上下文运行，**没有沙箱**；文件、网络、原生调用、`app.exec` 等能力不做 v2 权限票据/托管检查；
- v1 插件与 v2 权限模型无关：`permissions` 仅提示，不限制调用；`hijacks` 不需要 `client.hijack`；请勿用 v1 去承载不可信代码；
- 不要在 v1 插件中假设 v2 `slots` / `ctx` / 权限 API 存在；
- 主题：v1 `type: "theme"` 会被 host 映射为 `slots: ["theme"]`，参与主题独占；播放页接管没有显式槽位声明，框架无法自动判断互斥，开发时应避免同时安装多个同类接管插件；
- v1 是信任模式：不得为了修某个 v1 插件静默改核心语义；兼容问题优先数据化适配并记录到兼容矩阵；
- v1 兼容层在 1.x 继续保留，但 v1 内部探测/原生命令/客户端 DOM 耦合能力不承诺跨客户端版本；v1 行为不纳入 v2 稳定分级。

## 7. 迁移到 v2

新插件建议直接从 v2 开始。已有 v1 插件迁移时：

1. 添加 `manifest_version: 2`、`api_version: "2.0"`、`engines`（新插件 `extrancm: ">=1.0.0"`、`ncm: ">=3.1.41"`、`api: ">=2.0"`）；
2. 回调改为 `plugin.onLoad(function (ctx) { ... })`（旧的回调名 `plugin.onLoad / onConfigChange / onUnload` 等仍可用，但参数变为 `ctx`）；
3. 只用安全/通用 v1 能力（`ncm` 播放/歌词/控制、`services`、`utils`、`app` 只读信息、`dom` 等）通常只需改 manifest；
4. 使用高风险 v1 能力（`app.exec` / 任意路径 `fs` / 原始 `host.*` / `plugin.*` / `betterncmFetch` / `native.fs` / `openFileDialog`）需迁移到 `ctx.*` 等价能力，或继续使用 `manifest_version: 1`；
5. 声明最小 `permissions`；需要配置时改用 `config.schema` 或 `config.page`；
6. 主题/播放页插件声明 `slots`；用 `ctx.dispose` 清理定时器/监听器/DOM/流。

详见 [migration-v1-v2.md](./migration-v1-v2.md)、[spec-v2.md](./spec-v2.md) 与 [v2-compat-guard.md](./v2-compat-guard.md)。
