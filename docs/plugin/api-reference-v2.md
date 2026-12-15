# ExtraNCM v2 API Reference

> 适用：`manifest_version: 2` 插件。v1 BetterNCM 兼容 API 见 [api-coverage.md](./api-coverage.md)。
> 开发入门见 [plugin-dev-guide.md](./development-guide.md)；类型声明见 `types/extrancm-plugin.d.ts`。

## 约定

- 除同步属性外，`ctx` API 均返回 `Promise`；
- v2 未在 manifest 声明的能力会在 host 侧被拒绝；
- 权限不是安全沙箱，插件仍是可信本地代码；
- 插件数据根目录是 `plugin-data/<slug>/`；
- 客户端安装目录始终只读。

## 生命周期

### `plugin.onLoad(fn)`

插件主初始化。回调参数为 `ctx`，可以返回 Promise。

~~~js
plugin.onLoad(async function (ctx) {
  ctx.logger.info('loaded on', ctx.target);
});
~~~

### `plugin.onAllPluginsLoaded(fn)`

所有插件加载完成后调用。

### `plugin.onConfigChange(fn)`

管理器保存配置后调用，参数 `(ctx, nextConfig)`。

~~~js
plugin.onConfigChange(function (ctx, next) {
  apply(next.enabled);
});
~~~

### `plugin.onUninstall(fn)`

卸载前调用，用于删除插件创建的外部自定义数据；`plugin-data/<slug>/` 由宿主清理，不需要插件重复删。

### `plugin.onUnload(fn)` / `ctx.dispose(fn)`

禁用、更新、卸载时执行。必须清理：

- DOM 节点；
- `addEventListener`；
- `setInterval` / `setTimeout`；
- `MutationObserver` / `ResizeObserver`；
- fetch / EventSource / FFT stream；
- ShadowRoot、iframe、Web Audio 节点。

## `ctx` 身份

| 成员 | 类型 | 说明 |
|---|---|---|
| `ctx.slug` | string | 插件 slug |
| `ctx.apiVersion` | number | v2 为 2 |
| `ctx.ctx` | ctx | 兼容自引用 |
| `ctx.manifest` | object | 规范化 manifest 摘要 |
| `ctx.target` | string | `main` / `subApp` / 页面路径 |
| `ctx.pluginPath` | string | 插件目录或包路径 |
| `ctx.path` | string | 插件文件路径 |
| `ctx.mainPlugin` | EventTarget | v1 兼容主插件对象 |

## `ctx.logger`

~~~js
ctx.logger.debug('...');
ctx.logger.info('...');
ctx.logger.warn('...');
ctx.logger.error('...');
~~~

输出会自动加上 `[slug]` 前缀。

## `ctx.storage`

插件命名空间的键值存储，适合小配置/状态，不用于大文件。

| 方法 | 返回 | 说明 |
|---|---|---|
| `get(key, defaultValue)` | any | 读取 |
| `set(key, value)` | boolean | 写入 |
| `remove(key)` | boolean | 删除 |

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
| 用户可见设置 | `config.schema` + `ctx.config` / `ctx.saveConfig` |
| 较大文件、缓存、导出 | `ctx.fs`（声明 `files` 权限） |
| API key / token / 密钥 | `ctx.secrets`（声明 `secrets` 权限） |
| 页面内临时状态 | 普通 JS 变量 / 内存状态 |

如果确实要读写客户端 `localStorage`（仅限兼容/诊断），必须使用带插件 slug 前缀的独立 key，并在 `plugin.onUninstall` 中自行清理；不要把客户端内部 key 当作公共 API。

## 配置

### `ctx.config`

当前配置快照，只读使用。

### `ctx.getConfig(key, defaultValue)`

读取单项配置。

### `ctx.setConfig(key, value)`

写入单项配置（同步本地 + host 持久化）。

### `ctx.saveConfig(next)`

保存完整配置对象。

配置 schema 写法见 [plugin-spec-v2.md](./spec-v2.md) / 管理器中自动生成表单。

## `ctx.assets`

### `ctx.assets.url(file)`

返回插件包内只读资源的 URL。

~~~js
const logo = ctx.assets.url('logo.png');
img.src = logo;
~~~

不要拼接客户端安装目录路径。

## `ctx.fs`

需要权限：`files`。作用域固定在 `plugin-data/<slug>/`。

| 方法 | 返回 | 说明 |
|---|---|---|
| `readDir(path)` | string[] | 列目录 |
| `readFileText(path)` | string | 读文本 |
| `writeFileText(path, text)` | unknown | 写文本 |
| `readFile(path)` | Blob | 读二进制 |
| `writeFile(path, blob)` | unknown | 写二进制；流式上传，不经过 base64 |
| `exists(path)` | boolean | 是否存在 |
| `mkdir(path)` | unknown | 创建目录 |
| `remove(path)` | unknown | 删除 |
| `unzip(zip, dest)` | unknown | 解压 |
| `rename(path, dest)` | unknown | 重命名/原子替换（同 slug 数据目录内） |

路径使用相对路径；`..` 越界会被拒绝。

### `ctx.fs.pickFile`（0.11 已实现）

框架弹出系统文件选择框，由用户选择单个文件，宿主复制到 `plugin-data/<slug>/imports/`，插件只拿到相对路径。

~~~js
const picked = await ctx.fs.pickFile({
  accept: 'image/*',
  maxBytes: 20 * 1024 * 1024
});
// { path: 'imports/20261214-xxxx-bg.jpg', name: 'bg.jpg', size: 1834201 }
const blob = await ctx.fs.readFile(picked.path);
~~~

`accept` 必填，不传直接报错；不提供隐式“所有文件”默认值。
需要任意文件的插件必须显式传 `accept: ['*/*']`，由管理器/宿主显示明确提示。

安全约束：

- 插件不能传源路径，只能由用户选择；
- 复制后固定落在当前 slug 的 `imports/`，文件名清洗并生成随机前缀，不覆盖已有文件；
- 有大小上限；同一时间只允许一个选择框；
- 不提供目录选择、目录遍历或通用 `mountFile/mountDir`；
- 调用失败应抛错，不能静默降级为任意路径访问。
- 返回的 `path` 是相对 `plugin-data/<slug>/` 的路径，用 `ctx.fs.readFile()` 读取副本。
- 未传 `maxBytes` 时默认 64MB，宿主硬上限 256MB。

## `ctx.http`

需要权限：`net.fetch`。

### `ctx.http.fetch(url, options)`

走 host 的 HTTPS 公网代理，不允许访问私网/本机/凭据 URL。

| option | 说明 |
|---|---|
| `method` | GET/POST/PUT/PATCH/DELETE |
| `headers` | 仅允许白名单 header（content-type、authorization、accept、user-agent、x-api-key） |
| `body` | string 或可 JSON 序列化对象 |
| `responseType` | `text` / `json` / `base64` |
| `timeoutMs` | 单次请求超时，最大 60s |
| `maxBytes` | 响应大小上限，最大 64MB |

返回 host 代理结果对象（`ok` / `status` / `text` / `json` / `bodyBase64` / `size`）。

~~~js
const res = await ctx.http.fetch('https://api.example.com/data', { responseType: 'json' });
if (res.ok) console.log(res.json);
~~~

## `ctx.secrets`

需要权限：`secrets`。

| 方法 | 返回 | 说明 |
|---|---|---|
| `get(name)` | string \| null | 读取密钥 |
| `set(name, value)` | boolean | 写入 |
| `remove(name)` | boolean | 删除 |

密钥存储在 host 的 secrets 存储中，不写入 localStorage。

## `ctx.process`

需要权限：`process.spawn`。当前只支持运行 manifest 中声明过的包内二进制。

### `spawn(options)`

```js
const proc = await ctx.process.spawn({
  binary: 'helper',
  args: ['--config', '.\config.json']
});
proc.pid;
```

- `binary` 是 `manifest.binaries[].id`；
- 只能启动声明过的文件；
- host 会校验 sha256、平台和包内路径；
- **不走 shell**；
- 工作目录固定为 `plugin-data/<slug>/`；
- 当前不提供 stdout/stderr 回调；
- 插件禁用/卸载时 host 会结束该插件启动的进程树。

### `kill(pid)`

```js
await ctx.process.kill(proc.pid);
```

只能结束当前插件自己启动的进程。

> `ctx.process.exec`（任意系统命令）尚未实现；`exec` 权限目前只做 manifest/安装确认。

## `ctx.host.overlay`

需要权限：`helper.overlay`。依赖可选伴生 helper；缺失时调用会失败，插件应降级。

- helper 悬浮窗是**全局单实例**：第一个使用 `overlay.*` 的 v2 插件成为 owner；其它插件调用会报 `helper.overlay 正被插件 <slug> 占用`；owner 调用 `close()` 或插件卸载/禁用/页面重载后释放并关闭悬浮窗；
- 被识别的插件（能力票据/带 slug）只能调用 `overlay.*`；`helper.overlay` 不再能顺带调用 `app.captureScreen`、`app.openFileDialog`、`app.openFolder`、`hotkey.register` 等方法（这些只由 host 内部或 v1 原始通道使用）；
- owner 信息与 helper capabilities 可在 `/api/helper/status` 查看；完整能力/限制见 [helper.md](../framework/helper.md)。

| 方法 | 说明 |
|---|---|
| `showText(text, options)` | 创建/显示桌面悬浮窗 |
| `update(text, options)` | 更新文本/位置 |
| `hide()` | 隐藏 |
| `close()` | 关闭 |

options 通常包括 `x`、`y`、`width`、`height`、`fontSize`、`opacity`。

## `ctx.audio`

需要权限：`audio.fft`。依赖可选 helper；没有 helper 时返回 `available: false`。

- FFT 是**全局单实例**：第一个 `start` 的 v2 插件成为 owner；其它插件 `openFFT` 会得到 `{ available:false, busy:true, error:'audio.fft 正被插件 <slug> 占用…' }`；只有 owner 能接收 SSE 数据；
- `stream.close()` 或插件卸载/禁用/页面重载后自动停止采集并释放；owner 状态见 `/api/helper/status` 的 `owners.audioFft`；
- 当前仅支持系统输出 WASAPI loopback、32-bit float、单路；`source` 参数预留未使用；详见 [helper.md](../framework/helper.md)。

### `ctx.audio.openFFT(options)`

| option | 默认 | 说明 |
|---|---|---|
| `bins` | 64 | 8–256 |
| `fps` | 20 | 1–30 |
| `source` | `netease` | 预留 |
| `onData(bins, meta)` | - | Float 数组 + 时间戳 |

返回：

~~~js
const stream = await ctx.audio.openFFT({
  bins: 64,
  fps: 30,
  onData: function (bins, meta) {
    // bins: number[] 0..1
    // meta: { at, sentAt, receivedAt, streamId }
  }
});

if (stream.available) {
  // ...
  await stream.close();
}
~~~

`close()` 应放在 dispose 中。

## `ctx.market`

需要权限：`market.sources`。

| 方法 | 说明 |
|---|---|
| `addSource({ name, url, id? })` | 添加 HTTPS 插件源 |
| `removeSource(id)` | 删除自己添加的源 |
| `listOwnSources()` | 列出自己添加的源 |

宿主限制：HTTPS-only、每插件最多 8 个、不能覆盖已有源；插件禁用/卸载时自动清理。

## `ctx.pages`

页面状态、安全内容区与返回播放页的正式接口（0.13 新增，v2 专属，无需权限）。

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
// { ok:true, method:'native-button'|'native-button-after-wake'|'escape' } 或 { ok:false, error }
~~~

- **黑胶页**：状态来自 store `page:vinylPage`（`opening/opened/closing/closed`）；`open` 在 `opening/opened/closing` 为 true，`source:'vinyl'`，`state` 为原始状态（`closing` 仍视为播放页显示中，便于插件保留接管层并保持 region 稳定）。
- **旧式/FM/语音播放页**：当黑胶页 `closed` 且可见的 `#page_pc_songplay` / `#page_pc_voiceplay` / `#page_pc_userfm_songplay` 存在时，`open:true`、`source:'page'`、`pageId` 为对应容器 id，`state` 归一化为 `'opened'`。这些页面没有 `.page-header/.page-footer`。
- `footerHidden`：当前模式下原生底栏是否不可见（黑胶页看 `.page-footer`，回退页面看底部播放栏）；`headerHidden` 仍来自 `externalBarHidden`。
- **主页面**取当前可见的 `#page_pc_*` 容器；`page:*` store 是缓存，`router` 在 SPA 下不变化，不要依赖它们判断页面。
- **region('content')**：`source:'vinyl'` 且 `open` 时跟随原生播放页布局：
  - `opening` / `closing`：按原生 `.page-header` 下沿到 `.page-footer` 上沿的真实位置返回，并在过渡期间以约 16ms 节奏刷新，插件可贴合原生滑入/滑出动画（原生打开 `translateY(752px→0)` 约 450ms，关闭 `0→752px` 约 450ms）；
  - `opened`：返回原生 `.page-header` 下沿到 `.page-footer` 上沿；页头/页脚隐藏时自动扩展；
  - `source:'page'`、`closed` 及普通页面使用主页面模式（避让 `#page_pc_main_tab`、`#page_pc_main_nav` 与底部播放栏）。
- **watchRegion** 首次订阅立即回调一次，之后在矩形变化或页面切换时更新；不必自己监听 resize。`opening`/`closing` 期间框架约每 16ms 刷新一次 region 以跟随原生动画，`opened` 后稳定；`closed` 回到主页面模式。
- **mount(node, { slot: 'player-content' })**：原生播放页内容插槽，只做生命周期内的最小便利——把节点插入 `#vinyl-page-container`（位于原生页头/页脚之前）、隐藏/隔离原生播放页内容（`#page_pc_songplay`），节点随原生容器一起展开/收起（原生 `translateY` 动画）；卸载时移除节点并恢复原生内容。仅黑胶页可用；回退页会抛错，可回退到 `takeover` + `region`。
  - **框架不代管布局与原生 chrome**：节点不会被写入几何/inset，也不会修改原生页头、页脚、底栏或 wrapper 的样式。需要整页背景时，插件自己用 CSS/DOM 让节点铺满容器；需要隐藏底栏、透明化 chrome、关闭 `backdrop-filter`、计算安全区 padding 时，插件直接读取原生节点并注入自己的 CSS/类（`player-takeover` 示例即如此实现）。
  - **节点样式完全由插件负责**：框架不写节点几何/尺寸/z-index；未自行定位的节点不会自动铺满或避让 chrome。原生页头/页脚与底栏样式、隐藏底栏、安全区 padding 都由插件自行读取 DOM 并用 CSS/JS 处理（`player-takeover` 示例即如此实现）。
- **mount(node, { area, layer, isolate })**：把元素挂到受控层并自动应用 `region('content')` 几何；`layer` 为 `'content'`（默认）或 `'takeover'`；`isolate` 仅对 `takeover` 生效：`true`（默认）隔离底层原生内容，`'player'` 只隐藏原生播放页内容（`#vinyl-page-container #page_pc_songplay`）并保留原生页头/页脚与主页面（适合跟随原生动画的播放页接管），`false` 不隔离。随 region 变化自动更新，返回卸载函数（卸载时恢复原 inline style）；插件卸载时框架也会自动清理。`watchRegion` 已足够时可不使用。
- **back()**：仅在播放页打开时有效。`source:'vinyl'` 走框架原生关闭适配（页头被鼠标空闲隐藏时先模拟 mousemove 再重试，最后 Esc 兜底）；`source:'page'` 没有统一关闭命令，只尝试 Esc 并观察页面是否消失，失败返回 `{ok:false, method:'unsupported'}`。返回 `ok:true` 表示已观察到页面关闭。
- `onChange` / `watchRegion` 返回取消函数；插件卸载/禁用时框架也会自动清理。
- `back()` 返回时原生页面可能已先开始关闭/隐藏；成功提示可能不可见，需要反馈时请结合 `onChange` 的 `closing/closed` 处理。

## `ctx.theme`

主题槽位插件的受控样式注册（0.13 新增，v2 专属，无需权限）。

~~~js
const style = ctx.theme.registerStyle(css, { id: 'main' });
style.update(nextCss);   // 热更新
style.remove();          // 手动移除
ctx.theme.isActive();    // 当前是否仍是 theme owner
ctx.theme.owner();       // 当前 theme owner slug 或 null
const off = ctx.theme.onOwnerChange(({ owner, active }) => { ... });
~~~

- 仅当 manifest 声明了 `slots: ["theme"]`（含 combo）时提供；其它插件 `ctx.theme` 为 `undefined`；
- `registerStyle(css, { id })` 自动创建 `<style data-extrancm-theme-style="<slug>" data-extrancm-theme-style-id="<id>">` 并挂到 `head`；
- 返回 `{ id, update(css), remove() }`；重复注册同 `id` 会替换旧节点；`remove()` 后再次调用同一 handle 的 `update(css)` 会按原 id 重新挂载（也可重新 `registerStyle`）；
- 插件卸载/禁用时框架自动移除全部样式，开发热重载会清理同 slug 的遗留节点；
- 主题槽位互斥与启用状态由 host/管理器维护；运行时槽位守卫会先卸载旧 theme 再加载新 theme；`isActive()` 在插件仍加载且为当前 owner 时为 true，`onOwnerChange` 返回取消函数；
- 主题插件加载期间即视为生效，卸载时样式自动撤销；
- 主题背景可配合 `ctx.layers.mount('underlay', node)` 使用（见上）；
- `ctx.theme` 只覆盖页面 DOM/CSS：原生窗口/原生右键菜单（`winhelper.popupMenu`）不在页面 CSS 作用域，无法通过主题样式修改（默认浅色主题与原生菜单协调；深色背景限制见 [v2-gaps.md](./v2-gaps.md) 第 17 项）；
- 推荐用法：默认提供与原生控件协调的浅色/中性主题，`isActive/onOwnerChange` 管理根类与样式生命周期。

## `ctx.layers`

受控 UI 层级，避免插件用 `z-index: 2147483647` 互相覆盖。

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

`ctx.layers.z(name)` 返回对应数值。每个层级是独立 stacking context，内部 z-index 不会越过本层。层根固定为 `position: fixed; inset: 0` 并挂在 `body` 末尾。

- `underlay` 使用负 z-index，是真正的页面背景层：可显示在透明主内容后面、body 背景之上；注意客户端卡片/底栏等自身不透明背景仍会盖住它。
- `takeover` 专用于整页接管（播放页/主内容），z-index 1500 高于原生黑胶页 1000；不要再依赖 `content` 与原生页同为 1000 时的 DOM 顺序。
- **takeover 挂载即激活**：首次挂载时框架会把被覆盖的原生页面内容设为 `visibility:hidden!important`、`aria-hidden=true`、`inert`，保留原生顶栏/底栏；卸载时恢复原状。不要在页面隐藏期间保持 takeover 挂载，否则会隐藏底层页面。
- `content` 与原生黑胶页同为 1000，仅用于普通内容；播放页接管请用 `takeover`。

## `ctx.library` / `ctx.libraries`

### `ctx.library.export(api)`

只有 `type: "library"` 插件可用。导出库 API，每个库只能调用一次。

### `ctx.libraries.require(slug, options?)`

~~~js
const lib = await ctx.libraries.require('shared-library', { apiVersion: '1' });
~~~

- 依赖方必须在 `requirements` 中声明 `slug`；
- 等待库完成导出，超时 10 秒；
- 可以要求 `apiVersion`；
- 返回库导出的对象。

### `ctx.libraries.get(slug)`

同步读取已导出的库；未导出返回 `undefined`。

> 库导出只在当前页面生命周期内有效；页面重载后重新注册。

## `ctx.events`

语义播放事件。共享 runtime 轮询器负责采样，插件不需要自己轮询。

~~~js
const off = ctx.events.on('song-changed', (song) => {
  ctx.logger.info('now playing', song && song.data && song.data.name);
});

ctx.events.on('playback-state', (s) => {
  // s.state: playing / paused / stopped / ended / unknown
});

ctx.events.on('progress', (p) => {
  // p.position / p.duration / p.ratio / p.playId
  // 默认约 1 秒一次
});
~~~

- `on` 返回 unsubscribe；
- `ctx.dispose` / `onUnload` / 插件禁用时会自动退订；
- handler 同步调用，异常会被捕获并记录，不影响其他插件；
- 事件来自共享快照轮询，不是逐帧精确事件；
- `progress` 默认约 1Hz，不会按 60fps 派发；
- `song-changed` payload 与 `ctx.ncm.getPlayingSong()` 的形状一致；
- `playback-state` 的数值 `playingState`：`2=playing, 1=paused, 0=stopped, -1=ended`；
- 事件是只读语义，不新增权限。

~~~text
[song-changed] → [playback-state] → 播放过程中周期性 [progress]
~~~

## `ctx.ncm` 播放控制

`ctx.ncm` 是 v1 兼容桥的一部分，但以下方法已稳定供 v2 使用。**返回语义：读取方法全部同步；控制方法返回 boolean（客户端 dispatch 是否被接受），`seek` 非法参数才返回 `Promise.resolve(false)`；调用方仍建议兼容 thenable，避免未来改为异步时破坏。**

| 方法 | 说明 |
|---|---|
| `getPlayingSong()` | 当前歌曲，形状同 `song-changed`；无歌曲为 `null` |
| `getPlayingProgress()` | `{ playId, current, position, duration, ratio, updatedAt }`；`current`/`position` 同为秒；`duration` 秒；无歌曲为 `null` |
| `getPlaybackState()` | `{ state, playingState, volume, playId }`，用于初次进入页面时读取状态 |
| `play()` / `pause()` / `togglePlay()` | 播放控制 |
| `next()` / `prev()` | 切歌 |
| `seek(seconds)` | 0.13 新增；按秒跳转，自动钳制到 `[0, duration]`；同步返回 dispatch 结果（非法参数返回 Promise(false)）。0.13.2 修复 seek 后进度回读偏移（`noteSeek`）；0.14 起同时监听原生 `audioplayer.onSeek`，原生进度条拖动/点击也会校准回读，实测连续 seek 与恢复播放正常 |
| `dispatch(type, payload)` | 底层逃生口，不保证跨版本语义 |

`seek` 通过客户端 action `playing/setPlayingPosition` 实现。原生 `audioplayer.seek` 生效后，`getPlayedTime` 仍返回旧时间轴；框架记录 offset 校正 `getPlayingProgress()`/`progress` 事件。0.14 起优先通过客户端 `AudioPlayer.subscribePlayStatus` 订阅原生 `seek` / `playprogress` / `playstate`（在 webpack 模块缓存中查找 `AudioPlayer`；找不到时回退旧 `legacyNativeCmder` 事件桥）：seek 来自 `ctx.ncm.seek` 或用户直接拖动客户端原生进度条/页脚进度条时，按原生目标秒数校准 offset；播放中约每 250ms 用原生 playprogress 对齐真实位置并发出 `progress`，恢复播放后也能追平；`playstate` 即时同步暂停/播放状态；若原始时间轴尚未采样或原生事件 playId 先于 store 快照切换，会记录 pending target，待回读/快照追上后校准。

## `ctx.hasPermission(name)`

返回 `Promise<boolean>`；v2 检查 manifest 声明，v1 恒为 true。

## v1 兼容全局与 v2 守卫

v2 是 v1 的扩展：安全/通用的 v1 能力仍可直接使用；但 v2 插件通过词法作用域拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` / `require('betterncm')` 经过兼容桥守卫，**不能只改 manifest_version 就继承高风险 v1 能力**（v1 插件不走守卫，行为不变）。完整规则见 [v2-compat-guard.md](./v2-compat-guard.md)。

- **放行**：`betterncm.ncm`（播放/歌词/控制）、`services`、`utils`、`app` 信息/只读方法、`dom`、`h`/`f`（React 就绪后）、`require('betterncm')`；
- **拦截**（抛 `EXTRANCM_V2_COMPAT_BLOCKED`）：`app.exec`、`app.openFileDialog`、`fs.*`、`host.*`、`plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`；替换为 `ctx.process.spawn`、`ctx.fs`/`pickFile`/`ctx.assets.url`、`ctx.http.fetch`/`ctx.secrets`/`ctx.host.overlay`、`ctx.library`；
- **提醒**（首次调用输出 `[v2-compat]` 到插件开发者控制台，不进用户界面）：`app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot`、`ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData`、`native.app.restart/reloadIgnoreCache`。

`ctx.ncm` / `ctx.services` 与 `betterncm.ncm` / `betterncm.services` 仍是同一原始对象（不经过守卫）；`ctx.http.fetch` 是 `betterncm.host.net.fetch` 的 v2 托管封装（带 slug/权限检查），重复的 `ctx.host.netFetch` 已移除。

**边界**：守卫只覆盖 v2 词法参数，直接访问 `window.betterncm`、`window.betterncm_native`、`window.betterncmFetch`、`window.__EXTRANCM_CONFIG__`、DOM、`legacyNativeCmder` 等仍可绕过；这不是安全沙箱，安全最终依赖只安装可信插件与来源/静态审查。行为与限制以 [api-coverage.md](./api-coverage.md) 与 [permissions.md](./permissions.md) 为准。

## 错误与降级

- host 权限拒绝：Promise reject / 返回 `{ ok:false, error }`；
- helper 缺失：`available:false` 或显式错误；
- 网络失败：`ctx.http.fetch` 抛错或返回非 2xx 结果；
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
~~~
