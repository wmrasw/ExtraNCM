# Open Orpheus v2 管理接入（2026-12-27，未发布 WIP）

- 目标：主管理器在 Open Orpheus 模式读取 adapter 的 `alpha-results-v2.json`，让 v2 插件出现在现有插件页且可本地安装；仍是同一个 OO 兼容层插件，没有第二个 OO 插件。

## 实现

- `src/host/open-orpheus-host.mjs`
  - `openOrpheusPaths` 新增 `resultsV2File`。
  - `readOpenOrpheusOverview` 合并 v2 results：`loaded`/`pluginCount`/`loadOrder`/runtime errors；新增 v2 plugin rows（apiVersion:2、manifestVersion:2、slots、permissions、author、description、configSchema fields）与 `injection.v2` 摘要。
  - `buildOpenOrpheusManagerSnapshot` 对 v2 透传 apiVersion/manifestVersion/slots/permissions，不再强制 v1。
  - `parseV1PluginBuffer` 现接受 v2：用 `validateV2Manifest` 校验 manifest（entry/slots/permissions/config/engines 等）；inspect/install 返回 v2 type、slots、permissions、manifestVersion/apiVersion。
- v1 行为未改：没有 `alpha-results-v2.json` 时 overview/snapshot 结果与原测试完全一致。

## 验证

- `npm test`：285 pass（新增 v2 本地 inspect/install、overview/snapshot 合并、config 接线与 theme conflict 断言；原有 v1 测试通过）。
- `npm run check` 通过。

## 仍未做

- v1/v2 主题冲突已按 v2 优先落地：v2 theme 加载前自动停用已加载的 v1 theme（成 `themesDisabled`），overview 过滤 loaded/loadOrder 并标记 v1 disabled；v1 主题之后需手动重新启用。详见 adapter 仓 `docs/v2-theme-conflict-evidence.md`。
- 已完成 **manager-host HTTP E2E**（隔离 `LOCALAPPDATA`，真实调用 snapshot / inspect-local-binary / install-local-binary / reload / set-plugin-enabled / plugin-config / uninstall）：v2 安装→发现→save→toggle→uninstall 全链路通过；**管理器 UI 点击 E2E** 也已完成（见 [open-orpheus-v2-ui-e2e-2026-12-27.md](open-orpheus-v2-ui-e2e-2026-12-27.md)）。E2E 发现 adapter 卸载后 app config `plugin.theme-accent` 残留，已在 adapter 修复并复测（详见 adapter `v2-manager-e2e-evidence.md`）。

## 配置热更新（本轮新增）

- `open-orpheus-host.mjs`：v2 rows 现在带 `configSchema`/`config`，snapshot 带 `hasConfig`/`configSchema`/`config`；`set-plugin-config` action 转发到 adapter 控制通道。
- `src/main.mjs`：OO 模式下 v2 slug 的 `setPluginConfig` 走 `runOpenOrpheusAction set-plugin-config`；`/api/plugin-config` 改为 await；server capability 增补 `pluginConfigSave`。
- `ui/src/App.jsx`：OO 模式只对 v2 `config.schema` 放开「保存配置」，v1 占位保持。
- Live：theme-accent 通过 `/v1/actions/plugin-config` 改 accent #4263eb→#0f766e/buttonRadius12；response loaded:true，`alpha-results-v2.json` config 更新；重启 OO 后仍 teal，截图验证。

## manager-host HTTP E2E（2026-12-27）

- 独立 `LOCALAPPDATA` profile + `app.managerHostMode: open-orpheus` 启动 source host，连接本地 OO 0.22.4（5 v1 loaded）。
- 真实 HTTP 路由：snapshot → inspect/install theme-accent → reload → snapshot 出现 v2 row（loaded/apiVersion2/configSchema）→ /api/plugin-config 改 accent 成功且 snapshot config 更新 → disable → loaded false/disabled true → enable → loaded true → uninstall → reload 后 v1-only。
- E2E 抓到：v2 uninstall 后 adapter app config `plugin.theme-accent` 残留；adapter 的 `controlUninstallPlugin` 现在在 keepData=false 时写 undefined 清除（appConfigCleared:true），复测通过。
- 注意：这是 manager host HTTP API E2E，不是浏览器点击 UI E2E。

## 主题槽位冲突（2026-12-27）

- adapter v2 loader 加载 `slots:['theme']` 前，遍历 loaded v1 `manifest.type==='theme'`，调用 v1 `compat.disablePlugin` 持久停用，写 `themesDisabled`。
- main `readOpenOrpheusOverview` 从 `resultsV2.themesDisabled` 过滤 `loadedV1` / `multiLoadOrder`，并合并到 `injection.disabled`；`injection.v2.themesDisabled` 保留。
- 实机两轮 reload：首轮 themesDisabled=[MaterialYouTheme]；次轮 v1 disabledAtStart 含它、themesDisabled=[]；控制台 overview loaded=4 v1+theme-accent，MaterialYouTheme loaded:false/disabled:true。

## 权限 host 服务 + secret 字段（2026-12-27）

- adapter 支持 `files`/`net.fetch`/`local.net`/`secrets`：per-load random capability ticket → slug → manifest 权限 host 侧判断；`ctx.fs` 使用 plugin-data/<slug>（越界拒绝），`ctx.http.fetch`/`ctx.local.fetch` 复用主仓 net proxy，`ctx.secrets` 单独 secrets.json。
- manager：新增 OO action `list-plugin-secrets`/`set-plugin-secret`/`remove-plugin-secret`；OO v2 config.schema secret 字段改走 adapter，不再走 main `/api/secrets`；main capability `pluginSecrets`。
- 卸载 keepData:false 时同时清 plugin-data 与 secrets 命名空间（app config/localStorage 也已清）。
- Live：perm-probe（4 权限）loaded；ctx.fs read/write OK，ctx.local.fetch 127.0.0.1 → 200，ctx.http.fetch 同地址被 blocked；manager set apiToken → reload 插件读到 manager-token；uninstall 后 plugin-data/secrets 清空。adapter 72 pass，main 285 pass。
- 仍未做：`helper.overlay` / `audio.fft` / `process.spawn` 等剩余权限、`pickFile` 实机对话框；`ctx.pages` / `ctx.layers` 与浏览器 UI 点击 E2E 均已完成（后者见 [open-orpheus-v2-ui-e2e-2026-12-27.md](open-orpheus-v2-ui-e2e-2026-12-27.md)）。

## ctx.pages / ctx.layers（2026-12-27）

- adapter 移植 main layers.js + pages.js/pages-pure.js：`ctx.layers.{mount,z}` 和 `ctx.pages.{current,onChange,region,watchRegion,mount,back}`；OO DOM id / store 兼容。
- live pages-probe：current kind main page_pc_home；region {204,72,853,489}；watchRegion 初值同；overlay z 20000；layers/content mount 父节点与 rect OK；player-content mount 到 vinyl-page-container 且 #page_pc_songplay hidden→visible；back 未开播放页返回 method:none。
- adapter 72 pass（新增 layers/pages 各 1 条 VM 测试）。仍未实机：vinyl 打开态 current/back 成功路径、takeover 隔离专门验证。


> 2026-12-27 WIP 更新：v2 优先的自动停用策略已改为按启用顺序「停旧启新」，见 [open-orpheus-v2-theme-order-2026-12-27.md](open-orpheus-v2-theme-order-2026-12-27.md)。
