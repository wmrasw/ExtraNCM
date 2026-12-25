# 2026-12-25 休眠/唤醒后自动重启与 CDP 失联事故记录

## 现象

用户报「网易云崩溃了」。检查 Windows 和 ExtraNCM 日志后，确认没有发现 cloudmusic 的系统级崩溃；10:28:41 和 10:33:40 两次是 ExtraNCM 的自动恢复（`页面持续无法渲染，自动以注入模式重启客户端: runtime request`）主动关闭并重启客户端。之后 12:22 最后一次 `cdp closed` 后再也没有 attach 成功。

## 关键证据

- Windows Application 日志没有 cloudmusic 的 Application Error（1000）/ WER 报告；`CrashDumps` 无 cloudmusic dump。`safety.json` 的 `lastCrashAt=null`，快照 `crashed:false`。
- Windows System 日志 10:26–13:52 共 42 次 `Kernel-Power #42` 睡眠、42 次 `Power-Troubleshooter #1` 恢复，全部为 `System Idle` 睡眠、唤醒源均为 `Device - Realtek PCIe GbE Family Controller`；多数周期约 5 分钟，醒来后约 2 分 20 秒又睡。
- 当前电源计划：交流睡眠超时 900s、直流 600s；`powercfg /waketimers` 空。注册表里的「系统无人值守睡眠超时」默认值 AC/DC=120s，与醒后约 2 分 20 秒又睡吻合（常规「睡眠」超时不是 2 分钟）。`powercfg /devicequery wake_armed` 含 Realtek 有线/无线网卡、HID 键鼠、USB4。
- ExtraNCM 日志（UTC，+8 即本地时间）：
  - `02:28:36Z` 唤醒后报「检测到系统休眠/长时间挂起，间隔 151s」、`hijack apply failed: timeout: setScriptSource`；`02:28:41Z` 页面「页面长时间未渲染，请求宿主禁用 hijack 并重载」→ 宿主自动重启客户端并恢复成功。
  - `02:33:39Z` 再次唤醒，`02:33:40Z` 同链条再次自动重启（当前 cloudmusic 主进程即 10:33:42 启动）。
  - `02:38Z`–`04:20Z` 每轮唤醒都出现 `cdp closed`、`hijack apply failed`、`页面长时间未渲染`，多次重载后加载 3 插件。
  - `04:22:04Z`（12:22）最后 `cdp closed` 后无 attach 成功；`04:24Z`–`05:55Z` 只剩「检测到系统休眠」日志。
  - 14:25 快照：`attached:false`、`attachState:retrying`、`attachAttempts:268`、`attachError:"CDP 目标尚未就绪"`、`loaded:[]`。CDP 端口 58573 仍由 cloudmusic PID 38096 LISTENING，但 `/json/list` 超时；host 侧 76 个 TIME_WAIT 连接。事件循环 `maxMs=167369` 与睡眠间隔一致。

## 根因链

1. Windows 在唤醒后 120s 无人值守超时再次睡眠，且被 Realtek 网卡反复唤醒；系统睡眠期间进程时间继续走。
2. 唤醒后 CDP `Debugger.setScriptSource` 超时。页面 boot-mask 的 150ms 轮询恢复监控用 `Date.now() - startedAt` 衡量页面未渲染时长，把整个睡眠时间（151–173s）当成页面卡死，立即请求 `/api/runtime/recover`。
3. 宿主 `recoverRuntime()` 距上次重启超过 90s，于是执行「以注入模式重启客户端」；用户看到的“崩溃”即这两次受控重启。
4. 后续多轮睡眠把 CDP 恢复链路拖死：loader 反复重试但拿不到 app.html 页面 target（`CDP 目标尚未就绪`），最终 `attached:false / loaded:[]` 没恢复。

## 立即恢复（已执行）

- 14:34Z 调用 host `/api/client/start`（等价管理器「以注入模式重启」）→ `ok:true, port:61842`。约 2 秒后 `attached:true`，3 插件 loaded（MaterialYouTheme / RefinedNowPlayingNext / schema-showcase），`attachAttempts:0`。
- 之后重启为带修复的 source host，重新 attach 成功（3 插件 loaded）。

## 修复（未发布，based on 1.1.18）

- `src/shared/sleep-recovery.mjs`：抽出 `SLEEP_GAP_MS=90000`、`RESUME_RECOVERY_GRACE_MS=30000`、`RESUME_ATTACH_WAIT_MS=45000`、`BOOT_POLL_GAP_MS=30000` 与 `isWallClockGap()` / `inResumeGrace()`。
- `src/page/runtime/boot-mask.js`：poll 回调先检测 `isWallClockGap(lastPollAt, now, BOOT_POLL_GAP_MS)`；>30s 的墙钟跳变视为从睡眠恢复，重置 `startedAt`/`lastPollAt`、清 `RECOVER_KEY` 并 return，不进入 `maybeRecover()`；下一次真实 15s 从零开始计时。
- `src/main.mjs`：睡眠 gap >90s 时 `lastResumeAt=now` 并 `scheduleResumeAttachWatchdog()`；`recoverRuntime()` 在 30s resume grace 内返回 `deferred`（不立即自动重启）；45s 后仍 `attached:false` 且 cloudmusic 在运行，才自动执行一次 `launchClientInjected()`（若 recovery 正在重启则跳过）。

## 验证

- `npm test` 273 pass（新增 `test/sleep-resume-recovery.test.mjs` 3 条：纯 helper 的 153s/正常 150ms、30s 宽限边界、source 接线）；`npm run build` / `check` / `check:links` 通过。
- 重建后用 source host 启动并 attach 3 插件；通过 CDP 对页面做 35s `Page.setWebLifecycleState:frozen`→`active` 的睡眠型墙钟跳变模拟：`06:39:25.818Z` reload 显示 boot mask，冻结 35s 后 `06:40:01.843Z` mounted、`06:40:03.742Z` plugins loaded 3；此后日志没有「页面长时间未渲染」「页面持续无法渲染」「关闭正在运行」或自动重启；快照 attached=true、attachAttempts=0。上一次 `页面长时间未渲染` 是修复前 `04:17:04.593Z`。
- ⚠ 该冻结模拟的副作用：`Page.setWebLifecycleState('active')` 后 `document.visibilityState` 仍保持 `hidden`（DOM 完整但不再绘制），实测造成客户端白屏；依次尝试 `Page.bringToFront`、再次 active 无效，`Emulation.setFocusEmulationEnabled` 只能临时 visible。最后用 `/api/client/start` 重启到新文档恢复 `visibilityState=visible`、rAF 正常、3 插件 loaded。
- 结论：CDP freeze/thaw 只证明页面侧 wall-clock gap reset 生效（没有 false recover）；**不能**证明 host 侧 30s grace / 45s watchdog 的端到端，也不能替代真实睡眠回归。未再对运行中的 client 使用该模拟。

## 规避与后续

- 机器层面：避免反复 Wake-on-LAN；可在设备管理器中关掉 Realtek 网卡的「允许此设备唤醒计算机」，或调整隐藏的「系统无人值守睡眠超时」/接通电源时不自动睡眠。
- 代码层面：已加 `lastResumeAt` grace 与 45s 挂载 watchdog；仍建议后续把 `attachCDP 端口能连但 /json/list 超时` 的 30s 卡死检测做成更明确的恢复分支并加真实睡眠回归。
