# 同类项目观察：Open Orpheus

> 调研日期：2026-12-08；复核：2026-12-17（本机 Windows 0.22.3）；仓库：https://github.com/YUCLing/open-orpheus（MIT，400★，33 forks，活跃）。
> 仅做行为/架构观察，不复制代码。
> 说明：对 Open Orpheus 的观察停留在 2026-12-08 调研时点；“本项目”列已按 2026-12-17 / 1.1.3 事实更新（当前版本 1.1.3；发布状态以 [STATUS.md](../STATUS.md) 为准）。
> 2026-12-17–18 追加 §8：Open Orpheus 0.22.3 上的外部 BetterNCM v1 兼容层 PoC；非上游能力，不改变 §1–§7 的调研事实。

## 1. 它是什么

**不是注入器，而是 Orpheus 浏览器宿主的跨平台重实现**：Electron 应用（Linux/macOS/Windows），
运行官方网页资源（首次启动从网易 CDN 下载 package/resource），本质上是一个新的客户端外壳。
不包含/不分发网易资产，明确声明互操作性目的、不绕过 DRM/广告/会员。

## 2. 它的插件系统（实验性）

- 插件包：目录或 `.asar`，根目录 `metadata.json`（id/name/version/realms/configuration）；
- 三个 realm：
  - `main`（Electron 主进程，ESM，Node 全权限）；
  - `preload`（宿主 preload，CJS，仅 electron）；
  - `plugin-manager`（插件管理窗口 preload，CJS）；
- 生命周期：每个 realm `activate(runtime)`，可选 `deactivate()`；超时标记无响应；启用/禁用串行化；失败不自动重试；
- 跨插件：`runtime.plugins.load(id)` / `whenActive(id)`，就绪环检测；
- 配置界面：`metadata.json` 的 `configuration`，导出 `mount(root, context)`，可返回清理函数；
- 资源：`assets://plugins/<id>/...`，限制目录穿越；
- 插件管理 UI：启用/禁用、状态/失败阶段、重试；插件目录启动时扫描；无安装器/市场；
- 内置插件：Discord Rich Presence、更新拦截（update-blocker）、示例插件；
- 无签名/权限声明/完整性校验；插件是受信任本地代码，不沙箱；
- 明确标注 API 不稳定，版本间可能破坏性变更。

**与 BetterNCM 不兼容**：没有 `.plugin` zip/manifest v1、没有 `betterncm` API、没有旧插件迁移路径（2026-12-17–18 外部兼容层 PoC 见 §8，仍为实验）；
它是宿主级插件（可以直接拿到 Electron/Node 能力），不是页面注入插件。

## 3. 成熟度信号

- 插件系统 10 个 spec、约 2678 行测试；文档中英双语；CI/release/Flathub/Copr 分发；
- 版本 0.22.3（2026-12-14），跟随官方客户端 3.1.44；本机已安装 0.22.3。
- 插件系统仍标注实验性，且没有市场、权限、签名。

## 4. 与本项目的关系

| 维度 | Open Orpheus | 本项目（1.0 起 / 2026-12-16 更新） |
|---|---|---|
| 定位 | 跨平台新宿主（Electron） | 官方 Windows 客户端注入框架（当前版本 1.1.3；不改客户端文件） |
| 插件格式 | metadata.json + 3 realm | BetterNCM `.plugin`（manifest v1）+ v2 manifest（v2 是 v1 的扩展，不是新宿主/新上下文） |
| 旧插件兼容 | 无 | v1 兼容 BetterNCM（30 个插件兼容矩阵；native DLL 插件与原生依赖按策略不支持） |
| 管理/市场 | 插件管理 UI，无市场 | 独立 WebView2 管理器 + 插件源（官方源 / 社区自建源）；官方只长期维护 `spectrum-overlay`，示例仅教学与验证 |
| 权限 | 无（受信任代码） | v1 信任模式（权限仅提示）；v2 声明即申请 + 安装/更新确认 + 托管路径检查 + 词法兼容桥守卫；**不是沙箱**，直接 `window.*`/DOM 仍可绕过 |
| v2 边界 | 无对应分层（宿主级 Node 全权限） | v2 是 v1 的扩展：框架只做便利、集成与长期兼容；布局/原生 chrome/产品策略由插件用 DOM/CSS 自管；不提供通用 mount / 任意 `exec` |
| 跨平台 | Linux/macOS/Windows | Windows（当前） |
| 发布 | 有 releases/包管理 | 当前版本 1.1.3（2026-12-17；便携版 + per-user 安装器，均未签名；发布记录见 [STATUS.md](../STATUS.md)） |

结论：**互补而非竞争**——它适合 Linux/macOS 或想要新宿主的用户；我们适合官方 Windows 客户端 + BetterNCM 存量插件生态。

## 5. 值得借鉴（行为层，不抄代码）

1. realm 划分（main/preload/renderer）对“哪些能力给哪类代码”的清晰边界；我们已明确 v2 是 v1 的扩展、保持页面同上下文、不做沙箱（见 [boundary.md](./boundary.md) §8），realm 划分仅作能力边界对照；
2. 激活/清理语义：串行化、超时无响应、失败不自动重试、显式 `deactivate()` 幂等；我们已有 hot unload/cleanup、加载状态与诊断，可继续对照其超时/失败阶段展示；
3. 跨插件依赖 `load/whenActive` 与环检测；我们已有 requirements 加载顺序与 `ctx.library`/`ctx.libraries` 导出契约，可继续对照其就绪环检测；
4. 配置页 `mount(root, context)` + 清理函数、assets:// 协议；我们的 v2 已有 `config.page` 沙箱 iframe + postMessage 与 `ctx.fs.pickFile`，不提供通用 `mountFile`/`mountDir`，v1 `onConfig` 仅作兼容保留；
5. 插件目录扫描/重复 id/内置优先级/失败阶段展示；管理器已有插件扫描、无效插件、加载错误与 Hijack 状态展示，可继续对齐失败阶段诊断。

## 6. 不建议跟进的部分

- 不迁移到 Electron 重实现（代价大、与现有注入框架路线冲突）；
- 不复制其插件 API（面向 Electron 主进程，与页面注入模型不同）；
- 不引入其“无权限/无校验”模型：v1 为信任模式；v2 为声明即申请 + 安装/更新确认 + 托管路径检查 + 兼容桥守卫（仍不是沙箱）；市场安装有来源/哈希/依赖/权限确认与原生依赖阻断。

## 7. 2026-12-17 复核（0.22.3，Windows）

- 最新正式发布 **v0.22.3**（2026-12-14）；main 为 `de03c1a`（2026-12-16）。0.22.1–0.22.3 基本是小修：PPA 发布、匿名注册 400、GNOME 崩溃/托盘/标题栏、RPM 权限、客服页面、音乐桌面交互、部分小窗口导航；0.22.0 有屏幕取色/预设/历史、窗口位置记忆、更新资源到 3.1.44、升级 Electron。
- 0.22.0 后插件文档只在 2026-11-29 的 bridge 重构时改过；插件系统仍是**实验性**：`metadata.json` + `main` / `preload` / `plugin-manager` 三 realm，启动时手动扫描 `{userData}/plugins` 或 `.asar`，没有市场、签名、权限、完整性校验；插件是受信任本地代码（main realm 为 Electron 主进程全权限）。
- 其桥接层是每个文档一个 `window.__ooBridge` surface、逐窗口 hub/mount、按激活 epoch 释放的主世界路由；插件路由没有按插件 id 命名空间。`@open-orpheus/plugin-api` 也随版本发布到 npm（latest 0.22.3）。
- 本机验证：Squirrel 安装的 **0.22.3**，`versions.json` 对应 NCM **3.1.44.205670**（webpack hash `139f742`）；首次启动自动从网易 CDN 下载资源成功（`package/package/orpheus.ntpk` 38.3 MB，`package`+`resource` 共 42.4 MB）；日志确认账号已登录（`login` / `isAnonymous:false`），实际播放时 `Online stream ready` 并触发歌词请求。`%APPDATA%\open-orpheus\plugins` 当前为空（未装用户插件）。
- 兼容性复核不变：仓库没有 BetterNCM / ExtraNCM 引用，也没有 `.plugin` 或 manifest v1/v2 兼容层；要让 ExtraNCM 插件进入 Open Orpheus 只能按它的 Electron realm API 重写，不能直接加载。2026-12-17–18 的兼容层 PoC 是在外部 main-realm 插件里重新提供 v1 runtime，未改上游，也不是上游支持，详见 §8。
- 当前开放的已知缺口包括：无软件内更新（#470）、不能更改下载目录（#322）、部分 Linux 桌面/快捷键问题（#275/#404）、macOS 冷启动登录态（#324）等；Windows 当前可用，但插件生态还早。
- 结论仍为**互补而非竞争**：它适合 Linux/macOS 或想换 Electron 宿主的人；ExtraNCM 仍走官方 Windows 客户端 + BetterNCM 存量插件生态。其 realm 划分、生命周期串行化/超时/失败不重试、跨插件 `load/whenActive` 环检测与配置 `mount` 清理语义可继续作行为参照，不建议迁移或复制其 API。

## 8. BetterNCM v1 兼容层 PoC（2026-12-17，0.22.3）

- 试了不改 Open Orpheus 本体：做一个 main-realm 插件，在主窗口 `orpheus://orpheus/pub/app.html` 加载后经 `webContents.executeJavaScript` 注入 `betterncm` / `loadedPlugins` / `plugin` 生命周期，并把 `ncm.call` / `callRaw` 包到 `window.channel.call` 上；fixture 和真实 `MaterialYouTheme 1.0.4` 都是 BetterNCM manifest v1 `.plugin`。
- 最小 fixture：`onLoad`、`onConfig`、配置 get/set 正常；`ncm.call('os.querySystemFonts')` 和 `callRaw` 返回 `["success", [253 fonts]]`，onConfig 返回的 DOM 及按钮点击链路也通过。
- 真实插件：`MaterialYouTheme 1.0.4` 求值成功、`onConfig` 返回配置 DOM；约 2 秒后 body class 为 `material-you-theme md-dynamic-theme md-dynamic-theme-auto md-light`，`#md-token-override` 存在、22 个 style，无 window error；它包装的 `channel.call` 触发过 `winhelper.updateMenu`。截图与结果在 `runtime/review/bnm-compat-poc/`（未提交）。
- 还没做：hijack、`legacyNativeCmder`、`betterncm_native`、完整 app/fs/ncm API、可见的 BetterNCM onConfig 宿主、插件管理/依赖/多 target/热重载、v2 `ctx.*`。这是可行性 PoC，不是可交付兼容层；RNP 这类依赖 hijack 的插件仍会卡住。

### 8.1 无 hijack 真实插件复核（2026-12-17）

用户补充“大多数插件不用 hijack”后，把优先项从 hijack 调到无 hijack 插件覆盖，仍用同一个 main-realm 注入 PoC（一次一个插件）：

- `MaterialYouTheme 1.0.4`：主题类、md token、22 个 style，无报错（见 §8）。
- `AdvancedPlayBar 1.3.0`：`onLoad`/`onConfig` 正常；`window.__advancedPlayBar` 存在、`#apb-style` 插入（style 10→11），无运行时错误。
- `NCMCommentFilter 0.2.5`：`onLoad`/`onConfig` 正常；`NCMCommentFilter` / `NCMCommentFilterApi` 全局和 `#ncmcf-comment-filter-style` 已建立，无运行时错误。
- `TinyNCM 1.0.3`：补上全局 `dom()`、React `h`/`f`、`APP_CONF` fallback 后可求值、onConfig 可渲染（style 12）；颜色页仍会在已知的旧 `skin.ls.css` 正则处抛 `Cannot read properties of null (reading 'map')`，与 ExtraNCM 矩阵中“颜色修改只有重置”的插件侧问题对应，不是本次兼容层回归。
- 真实插件带来的适配点：manifest 无 `slug` 需要兜底；inject 路径可能带 `./`，要规范化；v1 插件把 `dom()`、页面全局 `React`/`ReactDOM` 当基线；`ncm.getNCMVersion()` 返回 3.1.44.205670；`ncm.openUrl` 也被使用。
- 结论：无 hijack 的真实插件解析/生命周期/配置 DOM 已经能过多件，下一步重点是常用 `ncm`/`app`/`fs` API 的覆盖面（如 `app.getDataPath`、`fs.exists/mkdir/writeFileText`，AppleNowPlaying 用到的 `legacyNativeCmder`），以及多插件/配置 UI。hijack 暂未实施。证据在 `runtime/review/bnm-compat-poc/`（未提交）。

### 8.2 app/fs bridge 与 daily-recommend-history-30（2026-12-17）

- PoC 插件加 preload realm：`runtime.mainWorld.expose('__bnmCompatBridge')`，主 realm `ipcMain.handle('bnm-compat:bridge')`，bootstrap 的 `betterncm.fs` 走 bridge；`app.getDataPath()` 返回 Promise（Open Orpheus 的 userData 路径）；实现 exists / mkdir / writeFileText / readFileText / readDir / remove / rename。
- fs 自检通过（exists false → mkdir → write → exists true → read `hello-from-bridge` → remove → exists false）。
- 真实插件 `daily-recommend-history-30 2.2.1`：求值、onLoad、onConfig 均正常，无 runtime error；从 onConfig 点击“导出本地记录备份”成功写到 `userdata/daily-history-exports/daily-history-<uid>-2026-12-17.json`（文件存在、JSON 可解析）。
- 下一步：`fs.mountFile` / `app.openFileDialog`（BGEnhanced）、常用 `ncm` 播放与 seek API、`legacyNativeCmder` 子集（AppleNowPlaying）、多插件生命周期与配置宿主；hijack 仍暂后。证据：`runtime/review/bnm-compat-poc/`（未提交）；测试后已恢复 Open Orpheus 插件状态并删掉导出文件。

### 8.3 mountFile / openFileDialog / native fs + BGEnhanced 0.3.8（2026-12-17）

- PoC 现在把 .plugin 解包到 `fixture/unpacked/<slug>` 并作为 `plugin.pluginPath`；preload 加 `requestSync`（`ipcRenderer.sendSync` → main `ipcMain.on`），bootstrap 暴露 `betterncm_native.fs` 同步 API；`betterncm.fs.mountFile` 返回 data URL；`app.openFileDialog` 走 Electron `dialog.showOpenDialog`。
- 真实插件 `BGEnhanced 0.3.8`：首轮 `onLoad` 抛 React #31（bundle 自带的 React 18 createElement/createContext 与页面 React 16 混用）。把其 `import_react3.createElement` / `import_react2.default.createElement` / `import_react.default.createContext` 调用归一为页面 `window.React.*` 后：onLoad/onConfig 正常、无 runtime error；body 有 `BGEnhanced` 类、`.BGEnhanced-BackgoundDom` 存在、style 11→12；同步读到 `index.css`（7115 字符）；mountFile 自检返回 data URL（9525 字符）。
- 未做端到端：“添加背景”/原生文件选择（对话框需人工选择）没有触发；大文件/视频 data URL 未验证；React 归一目前是针对该 bundle 形式的文本替换，不是通用解法。下一步：常用 `ncm` 播放/seek API、`legacyNativeCmder`、多插件生命周期与配置宿主。hijack 仍暂后。证据：`runtime/review/bnm-compat-poc/`（未提交）并已恢复 Open Orpheus 状态。

### 8.4 播放状态 / 进度 / seek 与 legacyNativeCmder（2026-12-17）

- bootstrap 通过 React fiber 找到 dva store（`props.store` / `app._store` 等），实现 `ncm.getPlayingSong` / `getPlaying` / `getPlaybackState`；`getPlayingProgress` 轮询 `audioplayer.getPlayedTime`（`window.channel.call`），`seek` / play / pause / next / prev 走页面 dva action。
- 实测（fixture，无 hijack）：初始无歌 → `ncm.next()` 后 1.5s 出现 `Futurism`（115.92s，paused）→ `ncm.play()` 后 playing 且进度 66.15s → `ncm.seek(30)` 后 0.6s 为 30.30s、1.8s 为 31.70s → `ncm.pause()` 后 paused 且进度停住；全程无 runtime error。
- 重要观察：Open Orpheus 页面中 **已有 `window.legacyNativeCmder`**（`call`、`_envAdapter.callAdapter`、`appendRegisterCall` 均存在），`call('audioplayer.getPlayedTime', …)` 返回成功；它不像早先假设的那样缺失。本轮未额外加 shim。
- 下一步：拿 AppleNowPlaying 这类重依赖 legacyNativeCmder / webpackJsonp 的插件试；再评估多插件生命周期与可见配置宿主。hijack 仍暂后。证据：`runtime/review/bnm-compat-poc/`（未提交）并已恢复 Open Orpheus 状态。

### 8.5 AppleNowPlaying 0.6.0 试跑（2026-12-18）

- 在已有 shims（ncm 播放/store/legacyNativeCmder）上直接试 `AppleNowPlaying 0.6.0`：求值、onLoad、onConfig 均通过（onConfig 设置 DOM 正常）；无 console.error，runtimeErrors 仅一条浏览器 `ResizeObserver loop completed with undelivered notifications.`。
- 插件自己的启动按钮 `#apple-now-playing-launch` 存在；程序化点击后 `#apple-now-playing-page` 出现且 class 为 `is-active`，页面变为 Apple Music 风格播放页（封面/标题/进度条/控制），截图见证据。
- 歌词区此次显示“歌词获取失败 / 重试”，未追查（歌词源/网络或状态字段均未确认）。本轮没有新增兼容 API，只加了诊断与点击验证。
- 证据：`runtime/review/bnm-compat-poc/results-apple-now-playing.json` / `screenshot-apple-now-playing.png`（未提交）。测试后已恢复 Open Orpheus 状态。

### 8.6 AppleNowPlaying “歌词获取失败”根因（2026-12-18）

- 同一首 `Futurism`（22831843）复现：`fetch` 日志中 `music.163.com/api/song/detail` 与 `/api/song/lyric/v1` 均 `TypeError: Failed to fetch`；AMLL gbclstudio 与 GitHub 两个地址 404，stevexmh 镜像也 Failed to fetch。`securitypolicyviolation` 为 0 条。
- 同一 lyric URL 加 `{mode:'no-cors'}` 可返回 opaque 响应，说明 **不是 CSP，是 CORS**：`music.163.com` 的响应没有 `Access-Control-Allow-Origin`（Node 带 `Origin: orpheus://orpheus` 重查也无 ACAO），而返回 404 的 AMLL 镜像带动态 ACAO。
- 同一 URL 走 `window.channel.call('network.fetch', {url, method:'GET', ...})` 得到 HTTP 200：148 字节 JSON，`pureMusic:true`，`lrc.lyric:"[00:05.00]纯音乐，请欣赏\n"`。也就是说这首歌本身是纯音乐，即使跨域放通也不会有逐行歌词；插件最终显示“歌词获取失败”。
- 结论：根因是 **插件 0.6.0 直接 fetch 第三方歌词源被 CORS 拦住 + 这首歌在 AMLL 库无数据且本身为纯音乐**，不是 CSP，也不是 store/播放字段缺失。可行修法（后续已实施，见 §8.7）：给 page 的 `fetch` 加 fallback，经 `channel.call('network.fetch')` 取 `{status,headers,blob}` 并包装最小 Response，或提供 `betterncm.host.net.fetch` 等价物；然后换一首有歌词的歌复测。

### 8.7 fetch CORS fallback 与带歌词曲目复测（2026-12-18）

- 在 bootstrap 给 `window.fetch` 加了 CORS fallback：原 fetch reject 时（http/https、非 no-cors）经 `window.channel.call('network.fetch', {url,method,headers,body,retryCount:0})` 取 `{status, headers, blob}`，构造最小 `Response`（过滤 content-encoding/length/transfer-encoding，支持 AbortSignal）；另补 `betterncm.host.net.fetch(url, opts)` 的 v1 形状结果（`{ok,status,contentType,size,text,bodyBase64,json}`）。
- 调试中修了一个实现 bug：AppleNowPlaying 把 URL 对象传给 fetch，而 fallback 的 URL 归一化只取 string/input.url，导致提前 rejected；补上 `String(input)` 后正常。
- 复测：`Futurism` 的状态从“歌词获取失败”变为 **纯音乐**（network.fetch 返回 200 的纯音乐 JSON）；随后用 `ncm.next()` 逐首找歌词，最终停在 `Bye Bye Love (Nu Jazz Mix)`（22831812）上，页面已显示同步歌词与译文（`Feel the sun light shining down on me…`），截图证明确实渲染。
- 备注：`.apple-now-playing-status` 的 textContent 仍可能读到“正在加载歌词…”，但页面 innerText/截图已有歌词；此状态节点不是可靠的成功标志。测试中 ncm.next 自动开始播放，结束前已用 ncm.pause() 暂停；证据：`results-apple-lyrics-fixed.json` / `screenshot-apple-lyrics-fixed.png`（未提交）。

### 8.8 多插件加载与生命周期（2026-12-18）

- main 现在扫描 `fixture/plugins/*.plugin`（按文件名排序；目录为空时退回 `active.plugin`），逐个解包并传 `{plugins:[...]}`；重复 slug / 解析失败进入 `preloadErrors`。新 `bootstrap-multi.js` 共享 ncm/fs/fetch prelude，逐插件创建独立 `plugin`（EventTarget、logger、按 slug 的 config/storage、hooks）。
- 加载阶段：source eval → 注册 `window.loadedPlugins[slug]` → onLoad → onAllPluginsLoaded → await onLoad Promise（最多 3s）→ onConfig → dispatch load。修了 MaterialYouTheme 预先在 `window.loadedPlugins` 定义只读 getter 的冲突（`Object.defineProperty` 替换）。“loadedPlugins” 现在按文件名顺序稳定。
- 四插件同实例（三个真实 + lifecycle probe）：loadedPlugins = [MaterialYouTheme, advanced-playbar, ncm-comment-filter, bnm-lifecycle-probe]；styleCount 24，bodyClass 含 material-you-theme…apb-active，styleIds 含 md-token-override / ncmcf-comment-filter-style / apb-style；advancedPlayBar=true、NCMCommentFilter=true、三插件 onConfig 均返回 DOM；runtimeErrors=[]。
- 生命周期 probe：onLoad/onAllPluginsLoaded/onConfig 全部触发；`unloadPlugin('bnm-lifecycle-probe')` 调用 onUnload + dispose 两次（cleanup 幂等=1），隐藏 DOM 被移除，loadedPlugins 4→3；`disablePlugin('ncm-comment-filter')` 后 loadedPlugins 剩 theme + playbar，disabled 写入 localStorage。页面重载由 main 的 did-finish-load 监听再次注入：run2 的 disabledAtStart=[ncm-comment-filter]，loadedPlugins = [MaterialYouTheme, advanced-playbar, bnm-lifecycle-probe]，ncm-comment-filter 被 skip，commentFilterStyle/global=false，theme/playbar 仍正常。测试后清掉 disabled，下一次启动 4 个全部恢复。
- 已知限制：按文件名排序，不含 `requirements/loadAfter` 依赖排序；（§8.8 当时）没有自动 cleanup tracker，卸载只走插件自己的 onUnload/dispose（§8.11 已补；NCMCommentFilter 的样式现在禁用即可移除）；当时配置宿主仍未做（§8.9 已补）。证据：`results-multi-smoke.json`、`results-multi-lifecycle-run1.json`、`results-multi-lifecycle-run2.json`、`screenshot-multi-smoke.png`（未提交）。

### 8.9 可见配置宿主 + 启停面板（2026-12-18）

- 页面可用 `window.arco`（undefined）和 `[class*="arco-"]`（0 节点）→ **没有 Arco Design**；用自带的轻量 CSS 仿 Arco 外观（#165dff 主色、浅灰侧栏、4px 圆角、白底 modal），不引外部组件库。CSS 在 `config-host.css`，由 main 注入 `input.configHostCss`。
- 右下浮动 BNM 按钮（`#bnm-compat-open-config`）打开 modal：左侧 4 插件列表（名称/版本/已加载/已禁用）+ 每项禁用/启用按钮，右侧显示当前插件的 onConfig 返回 DOM（实际节点，不 innerHTML 克隆），底部状态 + 重载页面按钮；支持 × / 遮罩 / Esc 关闭，launcher 重开。
- UI 实测：modal 960×589 CSS px；MaterialYou 配置（“打开设置面板” button, htmlLen 75）、AdvancedPlayBar 配置（`.apb-panel` true, htmlLen 14247）、NCMCommentFilter 配置（`.ncmcf-settings` true, htmlLen 1023）依次切出；关闭→launcher 重开正常。
- 启停 UI：点 NCMCommentFilter 的“禁用”→ loaded 变 [MaterialYouTheme, advanced-playbar, bnm-lifecycle-probe]，disabled 列表持久化，该行变“已禁用”、配置区为空；之后再点“启用”→ 页面 reload → main 重新注入 → 4 插件全部加载回来（disabled=[]）。整个 enable reload 的 postReload 结果 runtimeErrors=[]。
- 备注：首次 UI disable run 的 runtimeErrors 有 1 条 MaterialYouTheme 的 `getImageData` SecurityError（跨域封面 taint；宿主代码不调用 getImageData），reload 后的 run 为 0；未继续深挖。开关/禁用仍依赖 reload 兜底，还未接 onConfigChange 自动保存。
- 证据：`results-config-host.json`、`screenshot-config-host.png`、`results-config-host-enable-reload.json`、`log-through-config-host-enable-reload.txt`（未提交）。

### 8.10 onConfig 语义对齐 Windows 版 config-page（2026-12-18）

- 去掉加载期对全部插件调用 `onConfig` 的做法：bootstrap 只记录 `onConfigDeclared`；调用移到配置宿主 `hostSelect`（现在 async），选中/打开时才调用。打开前 4 个插件的 `onConfigInvoked` 全 false、count=0。
- 选中时先显示“正在加载配置…”，await hook；支持同步/Promise、DOM 节点（含 Fragment）、字符串、null（提示“该插件没有返回配置页面内容。”）、reject（可见错误并记录）；token 防过期结果覆盖。重新打开/选中会重新调用（本次：MaterialYou 首次选中后到 count 2，NCMCommentFilter reopen 后 count 2；probe 未选 count 0）。
- 补了 Windows 版 `clientTheme()`/`colorLuma()` 亮度判断：本轮页面 light（bg rgb(234,234,238)，fg rgba(59,58,59,.8)），overlay data-theme=light，并临时给 body 加 `ncm-light-theme`（关闭移除）；深色覆盖 CSS 已写但未在深色页面实测。
- 复测三配置均正常挂载（htmlLen 75 / 14247 / 1023；`.apb-panel`、`.ncmcf-settings` true）；UI 禁用→loaded 3，UI 启用→reload→loaded 4（postEnableReload）。同轮仍出现 MaterialYouTheme `getImageData` SecurityError，`runtimeErrorDetails` 栈为 `wr→Sr→music-corona.min.js`（跨域封面取色），非宿主代码；reload 后的 run runtimeErrors=0。
- 证据：`results-config-host-lazy.json`、`screenshot-config-host-lazy.png`、`log-through-config-host-lazy.txt`、`results-config-host-lazy-enable-reload.json`（未提交）。

### 8.11 自动 cleanup tracker（2026-12-18）

- 按 Windows 版 `src/page/runtime/cleanup.js` 加了 `createCleanupTracker(slug)`：追踪 `setTimeout` / `setInterval` / `requestAnimationFrame`、`EventTarget.addEventListener`、`legacyNativeCmder.appendRegisterCall`、`document.head` 新节点（MutationObserver）。
- source eval、onLoad、onAllPluginsLoaded、按需 onConfig 的调用期都 begin/end；卸载时先走插件自己的 onUnload/dispose，再 `tracker.run()` 清 timer/interval/raf/listener/nativeSub/head 节点，并记录 `summary.cleanupBeforeUnload`/`cleanup` 计数。
- 调试中修了一个点：MutationObserver 回调是异步的，在 end() 里直接 disconnect 会丢同步新增的节点；改为先 `takeRecords()` 再 disconnect（修前 nodes=0、style 未清；修后 nodes=1、style 被清）。
- UI 禁 NCMCommentFilter（不 reload）实测：cleanup = {timers:38, intervals:1, rafs:0, listeners:13, nativeSubs:0, nodes:1}；styleIds 从 [md-token-override, ncmcf-comment-filter-style, apb-style, bnm-compat-config-host-style] 变为 [md-token-override, apb-style, bnm-compat-config-host-style]（styleCount 26→24），commentFilterStyle true→false；theme/playbar 的 mdTokenOverride/advancedPlayBar 仍 true。该轮日志只有一次 inject start + result，无 reload。
- 仍保留的 JS 全局（`NCMCommentFilter` / `NCMCommentFilterApi`）不会被 tracker 删除；Windows 版同样不自动回滚全局。仅追踪同步阶段（Windows 语义），异步回调里后加的资源仍需插件自查。之后 UI 启用→reload→4 插件恢复 loaded、disabled=[]。
- 证据：`results-cleanup-tracker.json`、`screenshot-cleanup-tracker.png`、`log-through-cleanup-tracker.txt`（未提交）。

### 8.12 依赖排序：requirements / loadAfter / loadBefore（2026-12-18）

- main 增加 `sortPluginInputs`（按 Windows `plugin-order.js` 的稳定拓扑）：`requirements` 和 `loadAfter` 作为前置边，`loadBefore` 反转前置边；无依赖保持扫描顺序；缺失引用忽略并记 missing，成环把剩余项按原顺序回退并记 cyclic。`loadOrderInfo` 写入结果。
- 11 插件测试（4 现有 + 7 order probe）：scanned 的 `bnm-order-dependent`/`bnm-order-after` 在 `bnm-order-prereq` 之前且 `bnm-order-before` 在之后；sorted 变为 …before → prereq → dependent → after → missing → cycle-a → cycle-b。`cyclic=[cycle-a,cycle-b]`、`missing=[bnm-order-not-installed]`，warnings 两条都在；11 个 loadedPlugins / orderProbe eval+load 都是该顺序；runtimeErrors=[]。
- 测试完把 7 个 order fixtures 从 active `fixture/plugins` 撤下（留在 `order-fixtures/`，可用 `pack-order-fixtures.cjs` 重新 stage）；默认仍是 4 插件 smoke。证据：`results-dependency-order.json`、`screenshot-dependency-order.png`、`log-through-dependency-order.txt`（未提交）。

### 8.13 8 插件同实例回归（2026-12-18）

- 临时把 BGEnhanced 0.3.8、TinyNCM 1.0.3、daily-recommend-history-30 2.2.1、AppleNowPlaying 0.6.0 加入 fixture（3 真实基础 + lifecycle probe = 8）。加载序：MaterialYouTheme → advanced-playbar → ncm-comment-filter → bnm-lifecycle-probe → BGEnhanced → TinyNCM → daily-recommend-history-30 → AppleNowPlaying。
- 普通运行：8 个 loaded，source eval 全 true，6 个 onLoad 触发（MaterialYouTheme、TinyNCM 无 onLoad）；runtimeErrors=[]；styleCount 30，body 同时带 material-you-theme / BGEnhanced / apb-active / apple-now-playing-replace-native；mdTokenOverride、advancedPlayBar、commentFilterStyle、bgEnhancedBody/DOM、appleLaunch/applePage 均 true。
- UI 回归：host 列表 8 项，7 个 onConfig 均挂载（htmlLen 75/14247/1023/2083/2138/1219/6280）；点 AppleNowPlaying launcher 后 #apple-now-playing-page.is-active，截图显示 Apple 播放页。出现 2 条已知非阻断 runtime error：TinyNCM 的 unhandledrejection（单测时已见）与 MaterialYouTheme 封面 getImageData SecurityError。无新增冲突。
- 8 插件下 UI 禁 NCMCommentFilter：loaded 7，styleIds 去掉 ncmcf-comment-filter-style（其它 style 仍在）；mdTokenOverride/advanced/bgEnhanced/apple 标记仍 true；cleanup {timers:52,intervals:1,listeners:13,nodes:1}，无 reload。随后启用→reload→8 loaded、disabled=[]。
- 限制：只做结构/配置/关键页面级检查，未逐一重测所有功能（如背景图实际显示、日推 export、TinyNCM 交互）；TinyNCM 配置报错仍在。
- 测试后四插件从 fixture/plugins 撤下（默认回 4 插件）；证据：`results-multi-regression-8.json`、`results-multi-regression-8-ui.json`、`results-multi-regression-8-cleanup.json`、`screenshot-multi-regression-8.png`、`screenshot-multi-regression-8-ui.png`（未提交）。

### 8.14 cleanup 边界探针 + 两个已知错误定位（2026-12-18）

- 临时 cleanup-probe：onLoad 同步加 style、listener、setTimeout、setInterval、rAF、legacyNativeCmder.appendRegisterCall；再返回 60ms 后加异步 style 和 timeout 的 Promise。lifecycle unload 它。
- 结果：cleanupBefore = cleanup = {timers:2, intervals:1, rafs:1, listeners:1, nativeSubs:1, nodes:1}；sync style 清除、async style（`bnm-cleanup-async-style`）仍在；unload 后再 dispatch 同一事件 listenerFired 仍=1（listener 已移除）；syncIntervalTicks 300ms 后仍=1（interval 已停）；nativeRemove 为 true 且包装的 removeRegisterCall 被调用 1 次；onUnload hook 也调用。
- 证实盲区：await 后新增的 style/timer 不在 tracker 范围（Windows 同语义，仅同步阶段）；需要插件自己管异步资源。native 订阅 remove 路径可走通。
- TinyNCM 旧错：fetchLog 显示 `orpheus://orpheus/style/res/less/default/css/skin.ls.css` → HTTP 404；其 `(await text()).match(colorCSSRegex).map` 因 null 抛 unhandledrejection。不是 compat 字段缺失，是 Open Orpheus 0.22.3 没有这个旧资源路径。
- MaterialYou 旧错：runtimeErrorDetails 栈仍为 `wr → Sr → music-corona.min.js` 的跨域封面 getImageData；非宿主调用。两项都未修，已定位；测试完 cleanup-probe 与 lifecycle-test 撤下，默认 4 插件。证据：`results-cleanup-probe-boundary.json`、`log-through-cleanup-probe-boundary.txt`（未提交）。

### 8.15 真实功能抽查 + PoC 收尾（2026-12-18）

- 8 插件同实例（3 真实基础 + lifecycle probe + BGEnhanced/TinyNCM/daily-recommend-history-30/AppleNowPlaying）下做真实操作，不再只看加载标记：
  - BGEnhanced：在 config 宿主选它 → 点 CSS 背景类型 → SweetAlert 输入 `linear-gradient(45deg,#ff3b30,#34c759)` → 确认；backgroundList length 1（type `_CSSBackground`），点击该卡片的最后一个 .btn（select）后 current=true；`.BGEnhanced-BackgoundDom` 内元素 style/computed backgroundImage 确为 `linear-gradient(45deg, rgb(255,59,48), rgb(52,199,89))`。本地存储 backgroundlist 临时写入后恢复为 null。
  - daily-recommend-history-30：host 的 config 有导出按钮；点击后 `.dh-export-path` 显示 `已导出：…/daily-history-4940968469-2026-12-18.json`，bridge exists=true；验证后删除文件（cleaned=true，导出目录为空）。
  - AppleNowPlaying：点 launcher 后 page is-active，textLen=300，含歌词 “Feel the sun light shining down on me / 感受阳光洒落我身…”；hasLyricError=false、hasLoading=false。
- 本轮 runtimeErrors 仅 2 条 MaterialYou 跨域封面 getImageData SecurityError；其它正常。
- **PoC 到此收尾**：已证明外部 main-realm 插件形式的 BetterNCM v1 兼容层可行，覆盖 ncm 播放/seek、fs/fetch、多插件生命周期、配置宿主（Windows onConfig 语义）、cleanup tracker、依赖排序、8 插件同实例与上述真实操作。
- 未做（不进入本轮）：hijack（仍暂后）、安装/管理器入口、cleanup 异步盲区自动处理、Open Orpheus 原生 `configuration` 页面接入（选了 Windows 式页内浮层）、TinyNCM 旧 skin.ls.css 404 与 MaterialYou 跨域取色两个插件/环境旧问题。产品化与否待单独决策。
- 证据：`results-spotcheck-8.json`、`screenshot-spotcheck-8.png`、`log-through-spotcheck-8.txt`（未提交）；测试后额外插件/测试计划已撤下，默认 4 插件。

### 8.16 hijack Debugger 探针：setScriptSource 被 V8 禁用（2026-12-18）

- 在 main 加了 opt-in hijack probe（`fixture/hijack-test.json`）：`webContents.debugger.attach('1.3')` → `Debugger.enable` → `setBreakpointByUrl({urlRegex: app.chunk…, lineNumber:0})` → reload → `Debugger.paused` → `getScriptSource` → 在 sourceMappingURL 前 append marker → `setScriptSource` → resume → detach。
- 成功部分：breakpoint 设置在 app.chunk（重载后 scriptParsed id=138，URL 正确），reload 后在 line 0 命中 paused；`getScriptSource` 拿到 5,402,033 字符的 app.chunk 源码（开头为 webpackJsonp.push）。第一次 paused 事件的 callFrame 缺 url/scriptId，导致 Invalid parameters；用 `scriptParsed` 的 scriptId/location.scriptId 回退后拿到 source。
- 阻断：`Debugger.setScriptSource` 返回 ServerError **`setScriptSource functionality no longer available`** —— 当前 Chrome/V8 已禁用 live edit（CDP 文档也标 deprecated）。marker 未应用：注入后 `hijackProbe:null`，4 插件仍正常加载、runtimeErrors=[]（catch 中 resume/detach 后普通注入继续）。
- 结论：ExtraNCM 的 CDP Debugger 源码改写路线（路线 E）不能原样带到这个 Open Orpheus 版本。可选的剩余路线：startup pre-script / webpackJsonp hook / 协议响应改写，均未尝试；hijack 仍未实现。证据：`results-hijack-probe.json`、`log-through-hijack-probe.txt`、`results-hijack-probe-postinject.json`（未提交）。

### 8.17 startup pre-script + webpackJsonp hook（2026-12-18）

- 路线 E 被 `setScriptSource` 禁用后，改用成功 attach 的 debugger 做 `Page.enable` → `Page.addScriptToEvaluateOnNewDocument`（startup source）→ reload。
- startup pre-script 可行：重载后用普通注入读到 `startupProbe=1`、`startupReadyState='loading'`（脚本在 document-start 跑），4 插件正常加载、runtimeErrors=[]。注意注入门若在 reload 后固定等 2.5s 才放行，MaterialYouTheme 会因跨域封面 `getImageData` 在 source eval 阶段失败（3 loaded，可复现）；在 `did-finish-load` 放行后恢复 4 loaded、无错。
- 在 startup 脚本里 hook `window.webpackJsonp.push`：观察到 32 次 chunk push、共 2160 个 module（例：[12] 1181、[37] 8、[31,24,224] 791），`__OO_WEBPACK_HOOK_ERR__=null`，页面/4 插件正常。
- 尝试全量 factory 包装：`hijackModuleWrapped=2043`，载入后 `webpackWrappedRemaining=2160=webpackModulesRemaining`（包装仍在），页面正常、runtimeErrors=[]；但 `hijackModuleProbe` 在注入时和结束时都 null——没有观察到任何 wrapped factory 被调用。单独包装 module 0 同样没有 marker。
- 结论：startup pre-script 与 webpackJsonp hook 的插入/观察可行，但尚未证明能影响真实模块行为（怎么绕过 webpack 运行时的实际调用路径未解）；不能声称 hijack 已通。后续 §8.18 用 push accessor 解决了 factory 调用这一层。证据：`results-startup-probe.json`、`results-startup-webpack-hook.json`、`results-startup-module-wrap.json` 及相关 state/log（未提交）。

### 8.18 push accessor 拦截：webpackJsonp factory hijack 生效（2026-12-18）

- §8.17 的 null 原因：runtime~app.bundle 把 `t.push = d` 之后，d 先把 `moreModules` copy 进内部 module map（`e[f]=t[f]`），**然后**才 `i(d)` 调旧 push（我们的 wrapper）。所以 wrapper 改的是 jsonp 数组，copy 已经发生，太晚。
- 改法：startup 脚本用 `Object.defineProperty(t,'push',{get,set})` 截获 `t.push=d`。get 初始返回普通 Array push；set 里记录 captured=true、preRuntimeCount=0，对当前 t 已有项先 patch，再把 currentPush 换成 wrapper：chunk 到来先 patch module factories，再调用原 d（此时 d 才能 copy 到已包装的 factory）。
- 结果：`webpackRuntimePushCaptured=true`、preRuntimeCount=0、webpackPushCount=12、`hijackModuleWrapped=2002`、`hijackModuleProbe=1701`（bootstrap 时）→ `1856`（结束）、last module "583"、`webpackWrappedRemaining=2160=webpackModulesRemaining`、4 loaded、runtimeErrors=[]。
- 这说明 factory 包装原语已打通：被包装的 module factory 在真实模块加载时被调用约 1856 次。**仍未做**：v1 `hijacks` 规则格式（版本区间 / URL 前缀 / prepend|append|replace|regex）、对具体模块行为的修改（目前只加计数 marker）、dry-run/诊断/回退、RefinedNowPlaying 的 builtin 规则；也仍依赖 webpack 运行时结构并需要一次启动 reload。
- 证据：`results-startup-accessor-hook.json`、`results-startup-accessor-hook-state.json`、`log-through-startup-accessor-hook.txt`、`screenshot-startup-accessor-hook.png`（未提交）。

### 8.19 应用 RNP 真 hijack 规则 + 加载 RefinedNowPlayingNext 3.0.2（2026-12-18）

- 从 RNP 3.0.2 manifest 的真实 `hijacks` 取规则（`>= 3.1.11` → `orpheus://orpheus/pub/hybrid/vendors` → replace `"sagaEffects.put"),` → `"sagaEffects.put"),window?.rnpDispatchHook?.(n),`）。另一条 `>= 2.10.4` → `orpheus://orpheus/pub/core` 的规则在当前 payload 中找不到匹配（无该文件和 from 片段），未应用。
- 在 accessor hook 的 patchChunk 里对 factory 的 `Function.prototype.toString` 找 from，命中后 split/join → `new Function("return (" + patched + ")")` 替换原 factory：`hijackRuleApplied=1`、module `1976`、delta `+29`、ruleError null；`hijackModuleProbe` 1687→1848，loaded 4，runtimeErrors=[]。
- 在 startup 里放 `window.rnpDispatchHook` stub：被调用 5 次（first `"n"`）——说明这条真实 replace 注入的调用确实发生。
- 再把 RNP 3.0.2 作为第 5 个插件放入 fixture：loaded 5（含 RefinedNowPlayingNext）、`domAfter.bodyClass` 含 `refined-now-playing rnp-system-light`、styleCount 38、pluginErrors 空、runtimeErrors=[]。说明真实 RNP 的 source eval/onLoad 通过，并已挂上页面 class。
- 限制：仍是手工取一条规则、按 from 匹配，并无版本区间/URL 前缀的规则引擎；RNP 的 core 规则未匹配，真实 now-playing/歌词页面未逐项验证。（§8.20 已接上最简聚合）
- 证据：`results-hijack-rule-rnp.json`、`results-hijack-rule-rnp-5plugin.json` 及 state/log/screenshot（未提交）。

### 8.20 最简 manifest hijacks 聚合：版本门 + URL 前缀 + 规则统计（2026-12-18）

- 在 PoC main 加 `collectManifestHijackRules(clientVersion)`：读 fixture 所有插件 manifest 的 `hijacks`（版本区间 → URL 前缀 → rule），用简单数字版本比较判断区间；当前 3.1.44.205670 从 RNP 选中 2 条（`>= 2.10.4` 的 core 规则、`>= 3.1.11` 的 vendors 规则），skipped=0。规则 JSON 注入 startup template（`__OO_HIJACK_RULES_JSON__` 占位）。
- startup 模板在每个 webpackJsonp push 用 `document.currentScript.src` 取 chunk URL（失败时 stack 回退，另记 `webpackPushUrls`），只对 URL 前缀匹配的规则做 from 匹配/replace；每条规则统计 urlSeen/fromMatched/applied/error。
- 结果（RNP 第 5 插件）：`hijackRulesSelected=2`；`RefinedNowPlayingNext::orpheus://orpheus/pub/core::0` → urlSeen=false、fromMatched=0、applied=0；`RefinedNowPlayingNext::redux-dispatch-hook` → urlSeen=true、fromMatched=1、applied=1；module 1976、delta +29、rnpDispatchHook 调 5 次。loaded 5、runtimeErrors=[]、probe 1708→1856、wrapped 2009、wrappedRemaining 2160=total 2160、pushLog 40、unique URL 39、styleCount 38、body 有 refined-now-playing/rnp-system-light。
- 也就是说，manifest → 版本门 → URL 前缀 → module → replace 这条**最简**链路已接上。仍未做：`builtin:` 展开、`wrap-export`、版本不匹配的负向实测、多插件/多动作、RNP core 无匹配的替代方案、真实 now-playing/歌词功能、dry-run/回退；规则聚合目前是 PoC 配置路径，不在正式插件管理器里。
- 证据：`results-hijack-manifest-rules.json`、`-state.json`、`log-through-hijack-manifest-rules.txt`、`screenshot-hijack-manifest-rules.png`（未提交）。

### 8.21 builtin: 规则展开成功（2026-12-18）

- 把仓库 `data/hijack-builtins.json` 复制到 PoC fixture，`collectManifestHijackRules` 现在遇 `rule: "builtin:…"` 会展开成真实 from/to；`builtin:lyrics-hook` 一条 from 在 app.chunk 中，`builtin:redux-dispatch-hook` 在 vendors~app~subApp 中。
- 用合成插件 `hijack-builtin-probe` 的 manifest 测试：`>=3.0.0` → vendors → `{rule:"builtin:redux-dispatch-hook",id:"builtin-redux"}`；app.chunk → `{rule:"builtin:lyrics-hook",id:"builtin-lyrics"}`。
- 结果：`hijackRulesSelected=2`；两条均 urlSeen=true、fromMatched=1、applied=1 → `hijackRuleApplied=2`。最后一条 builtin-lyrics 命中 module 370、delta +235；rnpDispatchHook 被调 5 次；onProcessLyrics 的 stub 调用 0 次（本轮未触发歌词管线，不能证明该 hook 实际生效）；synthetic plugin 正常 loaded（5 插件）、runtimeErrors=[]、styleCount 24。
- 限制：只做了 builtin 的显式 from/to 展开（未使用 builtin.chunks 推断 URL，未做版本不匹配负测）；`wrap-export`、真实歌词/now-playing UI、dry-run/回退仍缺；聚合仍是 PoC 配置路径。
- 证据：`results-hijack-builtins.json`、`-state.json`、`log-through-hijack-builtins.txt`、`screenshot-hijack-builtins.png`（未提交）。

### 8.22 v1 hijack 四种动作补齐：replace / regex / prepend / append（2026-12-18）

- 聚合器现在接受 replace/regex（from/to）和 prepend/append（code）：replace 用 split/join，regex 用 `new RegExp(from,'g')`；模块 factory source 逐条应用（不再只第一条，递归更新 src），prepend/append 在 URL 匹配的 chunk push 层处理：prepend 在调用原 callback 前 `eval`，append 用 `setTimeout(0)` 延后执行（近似“chunk 之后”，非严格脚本结束点）。
- 用合成插件 `hijack-actions-probe` 测 4 条规则：chunk170 prepend（改 `window.__OO_ACTION_PREPEND__`）、chunk212 append、vendors~app~subApp chunk 上的 regex（用 `"sagaEffects\\.put"\\)\\,` 匹配 sagaEffects.put → 注入 `window.__OO_ACTION_REGEX__=1,`）与 replace（注入 `window.__OO_ACTION_REPLACE__=1,`）。
- 结果：selected=4；四条规则均 urlSeen=true；prepend/append applied=1；regex/replace fromMatched=1 applied=1；`hijackRuleApplied=4`、appliedEnd=4；`hijackActionFlagsEnd` 四项全 1；loaded 5；runtimeErrors=[]；probe 1814→1858。
- 注意：regex 作用于 module factory 源码而不是整个 chunk 文本；prepend/append 是 chunk 级近似（append 用 setTimeout 0）。仍缺：wrap-export（不是 v1 hijack）、版本不匹配负向实测、多插件与 RNP 真实页面、dry-run/回退。
- 证据：`results-hijack-actions.json`、`-state.json`、`log-through-hijack-actions.txt`、`screenshot-hijack-actions.png`（未提交）。

### 8.23 RNP now-playing/歌词实测通过；补 getSucceededHijacks（2026-12-18）

- RNP 的点击接管走 document capture 的 click（`yv` → `Qh()` 才 `Ev()` 创建 `#rnp-view`）。直接 dispatch `playing/openVinylPage` 会打开原生 vinyl 页（body 有 vinyl-mode/rnp-idle），但 #rnp-view 不存在；正确触发是点击首页 `.miniVinylWrapper`（mini bar），让 RNP 的 capture 处理器 `Qh()` 生效。
- 实测（5 插件，RNP 3.0.2 + manifest 规则）：`#rnp-view` 存在且 1057×654；body 含 `rnp-lyric-page-open mq-playing ... rnp-idle`；点击后首屏可能带 What's New 弹窗（第二次运行 localStorage 后不再出现）。`window.rnpDispatchHook` 为 function。
- 缺 `betterncm.app.getSucceededHijacks` 时 RNP 会 unhandledrejection：`betterncm.app.getSucceededHijacks is not a function`。已实现：从 `window.__OO_HIJACK_RULE_STATS__` 取 applied>0 的 key 返回（RNP 能 filter 到 `RefinedNowPlaying*`）→ 该 rejection 消失、failure notice=false。
- 直接调 `ncm.play()` 返回 true；`playingState 2`；等 2.5s 后 `.rnp-lyrics-line` 55 行，`#rnp-view` innerText 含 "Feel the sun light shining down on me / 感受阳光洒落我身…"；截图可见 RNP 播放页（红封面 + 双语歌词）。`onProcessLyrics` 调用仍 0（RNP 歌词走页面自己的数据；本次未走 hook）。
- 观察：1057px 宽截图左侧标题/版面有裁切（"Mix)"），可能和窗口宽度/RNP 布局有关；没有进一步修。runtimeErrors 仍仅 MaterialYou 跨域 getImageData SecurityError。
- 证据：`results-hijack-rnp-functional.json`、`-state.json`、`log-through-hijack-rnp-functional.txt`、`screenshot-hijack-rnp-functional.png`（未提交）。

### 8.24 9 插件组合回归（8+RNP）+ 版本门负向测试（2026-12-18）

- 在之前 8 插件回归集（MaterialYouTheme/advanced-playbar/ncm-comment-filter/lifecycle-probe/BGEnhanced/TinyNCM/daily-recommend-history-30/AppleNowPlaying）上再加 RNP 3.0.2：loaded 9；manifest rules selected=2、applied=1；`getSucceededHijacks()` 返回 `["RefinedNowPlayingNext::redux-dispatch-hook"]`；pluginErrors 空；runtimeErrors 只有 2 条 MaterialYou 跨域 getImageData。
- **但 RNP now-playing 在 9 插件组合里打不开**：点击 `.miniVinylWrapper` 后 `#rnp-view` 仍 false、body 不加 `rnp-lyric-page-open`，随后 fallback dispatch 也 pageState=closed（5 插件基线是 opened）。截图显示点击后出现的是 **AppleNowPlaying 页面**；其源码的 capture `handleVinyl` 对 `footer .miniVinylWrapper` 调 `open(entry)` 后 `stopImmediatePropagation()`，把 RNP 的 click 接管挡住。把 fixture 顺序换为 RNP 先、Apple 后（loadOrder 也如此）仍然相同。属于两个 now-playing 替代插件的 functional conflict，不是加载失败；未解决（可能应作为互斥/提示）。
- 负向版本门：把 clientVersion 设成 3.1.10，`manifestRulesSelected=1`（只选中 >=2.10.4 的 core 规则；>=3.1.11 在 manifestSkipped 中 reason=version-not-match），`hijackRuleApplied=0`、stats.urlSeen=false，loaded 9、runtimeErrors 1 条 SecurityError。说明版本比较生效。
- 证据：`results-mixed-9-apple-first.json`、`results-mixed-9-rnp-first.json`、`results-hijack-version-negative.json` 及对应 state/log/screenshot（未提交）。

### 8.25 冲突归因对照：去掉 AppleNowPlaying 后 8 插件 + RNP 恢复（2026-12-18）

- fixture：base4（MaterialYouTheme/advanced-playbar/ncm-comment-filter/lifecycle-probe）+ BGEnhanced + TinyNCM + daily-recommend-history-30 + RNP 3.0.2，**不含 AppleNowPlaying** = 8 插件。
- 结果：loaded 8、applied=1；点击 `.miniVinylWrapper` 后 `#rnp-view` 恢复（afterMiniVinylClick.rnpViewId=true）；`ncm.play()` 后 55 行 `.rnp-lyrics-line`，view text 含歌词；pluginErrors 空；runtimeErrors 3 条 MaterialYou SecurityError。
- 对照证实：9 插件组合的 RNP now-playing 失败来自 AppleNowPlaying 对同一 mini-bar click 的 capture 抢占（其 handleVinyl → stopImmediatePropagation），不是其它插件或 hijack 引擎；换序无效。两者应视作**互斥的 now-playing 替代插件**；PoC 没有冲突提示/强制互斥（产品化项，未做）。
- 证据：`results-mixed-8-no-apple-rnp.json`、`-state.json`、`log-through-mixed-8-no-apple-rnp.txt`、`screenshot-mixed-8-no-apple-rnp.png`（未提交）。

### 8.26 PoC 归档（2026-12-18）

- 把原来只在本机 `runtime/review/bnm-compat-poc/`（gitignored）的 PoC 冻结复制到 `docs/archive/open-orpheus-bnm-compat-2026-12/`：约 180 个文件 / 21.5MB；包括 `oo-plugin/` 源码、`startup-hijack-template.js`、各轮 `results-*.json` / `log-through-*.txt` / `screenshot-*.png`、探针 fixture 源、安装/清理脚本、原 `README.md`（存为 RUNBOOK.md）和归档说明 README。
- 未分发：`candidates/` 与 `oo-plugin/fixture/` 的第三方 .plugin zip、`backup/` 数据库备份、`bootstrap.js.corrupted`；`EXCLUDED-THIRD-PARTY.json` 有 path/bytes/sha256 便于重新取得。自建 fixture（04/lifecycle、bnm-poc）有源可重建。docs/README 索引与 roadmap 已加链接。
- §8.1–8.25 中的“未提交”指当时状态；归档后对应证据已在上述目录。PoC 结束后的 profile 仍是清理状态（4 插件 fixture，插件目录/启用行为空）。

### 8.27 独立产品化仓库 ExtraNCM-OpenOrpheus（2026-12-18）

- 新建公开仓库 <https://github.com/wmrasw/ExtraNCM-OpenOrpheus>（初始 commit `0d16813`，branch master，CI success）：pre-alpha scaffold，不是 release。
- 内容：README、docs（STATUS/scope/architecture/roadmap/README）、AGENTS/CONTRIBUTING/NOTICE、Apache-2.0 + CC BY 4.0、`plugin/` 基线（从本仓 archive 复制：main.mjs/bootstrap-multi.js/preload.cjs/config-host.css/metadata.json/startup-hijack-template.js）、npm check/check:links、GitHub Actions CI。
- 主仓不加入产品代码；后续产品化在独立仓做。支持范围初稿：Open Orpheus 0.22.3 / Windows x64 / payload 3.1.44.205670；首先做安装卸载、版本守卫、受支持插件子集验收；冲突按主仓 `incompatibleWith` 模型只透传作者声明，不做核心特判（RNP 与 AppleNowPlaying 的实测冲突两者均未声明，只作文档记录）。
- 仓库描述/homepage 指回本仓 PoC 归档；topics: open-orpheus, betterncm, plugin-framework, electron。
