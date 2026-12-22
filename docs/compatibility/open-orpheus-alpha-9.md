# Open Orpheus 兼容层兼容性记录（ExtraNCM 1.1.5 → 1.1.9 + adapter 0.1.0-alpha.8 → 0.1.0-alpha.13）

> 日期：2026-12-20 19:42 – 2026-12-22 13:20（Asia/Shanghai）
> 环境：Windows x64 · Open Orpheus 0.22.3 / Electron 45.7.0 · payload 3.1.44.205670 · ExtraNCM 1.1.9 安装版 · adapter 0.1.0-alpha.13（第 1 轮基线跑于 alpha.7，v1 修复进入 alpha.8，RNP/comment-filter 修复进入 alpha.9；第 16–24 轮已升级到 1.1.8 + alpha.12，随后 1.1.9 + alpha.13 发布并继续验证）
> 范围：当前用户 profile 的 5 个基线插件 + 第 15 轮加测的 4 个插件（共 9 个）；这是 Open Orpheus 兼容层实验矩阵，不是官方客户端 1.1.9 的 `COMPATIBILITY.md` 结论。正式摘要见 [COMPATIBILITY.md](../../COMPATIBILITY.md) 的「Open Orpheus 兼容层（独立实验）」段。

## 方法与边界

- 官方 `npm run compat:isolated` 走官方客户端 host，不能直接套给 OO；本轮的隔离方式是：`POST /api/open-orpheus/action {action:"set-plugin-enabled"}` 把其余插件禁用，触发 OO reload，等 `overview.injection.loaded` 只剩目标插件后，通过 CDP 探测页面、`/api/open-orpheus/action {action:"open-config"}` 打开 onConfig，再恢复全部 5 个启用。
- 每种隔离状态都核对 `loaded` 精确匹配、`runtimeErrors`、`preloadErrors`、onConfig 挂载状态与关键 DOM/全局标记；最后确认 5/5、`disabled=[]`、`runtimeErrors=[]` 恢复。
- 全量同装只算 smoke，不把共存状态下的结果当作单插件结论；当前 5 个都做了隔离。
- 已知插件侧旧错按原样记录，不在兼容层打插件补丁（如 TinyNCM 的旧 `skin.ls.css` 404）。

## 第 1 轮结果总览

| 项 | 结果 |
| --- | --- |
| 全量加载 | **5/5**：MaterialYouTheme v1.0.4、TinyNCM 1.0.3、advanced-playbar 1.3.0、ncm-better-mv 1.2.0、ncm-comment-filter 0.2.5 |
| 加载错误 | `runtimeErrors=[]`、`preloadErrors=[]`、`errorCount=0`；全量恢复后同样为 0 |
| 单插件隔离 | **5/5** 都能只 loaded 1/1，无 source/onLoad/runtime error；逐次禁用→启用→reload 成功 |
| onConfig 配置页 | **5/5** `已加载 · 配置界面已挂载`，`modal.width=640`；标题分别 `Material You · 设置`、`TinyNCM · 设置`、`AdvancedPlayBar · 设置`、`BetterMV · 设置`、`NCMCommentFilter · 设置` |
| 恢复 | 全部启回后 loaded 5、disabled=[]、runtimeErrors=[] |
| 播放 / 基础功能 | MaterialYou 主题生效；AdvancedPlayBar 播放栏样式存在；BetterMV 打开 MV 页渲染；NCMCommentFilter 面板/全局存在 |

### 逐插件

| 插件 | 版本 | 隔离加载 | 配置页 | 关键断言 / 功能探测 | 本轮结论 |
| --- | --- | --- | --- | --- | --- |
| MaterialYouTheme | v1.0.4 | PASS | PASS | body `material-you-theme` + `md-light`、`#md-token-override`、`#md-theme-setting-btn`、`window.mdThemeType=string` | PASS（主题/设置入口/配置） |
| TinyNCM | 1.0.3 | PASS | PASS | `.tinyNCM-Font` 存在；`.tinyNCM-Colors` 为 0 | PASS（配置/字体）；颜色区为已知 `skin.ls.css` 404 插件侧问题，与官方矩阵一致 |
| advanced-playbar | 1.3.0 | PASS | PASS | 播放后 `#apb-style`、`window.__advancedPlayBar`、`#page_pc_mini_bar` 存在；全量时底部播放栏、封面、控制按钮可见 | PASS（加载/配置/播放栏渲染） |
| ncm-better-mv | 1.2.0 | PASS | PASS | `#bmv-style`、`window.__betterMv`、4 个 `bmv-icon*`；`__betterMv.open()` 打开 MV 页（DOM 出现 bmv view，3D 场景渲染，截图已留）并可 close 返回主界面 | PASS（加载/配置/打开 MV）；对齐包未测 |
| ncm-comment-filter | 0.2.5 | PASS | PASS | `#ncmcf-comment-filter-style`、`#ncmcf-comment-filter-panel`、`window.NCMCommentFilterApi`、`window.NCMCommentFilter` | PASS（加载/配置/面板存在）；评论过滤与黑名单功能待测 |

注：隔离 `advanced-playbar` 时 body 上没有 `apb-active` 是预期——该 class 由 MaterialYouTheme 添加，不是 APB 自己的加载失败标记。

## 发现与修复（兼容缺口）

### 1. v1 fs.readFile 缺失 → 已补，BetterMV 场景预览恢复（已进入 0.1.0-alpha.8）

修复前在 live OO 页面中 `typeof` 探测得到：

- 有：`betterncm.app.getDataPath`、`betterncm.fs.exists/mkdir/writeFileText/readFileText/readDir/remove/rename/mountFile`、`betterncm.ncm.*`、`betterncm.host.net`。
- 缺失：`betterncm.fs.writeFile`、`betterncm.fs.readFile`、`betterncm.fs.unzip`、`betterncm.app.exec`（当时为 `undefined`）；`betterncm.app.readConfig/writeConfig` 也不在对象上，AdvancedPlayBar 有 localStorage fallback，所以未造成加载失败。

静态扫描 `ncm-better-mv` 源码可见它会调用 `betterncm.fs.writeFile/readFile/unzip`（对齐包/模型读写、预览资源）和 `betterncm.app.exec`（Python 对齐、OBS 等）。

已确认的用户可见影响：打开 `ncm-better-mv` 设置 → 「场景」预览缩略图为空白灰块。修复前 DOM 里 132 个 `<img>` 的 `src` 为空，部分 CSS 变量为 `url("undefined")`；插件 `VI()` 用 `betterncm.fs.readFile(path).arrayBuffer()` 读 `previews/*.webp`（当时该 API 为 `undefined`）。插件包内确有 48 个 `previews/*.webp`，且 `betterncm.fs.mountFile(path)` 能返回 23,031 字符的 data URL（`data:image/webp;base64,…`），说明文件存在、bridge 能读，缺的是 `readFile` wrapper。

**修复（2026-12-20，adapter 源码 commit `c731c00`，进入 0.1.0-alpha.8）**：按官方 `src/page/runtime/betterncm.js` 的 v1 契约（`readFile` 返回 `Promise<Blob>`），在 `plugin/bootstrap-multi.js` 加 `dataUrlToBlob` 与 `fileSystem.readFile(p)`：

- 复用现有 `bridgeRequest('mountFile', [String(p)])` 的 data URL → `atob` → `Uint8Array` → `new Blob([bytes])`；未改 main 进程、未扩大 bridge 白名单。
- 实机：重载新注入 `at=2026-12-20T12:05:12.501Z`，loaded 5、`errorCount=0`、`runtimeErrors=[]`；`readFile(".../previews/aurora.webp")` 返回 17,256 B Blob，前 4 字节 `82,73,70,70`（RIFF）。
- 修复后 BetterMV 设置：131 个 `<img>` 中 62 个 `src` 为 `blob:`，130 个 `naturalWidth>0`；4 张场景封面已显示（截图 `runtime/oo-compat/screens/bettermv-config-after-readfile.png`）。
- adapter `npm test` 14 pass（新增 `test/bootstrap-readfile.test.mjs`）；当时本地安装的兼容层目录已临时替换 `bootstrap-multi.js`。
- 详见 adapter `docs/readfile-evidence.md`。

**后续（2026-12-20，adapter 源码 commit `72f6134`，进入 0.1.0-alpha.8）**：已按官方 v1 语义补 `fs.writeFile`、`fs.unzip`、`app.exec`，并把 ZIP 解析抽到 `plugin/zip-utils.mjs`：

- `fs.writeFile`：string → `writeFileText`；Blob / ArrayBuffer / ArrayBufferView → base64 bridge → main 临时文件 + rename；768 MiB 上限；无效内容 `false`。
- `fs.unzip(zip, dest?)`：默认 `<zip>_extracted/`；`safeEntryRel` 拒绝绝对路径/盘符/`..`；上限 64 MiB 压缩 / 4096 entries / 单文件 64 MiB / 解压总计 256 MiB。
- `app.exec(cmd, elevate, showWindow)`：`child_process.exec`、`windowsHide: !showWindow`、`maxBuffer` 1 MiB、stdout/stderr drain、无 timeout、spawn 即 `true`、异常 `false`；`elevate` 与官方一样忽略。
- 实机（最终 restart 后注入 `at=2026-12-20T12:18:13.204Z`）：三层 API 均为 function；writeFile 的 string/Blob/Uint8Array/ArrayBuffer 与 invalid=false 全通过，嵌套新目录自动创建；fixture zip 解压内容/字节正确、zip-slip 被拒；`app.exec("cmd /c echo exec-ok> …")` 返回 true 并写入文件。loaded 5、`errorCount=0`、`runtimeErrors=[]`。
- adapter `npm test` **19 pass**（新增 zip-utils 2 + bootstrap API/limit 3）；已加入 pack RUNTIME_FILES。

仍未点「下载（约 490 MB）」，所以 BetterMV 对齐包的完整外部 Python 流程未实跑（fixture 级 write/unzip/exec 已验）。`betterncm.app.readConfig/writeConfig` 仍未补（AdvancedPlayBar 有 localStorage fallback，目前未造成失败）。

### 2. TinyNCM 颜色区：已知环境差异，非新回归

OO 0.22.3 的旧资源路径 `orpheus://orpheus/style/res/less/default/css/skin.ls.css` 返回 404，TinyNCM 的 `.tinyNCM-Colors` 未创建。官方客户端 1.1.5 上同样是插件侧已知问题；本轮不作为 OO 适配器缺陷。

### 3. 尚未覆盖（不能当作通过）

- `ncm-comment-filter`：刷新黑名单与真实账号黑名单命中未测（账号黑名单为空；已用合成黑名单验证隐藏/恢复）；回复层隐藏未测；
- `ncm-better-mv`：对齐包下载/安装/删除（需 490 MB）、OBS 输出；
- `advanced-playbar`：不透明度已测；其余设置（主题色、进度条动效等）未逐项覆盖；
- `TinyNCM`：隐藏组件、自定义屏蔽、字体修改写入后的实际效果；
- 未装的 in-scope 插件（BGEnhanced 0.3.8、daily-recommend-history-30 2.2.1、RefinedNowPlayingNext 3.0.2）以及 AppleNowPlaying 0.6.0 的状态。


## Alpha 0.1.0-alpha.8 发布与回归

- 2026-12-20T12:29:16Z 发布 adapter `v0.1.0-alpha.8`：zip 62,441 B / 18 files / sha256 `1a1df4484ecedc869595ee1413d8953f9ebbeb04c596c9db46542e53daeb200c`；manifest 2,069 B；含 `zip-utils.mjs`。
- 修复后隔离回归：5/5 单插件 loaded 1/1，5/5 onConfig 已挂载，最终恢复 loaded 5。运行中前 4 个隔离为 0 runtimeErrors；快速连续 reload 10+ 次后，网易云首页接口返回 405「操作频繁，请稍候再试」，产生 3–6 条 `unhandledrejection: [object Object]` 的 `responseError`。用 CDP `addScriptToEvaluateOnNewDocument` 抓到完整 reason 为网易云 `responseError`（非兼容层代码）；等待约 120s 后普通 reload：`errorCount=0`、`runtimeErrors=[]`、loaded 5。
- 真实 490 MB BetterMV 对齐包下载流程仍未跑（fixture 级 write/unzip/exec 已通过）。


## 第 2 轮功能测试（2026-12-20 20:47–20:58 CST）

### advanced-playbar 1.3.0：设置控件生效 ✓

- 通过管理器 `open-config` 打开 `AdvancedPlayBar · 设置`，`已加载 · 配置界面已挂载`；配置页有 6 个 range（其中 4 个 APB 设置：不透明度/毛玻璃/光晕强度/动画时长）。
- 用页面内 range input 把「播放栏不透明度」从 0.1 调到 0.5（`input` 事件）：`__advancedPlayBar.state.opacity` = 0.5，播放栏 computed `backgroundColor` 从 `rgba(0, 0, 0, 0.1)` 变为 `rgba(0, 0, 0, 0.5)`；随后恢复 0.1，`state.opacity=0.1` 且 computed 回到 `rgba(0, 0, 0, 0.1)`。
- 交互后 `window.__EXTRANCM_OPENORPHEUS_RESULTS__.runtimeErrors=[]`；`advanced-playbar` 配置页内容/链接显示正常。

### ncm-comment-filter 0.2.5：面板/开关/实际隐藏 ✓

- 在 `Futurism`（全部评论 8；7 张 `tid_comment_card` 已加载）的 vinyl 评论区：`NCMCommentFilter.getState()` = `ready`，`accountId=4940968469`，`blacklistSize=0`，`enabled=true`；面板可见（«已同步 0 位黑名单用户 / 本页隐藏 0 条评论»），过滤 checkbox 为勾选。
- 勾选切换：关闭后 `enabled=false`、`localStorage["ncmCommentFilter.enabled"]="0"`；再打开 `enabled=true`、值为 `"1"`；已移除临时 key，恢复默认开启状态。
- **实际隐藏验证（合成黑名单，不改真实账号）**：保留原 controller，destroy 后用 `NCMCommentFilterApi.createController(window, {sourceFactory})` 启动一个假 source（accountId 4940968469，黑名单 Set 含第一条评论作者 `495740520`）。`state=ready`、`blacklistSize=1`、`hidden=1`，第一张 `tid_comment_card` 带 `ncmcf-comment-hidden`，面板变为 «已同步 1 位黑名单用户 / 本页隐藏 1 条评论»。随后 destroy 并新建默认 controller：`state=ready`、`blacklistSize=0`、`hidden=0`，7 张卡片恢复显示。真实账号黑名单未改。
- **更正上一轮结论**：上一轮是先用 `betterncm.ncm.next()` 播放 `BSPower Explosion`（确实选了歌），再点底部封面进入 vinyl 评论区；当时评论列表 10+ 秒骨架屏，禁用 comment-filter 后仍然如此，因此曾推测为 OO 上游评论加载问题。随后在 `Futurism`（8 评论）复查已正常加载 7 张卡片，说明该判断不成立，撤回“上游缺陷”的结论；当时更像曲目/临时状态问题，尚不能稳定复现。
- 截图：`runtime/oo-compat/screens/comment-filter-verified.png`（评论列表正常 + 面板）；早先骨架屏现场见 `comment-filter-active.png`。

### 状态

- 第 2 轮结束后恢复 loaded 5、`disabled=[]`、`runtimeErrors=[]`、comment filter enabled=true、APB opacity=0.1；无遗留测试配置。


## 第 3 轮：RefinedNowPlayingNext 3.0.2 hijack（2026-12-20 21:07–21:10 CST）

- 现象：安装 RNP 3.0.2 后管理器 `reload` 页面，RNP `loaded=true` 但显示 `Hijack 错误：Refined Now Playing Next 无法正常工作…请重启网易云以修复此问题`。
- 根因：OO adapter 只在 `activate()` 调 `readHijackConfig()` 并缓存 `hijackConfig`；管理器安装插件后只是 reload 主页面，不会重新激活 adapter。安装后 reload 时 `hijackConfig` 还是安装前的 `null`（日志：12:18 最后一条 `hijack config {"mode":"none"}`；13:07 安装 RNP 后 reload 没有新的 hijack config）。因此 manifest `hijacks` 没被选，RNP 的 `redux-dispatch-hook` / lyrics hook 没应用，RNP 自己报 Hijack 错误。
- 验证：调用 `/api/open-orpheus/action {action:"restart"}` 后激活日志 `hijack config {"mode":"startup","manifestRules":true,"rules":2,"skipped":0}`，选中 2 条 RNP 规则；`hijackRulesSelected=2`、`hijackRuleApplied=1`（`redux-dispatch-hook` `urlSeen=true/fromMatched=1/applied=1`；`orpheus://orpheus/pub/core` 规则 `urlSeen=false`，与旧 PoC/官方同等结果）。loaded 5、errorCount=0；`rnpDispatchHookCalls` 43，`#rnp-view=1`，body class 含 `refined-now-playing`，Hijack 错误消失；RNP 播放页截图 `runtime/oo-compat/screens/rnp-after-restart-playing.png`。
- 结论：不是 RNP 自身 bug，它的报错是真的（必要 hijack 没应用）；当前需要**完整重启 Open Orpheus**（管理器「重启客户端」/ `/api/open-orpheus/action restart`），`重载客户端页面` 不够。属于 OO adapter 的 hijack 配置快照只在 activation 读取的流程缺口：应在安装/更新/卸载带 hijack 的插件后完整重启 OO，或让 reload 重新读 hijack config。
- 附带观察（未确认）：RNP hijack 生效并重启后，`ncm-comment-filter` 面板报 `读取黑名单不可用：无法唯一识别网易云黑名单接口`（`captureWebpackRequire` 后 `require.m` 中 `api/blacklist/get` 匹配 0）；此前 hijack 未生效时为 ready。可能是 RNP hijack/模块状态与 comment-filter 扫描的交互，也可能是当前 RNP 页尚未触发必要模块加载，待查。

## 第 4 轮：RNP now-playing 歌词颜色/进度条（2026-12-20 21:18–21:29 CST）

- 现象（官方 ExtraNCM vs OO 同一首 `Clumsy thoughts`）：官方歌词色 `rgb(237,231,109)`；OO 是默认深色 `rgb(30,30,34)`；OO 时间文字还在，但 `.rnp-amll-progress-slider .inner` 的 computed background 是 `rgba(0,0,0,0)`、`.thumb` 透明，进度条不可见。
- 根因：RNP 3.0.2 读 `.n-single .cdimg img` 画 canvas → `getImageData` 取色，写 `--rnp-accent-color-shade-*`；OO 的 coverCors 适配选择器没有该图片，`crossOrigin=null`，canvas 被 taint 抛 `SecurityError`，派生 accent 变量全部为空。歌词色和进度条 CSS（`rgba(var(--rnp-accent-color-shade-2-rgb), .22)`）都依赖这些变量 → 一因两果。
- 修复（adapter commit `8c8ffd4`，待发版）：`COVER_IMAGE_SELECTOR` 追加 `.n-single .cdimg img`；另修“已注入后的普通 reload 丢失 hijack”（`hijackRuleApplied:null` 且 RNP 再报 Hijack 错误）：`watchForReload` 的 reload 分支在 `hijackConfig.enabled` 时置 `hijackStarted=false`，下一 tick 重新 attach → addScript → reload 一次。
- 实测：重启后先 reload 一次（验证重新 arm）：`hijackRulesSelected=2`、`hijackRuleApplied=1`、errorCount=0、无 Hijack 错误；`.n-single .cdimg img` `crossOrigin=anonymous` 且 canvas getImageData 成功；`coverCors {candidates:104, rewritten:1, crossOriginSet:5, loaded:1, errors:[]}`。同首 Clumsy thoughts 的 OO accent 为 `rgb(237,231,101)`（官方 237,231,109，同色系；细小差异疑为不同 Chromium 图像解码/量化），歌词同值，slider inner `rgba(237,231,101,.22)`、thumb 可见；切换 `On And On!!` 取色为 `rgb(255,255,255)`，切回 Clumsy 黄色。截图 `runtime/oo-compat/screens/rnp-fixed-clumsy.png`。
- 备注：修复后第一次 restart 注入时出现过 1 条 `ResizeObserver loop completed with undelivered notifications.` runtimeError，随后 reload/打开 RNP 页 errorCount=0；未确认来源。adapter `npm test` 21 pass（新增 coverCors RNP 选器 + reload 重新 arm 2 项）。
- 发布状态：这些修复已随 adapter `0.1.0-alpha.9`（2026-12-20T13:43:42Z）发布，见下方「Alpha 0.1.0-alpha.9 发布」。

## 第 5 轮：comment-filter 在 RNP hijack 下黑名单识别失败（2026-12-20 21:40–21:45 CST）

- 现象：RNP hijack 生效后 `NCMCommentFilter.getState()` 为 `error`（`读取黑名单不可用：无法唯一识别网易云黑名单接口；请刷新重试，仍失败时反馈适配`），`accountId=null`；`refresh()` 无效。hijack 未生效时曾 ready。
- 排查：`captureWebpackRequire` 成功（`require.m` 2156 项 / `require.c` 1861 项），但 `findBlacklistBinding(require.m)` 在 0 个 factory 的 `Function.prototype.toString` 文本里找到 `/api/blacklist/get`。
- 根因：startup hijack 会把所有已 push 的 webpack factory 替换成薄 wrapper（`hijackModuleWrapped` 约 2150–2163 个）；wrapper 的 `Function.prototype.toString` 不再是原模块源码，comment-filter 用 `Function.prototype.toString.call(factory)` 扫描 `/api/blacklist/get` 的 `findBlacklistBinding()` 匹配为 0。
- 修复（adapter commit `c92339f`）：`startup-hijack-template.js` 给 wrapper 保留 `__ooOriginal = orig`，并安装仅对带 `__ooOriginal` 的 wrapper 生效的 `Function.prototype.toString` 代理（返回原 factory 源码，其余走原生实现）。
- 实测：restart 后 `hijackRuleApplied=1`、`__OO_HIJACK_ORIG_TOSTRING_CALLS__=4309`、`hijackModuleWrapped=2163`、blacklist 源码匹配=1，`cf {state:ready, accountId:4940968469, blacklistSize:0}`；再做普通 reload 后 `origCalls=2153`、`hijackRuleApplied=1`、`cf` 仍 ready、errorCount=0、无 Hijack 错误。adapter `npm test` **22 pass**。

## Alpha 0.1.0-alpha.9 发布

- 2026-12-20T13:43:42Z 发布 adapter `v0.1.0-alpha.9`：zip 63,053 B / 18 files / sha256 `810d0c0c8598f3069fa3fc025e1d19bc4204e61a26297c7d80556f4ff1ddb8e8`；manifest 2,069 B。Release：https://github.com/wmrasw/ExtraNCM-OpenOrpheus/releases/tag/v0.1.0-alpha.9
- 含 `8c8ffd4`（RNP coverCors `.n-single .cdimg img` + reload hijack 重新 arm）与 `c92339f`（hijack wrapper 保留原 factory toString）两个修复；release commit `f1dbf5b`。
- 本机用 alpha.9 zip 覆盖安装 + restart：overview `adapter=0.1.0-alpha.9`、loaded 5、errorCount=0；`NCMCommentFilter.state=ready`（accountId 4940968469，blacklistSize 0）、hijackRuleApplied=1；确认 alpha.9 安装包本身包含全部修复。

## 第 6 轮：TinyNCM 1.0.3 功能测试（2026-12-20 21:45–21:47 CST）

- 通过 `open-config slug:TinyNCM` 打开：`TinyNCM · 设置` / `已加载 · 配置界面已挂载`，modal 640×172，展开后有「网易云精简 / 字体修改 / 颜色修改」三块。
- **预设隐藏（网易云精简 → 顶栏 → 网易云Logo，`#topArea`）**：checkbox 0→1 时 `localStorage...minify["#topArea"]=1`、`.tinyNCM-Minify` 生成 `#topArea{display:none;}`、computed display=`none`；再点 1→2 → `opacity:0`、display回 `flex`；点回 0 → CSS 清空、display/opacity 回 `flex/1`。
- **字体修改**：在 `.u-txt` 输入 `Courier New` 并触发 keyup：`localStorage...font={"fontFamily":"Courier New"}`、`.tinyNCM-Font` 生成 `font-family:'Courier New' !important`、`#topArea` computed font=`"Courier New"`（baseline 是微软雅黑…）；清空后 CSS 清空、computed 字体恢复。
- **自定义屏蔽**：用「手动添加（高级）」+ 临时 stub prompt 返回 `#topArea`，生成 `custom=[{"selector":"#topArea","mode":0,"text":""}]` 且 `.tinyNCM-Minify` 追加 `#topArea{display:none;}` / display `none`；点击该自定义项 checkbox 后 custom=`[]`、display 回 `flex`。
- **收尾**：关闭 config，恢复四个 tinyncm localStorage baseline，reload 后 loaded 5、errorCount=0、`NCMCommentFilter.state=ready`、hijackRuleApplied=1、configHost 已关闭。未测：「颜色修改」与「选择自定义屏蔽项」鼠标选点；本轮无新兼容 bug。
- 原始数据：`runtime/oo-compat/tiny-test-evidence.json`。

## 第 7 轮：管理器把 RNP 的 Hijack 显示成「未应用」（2026-12-20 21:50–21:58 CST）

- 截图现象：Open Orpheus 模式下 RefinedNowPlayingNext 详情显示「运行状态 已加载」「Hijack 未应用」。
- 事实：adapter `alpha-results.json` 为 `hijackRulesSelected=2`、`hijackRuleApplied=1`、`hijackRuleStats["RefinedNowPlayingNext::redux-dispatch-hook"].applied=1`；页面 `window.__OO_HIJACK_RULE_APPLIED__=1`。hijack 实际已应用，是 manager 误报。
- 根因：`buildOpenOrpheusManagerSnapshot()` 的 OO snapshot 把 `hijacks` 写死为 `{applied:[],errors:[]}`，插件行写死 `hijackCount:0`（也没有 hijackRanges）；`readOpenOrpheusOverview` 从未把 adapter 的 `hijackRuleStats` 映射出来。UI 用 `hijackStatus.applied.filter(k => k.startsWith(slug+"::"))` 判断，因此永远为空。
- 修复（`src/host/open-orpheus-host.mjs`，待重装/重启 host 后生效）：新增 `hijackManifestInfo(meta)` 计算声明数/区间并放入 v1ManifestExtras；`readOpenOrpheusOverview` 增加 `hijack {rulesSelected, applied, errors}`（取 `hijackRuleStats` 中 `applied>0` 的 key）；snapshot（仅 attached 时）映射 `hijacks.applied`，插件行映射 `hijackCount`/`hijackRanges`。
- 实证（用修后的纯函数读当前真实数据）：`o.hijack.applied=["RefinedNowPlayingNext::redux-dispatch-hook"]`；RNP `hijackCount=2`、`hijackRanges=[">= 2.10.4",">= 3.1.11"]`；snapshot `hijacks.applied` 同值。UI 会显示该 applied key 并出现「声明 Hijack」行。
- 测试：`test/open-orpheus-host.test.mjs` 加 fixture 的 manifest hijacks + hijackRuleStats，并断言 snapshot 的 applied / hijackCount / hijackRanges；`npm test` **238 pass**。
- 已发布 **ExtraNCM 1.1.6**（tag `v1.1.6` → `53c3382`）并本机升级验证：1.1.5→1.1.6 Setup EXIT=0、appDirs 仅 1.1.6、config/plugins 保留、app/info buildCommit=53c3382；1.1.6 manager UI 浏览实测 RNP 详情 `Hijack` = `RefinedNowPlayingNext::redux-dispatch-hook`、`声明 Hijack` = 2 条规则（>= 2.10.4, >= 3.1.11），误报已消失。

## 第 8 轮：禁用 RNP 后 hijack 规则残留（2026-12-20 23:20–23:30 CST）

- 现象：通过管理器动作禁用 RefinedNowPlayingNext 后 reload，`loaded` 变为 4、`disabled:[RNP]`，但 `hijackRuleApplied=1`、`hijackRuleStats["RefinedNowPlayingNext::redux-dispatch-hook"].applied=1`，`alpha-hijack.json` 仍是 2 条 RNP 规则；alpha.9 的 reload re-arm 让 reload 重新走 startup hijack，于是被禁用插件仍被套规则。
- 根因：`readPluginInputs()` 扫描所有 `.plugin`，不读页面 localStorage `bnm-compat.disabledPlugins.v1`；`collectManifestHijackRules()` 也没有 disabled 参数。
- 修复（adapter commit `4af4053`，未发版）：`collectManifestHijackRules(clientVersion, disabledSlugs)` 跳过 disabled 并记 `plugin-disabled`；`startStartupProbe()` 在 collection 前用 `wc.executeJavaScript` 读 localStorage disabled 列表并传入。
- 实测：带 disabled RNP 重启 → loaded4、`hijackRulesSelected=0`、`hijackRuleApplied=0`、`hijackRuleStats={}`、`manifestSkipped=[{plugin:"RefinedNowPlayingNext",reason:"plugin-disabled"}]`；再 enable → loaded5、`hijackRulesSelected=2`、`hijackRuleApplied=1`、redux hook 重新 applied=1。adapter `npm test` 23 pass。
- 待 bump version / 发 adapter `0.1.0-alpha.10`。

## 第 9 轮：advanced-playbar 1.3.0 其余设置（2026-12-20 23:30–23:35 CST）

- 打开 `AdvancedPlayBar · 设置`（已加载 · 配置界面已挂载）；baseline：barEnabled true, opacity0.1, blur5, compatMode false, hoverEnabled true, duration180, glow true, accentMode theme, maskGlow0.05, playedMode theme, unplayedMode native, themeMode native, squareCover false。
- **滑条**：毛玻璃 5→12→5：state/CSS/`.apb-blur-host` computed backdrop-filter = `blur(5px)→blur(12px)→blur(5px)`；动画时长 180→320→180：state 与 `.slider-default` 的 `--apb-dur` = `180ms→320ms→180ms`；光晕强度 0.05→0.25→0.05：`--minibar-hover--mask-bg` 渐变 alpha 按比例变化并恢复。
- **开关**：主题色柔光 glow true→false→true（thumb `box-shadow` 三行→`none`→恢复，hoverCss 6050→4411→6050）；hoverEnabled true→false→true（hoverCss 6050→0→6050，`--apb-dur` 180ms→空→180ms）；squareCover false→true→false（CSS 方形封面规则，wrapper `border-radius` 100%→8px→100%，transform 恢复）；compatMode false→true→false（bar inline background 出现 `rgba(0,0,0,0.1)` 后清除）；barEnabled true→false→true（barCss 666→0→666，computed bar bg rgba→原生 rgb(255,255,255)→rgba）。
- **模式切块**：accentMode theme→custom→theme：`resolveAccent()` `#00668a→#ec4141→#00668a`；playedMode custom 后 hoverCss 出现 `#ec4141`；unplayedMode custom 后 hoverCss 出现 `#2d2d38`；themeMode custom 后 themeCss 0→1372 且 `--colorPrimary1` rgba(0,102,138,1)→rgba(236,65,65,1)→恢复。
- **收尾**：所有设置/模式通过 UI 恢复，state 与 localStorage `advanced-playbar-settings` 与 baseline 完全相等；关闭 config 后 reload：loaded 5、errorCount=0、commentFilter ready、hijackRuleApplied=1。
- 未测：颜色选择器的拖拽/hex 细改；高级色彩 RGB 数值细改。官方客户端当前未装 AdvancedPlayBar，未做官方逐项对照；以上内部一致性无发现兼容层问题，未改插件代码。
- 原始数据：`runtime/oo-compat/advanced-playbar-settings-round.json`。

## 第 10 轮：comment-filter 真实黑名单刷新 + RNP core rule 诊断（2026-12-21 11:16–11:25 CST）

- 环境：重启后 1.1.6 host + OO 0.22.3（CDP 9222 re-launch）+ adapter alpha.9（含未发布 disabled-hijack 补丁）。loaded 5、disabled []、errorCount 0。
- **comment-filter 刷新黑名单（真实接口）**：baseline `state=ready, accountId=4940968469, blacklistSize=0`；点击面板「刷新黑名单」按钮 → 观测到 `loading: 正在读取当前账号黑名单…` → `ready: 已同步 0 位黑名单用户`；结束后仍 ready/accountId 同/blacklistSize 0。真实账号当前黑名单为空，未改动账号黑名单；真实命中隐藏未测（过滤隐藏逻辑此前用合成黑名单验证）。
- **RNP core rule（onProcessLyrics）**：`hijackRuleStats` 中 `RefinedNowPlayingNext::orpheus://orpheus/pub/core::0` 仍 `urlSeen=false/fromMatched=0/applied=0`。排查：`fetch("orpheus://orpheus/pub/core")` 与 `core.js` 均 404；`__OO_WEBPACK_PUSH_URLS__` / pushLog / performance resources 只有 `/hybrid/...chunk.js`，没有 core；对 51 个已加载 script URL 搜规则 from 片段 0 命中。
- 播放歌曲 `far in the blue sky...` 并打开 RNP 后：`.rnp-lyrics-line`=14、`window.currentLyrics.lyrics=14`（含翻译文本）正常；`__OO_ON_PROCESS_LYRICS_CALLS__=0`、`__OO_HIJACK_RNP_HOOK_CALLS__=20`。结论：core 规则的目标脚本/片段在当前 3.1.44 payload 已不存在，规则无匹配不是 OO 的 URL 匹配 bug；当前歌词功能经 redux dispatch hook 正常。按约定不为过期/插件侧规则改兼容层。
- 原始数据：`runtime/oo-compat/comment-filter-refresh-rnp-core.json`。

## 第 11 轮：BetterMV 1.2.0 的 490 MB 对齐包（2026-12-21 11:27–11:48 CST）

- 临时经管理器 API 安装 `ncm-better-mv 1.2.0` → reload 后 loaded6、errorCount 0；设置页显示「对齐包 未安装」。
- 首次点「下载（约 490 MB）」→「安装失败：下载不完整，请重试」。
  - 根因（OO 专属）：跨源 fetch 被 CORS 拦后走 OO bootstrap fallback `window.channel.call("network.fetch")`；OO `app.asar` 的 `.vite/build/handler-xYXpYhBT.js` 把 rawBody 做 `Buffer.toString()` UTF-8 文本（2048 B range 探针 → blobLen 1928，含 U+FFFD），bootstrap 的 `new Response(String(blob))` 字节数与清单 size 不符。官方主仓 src 没有这个 fetch fallback → 不是插件 bug。
  - 修复（adapter `f78eb4a`）：main 新增 `netFetch` bridge（Node fetch → bodyBase64）；bootstrap CORS fallback GET 先通过 channel HEAD 判断 content-type，二进制（octet-stream/zip 等）走 netFetch；channel GET 的 content-length 与 `TextEncoder` 长度不符时也回退 netFetch。`bridge ok` 日志改为 `summarizeBridgeResult`（bodyBase64→长度，>2000 截断）；首次实现曾把 alpha.log 写到 649,957,579 B，修后 210,863 B。
  - 修后：8 次 HEAD / 8 次 netFetch（7 个文件 + aligner.json），`下载 0→464 MB` → installed.json v2；aligner 573,045,408 B / 1103 files；6 个 model 文件 size+SHA256 与 aligner.json 全匹配。重启后 loaded6、error0；设置显示「对齐包 已安装」，「重新检测」后仍已安装。
- 实际使用 `window.__betterMv.open()`：正在解码音频 → 正在识别节拍 → 正在对齐歌词。首次自动 word 对齐 job 返回 `NoSuchFile ... Load model from ...\models\mms_fa.onnx`。
  - 该错误是插件侧：aligner.json 把模型拆为 mms_fa.onnx.001–.004；align.py 的 `model_path()` 负责首次合并，但 `run_words` 把 `job.model` 传给 `session()`，`session` 的 `model or model_path()` 因此绕过合并（beat 路径显式调 model_path）。同一插件源码/align.py 官方也适用 → 按约定不加兼容层。
  - 诊断：手动调 `align.model_path()` 合并 mms 后，`python.exe words-3/align.py <job>` exit0 / 6189 ms → words cache 1505 B；UI 消费后「正在对齐歌词」消失，到「正在准备画面…90%」（未继续等最终成片）。手动 beat job 5.38 s 也成功。
- 数据：`runtime/oo-compat/bettermv-aligner-round.json`、`runtime/oo-compat/bettermv-alpha.log`；adapter `docs/bettermv-aligner-evidence.md`。
- 收尾：测试后经 `/api/open-orpheus/plugins/uninstall {slug:"ncm-better-mv",keepData:false}` 卸载并删除 `userdata/BetterMV` (573 MB)；reload → loaded5、error0、disabled []、commentFilter ready、hijackRuleApplied=1，恢复测试前基线。

## 第 12 轮：app.readConfig / app.writeConfig（2026-12-21 12:01–12:10 CST）

- 环境：1.1.6 host + OO 0.22.3（CDP 9222）+ adapter alpha.9 + 未发布修复；重启后 loaded5、error0。
- 官方语义（`src/page/runtime/betterncm.js` → `/api/app/config`，`src/host/fsapi.mjs`）：`dataDir/config.json` 对象；`readConfig(key, def)` 有 own key 返回值，否则 `def === undefined ? null : def`；`writeConfig(key, value)` 合并写回并返回 true。OO 的 getDataPath() 是 `app.getPath('userData')`，因此放 `<userData>/config.json`。
- 实现 adapter `236a20a`：新 `plugin/app-config.mjs`（临时文件+rename 原子写；坏 JSON 当空对象）；main 新增 `appConfigRead/appConfigWrite` bridge；bootstrap 补 `betterncm.app.readConfig/writeConfig`（`def===undefined`→null）；`scripts/pack.mjs` RUNTIME_FILES 加入 app-config.mjs。
- 直测：write `{ok:true,n:7,list:[1,"x",null],nested:{a:false}}`→true，read 回 deep-equal；missing 无 def→null、`"fallback"`→fallback、false→false、0→0；`userData/config.json` 出现该对象，reload 后仍在。
- AdvancedPlayBar 集成：设置页毛玻璃 5→12 → `state.blur=12`，~1.2s 后 `config.json["advanced-playbar-settings"]` 为 376 字符且 blur12（app.writeConfig）；删 localStorage 该 key 后 reload → `state.blur=12` 且 localStorage=null（app.readConfig 读回）。恢复 baseline（blur5/375 字符，localStorage 与 writeConfig 同写）后 reload → blur5、commentFilter ready、hijackRuleApplied=1；删除 probe key，config.json 只留下 baseline advanced 设置。
- 测试：`npm test` 30 pass；`npm run check` / check:links 通过。

## 第 13 轮：OO hijack 插件重启提示（2026-12-21 12:13–12:25 CST）

- 背景：OO hijack 规则只在 `activate()` 的 `readHijackConfig()` 读；首次安装/新增 hijack manifest 后 reload 不够，之前仅 `require_restart:true` 的插件有「重启客户端」入口，RNP（hijackCount 2、未声明 require_restart）不会提示。
- 实现（主仓）：`readOpenOrpheusOverview().hijack` 新增 `selected`（`Object.keys(hijackRuleStats)`）；snapshot 的 plugin 新增 `hijackRestartRequired`（attached、hijackCount>0、未 disabled、已 loaded，且 selected 中没有 `<slug>::` 前缀），snapshot.hijacks 加 `selected`。UI 用 `hijackRestartPending` 显示顶部 warning banner、插件详情 warning，并自动弹出「需要重启 Open Orpheus 以应用 Hijack」Modal（稍后 / 重启 Open Orpheus → 复用 `restartClient` 的原确认流程）。
- 测试：`npm test` **239 pass**（新增 `hijack.selected` / pending snapshot 断言与 UI source 断言）；`npm run check`、`npm run build:ui` 通过。
- 真机 smoke（把新 host/ui 部署到已装 1.1.6 并重启 host，新 port 53549；manager 窗口重连）：baseline loaded5、selected2、applied1、pending0（不提示）。
- 造 pending：备份后临时把 alpha-results 的 `hijackRuleStats={}`、`hijackRulesSelected=0`（loaded 仍 5）→ snapshot `hijackRestartRequired=[RefinedNowPlayingNext]`；UI 出现 banner「Hijack 规则尚未生效：RefinedNowPlayingNext…」与 Modal「需要重启 Open Orpheus 以应用 Hijack」。
- 交互：点「稍后」→ Modal 关闭，等 6s 轮询后不重弹、banner 仍在；点 banner「重启 Open Orpheus」→ 原「重启 Open Orpheus？」确认对话框出现；取消后恢复 alpha-results（sha256 相同）→ 下次轮询 pending0、banner/Modal 消失、loaded5。
- 截图：`runtime/oo-compat/screens/hijack-restart-prompt.png`；数据：`runtime/oo-compat/hijack-restart-prompt.json`。

## 第 14 轮：hijack 重启提示的残留空弹窗修复（2026-12-21 12:45–12:50 CST）

- 用户反馈：重载完成后仍弹一次提示，但 `以下插件声明了 Hijack 规则，但本轮 Open Orpheus 注入没有载入它们的规则：` 后面没有插件名（截图见 `runtime/oo-compat/screens/hijack-restart-prompt-blank-bug.png`）。
- 根因：`hijackRestartPromptOpen` 只在 `hijackRestartKey` 非空时 `set true`，pending 清空时没有 `set false`；Modal 的 `visible` 也未绑定 pending 长度。重载后 `hijackRestartRequired` 已清空，但旧 Modal 仍在，`hijackRestartNames` 变成空串。
- 修复：effect 改为 `setHijackRestartPromptOpen(Boolean(hijackRestartKey))`（pending 清空即关）；Modal `visible={hijackRestartPromptOpen && hijackRestartPending.length > 0}` 不再可能渲染空内容；补 UI source 断言。
- 复验：部署新 UI → 构造 pending（modal/banner/插件名正常）→ 不点「稍后」直接恢复 alpha-results → pending0 后等一次 5s 轮询，`browser_find` 中 modal/banner/空 modal 文案均 0，提示自动消失。
- `npm test` 239 pass；`npm run build:ui` 通过。

## 第 15 轮：剩余三插件隔离测试（2026-12-21 12:52–13:00 CST）

- 从 loaded5/error0 基线开始，逐个安装 → 功能验证 → 卸载恢复：每次安装后 loaded6/error0；三插件全部卸载后 loaded5、error0、hijackRuleApplied=1、`NCMCommentFilter.state=ready`。
- **BGEnhanced 0.3.8**：配置页挂载（视频/CSS/图片/随机二次元/必应每日/当前封面/随机抽选/在线图片/遮罩背景 + 覆盖/覆盖居中/拉伸等）。滑块 缩放 1→1.2→1、模糊 0→10→0、明度 1→0.5→1：localStorage `cc.microblock.bgenhanced.background*` 与背景 `transform/filter` 同步变化并恢复。模式按钮 覆盖/拉伸/覆盖居中：`.background` class `mode-cover/mode-stretch/mode-cover-centered` 与 `backgroundmode` 变化并恢复。预制全透明切换：body `prefab-transparency`、`cc.microblock.prefab.transparency` 变化并恢复。CSS 添加：SweetAlert2 输入 `linear-gradient(...)` → 列表 1→3，选中后背景渐变生效；选择原 CSS 后删除新增 CSS 和必应每日项，列表回 1 项。必应每日可添加/选中（`_RemoteRandImageBackgroundScenery`），但图片 `api.dujin.org` 返回 HTTP 521 WAF，`naturalWidth=0`，属外部源不可用非 OO bug。未测：图片文件选择、视频、在线图片、遮罩背景、随机二次元。
- **daily-recommend-history-30 2.2.1**（manifest `require_restart:true`，OO reload 后仍 loaded6 可用）：`__bncmDailyHistory30.diagnostics()` connected=true；真实鼠标点 `#dailyRecommendCard` → `/dailyRecommend`，message `已记录 2026-12-21 · 32 首`，localStorage `bncm.daily-history.v1.4940968469` 1 天。点「历史日推」→ `/historyRecommend`，message `已补存官方历史 5/5 天`，`localDates` 6 天（12.21–12.16），显示 `本地已记录 6 天 · 自动保留 30 天` 与 12.21…12.17 自定义 button；点 12.20 后 `aria-pressed` 切换到该日、原生列表切到 12.20 歌曲。设置 30→20→30 生效并恢复；「导出本地记录备份」生成 `daily-history-4940968469-2026-12-21.json`（测试后删）。限制：manifest 另声明 `/pub/subApp.html` 注入，OO `readPluginInput` 只读 `injects.Main`，本轮未验证子页；uninstall 报 `residueKeys` 两个 daily-history localStorage key，已手动清除。
- **AppleNowPlaying 0.6.0**：配置页挂载；点「打开沉浸播放页」→ `#apple-now-playing-page.is-active/hidden=false/data-display=all`；当前 Felis（纯音乐）无歌词，`ncm.next()` 到 EGG (Extended Ver.) 后 lyric host 有韩文+罗马音+中文译文（253→422 字符），无歌词失败。**Apple×RNP 冲突复测**：两个都装时，重载后真实 CDP 鼠标点击 footer `.miniVinylWrapper` → Apple page `hidden=false` 且 `#rnp-view=1`、body `rnp-lyric-page-open`（两者都 active，Apple z-index 2147483600 在最上；旧 PoC 的 `rnp-view=false` 用真实鼠标未复现），截图 `runtime/oo-compat/screens/apple-rnp-conflict.png`。临时禁用 RNP（loaded5）后 reload 再点封面 → 只打开 Apple（rnp=0），确认是 RNP×Apple 两个 now-playing 替代插件互抢；双方 manifest 都无 `incompatibleWith`，非 OO 解析问题。测后重新启用 RNP，卸载 Apple 回基线。
- 证据：`runtime/oo-compat/bgenhanced-round.json`、`daily-recommend-history-round.json`、`apple-now-playing-round.json`、`screens/apple-rnp-conflict.png`。

## 第 16 轮：1.1.7 + alpha.10 发布包本机升级 smoke（2026-12-21 18:30–18:32 CST）

- 1.1.6 → 1.1.7：桌面 Setup `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /FORCECLOSEAPPLICATIONS /NOCANCEL` EXIT=0；`current.txt=1.1.7`；启动日志「已清理旧版本目录: 1.1.6」，appDirs 仅 1.1.7；config/plugins 保留（两插件文件；managerHostMode=open-orpheus）；`/api/app/info` runtimeVersion=1.1.7 / buildCommit=dbb916f / installMode=installer；`/api/update/check` current=latest=1.1.7 / updateAvailable=false。
- alpha.9 → alpha.10：release zip 覆盖 19 files 并重启 OO；adapter.version=0.1.0-alpha.10；state.injected=true；loaded5、error0；hijack selected2/applied1/errors=[]；`NCMCommentFilter.getState().state=ready`；snapshot `hijackRestartRequired` 空；`/api/open-orpheus/overview` 正常。
- 证据：`runtime/upgrade-1.1.7-evidence/{before,after,after-oo}.json`、`install.log`、`adapter-after-install.json`。

## 第 17 轮：subApp / 多页面 injects 支持（2026-12-21 19:30–19:33 CST）

- 官方对照：`injectFilesForPage()` 按当前 pathname 查 `manifest.injects`；非 Main 的 `/pub/*.html` page 受支持，`subApp` 别名按路径匹配；loader 3s 发现新 page target。
- 实现：新增 `plugin/page-injects.mjs`（官方顺序匹配、`orpheus://` + `/pub/*.html` 过滤、排除 crashrestore/devtools、拒绝越界/非 js 文件）；`readBootstrap(pageUrl)` 只带匹配该 page 的插件与文件（多文件代码合并），input 带 `pagePath/pageTarget/epoch`；bootstrap 暴露 `out.pagePath/pageTarget/epoch` 与 `plugin.target`。
- 发现：每 3s 用 `webContents.getAllWebContents()` 扫非 main 的 `/pub/*.html`；无 runtime 时按该 page 注入，结果写 `alpha-results-extra-<wc.id>.json`，不覆盖主 alpha-results；main reload 时 `pageEpoch` 变化 → 旧 extra page 自动 reload → 按新清单重注入；无匹配只记一次 no-match；deactivate 清 timer。
- live：用 OO 自带的 `window.channel.call("winhelper.launchWindow", cb, [url, geom, opts])` 打开真实 subApp target（测试 route `subapp-smoke2`）；loaded6 后注入 `daily-recommend-history-30`：`pageTarget=subApp`、`plugin.target=subApp`、loadedPlugins=[daily]、runtimeErrors=0。main reload → epoch 1797852731109→1797852759600，extra 自动 reload 后重注入成功。uninstall daily + reload → epoch→1797852783990，无匹配（log 一次），subApp `has=false`；window.close 后只剩 app.html，loaded5/error0/hijack1/cf ready。
- tests：新增 `test/page-injects.test.mjs` 5 条；adapter `npm test` **35 pass**；`npm run check` / `check:links` 通过。
- 第 19 轮已补 extra page startup hijack；未走真实 login / pet-desktop 业务入口（用 WindowHelper 的测试 route 验证注入管线）。证据：`runtime/oo-compat/subapp-injection-round.json`。
- 已发布 adapter 0.1.0-alpha.11（tag `v0.1.0-alpha.11` → `2ccaf7a`，pre-release 2026-12-21T12:07:27Z；zip 67,815 B / 20 files / sha256 `6540609804…`）；主仓 1.1.7 无运行时变更。

## 第 18 轮：OO 管理器补齐 incompatibleWith 声明透传（2026-12-21）

- 官方口径：`incompatibleWith`（旧 `incompatible` 合并去重最多 16 个）只是提示性声明，不阻止安装/启用；官方详情页显示「不兼容声明」，本地安装时提示前向/反向冲突；v1 不自动判断播放页冲突（`slots` 是 v2 的 theme/player 独占模型，不自动推断 player）。AppleNowPlaying 0.6.0 与 RNP 3.0.2 都未声明 `incompatibleWith`，所以按官方不会自动弹冲突提示。
- 发现 OO gap：`readOpenOrpheusOverview()` 的 manifest extras 未带 `incompatibleWith`，`buildOpenOrpheusManagerSnapshot()` 固定写 `incompatibleWith: []`，本地安装 `v1InstallInfo()` 也写 `[]`，因此官方 UI 的冲突提示在 OO 模式下永远不显示。
- 修复：`src/host/open-orpheus-host.mjs` import `incompatibleSlugs`；overview `v1ManifestExtras`、本地安装 `v1InstallInfo`、manager snapshot 都透传合并后的 `incompatibleWith`（非法/重复/旧字段由官方 helper 处理）；复用原有 UI 的「不兼容声明」与本地安装冲突提示，无新 UI 分支、无硬编码冲突表。
- 测试：`test/open-orpheus-host.test.mjs` fixture 加 `incompatibleWith: [bad, missing]` + `incompatible: [bad, legacy]`，断言 overview/snapshot 得 `[bad, missing, legacy]`；local inspect 加 `some-plugin` + `legacy-plugin` 断言；`node --test test/open-orpheus-host.test.mjs` 17 pass，`npm test` 239 pass。
- 结论：Apple×RNP 仍是 v1 插件未声明冲突 → 维持「二选一」文档提示；插件作者若声明 `incompatibleWith`，OO 管理器现已和官方一样展示提示。
- 已随 ExtraNCM 1.1.8 发布（tag `v1.1.8` → `da97ead`，Release run `50823572923`）。

## 第 19 轮：extra page startup hijack（2026-12-21 13:35–13:37 CST）

- 官方对照：`src/loader/index.mjs` 的 `attachExtraTarget()` 在给 extra page 注入 runtime 前也调用 `installHijack(c)`（同样的 manifest hijack 规则）；本补丁按这个行为补齐 subApp 的 startup hijack。
- 实现：`plugin/main.mjs` 新增 `buildExtraHijackSource(wc)`（该页 disabled 列表 + 当前 manifest 规则）；`installExtraStartupHijack(wc,url)`（debugger.attach → Page.enable → addScriptToEvaluateOnNewDocument → reload → did-finish-load 500ms 后 detach，8s 兜底，`extraHijackBusy` 防重入）。`scanExtraPages` 在 hijack enabled 且 `__OO_STARTUP_PROBE__` 未出现时先做 extra hijack 并 reload，等 startup 生效才 bootstrap；main reload 的 pageEpoch 变更也走这条路径，重装 hijack + 重注入。
- live：主 loaded6（含 daily）→ `winhelper.launchWindow` 打开 subApp（测试 route `subapp-hijack-smoke`）→ `extra page hijack script added`（rules=2, sourceLength=9431）→ reload → detach → extra injection resolved：`startup=1`、`hijackRulesSelected=2`、`hijackRuleApplied=1`（`redux-dispatch-hook` urlSeen true/fromMatched1/applied1，core urlSeen false）、`loadedPluginsAfter=[daily-recommend-history-30]`、`plugin.target=subApp`、`runtimeErrors=0`。
- main reload：epoch 1797860155395→1797860193713 → 重新 addScript/ reload / detach → re-inject 成功；卸载 daily + reload：epoch→1797860220867 → 重新 hijack 后 one no-match，subApp `startup=1 rulesSel=2 ruleApplied=1 has=false`；关窗后主 loaded5/error0/hijack1。
- 测试：`test/page-injects.test.mjs` 加 wiring 断言；adapter `npm test` 36 pass；`check` / `check:links` 通过。
- 边界：未走真实 login / pet-desktop 业务入口；extra page hijack 状态是 page-local，管理器主快照仍只显示主页 hijack 统计。证据：`runtime/oo-compat/extra-hijack-round.json`、adapter `docs/extra-hijack-evidence.md`。
- 已发布 adapter 0.1.0-alpha.12（tag `v0.1.0-alpha.12` → `c2a80e5`，pre-release 2026-12-21T14:40:55Z；zip 68,555 B / 20 files / sha256 `71fb7162…`）。

## 第 20 轮：1.1.8 + alpha.12 发布包本机升级 smoke（2026-12-21 14:19–14:29 CST）

- alpha.11 → alpha.12：先用正式 alpha.11 zip 还原基线（loaded5/error0，14:19:30Z），再覆盖 alpha.12 zip（68,555 B / 20 files / sha256 71fb7162…）并重启 OO → adapter 0.1.0-alpha.12、state.injected=true、loaded5、error0、hijack applied1、commentFilter ready、pendingHijackRestart=[]（14:19:42.952Z）。
- 1.1.7 → 1.1.8：桌面 Setup EXIT=0（14:27:40 before → 14:28:59 after）。初次启动后旧 1.1.7 manager 窗口仍占用 app/1.1.7（Setup 未关）；关闭它并重启 1.1.8 host 后 8s cleanup 删除 app/1.1.7；final appDirs [1.1.8]；config/plugins 保留；managerHostMode open-orpheus；app/info runtimeVersion=1.1.8 / installMode=installer。
- 发布前 dry-run 候选 buildCommit=6df336a；release 后从 GitHub Release 下载最终 1.1.8 Setup 覆盖重装：EXIT=0，app/info buildCommit=da97ead，update/check current=latest=1.1.8 / updateAvailable=false；OO alpha.12 loaded5/error0。
- 证据：runtime/upgrade-1.1.8-evidence/{before,after,after-final}.json、install.log、final-install.log；runtime/upgrade-1.1.7-evidence/adapter-alpha12-upgrade.json。

## 第 21 轮：RNP 1057px 长标题与 ResizeObserver 归因（2026-12-21 14:49–15:03 CST）

- 复现：OO 1057×654 / loaded5（RNP 3.0.2）→ click `.miniVinylWrapper` → `ncm.next` 到 22831812 `Bye Bye Love (Nu Jazz Mix)`。
- 实测：标题盒 `.name` 253.75px；文本 Range/canvas 宽 302.458px；`.name-inner` 盒宽 616.917px（CSS `min-width:100%`）、`.name-duplicate` 302.458、track scrollWidth 931；`--scroll-gap` 12、`--scroll-distance` 314.458（=文本302.458+12）、`title-scroll` 10.4819s。
- 把 `title-scroll` 暂停到 0% → 只显示「Bye Bye Love (Nu Jazz」（缺「 Mix)」）；51% → 「Nu Jazz Mix)」；末帧 → 空白。全标题始终看不全：RNP 自己的 marquee 盒宽/滚动距离计算 bug；不是截图相位错觉，也不是 OO 独有。
- 官方对照：ExtraNCM 1.1.8 host + official cloudmusic CDP 9223（loaded2：MaterialYouTheme+RNP），同歌曲 1058×654（Win32 1057 会取整为 1058/1056，但 `.name` 容器同254）：`name.scroll=true`、`name-inner` 619、`--scroll-distance` 315.427、gap12；截图同样是 「8 Mix)」 中段。→ 按「与官方一致」原则不做 OO 侧补丁，归 RNP 3.0.2 插件侧；建议上游修 marquee CSS/测宽。
- ResizeObserver：OO reload 后打开 RNP `runtimeErrors=[]`；窗口 1071×661→1231×781→还原（内 1217×774→1057×654）仍 `[]`；CDP `Runtime.exceptionThrown`/`Log.entryAdded` 无 ResizeObserver；官方日志 0 次。历史偶发在归档 AppleNowPlaying 日志也有，本轮未复现，不列为 OO 已知失败。
- 证据：`runtime/oo-compat/rnp-title-marquee-round.json`，`runtime/oo-compat/screens/rnp-1057-marquee-{0,mid,end}.png`、`rnp-1057-official-byebye-same.png`；关闭官方 client 并 reload OO 后恢复 loaded5/error0 / 1057×654。

## 第 22 轮：真实 login / pet-desktop subApp 入口验证（2026-12-21 15:11–15:16 CST）

- 准备：重装 daily-recommend-history-30（manifest `injects["/pub/subApp.html"]`）→ main loaded6；测试后卸载回 loaded5/error0。
- login：账号菜单「切换账号」在 `quickLoginOpened=false` 时只提示「使用“切换账号”功能需先开启“快速登录”」并去 /setting，不打开登录窗。改用与登录按钮相同的业务 action `app/modalOpen {route:"login", width:376, height:520, isSpecialWindow:true, isShowLoginMask:false}` → 创建真实 `orpheus://orpheus/pub/subApp.html?route=login&path=phone`（inner 378×520，正文「+86 / 自动登录 / 密码登录 / 验证码登录 / 同意条款」）。adapter 注入 `daily-recommend-history-30`（plugin.target=subApp、runtimeErrors=[]）；extra hijack 生效 `startup=1, rulesSel=2, applied=1`（redux-dispatch-hook); daily `diagnostics.connected=true`、`path=/login/phone`。未输入任何凭据。
- pet-desktop：`isShowPetEntry=true`，但 `entryCheck={passable:false,uidRemaining:0,reason:"UID_QUOTA_EXHAUSTED"}`、`petList=[]`、`currentPetId=null`，主页 DOM 无宠物入口。调用与「宠物模式」相同的 `async:petDesktop/openPet {silent:true}` → 无新窗口、toast「宠物渲染失败」；日志 `openPet fetchPetDetail threw (500 /api/usertool/terminal/pc/pet/detail)` → `openPet skipped: pet detail unavailable`。账号配额不足，真实 pet-desktop 窗口本轮未完成，需可用账号再验；不是 OO 专属失败。
- 关闭：`window.close()` 关闭 login target；`app.subWindows` 的 login windowMap 残留需 reload 清零（直接 `window.close()` 不触发业务 modalClose；本轮未走界面内关闭按钮）。最终 reload + 卸载 daily → loaded5/error0、无 daily localStorage、rnp=false、1057×654。
- 证据：`runtime/oo-compat/real-login-pet-round.json`。

## 第 23 轮：pet-desktop 宠物渲染失败归因：extra-target hijack reload 打断 modalReady（2026-12-21 15:20–15:22 CST）

- 用户实测：宠物模式 popover 显示「小欧 休息中」→ 点「唤醒」→ toast「宠物渲染失败」。**更正第 22 轮**：真实唤醒带 `petId=4025547`，pet detail 成功且真实 pet window 已创建并首帧渲染，不是 UID quota 阻止。
- OO 时间线（两次都复现）：`15:20:35.345` create window `N6PYMX` → `35.797` window ready/modalReady dispatching runtime input → `35.835–35.979` PetRenderer mount/first frame/rendererReady → `37.946–37.948` adapter `extra page hijack script added` → reload → `38.171` `modalReady has no queued runtime input` → `38.179–38.183` `rendererFailed reason=missing-input` → window destroyed/toast。第二次 `TT2KU1` 同一路径（50.951→53.245）。
- 官方对照：ExtraNCM 1.1.8 宿主机连 official client CDP9223；`15:22:49.888` `subpage hijack bootstrap: reloading once` 后 subpage 重新 mounted，随后 pet target 消失；官方 state `currentPetId=4025547, petWindowCreated=false, petVisible=false`、`subWindows.pet-desktop.windowMap={}` → **官方 1.1.8 也复现，不是 OO 独有**。
- 归因：`extra-target hijack` 对所有 `/pub/*.html` 做 `Page.reload`，但 pet-desktop 的 `modalReady`/runtime-input 是一次性握手；reload 后再次 modalReady 时 `pendingInputs` 已空 → missing-input → 渲染失败。OO alpha.12 的 extra-page startup hijack 同样 reload；官方 1.1.8 的 `attachExtraTarget` 无差别 reload，所以两边都坏。
- 建议修复：`route=pet-desktop` 不做 extra-target 重载（或整个跳过 extra attach/startup hijack），其它 subApp 保持。证据：`runtime/oo-compat/pet-desktop-hijack-round.json`。

## 第 24 轮：修复 pet-desktop 被 extra-target hijack reload 打断（2026-12-21 15:28–15:32 CST）

- 主仓：`src/loader/index.mjs` 新增 `isPetDesktopTarget()`，并在 `isExtraTarget()` 中排除 `route=pet-desktop`；`test/loader-targets.test.mjs` 增加正/负断言，`npm test` 240 pass。
- adapter：`plugin/page-injects.mjs` 新增 `isPetDesktopPageUrl()`；`plugin/main.mjs` 的 `scanExtraPages()` 在 URL 过滤后直接跳过 pet-desktop，不再 attach/startup hijack/reload；`test/page-injects.test.mjs` 增加匹配与接线断言，`npm test` 37 pass。其它 `/pub/*.html`（login 等）保持原逻辑。
- OO 实机：安装补丁并重启 OO → 持久化的小欧窗口自动出现（`GR2BYH`）；日志走完 `PetRenderer mount → rendererReady → show window`，**无额外 extra hijack/reload**；`petWindowCreated=true`、`target` 持续存活、`visibility=visible`、无「宠物渲染失败」toast；截图 `runtime/oo-compat/screens/pet-desktop-fixed.png` 可见小欧本体。
- 官方实机：把补丁 loader 放进本机 1.1.8 验证（未改发版包）→ 新开官方客户端并 attach；旧态 `destroyPet` 后 `openPet {petId:4025547}` → `petWindowCreated=true, petVisible=true, uuid=HCJEI9, subWindowMap=[HCJEI9]`，pet target 持续存活、toast=false，日志无 `subpage hijack bootstrap`。
- 说明：宿主重新 attach 且已有持久化 `petVisible=true` 时，main attach-reload 会先触发一次自动恢复；官方验证时曾出现孤儿窗口/旧 uuid 的暂态，`destroyPet` 后再开成功。日常「唤醒」路径不经过该状态。
- 证据：`runtime/oo-compat/pet-desktop-hijack-round.json`、`runtime/oo-compat/screens/pet-desktop-fixed.png`。
- 已随 ExtraNCM 1.1.9 / adapter 0.1.0-alpha.13 发布（2026-12-22；主仓 tag `v1.1.9` → `6eaa541`, adapter tag `v0.1.0-alpha.13` → `6ed64ac`）。

## 第 25 轮：comment-filter 非空真实黑名单（已获用户同意；2026-12-22 12:30–12:50 CST）

- 用户明确同意用真实账号做“1 条黑名单 → 验证隐藏 → 删除恢复”。环境：ExtraNCM 1.1.9 + adapter alpha.13 + OO 0.22.3，loaded5/error0。
- 打开 `Futurism`（22831843）的 `tid_comment_page` / `tid_vinyl_commentarea`，`tid_comment_card` 8 条；baseline `NCMCommentFilter.getState() = {state:ready,enabled:true,hidden:0,accountId:4940968469,blacklistSize:0}`。
- 选第一位真实评论 `MULTIPHEX`（uid `495740520`，内容「豪庭」）：用官方 webpack 黑名单模块的 add 导出 `/api/blacklist/add` 传 `{userid:"495740520"}` → 响应 `{code:200}`。随后读 `/api/blacklist/get` 返回 `[495740520]`（1 条）；调用 controller.refresh() → `state:ready, hidden:1, blacklistSize:1, message:"已同步 1 位黑名单用户"`，只有第一张卡带 `ncmcf-comment-hidden`，其余 7 条未受影响。
- 恢复：调用同模块 delete 导出 `/api/blacklist/delete` 传 `{userid:"495740520"}` → `{code:200}`；`/api/blacklist/get` 返回 0 条；refresh → `hidden:0, blacklistSize:0`；等待 2 秒再查仍 0 条、8 张卡全部可见，账号黑名单恢复为空。未改其它账号数据。
- 仍未测：回复层隐藏——这 8 条评论均无 `beReplied` 数组（只有 `repliedMark`/`beRepliedContent`），没有可隐藏的回复行；需有回复的评论再接续。
- 证据：`runtime/oo-compat/comment-filter-real-blacklist-round.json`。

## 第 26 轮：BGEnhanced 剩余媒体源（2026-12-22 12:43–12:50 CST）

- 环境：ExtraNCM 1.1.9 + adapter alpha.13，安装 BGEnhanced 0.3.8 → loaded6/error0；完成后卸载并 reload → loaded5/error0，comment-filter ready。
- 方法：按 BGEnhanced 自己的 backgroundlist 序列化格式写入对应 source type（字段与 class 默认一致），host reload 让插件实例化并渲染；不经过菜单/原生文件选择框。原始单条 CSS 背景列表已精确恢复。
- **图片文件**：`_ImageBackground` + `ImageUrl=local-image.jpg` → `<img src="data:image/jpeg;base64,…">`，complete=true，1200×800，铺满 1057×654。
- **视频**：`_VideoBackground` + `videoUrl=local-video.mp4` → `<video autoplay loop muted>`，readyState=4、960×540、paused=false、currentTime 2.97s → 播放中。
- **在线图片**：`_RemoteImageBackground` + picsum HTTPS URL → `<img>` complete、1200×800。
- **随机二次元**：在页面上下文 fetch `https://www.loliapi.com/acg/pc/` 得 200 image/webp（重定向 URL）；以 `_RemoteRandImageBackgroundLoli` 加载 → 1920×1080。
- **遮罩背景**：`_MaskedBackground`，target 指原 CSS 背景 id，`#ff000080` + maskBlur 6 → `.bgMask-BGEmaskTest1` 存在，computed `backgroundColor rgba(255,0,0,0.5)` / `backdropFilter blur(6px)` / absolute full-viewport，底图仍渲染；内联 style 正确。
- 收尾：恢复原 localStorage 列表并 reload → 原 CSS 背景 DOM 回来、无 img/video/mask、loaded6/error0；`keepData:true` 卸载 BGEnhanced → 一次 reload 后 loaded5/error0。
- 未测/外部：必应每日 `api.dujin.org` 仍为外部 521（第15轮）；未走原生文件选择框；长期稳定性未测。
- 证据：`runtime/oo-compat/bgenhanced-media-round.json`（细节在 `runtime/oo-compat/bge-media-test/`）。

## 第 27 轮：comment-filter 回复层隐藏（2026-12-22，用户已同意真实黑名单测试）

- 环境：ExtraNCM 1.1.9 + adapter alpha.13，loaded5/error0。`M2U - Nightmare`（5407777，388 条）加载 25 张卡，其中 9 张有 `.replay` 回复子项。
- 选 card 7：父评论 Vacchillia-空凛（uid 341507157）→ 回复「会爬会滚的修格斯」（uid 530433241）「两人的曲风都不一样，有可比性吗？」。baseline `state:ready, hidden:0, blacklistSize:0`，9 个 reply 子项均未隐藏。
- 用官方 webpack `/api/blacklist/add` 传 `{userid:"530433241"}` → `{code:200}`；get 返回 `[530433241]`；refresh → `hidden:1, blacklistSize:1`。**hiddenCards=0（父评论可见），hiddenReplies=1 且唯一命中的是 card7 `.replay` 第 0 个子项**，另 8 个回复未受影响；面板「本页隐藏 1 条评论」。截图 `comment-filter-reply-hidden.png`（该卡下方回复行消失）。
- 删除 `{userid:"530433241"}` → `{code:200}`；get 0；refresh → `hidden:0, blacklistSize:0`；card7 的回复行回来（`@会爬会滚的修格斯: …`），25 张卡与 9 个回复均可见；等 2 秒复查仍 0。截图 `comment-filter-reply-restored.png`。
- 至此 round25 遗留的「回复层隐藏未测」补齐；未跨其它歌曲/回复形状做泛化测试。
- 证据：`runtime/oo-compat/comment-filter-reply-blacklist-round.json`、`runtime/oo-compat/screens/comment-filter-reply-{hidden,restored}.png`。

## 收口结论（2026-12-22 13:20 CST）

- **OO 兼容验证收口**：9 插件矩阵已完成，最终 **5 ✅ / 4 ⚠️**；无未修的 OO 专属阻塞问题。
- ✅：MaterialYouTheme、TinyNCM、advanced-playbar、ncm-comment-filter、daily-recommend-history-30。
- ⚠️ 均为插件侧或已记录限制：RNP core 规则目标 404 / 1057px 长标题插件自身 bug；ncm-better-mv word 对齐受插件 model_path bug 阻断；BGEnhanced 必应每日外部 521 + 插件自身设计（只主页生效、按钮隐蔽、无恢复默认）；AppleNowPlaying × RNP 互抢（双方未声明 incompatibleWith，建议二选一）。
- **最后补齐的功能缺口**：第 25 轮真实黑名单主评论隐藏、第 26 轮 BGEnhanced 图片/视频/在线图片/随机二次元/遮罩媒体源、第 27 轮 comment-filter 回复层隐藏；均已删除测试黑名单并恢复原配置。
- **最终基线**（`runtime/oo-compat/final-closure-baseline.json`）：ExtraNCM 1.1.9 + adapter 0.1.0-alpha.13，loaded5（MaterialYouTheme, RefinedNowPlayingNext, TinyNCM, advanced-playbar, ncm-comment-filter）、errorCount=0、injected=true、pendingHijackRestart=0；NCMCommentFilter `state:ready, enabled:true, hidden:0, blacklistSize:0`；BGEnhanced 未加载/无 DOM；backgroundlist 恢复为原始单条 CSS；无 `.ncmcf-comment-hidden` 残留。
- **已发布版本**：ExtraNCM v1.1.9（tag `v1.1.9` → `6eaa541`）、adapter v0.1.0-alpha.13（tag `v0.1.0-alpha.13` → `6ed64ac`）；当前无待发版改动。
- **停止继续扩展测试**：长期稳定性不再专门追测；后续有新客户端/payload 或用户报告时再开新轮。

## 本机临时证据（未提交）

- `runtime/oo-compat/isolation-run.json`（本轮隔离/恢复原始数据）
- `runtime/oo-compat/all-config-smoke.json`
- `runtime/oo-compat/screens/all5-home.png`、`all5-playing.png`、`bettermv-open.png`、`bettermv-config.png`、`bettermv-config-after-readfile.png`
