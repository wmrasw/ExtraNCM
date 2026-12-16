# 系统集成（Steam/Discord 等）：接口放在哪一层

> 状态说明（2026-12-15）：本文最初为 2026-12-08 的架构边界设计，**结论仍然有效**；下表的实现状态与权限模型已按 1.0 现状更新。权限细节以 [permissions.md](../plugin/permissions.md) 为准，当前能力与状态以 [STATUS.md](../STATUS.md) / [api-reference-v2.md](../plugin/api-reference-v2.md) 为准。

## 结论

**注入器/核心框架只留“通用能力口”，具体集成由标准插件实现；核心不内置 Steam/Discord 业务。**

对应项目边界：框架 = BetterNCM 式的单应用插件框架，第一方功能也必须以标准插件形式存在。

## 1. 核心应该留的口（通用、与业务无关）

| 能力 | 作用 | 现状（1.0） |
|---|---|---|
| `betterncm.host.helperStatus` / `rpc` / `capabilities` | 插件 → host/helper 的通用调用通道 | ✅ 已有：`/api/helper/status` 返回 `capabilities` / `owners`；v2 只开放 `ctx.host.overlay`（`helper.overlay`，仅 `overlay.*`），v1 原始通道保留；helper 可选，缺失时插件应降级 |
| 播放状态与事件 | 插件不需要轮询/扫 store | ✅ 已有：`ctx.ncm` 同步读取 + `ctx.events`（`song-changed` / `playback-state` / `progress`，`progress` 约 250ms 节流，播放中由 `AudioPlayer.subscribePlayStatus` 驱动）；详见 [playback-state.md](./playback-state.md) 顶部当前实现说明 |
| `ctx.http.fetch`（v1 `betterncm.host.net.fetch`） | 绕开页面 CSP/CORS；HTTPS 公网目标校验、逐跳重定向校验、超时/大小上限 | ✅ 已有：v2 需 `net.fetch` 权限；**无域名白名单**，不做按域名声明；v1 原始通道保留 |
| `ctx.local.fetch`（仅 v2） | 访问本机/局域网 HTTP(S) 服务（本地模型、音乐库、NAS 等）；声明式 `local.net` 权限，无逐主机白名单 | ✅ 新增：仅私网/回环目标；公网仍走 `ctx.http.fetch`/`net.fetch` |
| `ctx.secrets`（v1 `betterncm.host.secrets`） | Steam token、Discord app id 等安全存储，**不存 localStorage** | ✅ 已有：`secrets.json`，按插件命名空间；v2 需 `secrets` 权限；无沙箱，属信任模型 |
| 托盘 / 通知 / 热键 | 插件系统交互 | ✅ 已有：v1 `betterncm.services` 调用客户端托管能力（托盘/通知/热键）；v2 可直接用放行的 `ctx.services`；管理器全局热键由 helper 提供；插件热键仍走客户端 `winhelper` |
| helper 能力协商 | 需要本机能力时（overlay、FFT、截图、窗口、文件选择、目录、管理器热键） | ✅ 基础已有：overlay/FFT 单实例独占 owner；`ctx.host.overlay`、`ctx.audio.openFFT`；**不提供 Discord IPC**，纯 HTTP/Node 集成无需 helper |

## 2. 插件应该负责的部分

- Steam：Steam Web API 调用、token 输入/校验、状态文案、失败重试；
- Discord：RPC 协议/本机 IPC、activity 更新、断线重连；
- 各自的设置页、开关、错误提示与权限说明；
- 纯 HTTP / Node 可完成的集成（Steam Web API、Discord RPC 等）直接由插件实现，不依赖 helper（见 [host-services.md](./host-services.md)）；确需本机能力且 helper 尚未提供的，按“标准插件 + 受信任 helper 模块”单独评审，保持 helper 可选、不把逻辑塞进核心。

## 3. 为什么不让注入器直接实现

1. 业务协议易变（Steam/Discord API、认证方式、风控），核心应保持小而稳；
2. 涉及账号 token：应放 `ctx.secrets` / `betterncm.host.secrets`（按插件命名空间；v2 声明 `secrets` 权限并在安装/更新时确认），而不是页面 localStorage；
3. 第三方集成属于“功能”，按项目边界就应该是插件；
4. 核心越少内置业务，越容易让社区 PR 与替换实现。

## 4. 权限模型：现状与历史草案

**当前模型（2026-12-15）**：见 [permissions.md](../plugin/permissions.md)——**声明即申请，安装/更新时确认；运行时只允许 manifest 声明过的托管能力；不是安全沙箱；不提供逐项权限开关。**

示例（合法权限名）：

~~~json
{
  "permissions": ["net.fetch", "secrets", "helper.overlay"]
}
~~~

- 安装/更新时管理器展示权限声明并确认；更新时新增权限标注“新增”，安装后不再出现待授权状态；
- 未声明时，托管入口（`ctx.http.fetch` / `ctx.secrets` / `ctx.host.overlay` / `ctx.fs` 等）会被 host 拒绝；`storage` 是基线能力，无需声明；
- `helper.overlay` 仅允许 `overlay.*`，且 overlay 全局单实例独占；`net.fetch` 不提供按域名白名单；
- v1 插件保持信任模式（权限仅提示、不限制调用）；v2 兼容桥守卫只覆盖词法参数入口，直接 `window.*` 访问仍可绕过，详见 [v2-compat-guard.md](../plugin/v2-compat-guard.md) 与 [permissions.md](../plugin/permissions.md) §8。

> **历史草案（2026-12-08，未实现，已废弃）**：当时设想按域名声明 `network:https://api.steampowered.com`、按模块声明 `helper:overlay`，并在首次启用时逐项授权、权限变更后重新确认。该方案已被“声明即申请 + 安装/更新确认”取代；`network:*` / `helper:*` 不是合法权限名，实际应写 `net.fetch` / `helper.overlay`。保留此段仅作设计沿革记录。

## 5. 落地顺序与现状

1. ~~`host.net.fetch` 代理~~ ✅ 已完成（Steam 这类纯 HTTP 集成可用；v2 用 `ctx.http.fetch`，需 `net.fetch`）；
2. ~~`host.secrets`（安全存 token）~~ ✅ 已完成（v2 用 `ctx.secrets`，需 `secrets`）；
3. ~~播放状态事件（减少轮询）~~ ✅ 已完成：`ctx.events` 提供 `song-changed` / `playback-state` / `progress`（`progress` 约 250ms 节流）；
4. Discord 所需的 helper IPC 能力（作为可选模块，单独评审）—— **未实现**；当前 helper 不提供 Discord IPC。Discord RPC / Steam 状态优先由插件用 Node/HTTP 实现（见 [host-services.md](./host-services.md)），确有本机 IPC 需求再评估 helper 扩展。

## 6. 明确不做

- 核心内置 Steam/Discord 账号绑定与业务逻辑；
- token 存页面 localStorage；
- 未声明/未获用户安装确认的托管网络、密钥或 helper 调用（v1 原始通道属信任模式，不在 v2 权限检查内；v2 兼容桥守卫见 [permissions.md](../plugin/permissions.md) §8）；
- 为单个系统集成在核心增加私有权限或旁路。
