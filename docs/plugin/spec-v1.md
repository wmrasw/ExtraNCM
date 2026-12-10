# BetterNCM v1 插件兼容规范

> 适用范围：存量 BetterNCM / BetterNCM v3 插件（`manifest_version` 缺失或为 1）。
> 新插件请使用 [v2 规范](spec-v2.md)；v1 插件是**信任模式**，没有 v2 的严格校验、权限票据和槽位声明。
> 本文只描述 v1 兼容层；早期 v2 草案和历史规格已移至 [archive](../archive/)。

## 1. 包结构

插件包解压后至少包含：

```text
<plugin>/
  manifest.json
  main.js
```

- `main.js` 默认由 `injects.Main` 指向；支持多个页面入口；
- 静态资源随包携带，路径相对插件目录；
- 包大小和解压上限由 host 校验；
- `manifest_version` 缺失时按 v1 处理。

## 2. manifest 字段

### 2.1 必填

| 字段 | 说明 |
|---|---|
| `name` | 展示名称 |
| `slug` | 唯一标识；安装后不可改 |
| `version` | 版本号 |
| `injects` | 入口映射，至少包含 `Main` |
| `injects.Main[].file` | JS 入口文件 |

### 2.2 常用可选字段

| 字段 | 说明 |
|---|---|
| `author` / `author_link` | 作者与链接 |
| `description` | 简介 |
| `preview` | 市场预览图 |
| `type` | `extension` / `theme` / `dependency`（v1 没有 player 槽位声明） |
| `requirements` | 依赖插件 slug，安装时检查 |
| `loadAfter` / `loadBefore` | 加载顺序 |
| `hijacks` | 页面脚本替换规则 |
| `startup_script` | 启动脚本注入 |
| `noDevReload` | 关闭开发目录防抖重载 |
| `require_restart` | 安装/升级后提示重启客户端 |
| `config` | v1 配置页声明 |

`native_plugin` 依赖**不支持**：市场会阻断，插件不会被启用。

## 3. 生命周期

v1 入口脚本通常直接注册全局回调：

```js
onLoad(function () {
  // 插件加载
});

onConfig(function () {
  // 旧版配置页返回 DOM，管理器在客户端内渲染
});

onAllPluginsLoaded(function () {
  // 所有插件加载完成
});
```

- 框架不会为 v1 插件提供 `ctx.dispose`；插件需要自行清理定时器、监听器和 DOM；
- 热启用/禁用会卸载/重新加载页面入口；批量安装/禁用可能导致页面重载，属于兼容层已知行为；
- `require_restart` 插件安装后不会自动页面重载，由用户重启客户端。

## 4. 配置页

v1 使用 `config` 字段的旧版配置页协议：

- `onConfig` 返回一个 DOM 容器；
- 管理器在客户端内以兼容弹层渲染；
- 没有 schema 表单、没有 iframe 沙箱；
- v2 新插件应改用 [config.schema / config.page](config.md)。

## 5. API

v1 兼容 API 包括：

- `betterncm.ncm`：播放、歌词、路由、客户端原生调用等；
- `betterncm.utils` 与常用工具函数；
- 原生 `channel.call` 等内部入口。

逐项实现状态、降级与不支持项见 [api-coverage.md](api-coverage.md)。v1 API 的行为按“尽量兼容 BetterNCM”处理，但不承诺与上游每个版本完全一致。

## 6. 信任模型与限制

- v1 插件和客户端页面同上下文运行，**没有沙箱**；
- 文件、网络、原生调用等能力不做 v2 权限票据；
- 不要在 v1 插件中假设 v2 `slots`、`ctx`、权限 API 存在；
- 主题/播放页插件没有显式槽位声明，框架无法自动判断互斥；开发时应避免同时安装多个同类接管插件。

## 7. 迁移到 v2

新插件建议直接从 v2 开始：

1. 添加 `manifest_version: 2`、`api_version`、`engines`；
2. 把全局回调改为 `plugin.onLoad((ctx) => ...)`；
3. 用 `ctx.*` 替代隐式全局；
4. 声明最小权限；
5. 使用 schema/config.page 替代旧 `onConfig`；
6. 主题/播放页插件声明 `slots`。

详见 [migration-v1-v2.md](migration-v1-v2.md) 与 [spec-v2.md](spec-v2.md)。
