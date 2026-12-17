# 插件市场（v1）

## 1. 索引格式（兼容 BetterNCM PluginMarket）

源根目录需有 `plugins.json`，顶层数组：

```json
[{
  "name": "LyricBar", "slug": "LyricBar", "version": "0.3.6", "author": "solstice23",
  "description": "...", "type": "extension",
  "file": "LyricBar-0.3.6.plugin",
  "file-url": "plugins/LyricBar-0.3.6.plugin",
  "sha256": "...", "size": 94583,
  "requirements": ["RefinedNowPlaying"],
  "preview": "previews/LyricBar.svg", "repo": "https://..."
}]
```

安装 URL = `<源根目录><file-url>`；`sha256`/`size` 可选但建议提供。

兼容：上游索引的 `incompatible` 会归一化为 `incompatibleWith`（与包内 manifest 的 `incompatibleWith` / `incompatible` 合并去重），供安装计划冲突提示；索引级 `loadAfter` 不消费（加载顺序看 manifest 的 `loadAfter`）。

## 2. 默认源与自定义源

- 内置源共 4 个，始终存在、**不可移除**（管理器隐藏移除按钮，host 也拒绝移除）：BetterNCM 官方插件库（GitHub）、BetterNCM 官方插件库（unpkg）、BetterNCM-v3 插件市场（Leafmy）、ExtraNCM 官方插件源；
- 管理器「市场」页可添加/移除**自定义**源（必须 https）；源列表存 `market-sources.json`（内置源读取时始终补回，旧名称自动迁移到新名称/`main` 分支）；
- 人工添加源时自动命名（GitHub 取 owner/repo，raw.githubusercontent 取 owner/repo，其它取 `host/path`）；如直接粘 `.../plugins.json` 会自动归一到源根目录；
- 添加前会先请求校验 `plugins.json`：404、非 JSON、非数组/`{plugins:[]}` 结构均拒绝且不保存；按仓库地址去重（main/master/GitHub repo URL 视为同一内置源，重复自定义源也拒绝）；
- 索引缓存 10 分钟，可点「刷新索引」强制拉取。

## 2.5 依赖与主题互斥（已实现）

- `requirements` 递归解析：依赖先装、自动去重；成环或依赖缺失时**在写盘前中止**；
- 主题排他：安装 `type: theme` 时，其它已安装主题会被移动到 `_uninstalled/<时间戳>/`（在新包全部校验通过之后执行）；
- 安装结果返回 `installed`（含依赖）与 `themesDisabled`，管理器提示中展示。

## 3. 安装流水线

1. 下载包（host 网络代理，仅 https、公网目标；流式下载上限 512MB、超时 300s）；
2. 校验：zip 可解析、根目录 manifest、`manifest.slug` 与索引 slug 一致、`sha256`（若提供）、`size`（若提供）；
3. 写临时文件 `.extrancm-tmp-<slug>.tmp` → 备份旧包到 `_replaced/<时间戳>/` → 原子 rename；
4. 自动启用（清除禁用状态）；页面运行时 4 秒内热加载；
5. 卸载：移动到 `_uninstalled/<时间戳>/`（不删除，可回滚）。

失败时插件目录保持不变（临时文件在异常路径清理后不会污染扫描；测试覆盖）。

## 4. API

| 端点 | 说明 |
|---|---|
| `GET /api/market/sources` | 源列表 |
| `POST /api/market/sources` | `{action: 'add' / 'remove', baseUrl?, id?}` |
| `GET /api/market/index?source=&refresh=1` | 拉取/缓存索引 |
| `GET /api/market/updates?source=` | 已安装 vs 市场版本 |
| `POST /api/market/install` | `{slug, source}` |
| `POST /api/market/uninstall` | `{slug}` |
| `POST /api/market/rollback` | `{slug}`（从备份恢复） |

## 4.5 安装/更新的权限确认

- 安装/更新前读取目标包及依赖的 manifest 权限；
- 确认弹窗展示权限名称和访问范围；
- 新增权限标为“新增”，移除权限提示更新后失效；
- 用户确认后直接安装，不再有逐项授权/待授权状态；
- 本地安装先通过 `/api/plugins/inspect-local-binary` 流式解析权限再确认；
- 运行时只允许调用 manifest 声明过的能力；v1 旧插件仅提示不限制。

## 5. 当前状态与限制

- 管理器市场页已完成：源管理、索引展示、安装/更新/卸载按钮（真机验证记录见 [STATUS.md](../STATUS.md)）；
- 安装逻辑用本地生成的包做了单元测试（含 sha256/size/备份/卸载），**未在测试中安装远程第三方包**（避免未审代码进入客户端）；
- 依赖 `requirements` 已支持递归安装、缺失依赖和成环检测；
- 已实现主题互斥、来源消失提示、排序/搜索、类型/兼容性筛选与预览图代理；
- 第三方源属于用户信任选择；安装计划会展示依赖来源与源冲突，安装包由宿主校验 SHA256。

## 市场筛选（管理器 UI）

- 顶部 Tabs 只表示状态：全部 / 可更新 / 已安装；
- 类型与兼容性放在筛选栏中，以支持组合筛选：
  - 类型：全部 / 扩展 / 主题 / 依赖 / 库；
  - 兼容性：全部可用 / 3.x 兼容 / 索引未声明 / 不支持；
  - 关键词搜索；
- 默认显示全部可用插件（含索引未声明），只有选择「不支持」时才显示原生/不兼容条目；
- 类型与兼容性不会互相挤占 Tabs，避免筛选维度混用。

## 卸载清理

卸载默认清理插件文件、配置、权限、密钥和 `plugin-data`；管理器卸载确认框可勾选保留配置/数据用于重装恢复。开发目录插件不提供管理器卸载入口，删除目录即可。

插件可通过 v2 `plugin.onUninstall(function (ctx) { ... })` 清理自己创建的外部文件等自定义数据；v2 的 `ctx.storage` / `ctx.config` 与 `plugin-data` 由框架默认清理，v2 插件不要用客户端 `localStorage` 做持久化（仅 v1 旧插件可能仍需自行清理自定义 localStorage 键）。

## 内置插件源

- BetterNCM 官方插件库（GitHub / unpkg）
- BetterNCM-v3 插件市场（Leafmy）
- ExtraNCM 官方插件源：`https://wmrasw.github.io/ExtraNCM-plugins/`（仓库 [ExtraNCM-plugins](https://github.com/wmrasw/ExtraNCM-plugins)；示例包见 [examples.json](https://wmrasw.github.io/ExtraNCM-plugins/examples/examples.json)，不进入市场）

ExtraNCM 官方源位于列表最后，默认仍选择 BetterNCM 官方源。下拉顺序就是配置中的数组顺序：内置源按定义顺序，手动添加的源追加到末尾；移除后重新添加会排到最后。
