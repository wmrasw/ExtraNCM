# hijacks / startup_script：侦察结论与实现计划

> 来源：recon/notes/hijacks-startup-script.md（子代理侦察，2026-12-08）。
> 说明：§1–§4 为 2026-12-08 的侦察与路线选择（保留历史结论），§6 起为实现与验证；“仅主页面 target”等早期限制已在后续多 target 注入中解除，见 §10。当前状态以 [STATUS.md](../STATUS.md) 为准。

## 1. startup_script（已完成 P1）

- 上游语义：原生在 `onLoadStart`（页面脚本前）对每个主 frame 执行，只有全局、无 `plugin` 对象；
- 我们的实现：运行时 bundle 在 document-start 先安装 `betterncm`/原生桥，再按配置逐条 `window.eval(startup.js)`，全部在页面脚本前；
- 已验证（真机）：`readyState=loading`、`document.body=false`、`betterncm` 已存在、`plugin` 未定义、主入口随后正常加载；
- 只注入启用且非 native 的插件；安全模式跳过；单条失败只告警不阻塞。

## 2. 通用 hijacks：路线选择

| 路线 | 说明 | 状态 |
|---|---|---|
| A. CDP Fetch 响应改写 | 唯一语义等价（保留 4 种动作/版本区间/URL 前缀）；CEF91 是否暴露 Fetch 域**未验证** | **首选，先做可行性实验** |
| B. webpackJsonp 延迟绑定/Proxy | v3 同类；实测零规则 passthrough 也白屏，根因未完全确认 | 备选，需 bisect |
| C. 模块工厂包装 + 导出级 patch | 只覆盖导出级钩子（如歌词管线），不能替代函数体内改写 | 受限 |
| D. 页面侧 script 拦截 | 只能覆盖懒加载 chunk，会漏 app.html 的 parser-inserted 脚本 | 不推荐 |

## 3. 关键工程结论

- v3 的 hijack 引擎**不能照抄**：不读 version_range、只支持 replace/wrap-export、wrap-export 因导出 helper 不可重定义而不可用、无 dry-run；
- 我们补 dry-run（离线读 ntpk 校验片段唯一性/语法 + 在线 fetch 实际 chunk 文本校验，不写回）；
- 客户端事实：运行包 COMMITHASH=83304b1、1411 条目；`orpheus.ntpk` 100 字节签名头 + 明文 ZIP；两条内置规则片段命中数与 v3 记录一致；
- 版本门要分层兜底（APP_CONF 在某些版本缺失，v3 已记录矛盾）；
- （2026-12-08 侦察时）CDP 只覆盖主页面；桌面歌词/迷你播放器/播放页 subApp 是独立窗口。后续 loader 已实现多 target 注入（见 §10），此处保留当时结论。

## 4. 阶段计划

1. **P0**：离线规则格式 + 漂移守卫（读 ntpk 检查片段唯一性/语法）；
2. **P1**：startup_script（已完成）；
3. **P2**：Fetch 响应改写可行性实验 —— **已完成，结论：不可行**。
   - CDP Fetch 能拦截 http/https（含本地 host、网易静态资源），但**看不到 `orpheus://` chunk**（Request/Response 两个阶段均 0 命中）；
   - `Network.setRequestInterception` 同样只看到 http(s)；
   - 但 **`Network.getResponseBody` 可以读取 orpheus:// chunk 正文**（app.chunk 5.38MB 实测），所以在线 dry-run / 规则校验可行；
   - 因此 hijack 需回到路线 B/C（webpackJsonp 最小 bisect / 模块工厂包装）或客户端内其他注入通道；
4. 若 Fetch 不可用 → 回到 webpackJsonp 路线做最小 bisect（V0→V3），确认白屏根因后再决定（最终未走 B/C，改用路线 E：CDP Debugger 脚本改写，见 §6）；
5. 规则数据化 + 诊断（应用/跳过/未命中三态） + 一键关闭。

## 5. 风险

- 白屏（v3 已复现，必须有开关与 dry-run）；
- 性能（v3 modulesSeen 4.5M 的教训 → 限制扫描量）；
- 客户端/前端热更（规则需按 COMMITHASH 记录）；
- startup_script 与插件加载的全局污染（隔离 try/catch + 失败告警）。

---

## 6. 最终实现（2026-12-08）：CDP Debugger 脚本改写（路线 E）

### 路线结论

- CDP Fetch 无法看到 `orpheus://` chunk（已实验：Request/Response 阶段 0 命中）→ 路线 A 不可行；
- webpackJsonp 拦截（v3 同类）有白屏风险，未采用；
- **采用 CDP Debugger**：在 chunk 执行前暂停、读取源码、应用规则、`setScriptSource` 后恢复执行——语义上等价于上游“改写响应体”，且不触碰 webpack。

### 实现链路

1. 插件 manifest 的 `hijacks` 由 host 扫描（版本区间 → URL 前缀 → 动作）；
2. loader attach 后：`Debugger.enable` + 按规则 URL 前缀 `setBreakpointByUrl({urlRegex:'^前缀', lineNumber:0})`；
3. 页面加载 chunk 时在首行暂停 → `Debugger.getScriptSource` → 引擎应用规则 → `Debugger.setScriptSource` → `Debugger.resume`；
4. 命中记录 `slug::id`：`/api/hijacks` 暴露 `{enabled, rules, applied, errors, scripts}`，页面侧 `betterncm.app.getSucceededHijacks()` 返回 applied 数组；
5. 版本门禁：规则版本区间与客户端版本比较（支持 `>=`/`<=`/`>`/`<`/`=`、空格 AND、`^`/`~`）；
6. 动作：`replace`（字面量全量）、`regex`、`append`（插在 sourceMappingURL 之前）、`prepend`。

### 真机验证（3.1.41.205564）

- 实验：41 个 chunk 全部可暂停并 `setScriptSource`，页面正常（无白屏）；
- 测试插件 hijack：`prepend window.__HIJACK_PROBE__` 成功执行（值为 1），`#root` 正常、插件全部加载；
- `/api/hijacks` → `applied:['hijack-probe::probe-prepend']`，`errors:[]`；
- `betterncm.app.getSucceededHijacks()` 返回同一数组。

### 已知限制 / 后续

- 首次注入需要一次页面 reload：框架 attach 后尽早自动 reload 一次；早期曾在版本明确后再补一次，已在 §8 修正为只保留一次 bootstrap reload；
- （历史限制，已解决）2026-12-08 时只覆盖主页面 target；播放页 subApp、桌面歌词等独立窗口当时需要多 target 注入。当前 loader 已自动发现并注入额外 `/pub/*.html` target，并对每个 target 安装 runtime 与 hijack，见 §10；
- 规则在插件启用/禁用后需重载页面更新 breakpoint 集合（v1）；
- `append` 位于 sourceMappingURL 前；如无 sourceMappingURL 则追加末尾；
- 性能：仅对规则 URL 前缀设置断点，无规则时零开销；app.chunk ~5.3MB 读取一次可接受。

### 与 v3 的差异

- 不采用 webpackJsonp 访问器/合成模块，避免白屏；
- 保留上游语义的版本区间/URL 前缀/四种动作；
- 补了 v3 缺少的 dry-run 基础（输出 applied/errors，可对比页面状态）；
- `getSucceededHijacks` 不做假数据，只有源码真的变化才记录。

---

## 7. v3 builtin 规则与真实插件验证（2026-12-08）

### v3 `rule: builtin:*` 兼容

RefinedNowPlayingNext 3.0.2 的 manifest 使用 v3 语法：

```json
"hijacks": {
  ">= 3.1.11": { "module:redux-dispatch-hook": { "type": "replace", "rule": "builtin:redux-dispatch-hook" } },
  ">= 3.1.0":  { "module:lyrics-pipeline": { "type": "replace", "rule": "builtin:lyrics-hook" } }
}
```

处理方式：

- host 把 `builtin:` 解析为 `data/hijack-builtins.json` 中的等价 from/to（独立实现，未复制 v3 代码）；
- v3 的 `module:*` 目标映射到具体 chunk 前缀（redux → vendors~app~subApp；lyrics → app.chunk/subApp.chunk），避免全量扫描；
- 这样既支持 v3 插件，又不破坏 v2 的 URL 前缀规则。

### 关键修复：暂停看门狗

首次 RNP 测试出现客户端半挂起（侧栏渲染、主区空白、CDP 无响应）：Debugger 暂停后某个 CDP 调用未返回，页面一直停在断点。

修复：

- 每次暂停设置 15s watchdog，超时强制 `Debugger.resume`；
- `getScriptSource`/`setScriptSource`/`resume` 分别加 5s/15s/2s 超时；
- 暂停处理中不再做异步版本探测；
- 超时/失败记录到 `/api/hijacks` 的 errors，页面继续启动。

### 真实插件结果：RefinedNowPlaying 3.0.2

- 从市场安装（sha256/大小校验通过）；
- hijack applied：`RefinedNowPlaying::builtin:redux-dispatch-hook`、`RefinedNowPlaying::builtin:lyrics-hook`；
- 页面正常：`#root` 2 个子节点、`bodyText≈2475`、4 个插件加载；
- `window.rnpDispatchHook` / `window.onProcessLyrics` 均为 function；
- RNP 的 hijack 失败提示（`#refined-now-playing-hijack-failure-notice`）未出现；
- 测试后已从市场卸载（移动到 `_uninstalled`）。

结论：**scope-preserving 的 Debugger 改写避开了 v3 的 new Function 闭包问题**，真实 3.x 插件可以工作。

## 8. 启动 reload 策略（2026-12-08 修正）

- 问题：之前 attach 后 reload 一次、版本已知后再 reload 一次，用户会看到“界面加载完成 → 白屏 → 自动加载一次”。
- 修正：**只保留 attach 后尽早的一次 bootstrap reload**（约启动后 1s，UI 尚未稳定），删除版本已知后的第二次 reload；
- 回退机制：暂停时惰性读版本（2.5s 超时）；若某次启动没有命中规则，只记录诊断，不再二次 reload；
- 真机验证：日志只有一次 `hijack bootstrap: reloading once (early...)`，RNP 两条 hijack 均应用，页面正常。

## 9. 启动遮罩细节（2026-12-08）

- 遮罩存在期间给 `html/body` 注入深色背景（`!important`），避免底层页面仍是白色；
- 移除条件：`#root` 有子节点 + `document.readyState === 'complete'` + body 文本非空，且 runtime 已释放插件加载 hold；
- 插件加载期间保持遮罩，显示 `正在加载插件 n/N…`；等待插件 onLoad Promise（最多 3s 收尾）+ 250ms 视觉稳定后再淡出；
- 30s 兜底释放 hold，避免插件加载卡死时遮罩永久停留；
- 满足后再等双 rAF + 260ms，才开始 220ms 淡出；淡出完成才移除遮罩和深色背景；
- 12s 兜底自动隐藏；页面 reload 时重新创建；
- 验证日志：mask shown → reload → mask shown → mounted → mask hidden（无异常）。

## v2 策略（2026-12-14）

- v1 插件继续使用历史 `hijacks`，权限仅提示，不强制拦截；
- v2 插件必须同时在 manifest 声明 `permissions: ["client.hijack"]` 与 `hijacks`；未声明时校验失败/loader 忽略；
- 安装/更新和插件详情显示高风险警告；v1 声明可在扫描阶段静态发现；
- 客户端更新后规则可能失效；优先使用 ctx 正式 API。

---

## 10. 多 target 与当前状态（2026-12-15 补记）

- **多 target 已实现**：loader 每约 3 秒发现其它 `orpheus://.../pub/*.html` page target（排除 `crashrestore`、devtools），对每个额外 target 注入运行时并安装 hijack（`src/loader/index.mjs` 的 `attachExtraTarget`、`installHijack`、`startExtraDiscovery`）；额外 target 带 `extraTarget` 标记，boot mask 对其跳过，避免误触发全局 recover（见 [incidents.md](../quality/incidents.md)）。因此 §3/§6 中“只覆盖主页面 target”的限制已不适用；`/api/hijacks` 汇总主页面与额外 target 的应用状态。
- **验证范围**：§6–§9 的真机验证（41 个 chunk 可暂停改写、RNP 3.0.2 两条 builtin 规则、一次 bootstrap reload、遮罩）记录于 2026-12-08 / 3.1.41.205564；多 target 注入在后续版本实现；`/api/hijacks` 与诊断页 Hijack 卡片展示应用状态。不同客户端版本/额外 target 的 chunk 结构与规则命中未逐一验证。
- **风险仍然存在且不因多 target 消失**：
  - **高风险**：hijack 直接改写客户端内部脚本，可能导致白屏/半挂起；必须保留暂停看门狗、超时与一键关闭/恢复（`Debugger.disable` + reload / 恢复流程）。
  - **强版本耦合**：规则按客户端版本区间、chunk URL 前缀与源码片段匹配，客户端更新/热更后可能失效或命中错误位置；两套内置规则片段与 v3 记录一致也只代表已验证版本。
  - **不保证跨客户端**：不承诺跨客户端版本/跨页面 target 可用；只有真实客户端 + 对应版本验证过的规则才可宣称可用，其余按实验性/需验证处理。
  - **v2 约束**：v2 插件必须同时声明 `permissions: ["client.hijack"]` 与 `hijacks`；安装/更新与插件详情展示高风险警告；优先使用 `ctx.*` 正式 API。
- **当前实现参数（`src/loader/index.mjs`）**：暂停看门狗 20s；`getScriptSource` / `setScriptSource` / `resume` 超时分别约 4s / 8s / 2s；§7 记录的 15s / 5s / 15s / 2s 为当时值。
- 当前状态以 [STATUS.md](../STATUS.md) 为准；权限与校验见 [permissions.md](../plugin/permissions.md)、[spec-v2.md](../plugin/spec-v2.md)；多 target 注入边界见 [incidents.md](../quality/incidents.md)。
