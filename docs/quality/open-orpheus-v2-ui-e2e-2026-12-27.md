# Open Orpheus v2 管理器 UI 点击 E2E（2026-12-27）

- 环境：main source host，隔离 `LOCALAPPDATA`（`runtime/ui-e2e`）+ `app.managerHostMode: open-orpheus`，`--no-launch --keep-alive`；DSH 浏览器打开 `/ui/?token=...`；本地 OO 0.22.4 已有 5 个 v1 插件 loaded，未装 v2。
- fixture：`ui-secret-probe-1.0.0.plugin`，manifest `permissions:['secrets']`，config schema：`message`（string，默认 hello-ui）+ `apiToken`（secret:true）；onLoad 写隐藏节点，onConfigChange 更新 message。

## 点击流程与结果（真实 UI）

1. 插件页点「安装本地插件」→ 通过页面隐藏 `input[type=file]` 的 change 事件注入 fixture 文件（DataTransfer，未经过系统文件对话框）→ 出现「确认安装本地插件」modal（slug/filename/信任提示）→ 点「安装」。
2. 自动重载 OO 后插件页出现第 6 行：`ui-secret-probe · 扩展 · 插件包` / `已加载`；插件计数 6 / 6，v2 results loaded `ui-secret-probe`。
3. 侧栏「配置」出现候选：`ui-secret-probe · 扩展` + `标准配置` → 点「配置」进入 v2 schema 表单：`UI Secret Probe`、Message 输入框 `hello-ui`、API Token 输入框 placeholder `未设置`。
4. 把 Message 改成 `hello-ui-click`、API Token 填 `ui-token-12345` → 页面显示「有未保存的更改」→ 点「保存配置」→「配置与密钥已保存」、API Token placeholder 变成「已设置（留空保持不变）」。
   - 落盘：app config `plugin.ui-secret-probe = {message:'hello-ui-click'}`；adapter `secrets.json` 的 `plugin.ui-secret-probe.apiToken = ui-token-12345`；adapter log `control: v2 plugin config saved {slug, loaded:true}`。
5. 回插件页点 ui-secret-probe 的启用开关 → 关闭 → 重载后 v2 state disabled、loaded []，UI 行显示「已禁用」（已禁用 1）；再点开 → 重载后 loaded、UI 行恢复「已加载」。
6. 「详情」→ 显示 `API 版本 v2`、`类型 扩展`、`权限 secrets`、`运行状态 已加载`；点「卸载插件」→ 确认 modal →「卸载」→ 文件删除、v2 results 清空、app config / secrets 的 ui-secret-probe key 消失，UI 回到 5 / 5、5 个 v1 已加载。
7. 清场：关闭 tab，停止 host，删除隔离 profile 与 fixture；OO 恢复 v1-only loaded5。

## 覆盖与边界

- 覆盖：本地安装确认 modal、v2 row、标准配置 schema、secret 字段保存、配置持久化、启停重载、详情、卸载清理。
- 未覆盖：OS 原生文件选择对话框（文件 input 用 DataTransfer 注入）、从详情里的「打开配置」入口（用侧栏配置入口）、「重载客户端页面」独立按钮、v1 配置行为。
- 本轮无新代码，只记录 UI E2E；main 285 pass / adapter 72 pass / 两边 CI success。
