> **历史快照（v0.1 研究规格）**：包含已废弃的旧机制描述；当前 v2 规范见 [docs/plugin/spec-v2.md](../plugin/spec-v2.md)。

# BetterNCM 插件规范（行为规格 v0.1）

> 用途：这是给"重写实现"用的行为规格，不是上游代码的复制品。
> 写法的原则：只描述"插件应该表现成什么样"，不抄任何现有实现或文档原文。
> 来源：官方 wiki（recon/bncm-wiki）、官方 JS 框架（recon/js-framework）、BetterNCM v2 原生实现（recon/chromatic-v2）、3.1.41 兼容层实测（recon/betterncm-v3 与 recon/notes/plugin-api.md）。
> 标注：【事实】有代码/实测证据；【推断】合理推理；【待验证】需要真机确认。

---

## 0. 三句话版本

1. 插件就是一个 zip 包（扩展名 .plugin），里面必须有 manifest.json 和一个入口 js。
2. 管理器的任务是：解压插件、按清单把入口 js 塞进网易云页面里执行，并给插件提供一整套 betterncm.* API（读写文件、播放状态、React、设置页）。
3. 为了兼容存量插件，这套 API 的名字和行为必须对齐；为了合法发布（Apache-2.0），代码必须自己写。

---

## 1. 插件包（.plugin）

- 本质是 zip；根目录必须有 manifest.json，且它应该是第一个条目。【事实】
- 允许的文件：manifest.json、manifest 里 injects 点名的 js、preview 图片、插件自己的资源（可在打包时裁剪掉无关文件）。【事实】
- 加载器实际只认两类发行形态：plugins 目录下的 .plugin 压缩包，以及 plugins_dev 目录下的解包目录（开发用）。【事实】
- 解压后的运行目录是 plugins_runtime/<slug>/，并会写一个记录"这个目录来自哪个压缩包"的元信息文件（卸载时靠它删包）。【事实】
- manifest_version 必须是 1，否则跳过。【事实】

## 2. manifest.json 字段（行为规格）

| 字段 | 必填 | 含义与行为 |
|---|---|---|
| manifest_version | 是 | 固定 1 |
| name | 是 | 展示名 |
| slug | 建议 | 身份键：插件表索引、配置键、禁用表、依赖、市场都用它；缺省时由 name 生成 |
| version | 是 | 版本号，市场比较用 |
| author | 是 | 展示 |
| description | 建议 | 展示 |
| preview | 否 | 预览图路径 |
| type | 否 | extension（默认）/ theme / dependency；theme 在安装时互斥（装新主题先卸旧主题） |
| betterncm_version | 否 | 声明依赖的管理器版本；官方文档写"必需"，实现里按可选处理【事实：文档与实现不一致】 |
| ncm-version-req | 否 | 对客户端版本的要求（semver 区间）；不满足应跳过 |
| ncm3-compatible | 否 | 是否兼容 3.x；上游原生默认 false（危险：会让未声明插件在 3.x 全被跳过） |
| injects | 是（否则不执行） | 形如 {"Main":[{"file":"main.js"}]}；也接受以页面路径为键的分桶 |
| startup_script | 否 | 页面自身脚本执行前注入的脚本（没有 plugin 对象）；上游 JS 框架不执行它 |
| hijacks | 否 | 请求改写页面资源/模块；按版本区间生效；类型 replace/regex/append/prepend |
| native_plugin | 否 | 需要加载的本地 DLL；纯 JS 实现无法支持，只能提示 |
| loadAfter / loadBefore | 否 | 加载顺序提示（上游实现有 bug，见 §4） |
| requirements | 否 | 依赖的插件 slug；市场安装时先装依赖 |
| incompatible | 否 | 互斥插件；由市场做安装守卫 |
| author_links / source / repo | 否 | 溯源展示；加载器不读 |
| require_restart | 否 | 安装后提示重启 |

补充：官方文档用 author_link（单数），实际生态里用 author_links（数组），实现应两者都容忍。【事实】

## 3. 加载流程（从磁盘到执行）

1. 启动时把 plugins 下的 .plugin 全部解压到 plugins_runtime/<slug>/（每次启动先清空再解压）。【事实】
2. 页面脚本执行前：注入全局（betterncm 等）；再执行所有插件的 startup_script（如果有）。【事实·v2】
3. 页面 DOM 就绪后：读取 plugins_runtime 与 plugins_dev，解析 manifest，按顺序执行每个插件的 injects.Main 入口。【事实】
4. 单个插件执行失败只标记该插件 error，其它插件继续。【事实】
5. 全部插件执行完：写入 loadedPlugins（按 slug 索引），再逐个派发 allpluginsloaded。【事实】

## 4. 插件对象与生命周期

- 入口脚本执行时，可以拿到一个 plugin 对象（同时应作为闭包形参提供，不能只挂全局）。【事实：只挂全局会导致通知类插件崩】
- plugin.onLoad(fn)：加载时执行；fn 里的 this 是插件本体，可往 this.mainPlugin 上挂导出函数供其它插件调用。
- plugin.onConfig(fn)：用户点"设置"时执行；返回值应是设置页的 DOM 元素；返回空 = 管理器显示"无设置项"。
- plugin.onAllPluginsLoaded(fn)：全部插件加载完后执行，用于访问别的插件导出的函数。
- plugin.mainPlugin：跨插件通信的黑板（EventTarget），插件间靠它互相发现/调用。
- plugin.getConfig / setConfig：键值对配置，按 slug 持久化（实现上存 localStorage 的 config.betterncm.<slug> 键）。
- plugin 与 mainPlugin 都是 EventTarget（addEventListener/dispatchEvent）。
- 加载顺序：上游的 loadAfter/loadBefore 实现有 bug（排序发生在空数组上），新实现应修正为真正串行；但插件不应把正确性完全押在顺序上。
- 门禁与禁用：disable_list.txt 一行一个 slug；命中的插件在解压前就被跳过。上游 JS 层没有启用/禁用 API，也没有 onEnable/onDisable 钩子。【事实】
- 安全模式：上游是"只加载管理器、忽略所有插件"，但自动进入安全模式的代码是死代码；新实现应真正做出来（诊断崩溃后自动提示）。

## 5. API 面（兼容性核心）

### 5.1 两层结构

- betterncm_native.*：同步对象，由原生注入；没有它时插件可能直接抛错。
- betterncm.*：异步 Promise 风格，上游实现是打本机 HTTP 服务（带 API key）。
- 新实现建议：页面侧提供同形 shim，底层走本地 host（HTTP/消息均可），保持"Promise + 正确的空值类型"。

### 5.2 betterncm.app（异步）

exec、getBetterNCMVersion、takeBackgroundScreenshot、getNCMWinPos、reloadPlugins、getDataPath、readConfig、writeConfig、getNCMPath、showConsole、setRoundedCorner、openFileDialog、isLightTheme、getSucceededHijacks（必须返回数组）。

新实现注意：没有原生能力时必须逐项降级，但降级值要类型正确（数组就是数组，不能 null）；exec 至少支持打开 URL/常见命令。

### 5.3 betterncm.fs（异步）

readDir、readFileText、readFile、mountDir、mountFile、unzip、writeFileText、writeFile、mkdir、exists、remove。

新实现注意：路径必须限定在插件数据目录内（安全）；mountFile/mountDir 需要"把本地文件映射成页面可访问 URL"，非原生方案可用本地 HTTP 服务实现。

### 5.4 betterncm.ncm（混合）

- 纯 JS 部分：getNCMPackageVersion / getNCMFullVersion / getNCMVersion / getNCMBuild（读页面全局版本信息）、findNativeFunction / findApiFunction / searchApiFunction / searchForData（遍历页面对象）。
- 桥部分：openUrl（走客户端自己的 channel 调用）、call（转发客户端命令）。
- 播放状态：getPlayingSong / 同步 getPlaying。3.1.x 上客户端播放状态 API 可能失效，需要改用客户端命令 + 播放状态插件（如 InfLink）兜底。

### 5.5 betterncm.utils（纯 JS，无风险）

waitForElement（永不 reject，轮询选择器）、waitForFunction、debounce、delay、dom（创建元素）。

### 5.6 全局与 React 桥

- 全局：betterncm、betterncmFetch、dom、window.loadedPlugins、BETTERNCM_API_KEY/PORT/PATH/FILES_PATH。
- React 桥：轮询等页面出现 React 后设置 window.h = React.createElement、window.f = React.Fragment；必须在加载插件前等它就绪。
- 注意：插件入口不是 ESM，不能用 import/export 和顶层 await；require 只保证能拿到 betterncm。

## 6. startup_script 与 hijacks

- startup_script：在页面自身脚本之前执行，只有全局、没有 plugin 对象。上游 JS 框架不执行，兼容层也没实现；新实现可以用 CDP 的"页面初始化前注入"能力真正支持它（差异化）。
- hijacks：按客户端版本区间匹配页面资源，做文本替换/正则替换/追加/前置。实现难点：需要拦截页面资源的加载或模块工厂；拦截 webpack 运行时容易让页面白屏，必须默认关闭、按需开启。

## 7. 插件市场契约

- 索引地址：<base>plugins.json（顶层数组）；插件包：<base><file-url>（file-url 必须含 plugins/ 前缀）；预览图：<base><preview>。
- 条目字段：slug、name、version、author、file-url、preview、description、repo、type、requirements、loadAfter、incompatible、ncm3-compatible、ncm-version-req、betterncm_version，以及可选的 sha256/size/downloads。
- 安装流程（建议）：解析依赖（成环报错）→ 下载 → 四道校验（zip 可解析、根 manifest 可读、包内 slug 与索引一致、sha256 匹配）→ 先写临时文件再原子替换 → 旧版备份。
- 卸载建议：移到回收目录而不是直接删；主题安装时先卸旧主题。
- 源：支持多个源 + 内置离线源；同 slug 先到先得；自建项目必须自己托管源，不依赖原作者服务器。

## 8. 我们重写时的默认策略（与上游有意不同）

| 点 | 上游行为 | 我们的建议 |
|---|---|---|
| ncm3-compatible 未声明 | 3.x 下直接跳过（会误杀约 77% 存量插件） | 默认加载 + 诊断提示，仅显式 false 才跳过 |
| ncm-version-req 判定 | 版本未知时可能跳过 | 版本未知时放行（fail-open） |
| loadAfter 排序 | 实际不生效 | 真正串行 + 稳定排序 |
| 未实现 API | 可能返回 null | 返回类型正确的空值 + 告警 |
| startup_script | 上游不执行 | 用 preload 通道支持 |
| 安全模式 | 死代码 | 真实现（崩溃自愈 + 一键禁用） |
| 插件隔离 | 无（同页面同上下文） | 至少 try/catch；后续可评估 iframe/Worker |

## 9. 待真机确认的点

1. 3.1.x 页面全局 APP_CONF 是否存在（决定版本探测顺序）。
2. startup_script 在 3.1.x 官方路线上的实际执行者与占比。
3. .plugin 是否允许 manifest 不在根（上游严格根目录）。
4. hijacks 的 append/prepend 在 3.1.x 是否可行。
5. mountFile/mountDir 的非原生替代方案可行性。
6. native_plugin（DLL）插件在生态中的占比（决定要不要做原生层）。
7. 播放状态 API 在 3.1.x 的失效范围与 InfLink 兜底方案。

## 10. 来源与使用边界

- 官方 wiki 文档（recon/bncm-wiki）：行为参考；不要抄原文进我们的文档/代码。
- BetterNCM v2 源码（recon/chromatic-v2，GPL-3.0）：只读研究，不复制。
- 3.1.41 兼容层（recon/betterncm-v3，GPL-3.0）：只读研究，不复制。
- 本规格由我们用行为语言重写；实现必须按本规格独立编写，避免"改写上游代码"。
