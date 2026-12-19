# 插件生命周期与热启用/禁用

## 1. 行为

- 管理器切换启用/禁用后，页面运行时**每 4 秒**轮询 `/api/plugins` 并对比差异；
- 禁用的插件会被卸载（调用 `onUnload` 清理 + 资源追踪清理），无需重载页面；
- 重新启用的插件会动态加载并调用 `onAllPluginsLoaded`；
- 安全模式开启时，所有插件被卸载；关闭后自动加载；
- 首次启动仍按顺序加载（保证 `mainPlugin` 时序）。

## 2. 生命周期钩子与异步语义

```js
plugin.onLoad(async function (ctx) {
  // 唯一会被框架等待/跟踪的钩子：返回 Promise 时启动遮罩最多等 3 秒
});

plugin.onAllPluginsLoaded(function (ctx) {
  // 初始加载/热加载批次完成后调用；回调收到 ctx；Promise 不被等待，拒绝仅捕获
});

plugin.onUnload(function (ctx) {
  // 清理插件自己创建的复杂资源（React 组件、WebSocket、自定义全局等）
  // 不等待 Promise，关键清理请同步完成
});
```

- `onLoad`：唯一被等待/跟踪的生命周期钩子（Promise 最多等待 3 秒，异步错误记为插件错误）；
- `onAllPluginsLoaded`：各插件入口执行并注册 `onLoad` 后调用（首次加载完成与热加载批次完成后），回调参数为 `ctx`；不等待异步 `onLoad` Promise settle；其自身返回的 Promise 不被等待，仅捕获拒绝；
- `onConfigChange(ctx, next)`、`onUnload(ctx)`、`onDisable(ctx)`、`ctx.dispose(fn)`：同步调用，**不等待 Promise**；关键清理/切换必须在同步阶段完成，异步善后自行处理错误与竞态；
- `onUninstall(ctx)`：平时调用语义同上；**例外**是 ExtraNCM / Open Orpheus 的「用户卸载插件」清理路径会逐项 `await` 其返回的 Promise（官方 `src/host/uninstall-page.mjs`；OO adapter 同），整段页面清理 2 秒超时。请仍把关键清理写在同步阶段，不要依赖异步清理一定完成；
- 完整稳定性分级见 [stability.md](./stability.md)。

`onDisable` 是 `onUnload` 的别名。旧插件不实现也能被基础清理覆盖。

## 3. 自动清理范围（cleanup tracker）

- 插件加载期间创建的 `setTimeout` / `setInterval`；
- 加载期间注册的 DOM 事件监听器（EventTarget）；
- 加载期间通过 `legacyNativeCmder.appendRegisterCall` 注册的原生事件订阅；
- 加载期间出现在 `document.head` 下的新节点（style/link 等）；
- 以上资源在禁用/卸载时统一清理。

## 4. 限制（必要时回退到重载页面）

- 异步回调里之后创建的定时器/监听器不在追踪范围（插件应使用 `onUnload` 手动清理）；
- `document.body` 内由 React 渲染的组件、第三方库全局状态、webpack 模块改写无法自动回滚；
- 主题类插件如果直接改了 CSS 变量/React 树，建议“禁用后重载页面”保证干净；
- 管理器保留「重载客户端页面」按钮作为兜底。

## 5. 真机验证（3.1.41.205564）

- 关闭安全模式 → watcher 自动加载 3 个插件（bootId 不变，无页面重载）；
- 禁用 LibEAPIRequest → 7 秒内 loadedPlugins 变为 2；
- 重新启用 → 7 秒内恢复 3；
- 全过程 bootId 未变化，确认没有整页重载。

## 加载顺序（2026-12-08 实现）

- `requirements` 与 `loadAfter` 等价：当前插件排在这些 slug 之后；
- `loadBefore`：当前插件排在这些 slug 之前；
- 稳定拓扑排序：无依赖的保持扫描顺序；缺失依赖忽略；成环时保持原顺序并记录警告；
- 初始加载与运行时热加载（watcher）都经过同一排序；
- 每个新加载插件会在批次完成后触发自身的 onAllPluginsLoaded。

## 卸载清理

管理器卸载插件时默认清理：

- 插件文件（或按开发者设置备份到 `_uninstalled`）；
- `config.json` 中的 `plugin.<slug>`；
- 插件权限、密钥、禁用状态；
- `plugin-data/<slug>/`；
- 框架缓存的插件配置（v2 使用 `ctx.storage` / `config.*`，不要依赖客户端 localStorage）；
- 调用 `plugin.onUninstall(ctx)`，让插件清理自己创建的外部资源；v2 的 `ctx.storage` 会随插件配置清理，不需要自行维护客户端 localStorage。

如果用户在卸载确认框勾选「保留配置和插件数据」，则只移除插件文件，配置、密钥、权限、`plugin-data` 和插件自定义数据都保留，方便重装恢复。

注意：v1 插件如果直接写任意外部文件，框架无法自动追踪；这类数据只能由插件自行清理或声明。

## 卸载残留

管理器在安装前记录 localStorage key 基线，卸载时提示“安装后新增且仍存在”的 key，用户确认后清理。该检测只覆盖 v1 自定义 localStorage；v2 插件的 `ctx.storage`（`storage.betterncm.<slug>`）和 `ctx.config` 由框架默认清理，`ctx.fs` 由 plugin-data 清理；`ctx.secrets` 由 host 清理。差异检测只作为兜底，不保证 key 归属；多插件场景可能误判，管理器会要求用户确认，不自动清理。
