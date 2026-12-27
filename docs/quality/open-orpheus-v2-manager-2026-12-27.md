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

- `npm test`：284 pass（新增 v2 本地 inspect/install、overview/snapshot 合并与 config 接线断言；原有 v1 测试通过）。
- `npm run check` 通过。

## 仍未做

- v2/v1 主题冲突仍是后续（v2 preview 里 v1 MaterialYouTheme 可以 coexist）。
- 还没有 main manager UI 完整 E2E（本轮 host 单测 + adapter 直播控制通道验证了 config 保存/热更新；见 adapter `v2-config-hotupdate-evidence.md`）。

## 配置热更新（本轮新增）

- `open-orpheus-host.mjs`：v2 rows 现在带 `configSchema`/`config`，snapshot 带 `hasConfig`/`configSchema`/`config`；`set-plugin-config` action 转发到 adapter 控制通道。
- `src/main.mjs`：OO 模式下 v2 slug 的 `setPluginConfig` 走 `runOpenOrpheusAction set-plugin-config`；`/api/plugin-config` 改为 await；server capability 增补 `pluginConfigSave`。
- `ui/src/App.jsx`：OO 模式只对 v2 `config.schema` 放开「保存配置」，v1 占位保持。
- Live：theme-accent 通过 `/v1/actions/plugin-config` 改 accent #4263eb→#0f766e/buttonRadius12；response loaded:true，`alpha-results-v2.json` config 更新；重启 OO 后仍 teal，截图验证。
