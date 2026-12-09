# 系统集成（Steam/Discord 等）：接口放在哪一层

## 结论

**注入器/核心框架只留“通用能力口”，具体集成由标准插件实现；核心不内置 Steam/Discord 业务。**

对应项目边界：框架 = LSPosed，第一方功能也必须以标准插件形式存在。

## 1. 核心应该留的口（通用、与业务无关）

| 能力 | 作用 | 状态 |
|---|---|---|
| `betterncm.host.rpc` / `capabilities` | 插件 → host/helper 的通用调用通道 | ✅ 已有（overlay） |
| 播放状态与事件 | 插件不需要轮询/扫 store | ✅ 同步 API；事件待补 |
| `host.net.fetch` 受控代理 | 绕开页面 CSP/CORS；https + 公网目标校验、超时/大小/重定向限制 | ✅ 已有（v1 无域名白名单，全局公网 https） |
| `host.secrets` 安全存储 | Steam token、Discord app id 等，**不存 localStorage** | ✅ 已有（`secrets.json`，按插件命名空间；无沙箱，属信任模型） |
| `host.notify` / 托盘 / 热键 | 插件系统交互 | ✅ 客户端 services 已有 |
| helper 能力协商 | 需要本机能力时（如 Discord IPC、overlay） | ✅ overlay；其他按需 |

## 2. 插件应该负责的部分

- Steam：Steam Web API 调用、token 输入/校验、状态文案、失败重试；
- Discord：RPC 协议/本机 IPC、activity 更新、断线重连；
- 各自的设置页、开关、错误提示与权限说明；
- 需要本机 IPC/Native 能力的，走“标准插件 + 受信任 helper 模块”，不把逻辑塞进核心。

## 3. 为什么不让注入器直接实现

1. 业务协议易变（Steam/Discord API、认证方式、风控），核心应保持小而稳；
2. 涉及账号 token：应放 host 安全存储 + 权限授权，而不是页面 localStorage；
3. 第三方集成属于“功能”，按项目边界就应该是插件；
4. 核心越少内置业务，越容易让社区 PR 与替换实现。

## 4. 权限模型草案（后续）

```json
{
  "permissions": [
    "network:https://api.steampowered.com",
    "secrets",
    "helper:overlay"
  ]
}
```

- 安装/首次启用时由管理器展示并授权；
- 未授权时 `host.net.fetch` / `host.secrets` / helper 调用返回明确错误；
- 权限变更需要重新确认（后续实现）。

## 5. 落地顺序建议

1. ~~`host.net.fetch` 代理~~ ✅ 已完成（Steam 这类纯 HTTP 集成可用）；
2. ~~`host.secrets`（安全存 token）~~ ✅ 已完成；
3. 播放状态事件（减少轮询）；
4. Discord 所需的 helper IPC 能力（作为可选模块，单独评审）。

## 6. 明确不做

- 核心内置 Steam/Discord 账号绑定与业务逻辑；
- token 存页面 localStorage；
- 未授权访问第三方 API。
