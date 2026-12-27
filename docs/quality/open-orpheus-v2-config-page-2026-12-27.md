# Open Orpheus v2 config.page 管理器接入（2026-12-27 WIP）

- 主仓变更：`src/host/open-orpheus-host.mjs` 的 v2 overview row 保留 `configPage` 并透传 `configPageUrl`；`hasConfig` 同时考虑 config.page；manager snapshot 也带 `configPageUrl`。`ui/src/App.jsx` 在 OO 模式优先把 `configPageUrl` 用作 iframe src；官方模式仍用同源 `/local/plugins/<slug>/<configPage>`。`npm run build:ui` 已重建。
- adapter 提供 `configPageUrl = <assetBaseUrl>/<capability>/<configPage 路径>`（capability loopback 资源 server；带 CSP、CORS 与 HEAD）。iframe 仍 sandbox `allow-scripts allow-forms allow-modals`，无 `allow-same-origin`；CSP `connect-src 'none'`。
- 原主仓 config.page 协议继续复用：init（plugin/config/dark/zh-CN）→ ready → save → `/api/plugin-config` → adapter `setConfig` → OO config + `onConfigChange`；notify 到 toast；管理器校验 `event.source === iframe.contentWindow`。

## 实机 UI 点击 E2E（隔离 profile，OO 模式）

- fixture `config-page-probe`（`config:{page:'settings.html'}`；inline script 处理 init/ready/save）；v2 结果 `configPageUrl = http://127.0.0.1:63712/v1/assets/2636.../settings.html`。
- 管理器：插件列表 → 详情 → 打开配置；iframe src 是该 capability URL，sandbox 无 allow-same-origin；截图确认配置页渲染并显示「已收到 init」。
- 在 iframe 输入框真实点击输入 `hello config.page 123`，点击「保存自定义配置」→ toast「配置已保存」。
  - OO `userdata/config.json` → `plugin.config-page-probe = {"message":"hello config.page 123","pageSave":true}`。
  - OO 主页面 `window.__configPageProbe.config` 通过 `onConfigChange` 收到同一对象。
- reload 管理器 → 重新打开配置页 → 输入框预填 `hello config.page 123`（init 读取已保存配置）。
- HEAD/GET `configPageUrl`：200、`text/html`、主仓同款 CSP、`access-control-allow-origin:*`；iframe 页面加载成功。
- 清场：uninstall config-page-probe → reload → v1 loaded5；删除隔离 profile / fixture，重启 OO 无 debug 端口。

## 测试

- main `npm test` 285 pass（+ configPageUrl 透传 / UI 接线断言）、`npm run build:ui` 成功；adapter 75 pass。
- 已知残留：管理器对未声明 `secrets` 的 v2 插件会发 `list-plugin-secrets`，返回 502 并在控制台留一条错误；不影响 config.page 的 init/save。
- 受限：config.schema 与 config.page 同时声明时仍 schema 优先（主仓约定）；config.page 的 URL 是 loopback capability，不是同源 /local。
