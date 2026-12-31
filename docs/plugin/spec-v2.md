# ExtraNCM 插件规范 v2

> 状态：**1.0 起 API 2.0 冻结**；1.x 只做安全与兼容修复，不再扩展破坏性能力。1.0 是 v2 兼容承诺的起点，**0.x 的 v2 不享有兼容承诺**。
> 稳定性分级与 1.x 兼容/弃用/新增字段规则见 [stability.md](./stability.md)；v1 BetterNCM 插件继续按 [spec-v1.md](./spec-v1.md) 兼容；新插件先读 [development-guide.md](./development-guide.md)，API 细节见 [api-reference-v2.md](./api-reference-v2.md)，权限见 [permissions.md](./permissions.md)，配置见 [config.md](./config.md)。

## 0. 定位

v2 是 **v1 的扩展**，不是另起炉灶，也不是“所有事情都由框架包办”的新平台。目标是在**尽量不改变开发习惯**的前提下：

- manifest 更严格、可校验；
- 把配置、生命周期、权限声明、多页面、页面/主题/层级等高频需求做成正式接口与便利封装；
- 清理危险/含糊的旧设计（例如不加载 native DLL、不做通用 mount/exec）；
- **v2 仍可直接使用安全/通用的 v1 兼容全局（`betterncm.*` / `betterncm_native.*` / DOM 等）**，用得上就用，不需要绕道等框架加新 API；高风险 v1 能力由 v2 兼容桥守卫拦截/提醒（见 §5.7.3）；v1 插件继续可用。

## 1. 包与 manifest

`.plugin` 仍是 ZIP，根目录必须有 `manifest.json`；可选放根目录 `CHANGELOG.md`，管理器详情页会按需读取并显示（最多 64 KB）。

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "hello-plugin",
  "name": "Hello Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "最小示例",
  "injects": {
    "Main": [{ "file": "main.js" }]
  },
  "config": {
    "schema": {
      "type": "object",
      "properties": {
        "enabled": { "type": "boolean", "title": "启用", "default": true }
      }
    }
  },
  "permissions": ["net.fetch"],
  "engines": {
    "ncm": ">=3.1.41",
    "extrancm": ">=1.0.0",
    "api": ">=2.0"
  }
}
~~~

> `storage` 是基线能力，不需要也不应在 `permissions` 中声明；权限表见 §5 与 [permissions.md](./permissions.md)。

### 必填

- `manifest_version: 2`（扫描器只接受 1 或 2；缺失/其它值报错，不按 v1/v2 处理）；
- `slug`：小写字母/数字开头，只含 `a-z0-9._-`，长度 2–64；
- `version`：严格 semver；
- 入口：`injects.Main[0].file`（或兼容旧式 `entry.main`），必须是包内 `.js/.mjs` 文件。

`name` / `author` / `description` 建议填写，管理器会使用；当前校验器不强制。

### 可选

- `entry.startup` / `startup_script`：document-start 注入脚本（安全模式跳过）；
- `homepage` / `repository`：作者主页/源码地址，仅允许 http(s)，管理器显示为链接；
- `config.schema` 或 `config.page`（配置完全可选；声明 `config` 时必须提供其一）；
- `permissions` / `slots` / `type` / `userVisible`（默认 true）；
- `requirements` / `loadAfter` / `loadBefore` / `incompatibleWith`；
- `library`（仅 `type: "library"`）、`binaries` + `process.spawn`、`client.launchArgs` + `client.launch`、`hijacks` + `client.hijack`；
- 额外页面 `injects`，例如 `subApp`、`/pub/some-page.html`；
- `preview` / `require_restart` / `noDevReload` / `ncm3-compatible` / `fork_of` / `author_link` 等管理器/市场字段（见 [api-coverage.md](./api-coverage.md)）。

v2 兼容 `injects.Main` 老写法，因此只用安全/通用能力的 v1 插件迁移成本很低；详见 §9 与 [migration-v1-v2.md](./migration-v1-v2.md)。

## 2. 运行时写法

继续使用 BetterNCM 风格：

~~~js
plugin.onLoad(async function (ctx) {
  ctx.logger.info('loaded', ctx.target);
  ctx.storage.set('hello', 1);

  ctx.dispose(function () {
    // 清理定时器、事件、DOM
  });
});

plugin.onAllPluginsLoaded(function (ctx) {
  // 所有插件加载完成；回调会收到 ctx
});

plugin.onUninstall(function (ctx) {
  // 可选：清理插件自己的外部存储/自定义 localStorage 键
});

plugin.onConfigChange(function (ctx, next) {
  // 管理器保存配置后热更新
});

plugin.onUnload(function (ctx) {
  // 兼容 v1 的清理回调；新代码建议用 ctx.dispose
});
~~~

生命周期语义（Stable）：

- `plugin` 回调会收到 `ctx`（`onConfigChange` 为 `(ctx, nextConfig)`），同时可访问 `plugin.ctx`；旧 v1 回调忽略参数也能工作；
- **只有 `onLoad` 会被等待/跟踪**：返回 Promise 时启动遮罩最多等 3 秒，异步错误记为插件错误；其余钩子（`onAllPluginsLoaded` / `onConfigChange` / `onUnload` / `onDisable` / `onUninstall` / `ctx.dispose`）同步调用、**不等待 Promise**（例外：用户卸载清理路径会 await `onUninstall`，2s 总超时），关键清理必须在同步阶段完成；
- `onAllPluginsLoaded` 在各插件入口执行并注册 `onLoad` 后调用，不等待异步 `onLoad` Promise settle；需要依赖其它插件异步初始化时请结合 `ctx.libraries.require`、事件或自行确认状态；
- `onDisable` 是 `onUnload` 的别名；回调异常会被捕获并记录，不影响其他插件；
- 清理是硬要求：禁用/更新/卸载可能不重启客户端，DOM、监听器、定时器、observer、EventSource/FFT、Web Audio 与全局变量都要释放；`ctx.events` / `ctx.layers` / `ctx.pages` / `ctx.theme` 的订阅与样式由框架兜底清理。详见 [lifecycle.md](./lifecycle.md)。

## 3. 已实现的 ctx 能力（1.0）

稳定性列含义见 [stability.md](./stability.md)；Stable 项在 1.x 内保持兼容，Experimental/不承诺项可能随覆盖或客户端变化调整。

| 成员 | 状态 | 稳定性 | 说明 |
|---|---|---|---|
| `ctx.slug` / `apiVersion` / `ctx` / `manifest` / `target` / `logger` / `storage` | ✅ | Stable | 身份、日志与插件命名空间键值存储 |
| `ctx.config` / `getConfig` / `setConfig` / `saveConfig` | ✅ | Stable | 配置快照与读写；管理器保存经 SSE 触发 `onConfigChange` |
| `ctx.dispose` / `onConfigChange` / `onUninstall` / `onUnload` / `onDisable` | ✅ | Stable | 卸载/清理与配置热更新钩子 |
| `ctx.fs` | ✅ | Stable | 数据目录读写/rename/unzip；`writeFile` 流式；需 `files` |
| `ctx.fs.pickFile` | ✅ 0.11 | Stable | 系统选择单文件 → `plugin-data/<slug>/imports/`；`accept` 必填数组；需 `files` |
| `ctx.http.fetch` | ✅ | Stable | host HTTPS 公网代理；需 `net.fetch` |
| `ctx.local.fetch` | ✅ | Stable | host 本机/局域网 HTTP(S) 代理；需 `local.net`（仅 v2）；拒绝公网目标 |
| `ctx.secrets` | ✅ | Stable | 插件命名空间密钥；需 `secrets` |
| `ctx.process.spawn` / `kill` | ✅ | Stable | 声明二进制、sha256/平台校验、宿主代启、生命周期；需 `process.spawn` |
| `ctx.process.exec` | ⏸ 未实现 | 不支持 | `exec` 权限仅 manifest/安装确认 |
| `ctx.host.overlay` | ✅ | Stable 契约 | helper 悬浮窗 `showText/update/hide/close`（旧文本单实例）+ `showPage` 自定义 HTML handle（多 owner：每 owner 最多 4 个、全局最多 8 个，id 隔离并做 owner 校验，可与旧文本共存）；需 `helper.overlay` |
| `ctx.audio.openFFT` | ✅ | Stable 契约 | helper FFT（默认网易云进程树 loopback，失败回退系统输出；多插件/多订阅共享采集；SSE 推送；帧 `at/seq`、`onError/onClosed`、`getSnapshot`）；需 `audio.fft` |
| `ctx.audio.openStream` | ✅ | 新增（helper 0.6.0） | 共享采集的 PCM 流（Float32LE，mono/stereo 交错，chunkMs 20–250，无重采样；插件自行 FFT/波形/节拍）；与 openFFT 共享采集/source 仲裁；SSE base64；`getSnapshot`/`onError`/`onClosed`；需 `audio.stream` |
| `ctx.market.addSource` / `removeSource` / `listOwnSources` | ✅ | Stable | 插件源管理；需 `market.sources` |
| `ctx.assets.url` | ✅ | Stable | 插件包内只读资源 URL |
| `ctx.hasPermission` | ✅ | Stable | `Promise<boolean>` 权限判定 |
| `ctx.events` | ✅ | Stable | 播放语义事件 on/once；song-changed / playback-state / progress |
| `ctx.layers` | ✅ | Stable（约定） | 受控 UI 层级与 stacking context；约定/推荐，非强制/非沙箱 |
| `ctx.pages` | ✅ | Stable + Experimental | 黑胶页/主页面/region/mount/black back 为 Stable；回退页与回退 back 为 Experimental |
| `ctx.pages.mount(..., { slot:'player-content' })` | ✅ 1.0 最小版 | Stable 1.0 契约 | 黑胶页插入/隔离/清理；覆盖矩阵见 [stability.md](./stability.md) §9；0.14 旧插槽不兼容 |
| `ctx.theme` | ✅ | Stable | theme 槽位样式托管、owner 信号（0.13.1 起）；仅 theme 槽位提供 |
| `ctx.menu` | ✅ | Experimental | 1.1.32 payload-only 原生右键菜单改写：onOpen/hide/update/add/iconColor/onClick；不渲染 HTML、不改原生菜单 CSS；详见 api-reference-v2.md |
| `ctx.library` / `ctx.libraries` | ✅ | Stable | 库导出、依赖方 require/get、API 版本校验 |
| `ctx.ncm` 播放读取/控制/seek | ✅ | Stable 契约 | 同步读、同步控制、seek 校准；依赖客户端内部结构 |
| `ctx.ncm` 旧 v1 方法 | ✅ 兼容 | 高风险/不承诺 | dispatch/call/探测/lyrics 等，见 [stability.md](./stability.md) §11 |
| `ctx.services` / v1 兼容全局 | ✅ | 见稳定性文档 | v2 词法入口经兼容桥守卫放行/拦截/提醒 |

### 环境探测：`ctx.env`

插件可读取同一份只读环境快照，自行决定是否分支；框架不替插件做适配选择。

| 字段 | 值 |
|---|---|
| `framework` | `'extrancm'`（当前由 ExtraNCM 运行时/兼容层提供） |
| `frameworkVersion` | 官方客户端为 ExtraNCM 版本（如 `1.1.19`）；Open Orpheus 兼容层为其适配层版本（如 `0.1.0-alpha.16`） |
| `host` | `'ncm'`（官方客户端）或 `'open-orpheus'`；未知为 `'unknown'` |
| `hostVersion` | 官方客户端版本（如 `3.1.46.205697`）或 Open Orpheus 版本（如 `0.22.4`）；未知为 `null` |
| `adapterVersion` | 仅 Open Orpheus 兼容层：ExtraNCM-OpenOrpheus 适配层版本 |

```js
if (ctx.env.framework === 'extrancm' && ctx.env.host === 'open-orpheus') {
  // OO 下的宿主差异处理
}
```

- v2 使用 `ctx.env`；v1 使用 `betterncm.env`（同一形状；官方客户端与 Open Orpheus 兼容层都提供）。v1 也可读取传给回调的 `ctx.env`（若处于回调内）。
- 这是**环境探测**，不是能力检测：API 是否存在仍用 feature-detect（如 `typeof ctx.foo === 'function'`），未知宿主/缺失版本不要当作 `false`。
- 对象 `Object.freeze`，无 token/路径等敏感信息；每次加载页面按当前环境生成。

### 受限文件导入：`ctx.fs.pickFile`

用于自定义背景图、头像、本地音频、字体等“用户主动选择单个文件”的场景。框架经可选 helper 调系统文件选择框，把文件复制到 `plugin-data/<slug>/imports/`，插件通过 `ctx.fs.readFile()` 读取副本；插件不能获得源文件绝对路径，也不能遍历用户目录。

这取代了通用 `mountFile/mountDir` 的需求；通用 mount 和任意 `exec` 不在计划内。`accept` 必填且必须是数组（MIME 组/扩展名/显式 `*/*`），`*/*` 当前仅表示“所有文件”过滤，没有额外二次提示；选中文件由宿主复制并限制大小（默认 64MB、硬上限 256MB）。完整签名与约束见 [api-reference-v2.md](./api-reference-v2.md)。

## 4. 配置

配置是**可选**的：不需要管理器渲染配置的插件可以完全不写 `config`，管理器不显示配置入口（与 v1 一致）。**若声明 `config`，v2 只允许两种方式，且校验器要求至少提供其一**：

1. `config.schema`：管理器自动渲染表单（Stable）；
2. `config.page`：插件自定义管理器内嵌页（Stable 协议 + UI 隔离，非完整安全沙箱）。管理器提供整个右侧内容区域（仅声明 page、无 schema properties 时），外层不滚动，padding/布局/内部滚动由插件页面决定；同时声明 schema 与 page 时管理器优先渲染 schema。协议与 CSP 见 [config.md](./config.md)。

### v2 的破坏性规则

> **v2 插件不提供旧版 `onConfig` 配置页兼容。**

即使 v2 代码调用了 `plugin.onConfig`，管理器也不会上报/提供旧版配置窗口；运行时会忽略该调用并向插件开发者控制台输出一次 `[v2-compat]` 提醒；旧版配置页渲染器同样拒绝 v2（即使通过原始 host 动作触发）。

需要管理器可渲染配置时，v2 插件必须声明 `config.schema` 或 `config.page`；未声明 `config` 的插件仍可正常加载，只是管理器不提供配置入口（不要用“没有配置”判断插件无效）。旧插件（manifest_version 1）继续保留 `onConfig` 兼容。

### schema 子集

- `type`: object/string/number/integer/boolean（object 需 `properties`）
- `enum` → 下拉框
- `title` / `description` / `default`
- `group` / `section` → 分组；可选 `config.schema.groups.<组名> = { collapsible: true, defaultOpen: false, description? }` 将分组渲染为可折叠区（1.1.18 起；`defaultOpen` 默认 true，`description` 显示在组内）。
- `visibleWhen: { field, equals }` → 字段级条件显示（1.1.18 起）：仅当同一 schema 的 `field` 当前值严格等于 `equals` 时显示。支持 `notEquals`、`in`（值数组）与 `truthy: true`；判定使用当前表单值并回退到 `default`。隐藏字段跳过 required 等校验，但值保留并随保存写入，切回显示时恢复。
- `secret: true` / `format: "password"`：不写入 `ctx.config`，管理器保存到 host secrets 的 `plugin.<slug>.<name>`，插件用 `ctx.secrets.get(name)` 读取（需 `secrets` 权限，详见 [config.md](./config.md) §2.1）
- `minimum` / `maximum` / `multipleOf` → number/integer 输入范围与步进（0.13 起）
- `pattern` → string 正则；`format: "color"` → 十六进制颜色 + 管理器取色器/保存前校验（0.13 起）
- `required: true` → 必填校验；管理器在字段下显示字段级错误，并滚动定位第一个错误字段。
- `format: "date"` → 日期选择器，值为 `YYYY-MM-DD`；可用 `minimum` / `maximum`（同格式日期字符串）限制日期范围。
- `format: "slider"` → number/integer 的滑块 + 数字输入；沿用 `minimum` / `maximum` / `multipleOf`，未声明时为 0–100 / 步长 1。
- `format: "file"` → 文件路径输入 +「选择文件…」，通过 host `/api/plugin-data/pick-file` 复制到 `plugin-data/<slug>/imports/` 并回填相对路径；需 `files` 权限。可选 `accept`（字符串数组，规则同 `ctx.fs.pickFile`，默认 `["*/*"]`）与 `maxBytes`（默认 64MB，硬上限 256MB）。
- `format: "font"` → string 字体选择器：搜索已安装系统字体（`GET /api/app/fonts`）、按自身字体预览，也允许手动输入 CSS font-family；空值表示默认字体，`required` 仍校验。
- `format: "textarea"` → 多行文本输入。
- `format: "notice"` → 只读提示块（不写入配置）；`title` 作标题，`description` 作正文，`level` 可为 `info`（默认）/ `warning` / `error` / `success`。

管理器表单 UX：`description` 在字段标题下直接展示；`required`、数值范围、`pattern`、`format: "color"`、`date`、`enum` 等错误显示在对应字段下并阻断保存；有未保存更改时显示状态并禁用无变更的保存，离开当前页面前弹出「留在此页 / 放弃并离开 / 保存并离开」三选一；文本、密码、颜色文本、文件路径、日期、下拉等控件支持 allowClear。

完整示例见 [examples/schema-showcase](./examples/schema-showcase/README.md)。不是完整 JSON Schema；直接改配置文件仍可绕过前端校验，插件需自行归一化。

## 5. 权限与信任

插件是可执行本地代码，权限不是安全沙箱。v2 的权限模型是：

> **manifest 声明即申请；安装/更新时确认；安装后不再逐项授权；运行时只允许声明过的托管能力。**

| 权限 | 含义 | 生效点 / 实现 |
|---|---|---|
| `files` | 插件数据目录读写 | `/api/plugin-data` + `/api/plugin-data/pick-file` + `ctx.fs` / `pickFile` |
| `net.fetch` | HTTPS 公网请求 | `/api/net/fetch` + `ctx.http.fetch` |
| `local.net` | 本机/局域网 HTTP(S) 请求（声明式；无逐主机白名单） | `/api/local/fetch` + `ctx.local.fetch`，只允许私网/回环/本地目标；仅 v2 |
| `secrets` | 插件命名空间密钥 | `/api/secrets/*` + `ctx.secrets` |
| `helper.overlay` | 伴生助手悬浮窗；仅 `overlay.*`；page 多 owner（每 owner 最多 4 个、全局最多 8 个）+ 旧文本单实例 | `/api/helper/rpc` + `ctx.host.overlay` |
| `client.launch` | 申请客户端启动参数（白名单、宿主执行） | 宿主启动器（见 §5.1） |
| `market.sources` | 向管理器添加/移除插件源 | `/api/plugin/market-sources` + `ctx.market` |
| `audio.fft` | 通过 helper 获取 FFT bins（系统输出或网易云进程树 loopback；多订阅共享采集） | `/api/audio/fft` + SSE + `ctx.audio` |
| `audio.stream` | 通过 helper 获取处理后的 PCM 音频流（可含原始音频，用于插件自定义分析/录音转存；独立授权） | `/api/audio/stream` + SSE `/api/audio/stream/events` + `ctx.audio.openStream` |
| `process.spawn` | 运行包内声明的二进制 | `ctx.process.spawn` / `kill`（见 §5.5） |
| `exec` | 任意系统命令（高风险；**运行时未实现**） | 预留；当前仅 manifest/安装确认 |
| `client.hijack` | 按客户端版本改写内部脚本（极高风险，v2 专属） | manifest `hijacks` + loader（见 §5.5.1） |

`storage` 是基线能力，不需要声明（也不应写进 `permissions`）。完整权限说明、安装/更新确认与 v1 差异见 [permissions.md](./permissions.md)。

**权限检查只发生在框架托管的 `ctx.*` / host API 入口**：未声明就调用托管能力会被拒绝；没有“待授权”加载阻塞。同时必须明确边界：v2 插件与 v1 兼容层、页面 DOM 共享同一 JS 上下文与 host token，`betterncm.*` / `betterncm_native.*` / DOM / 直接宿主请求不受上述检查约束（v2 词法入口另有兼容桥守卫，见 §5.7.3），也无法被可靠隔离。**权限模型用于透明声明、降低误用与约束框架托管路径，不是安全沙箱**；安全边界最终是“只安装可信插件”。

## 5.1 客户端启动参数与客户端本体保护

v2 插件不直接杀客户端、创建快捷方式或写客户端目录。需要调整启动参数时，使用宿主提供的受控能力：

~~~json
{
  "permissions": ["client.launch"],
  "client": {
    "launchArgs": ["--force-device-scale-factor=1.1"]
  }
}
~~~

规则（按 1.0 实现）：

- 启动参数由 ExtraNCM 校验并使用白名单 flag：当前仅 `--force-device-scale-factor=<0.5–3>`，最多 8 项；
- 参数在客户端启动时从**已启用、通过校验、声明 `client.launch` 权限**的 v2 插件收集，只作用于 ExtraNCM 启动的客户端；禁用/卸载后不再应用；
- 多个插件申请同一参数键但取值不同：插件详情页展示冲突提示（“与 X 的 Y 冲突；客户端启动时只应用先声明的值”）；实际启动按插件扫描顺序**先声明者胜**，后续冲突值被忽略并写 host 日志（不做安装/启用前阻断）；
- 插件不能通过 v2 API 获得任意 `app.exec`、任意路径写入或修改 `cloudmusic.exe`。

客户端安装目录在 v2 中始终是只读的，即使用户给了 `files` 权限：

~~~text
files 权限 = 只能读写 plugin-data/<slug>/
不包含客户端安装目录
~~~

需要重启客户端时，使用宿主的受控重启流程（管理器“以注入模式重启”等），而不是插件自己 taskkill/启动 exe；`app.restart` 在 v2 守卫下首次调用会提醒。

## 5.2 插件源管理

已实现（Stable）。v2 插件如果需要向管理器添加插件源，必须显式声明权限：

~~~json
{
  "permissions": ["market.sources"]
}
~~~

运行时通过宿主 API 操作，不直接改管理器配置；`addSource` 的 `id` 由宿主生成，移除时请使用返回的 `source.id`：

~~~js
const added = await ctx.market.addSource({
  name: "Revive 源",
  url: "https://example.com/plugins/"
});
await ctx.market.removeSource(added.source.id);
await ctx.market.listOwnSources(); // { sources: [...] }
~~~

当前 host 实现：HTTPS-only、无凭据、每插件最多 8 个、`ownerSlug` 标记、禁用/卸载自动移除；同 URL 已存在时拒绝添加（不能覆盖已有源）；只能移除自己的源。

规则：

- 安装/更新确认时，明确显示“添加插件源”权限和权限说明；
- 只允许 HTTPS 插件源根地址，不允许本地路径、`file://`、带凭据 URL；
- 插件添加的源带 `ownerSlug`，在管理器源列表里显示“由插件 X 添加”；
- 插件禁用/卸载时自动移除它添加的源（当前实现直接清理，不再询问保留）；
- 每个插件有源数量上限，不能覆盖内置/已有源；
- 源索引和安装包仍由宿主下载、校验、记录来源，插件不能绕过安装确认；
- 不提供“静默写入任意管理器配置”的通用 API。

## 5.3 客户端更新管理（宿主边界，不向插件开放）

客户端更新由宿主统一管理，而不是由插件下载安装包、杀进程、改 DLL 或改更新检查。1.0 不提供插件侧更新策略 API。

建议的宿主能力（路线图，不是当前插件 API）：

- 更新策略：自动 / 仅通知 / 暂停 / 固定版本；
- 更新前提示与可选备份；
- 插件只能**请求策略**，不能提供或执行客户端安装包；
- 如需插件 API，使用独立能力（如 client.update-policy），由用户在安装/更新时确认；
- 插件不能写客户端安装目录，不能修改 exe/dll/资源文件，不能替换/占位 update 文件。

以下行为永久不支持，也不因获得 `files` 权限或声称 `exec` 而合法：

- 下载并运行网易云旧版安装包做降级/重装；
- patch `cloudmusic.dll` / exe / 资源；
- 通过只读文件/目录占位阻止更新；
- 杀客户端替换二进制后重启；
- 让插件自行决定客户端版本。

DowngradeOK 属于此类；v2 不会提供等价能力。

## 5.4 音频可视化能力（helper 代劳，已实现）

如果确实需要频谱，由可选伴生 helper 采集和计算，而不是让插件读客户端私有实现。

manifest：

~~~json
{
  "permissions": ["audio.fft"]
}
~~~

运行时（Stable 契约，helper 可选；多插件/多订阅共享采集）：

~~~js
const stream = await ctx.audio.openFFT({
  bins: 64,
  fps: 30,
  source: "netease", // 默认：尝试网易云进程树 loopback（失败回退系统输出）；"system" 显式全系统输出
  onData: function (bins, meta) { /* bins: number[] 0..1；meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, sourceUsed, fallback, fallbackReason } */ },
  onError: function (err) { /* 流中断/终态错误一次 */ },
  onClosed: function (reason) { /* 'plugin' | 'error' */ }
});
if (stream.available) {
  // stream: { available:true, streamId, bins, fps, sampleRate, channels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close }
  await stream.close(); // 只移除本次订阅；最后一个订阅离开才停止 helper 采集
}
// 采集源冲突：{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }
// helper 不可用/启动失败：{ available:false, error, close }
~~~

约束（按当前实现）：

- helper 未构建/未运行时返回 `available: false`，插件必须降级；系统输出采集要求设备为 32-bit float；进程 loopback 使用 16-bit PCM 44.1kHz 立体声并在 helper 内转为 float32 供 FFT；
- **采集源（capture 级）**：`source:'netease'`（默认）尝试 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（包含目标进程树），其它应用音频被排除；官方最低要求 Windows 10 build 20348（Windows 11 / Server 2022+）；更旧 Windows、缺少客户端/PID、PID 不存在或不可验证（存活校验失败）、激活或采集失败时 helper 回退全系统 loopback（不会把未验证/已退出的 PID 当作 netease 成功）；`source:'system'` 显式捕获全系统输出（之前的行为）。start/read 结果带 `source`（请求的逻辑 source）、`sourceUsed`（实际来源 `'netease'|'system'`）、`fallback`、`fallbackReason`。采集源按逻辑 source 判断：已有采集以逻辑 source X 运行时，新订阅请求不同 source 得到 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`（例如 `netease` 已回退 `system` 时请求 `system` 仍冲突）；请求相同 source 则加入共享采集。进程 loopback 只捕获目标进程树；目标没有活跃渲染流时输出静音；独占模式/受保护流可能无法捕获；客户端重启后 PID 变化：当前**未实现自动重绑**；进程 loopback 采集失效时，进行中的音频流会收到终态错误（`onError(error)` + `onClosed('error')`，若 SSE 已结束也可能先收到 `available:false` 帧），插件应重新调用 `openFFT`/`openStream` 或降级（`source:'system'` 不受客户端重启影响）。host 传 cloudmusic PID 列表，helper 做存活校验并解析根进程树；
- 固定 1024 点 FFT、对数幅度 0–1；bins 8–256（默认 64）、fps 1–30（默认 20；host 上限；helper 本身支持到 60）；默认只返回 FFT bins，不返回原始 PCM；不提供输入源/设备选择；`source` 仅接受 `'netease'`/`'system'`，其它值 reject；
- **帧元数据/生命周期**：`meta` 含 `at`（helper 采集时间 UTC ms）、`sentAt`、`receivedAt`、`streamId`、`seq`、`sampleRate`、`channels`、`sourceUsed`、`fallback`、`fallbackReason`；helper `0.6.0` 起提供采集侧 `at`/`seq`，旧 helper 回退 host 时间/`null` seq；host 按 `seq` 去重（旧 helper 退回 `at`）。`onError`/`onClosed` 各触发一次，`close()` 幂等，`getSnapshot()` 返回最近一帧 `{ bins, meta }` 副本；
- **多订阅共享采集**：多插件、同插件多次 `openFFT` 可并发订阅，各自获得唯一 `streamId`；所有订阅共享一路 helper 采集。采集配置取活跃订阅请求的最大 bins（≤256）/ 最大 fps（≤30）；新订阅需要更高配置时 host 以更高配置重启采集；单个订阅离开不收缩配置，直到所有订阅停止；每个订阅按请求 bins 平均降采样、按请求 fps 节流；`close()` / 插件卸载 / 禁用 / 页面重载只移除该插件（该订阅）的订阅，最后一个订阅离开才停止 helper 采集；
- **SSE**：页面通过 `GET /api/audio/fft/stream` 接收（不是页面轮询），必须带 capability token 与 `streamId` 查询参数，只能订阅本插件自己的 stream；SSE 数据含 `streamId`，由 host 按订阅 fps 调度推送降采样后的 bins；订阅失效/不属于该插件时发送终态错误帧并结束流；
- **状态**：`/api/helper/status` 的 `owners.audioFft` 为 `{ subscribers: [{ streamId, slug, bins, fps, source }], capture: { bins, fps, source } | null }`（`source` 为请求的逻辑 source）；`/api/audio/fft/status` 含 `subscribers`、`capture` 与最新帧状态（`latestAt` / `latestSeq` / `latestAge` / `latestError`），其中 `capture` 另带 `sourceUsed` / `fallback` / `fallbackReason`；
- 安装时明确提示“捕获音频用于可视化”，用户确认后才授予 `audio.fft`；
- 不依赖网易云官方可视化内部事件，也不读取客户端私有 store。

### `ctx.audio.openStream(options)`（权限 `audio.stream`）

共享采集的 PCM 流：helper 只做采集/声道适配/分块，FFT、波形、RMS、节拍等全部由插件自行计算；与 `openFFT` 共用同一路 helper 采集，source 按逻辑 source 统一仲裁，可同时订阅（需相同 source）。

~~~js
const stream = await ctx.audio.openStream({
  channels: 1,        // 1=mono（默认）| 2=stereo 交错
  chunkMs: 40,        // 20–250（默认 40）；实际 frames 见 meta
  source: "netease",  // 同 openFFT；失败回退 system
  onData: function (pcm, meta) { /* pcm: Float32Array -1..1；meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, frames, sourceUsed, fallback } */ },
  onError: function (err) {},
  onClosed: function (reason) {}
});
// stream: { available:true, streamId, channels, chunkMs, format:"f32le", sampleRate, captureChannels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close() }
~~~

约束（按当前实现）：

- 需要 `audio.stream` 权限（与 `audio.fft` 分开；捕获处理后的 PCM，可含原始音频，安装/授权前必须明确提示）；helper 缺失/启动失败 resolve `{ available:false, error, getSnapshot, close }`；
- 格式 Float32LE、-1..1、**不重采样**：`sampleRate` 为实际采集采样率（helper 进程 loopback 44.1kHz；系统输出通常 44.1/48kHz），`channels` 为订阅适配后的声道数（宿主按需 mono 下混/stereo 上混）；插件按 `meta.sampleRate` 处理；
- `chunkMs` 20–250（默认 40）；采集粒度/跨订阅合并可能使实际块略大于目标，以 `meta.frames` 为准；每订阅队列有界，慢消费者丢旧块；
- helper `0.6.0` RPC：`audio.pcm.start/read/stop`（返回 base64 Float32LE 块）；与 `audio.fft.*` 共用一路采集；FFT/PCM 任一输出停止只要另一输出仍有订阅就保持采集；
- host 路由：`POST /api/audio/stream`（start/stop/read/peek，capability+权限）、`GET /api/audio/stream/events`（SSE，base64 PCM 帧 + meta）、`GET /api/audio/stream/status`；`/api/helper/status` 的 `owners.audioStream` 给出 `{ subscribers, capture }`；
- 权限错误、非法 `channels`（仅 1/2）/`source`（仅 netease/system）会 reject；`onError`/`onClosed`/`getSnapshot()`/幂等 `close()` 与 `openFFT` 一致。

AMLL Connector 这类插件可以用它保留频谱；没有 helper 时仍可只做歌词/封面/进度同步。完整 helper 能力/限制见 [helper.md](../framework/helper.md)。

## 5.5 外部可执行文件与进程

### 当前实现状态

- manifest / 安装校验支持 `binaries`、`process.spawn`、`exec`；
- **`ctx.process.spawn` 已实现**（声明二进制、sha256/平台校验、宿主代启、进程生命周期、`kill`）；
- **`ctx.process.exec` 尚未实现**；声明 `exec` 只做 manifest/安装确认，不会获得任意命令执行能力；
- 未声明的包内可执行文件仍会被校验拒绝。

### 包内可执行文件

v2 包可以包含外部程序，但必须在 manifest 中声明：

~~~json
{
  "permissions": ["process.spawn"],
  "binaries": [
    {
      "id": "helper",
      "path": "bin/helper.exe",
      "sha256": "64 位十六进制哈希",
      "platform": "win32-x64",
      "purpose": "本地歌词窗口宿主"
    }
  ]
}
~~~

规则：

- `binaries` 每项必须有 `id`（1–32 位小写标识）、`path`、`sha256`（64 位十六进制）；最多 32 项；
- `path` 必须是包内相对路径，扩展名须为可执行文件（exe/com/bat/cmd/ps1/vbs/scr/msi/dll/so/dylib）；
- 文件必须真实存在；同一插件内 `id` / `path` 不能重复；`platform` 格式如 `win32-x64`（声明时必须匹配当前平台/架构）；`purpose` 最多 200 字符；
- 包内出现任何未声明的可执行文件 → 校验失败；
 - 嵌套归档检查：管理器会递归检查包内嵌套的 `.zip` / `.plugin` 归档（最多 2 层、单包最多 16 个、单归档 ≤32 MB / 累计 ≤64 MB；仅按扩展名识别，不做 PE/ELF 魔数识别）。嵌套归档内的可执行文件同样算作包内可执行文件并参与未声明校验；`binaries[].path` 只能是包内真实文件、无法指向嵌套归档内部，因此 v2 包把可执行文件放进嵌套归档会因「未声明可执行文件」校验失败；
- 声明了 `binaries` 但没有 `process.spawn` 权限 → 校验失败；
- 声明了 `process.spawn` 但没有 `binaries` → 校验失败。

运行时（`ctx.process.spawn`）：

- 校验权限、二进制 id、平台、包内路径与 sha256；
- 宿主以 `shell: false`、`windowsHide: true` 启动，工作目录固定为 `plugin-data/<slug>/`，使用最小环境变量；stdin/stdout/stderr 不暴露给插件（当前无输出回调）；
- `args` 最多 32 项、每项 ≤2048 字符；返回 `{ pid, binary, path }`；
- `ctx.process.kill(pid)` 只能结束本插件启动的进程；插件禁用/卸载时宿主结束该插件进程树。

### 任意命令

`exec` 是高风险的“任意命令”权限：

~~~json
{ "permissions": ["exec"] }
~~~

- 当前只做 manifest/安装确认，`ctx.process.exec` 运行时 API **尚未实现**，v2 不提供任意命令执行；
- 未来如实现只允许宿主受控启动，不允许插件自己调用 shell；
- 安装/更新时必须显著提示“可执行任意系统命令”；
- 市场应把这类插件视为高风险，不保证自动收录；
- `process.download-exec`（下载后执行）仍永久禁止。

### v1 兼容

v1 存量插件仍允许携带外部程序以维持兼容，但管理器会显示“含外部程序”标记（覆盖包内顶层文件与嵌套 ZIP 内的可执行文件；嵌套检查有深度/数量/体积上限）；v1 是信任模式，不受 v2 权限模型保护（`app.exec` 等仍可用）。

### 永久禁止

- 运行时下载 exe 再执行；
- 从网络写入二进制后启动；
- 任意 shell 拼接命令；
- DLL 注入 / 修改客户端本体；
- 杀客户端替换二进制；
- 后台 daemon 无生命周期管理。

### 5.5.1 hijack 逃生舱（v2，需 client.hijack；高风险 / 不承诺）

v2 默认不推荐使用 hijack。确有底层需求时，必须显式申请：

~~~json
{
  "permissions": ["client.hijack"],
  "hijacks": {
    ">=3.1.41": {
      "module:redux-dispatch-hook": { "type": "replace", "rule": "builtin:redux-dispatch-hook" }
    }
  }
}
~~~

- 未声明 `client.hijack` 的 v2 插件声明 `hijacks` 会被校验拒绝/规则忽略（v1 历史行为继续，仅提示权限）；
- 安装/更新时显示高风险警告；安全模式禁用 hijack；失败记录到 `/api/hijacks`；
- 规则按客户端版本区间与 URL/模块匹配，依赖客户端内部结构；**规则不保证跨客户端版本生效**，客户端更新后可能失效；优先使用 `ctx.*` 正式 API。1.x 不承诺 hijack 规则兼容性。

## 5.6 库导出契约

`type: "library"` 的 v2 插件必须声明 API 版本并通过 runtime 导出 API，依赖方通过 `ctx.libraries.require` 获取（Stable）。

### 库 manifest

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "type": "library",
  "slug": "shared-library",
  "name": "Shared Library",
  "version": "1.0.0",
  "userVisible": false,
  "injects": {
    "Main": [{ "file": "main.js" }]
  },
  "library": {
    "apiVersion": "1"
  },
  "engines": {
    "ncm": ">=3.1.41",
    "extrancm": ">=1.0.0",
    "api": ">=2.0"
  }
}
~~~

> library 仍是正常插件：必须有入口（`injects.Main` 或 `entry.main`），否则校验失败；`type: "library"` 必须声明 `library.apiVersion`（形如 `1` / `1.0`）。

### 库导出

~~~js
plugin.onLoad(function (ctx) {
  ctx.library.export({
    format: function (value) { return String(value); }
  });
});
~~~

- 只有 `type: "library"` 提供 `ctx.library` 并可以调用 `export`；
- 每个库只能导出一次（重复导出抛错）；
- 依赖库卸载时会移除导出并拒绝等待中的调用；
- 导出对象由库自己维护；需要清理的资源在 `onUnload` 中处理。

### 依赖方使用

manifest：

~~~json
{
  "requirements": ["shared-library"]
}
~~~

代码：

~~~js
plugin.onLoad(async function (ctx) {
  const lib = await ctx.libraries.require('shared-library', { apiVersion: '1' });
  lib.format('...');
});
~~~

规则：

- 依赖方必须把库写进 `requirements`，否则 `require`/`get` 抛错；
- 目标必须是已加载的 `type: "library"` 插件，否则抛错/拒绝；
- 库已加载但尚未导出时，`require` 最多等待 10 秒；
- `get(slug)` 同步读取：依赖未声明/库未加载时**抛错**；库已加载但未导出返回 `undefined`；
- `apiVersion` 不匹配（按字符串比较）时拒绝；
- 依赖方不应假设库会被自动重新加载；库被禁用/卸载后引用失效。

## 5.7 界面层级

插件**应当**优先使用受控层级容器，而不是随意写全屏 `z-index`；但这是**约定/推荐，不是强制限制，也不是沙箱**（框架无法阻止直接操作 DOM/body 的插件）。v2 提供受控层级容器，每层是独立 stacking context，挂载到层根内的元素即使写 `z-index: 2147483647` 也不能越过本层。

| 层级 | z-index | 用途 |
|---|---:|---|
| `underlay` | -1 | 真背景层，位于客户端内容之下、body 背景之上；节点强制 pointer-events:none |
| `content` | 1000 | 主内容 |
| `takeover` | 1500 | 播放页/主内容整页接管，高于原生黑胶页 1000 |
| `floating` | 10000 | 浮动控件、小型 HUD |
| `overlay` | 20000 | 悬浮面板、歌词/封面浮层 |
| `modal` | 30000 | 对话框、设置面板 |
| `toast` | 40000 | 通知、短暂提示 |

使用：

> 层根固定为 `position: fixed; inset: 0` 并挂在 `body` 末尾。`underlay` 使用负 z-index，是真正的背景层（位于客户端内容之下，但客户端自身不透明卡片/底栏仍会盖住它）；`takeover` 专用于整页接管，z-index 1500，高于原生黑胶页 1000。层根默认 `pointer-events:none`，挂载节点通常设为 `auto`（`underlay` 强制保持 `none`）。详见 [stability.md](./stability.md) §6。

~~~js
var el = document.createElement('div');
el.textContent = 'HUD';
ctx.layers.mount('overlay', el);
~~~

规则：

- 推荐使用 `ctx.layers.mount(layer, element)`，不要直接 `document.body.appendChild` 抢层级；
- 插件内部不要设置超过所在层级的全屏 z-index；
- 返回 unsubscribe；插件卸载/禁用时自动移除；
- `ctx.layers` 只接受内置层级名（未知名称抛错），不新增自定义层级名；需要自定义叠放时自行在层内处理；
- `takeover` 挂载即激活隔离（隐藏底层原生内容并设置 `aria-hidden`/`inert`，保留原生页头/页脚与主页面 chrome），卸载恢复；不要在页面隐藏期间保持挂载；
- 约定不是安全沙箱：恶意/异常插件仍可写任意 DOM 与 z-index。它的目标是让正常插件有稳定、可组合的视觉顺序；v1 插件不受此约定约束。

### 5.7.1 ctx.theme（主题样式注册；Stable）

仅 `slots` 包含 `theme` 的 v2 插件可用（只写 `type: "theme"` 未写 `slots` 时按兼容映射归一化为 `["theme"]`）：

~~~js
const style = ctx.theme.registerStyle(css, { id: 'main' });
style.update(nextCss);
style.remove();
ctx.theme.isActive();
ctx.theme.owner();
ctx.theme.onOwnerChange(fn);
~~~

- 框架托管 `<style data-extrancm-theme-style="<slug>" data-extrancm-theme-style-id="<id>">`，无需自己操作 `head`；`id` 默认 `main`，仅小写字母/数字/./_/-，长度 1–32；
- 同 id 重复注册替换旧节点；`remove()` 后再次 `update()` 会按原 id 重建；卸载/禁用自动清理全部样式并清理遗留节点；
- 主题槽位互斥由 host/管理器维护，并有运行时槽位守卫（先卸载旧 theme 再加载新 theme）；`isActive`/`owner`/`onOwnerChange`（0.13.1 起）提供 owner 信号；插件加载即生效；监听卸载自动清理；
- `ctx.theme` 仅作用于页面 DOM/CSS；原生右键菜单等原生窗口不可主题化。1.1.32 起 v2 有 payload-only `ctx.menu`（5.7.4）可改项目/图标/图标色，但不能改原生菜单背景/圆角等 CSS（见 [v2-gaps.md](./v2-gaps.md) 第 17 项）；不是 CSS 沙箱；
- 真实背景可用 `ctx.layers.mount('underlay', node)`。

### 5.7.2 ctx.pages（页面与内容区）

v2 插件可获得受控的页面状态与安全内容区，不再自行监听播放页 DOM 或硬编码导航几何。黑胶页 + 主页面、`region`/`watchRegion`、`mount`、黑胶页 `back()` 为 **Stable**；回退页（`source:'page'`）与回退页 `back()` 为 **Experimental**。

~~~js
ctx.pages.current()                    // 页面快照
ctx.pages.onChange(fn)                 // 返回 unsubscribe；快照变化时回调
ctx.pages.region('content')            // 当前安全内容矩形（仅支持 content）
ctx.pages.watchRegion('content', fn)   // 首次立即回调，之后随页面/尺寸变化
ctx.pages.mount(node, { slot:'player-content' }) // 只把节点插入原生播放页容器 + 隐藏原生内容；布局/chrome 由插件自己处理
ctx.pages.mount(node, { layer, isolate }) // 受控层 + region；isolate:'player' 只隐藏原生播放页内容
await ctx.pages.back()                 // 关闭播放页（播放页打开时）
~~~

- 播放页状态优先取客户端 store `page:vinylPage`（`opening/opened/closing`，`closing` 仍为 `open:true`、`source:'vinyl'`）；黑胶页 closed 时检测可见的旧式/FM/语音页面容器作为回退（`source:'page'`、`state:'opened'`、`pageId` 为容器 id）；回退页检测与回退 `back()` 为 **Experimental**，覆盖有限（3.1.44 仅合成验证，一起听/语音/3.1.41 未覆盖）；
- `source` 区分 `'vinyl'` / `'page'` / `null`；`footerHidden` 表示当前原生底栏不可见；`fullscreen`/`displayType` 仅黑胶页有值；
- 原生播放页内容插槽：`ctx.pages.mount(node, { slot:'player-content' })` 只做三件事——把节点插入 `#vinyl-page-container`、隐藏/隔离原生播放页内容（`#page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay`）、卸载时移除节点并恢复原生内容；节点随原生容器动画移动。**框架不代管布局与原生 chrome**：铺满整页、安全区 padding、透明化原生页头/页脚/`#page_pc_mini_bar`/底栏 wrapper、关闭 `backdrop-filter`、隐藏底栏等表现策略全部由插件用 DOM/CSS 自己决定（可直接查看并对接原生节点）。节点样式完全由插件负责（框架不写几何/尺寸）；参考 player-takeover 示例。仅黑胶页容器可用，回退页会抛错；**0.14 的 `fullBleed` / `hideFooter` 旧插槽选项不兼容**（已移除，传入被忽略）；覆盖矩阵见 [stability.md](./stability.md) §9；
- `region('content')` 自动区分播放页/主页面并避让原生栏；`opening`/`closing` 跟随原生页头/页脚真实位置（约 16ms 刷新，匹配原生滑入/滑出），`opened` 为安全内容区；常规状态约 100ms 刷新；
- `back()` 是框架维护的原生关闭适配，客户端更新时集中修复：黑胶页成功返回 `{ ok:true, method:'native-button' | 'native-button-after-wake' | 'escape' }`，失败 `{ ok:false, error, method:'failed' | 'error' }`；回退页只尝试 Esc，失败 `method:'unsupported'`；未打开返回 `method:'none'`；成功时页面可能已先关闭，需要提示请结合 `onChange`；
- 无需声明权限；`onChange` / `watchRegion` 订阅随插件卸载自动清理；`region` 仅支持 `'content'`（其它值抛错）。

### 5.7.3 v1 兼容全局与 v2 守卫（Stable 契约，非沙箱）

v2 是 v1 的扩展：v2 插件运行在同一页面上下文，安全的 v1 能力仍可直接使用；但**不能靠把 manifest_version 改成 2 就自动继承 v1 的高风险能力**。

v2 插件通过词法作用域拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` 与 `require('betterncm')` 由兼容桥守卫提供（v1 插件不走守卫，行为不变）：

- **放行**：`betterncm.ncm` 播放/歌词/控制、`services`、`utils`、`app` 信息/只读方法、`dom`、`h`/`f`（React 就绪后）、`require('betterncm')`；
- **拦截**（调用抛 `EXTRANCM_V2_COMPAT_BLOCKED`，带 `code`/`capability`）：`betterncm.app.exec`、`openFileDialog`、`betterncm.fs.*`、`betterncm.host.*`、`betterncm.plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`；
- **提醒**（可用，首次调用向插件开发者控制台输出 `[v2-compat]` 警告，不进用户界面，同一能力不刷屏）：`app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot`、`ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData`、`betterncm_native.app.restart/reloadIgnoreCache`。

完整表、替代写法与绕过边界见 [v2-compat-guard.md](./v2-compat-guard.md)。**守卫不是沙箱**：直接访问 `window.betterncm`、`window.__EXTRANCM_CONFIG__`、DOM、`legacyNativeCmder` 等仍可绕过，由安装信任、来源审查与静态检查兜底；`ctx.ncm` / `ctx.services` 是原始对象的直接别名，不经过这层守卫。守卫策略在 1.x 内为 Stable 契约（见 [stability.md](./stability.md) §12）。

原则：**安全的 v1 能力用得上就直接用**，不要为了统一再包一层；`ctx.*` 只封装高频、需要生命周期/权限/宿主协作或客户端兼容集中修复的能力。新增框架 API 需满足“多个插件共性需求 + 无法合理用现有 DOM/betterncm.* 解决 + 值得长期兼容维护”，不为单个示例加界面开关（`player-content` 的 chrome 选项即因此移除）。


### 5.7.4 ctx.menu（原生右键菜单 payload 改写；Experimental）

- 1.1.32 新增的 v2 专属能力，无需权限；v1 无 `ctx.menu`。
- 只在显式注册 `ctx.menu.onOpen(fn)` / `ctx.menu.setIconColor(color)` 后包装 `winhelper.popupMenu`；默认原样透传。
- 只改规范化 menu payload：可 hide/update/addAfter/addBefore/append/prepend，修改项包括 text、enabled、icon、iconColor（CSS 颜色，序列化转回客户端 `#AABBGGRR`）、hotkey 和 hidden；`onClick` 项经追加的 `pc-new` namespace `winhelper.onmenuclick` 监听触发，不覆盖页面 websdk 原订阅。
- **不提供自绘 HTML 菜单**；原生菜单背景、圆角、字体、复选框等页面 CSS 不可控。`kind` 是 best-effort；跳过 `push_*` 推送菜单；不处理 `winhelper.updateMenu`。
- 规范详见 [api-reference-v2.md](./api-reference-v2.md) `ctx.menu` 节。

## 5.8 不兼容声明

v2 插件可声明已知可能不兼容的插件 slug：

~~~json
{
  "incompatibleWith": ["jp-furigana", "FuriganaapifixedJanpaneseFonts"]
}
~~~

规则：

- 最多 16 项，必须是合法插件 slug（首字符可为大写字母/数字；仅字母数字/._-）；
- 不能包含自己，不能重复；
- 这是**提示性声明**，不会阻止安装/启用；
- 管理器在安装时如果发现列出的插件已安装，会显示作者声明警告；
- 已安装插件的声明也会反向检查新插件；同一批安装内部互相声明冲突也会提示；
- 插件详情页展示声明列表；
- v1 插件也支持该字段，但同样只做提示；
- 插件作者应只声明自己确认过的冲突，不要滥用。

## 6. 多页面

继续使用 `injects`：

~~~json
"injects": {
  "Main": [{ "file": "main.js" }],
  "subApp": [{ "file": "subapp.js" }],
  "/pub/some-page.html": [{ "file": "page.js" }]
}
~~~

- 主页面：`Main`（或 `/pub/app.html`）；
- 额外页面：路径或 `subApp` 别名；
- 插件通过 `ctx.target` 区分页面（`main` / `subApp` / 页面路径）；
- 同一页面多个文件按声明顺序执行；
- 入口与 injects 文件必须是包内 `.js/.mjs` 且存在；路径不得越出包根。

## 7. 依赖与版本

- `requirements: ["slug"]` 为硬依赖；`loadAfter` / `loadBefore` 为顺序提示；依赖环按原顺序回退并记录诊断；
- `engines.ncm` / `engines.extrancm` / `engines.api` 会在加载前校验；不满足时管理器标记“版本不满足”并阻止加载（`engineError`）；
- 当前 API 版本为 `2.0.0`；`engines.api`（例如 `">=2.0"`）与 `engines.extrancm`（例如 `">=1.0.0"`）分别对照 API 与框架版本；
- 新插件文档与脚手架模板统一使用 `engines.extrancm: ">=1.0.0"`；0.x 插件升级到 1.0 前请按 [stability.md](./stability.md) §17 核对。

## 8. 校验规则

扫描器只接受 `manifest_version` 1 或 2（缺失/其它值报“不支持的 manifest_version”，不按 v1 处理）；v2 进一步校验：

1. `manifest_version` 必须为 2；
2. `slug` 必填且符合安全字符/长度规则（`^[a-z0-9][a-z0-9._-]{1,63}$`）；
3. `version` 必须是严格 semver；
4. `injects.Main[0].file`、`injects["/pub/app.html"][0].file` 或 `entry.main` 至少有一个，入口为包内 `.js/.mjs` 且存在；
5. `injects` 各页面文件、`startup`、`config.page` 路径归一化后不能越出包根且存在；
6. `config` 若存在必须提供 `schema`（需含 `properties` 对象）或 `page`；`config.page` 文件必须存在；
7. `permissions` 必须在已知列表内；`storage` 可不声明（基线）；`binaries` 需 `process.spawn`，声明 `process.spawn` 需至少一项 `binaries`；包内任何未声明的可执行文件（含嵌套 `.zip` 归档内的）→ 失败；
8. `slots` 只能是 `theme`/`player` 且不能重复；`userVisible` 必须是布尔；
9. `type: "library"` 必须声明 `library.apiVersion`，其它类型不能使用 `library`；`hijacks` 必须同时申请 `client.hijack`；
10. `client.launchArgs` 必须声明 `client.launch` 权限且只允许白名单参数（最多 8 项）；
11. `engines` 只允许 `ncm` / `extrancm` / `api`，值为非空字符串；`requirements` / `loadAfter` / `loadBefore` 为字符串数组；`incompatibleWith` 最多 16 项且不含自己/重复；
12. 压缩包大小/解压后大小受上限约束（压缩 64MB、单文件 64MB、解压总计 256MB、条目 4096）。

扫描器校验 slug、semver、入口、injects 路径、config、权限、engines、binaries、hijacks、library、槽位与依赖字段；不合法插件不会加载。`ncm-version-req` / `betterncm_version` 仅解析展示，不强制。

## 9. v1 → v2 最小迁移

~~~diff
- "manifest_version": 1,
+ "manifest_version": 2,
+ "api_version": "2.0",
  "slug": "my-plugin",
  "version": "1.0.0",
- "injects": { "Main": [{ "file": "main.js" }] }
+ "injects": { "Main": [{ "file": "main.js" }] },
+ "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
~~~

然后：

- 仍然可以用 `plugin.onLoad(function () { ... })`；想用新能力时改成 `plugin.onLoad(function (ctx) { ... })`；
- 只用安全/通用 v1 能力通常只需改 manifest；使用高风险 v1 能力（`app.exec` / 任意路径 `fs` / 原始 `host.*` / `plugin.*` / `betterncmFetch` / `native.fs` / `openFileDialog`）需迁移到 `ctx.*` 或保持 v1（见 [migration-v1-v2.md](./migration-v1-v2.md) 与 [v2-compat-guard.md](./v2-compat-guard.md)）；
- 把旧配置页迁移到 `config.schema` 或 `config.page`（配置可选）；v2 不再支持旧版 `onConfig`；
- 补 `slots`（主题/播放页）与最小 `permissions`；`ctx.dispose` 清理定时器/监听器/DOM/流。

## 10. 实现状态

| 能力 | 状态 |
|---|---|
| v2 manifest + injects/entry 扫描、严格校验 | ✅ 1.0（含 manifest_version/binaries/hijacks/library/slots/engines/incompatibleWith） |
| ctx 基础对象 / logger / storage / config / assets / hasPermission | ✅ |
| 生命周期（onLoad 等待/跟踪、onAllPluginsLoaded 传 ctx、onConfigChange、onUnload/onDisable、onUninstall、dispose） | ✅ 1.0 |
| schema 配置表单（含 min/max/multipleOf/pattern/format:color/secret/required、date/file/font/slider/textarea/notice、visibleWhen / 可折叠分组、字段级校验与 dirty 离页确认） | ✅ |
| config.page（sandbox iframe + postMessage init/ready/save/notify + CSP + 全区域布局） | ✅ Stable 协议（UI 隔离，非完整沙箱） |
| v2 禁用旧版 onConfig | ✅ 忽略 + 开发者提醒 + 渲染器拒绝 |
| ctx.fs 数据目录隔离 / 流式 writeFile / rename / unzip | ✅ |
| ctx.fs.pickFile（0.11 起；accept 数组、imports 副本） | ✅ Stable |
| engines 强制拦截（ncm / extrancm / api） | ✅ |
| slots / userVisible / library / incompatibleWith | ✅ manifest 校验、启用与市场冲突、管理器分组、库导出/require/get |
| ctx.events（on/once；song-changed/playback-state/progress；原生约 250ms / 回退约 1Hz） | ✅ Stable |
| ctx.layers（underlay/takeover 隔离、pointer-events、约定非强制） | ✅ Stable（约定） |
| ctx.pages（黑胶/主页面/region/watchRegion/mount/back）与 player-content 最小插槽 | ✅ Stable + 回退页 Experimental；覆盖矩阵见 stability.md §9 |
| `ctx.theme`（registerStyle/update/remove、owner 0.13.1 起、槽位守卫） | ✅ Stable |
| ctx.ncm 播放读取/控制/seek（AudioPlayer.subscribePlayStatus + legacy 回退 + offset 校准） | ✅ Stable 契约（客户端耦合，覆盖见 stability.md） |
| ctx.process.spawn / kill（声明二进制、sha256/平台、宿主代启、生命周期） | ✅ Stable |
| exec 权限 / ctx.process.exec | ⏸ 未实现（仅 manifest/安装确认） |
| ctx.audio.openFFT（helper 网易云进程树 / 系统输出 loopback + 回退、SSE、多订阅共享采集） | ✅ Stable 契约（helper 可选） |
| ctx.host.overlay（showText/update/hide/close + showPage 自定义 HTML handle、helper.overlay 仅 overlay.*、page 多 owner（每 owner 4 / 全局 8）与旧文本单实例） | ✅ Stable 契约（helper 可选） |
| ctx.market（HTTPS-only、ownerSlug、数量限制、禁用/卸载清理） | ✅ Stable |
| client.launch（白名单 --force-device-scale-factor；详情冲突提示 + 先声明者胜 + 日志） | ✅ Stable |
| v2 兼容桥守卫（放行/拦截/提醒，非沙箱，v1 不变） | ✅ Stable 契约 |
| client.hijack（高风险；按版本改写；规则跨版本不承诺） | ✅ 高风险/不承诺 |
| SSE 配置/运行时动作推送（约 150ms；回退 1.5s 轮询） | ✅ |
| config.schema 数值/颜色/正则校验（0.13 起） | ✅ |

> **存储约定**：v2 插件不要用客户端 `localStorage` 做持久化。使用 `ctx.storage`（插件命名空间）、`config.schema`/`config.page`（用户设置）、`ctx.fs`（数据文件）和 `ctx.secrets`（密钥）。原因与替代方案见 [api-reference-v2.md](./api-reference-v2.md)。
>
> 稳定性、1.x 兼容/弃用/新增字段规则见 [stability.md](./stability.md)。
