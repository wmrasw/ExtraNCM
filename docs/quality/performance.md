# HOST 性能与事件循环

## 为什么重要

ExtraNCM host 同时负责 HTTP API、插件扫描、客户端注入、helper RPC 和音频数据转发。
如果某个同步调用阻塞 Node 事件循环，所有插件都会一起卡顿；频谱/SSE 这类实时数据最先暴露。

## 已知风险点

- Windows `tasklist.exe`：启动进程 + 枚举进程，常见 300–500ms；
- PowerShell 脚本：打开管理器、资源管理器、圆角、窗口操作；
- 同步文件扫描/zip 解析：插件数量多时可能累积；
- 主进程里任何 `execFileSync` / `spawnSync`。

## 已处理

- 客户端 3 秒巡检改为异步 `refreshClientProcess()`；
- `/api/context`、客户端状态查询读取缓存，不再同步 `tasklist`；
- 管理器打开/关闭、打开目录改为异步 PowerShell；
- 圆角 API 改为无操作占位，不再启动 helper/PowerShell；
- 启动客户端前主动异步刷新进程缓存；
- 新增 `eventLoop` 监控，暴露在 `/api/context` 和诊断报告；
- 新增性能保护测试，禁止 host 热路径重新出现 `execFileSync`。

## 监控字段

`/api/context` 的 `eventLoop`：

```json
{ "p50": 1.2, "p95": 3.4, "p99": 8.0, "maxMs": 20.1, "samples": 12 }
```

- `p99/maxMs` 持续超过 100ms：需要检查同步调用/GC；
- 卡顿与 `maxMs` 峰值对齐：host 事件循环被阻塞；
- 卡顿但 `maxMs` 正常：客户端/CEF/传输层问题。

## 回归建议

1. 打开管理器并保持轮询；
2. 播放音乐，观察频谱调试浮窗 `cache/net`；
3. 同时安装/更新/卸载插件；
4. 检查 `/api/context.eventLoop.maxMs` 是否出现持续 >100ms；
5. 若有，按 `execFileSync`、PowerShell、文件扫描顺序排查。