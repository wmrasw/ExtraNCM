# ExtraNCM 插件规范 v2

> 状态：基础运行时已落地（2026-12）；本规范仍按实现状态逐步扩展。
> v1 BetterNCM 插件继续按 [plugin-spec.md](./spec-v1.md) 兼容；v2 新插件建议先读 [plugin-dev-guide.md](./development-guide.md)，API 细节见 [api-reference-v2.md](./api-reference-v2.md)。

## 0. 定位

v2 是 **v1 的扩展**，不是另起炉灶，也不是“所有事情都由框架包办”的新平台。目标是在**尽量不改变开发习惯**的前提下：

- manifest 更严格、可校验；
- 把配置、生命周期、权限声明、多页面、页面/主题/层级等高频需求做成正式接口与便利封装；
- 清理危险/含糊的旧设计（例如不加载 native DLL、不做通用 mount/exec）；
- **v2 仍可直接使用 v1 兼容全局（`betterncm.*` / `betterncm_native.*` / DOM / `betterncmFetch` 等）**，用得上就用，不需要绕道等框架加新 API；v1 插件继续可用。

## 1. 包与 manifest

`.plugin` 仍是 ZIP，根目录必须有 `manifest.json`；可选放根目录 `CHANGELOG.md`，管理器详情页会按需读取并显示（最多 64 KB）。

```json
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
  "permissions": ["storage", "net.fetch"],
  "engines": {
    "ncm": ">=3.1.41",
    "extrancm": ">=0.2.0"
  }
}
```

### 必填

- `manifest_version: 2`
- `slug`：小写字母开头，只含 `a-z0-9._-`
- `version`：严格 semver
- `injects.Main[0].file`（或兼容旧式 `entry.main`）

`name` / `author` / `description` 建议填写，管理器会使用；当前校验器不强制。

### 可选

- `entry.startup` / `startup_script`
- `homepage` / `repository`：作者主页/源码地址，仅允许 http(s)，管理器显示为链接
- `config.schema` 或 `config.page`
- `permissions`
- `requirements` / `loadAfter` / `loadBefore`
- 额外页面 `injects`，例如 `"subApp": [{ "file": "subapp.js" }]`

v2 兼容 `injects.Main` 老写法，因此 v1 插件迁移成本很低。

## 2. 运行时写法

继续使用 BetterNCM 风格：

```js
plugin.onLoad(function (ctx) {
  ctx.logger.info('loaded', ctx.target);
  ctx.storage.set('hello', 1);

  ctx.dispose(function () {
    // 清理定时器、事件、DOM
  });
});

plugin.onAllPluginsLoaded(function (ctx) {
  // 所有插件加载完成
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
```

`plugin.onLoad` 回调会收到 `ctx`，同时可以访问 `plugin.ctx`。
旧 v1 回调参数会被忽略，不需要改代码。

## 3. 已实现的 ctx 能力

| 成员 | 状态 | 说明 |
|---|---|---|
| `ctx.slug` | ✅ | 插件 slug |
| `ctx.apiVersion` | ✅ | v2 为 2 |
| `ctx.manifest` | ✅ | 规范化 manifest |
| `ctx.target` | ✅ | `main` / `subApp` / 其他页面路径 |
| `ctx.logger` | ✅ | debug/info/warn/error，带 slug 前缀 |
| `ctx.storage` | ✅ | get/set/remove，插件命名空间 |
| `ctx.events` | ✅ | 播放语义事件：song-changed / playback-state / progress |
| `ctx.layers` | ✅ | 受控 UI 层级与独立 stacking context |
| `ctx.library` / `ctx.libraries` | ✅ | 库 API 版本、导出、依赖方 require/get |
| `ctx.process.spawn` | ✅ | 声明二进制、sha256/平台校验、宿主代启、生命周期 |
| `ctx.config` | ✅ | 当前配置快照 |
| `ctx.saveConfig(next)` | ✅ | 保存配置 |
| `ctx.http.fetch()` | ✅ | 走 host HTTPS 代理，需 `net.fetch` |
| `ctx.ncm` | ✅ | 复用 betterncm.ncm 的播放/客户端能力 |
| `ctx.services` | ✅ | 托盘/通知/热键等现有 services |
| `ctx.fs` | ✅ | 插件数据目录读写/rename/unzip，二进制写入流式上传；需 `files` 权限 |
| `ctx.assets.url(file)` | ✅ | 插件包内只读资源 URL |
| `ctx.dispose(fn)` | ✅ | 注册卸载清理 |
| `ctx.onConfigChange(fn)` | ✅ | 管理器保存配置后热更新，回调 `(ctx, next)` |
| `ctx.onUninstall(fn)` | ✅ | 卸载前调用，用于清理插件自定义数据 |

### 受限文件导入：`ctx.fs.pickFile`（0.11 已实现）

用于自定义背景图、头像、本地音频、字体等“用户主动选择单个文件”的场景。框架调用系统文件选择框，把文件复制到 `plugin-data/<slug>/imports/`，插件通过 `ctx.fs.readFile()` 读取副本；插件不能获得源文件绝对路径，也不能遍历用户目录。

这取代了通用 `mountFile/mountDir` 的需求；通用 mount 和任意 `exec` 不在计划内。`accept` 必填，显式 `*/*` 需要提示；宿主复制文件并限制大小。完整签名与约束见 [api-reference-v2.md](api-reference-v2.md)。


## 4. 配置

配置是**可选**的：不需要配置的插件可以完全不写 `config`，管理器不会显示配置入口，这一点和旧版插件一致。

需要配置时，v2 只允许两种配置方式：

1. `config.schema`：管理器自动渲染表单（稳定）；
2. `config.page`：插件自定义管理器内嵌页（基础沙箱已接入：iframe + postMessage）。管理器提供整个右侧内容区域，外层不滚动，padding/布局/内部滚动由插件页面自己决定。协议详见 [plugin-config.md](./config.md)。

### v2 的破坏性规则

> **v2 插件不提供旧版 `onConfig` 配置页兼容。**

即使 v2 代码调用了 `plugin.onConfig`，管理器也不会上报/提供旧版配置窗口；运行时也会忽略该调用并向插件开发者控制台输出一次 `[v2-compat]` 提醒；旧版配置页渲染器同样拒绝 v2（即使通过原始 host 动作触发）。
v2 插件必须声明 `config.schema` 或 `config.page`；否则管理器会提示“未提供管理器可渲染的配置”。

旧插件（manifest_version 1）继续保留 `onConfig` 兼容。

### schema 子集

- `type`: object/string/number/integer/boolean
- `enum` → 下拉框
- `title` / `description`
- `default`
- `group` / `section`
- `secret: true` / `format: "password"`
- `minimum` / `maximum` / `multipleOf` → number/integer 输入范围与步进（0.13 起）
- `pattern` → string 正则；`format: "color"` → 十六进制颜色 + 管理器取色器/保存前校验（0.13 起）

## 5. 权限与信任

插件是可执行本地代码，权限不是安全沙箱。v2 的权限模型是：

> **manifest 声明即申请；安装/更新时确认；安装后不再逐项授权；运行时只允许声明过的能力。**

| 权限 | 含义 | 生效点 |
|---|---|---|
| `files` | 插件数据目录读写 | `/api/plugin-data` + `ctx.fs` |
| `net.fetch` | HTTPS 外网请求 | `/api/net/fetch` + `ctx.http.fetch` |
| `secrets` | 插件命名空间密钥 | `/api/secrets/*` + `ctx.secrets` |
| `helper.overlay` | 伴生助手悬浮窗 | `/api/helper/rpc` |
| `client.hijack` | 改写客户端内部脚本（高风险逃生舱） | manifest `hijacks` + loader |

`storage` 是基线能力，不需要声明。**权限检查只发生在框架托管的 `ctx.*` / host API 入口**：未声明就调用托管能力会被拒绝；没有“待授权”加载阻塞。安装和更新的权限确认见 [permissions.md](./permissions.md)。

同时必须明确边界：v2 插件与 v1 兼容层、页面 DOM 共享同一 JS 上下文与 host token，`betterncm.*` / `betterncm_native.*` / DOM / 直接宿主请求不受上述检查约束，也无法被可靠隔离。**权限模型用于透明声明、降低误用与约束框架托管路径，不是安全沙箱**。注入网易云这类项目从根上依赖同页面上下文，安全边界最终是“只安装可信插件”；v2 保留必要的放权，不假装能把不可信代码关进笼子。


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

规则：

- 启动参数由 ExtraNCM 校验并使用白名单允许的 flag；
- 参数持久化在插件状态里，只作用于 ExtraNCM 启动的客户端；
- 插件禁用/卸载时自动移除它申请的启动参数；
- 多个插件申请同一个参数时，安装/启用前提示冲突，不静默覆盖；
- 插件不能通过 v2 API 获得任意 app.exec、任意路径写入或修改 cloudmusic.exe。

客户端安装目录在 v2 中始终是只读的，即使用户给了 files 权限：

~~~text
files 权限 = 只能读写 plugin-data/<slug>/
不包含客户端安装目录
~~~

需要重启客户端时，使用宿主的受控重启流程，而不是插件自己 taskkill/启动 exe。


## 5.2 插件源管理

已实现。v2 插件如果需要向管理器添加插件源，必须显式声明权限：

~~~json
{
  "permissions": ["market.sources"]
}
~~~

运行时通过宿主 API 操作，不直接改管理器配置：

~~~js
await ctx.market.addSource({
  id: "revive",
  name: "Revive 源",
  url: "https://example.com/plugins/"
});
await ctx.market.removeSource("revive");
await ctx.market.listOwnSources();
~~~

当前 host 实现：HTTPS-only、每插件最多 8 个、ownerSlug 标记、禁用/卸载自动移除；不允许覆盖已存在源。

规则：

- 安装/更新确认时，明确显示“添加插件源”权限和权限说明；
- 只允许 HTTPS 插件源根地址，不允许本地路径、file://、带凭据 URL；
- 插件添加的源带 ownerSlug，在管理器源列表里显示“由插件 X 添加”；
- 插件禁用/卸载时自动移除它添加的源，或明确询问用户是否保留；
- 每个插件有源数量上限，不能覆盖内置源；
- 源索引和安装包仍由宿主下载、校验、记录来源，插件不能绕过安装确认；
- 不提供「静默写入任意管理器配置」的通用 API。


## 5.3 客户端更新管理（宿主边界，不向插件开放）

客户端更新应由宿主统一管理，而不是由插件下载安装包、杀进程、改 DLL 或改更新检查。

建议的宿主能力：

- 更新策略：自动 / 仅通知 / 暂停 / 固定版本；
- 更新前提示与可选备份；
- 插件只能**请求策略**，不能提供或执行客户端安装包；
- 如需插件 API，使用独立能力（如 client.update-policy），由用户在安装/更新时确认；
- 插件不能写客户端安装目录，不能修改 exe/dll/资源文件，不能替换/占位 update 文件。

以下行为永久不支持，也不因获得 files/exec 权限而合法：

- 下载并运行网易云旧版安装包做降级/重装；
- patch cloudmusic.dll / exe / 资源；
- 通过只读文件/目录占位阻止更新；
- 杀客户端替换二进制后重启；
- 让插件自行决定客户端版本。

DowngradeOK 属于此类；v2 不会提供等价能力。


## 5.4 音频可视化能力（helper 代劳，已实现）

如果确实需要频谱，建议由可选伴生 helper 采集和计算，而不是让插件读客户端私有实现。

manifest：

~~~json
{
  "permissions": ["audio.fft"]
}
~~~

运行时：

~~~js
const stream = await ctx.audio.openFFT({
  bins: 64,
  fps: 30,
  source: "netease",
  onData: function (bins, meta) { /* Float array + 时间戳 */ }
});
await stream.close();
~~~

约束：

- helper 未构建/未运行时返回 available: false，插件必须降级；
- 优先只采集网易云进程音频（Windows 进程 loopback），退化为默认输出 loopback；
- 默认只返回 FFT bins，不返回原始 PCM；
- 采样率/帧率/带宽有上限；
- 只在有消费者时采集，插件关闭/禁用立即停止；
- 安装时明确提示“捕获音频用于可视化”，用户确认后才授予；
- 不依赖网易云官方可视化内部事件，也不读取客户端私有 store。

AMLL Connector 这类插件可以用它保留频谱；没有 helper 时仍可只做歌词/封面/进度同步。

当前实现：helper 通过 NAudio `WasapiLoopbackCapture` 采集默认输出，计算 FFT bins；host 路由 `/api/audio/fft` 需要 `audio.fft` 权限，只允许 start/read/stop；页面用 `ctx.audio.openFFT({ bins, fps, onData })` 轮询。


## 5.5 外部可执行文件与进程

### 当前实现状态

- manifest / 安装校验已支持 `binaries`、`process.spawn`、`exec`；
- **`ctx.process.spawn` 已实现基础能力**（声明二进制、sha256、宿主代启、进程生命周期）；
- **`ctx.process.exec` 尚未实现**，当前声明不会自动获得任意命令执行能力；
- 在运行时 API 落地前，声明了这些能力的插件仍无法通过 v2 API 启动外部程序；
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

- `binaries` 每项必须有 `id`、`path`、`sha256`；
- `path` 必须是包内相对路径；
- 文件必须真实存在，扩展名必须是可执行文件；
- 同一插件内 `id` / `path` 不能重复；
- 包内出现任何未声明的 exe / dll / 脚本 → 校验失败；
- 声明了 `binaries` 但没有 `process.spawn` 权限 → 校验失败；
- 声明了 `process.spawn` 但没有 `binaries` → 校验失败；
- 即使文件存在，运行时也不会在 API 实现前自动执行。

### 任意命令

`exec` 是高风险的“任意命令”权限：

~~~json
{ "permissions": ["exec"] }
~~~

- 当前只做 manifest/安装确认，`ctx.process.exec` 运行时 API 尚未实现；
- 未来只允许宿主受控启动，不允许插件自己调用 shell；
- 安装/更新时必须显著提示“可执行任意系统命令”；
- 市场应把这类插件视为高风险，不保证自动收录；
- `process.download-exec`（下载后执行）仍永久禁止。

### v1 兼容

v1 存量插件仍允许携带外部程序以维持兼容，但管理器会显示“含外部程序”标记；v1 是信任模式，不受 v2 权限模型保护。

### 永久禁止

- 运行时下载 exe 再执行；
- 从网络写入二进制后启动；
- 任意 shell 拼接命令；
- DLL 注入 / 修改客户端本体；
- 杀客户端替换二进制；
- 后台 daemon 无生命周期管理。

### 5.5.1 hijack 逃生舱（v2，需 client.hijack）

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

- 未声明 `client.hijack` 的 v2 插件声明 `hijacks` 会被校验拒绝/规则忽略；
- 仅 v1 兼容插件可继续在无该权限时使用历史 hijacks；
- 安装/更新时显示高风险警告；安全模式禁用；失败记录到 `/api/hijacks`；
- 规则依赖客户端内部结构，客户端更新后可能失效，优先使用 ctx 正式 API。


## 5.6 库导出契约

`type: "library"` 的 v2 插件必须声明 API 版本并通过 runtime 导出 API，依赖方通过 `ctx.libraries.require` 获取。

### 库 manifest

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "type": "library",
  "slug": "shared-library",
  "userVisible": false,
  "library": {
    "apiVersion": "1"
  }
}
~~~

### 库导出

~~~js
plugin.onLoad(function (ctx) {
  ctx.library.export({
    format: function (value) { return String(value); }
  });
});
~~~

- 只有 `type: "library"` 可以调用 `ctx.library.export`；
- 每个库只能导出一次；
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

- 依赖方必须把库写进 `requirements`，否则拒绝；
- 库未加载时 `require` 失败或等待超时；
- 库已加载但尚未导出时，`require` 最多等待 10 秒；
- `get(slug)` 同步读取，未导出时返回 `undefined`；
- API 版本不匹配时拒绝；
- 依赖方不应假设库会被自动重新加载；库被禁用/卸载后引用失效。

## 5.7 界面层级

插件不能任意设置全屏 `z-index`。v2 提供受控层级容器，每层是独立 stacking context，层内元素即使写 `z-index: 2147483647` 也不能越过本层。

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

> 层根固定为 `position: fixed; inset: 0` 并挂在 `body` 末尾。`underlay` 使用负 z-index，是真正的背景层（位于客户端内容之下，但客户端自身不透明卡片/底栏仍会盖住它）；`takeover` 专用于整页接管，z-index 1500，高于原生黑胶页 1000。详见 [v2-gaps.md](./v2-gaps.md)。

~~~js
var el = document.createElement('div');
el.textContent = 'HUD';
ctx.layers.mount('overlay', el);
~~~

规则：

- 使用 `ctx.layers.mount(layer, element)`，不要直接 `document.body.appendChild`；
- 插件内部不要设置超过所在层级的全屏 z-index；
- 层级根容器默认 `pointer-events:none`，插件挂载的元素通常会自动恢复 `pointer-events:auto`；例外：`underlay` 挂载节点强制保持 `pointer-events:none`；
- 返回 unsubscribe；插件卸载/禁用时自动移除；
- 禁止新增自定义层级名；
- v1 插件不受此约束，但管理器会把它视为兼容插件。

> 层级约定不是安全沙箱：恶意插件仍可写任意 DOM。它的目标是让正常插件有稳定、可组合的视觉顺序。

### 5.7.1 ctx.theme（主题样式注册）

仅 `slots` 包含 `theme` 的 v2 插件可用：

~~~js
const style = ctx.theme.registerStyle(css, { id: 'main' });
style.update(nextCss);
style.remove();
ctx.theme.isActive();
ctx.theme.owner();
ctx.theme.onOwnerChange(fn);
~~~

- 框架托管 `<style data-extrancm-theme-style="<slug>" data-extrancm-theme-style-id="<id>">`，无需自己操作 `head`；
- 同 id 重复注册替换旧节点；卸载/禁用自动清理全部样式；
- 主题槽位互斥由 host/管理器维护，并有运行时槽位守卫；`isActive`/`owner`/`onOwnerChange` 提供 owner 信号；插件加载即生效；
- `ctx.theme` 仅作用于页面 DOM/CSS；原生右键菜单等原生窗口不受控制（v2 暂无原生菜单主题钩子，见 v2-gaps 第 17 项）；
- 真实背景可用 `ctx.layers.mount('underlay', node)`。

### 5.7.2 ctx.pages（页面与内容区）

v2 插件可获得受控的页面状态与安全内容区，不再自行监听播放页 DOM 或硬编码导航几何：

~~~js
ctx.pages.current()                    // 页面快照
ctx.pages.onChange(fn)                 // 返回 unsubscribe
ctx.pages.region('content')            // 当前安全内容矩形
ctx.pages.watchRegion('content', fn)   // 首次立即回调，之后随页面/尺寸变化
ctx.pages.mount(node, { slot:'player-content' }) // 只把节点插入原生播放页容器 + 隐藏原生内容；布局/chrome 由插件自己处理
ctx.pages.mount(node, { layer, isolate }) // 受控层 + region；isolate:'player' 只隐藏原生播放页内容
await ctx.pages.back()                 // 关闭播放页（播放页打开时）
~~~

- 播放页状态优先取客户端 store `page:vinylPage`（`opening/opened/closing`，`closing` 仍为 `open:true`、`source:'vinyl'`）；黑胶页 closed 时检测可见的旧式/FM/语音页面容器作为回退（`source:'page'`，`state:'opened'`）；
- `source` 区分 `'vinyl'|'page'|null`；`footerHidden` 表示当前原生底栏不可见；
- 原生播放页内容插槽：`ctx.pages.mount(node, { slot:'player-content' })` 只做三件事——把节点插入 `#vinyl-page-container`、隐藏/隔离原生播放页内容、卸载时移除节点并恢复原生内容；节点随原生容器动画移动。**框架不代管布局与原生 chrome**：铺满整页、安全区 padding、透明化原生页头/页脚/`#page_pc_mini_bar`/底栏 wrapper、关闭 `backdrop-filter`、隐藏底栏等表现策略全部由插件用 DOM/CSS 自己决定（可直接查看并对接原生节点）。0.14 的 `fullBleed` / `hideFooter` 选项与框架 chrome 同步已移除（传旧选项会报错）；参考 player-takeover 示例；
- `region('content')` 自动区分播放页/主页面并避让原生栏；`opening`/`closing` 跟随原生页头/页脚真实位置（约 16ms 刷新，匹配原生滑入/滑出），`opened` 为安全内容区；
- `back()` 是框架维护的原生关闭适配，客户端更新时集中修复；
- 无需声明权限；`onChange` / `watchRegion` 订阅随插件卸载自动清理。

### 5.7.3 v1 兼容全局与 v2 守卫

v2 是 v1 的扩展：v2 插件运行在同一页面上下文，安全的 v1 能力仍可直接使用；但**不能靠把 manifest_version 改成 2 就自动继承 v1 的高风险能力**。

v2 插件通过词法作用域拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` 与 `require('betterncm')` 由兼容桥守卫提供（v1 插件不走守卫，行为不变）：

- **放行**：`betterncm.ncm` 播放/歌词/控制、`services`、`utils`、`app` 信息/只读方法、`dom`、`h`/`f`（React 就绪后）、`require('betterncm')`；
- **拦截**（调用抛 `EXTRANCM_V2_COMPAT_BLOCKED`）：`betterncm.app.exec`、`openFileDialog`、`betterncm.fs.*`、`betterncm.host.*`、`betterncm.plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`；
- **提醒**（可用，首次调用向插件开发者控制台输出 `[v2-compat]` 警告，不进用户界面）：`app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot`、`ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData`、`betterncm_native.app.restart/reloadIgnoreCache`。

完整表、替代写法与绕过边界见 [v2-compat-guard.md](./v2-compat-guard.md)。**守卫不是沙箱**：直接访问 `window.betterncm`、`window.__EXTRANCM_CONFIG__`、DOM、`legacyNativeCmder` 等仍可绕过，由安装信任、来源审查与静态检查兜底；`ctx.ncm` / `ctx.services` 是原始对象的直接别名，不经过这层守卫。

原则：**安全的 v1 能力用得上就直接用**，不要为了统一再包一层；`ctx.*` 只封装高频、需要生命周期/权限/宿主协作或客户端兼容集中修复的能力。新增框架 API 需满足“多个插件共性需求 + 无法合理用现有 DOM/betterncm.* 解决 + 值得长期兼容维护”，不为单个示例加界面开关（`player-content` 的 chrome 选项即因此移除）。

## 5.8 不兼容声明

v2 插件可声明已知可能不兼容的插件 slug：

```json
{
  "incompatibleWith": ["jp-furigana", "FuriganaapifixedJanpaneseFonts"]
}
```

规则：

- 最多 16 项，必须是合法插件 slug；
- 不能包含自己，不能重复；
- 这是**提示性声明**，不会阻止安装/启用；
- 管理器在安装时如果发现列出的插件已安装，会显示作者声明警告；
- 已安装插件的声明也会反向检查新插件；同一批安装内部互相声明冲突也会提示；
- 插件详情页展示声明列表；
- v1 插件也支持该字段，但同样只做提示；
- 插件作者应只声明自己确认过的冲突，不要滥用。

## 6. 多页面

继续使用 `injects`：

```json
"injects": {
  "Main": [{ "file": "main.js" }],
  "subApp": [{ "file": "subapp.js" }],
  "/pub/some-page.html": [{ "file": "page.js" }]
}
```

- 主页面：`Main`；
- 额外页面：路径或 `subApp` 别名；
- 插件通过 `ctx.target` 区分页面；
- 同一页面多个文件按声明顺序执行。

## 7. 依赖与版本

- `requirements: ["slug"]` 为硬依赖；
- `loadAfter` / `loadBefore` 为顺序提示；
- 依赖环按原顺序回退并记录诊断；
- `engines.ncm` / `engines.extrancm` / `engines.api` 会在加载前校验；当前 API 版本为 `2.0.0`，不满足时显示「版本不满足」并阻止加载。

## 8. 校验规则

1. `manifest_version` 必须为 2；
2. `slug` 必填且符合安全字符规则；
3. `injects.Main` 或 `entry.main` 至少有一个；
4. 入口文件存在于包内；
5. 所有路径归一化后不能越出包根；
6. `config.page` 路径必须存在；
7. `permissions` 必须在已知列表内；
8. `slots` 只能是 theme/player，不能重复；`userVisible` 必须是布尔；
9. `client.launchArgs` 必须声明 `client.launch` 权限，且只允许白名单启动参数；
10. 包大小/解压后大小受上限约束。

扫描器当前会校验 slug、semver、入口、injects 路径、config、权限和 engines 类型；不合法插件不会加载。

## 9. v1 → v2 最小迁移

```diff
- "manifest_version": 1,
+ "manifest_version": 2,
+ "api_version": "2.0",
  "slug": "my-plugin",
  "version": "1.0.0",
  "injects": { "Main": [{ "file": "main.js" }] }
```

然后：

- 仍然可以用 `plugin.onLoad(function () { ... })`；
- 想用新能力时改成 `plugin.onLoad(function (ctx) { ... })`；
- 把旧配置页迁移到 `config.schema`；
- v2 不再依赖旧版配置页。

## 10. 实现状态

| 能力 | 状态 |
|---|---|
| v2 manifest + injects.Main 扫描 | ✅ |
| ctx 基础对象 / logger / storage / config | ✅ |
| onLoad 传参 / onUnload | ✅ |
| schema 配置表单 | ✅ |
| v2 禁用旧版配置页 | ✅ |
| config.page 沙箱 | ✅ 基础版（sandbox iframe + postMessage save/notify） |
| ctx.fs 数据目录隔离 | ✅ |
| engines 强制拦截 | ✅ ncm / extrancm / api |
| 严格 slug/版本/入口/权限/路径校验 | ✅ 基础完成 |
| slots / userVisible / library | ✅ manifest 校验、记录、启用与市场安装冲突、管理器分组 |
| client.launch | ✅ 白名单 --force-device-scale-factor；详情展示与冲突提示 |
| market.sources | ✅ HTTPS-only、ownerSlug、数量限制、禁用/卸载清理 |
| audio.fft | ✅ helper WASAPI + FFT bins；无 helper 时 available:false |

> **存储约定**：v2 插件不要用客户端 `localStorage` 做持久化。使用 `ctx.storage`（插件命名空间）、`config.schema`（用户设置）、`ctx.fs`（数据文件）和 `ctx.secrets`（密钥）。原因与替代方案见 [api-reference-v2.md](api-reference-v2.md)。
