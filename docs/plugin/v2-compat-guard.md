# v2 的 v1 兼容桥守卫

> v2 是 v1 的扩展：安全/通用的 v1 能力仍可直接用；高风险、或已有 v2 托管替代的 v1 能力不能靠“把 manifest_version 改成 2”直接继承。
> 实现：`src/page/runtime/v2-compat-guard.js`；接入点：`src/page/runtime/plugins.js`。

## 为什么需要

v2 插件运行在同一页面上下文，天然能碰到 `betterncm.*`、`betterncm_native.*`、`betterncmFetch`、DOM 与宿主 token。如果什么都不拦，一个 v1 插件只要把 manifest 改成 `manifest_version: 2`，就能继续用 `app.exec`、任意路径 `fs`、原始 `host.*` 等能力，v2 的权限声明、文件隔离与清理约定就形同虚设。

同时，v2 不希望把所有 v1 能力重新包一层。因此守卫只作用在 **v2 插件通过词法作用域拿到的兼容入口**：

- v2 的 `betterncm` / `betterncm_native` / `betterncmFetch` 参数与 `require('betterncm')` 由守卫提供；
- v1 插件完全不走守卫，拿到原始全局对象，行为不变；
- 安全/通用能力直接放行；高风险能力拦截；中等风险能力放行但首次调用向插件开发者输出提醒。

## 拦截（block）：调用直接抛错

错误带 `code = 'EXTRANCM_V2_COMPAT_BLOCKED'` 与 `capability`，便于插件开发者定位；v1 原件不会被调用。

| v1 能力 | v2 替代 |
|---|---|
| `betterncm.app.exec` | `ctx.process.spawn` + manifest `binaries`（声明二进制 + sha256 + 宿主代启）；或保持 v1 manifest |
| `betterncm.app.openFileDialog` | `ctx.fs.pickFile`（系统选择框 + 复制到 plugin-data） |
| `betterncm.fs.*`（含 `mountFile/mountDir`） | `ctx.fs`（`plugin-data/<slug>`）、`ctx.fs.pickFile`、`ctx.assets.url` |
| `betterncm.host.*`（`net.fetch` / `rpc` / `secrets` / `overlay` / `helperStatus`） | `ctx.http.fetch`、`ctx.secrets`、`ctx.host.overlay` 等托管接口 |
| `betterncm.plugin.get / getAll` | `ctx.library` / `ctx.libraries` 与 `ctx.events`（不直接读别人的 ctx） |
| `betterncm_native.fs.*` | `ctx.fs` |
| `betterncmFetch` | `ctx.http.fetch`、`ctx.assets.url`、`ctx.fs`（原始 fetch 带 host token，会绕过托管检查） |

## 提醒（warn）：可用，但首次调用给插件开发者提示

提醒只打到**插件开发者控制台**（`ctx.logger.warn` → `console.warn`，带 `[v2-compat]` 前缀），**不进入管理器/用户界面**。同一插件同一能力只提醒一次，后续调用不再刷屏。

| v1 能力 | 提醒内容 / 建议 |
|---|---|
| `betterncm.app.readConfig` / `writeConfig` | 用 `ctx.config` / `ctx.storage` / `ctx.saveConfig`；旧全局配置键仅兼容 |
| `betterncm.app.restart` / `reloadPlugins` | 重启/整页重载建议由管理器或用户触发，插件谨慎调用 |
| `betterncm.app.takeBackgroundScreenshot` | 敏感能力，确认用户知情并自行清理 |
| `betterncm.ncm.dispatch` | 低层 store dispatch 不保证跨版本；优先 `ctx.ncm` / `ctx.events` |
| `betterncm.ncm.call` | 原始原生 `channel.call` 不受 v2 托管封装；确认必要性 |
| `betterncm.ncm.findApiFunction` / `searchApiFunction` / `findNativeFunction` / `searchForData` | 内部模块/数据探测不保证跨版本；优先正式 `ctx` API |
| `betterncm_native.app.restart` / `reloadIgnoreCache` | 同重启/重载提醒 |

## 放行：安全的 v1 能力照常直接用

- `betterncm.ncm` 的播放读取/控制/歌词（`getPlayingSong`、`getPlayingProgress`、`getPlaybackState`、`play/pause/togglePlay/next/prev/seek`、`lyrics` 等；`ctx.ncm` 仍是它的别名）；
- `betterncm.services`（托盘/通知/热键等；`ctx.services` 别名）；
- `betterncm.utils`、`betterncm.version`、`betterncm.reload`；
- `betterncm.app` 的信息/只读方法：`getDataPath`、`getNCMPath`、`getNCMWinPos`、`isLightTheme`、`getBetterNCMVersion`、`getSucceededHijacks`、`setRoundedCorner`（兼容占位）等；
- `dom`、`h` / `f`（React 就绪后）、DOM/CSS 本身；
- `require('betterncm')` 返回同一个守卫桥。

`ctx.ncm` / `ctx.services` 是原始对象的直接别名，不经过这层守卫；使用它们的低层方法（如 `ctx.ncm.dispatch`）仍由调用方负责，文档标为逃生口。

## 旧版配置页 `onConfig`

旧版应用内配置页（`plugin.onConfig` 返回 DOM）属于 v1 契约，不是 `betterncm.*` 全局能力，因此单独处理：

- **v1**：继续支持旧版应用内配置页，行为不变；
- **v2**：规范原本就禁用旧版 `onConfig`；现在运行时也强制拒绝：
  - v2 调用 `plugin.onConfig(fn)` 会被忽略（不会注册 hook），并在插件开发者控制台输出一次 `[v2-compat]` 提醒；
  - 管理器对 v2 上报 `hasConfigPage:false`，不提供旧配置入口；
  - 即使远端/原始 host 调用触发旧版 `config-page` 动作，配置页渲染器也会拒绝 v2 并显示“请使用 config.schema 或 config.page”。

v2 需要配置时使用 `config.schema`（自动表单）或 `config.page`（管理器 iframe 自定义页）。

## 不能硬禁的边界（必须知道）

守卫只覆盖 v2 词法参数；以下**仍可绕过**：

- `window.betterncm` / `window.betterncm_native` / `window.betterncmFetch`（原始全局未改写）；
- `window.__EXTRANCM_CONFIG__`（页面内 host token）、`legacyNativeCmder`、`channel.call`、`loadedPlugins`、`window.React` 等；
- 任何直接 `fetch`/XHR 到宿主地址的写法。

这不是 bug，而是“注入网易云、共享页面上下文”的架构事实：**守卫是 v2 契约的守门员，不是安全沙箱**。它让“简单改 manifest_version 就继承 v1 高风险能力”不再成立；刻意绕过 raw 全局的插件由来源审查、静态检查、安装确认与信任兜底。v1 插件完全保持原始行为。

## 开发者怎么迁移

```js
// v1 写法（v2 下被拦截）
await betterncm.fs.readFileText('C:/some/path');
await betterncm.app.exec('tool.exe --flag');
await betterncm.host.net.fetch('https://api.example.com');

// v2 写法
await ctx.fs.readFileText('data.json');                 // plugin-data/<slug>/
const picked = await ctx.fs.pickFile({ accept: ['image/*'] });
await ctx.process.spawn({ binary: 'tool', args: ['--flag'] }); // manifest binaries 声明 + 校验
await ctx.http.fetch('https://api.example.com', { responseType: 'json' }); // 声明 net.fetch
```

仍需要 v1 任意能力（`app.exec`、任意路径 fs 等）的插件，应继续使用 `manifest_version: 1` 并标注高风险；不要伪装成 v2。

## 相关

- [spec-v2.md](spec-v2.md) 5.7.3、[api-reference-v2.md](api-reference-v2.md) v1 兼容全局、[permissions.md](permissions.md) 限制与必要放权
- [boundary.md](../framework/boundary.md) 第 8 节
- [migration-v1-v2.md](migration-v1-v2.md)
