# 安装器 / 便携版宿主选择与快捷方式重建（2026-12-27，1.1.21 候选）

## 变更

- Inno Setup：新增 `HostModePage`（官方客户端 / Open Orpheus），默认读 `%LOCALAPPDATA%\ExtraNCM\config.json` 的 `app.managerHostMode`，可用 `/HOSTMODE=open-orpheus|extrancm` 覆盖。
- 官方客户端模式保持现有「网易云音乐（ExtraNCM）」开始菜单/桌面入口和 `ncmicon` 任务；Open Orpheus 模式跳过客户端路径页、条件式跳过两个网易云入口、清理旧入口；`--takeover-shortcuts` 仅在官方模式执行。
- 未检测到宿主时信息提示、允许继续：客户端路径无效/为空时不再 `Result := False`，改为清空路径并继续；OO 未安装仅提示。安装后由官方客户端模式的管理器首次路径向导再问路径。
- 安装后 `[Run]` 调 `ExtraNCM.exe --set-host-mode {code:GetHostMode}` 写入 config；下次安装仍可改选。
- 便携版启动器：`app.managerHostMode` 缺失时弹出 `PromptHostMode` 选择框（官方 / Open Orpheus）；写入 config，未检测到宿主仅提示可继续；官方客户端无 `client-path.txt` / Open Orpheus 模式进入管理器；OO 模式后续双击 `ExtraNCM.exe` 打开管理器而非官方客户端。
- 管理员设置 → 快捷方式 → 重新创建快捷方式：`POST /api/shortcuts/recreate` → `ExtraNCM.exe --recreate-shortcuts`；按当前模式重建开始菜单+桌面管理器入口；官方模式再建网易云入口，OO 模式清理网易云入口。启动器新增 `--set-host-mode`、`--recreate-shortcuts`。
- 测试新增 `test/installer-host-mode.test.mjs`（4 条静态契约）。

## 验证

- `npm test` 281 pass；`npm run check` / `check:links` / `build` / `build:portable` / `build:installer` 通过。
- Launcher 临时 LOCALAPPDATA 实测：`--set-host-mode open-orpheus` 和以后 `extrancm` 均保留其它 config 字段；空 config 也能生成合法 JSON。
- 静默安装实测（Desktop 拷出的 1.1.20 构建，`/HOSTMODE=open-orpheus /SILENT`）：config=`open-orpheus`；开始菜单与桌面只剩「ExtraNCM 管理器.lnk」，旧「网易云音乐（ExtraNCM）.lnk」两个均被清掉。
- 不带 HOSTMODE 再静默安装：仍为 `open-orpheus`（记住上次状态）。
- `/HOSTMODE=extrancm`：config=`extrancm`，开始菜单与桌面都恢复「网易云音乐（ExtraNCM）.lnk」。
- 设置按钮 API 实测：OO 模式调用 `/api/shortcuts/recreate` -> 两个管理器快捷方式 mtime 更新，网易云入口不存在；官方模式删除管理器开始菜单与网易云桌面快捷方式后调用 -> 两者恢复。
- 未做：便携版首次启动选择框的自动化点击（C# 已编译通过；逻辑/文案由静态契约覆盖）。

## 后续修正

- 安装器文案：桌面任务改为「创建桌面快捷方式（ExtraNCM管理器；官方客户端模式还将创建客户端入口）」；图标任务去掉「（仅官方客户端模式）」。
- 修复诊断页重复可用性警告：移除诊断内部重复 Alert，保留外层全局 Alert；诊断「运行时」新增「不可用原因」行。
