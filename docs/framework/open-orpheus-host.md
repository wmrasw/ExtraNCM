# Open Orpheus 宿主接入（主管理器多宿主，2026-12-19）

> 第一阶段（commit `65679cf`）是只读快照视图；第二阶段加入受 token 保护的 live control channel，打开基础写操作 `reload` / `pluginToggle`。

## 范围

主 ExtraNCM 管理器新增「Open Orpheus 宿主」视图：

- 快照部分：读取适配器 `alpha-results` / 版本守卫 / metadata / 日志 / `.plugin` 文件；
- live 部分：适配器 main realm 在 loopback 端口提供的 token 保护控制通道；
- 写操作仅 `reload`（重载主页面）与 `pluginToggle`（启用/停用 v1 插件）；配置编辑、安装/卸载、市场、v2 仍不支持；
- 不改 ExtraNCM 既有 host API/插件/市场/配置行为；
- 不是把所有管理器页面改造成 host 无关的抽象层（为后续步骤）。

## 数据源与 capability

默认数据根 `%APPDATA%\open-orpheus`，可用 `OPEN_ORPHEUS_CUSTOM_DATA_DIR` 覆盖（与适配器一致）。读取：

- `plugins/com.wmrasw.extrancm-openorpheus/metadata.json`、`alpha-guard.json`、`alpha-results.json`、`alpha.log`；
- `extrancm-openorheus/plugins/*.plugin`；
- 若存在 `control.json`（适配器 live control descriptor）则尝试 `GET /v1/health`。

能力由 health 决定：快照态 `pluginList:true`，`pluginToggle:false`、`reload:false`；control 可达时 `pluginToggle:true`、`reload:true`，`host.mode:"controlled"`；control 不可达/超时自动回退 `host.mode:"read-only"` 与只读 capability，页面不显示写按钮。

## Backend API

- `GET /api/open-orpheus/overview`（`x-extrancm-token` 鉴权）；
- `POST /api/open-orpheus/action`（同 token）：`{action:"reload"}` 或 `{action:"set-plugin-enabled", slug, enabled:boolean}` → `{ok:true,result:{...}}`；
- 新同步 return 的 `host.mode` / `host.capabilities` / `control` / `control.state`；
- `injection.disabled`、`plugins[].disabled`（来自 `alpha-results.disabledPluginsAtStart`）；
- `control.state = {active, injected, tickCount, activatedAt, mainPageUrl, mainPageLoading}`（仅内存 live 值）。

控制通道（适配器 `plugin/control-server.mjs`）只监听 `127.0.0.1` 临时端口，descriptor `control.json` 保存随机 48-hex token（0600）；请求头 `x-open-orpheus-control`；timing-safe 比较；Host 必须 loopback；无 CORS；descriptor 在 deactivate 删除。

### 返回形状（overview 摘要）

```json
{
  "ok": true, "generatedAt": "ISO",
  "host": { "id": "open-orpheus", "name": "Open Orpheus", "mode": "controlled|read-only", "note": "...", "capabilities": { "pluginList": true, "pluginConfig": false, "pluginToggle": true, "pluginInstall": false, "market": false, "reload": true } },
  "available": true, "reason": "ok", "message": "",
  "adapter": { "id": "...", "name": "...", "version": "0.1.0-alpha.4", "installed": true },
  "environment": { "guardOk": true, "guardErrors": [], "hostVersion": "0.22.3", "electronVersion": "45.7.0", "clientVersion": "3.1.44.205670" },
  "injection": { "hasResults": true, "at": "ISO|null", "pluginCount": 6, "loadedCount": 6, "loaded": ["..."], "disabled": [], "loadOrder": ["..."], "runtimeErrors": [], "sourceErrors": [], "errorCount": 0, "errors": [] },
  "plugins": [{ "slug": "...", "name": "...", "version": "...", "loaded": true, "disabled": false, "sourceEvaluated": true, "errors": [] }],
  "control": { "available": true, "reason": "ok", "startedAt": "ISO", "adapterId": "...", "pid": 1234, "state": { "active": true, "injected": true, "tickCount": 6, "mainPageUrl": "...", "mainPageLoading": false } },
  "paths": { "dataDir": "...", "adapterDir": "...", "userPluginsDir": "...", "logFile": "...", "resultsFile": "..." },
  "logTail": ["..."]
}
```

`available:false`（`data-dir-missing` / `adapter-not-installed` / `adapter-results-missing`）仍返回 `ok:true`，附 message 与路径，供 UI 给安装/启用提示。

## 管理 UI（`ui/src/OpenOrpheusHostView.jsx`）

- 侧栏「Open Orpheus 宿主」；标题 + 中性 Tag「宿主接入」；
- controlled：banner「基础控制（实验）」，`重载主页面` 按钮（确认框）、插件表「操作」列（禁用/启用，确认框）；
- read-only：banner「只读」，无写按钮；能力 Tag 变灰；control 离线原因小字；
- 插件状态：`已禁用`（橙）优先，其次 `已加载`（绿），否则 `失败`（红）；
- 展示控制通道 live 卡片（在线 · 已注入/等待注入 · tick · startedAt · pid）与 disabled 列表；
- 插件表按 `host.capabilities` 判能力；动作成功后 1s / 3s 各刷新一次；有请求进行中状态；失败显示错误，不误报成功。

## 验证（2026-12-19）

- `node --test test/open-orpheus-host.test.mjs`：7 pass（snapshot 构造、missing、live enrich/gating、dead-control fallback、overview route、action route）；
- `npm test`：217 pass / 0 fail；`npm run check`：156 文件 0 失败；`npm run check:links`：75 文件 OK；`npm run build:ui`：760 modules transformed；
- 真机：Open Orpheus 0.22.3 + alpha.4 适配器，control server pid 37552/port 49662；provider 记到 `host.mode:"controlled"`、`control.state.injected:true`、loaded 6；最终 alpha.4 **zip** 覆盖安装复验（pid 18332 / port 62399）同样 controlled + loaded 6 + error 0；
- `reload` → 5s 后 tickCount 1、loaded 6、injection at 更新；禁用 `ncm-comment-filter` → loaded 5 + `disabled:["ncm-comment-filter"]` + 行 disabled；再启用 → loaded 6 + disabled []；runtimeErrors 0；
- 用构建后 UI + 最小 live host（真实 `/api/open-orpheus/overview` + `/api/open-orpheus/action`，`/api/snapshot` 为桩）在浏览器实测：基础控制 banner、重载确认框（触发 run5）、禁用 BGEnhanced → 5/6 已禁用 1 → 启用 → 6/6 恢复；console 0 条；
- 真机完整 host 验收：`npm run manager` 启动真实 ExtraNCM host + WebView2 管理器 → 侧栏「Open Orpheus 宿主」→ 页面显示「基础控制（实验）」、`控制通道：在线 · 主页面已注入`（tick 3）、PID 18332、6/6 loaded，能力标签 pluginToggle/reload 为「支持」；管理器窗口截图确认；
- 相关实证：`wmrasw/ExtraNCM-OpenOrpheus` 的 alpha.4 release/control-channel evidence。

## 安全边界 / 后续

- 控制通道只支持 loopback + random token；token 只在 adapter 目录的 `control.json` 中，不出现在 API 响应；
- 仍不支持配置编辑、安装/卸载、市场；后续可以继续把更多 ExtraNCM host 页面 host-provider 化，或加 live action。
