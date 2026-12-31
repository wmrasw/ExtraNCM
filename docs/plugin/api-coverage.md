# BetterNCM API 覆盖情况

> 最后更新：2026-12-31（未发布契约文档同步：overlay 多 owner、FFT 多订阅、网易云进程 loopback；前次核对 2026-12-29 / 1.1.34；API 基线 1.0.0）。上游文档仅作对照基准，实现差异见“说明”列。
> 稳定性分级与 1.x 兼容承诺见 [stability.md](./stability.md)；v2 规范见 [spec-v2.md](./spec-v2.md)，v2 API 见 [api-reference-v2.md](./api-reference-v2.md)；v1 存量插件见 [spec-v1.md](./spec-v1.md)；迁移见 [migration-v1-v2.md](./migration-v1-v2.md)。

对照上游：

- [BetterNCM JavaScript API](https://github.com/std-microblock/chromatic/wiki/JavaScript-API)
- [BetterNCM Native API](https://github.com/std-microblock/chromatic/wiki/Native-Plugin-API)
- [BetterNCM 插件库 Manifest 说明](https://github.com/BetterNCM/BetterNCM-Plugins)

状态说明：✅ 已实现 / ⚠️ 部分实现或有降级 / ⏸ 未实现或明确不支持。

稳定性列：**Stable** = 纳入 1.x 契约承诺；**Experimental** = 可用但不承诺；**高风险** = 版本耦合/逃生口，不承诺（详见 [stability.md](./stability.md)）；**v1** = v1 兼容层（信任模式，不承诺跨客户端）；**不支持** = 明确不提供。

本项目的跨进程能力统一由 **host 进程 + CDP + 伴生 helper** 实现，不向客户端进程注入 DLL；因此部分 API 的语义与上游（进程内原生实现）不同，已在说明列标注。

## HTTP API

### app

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `app.exec(cmd, elevate, showWindow)` | ✅ | 高风险（v1） | host `child_process.exec` 执行；`showWindow` 控制窗口显示，`elevate` 未实现（不弹 UAC）；子进程环境带 `BETTERNCM_PROFILE=<ExtraNCM 数据目录>`（供 BetterNCM 生态伴生程序定位数据目录）；v2 守卫拦截，v2 请用 `ctx.process.spawn` + `binaries` 或保持 v1 |
| `app.getBetterNCMVersion()` | ✅ | v1 | 返回**框架版本**；1.0 起与 `package.json` 版本一致（`betterncm.version` 与 `betterncm_native.app.version()` 同源） |
| `app.takeBackgroundScreenshot()` | ✅ | v1（helper 可选） | helper 全屏截图（最大宽度 1920），返回 Blob；helper 不可用时返回 null；v2 守卫首次调用提醒 |
| `app.getNCMWinPos()` | ✅ | v1（helper 可选） | helper EnumWindows + GetWindowRect；失败回退 `window.screenX/outerWidth` |
| `app.reloadPlugins()` | ⚠️ | v1 | 当前为延时页面 reload；host 会重新扫描插件目录，但不做上游“重新解压所有插件”的步骤；v2 提醒 |
| `app.getDataPath()` / `app.getNCMPath()` | ✅ | v1 | host `/api/app/info` |
| `app.readConfig(key, def)` / `app.writeConfig(key, value)` | ✅ | v1 | host `config.json`；v2 首次调用提醒，建议 `ctx.config`/`ctx.storage` |
| `app.showConsole(show)` | ✅ | v1 | host 经 CDP `/json/list` 取 `devtoolsFrontendUrl`，用系统浏览器打开客户端渲染进程 DevTools；`show === false` 直接返回 false，未注入 / CDP 不可用时返回 false（渲染进程 DevTools，不是上游主进程 console） |
| `app.setRoundedCorner(enable)` | ✅ 兼容占位 | v1 | 始终返回 true，不执行实际操作；客户端自绘圆角，DWM 设置无效 |
| `app.openFileDialog(filter, initialDir)` | ✅ | v1（helper 可选） | helper WinForms 文件对话框；取消返回空字符串；v2 守卫拦截，请用 `ctx.fs.pickFile` |
| `app.isLightTheme()` | ✅ | v1 | `matchMedia('(prefers-color-scheme: light)')` |
| `app.getSucceededHijacks()` | ✅ | v1 | host `/api/hijacks` 已应用记录数组 |
| `app.restart()` | ✅ | v1 | 本项目扩展；host 以注入模式重启客户端（`/api/client/start`）；v2 首次调用提醒，建议由管理器/用户触发 |
| `app.crash()` | ⏸ | 不支持 | 接口保留但为 no-op（返回 false，刻意不崩溃）；HTTP `app.crash` 相同 |

### utils

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `utils.waitForElement` / `waitForFunction` / `debounce` / `delay` | ✅ | v1 | 均已实现；`waitForElement` 额外支持传入 parent 节点 |

### ncm

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `ncm.getNCMPackageVersion` / `getNCMFullVersion` / `getNCMVersion` / `getNCMBuild` | ✅ | v1 | 从注入阶段取得的客户端版本解析（`APP_CONF.appver` / UA） |
| `ncm.findNativeFunction(obj, identifiers)` | ✅ | 高风险 | 在对象函数源码中查找标识符；依赖客户端内部实现；v2 首次调用提醒 |
| `ncm.findApiFunction` / `searchApiFunction` | ✅ | 高风险 | window + webpack 模块缓存扫描，40ms / 2500 次预算；v2 首次调用提醒 |
| `ncm.searchForData` | ⏸ | 高风险 | 占位返回 null（未实现深层搜索；常用场景用 `findApiFunction`）；v2 首次调用提醒 |
| `ncm.getPlayingSong` / `getPlayingProgress` | ✅ | Stable（读取） | 同步读 dva store 缓存；`getPlayingProgress` 同时提供 `current` / `position`；进度播放中由原生 playprogress 约 250ms 节流，回退约 1Hz |
| `ncm.getPlaying` | ✅ | v1（高风险 / 不承诺） | v1 别名（返回 `{id,title,type:'normal'}`）；不纳入 v2 Stable 读取契约，见 [stability.md](./stability.md) §11 |
| `ncm.getPlaybackState` / `ncm.seek` | ✅ | Stable 契约 | 状态快照与按秒 seek；`seek` 优先通过 `AudioPlayer.subscribePlayStatus`（`seek`/`playprogress`/`playstate`，旧 `legacyNativeCmder` 事件桥回退）同步原生拖动、恢复播放与状态，并用 offset 校正 `getPlayedTime` 旧时间轴；3.1.44 验证，一起听/语音/3.1.41 未覆盖 |
| `ncm.play` / `pause` / `togglePlay` / `next` / `prev` / `dispatch` | ✅ | Stable（play..prev）/ 高风险（dispatch） | play/pause/toggle/next/prev 通过 dva dispatch 控制播放（`play` 带 `triggerScene:'unknown'` 以支持重载后首次播放）；`dispatch` 为低层逃生口，store 未找到返回 false，v2 首次调用提醒 |
| `ncm.openUrl(url)` | ✅ | v1 | `channel.call('os.navigateExternal', url)` |
| `ncm.call(name, ...args)` | ✅ | 高风险 | 透传 `window.channel.call`；同步返回底层结果，异常/不存在返回 undefined；v2 首次调用提醒。**不是 Leafmy BetterNCM-v3 分支的 Promise 包装**；需要回调结果时用 `channel.call(cmd, cb, args)`，见 notes |
| `ncm.lyrics.*` | ⚠️ | 高风险 / 不承诺 | 走 `legacyNativeCmder` 原生命令；大部分命令真机返回 true；`color/font/topMost` 等需要桌面歌词窗口激活（否则返回 false），详见 [lyrics-api.md](../framework/lyrics-api.md) |

> `ctx.pages` / `ctx.theme` / `ctx.menu` / `ctx.layers` 不是 `ncm` 成员，v2 用法见下方 [v2 ctx 扩展](#v2-ctx-扩展v2-专属)。

### fs（v1 兼容）

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `fs.readDir / readFileText / readFile` | ✅ | v1 | `readFile` 返回 Blob；v1 语义下页面侧 fs 允许任意绝对路径（token 鉴权） |
| `fs.writeFileText / writeFile / mkdir / exists / remove` | ✅ | v1 | `writeFile` 支持 string / Blob / ArrayBuffer；二进制走流式 `/api/fs/writeFileBinary` |
| `fs.unzip(zip, dest?)` | ✅ | v1 | 默认目标 `<zip>_extracted/` |
| `fs.mountFile / mountDir` | ✅ | v1（v2 不提供） | 返回 host 挂载 URL（token 内嵌）；限制在数据目录 / 插件目录，越权 404；v2 守卫拦截，请用 `ctx.fs` / `ctx.fs.pickFile` / `ctx.assets.url` |

### 本项目扩展（BetterNCM 未定义）

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `betterncm.env` | ✅ | v1（v2 用 `ctx.env`） | 只读环境快照：framework、frameworkVersion、host、hostVersion、adapterVersion；见 [spec-v2.md](./spec-v2.md) §3 与 [api-reference-v2.md](./api-reference-v2.md) |
| `betterncm.services` | ✅ | v1 / Stable 可用 | 托盘、通知、全局热键、打开管理器（基于 `legacyNativeCmder`）；`ctx.services` 别名 |
| `betterncm.host.net.fetch` | ✅ | v1（v2 用 `ctx.http.fetch`） | host HTTPS 代理：公网 IP/DNS 校验并固定已校验地址连接（防 DNS rebinding）、逐跳重定向校验、超时/大小上限 |
| `betterncm.host.secrets.*` | ✅ | v1（v2 用 `ctx.secrets`） | 敏感字段存 `secrets.json` |
| `betterncm.host.overlay.*` | ✅ | v1（v2 用 `ctx.host.overlay`） | helper 透明置顶悬浮窗；v2 `showText/update/hide/close`（旧文本单实例）+ `showPage` 自定义 HTML（handle）；page 多 owner（每 owner 最多 4 个、全局最多 8 个），可与旧文本共存；存在任意 v2 overlay owner 时 v1 原始 overlay 通道被拒；v1 额外保留 setClickThrough |
| `betterncm.host.helperStatus / rpc / capabilities` | ✅ | v1 / 高风险 | 伴生 helper 状态与 JSON-RPC；helper 可选，版本 `0.6.0`；v2 被识别插件只允许 `overlay.*`（`/api/helper/rpc`）；v1 原始 overlay 通道在无 v2 overlay owner 时保持兼容；能力不承诺；见 [helper.md](../framework/helper.md) |
| `betterncm.plugin.getAll / get` | ✅ | v1 | 已加载插件上下文；v2 守卫拦截，请用 `ctx.library` / `ctx.libraries` 与事件 |
| `betterncmFetch` + `BETTERNCM_FILES_PATH` / `API_PATH` / `API_KEY` / `API_PORT` | ✅ | v1 | 旧插件兼容全局，host token 自动带上；v2 守卫拦截 `betterncmFetch` |
| `window.h` / `window.f` | ✅ | v1 | React createElement / Fragment 桥，等 React 注入后挂载 |

## BetterNCM Native API（`betterncm_native`）

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `fs.readDir / readFileText / readFileTextAsync` | ✅ | v1 | 同步桥使用页面内同步 XHR；Async 版回调返回内容；v2 守卫拦截整个 `fs` |
| `fs.unzip / rename / writeFileText / remove / exists` | ✅ | v1 | 参数与上游一致 |
| `fs.watchDirectory(path, callback)` | ✅ | v1 | 页面每 600ms 轮询 host 目录快照，按 mtime/size 变化回调 `(dir, file)`；非 OS 级 watch |
| `app.version()` | ✅ | v1 | 函数调用；返回**框架版本**（1.0 起与 `package.json` 一致） |
| `app.datapath()` / `app.ncmpath()` | ✅ | v1 | 函数调用；首次异步拉取 `/api/app/info` 后缓存，未就绪时返回空串 |
| `app.reloadIgnoreCache()` | ✅ | v1 | 实际为 `location.reload()`（不额外强制忽略缓存）；v2 首次调用提醒 |
| `app.restart()` | ✅ | v1 | host 以注入模式重启客户端；v2 首次调用提醒 |
| `app.crash()` | ⏸ | 不支持 | no-op（返回 false，刻意不崩溃；HTTP `app.crash` 相同） |
| `native_plugin.getRegisteredAPIs()` / `native_plugin.call()` | ⏸ | 不支持 | 不加载 native DLL；`native_plugin` manifest 会被标记为不支持 |

## Manifest 字段

| 字段 | 状态 | 说明 |
|---|---|---|
| `manifest_version` 1 / 2 | ✅ | 扫描器**只接受 1 或 2**；缺失/其它值报错（不按 v1 处理）；1 为 v1 兼容，2 走 v2 严格校验 |
| `name` / `version` / `author` / `description` / `slug` | ✅ | v1 的 slug 缺省时由 name 生成；v2 要求 slug 必填且严格安全字符；version v2 必须严格 semver |
| `injects.Main`（或 `/pub/app.html` 键） | ✅ | v2 也接受 `entry.main`；入口必须为包内 `.js/.mjs` |
| 非 Main 页面 `injects` | ✅ | 支持任意 `orpheus://.../pub/*.html` 目标与 `subApp` 别名；loader 每 3s 发现新 page target 并注入（排除 crashrestore / devtools 页面） |
| 同一页面多个注入文件 | ✅ | 按声明顺序执行 |
| `hijacks` | ✅ | v1 兼容完整支持；v2 需 `client.hijack` 权限（高风险逃生舱）；版本区间 + URL 前缀 + replace/regex/append/prepend，支持 `builtin:` 规则；**规则依赖客户端内部结构，不保证跨客户端版本生效**；安全模式禁用 |
| `startup_script` / v2 `entry.startup` | ✅ | document-start 注入；只注入启用插件，安全模式跳过 |
| `config.schema` | ✅ | 管理器自动渲染表单（v1/v2 共用）；支持子集见 [config.md](./config.md) |
| `config.page` | ✅ | v2 专用；管理器内 sandbox iframe + postMessage（协议/CSP 见 [config.md](./config.md)） |
| `permissions` | ✅ | manifest 声明；安装/更新时确认；运行时检查 v2 是否声明，v1 仅提示不限制；`storage` 为基线能力不需声明 |
| `requirements` / `loadAfter` / `loadBefore` | ✅ | 加载顺序与硬依赖 |
| `engines.ncm` / `engines.extrancm` | ✅ | 加载前校验，不满足时不加载，管理器标记“版本不满足”；1.0 起新插件示例/模板使用 `extrancm: ">=1.0.0"` |
| `engines.api` | ✅ | 当前 API 2.0.0，加载前校验；不满足时管理器标记“版本不满足” |
| `slots` | ✅ | v2 独占槽位 `theme` / `player`（组合两者都写）；互斥冲突由启用/安装流程处理；仅写 `type:"theme"` 且未写 `slots` 时按兼容映射归一化为 `["theme"]`（v1/v2 一致），播放页接管不自动推断 |
| `userVisible` | ✅ | 默认 **true**；false 用于纯库/不直接展示，管理器归入依赖/库分组；v2 必须为布尔 |
| `type` | ✅ | extension / theme / dependency / library；主题互斥与依赖安装按此处理 |
| `library` | ✅ | v2 仅 `type:"library"` 可用，必须声明 `library.apiVersion`；运行时 `ctx.library.export` 导出、依赖方 `ctx.libraries.require` 获取 |
| `binaries` | ✅ | v2 `process.spawn` 声明；id/path/sha256/platform/purpose 校验；未声明的包内可执行文件校验失败（含嵌套 `.zip`/`.plugin` 归档内的可执行文件）；宿主代启、生命周期清理 |
| `client.launchArgs` | ✅ | v2 需 `client.launch` 权限；白名单 `--force-device-scale-factor`（0.5–3），最多 8 项；详情页冲突提示，启动时先声明者胜并写日志 |
| `incompatibleWith` | ✅ | 最多 16 项、合法 slug、不含自己/重复；提示性声明，不阻止安装/启用；兼容上游旧字段 `incompatible`（合并去重） |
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
| `force-install` / `force-update` / `force-uninstall` | ⏸ | 原生层的市场强制安装 / 更新 / 卸载，本项目未实现 |
| `native_plugin` | ⏸ | 不支持进程内 DLL，插件被标记为不支持并禁止启用 |

## v2 ctx 扩展（v2 专属）

> 以下不是 BetterNCM 上游 API；`ctx.pages` / `ctx.theme` / `ctx.layers` 也不再列在 `ncm` 表中。Stable 项在 1.x 内保持兼容，稳定性细节见 [stability.md](./stability.md)。

### 页面 / 主题 / 层级 / 事件 / 库

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `ctx.pages.current / onChange / region / watchRegion` | ✅ | Stable（黑胶+主页面） | 黑胶页状态来自 `page:vinylPage`，主页面取可见 `#page_pc_*`；`region('content')` 自动几何；`watchRegion` 首次立即回调；`opening/closing` 约 16ms 刷新；回退页 `source:'page'` 为 Experimental |
| `ctx.pages.mount(node, { area, layer, isolate })` | ✅ | Stable | `layer: 'content'` 或 `'takeover'`；`isolate` 仅 takeover：默认 true 整层隔离、`'player'` 只隐藏原生播放页内容；自动跟随 region；返回卸载函数 |
| `ctx.pages.mount(node, { slot: 'player-content' })` | ✅ | Stable 1.0 契约 | 0.14 增补、1.0 精简为最小插槽：插入 `#vinyl-page-container` + 隔离 `#page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay` + 卸载清理；布局/chrome 由插件自管；**0.14 `fullBleed/hideFooter` 旧选项不兼容**；仅黑胶页容器；回退页抛错；覆盖矩阵见 stability.md §9（FM 经黑胶已验证；语音/一起听/3.1.41 未覆盖） |
| `ctx.pages.back()` | ✅ | Stable（黑胶）/ Experimental（回退页） | 黑胶页原生关闭适配（`native-button` / `native-button-after-wake` / `escape`；失败 `failed/error`）；回退页仅尝试 Esc，失败 `unsupported`；未打开 `method:'none'`；成功返回时页面可能已先关闭 |
| `ctx.theme.registerStyle / isActive / owner / onOwnerChange` | ✅ | Stable | 0.13 新增 `registerStyle`；**owner 信号（`isActive`/`owner`/`onOwnerChange`）0.13.1 起**；仅 `slots` 含 theme 的 v2 插件提供（`type:"theme"` 未写 `slots` 时按兼容映射归一化为 `["theme"]`）；托管 style、同 id 替换、卸载清理、运行时槽位守卫；原生菜单背景/圆角等 CSS 不受控（v2 用 `ctx.menu` 做 payload 改写） |
| `ctx.menu.onOpen / setIconColor` | ✅ | Experimental | 1.1.32 新增、1.1.33 收口：payload-only 改写 `winhelper.popupMenu`：`onOpen(menu)` 中可 hide/update/addAfter 等；字段 `id/text/enabled/separator/icon/iconColor/hotkey/children/hidden`；`iconColor` CSS↔`#AABBGGRR`；onClick 由追加 `pc-new` 的 `winhelper.onmenuclick` 监听触发，不覆盖页面 websdk 原动作，info 为 { menuId, actionId, appMode }；不渲染 HTML，不能改菜单背景/圆角/字体；跳过 `push_*`；无需权限、v2 专属、卸载清理；1.1.33 提前占位 channel.call 保证 v1 theme wrapper 在外；实测 material-u-theme 共存，md3e-glass 自绘时 ctx.menu 不参与；OO 0.22.4 不消费 image_color，iconColor 无可视效果 |
| `ctx.layers.underlay / takeover` 及全部层级 | ✅ | Stable（约定） | 0.13：underlay 真背景（z-index -1）、takeover 1500 整页接管与底层隔离；`mount` 返回卸载函数；**约定/推荐，非强制、非沙箱**；未知层级抛错 |
| `ctx.events.on / once` | ✅ | Stable | song-changed / playback-state / progress；未知事件/非函数抛错；once 已实现；progress 播放中约 250ms 节流（原生 playprogress）、回退约 1Hz；卸载自动退订 |
| `ctx.library.export / ctx.libraries.require / get` | ✅ | Stable | library.apiVersion、导出/依赖方 require（10s 超时、版本校验）/get；**未声明依赖或库未加载时 get() 抛错**；已加载未导出返回 `undefined`；v1 library 仍只能用全局变量 |
| `ctx.pages` 回退页与回退 `back()` | ⚠️ | Experimental | 旧式/FM/语音可见容器检测仅合成验证；一起听/语音/3.1.41 未覆盖；回退页无统一关闭命令 |

### 托管能力与规范

| API | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `ctx.fs` | ✅ | Stable | 限定 `plugin-data/<slug>/`，需 `files`；read/write/rename/unzip；二进制流式上传；越界拒绝 |
| `ctx.fs.pickFile` | ✅ | Stable | 0.11：系统选择单个文件后复制到 `plugin-data/<slug>/imports/`；`accept` 必填**数组**（MIME/扩展名/`*/*`）；`*/*` 无额外二次提示；默认 64MB/硬上限 256MB；返回 `{path,name,storedName,size}`；需 `files` |
| `ctx.http.fetch` | ✅ | Stable | 需 `net.fetch`；HTTPS 公网；body 仅 string/JSON 可序列化；timeout 默认 12s/上限 600s；maxBytes 默认 2MB/上限 512MB；返回含 `contentType`；`text` 截断 20 万字符；DNS 校验后固定地址连接（防 rebinding） |
| `ctx.local.fetch` | ✅ | Stable | 需 `local.net`（仅 v2）；本机/局域网 HTTP(S)（loopback、RFC1918、link-local、ULA、mapped 等，域名按 DNS 校验并固定地址连接）；拒绝公网目标；无逐主机白名单；其余选项同 `ctx.http.fetch` |
| `ctx.secrets` | ✅ | Stable | 插件级密钥存储，需 `secrets`；get string/null；set/remove boolean |
| `ctx.process.spawn / kill` | ✅ | Stable | 声明二进制、sha256/平台校验、宿主代启（无 shell、cwd plugin-data）、参数 32×2048、进程树清理；Windows 最小环境白名单含 `SystemDrive`/`ProgramData`；需 `process.spawn` |
| `ctx.process.exec` | ⏸ | 不支持 | 未实现；`exec` 仅 manifest/安装确认 |
| `ctx.audio.openStream` | ✅ | 新增（helper 0.6.0） | 音频 PCM 流；需 `audio.stream` + helper；Float32LE、mono/stereo 交错、chunkMs 20–250、不重采样（`sampleRate` 实际值）；与 `openFFT` 共享采集/source 仲裁；SSE `/api/audio/stream/events`（base64 PCM + meta）；`onError/onClosed`、`getSnapshot()`、`onData(pcm, meta)`；返回 `available/streamId/channels/chunkMs/format/sampleRate/captureChannels/source/sourceUsed/fallback/fallbackReason?/getSnapshot/close` |
| `ctx.audio.openFFT` | ✅ | Stable 契约 | 音频/FFT；需 `audio.fft` + helper；WASAPI 系统输出或网易云进程树 loopback（默认 `source:'netease'`，失败回退系统输出，带 `sourceUsed/fallback/fallbackReason`）、1024 点、8–256 bins、1–30fps；多插件/多订阅共享一路采集，按订阅降采样/节流；SSE `/api/audio/fft/stream`（需 capability + `streamId`，按 `seq` 去重）；`meta` 含 `at/seq/sampleRate/channels/sourceUsed/fallback`；`onError/onClosed`、`getSnapshot()`；`source` 仅 `netease`/`system`；返回 `available/streamId/bins/fps/sampleRate/channels/source/sourceUsed/fallback/fallbackReason?/getSnapshot/close` |
| `ctx.host.overlay` | ✅ | Stable 契约（2026-12-28 扩展；未发布多 owner 扩展） | helper 悬浮窗，需 `helper.overlay`；旧 `showText/update/hide/close`（单实例；无 id 方法只作用于文本 overlay，无 id `close()` 只关自己的文本与 page 窗口）+ `showPage(options)` → 带 `id` 的 handle（update/setBounds/setOpacity/setClickThrough/show/hide/close，按 owner 校验）；page 多 owner（每 owner 最多 4 个、全局最多 8 个）可与旧文本共存；逐窗口 onMessage/onReady/onClosed/onError；页面经 `window.extrancmOverlay.onData` 收数据、`postMessage` ↔ handle.onMessage；`/api/helper/status` 的 `owners.overlay` 为 `{text,pages,pageCount}`；仅 `overlay.*` 方法 |
| `ctx.market.addSource / removeSource / listOwnSources` | ✅ | Stable | 需 `market.sources`；addSource 返回 `{source,sources}`，`id` 由宿主生成，移除用返回的 `source.id`；HTTPS-only、每插件最多 8 个、禁用/卸载清理 |
| `ctx.hasPermission` | ✅ | Stable | `Promise<boolean>` 权限判定；v1 恒 true |
| `ctx.assets.url` | ✅ | Stable | 插件包内只读资源 URL |
| `ctx.config.schema` | ✅ | Stable | 管理器表单；支持 min/max/multipleOf/pattern/format:color/secret/required，以及 date/file/font/slider/textarea/notice 控件、visibleWhen 条件显示与可折叠分组、字段级校验与 dirty 离页确认 |
| `ctx.config.page` | ✅ | Stable 协议 | manager sandbox iframe + postMessage init/ready/save/notify；CSP 为 `default-src 'none'` 等实际值（见 [config.md](./config.md)）；`theme/colorScheme` 当前固定 dark；UI 隔离，非完整安全沙箱 |
| v2 兼容桥守卫 | ✅ | Stable 契约 | v2 词法入口的 `betterncm`/`betterncm_native`/`betterncmFetch`/`require('betterncm')`：放行/拦截（`EXTRANCM_V2_COMPAT_BLOCKED`）/首次提醒；**非沙箱**，`window.*` 可绕过；v1 不变；见 [v2-compat-guard.md](./v2-compat-guard.md) |
| `client.launch` | ✅ | Stable | 白名单 `--force-device-scale-factor`（0.5–3），最多 8 项；详情页冲突提示 + 启动时先声明者胜并写日志；只作用于 ExtraNCM 启动的客户端 |
| `client.hijack` | ✅ | 高风险 / 不承诺 | 按客户端版本改写内部脚本；需权限 + `hijacks`；安全模式禁用；**规则跨客户端版本不承诺** |
| `slots` / `userVisible` | ✅ | Stable | theme / player / combo 槽位互斥；`userVisible` 默认 **true**（library 通常显式 false）；v1 `type:theme` 映射 theme |
| 生命周期（onLoad/onAllPluginsLoaded/onConfigChange/onUnload/onDisable/onUninstall/dispose） | ✅ | Stable | 回调传 ctx；只有 `onLoad` 被等待/跟踪；用户卸载清理路径会 await `onUninstall`（2s 总超时），其余同步不等待 Promise；onAllPluginsLoaded 传 ctx；清理见 [lifecycle.md](./lifecycle.md) |
| v1 兼容全局（`betterncm.*` / `betterncm_native.*` / `betterncmFetch` / `dom` / `require` / DOM） | ✅ | 见 stability.md | v2 词法入口经兼容桥守卫：安全能力放行、高风险拦截、中等风险首次提醒；直接 `window.*` 仍可绕过；v1 不变；类型见 `types/extrancm-plugin.d.ts` |
| `ctx.services` / `ctx.ncm` | ✅ | Stable 契约 / 旧方法高风险 | `ctx.services`/`ctx.ncm` 与 `betterncm` 同名对象为同一原始对象；`ctx.ncm` 播放读取/控制/seek 为 Stable 契约，旧 v1 方法不承诺 |

## v2 规范支持（`manifest_version: 2`）

| 能力 | 状态 | 说明 |
|---|---|---|
| v2 manifest + `api_version` | ✅ | `manifest_version` 必须为 2；声明 `api_version` 时须为 2.x；未声明不强制升级，非法值拒绝加载 |
| `injects` 多页面 / `entry.startup` | ✅ | 入口（`entry.main` / `injects.Main` / `injects["/pub/app.html"]`）与 injects 文件校验 `.js/.mjs` 且存在；`startup` 与 `config.page` 校验包内存在；`startup` 未校验扩展名 |
| 生命周期与钩子 | ✅ | `onLoad`/`onAllPluginsLoaded`/`onConfigChange`/`onUnload`/`onDisable`/`onUninstall`/`ctx.dispose`；回调传 ctx；仅 onLoad 等待/跟踪 |
| v2 禁用旧版 `onConfig` | ✅ | 运行时忽略并输出一次 `[v2-compat]` 提醒；管理器不上报旧配置入口；渲染器拒绝 v2；v1 保留 |
| `engines` 强制拦截 | ✅ | `ncm` / `extrancm` / `api` 均加载前校验（`engineError`） |
| 严格校验 | ✅ | manifest_version / slug / semver / 入口 / injects 路径 / config / permissions / engines / binaries / hijacks / library / slots / incompatibleWith / client.launchArgs；压缩包大小与数量上限 |
| `requirements` / 库导出 | ✅ | 硬依赖与加载顺序；v2 library 导出/require/get/API 版本；v1 library 仅全局变量 |
| `config.page` 沙箱 | ✅ | iframe `sandbox="allow-scripts allow-forms allow-modals"`，postMessage init/ready/save/notify；256KiB/5s ready/12s 加载超时；CSP 实际值见 [config.md](./config.md)；`theme/colorScheme` 固定 dark |
| SSE 配置/动作推送 | ✅ | `/api/runtime/actions/stream`（约 150ms）；EventSource 不可用回退 1.5s 轮询 |
| 槽位冲突与市场计划 | ✅ | theme/player 独占、combo 同时占用；启用/安装提示并停用冲突项；运行时 theme 槽守卫 |
| 兼容桥守卫 | ✅ | 见上；实现 `src/page/runtime/v2-compat-guard.js`；规则见 [v2-compat-guard.md](./v2-compat-guard.md) |

## 明确不支持 / 刻意不实现

- native DLL 插件与 `native_plugin.*`（不向客户端进程注入 DLL）；
- `force-install` / `force-update` / `force-uninstall`（不接管客户端安装器）；
- 2.x 客户端专用 DOM / API（仅支持 3.x，见 [policy.md](../compatibility/policy.md)）；
- `app.crash` 实际崩溃（接口保留为 no-op）；
- 旧版 CEF 原生窗口 hook（优先用 CDP / 伴生 helper 替代）；
- v2 插件的旧版 `onConfig` 配置页（v1 插件保留）；
- v2 通用 `mountFile/mountDir`、任意 `process.exec`、下载后执行（`process.download-exec`）；
- v2 运行时沙箱/强隔离、`ctx.layers` 强制 z-index 限制、`ctx.theme` 覆盖原生右键菜单/原生窗口（`ctx.menu` 只做 payload 级改写，不提供自绘菜单渲染）；
- 跨客户端版本保证 hijack 规则、内部探测、`ncm.lyrics.*` 原生命令或未覆盖页面布局；
- 通用“静默写任意管理器配置”API；helper 作为通用系统代理（任意命令/注册表/输入 hook/任意进程或设备级音频采集/原始 PCM；FFT 仅提供网易云进程树 loopback 与系统输出两种 source）。

## 验证与相关记录

- 稳定性与 1.x 承诺：[stability.md](./stability.md)
- 配置与 config.page 协议/CSP：[config.md](./config.md)
- v2 兼容桥守卫：[v2-compat-guard.md](./v2-compat-guard.md)
- 伴生 helper 能力/归属与订阅/限制：[helper.md](../framework/helper.md)
- 真实插件： real-plugin-compat.md、plugin-matrix.md
- 歌词 API： [lyrics-api.md](../framework/lyrics-api.md)
- 播放状态： playback-state.md
- hijacks / startup_script： [hijacks.md](../framework/hijacks.md)
- 项目进度快照： PROGRESS.md

> 历史 0.x 记录（如 0.14 player-takeover、0.13.2 布局验证）是快照，不代表 1.0 现状；以 [stability.md](./stability.md) 与当前源码为准。
