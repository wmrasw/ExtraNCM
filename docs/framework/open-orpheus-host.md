# Open Orpheus 宿主只读接入（主管理器多宿主垂直切片）

> 2026-12-19。openorpheus 适配器产品化仓已发布 `v0.1.0-alpha.3`（含原生配置页 MVP）；本章记录主 ExtraNCM 管理器的第一步多宿主接入。

## 范围

这一步只做 **只读垂直切片**：主管理器新增一个 Open Orpheus 宿主视图，展示适配器最近一次 `alpha-results` / 版本守卫快照与路径；不做启停、重载、安装、配置写入、市场，也不改 ExtraNCM 既有 host API/插件/市场/配置行为。

- 这是「多宿主」的交互与数据入口，不是把主管理器所有页面一次性改造成 host 无关；
- 没有 live control channel。没有 `active`/`injected` 等只能从 Open Orpheus 进程内得到的布尔值，页面展示的是“最近一次注入快照”；
- 能力声明里 `pluginList:true`，其余 `pluginConfig/pluginToggle/pluginInstall/market/reload` 为 `false`。

## 数据源

默认读 Open Orpheus 数据根 `%APPDATA%\open-orpheus`；如设置了 `OPEN_ORPHEUS_CUSTOM_DATA_DIR` 则以它为准（与适配器 `adapter-paths.mjs` 一致）。读取：

- `plugins/com.wmrasw.extrancm-openorpheus/metadata.json`（适配器版本）
- `plugins/com.wmrasw.extrancm-openorpheus/alpha-guard.json`（host/Electron/client 版本守卫）
- `plugins/com.wmrasw.extrancm-openorpheus/alpha-results.json`（最近一次注入、插件行、runtime/source 错误）
- `plugins/com.wmrasw.extrancm-openorpheus/alpha.log`（尾部 30 行）
- `extrancm-openorheus/plugins/*.plugin`（用户插件文件）

只读取文件，不启动/附加 Open Orpheus，不调用插件代码。

## 后端

- `src/host/open-orpheus-host.mjs`：`readOpenOrpheusOverview({env, dataDir, now})` 纯读取并归一化；`openOrpheusPaths()` / `resolveOpenOrpheusDataDir()`；
- `src/main.mjs`：`startHost({ getOpenOrpheusOverview: () => readOpenOrpheusOverview() })`；
- `GET /api/open-orpheus/overview`：与其它 `/api/*` 相同的 `x-extrancm-token` 鉴权；
- 返回形状：

```json
{
  "ok": true, "generatedAt": "ISO",
  "host": { "id": "open-orpheus", "name": "Open Orpheus", "mode": "read-only", "note": "...", "capabilities": { "pluginList": true, "pluginConfig": false, "pluginToggle": false, "pluginInstall": false, "market": false, "reload": false } },
  "available": true, "reason": "ok", "message": "",
  "adapter": { "id": "...", "name": "...", "version": "0.1.0-alpha.3", "installed": true },
  "environment": { "guardOk": true, "guardErrors": [], "hostVersion": "0.22.3", "electronVersion": "45.7.0", "clientVersion": "3.1.44.205670" },
  "injection": { "hasResults": true, "at": "ISO|null", "resultMtime": "ISO|null", "pluginCount": 6, "loadedCount": 6, "loaded": ["..."], "loadOrder": ["..."], "runtimeErrors": [], "preloadErrors": [], "sourceErrors": [], "errorCount": 0, "errors": [] },
  "plugins": [{ "slug": "...", "name": "...", "version": "...", "loaded": true, "sourceEvaluated": true, "errors": [] }],
  "pluginFiles": ["..."],
  "paths": { "dataDir": "...", "adapterDir": "...", "userPluginsDir": "...", "logFile": "...", "resultsFile": "...", "guardFile": "...", "metadataFile": "..." },
  "logTail": ["..."]
}
```

不可用状态仍返回 `ok:true, available:false`：`reason` 为 `data-dir-missing` / `adapter-not-installed` / `adapter-results-missing`，并带 `message` 与已解析路径；这样 UI 可以给出安装/启用提示而不是把它当 host 错误。

## 管理器 UI

- 侧栏入口「Open Orpheus 宿主」（只读小标，不替换现有 ExtraNCM 页面）；
- `ui/src/OpenOrpheusHostView.jsx`：读 `/api/open-orpheus/overview`，刷新按钮 + 5 秒轮询 + `available:false` 提示；
- 展示环境守卫、适配器版本、最近注入时间、loadedCount/pluginCount、插件列表（已加载/失败 + 错误）、错误详情、插件文件、路径、日志尾部；
- 该视图不提供启停/安装/配置按钮；标注「只读接入」并指向 Open Orpheus Plugin Manager 的原生配置页与 BNM 浮窗。

## 验证（2026-12-19）

- `node --test test/open-orpheus-host.test.mjs`：4 pass（missing 数据目录、正常构造、results 缺失、路由鉴权 + 注入 provider）；
- `npm test`：214 pass / 0 fail（新增 4 条后）；`npm run check`：156 文件 0 失败；`npm run check:links`：75 文件 OK；
- 真数据 provider smoke：读取本机 alpha.3 适配器 → `available:true`, adapter 0.1.0-alpha.3, guard true, loaded 6/6, errorCount 0；
- 构建后的 UI + 真实 provider smoke：临时最小 host 挂真实 `readOpenOrpheusOverview()`（`/api/snapshot` 为桩），浏览器 1280×800 点侧栏「Open Orpheus 宿主 → 只读接入」→ 展示 0.1.0-alpha.3 / 守卫通过 / 6 of 6 / 错误 0、能力标签（仅插件列表支持）、守卫详情与注入快照；console 0 条；`npm run build:ui`：760 modules transformed, built in 241ms；
- 未做：用完整 ExtraNCM host 进程启动管理器并人工验收（本机当前 ExtraNCM host/客户端未运行，UI smoke 用桩 `/api/snapshot`）。

## 后续

1. 加 live control channel（适配器 main realm 受 token 保护的本地接口）后，把 `pluginToggle` / `reload` 等 capabilities 打开；
2. 把主管理器原有的 host 依赖（当前仍直接走 ExtraNCM host 的 /api/*）进一步抽象成 host provider，复用插件/诊断页面；
3. v2 移植仍为更后的里程碑，等 v1 多宿主稳定后再进入。
