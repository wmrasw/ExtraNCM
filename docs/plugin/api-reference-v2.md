# ExtraNCM v2 API Reference

> 适用：`manifest_version: 2` 插件。稳定性分级与 1.x 兼容承诺见 [stability.md](./stability.md)；开发入门见 [development-guide.md](./development-guide.md)；规范见 [spec-v2.md](./spec-v2.md)；v1 BetterNCM 兼容 API 见 [api-coverage.md](./api-coverage.md)；类型声明见 `types/extrancm-plugin.d.ts`。
>
> 本文默认描述 1.0 / v2 API 2.0。标 **Stable** 的能力在 1.x 内保持兼容；**Experimental** 与 **高风险/不承诺** 项见 [stability.md](./stability.md)。

## 约定

- **异步（返回 Promise）**：`ctx.fs.*`、`ctx.fs.pickFile`、`ctx.http.fetch`、`ctx.local.fetch`、`ctx.secrets.*`、`ctx.process.spawn` / `kill`、`ctx.host.overlay.*`、`ctx.audio.openFFT`、`ctx.market.*`、`ctx.hasPermission`、`ctx.pages.back`、`ctx.libraries.require`；`ctx.pages.watchRegion` / `onChange` 的订阅回调是同步调用。
- **同步**：`ctx` 身份/属性与 `ctx.logger`、`ctx.storage.*`、`ctx.config` / `getConfig` / `setConfig` / `saveConfig`、`ctx.assets.url`、`ctx.dispose` / 生命周期注册函数、`ctx.events.on` / `once`（返回取消函数）、`ctx.layers.mount` / `z`、`ctx.menu.onOpen` / `setIconColor`、`ctx.pages.current` / `onChange` / `region` / `watchRegion` / `mount`、`ctx.theme.*`、`ctx.library.export`、`ctx.libraries.get`（未加载/未声明依赖会**抛错**）。
- **`ctx.ncm`**：读取与控制方法同步返回（控制方法返回 boolean；`seek` 非法参数返回 `Promise(false)`），调用方仍建议兼容 thenable；详见后文。
- v2 未在 manifest 声明的托管能力会在 host 侧被拒绝；权限检查只覆盖框架托管路径，不是安全沙箱。
- 插件数据根目录是 `plugin-data/<slug>/`；客户端安装目录始终只读。
- 除特别说明外，回调异常会被捕获/记录，不影响其他插件；异步生命周期规则见下文。

## 生命周期

### `plugin.onLoad(fn)`

插件主初始化。回调参数为 `ctx`，可以返回 Promise。**只有 `onLoad` 会被框架等待/跟踪**：返回 Promise 时启动遮罩最多等待 3 秒，异步错误记录为插件错误。

~~~js
plugin.onLoad(async function (ctx) {
  ctx.logger.info('loaded on', ctx.target);
});
~~~

### `plugin.onAllPluginsLoaded(fn)`

所有插件入口执行并注册 `onLoad` 后调用，回调参数为 `ctx`（初始加载完成以及之后动态加载批次完成后，对新加载的插件调用；不等待异步 `onLoad` 返回的 Promise settle）。返回的 Promise **不会被等待**，拒绝会被捕获并忽略；需要跨插件操作时请自行确认依赖状态。

~~~js
plugin.onAllPluginsLoaded(function (ctx) {
  // 所有插件加载完成后再做跨插件操作
});
~~~

### `plugin.onConfigChange(fn)`

管理器 / `config.page` 保存配置后调用，参数 `(ctx, nextConfig)`。同步调用、**不等待 Promise**，请同步完成关键切换或清理。

~~~js
plugin.onConfigChange(function (ctx, next) {
  apply(next.enabled);
});
~~~

### `plugin.onUninstall(fn)`

卸载前调用，用于删除插件创建的外部自定义数据。用户卸载清理路径（官方 / Open Orpheus）会 await 其返回的 Promise（整段页面清理 2 秒超时）；其他路径不应依赖异步清理完成，请把关键清理同步做完。`plugin-data/<slug>/`、`ctx.storage`、`ctx.config`、`ctx.secrets` 由宿主清理，不需要插件重复删（保留数据选项除外）。回调收到 `ctx`。

### `plugin.onUnload(fn)` / `plugin.onDisable(fn)` / `ctx.dispose(fn)`

禁用、更新、卸载时执行。`onDisable` 是 `onUnload` 的别名。回调收到 `ctx`，**同步调用、不等待 Promise**；必须同步清理：

- DOM 节点；
- `addEventListener`；
- `setInterval` / `setTimeout`；
- `MutationObserver` / `ResizeObserver`；
- fetch / EventSource / FFT stream；
- ShadowRoot、iframe、Web Audio 节点。

除此之外，框架会追踪并清理加载期间创建的定时器、DOM 监听器、`legacyNativeCmder` 订阅与 `document.head` 新节点，以及 `ctx.events` / `ctx.layers` / `ctx.pages` / `ctx.theme` 注册的订阅与样式；异步回调中稍后创建的资源不在追踪范围。详见 [lifecycle.md](./lifecycle.md)。

## `ctx` 身份

| 成员 | 类型 | 说明 |
|---|---|---|
| `ctx.slug` | string | 插件 slug |
| `ctx.apiVersion` | number | v2 为 2 |
| `ctx.ctx` | ctx | 兼容自引用 |
| `ctx.manifest` | object | 规范化 manifest 摘要（含 name/version/author/description/slug/type/native_plugin/ncm3-compatible/permissions/betterncm_version/requirements/library/injects/slots/userVisible/incompatibleWith/engines/manifest_version/api_version） |
| `ctx.target` | string | `main` / `subApp` / 页面路径 |
| `ctx.pluginPath` | string | 插件目录或包路径（仅供定位，不要依赖格式） |
| `ctx.path` | string | 插件文件路径（仅供定位） |
| `ctx.mainPlugin` | EventTarget | v1 兼容主插件对象 |

## `ctx.env`（环境探测）

| 字段 | 类型 | 说明 |
|---|---|---|
| `env.framework` | `'extrancm'` | 当前由 ExtraNCM 运行时/兼容层提供（v1 `betterncm.env` 形状相同） |
| `env.frameworkVersion` | string \| null | ExtraNCM 版本；OO 下为兼容层版本 |
| `env.host` | `'ncm' \| 'open-orpheus' \| 'unknown'` | 宿主 ID |
| `env.hostVersion` | string \| null | 官方客户端版本或 Open Orpheus 版本 |
| `env.adapterVersion` | string（可选） | 仅 Open Orpheus 兼容层提供 |

只读（`Object.freeze`）；用于宿主差异分支，不要替代 feature detection。v1 用 `betterncm.env`。

## `ctx.logger`

~~~js
ctx.logger.debug('...');
ctx.logger.info('...');
ctx.logger.warn('...');
ctx.logger.error('...');
~~~

输出会自动加上 `[slug]` 前缀（分别对应 console.log/info/warn/error）。

## `ctx.storage`

插件命名空间的键值存储，适合小配置/状态，不用于大文件。

| 方法 | 返回 | 说明 |
|---|---|---|
| `get(key, defaultValue)` | any | 读取（同步） |
| `set(key, value)` | boolean | 写入（同步） |
| `remove(key)` | boolean | 删除（同步） |

不要用 storage 存 API key；密钥使用 `ctx.secrets`。

## 存储选择：不要用 localStorage

> 实现说明：`ctx.config` 写入 `config.betterncm.<slug>`，`ctx.storage` 写入独立的 `storage.betterncm.<slug>`；两者由框架管理命名空间，默认卸载时清理（保留数据选项除外）。

v2 插件技术上仍能访问客户端的全局 `localStorage`（与客户端页面同 origin），但**不建议把它当作插件持久化存储**：

- 与网易云客户端、v1 插件和其他 v2 插件共用命名空间，容易冲突；
- 生命周期不受 ExtraNCM 管理：卸载插件不会可靠清理，客户端清缓存/重置也可能清掉；
- 没有插件隔离、权限校验、配置导出或 schema 支持；
- 同步 API 可能阻塞页面主线程，容量和淘汰行为不可控；
- 不适合放 API key、token 等敏感数据。

推荐替代：

| 需求 | 使用 |
|---|---|
| 插件自己的小型键值状态 | `ctx.storage` |
| 用户可见设置 | `config.schema` + `ctx.config` / `ctx.saveConfig`（或 `config.page` + `onConfigChange`） |
| 较大文件、缓存、导出 | `ctx.fs`（声明 `files` 权限） |
| API key / token / 密钥 | `ctx.secrets`（声明 `secrets` 权限） |
| 页面内临时状态 | 普通 JS 变量 / 内存状态 |

如果确实要读写客户端 `localStorage`（仅限兼容/诊断），必须使用带插件 slug 前缀的独立 key，并在 `plugin.onUninstall` 中自行清理；不要把客户端内部 key 当作公共 API。

## 配置

配置是可选的：不需要管理器渲染配置的插件可以不写 `config`。**若声明 `config`，必须提供 `config.schema` 或 `config.page`**，否则 manifest 校验失败；同时声明 schema 与 page 时管理器优先渲染 schema。

### `ctx.config`

当前配置快照，只读使用。

### `ctx.getConfig(key, defaultValue)`

读取单项配置（同步读页面存储）。

### `ctx.setConfig(key, value)`

写入单项配置（同步写页面本地存储 + 异步 host 持久化，`notify:false`），返回本地写入 boolean；**不触发 `onConfigChange`**。管理器 / `config.page` 保存路径才会触发 `onConfigChange`。

### `ctx.saveConfig(next)`

保存完整配置对象（同步本地 + 异步 host 持久化，`notify:false`），返回 boolean；不触发 `onConfigChange`。

配置 schema 写法与 `config.page` 协议见 [config.md](./config.md) 与 [spec-v2.md](./spec-v2.md) §4。管理器保存流程：管理器 UI → `POST /api/plugin-config { notify:true }` → host 写入 `plugin.<slug>` → SSE `config-changed` 动作（约 150ms；不可用时回退 1.5s 轮询）→ 更新 `ctx.config` 并调用 `onConfigChange(ctx, next)`。

`config.schema` 中的 `secret: true` / `format: "password"` 字段不写入 `ctx.config`：管理器把非空值存到 host secrets 的 `plugin.<slug>.<name>`，插件需声明 `secrets` 权限并用 `ctx.secrets.get(name)` 读取；表单留空保持原值。详见 [config.md](./config.md) §2.1。

## `ctx.assets`

### `ctx.assets.url(file)`

返回插件包内只读资源的 URL（host `/local/plugins/<slug>/...`）。

~~~js
const logo = ctx.assets.url('logo.png');
img.src = logo;
~~~

不要拼接客户端安装目录路径。

## `ctx.fs`

需要权限：`files`。作用域固定在 `plugin-data/<slug>/`。

| 方法 | 返回 | 说明 |
|---|---|---|
| `readDir(path)` | Promise<string[]> | 列目录 |
| `readFileText(path)` | Promise<string> | 读文本 |
| `writeFileText(path, text)` | Promise<boolean> | 原子写文本 |
| `readFile(path)` | Promise<Blob> | 读二进制 |
| `writeFile(path, data)` | Promise<boolean> | 写二进制；接受 Blob / ArrayBuffer / 类型化数组；流式上传，不经过 base64 |
| `exists(path)` | Promise<boolean> | 是否存在 |
| `mkdir(path)` | Promise<boolean> | 创建目录 |
| `remove(path)` | Promise<boolean> | 删除（递归/强制） |
| `unzip(zip, dest)` | Promise<boolean> | 解压 |
| `rename(path, dest)` | Promise<boolean> | 重命名/原子替换（同 slug 数据目录内） |

路径解析以插件数据目录为根；`..` 越出数据目录、绝对路径越界等会被拒绝。客户端安装目录始终只读。

### `ctx.fs.pickFile`（0.11 已实现；Stable）

框架经可选 helper 弹出系统文件选择框，由用户选择单个文件，宿主复制到 `plugin-data/<slug>/imports/`，插件只拿到相对路径。

~~~js
const picked = await ctx.fs.pickFile({
  accept: ['image/*'],
  maxBytes: 20 * 1024 * 1024
});
// { path: 'imports/20261214-xxxx-bg.jpg', name: 'bg.jpg', storedName: '...', size: 1834201 }
const blob = await ctx.fs.readFile(picked.path);
~~~

- `accept` **必填且必须是数组**；不支持字符串。支持 MIME 组（`image/*`、`audio/*`、`video/*`、`font/*`、`text/*`）、扩展名（如 `.png`）或显式 `'*/*'`；最多 12 项。
- 不提供隐式“所有文件”默认值；需要任意文件必须显式传 `'*/*'`。**`*/*` 当前只表示“所有文件”过滤，没有额外的二次提示/确认。**
- 返回 `{ path, name, storedName, size }`；`path` 是相对 `plugin-data/<slug>/` 的路径，用 `ctx.fs.readFile()` 读取副本；`storedName` 是清洗后带随机前缀的存储文件名。
- 未传 `maxBytes` 时默认 64MB，宿主硬上限 256MB。
- 取消选择、已有选择框打开、类型不在 accept、超过大小、helper 不可用等情况会抛错（reject），不会静默降级为任意路径访问。

安全约束：

- 插件不能传源路径，只能由用户选择；
- 复制后固定落在当前 slug 的 `imports/`，文件名清洗并生成随机前缀，不覆盖已有文件；
- 同一时间只允许一个选择框；
- 不提供目录选择、目录遍历或通用 `mountFile/mountDir`。

## `ctx.http`

需要权限：`net.fetch`。

### `ctx.http.fetch(url, options)`

走 host 的 HTTPS 公网代理，不允许访问私网/本机/凭据 URL；DNS 校验后固定使用已校验地址连接（防 DNS rebinding），重定向逐跳重新校验并固定（最多 3 跳）。

| option | 说明 |
|---|---|
| `method` | GET/POST/PUT/PATCH/DELETE（默认 GET） |
| `headers` | 仅允许白名单 header（content-type、authorization、accept、user-agent、x-api-key） |
| `body` | **仅 string 或可 JSON 序列化对象/数组**；不支持 Uint8Array/二进制/FormData；对象/数组会 `JSON.stringify` |
| `responseType` | `text` / `json` / `base64`；`base64` 时通过 `bodyBase64` 返回、`text` 为空；`json` 会同时带 `text` 与尝试解析的 `json` |
| `timeoutMs` | 单次请求超时；默认 12000ms，上限 600000ms |
| `maxBytes` | 响应大小上限；默认 2MB（2×1024×1024），上限 512MB |

返回 host 代理结果对象：`{ ok, status, contentType, size, text, bodyBase64, json }`。

- `text` 最多返回前 200000 字符；`size` 为实际字节数；`json` 由完整响应解析（解析失败为 null）；`contentType` 来自响应头；
- 非 2xx 响应仍 resolve，`ok:false`；网络/校验/超时/超限会抛错（reject）；
- 不支持插件指定 `savePath`（会被拒绝）。

~~~js
const res = await ctx.http.fetch('https://api.example.com/data', { responseType: 'json' });
if (res.ok) console.log(res.json);
~~~

## `ctx.local`

需要权限：`local.net`（仅 v2）。

### `ctx.local.fetch(url, options)`

走 host 的本机/局域网代理，用来访问本地模型、本地音乐库、NAS 等 HTTP(S) 服务：

- 只接受本机/私网目标：`localhost`、`127.0.0.1`、`::1`、`10/8`、`172.16/12`、`192.168/16`、`100.64/10`、`169.254/16`、IPv6 ULA/link-local/IPv4-mapped 等；
- 公网目标必须用 `ctx.http.fetch` + `net.fetch`；本接口会拒绝公网目标；
- 目标为域名时按 DNS 解析结果校验，必须全部解析为本地/私网地址，连接固定使用已校验地址（防 DNS rebinding）；
- **没有逐主机/端口白名单**：`local.net` 是声明式权限，安装/更新时的权限确认会展示（“访问本机 / 局域网服务”）；只安装可信插件；
- 仅 v2 capability + `local.net` 可调用；v1 `betterncm.host.net.fetch` 仍然只走公网 HTTPS；
- 请求 options、header 白名单、超时/大小限制、返回对象与 `ctx.http.fetch` 相同；可同时声明 `net.fetch` 与 `local.net`，分别使用 `ctx.http.fetch` 与 `ctx.local.fetch`；
- 重定向最多 3 跳且每一跳都必须是本地目标、重新校验并固定地址；不支持 `savePath`。

~~~js
const res = await ctx.local.fetch('http://127.0.0.1:11434/api/tags', { responseType: 'json' });
if (res.ok) console.log(res.json);
~~~

## `ctx.secrets`

需要权限：`secrets`。

| 方法 | 返回 | 说明 |
|---|---|---|
| `get(name)` | Promise<string \| null> | 读取密钥（不存在/失败返回 null） |
| `set(name, value)` | Promise<boolean> | 写入 |
| `remove(name)` | Promise<boolean> | 删除 |

密钥存储在 host 的 secrets 存储中，不写入 localStorage；按插件 slug 隔离命名空间（`plugin.<slug>.<name>`）。

## `ctx.process`

需要权限：`process.spawn`。当前只支持运行 manifest 中声明过的包内二进制；`ctx.process.exec` 未实现。

### `spawn(options)`

~~~js
const proc = await ctx.process.spawn({
  binary: 'helper',
  args: ['--config', './config.json']
});
proc.pid; // { pid, binary, path }
~~~

- `binary` 是 `manifest.binaries[].id`；
- 只能启动声明过的文件；host 校验 sha256、平台（声明 `platform` 时）和包内路径；
- **不走 shell**；工作目录固定为 `plugin-data/<slug>/`；使用最小环境变量；`windowsHide`；stdin/stdout/stderr 不暴露给插件（当前不提供输出回调）；
- `args` 最多 32 项、每项不超过 2048 字符；
- 插件禁用/卸载时 host 会结束该插件启动的进程树。

### `kill(pid)`

~~~js
await ctx.process.kill(proc.pid); // { killed: boolean }
~~~

只能结束当前插件自己启动的进程；返回 `{ killed: boolean }`。

> `ctx.process.exec`（任意系统命令）尚未实现；`exec` 权限目前只做 manifest/安装确认，v2 不提供任意命令执行。完整规则见 [spec-v2.md](./spec-v2.md) §5.5。

## `ctx.host.overlay`

需要权限：`helper.overlay`。依赖可选伴生 helper；缺失时调用 reject，插件应降级。

| 方法 | 说明 |
|---|---|
| `showText(text, options)` | 创建/显示本 owner 的旧文本悬浮窗（旧文本单实例；已有其它文本 owner 时 reject） |
| `update(text, options)` | 更新本 owner 的旧文本悬浮窗；无人持有文本 overlay 时可创建/占用（沿用旧 `EnsureOverlay` 语义） |
| `hide()` | 隐藏本 owner 的旧文本 overlay（不释放文本 owner；无文本时不创建、不占槽，直接返回 `{hidden:true}`；不影响 page 窗口，page 窗口请用 `handle.hide()`） |
| `close()` | 关闭本 owner 的旧文本 overlay 与全部 page 窗口；不影响其它 owner |
| `showPage(options)` | 打开自定义 HTML overlay 窗口；多个 owner 可并发，每 owner 最多 4 个、全局最多 8 个活跃 page 窗口；返回带 `id` 的 `OverlayPageHandle` |

旧文本模式的 `options` 通常包括 `x`、`y`、`width`、`height`、`fontSize`、`opacity`；helper 返回 `{ hwnd, visible, left, top, width, height }`（hide 为 `{ hidden:true }`、close 为 `{ closed:true }`）。旧文本模式返回坐标为 helper 原有像素值。无 id 的旧文本方法（`showText` / `update` / `hide` / `show` / `setClickThrough`，底层即 `overlay.create/update/hide/show/setClickThrough`）对 v2 非空 owner 只作用于 legacy 文本 overlay；若另一 owner 正持有文本 overlay，其他 owner 调用这些无 id 文本方法（含 `update`）会 reject（`helper.overlay 正被插件 <slug> 占用`），但不影响其打开/操作自己的 page 窗口。无文本时 `hide()` 与底层 `overlay.setClickThrough` 为 no-op（不创建文本窗口、不占文本槽，分别返回 `{hidden:true}` / `{clickThrough:enabled}`）；`showText` / `update` / 底层 `overlay.create` / `overlay.show` 才会创建并占用文本 overlay（`update`/`show` 无人持有时沿用旧 `EnsureOverlay` 语义）。

### 自定义 HTML overlay：`showPage(options)`

```js
const ov = await ctx.host.overlay.showPage({
  page: 'overlay.html',        // 必填：插件包内 HTML 相对路径
  x: 40, y: 700,               // 可选；默认主屏工作区底部居中
  width: 420, height: 120,     // 可选：DIP（逻辑像素），默认 480×140
  opacity: 0.9,                // 0.05..1；窗口整体透明度
  clickThrough: false,         // true 时整窗鼠标穿透
  data: { lyric: '...' },      // 初始数据
  rememberPosition: true       // 可选：记住最后一次 setBounds 的 x/y
});
await ov.update({ lyric: '下一句' });      // 数据更新，不 reload 页面
await ov.setBounds({ x: 50, y: 680, width: 500, height: 140 });
await ov.setOpacity(0.6);
await ov.setClickThrough(true);
await ov.hide(); await ov.show();
await ov.close();
```

```js
// 同一插件可同时开最多 4 个 page 窗口（全局多插件合计最多 8 个）；每个 handle 的 id 独立绑定消息/生命周期/窗口方法。
const a = await ctx.host.overlay.showPage({ page: 'lyric-a.html' });
const b = await ctx.host.overlay.showPage({ page: 'lyric-b.html' });
console.log(a.id, b.id);            // 如 w1 / w2；state.id 也带同一值
await a.update({ line: 1 });         // 只影响 a 窗口
await b.setOpacity(0.7);            // 只影响 b 窗口
await a.close();                     // 只关闭 a；b 仍保留；其它 owner 的窗口不受影响
```

- **位置记忆必须显式 opt-in**：`showPage({ rememberPosition: true })` 时按 `page` 记忆；同一 page 要开多个窗口时用字符串 key（如 `rememberPosition: 'lyric'`）。之后 `showPage` 会用上次 `setBounds` 的 x/y 覆盖请求的 x/y（无保存值时用请求值）；`showPage`/`setBounds` 返回的 x/y 也会同步保存（宿主已按 workArea 钳制）。仅记忆 x/y，width/height 仍用请求值；不传 `rememberPosition` 则每次完全按请求位置显示，不读不写位置。存于 `ctx.storage` 保留 key `__extrancm.overlayPositions`；卸载时随 ctx.storage 清理。
- `page` 只接受插件包内 `.html/.htm` 相对路径：路径越界、外部 URL、非 HTML 一律拒绝；host 生成同源 loopback URL（OO 走 capability asset URL；main 走 `/local/plugins/<slug>/...`）。
- `OverlayPageHandle` 带 `id`（同时出现在 `state.id` / `state.windowId`）；`onMessage` / `onReady` / `onClosed` / `onError` 都按窗口隔离。方法：`update(data)`、`setBounds(partialBounds)`、`setOpacity(0.05..1)`、`setClickThrough(bool)`、`hide()`、`show()`、`close()`，均返回最新状态；`state` 是打开时的初始快照；`onMessage(handler)` 接收页面发来的数据并返回取消订阅函数；另有 `onReady(handler)`、`onClosed(reason)`、`onError(error)`（均返回 unsubscribe；状态已发生会立即回调）。带 `id` 的 handle 方法按 owner 校验：只有创建该窗口的插件能操作/关闭，其它 owner 不能修改。`x/y/width/height` 按 **DIP** 语义并钳制到目标显示器的 workArea；main helper 使用 per-monitor-v2 DPI awareness，按目标显示器有效 DPI 换算物理像素；常见相邻混合 DPI 布局用主屏为根的显示器树建立 DIP 坐标（多屏为合成测试，尚未实机多屏复核）。
- overlay 页面与插件主页面共享同一套页面内助手：
  ```js
  window.extrancmOverlay.onData((data) => { /* 初始 data + 此后 update(data) */ });
  window.extrancmOverlay.postMessage({ type: 'click', n: 1 }); // page → host（JSON 可序列化）
  window.extrancmOverlay.ready(); // 可选；触发 handle.onReady
  window.extrancmOverlay.close(); // 请求 host 关闭本 overlay，触发 handle.onClosed('page')
  ```
  页面在 sandbox / contextIsolation / 无 Node 环境运行；不要依赖宿主 token。host→page 用 `onData`；page→host 用 `postMessage(payload)`，插件侧 `handle.onMessage(fn)` 接收，`fn` 返回取消订阅函数。早期消息在 `onMessage` 注册前会缓存（最多 100 条）；跨宿主只支持 JSON 可序列化数据。
- 生命周期：`handle.onReady(fn)` ← 页面 `ready()`；`handle.onClosed(reason)` ← `plugin`（handle.close）/`page`（页面 close）/`host`（disable、reload、quit、helper 崩溃等宿主清理）/`crashed`；`handle.onError({message})` ← WebView2/Electron renderer process failed。状态是粘性的：`ready`/`closed`/`error` 在监听注册前到达时会立即补发。`onError` 不等同于 load 失败（`showPage` 会直接 reject）。
- 窗口与 owner：`showPage` 支持多 owner 并发——每个 owner 最多 4 个活跃 page 窗口，全局最多 8 个；超出时 `showPage` reject。page 窗口可与 legacy 文本 overlay 共存（不再互斥）。`handle.close()` / 页面 `window.extrancmOverlay.close()` 只关该窗口；`ctx.host.overlay.close()`（无 id）关闭本 owner 的旧文本 overlay 与全部 page 窗口，不影响其它 owner；插件卸载/禁用/页面重载时只清理该插件自己的资源。
- legacy 文本 overlay 单实例：已有文本 owner 时，其它 owner 调用无 id 文本方法（`showText` / `update` / `hide` / `show` / `setClickThrough`）会被拒（含占用方 slug）；无人持有文本 overlay 时 `update()` / `show()` 可创建/占用文本 overlay（沿用旧 `EnsureOverlay` 语义），成功后文本 owner 归当前 slug；`hide()` 不释放文本 owner，无文本时 `hide()` / 底层 `setClickThrough` 不创建、不占槽（直接返回 `{hidden:true}` / `{clickThrough:enabled}`）。page 窗口控制一律使用带 `id` 的 handle 方法。
- v1 原始 overlay 通道（无插件身份）：存在任意 v2 overlay owner（旧文本或 page）时被拒绝；否则保持 legacy 行为。
- 事件与状态：helper overlay 事件保留 `ownerSlug` / `windowId`；`overlay.closed` 新增 `ownerRemaining`（该 owner 剩余 page 窗口数）。`/api/helper/status` 的 `owners.overlay` 为 `{ text: string|null, pages: { [slug]: count }, pageCount }`；helper capabilities 提供 `overlayPageMaxPerOwner:4`、`overlayPageMaxGlobal:8`。
- 无边框透明、置顶、不抢焦点；WebView2 需要 DWM extend；main helper 在 WebView2 runtime 缺失时 showPage reject（旧 showText 仍可用）。首次 showPage 可能稍慢（初始化 WebView2），host 给 60s 超时。
- 被识别的插件（能力票据/带 slug）只能调用 `overlay.*`；`app.captureScreen`、`app.openFileDialog`、`app.openFolder`、`hotkey.register`、`audio.fft.*` 等方法只由 host 内部或 v1 原始通道使用；
- owner 信息与 helper capabilities 可在 `/api/helper/status` 查看；完整能力/限制见 [helper.md](../framework/helper.md)。

## `ctx.audio`

需要权限：`audio.fft`。依赖可选 helper；没有 helper 时返回 `available:false`（插件应降级）。

- FFT 为**多订阅共享采集**，不再有全局单实例 owner / 占用错误：多个插件、同一插件多次 `openFFT` 可同时订阅，各自获得唯一 `streamId`；所有订阅共享同一路 helper 采集。
- 采集配置取活跃订阅请求的最大 bins（≤256）/ 最大 fps（≤30）；新订阅需要更高配置时 host 以更高配置重启采集；单个订阅离开不收缩配置，直到所有订阅停止；每个订阅的数据按请求 bins 平均降采样、按请求 fps 节流后经 SSE 推送。
- `close()` 或插件卸载/禁用/页面重载只移除该插件（该订阅）的订阅；最后一个订阅离开后停止 helper 采集。
- **采集源（capture 级）**：`source:'netease'`（默认）尝试 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（包含目标进程树），其它应用音频被排除；官方最低要求 Windows 10 build 20348（Windows 11 / Server 2022+）；更旧 Windows、缺少客户端/PID、PID 不存在或不可验证（存活校验失败）、激活或采集失败时 helper 回退全系统 loopback（不会把未验证/已退出的 PID 当作 netease 成功；`fallbackReason` 如 `no client pids` / `client pids not running`）；`source:'system'` 显式捕获全系统输出（之前的行为）。采集源按请求的逻辑 source 判断：已有采集以逻辑 source X 运行时，新订阅请求不同 source 得到 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`（例如 `netease` 已回退 `system` 时请求 `system` 仍冲突）；请求相同 source 则加入共享采集。
- 页面通过 SSE `/api/audio/fft/stream` 接收频谱（非页面轮询）：必须带 capability token 与 `streamId` 查询参数，只能订阅本插件自己的 stream；SSE 数据含 `streamId`，由 host 按订阅 fps 调度推送降采样后的 bins；订阅失效或不属于该插件时发送终态错误帧并结束流。
- **帧元数据**：`meta` 含 `at`（helper 采集帧时间，UTC ms）、`sentAt`（host 发送时间）、`receivedAt`（页面接收时间）、`streamId`、`seq`（helper 递增帧序号；旧 helper 为 null）、`sampleRate`、`channels`、`sourceUsed`、`fallback`、`fallbackReason`。host 按 `seq` 去重（旧 helper 退回 `at`），同一帧不重复推送；`at` 不再使用 host 读到时间。
- **生命周期与快照**：`onError(error)` 在流中断/终态错误时触发一次（open 阶段返回 `available:false` 不触发）；`onClosed(reason)` 在关闭时触发一次（`'plugin'` 手动关闭 / `'error'` 中断）；`close()` 幂等并触发 `onClosed('plugin')`；返回对象的 `getSnapshot()` 返回最近一帧 `{ bins, meta }` 的副本（无帧/不可用返回 null）。
- **source 校验**：`source` 只接受 `'netease'`（默认）或 `'system'`；其它值 Promise reject。
- 进程 loopback 只捕获目标进程树；目标没有活跃渲染流时输出静音；独占模式/受保护流可能无法捕获；客户端重启后 PID 变化：当前**未实现自动重绑**；进程 loopback 采集失效时，进行中的音频流会收到终态错误（`onError(error)` + `onClosed('error')`，若 SSE 已结束也可能先收到 `available:false` 帧），插件应重新调用 `openFFT`/`openStream` 或降级（`source:'system'` 不受客户端重启影响）。host 传 cloudmusic PID 列表，helper 做存活校验并解析根进程树（受限 Toolhelp 快照只从已验证存活候选中按启动时间选择，完整快照按进程树关系选择）。
- 状态：`/api/helper/status` 的 `owners.audioFft` 为 `{ subscribers: [{ streamId, slug, bins, fps, source }], capture: { bins, fps, source } | null }`（`source` 为请求的逻辑 source）；`/api/audio/fft/status` 包含 `subscribers`、`capture` 与最新帧状态（`latestAt` / `latestSeq` / `latestAge` / `latestError`）等字段，其中 `capture` 另带 `sourceUsed` / `fallback` / `fallbackReason`。
- 详见 [helper.md](../framework/helper.md)。

### `ctx.audio.openFFT(options)`

| option | 默认 | 说明 |
|---|---|---|
| `bins` | 64 | 8–256；订阅按该值降采样 |
| `fps` | 20 | 1–30（host 上限；helper 本身支持到 60）；订阅按该值节流 |
| `source` | `'netease'` | 请求的逻辑采集源：`'netease'` 尝试网易云进程树 loopback（失败回退系统输出），`'system'` 显式全系统输出 |
| `onData(bins, meta)` | - | Float 数组（0..1）+ 帧元数据 |
| `onError(error)` | - | 流中断/终态错误时回调一次（open 阶段返回 `available:false` 不触发） |
| `onClosed(reason)` | - | 流关闭时回调一次；`reason` 为 `'plugin'` 或 `'error'` |

返回对象：`{ available, streamId, bins, fps, sampleRate, channels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close() }`

- 可用时返回唯一 `streamId` 与请求参数；`source` 为请求的逻辑 source（`'netease'|'system'`），`sourceUsed` 为实际采集来源（`'netease'|'system'`），`fallback` 表示是否发生回退，`fallbackReason` 在回退时说明原因；
- helper 缺失/启动失败/音频格式不满足时 resolve 为 `{ available:false, error, close }`；
- 采集源冲突时 resolve 为 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`（`activeSource` 为当前采集的逻辑 source；source 冲突按逻辑 source 判断）；
- `meta` 为 `{ at, sentAt, receivedAt, streamId, seq, sampleRate, channels, sourceUsed, fallback, fallbackReason }`；`at`/`seq` 来自 helper 采集帧（helper 0.6.0；旧 helper 回退 host 时间/null seq）；`getSnapshot()` 返回最近一帧副本或 null；`close()` 返回 Promise，只移除本次订阅；最后一个订阅离开才停止 helper 采集；
- 权限/请求错误（如未声明 `audio.fft`）会 reject。

~~~js
const stream = await ctx.audio.openFFT({
  bins: 64,
  fps: 30,
  source: 'netease',
  onData: function (bins, meta) {
    // bins: number[] 0..1（已按订阅 bins 降采样、按 fps 节流）
    // meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, sourceUsed, fallback, fallbackReason }
  }
});

if (stream.available) {
  console.log(stream.streamId, stream.source, stream.sourceUsed, stream.fallback, stream.fallbackReason);
  await stream.close(); // 只移除本次订阅
}
~~~

`close()` 应放在 dispose 中。`source:'netease'` 在旧 Windows 或无法捕获客户端进程时可能回退为 `sourceUsed:'system'`，请以 `sourceUsed`/`fallback` 判断实际来源并降级。

### `ctx.audio.openStream(options)`

需要权限：`audio.stream`（与 `audio.fft` 分开；传输处理后的 PCM，可含原始音频，安装/授权前请确认插件可信）。依赖可选 helper；helper 缺失/启动失败时 resolve `{ available:false, error, getSnapshot(), close() }`（插件应降级）。与 `openFFT` 共享 helper 采集与逻辑 source 仲裁；插件可同时订阅两者（需相同 source）。

| option | 默认 | 说明 |
|---|---|---|
| `channels` | 1 | 1=mono 下混；2=stereo 交错；其它值 reject |
| `chunkMs` | 40 | 20–250；每块目标时长；实际 `frames = round(sampleRate * chunkMs / 1000)`（采集粒度/跨订阅合并可能使块略大，以 `meta.frames` 为准） |
| `source` | `'netease'` | 同 openFFT：`'netease'` 进程树 loopback（失败回退系统输出）/ `'system'` 显式全系统输出；其它值 reject |
| `onData(pcm, meta)` | - | `pcm` 为 `Float32Array`（-1..1，单声道或交错立体声）；`meta` 见下 |
| `onError(error)` | - | 流中断/终态错误时回调一次（open 阶段返回 `available:false` 不触发） |
| `onClosed(reason)` | - | 流关闭时回调一次；`reason` 为 `'plugin'` 或 `'error'` |

返回对象：`{ available, streamId, channels, chunkMs, format:'f32le', sampleRate, captureChannels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close() }`

- 格式：**Float32LE PCM**，值域 -1..1，**不重采样**；`sampleRate` 为实际采集采样率（helper 进程 loopback 44.1kHz；系统输出通常 44.1/48kHz），插件必须按 `meta.sampleRate` 处理。`channels` 为订阅适配后的声道数（宿主按需 mono 下混 / stereo 上混）。
- `meta` 为 `{ at, sentAt, receivedAt, streamId, seq, sampleRate, channels, frames, sourceUsed, fallback }`；`seq` 为本订阅递增分块序号；`frames = pcm.length / channels`；`at` 为 helper 采集分块时间（UTC ms）。
- `getSnapshot()` 返回最近一块 `{ pcm, meta }` 副本（无块/不可用返回 null）；`close()` 幂等，只移除本订阅；最后 PCM 订阅离开停止 PCM 输出（仍有 FFT 订阅时 helper 采集保持）；插件卸载/禁用/页面重载自动清理。
- source 冲突（跨 FFT/PCM 统一）：PCM 侧 resolve `{ available:false, error:'audio.stream 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`；FFT 侧错误信息为 `audio.fft ...`。
- 共享采集：PCM 配置取活跃 PCM 订阅的 max `channels` / min `chunkMs`；需要升档时重配置 helper（可能短暂停采）；单个订阅离开不降档，直到全部订阅停止。每订阅有界队列，慢消费者丢旧块；不保证多订阅间逐样本对齐。
- helper `0.6.0` 新增 `audio.pcm.start/read/stop`（见 [helper.md](../framework/helper.md)）；capabilities 含 `audioStream:true`、`audioStreamFormat:'f32le'`、`audioStreamMaxChannels:2`、`audioStreamChunkMsMin/Max`。
- 权限/请求错误（未声明 `audio.stream`、非法 channels/source）会 reject；`onError`/`onClosed`、`getSnapshot` 与 `openFFT` 语义一致。

~~~js
const stream = await ctx.audio.openStream({
  channels: 1,
  chunkMs: 40,
  source: 'netease',
  onData: function (pcm, meta) {
    // pcm: Float32Array（-1..1；channels=2 时交错）
    // meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, frames, sourceUsed, fallback }
  },
  onError: function (err) {},
  onClosed: function (reason) {}
});
if (stream.available) {
  // 插件自行做 FFT / 波形 / RMS / 节拍分析；close() 放 dispose
  await stream.close();
}
~~~

## `ctx.market`

需要权限：`market.sources`。

| 方法 | 返回 | 说明 |
|---|---|---|
| `addSource({ name, url })` | Promise<{ source, sources }> | 添加 HTTPS 插件源；`id` 由宿主生成（传入的 `id` 不会被使用） |
| `removeSource(id)` | Promise<{ sources }> | 删除自己添加的源；只能移除 `ownerSlug` 为自己的源 |
| `listOwnSources()` | Promise<{ sources }> | 列出自己添加的源 |

~~~js
const added = await ctx.market.addSource({
  name: 'Revive 源',
  url: 'https://example.com/plugins/'
});
const sourceId = added.source.id; // 使用宿主返回的 id，不要使用输入 id
await ctx.market.removeSource(sourceId);
await ctx.market.listOwnSources();
~~~

宿主限制：HTTPS-only、不能包含凭据、每插件最多 8 个、不能覆盖已有源（同 URL 已存在会失败）；插件禁用/卸载时自动清理；源条目带 `ownerSlug`。完整规则见 [spec-v2.md](./spec-v2.md) §5.2。

## `ctx.pages`

页面状态、安全内容区与返回/挂载接口（v2 专属，无需权限）。稳定性：黑胶页 + 主页面、`region`/`watchRegion`、`mount` 与黑胶页 `back()` 为 **Stable**；回退页（`source:'page'`）与回退页 `back()` 为 **Experimental**。详见 [stability.md](./stability.md) §8–§9。

~~~js
const page = ctx.pages.current();
// { kind:'player'|'main'|'other',
//   player:{open,state,source,pageId,fullscreen,headerHidden,footerHidden,displayType},
//   main:{id}, route:{pathname,search,hash} }

const off = ctx.pages.onChange((next) => { ... });
const rect = ctx.pages.region('content');
const offRect = ctx.pages.watchRegion('content', (r) => { ... });
const offMount = ctx.pages.mount(node, { area: 'content', layer: 'content' });
const result = await ctx.pages.back();
// { ok:true, method:'native-button'|'native-button-after-wake'|'escape' }
// 或 { ok:false, error, method:'none'|'failed'|'unsupported'|'error' }
~~~

- **黑胶页**：状态来自 store `page:vinylPage`（`opening/opened/closing/closed`）；`open` 在 `opening/opened/closing` 为 true，`source:'vinyl'`，`state` 为原始状态（`closing` 仍视为播放页显示中，便于插件保留接管层并保持 region 稳定）；`pageId` 为 null。
- **旧式/FM/语音回退页（Experimental）**：当黑胶页 `closed` 且可见的 `#page_pc_songplay` / `#page_pc_voiceplay` / `#page_pc_userfm_songplay` 存在时，`open:true`、`source:'page'`、`pageId` 为对应容器 id，`state` 归一化为 `'opened'`。这些页面没有 `.page-header/.page-footer`。
- **主页面**取当前可见的 `#page_pc_*` 容器；`page:*` store 是缓存，`router` 在 SPA 下不变化，不要依赖它们判断页面。
- `fullscreen` 仅黑胶页取自 `isVinylFullscreen`；`displayType` 仅黑胶页有值；`headerHidden` 仅黑胶页来自 `externalBarHidden`（回退页为 false）；`footerHidden` 表示当前模式下原生底栏是否不可见（黑胶页看 `.page-footer`，回退页看底部播放栏）。
- **`region('content')`**（仅支持 `'content'`，其它值抛错）：`source:'vinyl'` 且 `open` 时跟随原生播放页布局：
  - `opening` / `closing`：按原生 `.page-header` 下沿到 `.page-footer` 上沿的真实位置返回，并在过渡期间以约 16ms 节奏刷新，插件可贴合原生滑入/滑出动画（原生打开 `translateY(752px→0)` 约 450ms，关闭 `0→752px` 约 450ms）；
  - `opened`：返回原生 `.page-header` 下沿到 `.page-footer` 上沿；页头/页脚隐藏时自动扩展；
  - `source:'page'`、`closed` 及普通页面使用主页面模式（避让 `#page_pc_main_tab`、`#page_pc_main_nav` 与底部播放栏）。
- **`watchRegion('content', fn)`** 首次订阅立即回调一次，之后在矩形变化或页面切换时更新；不必自己监听 resize。`opening`/`closing` 期间框架约每 16ms 刷新一次 region 以跟随原生动画，`opened` 后稳定；`closed` 回到主页面模式。`onChange` 仅在快照变化时回调；常规状态约 100ms 轮询、过渡期约 16ms。
- **`mount(node, { slot: 'player-content' })`**：原生播放页内容插槽（**Stable 1.0 契约**），只做生命周期内的最小便利——把节点插入 `#vinyl-page-container`（位于原生页头/页脚之前）、隐藏/隔离原生播放页内容（`#page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay`），节点随原生容器一起展开/收起（原生 `translateY` 动画）；卸载时移除节点并恢复原生内容。仅黑胶页容器可用；回退页会抛错，可回退到 `takeover` + `region`。需要 DOM 元素，否则抛错；返回卸载函数，插件卸载时框架也会自动清理。
  - **框架不代管布局与原生 chrome**：节点不会被写入几何/inset/z-index，也不会修改原生页头、页脚、底栏或 wrapper 的样式。需要整页背景时，插件自己用 CSS/DOM 让节点铺满容器；需要隐藏底栏、透明化 chrome、关闭 `backdrop-filter`、计算安全区 padding 时，插件直接读取原生节点并注入自己的 CSS/类/根类（`player-takeover` 示例即如此实现）。
  - **0.14 旧插槽不兼容**：0.14 的 `fullBleed` / `hideFooter` 选项已移除，传入会被忽略，不提供旧的整页/chrome 代管；0.14 时期的 `player-takeover 1.0.0` 需替换为按 1.0 最小插槽实现的版本。
  - 覆盖矩阵（黑胶/FM/语音/一起听/3.1.41 等）见 [stability.md](./stability.md) §9；不要把未覆盖页面当作承诺。
- **`mount(node, { area, layer, isolate })`**：把元素挂到受控层并自动应用 `region('content')` 几何；`area` 只支持 `'content'`；`layer` 为 `'content'`（默认）或 `'takeover'`；`isolate` 仅对 `takeover` 生效：`true`（默认）隔离底层原生内容，`'player'` 只隐藏原生播放页内容（`#vinyl-page-container #page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay`）并保留原生页头/页脚与主页面（适合跟随原生动画的播放页接管），`false` 不隔离。随 region 变化自动更新，返回卸载函数（卸载时恢复原 inline style）；插件卸载时框架也会自动清理。`watchRegion` 已足够时可不使用。
- **`back()`**：仅在播放页打开时有效；并发调用返回同一进行中的 Promise。返回 `{ ok, method?, error? }`：
  - 黑胶页（Stable）：成功 `{ ok:true, method:'native-button' | 'native-button-after-wake' | 'escape' }`（`source:'vinyl'` 走框架原生关闭适配：页头被鼠标空闲隐藏时先模拟 mousemove 再重试，最后 Esc 兜底）；失败 `{ ok:false, error:'未能关闭播放页', method:'failed' }` 或异常 `method:'error'`；
  - 回退页（Experimental）：`source:'page'` 没有统一关闭命令，只尝试 Esc 并观察页面是否消失；成功 `{ ok:true, method:'escape' }`，失败 `{ ok:false, error:'当前播放页不支持由框架返回，请使用原生返回/导航', method:'unsupported' }`；
  - 播放页未打开：`{ ok:false, error:'播放页未打开', method:'none' }`。
  - 只承诺 `ok` 与 `error` 语义；`method` 是诊断/提示用途，可能随客户端适配变化（见 stability.md）。成功时原生页面可能已先开始关闭/隐藏；成功提示可能不可见，需要反馈时请结合 `onChange` 的 `closing/closed` 处理。
- `onChange` / `watchRegion` 返回取消函数；插件卸载/禁用时框架也会自动清理。回退页检测与回退 `back()` 为 Experimental，依赖客户端 DOM 结构且覆盖有限，使用时应提供原生返回兜底。

## `ctx.theme`

主题槽位插件的受控样式注册（**Stable**，v2 专属，无需权限）。

~~~js
const style = ctx.theme.registerStyle(css, { id: 'main' });
style.update(nextCss);   // 热更新
style.remove();          // 手动移除
ctx.theme.isActive();    // 当前是否仍是 theme owner
ctx.theme.owner();       // 当前 theme owner slug 或 null
const off = ctx.theme.onOwnerChange(({ owner, active }) => { ... });
~~~

- 仅当 manifest 的 `slots` 含 `theme`（含 combo；`type: "theme"` 且未写 `slots` 时按兼容映射归一化为 `["theme"]`）时提供；其它插件 `ctx.theme` 为 `undefined`；
- `registerStyle(css, { id })`：`id` 默认 `main`，首字符须为小写字母/数字，只能使用小写字母、数字、点、下划线、横杠，长度 1–32（非法 id 或非字符串会抛错）；自动创建 `<style data-extrancm-theme-style="<slug>" data-extrancm-theme-style-id="<id>">` 并挂到 `head`；重复注册同 `id` 会替换旧节点；
- 返回 `{ id, update(css), remove() }`；`update` 返回同一 handle；`remove()` 后再次调用同一 handle 的 `update(css)` 会按原 id 重新挂载（也可重新 `registerStyle`）；
- 插件卸载/禁用时框架自动移除全部样式，开发热重载会清理同 slug 的遗留节点；
- 主题槽位互斥与启用状态由 host/管理器维护；运行时槽位守卫会先卸载旧 theme 再加载新 theme；加载即成为 owner；`isActive()` 在插件仍加载且为当前 owner 时为 true；`owner()` 返回当前 owner slug 或 null；`onOwnerChange` 回调 `{ owner, active }` 并返回取消函数，卸载时自动清理；
- 主题背景可配合 `ctx.layers.mount('underlay', node)` 使用（见下）；
- `ctx.theme` 只覆盖页面 DOM/CSS：原生窗口/原生右键菜单（`winhelper.popupMenu`）不在页面 CSS 作用域，无法通过主题样式修改；v2 另有 payload 级 `ctx.menu`（见下）可加减项/改图标/图标色，但不能改原生菜单背景等 CSS（见 [v2-gaps.md](./v2-gaps.md) 第 17 项）；不是 CSS 沙箱；
- 推荐用法：默认提供与原生控件协调的浅色/中性主题，`isActive`/`onOwnerChange` 管理根类与样式生命周期。

## `ctx.menu`（原生右键菜单 payload 改写，v2 专属 Experimental）

`winhelper.popupMenu` 的受控 payload 钩子：**不渲染 HTML**，只改菜单数据后仍交给客户端原生菜单（OO 则交给 OO 菜单 surface）显示，因此 **不会改变菜单背景、圆角、字体**；可新增/隐藏/改文案/改图标/改图标颜色/禁用/改 hotkey 标签。v2 任意插件可用，无需权限；v1 无 `ctx.menu`。

```js
const off = ctx.menu.onOpen((menu) => {
  if (menu.kind !== 'song') return;
  menu.hide('download');
  menu.update('favorite', { text: '喜欢', iconColor: '#e11d48' });
  menu.addAfter('favorite', {
    id: 'copy-name', text: '复制歌名', icon: '...', iconColor: '#e11d48',
    onClick(info) { console.log(info.menuId); }
  });
});

ctx.menu.setIconColor('#e11d48'); // 所有非分隔项图标着色（等价于遍历 onOpen）
```

- `onOpen(fn)`：注册菜单改写函数，返回取消函数；每次 `winhelper.popupMenu` 触发时按注册顺序调用。没有处理器时原样调用原 `channel.call`；处理器抛错会被记录并继续使用原菜单。
- `setIconColor(color)`：注册对所有非分隔线项的 `iconColor` 着色；`null` 清除颜色。返回取消函数。
- `menu.appMode`：客户端 appMode 数值（0 main / 1 mini / 2 taskBar / 3 desktopLyrics）；`menu.appModeName` 为其人话形式；`menu.kind` 为按 menu_id 推断的 best-effort 类型（`song` / `playlist` / `tray` / `other`）。
- `menu.items` 是规范化的可修改菜单树；字段：`id`（来自 menu_id，可能为 null）、`text`、`enabled`、`separator`、`icon`（image_path）、`iconColor`（**CSS 颜色**；与客户端 `#AABBGGRR` 自动互转，支持 #rgb/#rrggbb/#rrggbbaa/rgb()/rgba()）、`hotkey`、`children`、`hidden`。可直接改这些字段（例如给所有 `icon` 项遍历写 `iconColor`）。
- 方法：`find(id)` / `has(id)`；`hide(id)`；`update(id, { text, enabled, icon, iconColor, hotkey, hidden })`；`addAfter(anchorId, item)` / `addBefore` / `append` / `prepend`（返回新 item 或 null）；`setIconColor(color)` 设置本菜单所有非分隔项的颜色。hide 后序列化会移除并折叠相邻/首尾分隔线。
- 新增项：`id`（可选）、`text`、`icon`、`iconColor`、`enabled`、`hotkey`、`children`，以及 `onClick(info)`；`info` 为 `{ menuId, actionId, appMode }`（appMode 与 menu.appMode 相同；实测歌曲=0、托盘=2）。未设 `menuId` 的 onClick 项序列化 id 为 `extrancm.<slug>.<id>`。`menuId` 可直接指定已有 menu_id（例如复用原生动作）。
- **onClick 实现**：用 `winhelper.onmenuclick` 的 `pc-new` 监听 namespace 追加监听（客户端自己的菜单订阅在 `websdk`；互不覆盖，内置菜单项行为不变）。仅在存在 onClick 项时注册。菜单项点击仍由客户端原生菜单负责；点击原菜单项仍执行原动作。
- **边界**：只处理 `winhelper.popupMenu`；`push_*` 开头菜单跳过；`winhelper.updateMenu` 不处理。不支持修改原生菜单背景/圆角/字体/复选框（那需要自绘替换，不在本 API 范围）；`kind` 只是推断，不要作为稳定分类。
- **与 v1 菜单主题的先后**：runtime 模块加载时就安装 channel.call 的透传 wrapper（早于 v1 插件包装），所以 v1 主题的 wrapper 在外、`ctx.menu` 的改写在内。实测 `material-u-theme-ncmv3` 1.0.8 下两者同时生效：theme 先改 `image_color`，`ctx.menu` 的 `iconColor`/加项/隐藏/文案随后应用；1.1.33 起此顺序有回归测试。自绘菜单的 `md3e-glass-theme` 1.0.12 会在外层拦截 `winhelper.popupMenu` 且不调用原调用，因此 `ctx.menu.onOpen` 不被调用、菜单由 md3e 接管（不双开；不会与 ctx.menu 叠加）。
- **OO 0.22.4 的 `iconColor`**：OO `MenuPanel` 用 `--menu-fg` 给图标着色、不消费 `image_color`，所以 OO 菜单里 `iconColor`/`setIconColor` 无可视效果；`icon`（image_path）、`text`、`enabled`、隐藏、新增与 `onClick` 有效。官方客户端 3.1.44 的 `image_color`（`#AABBGGRR`）生效。
- 实测 `appMode`：歌曲菜单 0、托盘/任务栏菜单 2（`kind: "tray"`，来自 `exitApp` 等 menu_id 的推断）；`onClick(info).appMode` 等于被点菜单的 appMode（不是 hotkey）。
- 卸载/禁用自动移除该插件 onOpen 处理器与 onClick 回调；无处理器后 wrapper 原样透传原参数。改写在副本上序列化，不原地改原 payload。
- 依赖客户端内部 menuclick 监听 namespace；属 Experimental，客户端升级后可能需要适配。完整可安装示例见 [examples/menu-custom](examples/menu-custom/README.md)。


## `ctx.layers`

受控 UI 层级，**推荐约定**（避免插件用 `z-index: 2147483647` 互相覆盖；不是强制限制，也不是沙箱）。

~~~js
const el = document.createElement('div');
el.textContent = 'HUD';
const off = ctx.layers.mount('overlay', el);
// off() 或卸载时自动移除
~~~

层级：

| 名称 | z-index | 用途 |
|---|---:|---|
| `underlay` | -1 | 真背景层：位于客户端内容之下、body 背景之上；挂载节点强制 `pointer-events:none` |
| `content` | 1000 | 主内容 |
| `takeover` | 1500 | 播放页/主内容整页接管（高于原生黑胶页 1000） |
| `floating` | 10000 | 浮动控件 |
| `overlay` | 20000 | 悬浮面板 |
| `modal` | 30000 | 对话框 |
| `toast` | 40000 | 通知 |

`ctx.layers.z(name)` 返回对应数值；未知层级抛错。`mount(name, node)` 需要 DOM 元素，未知层级抛错，返回取消函数；卸载/禁用时自动清理。每个层级是独立 stacking context，挂载到层根内的元素不会越过本层。层根固定为 `position: fixed; inset: 0` 并挂在 `body` 末尾；层根默认 `pointer-events:none`，挂载节点设为 `auto`（`underlay` 例外，强制 `none`）。

- `underlay` 使用负 z-index，是真正的页面背景层：可显示在透明主内容后面、body 背景之上；注意客户端卡片/底栏等自身不透明背景仍会盖住它。
- `takeover` 专用于整页接管（播放页/主内容），z-index 1500 高于原生黑胶页 1000；不要再依赖 `content` 与原生页同为 1000 时的 DOM 顺序。
- **takeover 挂载即激活**：首次挂载时框架会把被覆盖的原生页面内容设为 `visibility:hidden!important`、`aria-hidden=true`、`inert`，保留原生顶栏/底栏；卸载时恢复原状。不要在页面隐藏期间保持 takeover 挂载，否则会隐藏底层页面。
- `content` 与原生黑胶页同为 1000，仅用于普通内容；播放页接管请用 `takeover`。
- **约定性质**：框架不禁止插件直接操作 `body` / 自写 z-index，也无法阻止绕过；异常插件仍可破坏层级。v1 插件不受此约定约束。

## `ctx.library` / `ctx.libraries`

仅 v2 提供（**Stable**）。

### `ctx.library.export(api)`

只有 `type: "library"` 插件可用（其它插件无 `ctx.library`）。导出库 API，每个库只能调用一次（重复导出抛错），返回 true。

### `ctx.libraries.require(slug, options?)`

~~~js
const lib = await ctx.libraries.require('shared-library', { apiVersion: '1' });
~~~

- 依赖方必须在 `requirements` 中声明 `slug`，否则拒绝；
- 目标必须是已加载的 `type: "library"` 插件；
- 等待库完成导出，超时 10 秒；
- 可以要求 `apiVersion`（与库 manifest 的 `library.apiVersion` 严格按字符串比较）；
- 返回库导出的对象；库卸载时拒绝等待中的调用。

### `ctx.libraries.get(slug)`

同步读取已导出的库：

- 依赖未在 `requirements` 声明，或库未加载时**抛错**；
- 库已加载但尚未导出时返回 `undefined`。

> 库导出只在当前页面生命周期内有效；页面重载后重新注册。库 manifest 必须声明 `library.apiVersion` 与入口（`injects.Main` 或 `entry.main`）。完整规则见 [spec-v2.md](./spec-v2.md) §5.6。

## `ctx.events`

语义播放事件（**Stable**，仅 v2）。共享 runtime 负责采样，插件不需要自己轮询。

~~~js
const off = ctx.events.on('song-changed', (song) => {
  ctx.logger.info('now playing', song && song.data && song.data.name);
});

ctx.events.on('playback-state', (s) => {
  // s.state: playing / paused / stopped / ended / unknown
  // s.playingState: 2=playing, 1=paused, 0=stopped, -1=ended
});

const onceOff = ctx.events.once('progress', (p) => {
  // p.position / p.duration / p.ratio / p.playId
});
~~~

- 仅支持 `song-changed` / `playback-state` / `progress`；未知事件类型或非函数 handler 会**抛错**；
- `on` 与 `once` 返回 unsubscribe 函数；`once` 在调用 handler 前自动退订；
- `ctx.dispose` / `onUnload` / 插件禁用时自动退订（框架同时追踪订阅）；
- handler 同步调用，异常会被捕获并记录，不影响其他插件；
- 事件来自共享快照/原生订阅，不是逐帧精确事件：
  - `song-changed`：来自快照轮询（约 0.5s 粒度），payload 与 `ctx.ncm.getPlayingSong()` 形状一致（无歌曲为 null）；
  - `playback-state`：优先由原生 `playstate` 即时同步，回退约 0.5s；payload `{ state, playingState }`；
  - `progress`：播放中由原生 `playprogress` 驱动并约 **250ms 节流**；原生事件不可用时回退 `getPlayedTime` 轮询约 **1Hz**；seek 会立即发出校准后的进度；不会按 60fps 派发；payload `{ position, duration, ratio, playId }`（单位秒）；
- 首次进入/加载时事件不重放历史；初始状态请读 `ctx.ncm` 快照；
- 事件是只读语义，不新增权限。

~~~text
[song-changed] → [playback-state] → 播放过程中周期性 [progress]（约 250ms 原生 / 约 1Hz 回退）
~~~

## `ctx.ncm` 播放控制

`ctx.ncm` 是 v1 兼容桥的一部分，也是 `betterncm.ncm` 的原始对象别名（不经过 v2 守卫）。以下播放方法属于 **Stable 1.0 契约**；旧 v1 方法（`dispatch` / `call` / 探测 / `lyrics.*` 等）为 **高风险 / 不承诺**，见 [stability.md](./stability.md) §10–§11。

**返回语义：读取方法全部同步；控制方法返回 boolean（客户端 dispatch 是否被接受），`seek` 非法参数才返回 `Promise.resolve(false)`；调用方仍建议兼容 thenable，避免未来改为异步时破坏。**

| 方法 | 说明 |
|---|---|
| `getPlayingSong()` | 当前歌曲，形状同 `song-changed`；无歌曲为 `null` |

> 3.1.44 播客/语音（`resourceType:"voice"`）的 `curTrack` 为 null。`getPlayingSong()` 仍返回统一 shape：`data.id/name/duration` 取自 `curVoice`，`data.picUrl` 从 `curVoice.coverUrl` / `resourceCoverUrl` 回填，`data.album.name` 取 `curVoice.audio.name`，`artists` 在 `resourceArtists` 为空时使用 `curVoice.creator.nickname`。

| `getPlayingProgress()` | `{ playId, current, position, duration, ratio, updatedAt }`；`current`/`position` 同为秒；`duration` 秒；无歌曲为 `null` |
| `getPlaybackState()` | `{ state, playingState, volume, playId }`，用于初次进入页面时读取状态 |
| `play()` / `pause()` / `togglePlay()` | 播放控制 |
| `next()` / `prev()` | 切歌 |
| `seek(seconds)` | 按秒跳转，自动钳制到 `[0, duration]`；合法参数同步返回 dispatch 结果；非有限参数返回 `Promise.resolve(false)`；暂停且无 `playId` 时可能无效 |
| `dispatch(type, payload)` | 底层逃生口（高风险，不保证跨版本语义）；store 未找到或失败返回 false |

**seek 与进度同步说明**：`seek` 通过客户端 action `playing/setPlayingPosition` 实现。原生 `audioplayer.seek` 生效后，`getPlayedTime` 仍返回旧时间轴；框架记录 offset 校正 `getPlayingProgress()` 与 `progress` 事件。0.14 起优先在 webpack 模块缓存中查找 `AudioPlayer` 并订阅 `subscribePlayStatus` 的 `seek` / `playprogress` / `playstate`（找不到时回退旧 `legacyNativeCmder` 的 `Seek` / `PlayProgress` 事件桥）：原生进度条拖动/点击（`seek` 事件）与 `ctx.ncm.seek` 都会按目标秒数校准 offset；播放中约每 250ms 用原生 `playprogress` 对齐真实位置并发出 `progress`（恢复播放后继续对齐）；`playstate` 即时同步暂停/播放状态；若原始时间轴尚未采样或原生事件 `playId` 先于 store 快照切换，会记录 pending target，待回读/快照追上后校准。3.1.44 已验证；一起听/语音页与 3.1.41 未覆盖。

**旧 v1 方法（高风险 / 不承诺）**：`findApiFunction` / `searchApiFunction`（约 40ms / 2500 次扫描预算）、`findNativeFunction`、`searchForData`（恒 null）、`openUrl`、`getPlaying`、`getNCM*Version`、`lyrics.*`、`call` 等；完整边界见 [stability.md](./stability.md) §11。`ncm.dispatch` / `call` / 探测方法在 v2 守卫下首次调用会输出 `[v2-compat]` 提醒。

## `ctx.hasPermission(name)`

返回 `Promise<boolean>`；v2 检查 manifest 声明，v1 恒为 true。用于分支/降级判断，不是安全边界。

## v1 兼容全局与 v2 守卫

v2 是 v1 的扩展：安全/通用的 v1 能力仍可直接使用；但 v2 插件通过词法作用域拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` / `require('betterncm')` 经过兼容桥守卫，**不能只改 manifest_version 就继承高风险 v1 能力**（v1 插件不走守卫，行为不变）。完整规则见 [v2-compat-guard.md](./v2-compat-guard.md)；守卫策略为 **Stable 契约**，但**不是沙箱**。

- **放行**：`betterncm.ncm`（播放/歌词/控制）、`services`、`utils`、`app` 信息/只读方法（含 `getBetterNCMVersion`、`setRoundedCorner` 占位）、`dom`、`h`/`f`（React 就绪后）、`require('betterncm')`；
- **拦截**（抛 `EXTRANCM_V2_COMPAT_BLOCKED`，带 `code` 与 `capability`）：`app.exec`、`app.openFileDialog`、`fs.*`、`host.*`、`plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`；替换为 `ctx.process.spawn`、`ctx.fs`/`pickFile`/`ctx.assets.url`、`ctx.http.fetch`/`ctx.secrets`/`ctx.host.overlay`、`ctx.library`；
- **提醒**（首次调用向插件开发者控制台输出 `[v2-compat]`，不进用户界面）：`app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot`、`ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData`、`betterncm_native.app.restart/reloadIgnoreCache`；
- `require` 只支持 `'betterncm'`，其他名称抛错；`require('betterncm')` 返回同一个守卫桥。

`ctx.ncm` / `ctx.services` 与 `betterncm.ncm` / `betterncm.services` 仍是同一原始对象（不经过守卫）；`ctx.http.fetch` 是 `betterncm.host.net.fetch` 的 v2 托管封装（带 slug/权限检查），重复的 `ctx.host.netFetch` 已移除。

**边界**：守卫只覆盖 v2 词法参数，直接访问 `window.betterncm`、`window.betterncm_native`、`window.betterncmFetch`、`window.__EXTRANCM_CONFIG__`、DOM、`legacyNativeCmder`、`channel.call` 等仍可绕过；这不是安全沙箱，安全最终依赖只安装可信插件与来源/静态审查。行为与限制以 [api-coverage.md](./api-coverage.md) 与 [permissions.md](./permissions.md) 为准。

## 错误与降级

- host 权限拒绝 / 请求失败：Promise reject（错误信息来自 host）或返回 `{ ok:false, error }`；
- helper 缺失：overlay reject；`ctx.audio.openFFT` resolve `{ available:false, error, close }`；`ctx.fs.pickFile` reject；
- 占用/并发限制：旧文本 overlay 被其它 owner 持有时，无 id 文本方法 reject（含占用方 slug）；page 窗口超过每 owner 4 个或全局 8 个时 `showPage` reject；FFT 采集源冲突 resolve `{ available:false, error, activeSource, close }`（FFT 无单实例占用错误）；
- 网络失败：`ctx.http.fetch` 抛错（reject）；非 2xx 响应 resolve 为 `ok:false`；
- 插件应捕获错误、记录 logger，并清理已创建资源；直接使用 `betterncm.*` / DOM 时同样要自行清理监听器、定时器与样式。

## 清理检查表

~~~text
[ ] DOM 节点已移除
[ ] 事件监听已 remove
[ ] 定时器已 clear
[ ] observer 已 disconnect
[ ] EventSource / FFT stream 已 close
[ ] 进行中的 fetch 已 abort
[ ] 插件创建的全局变量已删除
[ ] onUnload / onUninstall 中只依赖同步清理，不等待 Promise（用户卸载路径会 await onUninstall，2s 总超时）
~~~
