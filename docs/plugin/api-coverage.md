# BetterNCM API 覆盖情况

> 最后核对：2026-12-11（对照 `src/`、`ui/src/` 当前实现逐项核对；上游文档仅作对照基准，实现差异见“说明”列）
> 插件规范：[v2 规范](./spec-v2.md)（新插件）/ [v1 兼容规范](./spec-v1.md)（存量 BetterNCM 插件）；迁移见 [v1 → v2 迁移指南](./migration-v1-v2.md)。

对照上游：

- [BetterNCM JavaScript API](https://github.com/std-microblock/chromatic/wiki/JavaScript-API)
- [BetterNCM Native API](https://github.com/std-microblock/chromatic/wiki/Native-Plugin-API)
- [BetterNCM 插件库 Manifest 说明](https://github.com/BetterNCM/BetterNCM-Plugins)

状态说明：✅ 已实现 / ⚠️ 部分实现或有降级 / ⏸ 未实现或明确不支持。

本项目的跨进程能力统一由 **host 进程 + CDP + 伴生 helper** 实现，不向客户端进程注入 DLL；因此部分 API 的语义与上游（进程内原生实现）不同，已在说明列标注。

## HTTP API

### app

| API | 状态 | 说明 |
|---|---|---|
| `app.exec(cmd, elevate, showWindow)` | ✅ | host `child_process.exec` 执行；`showWindow` 控制窗口显示，`elevate` 暂未实现（不弹 UAC） |
| `app.getBetterNCMVersion()` | ✅ | 返回运行时版本（当前 `0.7.4`） |
| `app.takeBackgroundScreenshot()` | ✅ | helper 全屏截图（最大宽度 1920），返回 Blob；helper 不可用时返回 null |
| `app.getNCMWinPos()` | ✅ | helper EnumWindows + GetWindowRect；失败回退 `window.screenX/outerWidth` |
| `app.reloadPlugins()` | ⚠️ | 当前为页面 reload；host 会重新扫描插件目录，但不做上游“重新解压所有插件”的步骤 |
| `app.getDataPath()` / `app.getNCMPath()` | ✅ | host `/api/app/info` |
| `app.readConfig(key, def)` / `app.writeConfig(key, value)` | ✅ | host `config.json` |
| `app.showConsole(show)` | ✅ | host 经 CDP `/json/list` 取 `devtoolsFrontendUrl`，用系统浏览器打开客户端渲染进程 DevTools；`show === false` 直接返回 false，未注入 / CDP 不可用时返回 false（是渲染进程 DevTools，不是上游的主进程 console） |
| `app.setRoundedCorner(enable)` | ✅ 兼容占位 | 始终返回 true，不执行实际操作；客户端自绘圆角，DWM 设置无效 |
| `app.openFileDialog(filter, initialDir)` | ✅ | helper WinForms 文件对话框；取消返回空字符串 |
| `app.isLightTheme()` | ✅ | `matchMedia('(prefers-color-scheme: light)')` |
| `app.getSucceededHijacks()` | ✅ | host `/api/hijacks` 已应用记录数组 |
| `app.restart()` | ✅ | 本项目扩展；host 以注入模式重启客户端（`/api/client/start`） |
| `app.crash()` | ⏸ | 接口保留但为 no-op（返回 false，刻意不崩溃） |

### utils

| API | 状态 | 说明 |
|---|---|---|
| `utils.waitForElement` / `waitForFunction` / `debounce` / `delay` | ✅ | 均已实现；`waitForElement` 额外支持传入 parent 节点 |

### ncm

| API | 状态 | 说明 |
|---|---|---|
| `ncm.getNCMPackageVersion / getNCMFullVersion / getNCMVersion / getNCMBuild` | ✅ | 从 CDP 注入阶段取得的客户端版本解析 |
| `ncm.findNativeFunction(obj, identifiers)` | ✅ | 在对象函数源码中查找标识符 |
| `ncm.findApiFunction` / `searchApiFunction` | ✅ | window + webpack 模块缓存扫描，40ms 预算 |
| `ncm.searchForData` | ⏸ | 占位返回 null（未实现深层搜索；常用场景用 `findApiFunction`） |
| `ncm.getPlayingSong / getPlaying / getPlayingProgress` | ✅ | 同步读 dva store 缓存；进度秒级轮询；`getPlayingProgress` 同时提供 `current` / `position` |
| `ncm.getPlaybackState` / `ncm.seek` | ✅ | 状态快照与按秒 seek；0.13.2 修复 seek 后 `getPlayedTime` 旧时间轴导致的回读偏移（offset 校正）；0.14 通过 `AudioPlayer.subscribePlayStatus`（seek/playprogress/playstate，旧事件桥回退）同步原生拖动、恢复播放与状态 |
| `pages.current / onChange / region / watchRegion / mount / back` | ✅ | 0.13 新增；0.14 增补 `mount(page, { slot:'player-content' })` 原生播放页内容插槽与 `isolate:'player'`、opening/closing 期间 region 约 16ms 跟随；插槽只负责插入容器、隔离原生内容与清理，布局/chrome 由插件自行处理；保留播放页状态、主页面、安全内容区、region 自动几何、原生关闭适配 |
| `theme.registerStyle / isActive / owner / onOwnerChange` | ✅ | 0.13 新增；theme 槽位样式托管、owner 信号、卸载清理 |
| `layers.underlay / takeover` | ✅ | 0.13：underlay 真背景（z-index -1）；takeover 1500 用于整页接管 |
| `ncm.play / pause / togglePlay / next / prev / dispatch` | ✅ | 通过 dva dispatch 控制播放 |
| `ncm.openUrl(url)` | ✅ | `os.navigateExternal` |
| `ncm.call(name, ...args)` | ✅ | 透传 `legacyNativeCmder.call`，超时 resolve undefined |
| `ncm.lyrics.*` | ⚠️ | 大部分命令真机返回 true；`color/font/topMost` 等需要桌面歌词窗口激活（否则返回 false），详见 [lyrics-api.md](../framework/lyrics-api.md) |

### fs

| API | 状态 | 说明 |
|---|---|---|
| `fs.readDir / readFileText / readFile` | ✅ | `readFile` 返回 Blob；v1 语义下页面侧 fs 允许任意绝对路径（token 鉴权） |
| `fs.writeFileText / writeFile / mkdir / exists / remove` | ✅ | `writeFile` 支持 Blob / ArrayBuffer；二进制走流式 `/api/fs/writeFileBinary`，不再 base64/请求体上限 |
| `fs.unzip(zip, dest?)` | ✅ | 默认目标 `<zip>_extracted/` |
| `fs.mountFile / mountDir` | ✅ | 返回 host 挂载 URL（token 内嵌）；限制在数据目录 / 插件目录，越权 404 |

### 本项目扩展（BetterNCM 未定义）

| API | 状态 | 说明 |
|---|---|---|
| `betterncm.services` | ✅ | 托盘、通知、全局热键、打开管理器（基于 `legacyNativeCmder`） |
| `betterncm.host.net.fetch` | ✅ | host HTTPS 代理：公网 IP/DNS 校验、逐跳重定向校验、超时/大小上限 |
| `betterncm.host.secrets.*` | ✅ | 敏感字段存 `secrets.json` |
| `betterncm.host.overlay.*` | ✅ | 伴生 helper 透明置顶悬浮窗；v2 走 `ctx.host.overlay` 且全局单实例独占 |
| `betterncm.host.helperStatus / rpc / capabilities` | ✅ | 伴生 helper 状态与 JSON-RPC；v2 被识别插件只允许 `overlay.*`；v1 原始通道保持兼容；见 [helper.md](../framework/helper.md) |
| `betterncm.plugin.getAll / get` | ✅ | 已加载插件上下文 |
| `betterncmFetch` + `BETTERNCM_FILES_PATH` / `API_PATH` / `API_KEY` / `API_PORT` | ✅ | 旧插件兼容全局，host token 自动带上 |
| `window.h` / `window.f` | ✅ | React createElement / Fragment 桥，等 React 注入后挂载 |

## BetterNCM Native API（`betterncm_native`）

| API | 状态 | 说明 |
|---|---|---|
| `fs.readDir / readFileText / readFileTextAsync` | ✅ | 同步桥使用页面内同步 XHR；Async 版回调返回内容 |
| `fs.unzip / rename / writeFileText / remove / exists` | ✅ | 参数与上游一致 |
| `fs.watchDirectory(path, callback)` | ✅ | 页面每 600ms 轮询 host 目录快照，按 mtime/size 变化回调 `(dir, file)`；非 OS 级 watch |
| `app.version()` | ✅ | 函数调用；返回运行时版本 |
| `app.datapath()` / `app.ncmpath()` | ✅ | 函数调用；首次异步拉取 `/api/app/info` 后缓存，未就绪时返回空串 |
| `app.reloadIgnoreCache()` | ✅ | 实际为 `location.reload()`（不额外强制忽略缓存） |
| `app.restart()` | ✅ | host 以注入模式重启客户端 |
| `app.crash()` | ⏸ | no-op（返回 false，刻意不崩溃；HTTP `app.crash` 相同） |
| `native_plugin.getRegisteredAPIs()` / `native_plugin.call()` | ⏸ | 不加载 native DLL；`native_plugin` manifest 会被标记为不支持 |

## Manifest 字段

| 字段 | 状态 | 说明 |
|---|---|---|
| `manifest_version` 1 / 2 | ✅ | 1 为 v1 兼容，2 走 v2 规范 |
| `name` / `version` / `author` / `description` / `slug` | ✅ | slug 缺省时由 name 生成 |
| `injects.Main`（或 `/pub/app.html` 键） | ✅ | v2 也接受 `entry.main` |
| 非 Main 页面 `injects` | ✅ | 支持任意 `orpheus://.../pub/*.html` 目标与 `subApp` 别名；loader 每 3s 发现新 page target 并注入（排除 crashrestore / devtools 页面） |
| 同一页面多个注入文件 | ✅ | 按声明顺序执行 |
| `hijacks` | ✅ | v1 兼容完整支持；v2 需 `client.hijack` 权限（高风险逃生舱）；版本区间 + URL 前缀 + replace/regex/append/prepend，支持 `builtin:` 规则 |
| `startup_script` / v2 `entry.startup` | ✅ | document-start 注入；只注入启用插件，安全模式跳过 |
| `config.schema` | ✅ | 管理器自动渲染表单（v1/v2 共用） |
| `config.page` | ✅ | v2 专用；管理器内 sandbox iframe + postMessage（见下节） |
| `permissions` | ✅ | manifest 声明；安装/更新时确认；运行时检查 v2 是否声明，v1 仅提示不限制 |
| `requirements` / `loadAfter` / `loadBefore` | ✅ | 加载顺序与硬依赖 |
| `engines.ncm` / `engines.extrancm` | ✅ | 加载前校验，不满足时不加载，管理器标记“版本不满足” |
| `engines.api` | ✅ | 当前 API 2.0.0，加载前校验；不满足时管理器标记“版本不满足” |
| `ncm3-compatible` | ✅ | 市场安装 / 更新兼容性判定 |
| `ncm-version-req` | ⚠️ | 仅解析，未强制 |
| `betterncm_version` | ⚠️ | 仅解析，未强制 |
| `noDevReload` | ✅ | `plugins_dev` 变更时跳过自动重载（host 监听抑制） |
| `require_restart` | ✅ | 解析并展示：安装后提示重启、详情页“需要重启”+ 重启按钮；有 `native_plugin` 时同样视为需要重启 |
| `author_link` / `author_links` | ✅ | 两种写法都解析；复数形式取首个链接在管理器展示 |
| `homepage` / `repository` | ✅ | 只接受 http(s)；详情页显示主页/源码链接；市场 `repo` 作为回退 |
| 包根目录 `CHANGELOG.md` | ✅ | 详情页版本行按需读取并弹出 Modal，最多 64 KB；不执行 HTML |
| `fork_of` | ✅ | 详情页展示“Fork 自” |
| `preview` | ✅ | 市场预览图 |
| `type` | ✅ | extension / theme / dependency / library；主题互斥与依赖安装按此处理 |
| `force-install` / `force-update` / `force-uninstall` | ⏸ | 原生层的市场强制安装 / 更新 / 卸载，本项目未实现 |
| `native_plugin` | ⏸ | 不支持进程内 DLL，插件被标记为不支持并禁止启用 |

## v2 规范支持（`manifest_version: 2`）

| 能力 | 状态 | 说明 |
|---|---|---|
| v2 manifest + `api_version` | ✅ | 声明为 2.x 时校验；未声明时不强制升级，非法值拒绝加载 |
| `injects` 多页面 / `entry.startup` | ✅ | 同 v1 机制 |
| `plugin.onLoad(ctx)` / `onAllPluginsLoaded` / `onUnload` / `onDisable` | ✅ | v2 回调传入 `ctx` |
| `ctx.*` 基础 | ✅ | slug / apiVersion / manifest / target / logger / storage / config / saveConfig / dispose |
| `ctx.http.fetch` / `ctx.services` / `ctx.ncm` | ✅ | `ctx.http.fetch` 需 `net.fetch` 权限；`ctx.services`/`ctx.ncm` 是 `betterncm` 同名对象的直接别名（重复的 `ctx.host.netFetch` 已移除） |
| v1 兼容全局（`betterncm.*` / `betterncm_native.*` / `betterncmFetch` / `dom` / `require` / DOM） | ✅ | v2 词法入口经兼容桥守卫：安全能力放行、高风险拦截、中等风险首次提醒；直接 `window.*` 仍可绕过；v1 不变；见 [v2-compat-guard.md](v2-compat-guard.md)；类型见 `types/extrancm-plugin.d.ts` |
| `ctx.fs` / `ctx.assets.url` | ✅ | `ctx.fs` 限定插件数据目录，需 `files` 权限；含 read/write/rename/unzip，二进制写入流式上传 |
| `ctx.fs.pickFile` | ✅ | 0.11：系统选择单个文件后复制到 `plugin-data/<slug>/imports/`；`accept` 必填 |
| `ctx.secrets` | ✅ | 插件级密钥存储，需 `secrets` 权限 |
| `ctx.audio` | ✅ | 音频/FFT 能力，`audio.fft` 需 helper；系统输出 loopback、单实例独占 owner |
| `ctx.market` | ✅ | 市场源管理，需 `market.sources` 权限 |
| `ctx.hasPermission` | ✅ | 权限判定 |
| `ctx.host.overlay` | ✅ | helper 悬浮窗，需 `helper.overlay` 权限；仅 `overlay.*`、单实例独占 owner |
| `ctx.layers` | ✅ | 受控 UI 层级：underlay/content/floating/overlay/modal/toast |
| `ctx.events` | ✅ | song-changed / playback-state / progress 语义播放事件 |
| `ctx.library` / `ctx.libraries` | ✅ | library.apiVersion、导出/依赖方 require/get |
| `ctx.process.spawn` | ✅ | 声明二进制、sha256/平台校验、宿主代启、进程生命周期 |
| `slots` / `userVisible` | ✅ | theme / player / combo 槽位互斥；library 默认 userVisible=false |
| `client.launch` | ✅ | 受控启动客户端，需 `client.launch` 权限 |
| `market.sources` | ✅ | 管理市场源，需 `market.sources` 权限 |
| `audio.fft` | ✅ | helper 音频频谱，可选能力 |
| `config.schema` | ✅ | 管理器表单 |
| `config.page` 沙箱 | ✅ 基础版 | 管理器 iframe `sandbox="allow-scripts allow-forms allow-modals"`，postMessage 初始化 / 保存 / 通知 |
| v2 禁用旧版 `onConfig` | ✅ | v1 插件保留 |
| `engines` 强制拦截 | ✅ | `ncm` / `extrancm` / `api` 均加载前校验 |
| 严格校验 | ✅ 基础 | slug / semver / 入口 / injects 路径 / config.page 存在 / permissions / engines / 依赖字段类型；压缩包有大小和解压上限 |

实现细节与校验规则见 [spec-v2.md](./spec-v2.md)。

## 明确不支持 / 刻意不实现

- native DLL 插件与 `native_plugin.*`（不向客户端进程注入 DLL）；
- `force-install` / `force-update` / `force-uninstall`（不接管客户端安装器）；
- 2.x 客户端专用 DOM / API（仅支持 3.x，见 [compatibility-policy.md](../compatibility/policy.md)）；
- `app.crash` 实际崩溃（接口保留为 no-op）；
- 旧版 CEF 原生窗口 hook（优先用 CDP / 伴生 helper 替代）；
- v2 插件的旧版 `onConfig` 配置页（v1 插件保留）。

## 验证与相关记录

- 真实插件： [real-plugin-compat.md](../archive/real-plugin-compat-2026-12-07.md)、[plugin-matrix.md](../compatibility/README.md)
- 歌词 API： [lyrics-api.md](../framework/lyrics-api.md)
- 播放状态： [playback-state.md](../framework/playback-state.md)
- hijacks / startup_script： [hijacks-plan.md](../framework/hijacks.md)
- 配置页： [plugin-config.md](./config.md)
- 项目进度快照： [PROGRESS.md](../PROGRESS.md)
