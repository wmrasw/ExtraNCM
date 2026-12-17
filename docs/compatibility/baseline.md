# 客户端兼容基线（Compatibility Baseline）

> 原则：每次客户端/前端更新，先跑探针记录本文件，再改代码。
> 完整基线为 3.1.41.205564；当前目标客户端为 3.1.44.205670。

## 2026-12-17 · 1.1.2 基线补跑（3.1.41 + 3.1.44）

3.1.41.205564 从备份安装目录和隔离 userdata 跑 P0 7 稳定子集 smoke：**17/17**；3.1.44 对照也为 17/17。全量 P0 10 同实例（含 3 个重字体）在两端均因 dev reload 触发 `page root empty after load` 自动重启，3.1.44 smoke **16/17**（`v2 runtime 未加载`），未作为通过结论。详见 [smoke-1.1.2.md](smoke-1.1.2.md)。

## 2026-12-11 · 网易云 3.1.44.205670（当前目标）

| 项 | 值 |
|---|---|
| 客户端版本 | 3.1.44.205670（官方安装） |
| 验证状态 | P0 10/10 加载/健康通过；smoke 17/17；未做完整功能矩阵逐项复测 |
| 角色 | 当前目标客户端；3.1.41.205564 继续作为完整基线 |

详细逐插件结论仍以 [COMPATIBILITY.md](../../COMPATIBILITY.md) 为准。

## 2026-12-07 · 网易云 3.1.41.205564（当前开发基线）

| 项 | 值 |
|---|---|
| 客户端版本 | 3.1.41.205564（exe 文件版本；由 3.1.37.205354 通过客户端内更新升级） |
| CEF / Chromium | 91.0.4472.169（V8 9.1.269.40，Protocol 1.3） |
| 安装形态 | 官方安装版 `C:/Program Files/Netease/CloudMusic`，非管理员 |
| 页面 | `orpheus://orpheus/pub/app.html`，React 16.14.0，存在 webpack 运行时 |
| CDP | 可用：`--remote-debugging-port=9223`；document-start 注入可用 |
| 页面全局 | `APP_CONF` 存在（`appver=3.1.41.205564`）；`channel` 13 个函数；`dbg.Command` 12 个方法 |
| 前端包 | `%LOCALAPPDATA%/Netease/CloudMusic/web.pack`（独立热更新，需按 COMMITHASH 记录） |

### DOM 选择器实测（页面加载完成后，1057x752 视口）

| 选择器 | 命中数 | 说明 |
|---|---|---|
| `.cmd-icon-setting` | 1 | 旧管理器入口锚点，3.1.41.205564 上仍存在（此前 3.1.41.205529 文档记为 0，需继续观察） |
| `#main-player` / `section.g-mn` | 0 / 0 | 2.x DOM 已不存在 |
| `[class^=LeftScrollContainer_]` | 1 | 新首页侧栏容器 |
| `[class^=RightContainer_]` / `[class^=AppScrollContainer_]` | 0 / 0 | 当前页面结构下未命中（随页面路由可能变化） |
| `[class^=DefaultPlayerContainer_]` | 4 | 播放页容器系 |
| `[class^=MiniModeIconBar_]` | 1 | 迷你模式入口 |
| `[title*=设置]` | 1 | 设置按钮（可用于入口锚点兜底） |

### 观察记录

- 更新后重新以调试端口启动，骨架自动附加成功；页面重载后运行时以新 bootId 重新挂载。
- 附加页面控制台时观察到客户端自身抛出的未捕获 Promise 异常：`[native-rpc] There is already a winhelper.onclose callback...`。**与本项目代码无直接关系**（我们不调用 channel/native-rpc），疑似页面快速重载或客户端更新后重复注册，暂记为已知噪声，后续观察是否影响功能。

## 2026-12-07 · 网易云 3.1.37.205354（历史基线，保留证据）

| 项 | 值 |
|---|---|
| CEF | 91.0.4472.169 |
| CDP + document-start 注入 | 已验证（注入时 `readyState=loading`、无 body，17ms 内执行） |
| 页面全局 | `APP_CONF.appver=3.1.37.205354`；`channel` 13 键；`dbg.Command` 12 键；React 16.14.0 |
| DOM 选择器 | 与 3.1.41 记录一致（`.cmd-icon-setting`=1、`LeftScrollContainer_`=1、`DefaultPlayerContainer_`=4 等）→ 说明两次测量之间前端包可能未变化，DOM 差异主要来自 web.pack 而非客户端 exe |

## 复跑方法

1. 以调试端口启动客户端（`poc/restart-debug.ps1`）；
2. 跑 `node poc/state.mjs` 记录版本/全局/DOM 计数；
3. 跑 `node poc/cdp-test.mjs` 验证 document-start 注入；
4. 把结果更新到本文件，并同步到兼容矩阵（后续建立）。
