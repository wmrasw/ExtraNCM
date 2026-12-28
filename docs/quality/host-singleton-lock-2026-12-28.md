# host 单例锁提升到用户数据目录（2026-12-28，post-1.1.28 WIP）

背景：`docs/framework/manager-ui.md` 记录 `runtime/host.lock` 按 app root 分目录，跨版本可能双 host。此轮把锁提升到共享用户数据目录并支持跨版本健康复用。

## 修改

- `src/main.mjs`：`LOCK_FILE = join(DATA_DIR, 'host.lock')`（`%LOCALAPPDATA%/ExtraNCM/host.lock`），不再使用 `join(RUNTIME_DIR, 'host.lock')`。
- `acquireHostLock` 接受 `info`，锁记录包含 `runtimeFile` 与 `coreVersion`（仍保留 pid/startedAt）。
- 健康检查读取锁记录的 `runtimeFile` 指向的 runtime.json，而不是当前 app root 的 runtime.json；已有健康 host 时用同一 runtime.json 拼 manager URL 并退出（复用现有实例）。
- `releaseHostLock` 仍按 pid 校验删除共享锁；进程被强杀留下的死 pid 锁由既有 stale 清理逻辑处理。

## 验证

- `test/singleton.test.mjs`：新增 1 条共享锁 payload/路径断言，共 **6 pass**；全量 main **300 pass**（由 299 增至 300）。
- 双 app root 实机（隔离 LOCALAPPDATA，客户端未运行）：
  1. host1 从仓库 root 启动，监听 60789，共享锁 `runtime/lock-share-test/appdata/ExtraNCM/host.lock` 记录 pid 51956 / runtimeFile=runtime/runtime.json / coreVersion 1.1.28；
  2. host2 从复制 src 的第二个 app root（其余大目录 junction）以同一 LOCALAPPDATA 启动 → 输出 `已有框架在运行，复用现有实例：http://127.0.0.1:60789/ui/?token=…`，exit 0，且未生成第二份 runtime.json（未启动第二个 host）。
- 限制：旧于该修复的版本仍使用各自 app root 的旧锁，滚动升级期间旧+新仍可能并存；修复后版本之间共享锁。
