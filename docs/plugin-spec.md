# ExtraNCM 插件规范

> 状态：v1（BetterNCM 兼容）已实现；v2（新规范）本文件为规范草案，扫描/校验已支持 manifest_version 2，运行时 API 正在补齐。
> 兼容目标：仅支持网易云音乐 3.x；2.x 专用插件不做适配，详见 [兼容性策略](compatibility-policy.md)。
> 目标：旧 .plugin 直接可用。
> **v2 正式规范见 [plugin-spec-v2.md](plugin-spec-v2.md)；本文 v2 部分为历史草案。**

## 0. 设计原则

1. **兼容优先**：BetterNCM 的 `.plugin` 包、`manifest_version: 1`、`betterncm.*` API 继续工作。
2. **信任透明**：插件是可信本地代码，不是安全沙箱；权限是“告知 + 授权”，不是隔离边界。
3. **确定性加载**：依赖/加载顺序可预测；失败可诊断，不拖垮整个客户端。
4. **管理面统一**：插件启停、配置、权限、市场、诊断都由管理器负责；插件不自带安装器。

## 1. 版本矩阵

| 规范 | manifest_version | 入口 | 状态 |
|---|---|---|---|
| v1 BetterNCM 兼容 | 1 | `injects.Main[].file` | 已实现 |
| v2 ExtraNCM 新规范 | 2 | `entry.main` | 扫描/校验已支持，运行时能力逐步补齐 |

同一框架可以同时加载 v1 与 v2 插件。

## 2. 包结构

```
my-plugin.plugin            # 实际是 ZIP
├─ manifest.json
├─ main.js                  # 主入口，推荐 ESM 或 IIFE
├─ startup.js               # 可选：页面启动前执行
├─ hijacks/                 # 可选：需要注入客户端 chunk 的脚本
├─ assets/                  # 图片/样式/本地化等静态资源
└─ locales/                 # 可选：zh-CN.json / en-US.json
```

约束：
- 路径必须是相对路径，禁止 `..` 越界；
- 入口文件必须存在，且扩展名为 `.js` / `.mjs`；
- 单包默认上限 64 MB；资源建议压缩。

## 3. manifest v2

### 3.1 必填字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `manifest_version` | number | 固定 `2` |
| `slug` | string | 唯一标识，`^[a-z0-9][a-z0-9._-]{1,63}$`；市场/配置/数据都以它为主键 |
| `name` | string | 展示名 |
| `version` | string | 严格 semver，例如 `1.2.0` |
| `author` | string / object | `{ name, link? }` |
| `description` | string | 一句话描述 |
| `entry.main` | string | 主入口相对路径 |

### 3.2 可选字段

```json
{
  "manifest_version": 2,
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "1.2.0",
  "author": { "name": "you", "link": "https://example.com" },
  "description": "一句话说明",
  "type": "extension",
  "entry": { "main": "main.js", "startup": "startup.js" },
  "engines": { "ncm": ">=3.1.0", "extrancm": ">=0.1.0" },
  "targets": ["main", "subApp"],
  "permissions": ["storage", "net.fetch"],
  "requirements": [],
  "config": { "schema": { "type": "object", "properties": {} } },
  "hijacks": { "rules": [] }
}
```

字段说明：
- `type`：`extension`（默认）/ `theme` / `library` / `dependency`；
- `targets`：在哪些页面加载，默认 `["main"]`；桌面歌词等二级页面使用 `subApp`；
- `permissions`：见第 6 节；
- `requirements`：硬依赖 slug 数组，加载器做稳定拓扑排序；市场安装会在当前源内递归安装；被依赖的插件不允许直接卸载；
- `config.schema`：简单配置表单；`config.page`：复杂配置页（二选一，见第 5 节）；
- `hijacks`：需要改写客户端脚本时使用，格式与 v1 兼容。

### 3.3 加载顺序

`requirements` + v1 的 `loadAfter` / `loadBefore` 一起参与稳定拓扑排序；出现环时按声明顺序回退并记录诊断，不阻塞启动。

## 4. 生命周期与上下文

### 4.1 v2 生命周期

```js
export default {
  onLoad(ctx) {},          // 必需：注册 UI/事件
  onAllPluginsLoaded(ctx) {},
  onEnable(ctx) {},
  onDisable(ctx) {},
  onConfigChange(ctx, next, prev) {},
  onUnload(ctx) {}         // 页面卸载/插件禁用时清理
};
```

### 4.2 上下文对象

| 成员 | 说明 |
|---|---|
| `ctx.slug` / `ctx.manifest` | 插件身份与规范化清单 |
| `ctx.config` | 当前配置快照；写入用 `ctx.saveConfig(next)` |
| `ctx.logger` | `debug/info/warn/error`，带 slug 前缀 |
| `ctx.storage` | 按插件隔离的键值存储 |
| `ctx.http` | 经 host 代理的 HTTPS 请求（需 `net.fetch` 权限） |
| `ctx.fs` | 插件数据目录内的文件操作 |
| `ctx.assets` | 只读资源 URL（`ctx.assets.url('a.png')`） |
| `ctx.ncm` | 播放/客户端/原生能力（能力受限，见第 6 节） |
| `ctx.services` | 托盘/通知/全局热键等伴生能力 |
| `ctx.events` | 插件事件总线与生命周期事件 |

兼容层仍提供 `window.betterncm`、`window.loadedPlugins`、`plugin.onLoad(cb)` 等 v1 入口；v2 插件应优先使用 `ctx`。

## 4.3 安装/卸载/启用/禁用与重载

- 安装、卸载、启用、禁用、权限变更后，框架会**自动重载客户端页面一次**，保证干净状态；
- 原因：startup_script / hijack 只在页面启动时应用，插件的 DOM、全局监听、定时器、主题副作用无法可靠热撤销；
- 管理器里的市场安装/插件开关因此会有一次短暂页面刷新，属于预期行为；
- 开发插件目录（`plugins_dev`）仍支持热加载，便于调试。

## 5. 配置

### 5.1 schema 模式（推荐简单配置）

`config.schema` 支持 JSON Schema 子集：
- `type`: `object` / `string` / `number` / `boolean`
- `enum` → 下拉框
- `title` / `description` → 表单标签
- `default` → 默认值
- `group` / `section` → 管理器表单分组标题
- `secret: true` / `format: "password"` → 密钥字段，保存到 host secrets
- `format: "color"` / `"path"` 预留

管理器自动生成表单并保存到 `plugin.<slug>` 配置命名空间。

### 5.2 page 模式（复杂设置页）

```json
"config": { "page": "settings.html" }
```

- 页面从插件包内 `settings.html` 加载，在管理器 WebView2 的**独立 iframe** 中渲染；
- 页面不能直接访问 host token/任意 DOM，只能通过 `postMessage` 与管理器通信；
- 协议：
  - 父 → 子：`{ type: "extrancm:init", payload: { plugin, config, locale } }`
  - 子 → 父：`{ type: "extrancm:save", payload: { config } }`
  - 子 → 父：`{ type: "extrancm:close" }` / `{ type: "extrancm:notify", payload: { level, text } }`
- 页面样式自理；主题变量由管理器注入 CSS 变量（`--ncm-bg` 等）。

> page 模式是 v2 新能力，不替代 v1 的 `onConfig`；旧插件的配置页仍在客户端内显示。

## 6. 权限与信任模型

**插件是可执行本地代码，权限不是沙箱。** 权限声明用于管理器的透明展示与用户授权，超过约定范围的能力可能被拒绝。

| 权限 | 能力 |
|---|---|
| `storage` | 插件配置/键值存储（默认允许） |
| `net.fetch` | 经 host 代理访问 HTTPS 公网 |
| `files` | 插件数据目录读写 |
| `exec` | 启动外部进程（高风险，需用户明确授权） |
| `helper.overlay` | 伴生助手悬浮窗 |
| `ncm.native` | 调用客户端原生能力（高风险） |

约束：
- 网络仅允许 HTTPS；host 做 URL/响应大小/超时校验；
- v1 兼容模式为对齐 BetterNCM，`fs` 可访问任意用户路径（可信插件，非沙箱）；v2 计划收窄到插件数据目录 + `files` 授权；
- `exec` 必须单独授权，管理器显示命令执行记录（后续）；
- 插件不得读取其他插件数据，除非显式依赖且用户授权。

## 7. 资源与多页面

- 插件包内静态资源通过只读资源 URL 暴露（管理器/客户端均可 fetch）；
- `targets` 控制注入页面，默认只注入主窗口；
- 二级窗口（桌面歌词 `subApp`）加载同一套 runtime，插件需自行判断 `ctx.target`，避免重复初始化全局 UI。

## 8. 版本与发布

- `version` 严格 semver；
- `engines` 声明客户端/框架最低版本；
- 市场元数据与实际包分离：索引负责下载地址、sha256、大小、依赖、分类；
- 市场安装前校验：slug、版本、sha256、大小、入口存在、权限列表；
- 更新可回滚，旧版本进入 `_replaced` 备份。

## 9. 校验规则（必须）

1. manifest 是合法 JSON，`manifest_version` 为 1 或 2；
2. v2 必须有 `slug` / `version` / `entry.main`；
3. slug 只允许安全字符；
4. 入口/启动脚本路径存在于包内；
5. 所有路径归一化后不得越出包根；
6. 包大小/解压后大小限制；
7. 权限必须在已知列表内；
8. 依赖必须能在索引中解析，禁止环。

## 10. 插件作者检查清单

- [ ] manifest 使用 v2（新插件）且 slug 唯一稳定；
- [ ] 只声明真正需要的权限；
- [ ] 所有全局 UI 带命名空间，避免污染客户端；
- [ ] `onUnload` / `onDisable` 清理定时器、事件、DOM；
- [ ] 配置有默认值，非法值回退；
- [ ] 不假设客户端版本，使用 `engines` 与能力检测；
- [ ] 多 target 下避免重复挂载全局 UI；
- [ ] 出错时写 `.logger.error`，方便诊断页定位。

## 11. 实现状态

| 能力 | v1 | v2 |
|---|---|---|
| 包扫描/校验 | ✅ | ✅（entry/permissions/config.page 字段） |
| 入口/启动脚本 | ✅ | ✅ |
| 加载顺序/依赖 | ✅ | ✅（复用） |
| 生命周期 | ✅ 兼容事件 | 🚧 onLoad/onAllPluginsLoaded 已通，onEnable/onDisable/onUnload 完善中 |
| 配置 schema 表单 | ✅ | ✅（复用） |
| config.page 沙箱 | ❌ | ✅ 管理器 iframe + CSP + init/save/notify |
| 权限展示 | ✅ | ✅（列表已展示；exec 细粒度授权待补） |
| 多 target | ✅ | ✅（main/subApp） |
| 诊断 | 🚧 基础 | 🚧 基础 |

## 12. 最小 v2 示例

```json
{
  "manifest_version": 2,
  "slug": "hello-plugin",
  "name": "Hello Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "最小示例",
  "entry": { "main": "main.js" },
  "permissions": ["storage"]
}
```

```js
// main.js
export default {
  onLoad(ctx) {
    ctx.logger.info('hello', ctx.slug, 'loaded');
  },
  onUnload(ctx) {
    ctx.logger.info('bye');
  }
};
```
