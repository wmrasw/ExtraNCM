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

- `npm test`：283 pass（新增 v2 本地 inspect/install 与 overview/snapshot 合并断言；原有 v1 测试通过）。
- `npm run check` 通过。

## 仍未做

- v2 `config.schema` 表单与保存未接：目前 v2 row 的 configSchema 在 overview 保持 null / hasConfig=false，避免 UI 走到不存在的写路径。
- v2/v1 主题冲突、v2 theme 配置热更新仍是后续。
- 还没有 main manager 的实机 E2E（本轮只有 host/摘要单测 + adapter 侧实机）。
