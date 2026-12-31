# v1 → v2 迁移指南

> 先看结论：**只用安全/通用 v1 能力（`ncm` 播放/歌词/控制、`services`、`utils`、`app` 只读信息、`dom` 等）的插件，通常只需要改 manifest**；使用高风险 v1 能力（`app.exec`、任意路径 `fs`、原始 `host.*`、`plugin.*`、`betterncmFetch`、`native.fs`、`app.openFileDialog`）的插件，需要迁移到 `ctx.*` 等价能力，或继续使用 `manifest_version: 1`。
> 稳定性与 1.x 兼容承诺见 [stability.md](./stability.md)；完整规则见 [spec-v2.md](./spec-v2.md)、[v2-compat-guard.md](./v2-compat-guard.md)、[permissions.md](./permissions.md)、[config.md](./config.md)。

## 1. manifest

~~~diff
- "manifest_version": 1,
+ "manifest_version": 2,
+ "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "...",
- "injects": { "Main": [{ "file": "main.js" }] }
+ "injects": { "Main": [{ "file": "main.js" }] },
+ "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
~~~

- 1.0 起新插件建议 `engines.extrancm: ">=1.0.0"`（不要写 0.x 版本）；`api_version: "2.0"` 声明 v2 API；
- 只需要配置时再加 `config.schema` / `config.page`；不需要配置无需写 `config`；
- 需要主题/播放页独占时声明 `slots`；声明 `type: "library"` 时补 `library.apiVersion` 与入口；
- 声明 `permissions`（只写实际用到的托管能力；`storage` 是基线能力不用写）。

## 2. 运行时

旧写法仍然可用：

~~~js
plugin.onLoad(function () {
  // 原逻辑
});
~~~

如果想用 v2 能力，把回调参数接上：

~~~js
plugin.onLoad(function (ctx) {
  ctx.logger.info('hello');
  ctx.storage.set('x', 1);
  ctx.dispose(function () {
    // 清理
  });
});
~~~

- 回调会收到 `ctx`；`onAllPluginsLoaded` 回调也收到 `ctx`；
- **只有 `onLoad` 被等待/跟踪**；`onUnload` / `onUninstall` / `onConfigChange` 同步调用、不等待 Promise（用户卸载清理路径例外，会 await `onUninstall`，2s 总超时），关键清理必须在同步阶段完成；
- 安全/通用 v1 能力（`betterncm.ncm`、`services`、`utils`、`app` 只读信息、`dom`、`h`/`f`）可直接继续使用，不需要包的换层；`ctx.ncm` / `ctx.services` 与它们是同一对象。

## 3. 配置

配置是**可选**的：不需要配置的插件可以继续不写 `config`，管理器不会显示配置入口，这一点与 v1 一致。

需要配置时，v2 **不再支持旧版 `onConfig` 配置页**：调用会被运行时忽略并向开发者控制台提醒，旧版配置页渲染器也拒绝 v2；请改用 `config.schema` 或 `config.page`（若声明 `config`，必须提供其一；同时声明时优先 schema）。

把配置改成 schema：

~~~json
"config": {
  "schema": {
    "type": "object",
    "properties": {
      "enabled": { "type": "boolean", "title": "启用", "default": true }
    }
  }
}
~~~

复杂 UI 使用 `config.page`（管理器 iframe 隔离 + postMessage init/ready/save/notify；CSP 与协议见 [config.md](./config.md)）。保存后通过 `onConfigChange(ctx, next)` 热更新（约 150ms；回退 1.5s）。

## 4. 旧能力

v2 不提供正式 API：

- 任意路径 `fs`；
- 未经权限的 `app.exec` / 任意命令执行（`ctx.process.exec` 未实现）；
- native DLL 插件；
- 通用 `mountFile/mountDir`。

这些能力只保留在 v1 兼容语义里。**v2 兼容桥守卫**会对 v2 词法参数中的高风险 v1 能力直接拦截（`app.exec`、`app.openFileDialog`、`betterncm.fs.*`、`betterncm.host.*`、`betterncm.plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`），对 `ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用给插件开发者控制台提醒；因此不能只改 `manifest_version` 就继续跑旧写法。安全/通用的 v1 能力（`ncm` 播放、`services`、`utils`、`app` 只读信息、`dom`）仍可直接使用。

替代写法：

| v1 能力 | v2 写法 |
|---|---|
| `app.exec` | `ctx.process.spawn` + `manifest.binaries`（仅声明过的包内二进制；或保持 v1） |
| 任意路径 `fs` | `ctx.fs`（`plugin-data/<slug>/`）、`ctx.fs.pickFile`、`ctx.assets.url` |
| `app.openFileDialog` | `ctx.fs.pickFile`（`accept` 必填数组；返回 imports 副本路径） |
| `betterncm.host.net.fetch` | `ctx.http.fetch`（需 `net.fetch`） |
| 本机/局域网服务（v1 无托管通道） | `ctx.local.fetch`（需 `local.net`；仅 v2；可用 HTTP） |
| `betterncm.host.secrets.*` | `ctx.secrets`（需 `secrets`） |
| `betterncm.host.overlay.*` | `ctx.host.overlay`（showText/update/hide/close + showPage/handle；需 `helper.overlay`；page 多 owner（每 owner 最多 4 个、全局最多 8 个）与旧文本单实例） |
| `betterncm.plugin.get/getAll` | `ctx.library` / `ctx.libraries` 与 `ctx.events` |
| 旧版 `onConfig` | `config.schema` 或 `config.page` |

完整规则与替代写法见 [v2-compat-guard.md](./v2-compat-guard.md)。守卫**不是沙箱**：直接访问 `window.betterncm` 等原始全局仍可绕过（由来源审查/静态检查兜底）；v1 插件完全不经过守卫。需要 v1 任意能力（`app.exec`、任意路径 `fs` 等）的插件，应继续使用 `manifest_version: 1` 并标注高风险；不要伪装成 v2。

## 5. 检查清单

- [ ] `manifest_version` 改为 2，补 `api_version: "2.0"` 与 `engines`（`extrancm: ">=1.0.0"`）
- [ ] 确认 slug 稳定、入口在包内
- [ ] 需要配置时改用 `config.schema` 或 `config.page`（不需要则不用写 `config`）
- [ ] 需要清理的资源改用 `ctx.dispose`；关键清理同步完成（`onUnload` / `onUninstall` 不等待 Promise；用户卸载路径是 2s 内的例外 await）
- [ ] 不再依赖旧版配置页
- [ ] 不依赖被拦截的 v1 能力（`app.exec`、任意路径 `fs`、原始 `host.*`、`betterncmFetch`、`app.openFileDialog` 等）；需要这些能力时改用 `ctx.*` 或保持 v1 manifest
- [ ] 主题/播放页声明 `slots`；需要独占能力时使用 v2 正式 API（`ctx.pages` / `ctx.theme` / `ctx.layers` / `ctx.events`）
- [ ] 声明最小 `permissions`；`storage` 不用声明
- [ ] 旧 v1 方法（`ctx.ncm.dispatch/call`、探测、`lyrics.*` 等）不纳入 1.x 承诺，尽量迁移或做能力检测
- [ ] 0.x 时期的 v2 插件升级到 1.0 前按 [stability.md](./stability.md) §17 重测（旧 `player-content` 选项不兼容）
