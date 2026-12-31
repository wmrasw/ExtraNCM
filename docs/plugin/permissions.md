# 插件权限模型

> 当前模型：**声明即申请，安装即同意；更新时重新确认变化；运行时托管能力只允许声明过的权限；不是安全沙箱。**
> 不再提供逐项权限开关。
> 稳定性分级见 [stability.md](./stability.md)；helper 归属（page 多 owner / 旧文本单实例 / FFT 多订阅共享采集）与能力限制见 [helper.md](../framework/helper.md)；完整实现状态见 [api-coverage.md](./api-coverage.md)。

## 1. 基本原则

- 插件是可执行本地代码，权限不是安全沙箱；
- 权限用于让用户知道插件要什么，并限制插件调用未声明的**托管**宿主能力（`ctx.*` / 对应 host API）；v1 兼容全局、DOM 等直接能力不受这套检查约束（见 §8）；
- `storage` 是基线能力，不需要声明，也不显示在权限列表里；
- v1 旧插件不做限制：详情里只显示“v1 兼容模式：权限仅作提示”。

## 2. manifest 声明

~~~json
"permissions": ["files", "net.fetch"]
~~~

v2 插件通过托管 API（`ctx.fs` / `ctx.http.fetch` / `ctx.secrets` / `ctx.host.overlay` 等）使用的能力必须在这里声明；未声明就调用托管 API 会被 host 拒绝。**这不妨碍插件直接使用 v1 兼容全局与 DOM**（它们是 v2 可用能力的一部分，见 §8 与 [spec-v2.md](./spec-v2.md) §5.7.3）。完整已知权限列表见 §6；未知权限名会被校验拒绝。

## 3. 安装确认

### 市场安装

安装/更新前，管理器会读取目标包及其依赖的 manifest，并在确认弹窗中展示：

~~~text
权限声明

读写插件数据目录
files · 仅允许访问 plugin-data/<slug>/
访问外网 API
net.fetch · 仅允许 HTTPS 公网请求
~~~

用户确认安装后：

- 插件直接可用；
- 不再出现待授权状态；
- 不会因为权限未手动开启而阻止加载。

### 本地安装

选择 `.plugin` 后，管理器先调用：

~~~text
POST /api/plugins/inspect-local-binary
~~~

解析包内 manifest 的权限。若有额外权限，弹出权限确认；确认后才写入安装。

## 4. 更新权限变化

更新前比较旧版本和新版本声明的权限：

- 新增权限：在确认弹窗中标注“新增”，用户可取消更新；
- 移除权限：更新后该项能力立即失效，并提示“更新后将移除权限”；
- 不变：不额外提示。

权限集合始终以**当前安装包 manifest** 为准。

## 5. 运行时检查

v2 的 `ctx.*` 托管调用会携带宿主签发的插件能力票据；host 根据票据解析 slug，再检查 manifest 声明。v1 兼容层继续使用宿主 token，不受这套能力票据限制——v2 插件直接调用 `betterncm.*` / DOM / `betterncmFetch` 时同样按 v1 语义执行（v2 词法入口另有兼容桥守卫，见 §8）。

host 收到带 slug 的能力调用时：

~~~text
插件存在？
  → v2：manifest.permissions 是否包含该能力
  → 未声明：拒绝
  → v1：兼容模式，不限制
~~~

插件侧：

~~~js
if (await ctx.hasPermission('files')) {
  // v2 返回 manifest 是否声明 files；v1 恒为 true
}
~~~

## 6. 当前权限

| 权限 | 含义 | 生效点 |
|---|---|---|
| `files` | 插件数据目录读写 | `/api/plugin-data` + `/api/plugin-data/pick-file` + `ctx.fs` / `pickFile` |
| `net.fetch` | HTTPS 外网请求 | `/api/net/fetch` + `ctx.http.fetch` |
| `local.net` | 本机 / 局域网 HTTP(S) 访问（仅 v2；无逐主机白名单，声明式权限） | `/api/local/fetch` + `ctx.local.fetch`，仅允许私网/回环目标；公网仍需 `net.fetch` |
| `secrets` | 插件命名空间密钥 | `/api/secrets/*` + `ctx.secrets` |
| `helper.overlay` | 伴生助手悬浮窗；仅 `overlay.*` 方法；page 多 owner（每 owner 最多 4 个、全局最多 8 个）可与旧文本共存，旧文本 overlay 单实例 | `/api/helper/rpc`（被识别的插件只允许 `overlay.*`）+ `ctx.host.overlay` |
| `client.launch` | 申请客户端启动参数（白名单、宿主执行，已实现） | 宿主启动器 |
| `market.sources` | 向管理器添加/移除插件源（已实现） | `/api/plugin/market-sources`，仅插件自己的源 |
| `audio.fft` | 通过可选 helper 获取 FFT bins（默认网易云进程树 loopback，失败回退系统输出；多插件/多订阅共享采集；帧 `at/seq`、`onError/onClosed`、`getSnapshot`） | `/api/audio/fft` + SSE + helper WASAPI / Application Loopback 采集 |
| `audio.stream` | 通过可选 helper 获取处理后的 PCM 音频流（Float32LE、mono/stereo、chunkMs 20–250；插件自行 FFT/波形/节拍；**含原始音频，可被插件录音/转存**；仅 `ctx.audio.openStream`） | `/api/audio/stream` + SSE `/api/audio/stream/events` + helper `audio.pcm.*` |
| `process.spawn` | 运行包内声明的二进制（**已按 process.spawn 实现**） | `ctx.process.spawn` / `kill`，校验 `manifest.binaries` + sha256/平台，宿主代启 |
| `exec` | 执行任意系统命令（高风险，manifest/校验预留，**运行时未实现**） | 预留 `ctx.process.exec`（当前不可用） |
| `client.hijack` | 按客户端版本改写内部脚本（极高风险，v2 专属；需与 `hijacks` 同时声明） | loader hijack 规则；规则跨版本不承诺 |

> v1 插件继续使用历史 `hijacks` 字段，权限仅提示；v2 插件必须同时声明 `permissions: ["client.hijack"]` 与 `hijacks`，否则校验失败/规则被忽略。
> `storage` 是基线能力（不需要声明）；`permissions` 里写 `storage` 虽会被接受，但不要依赖它表达任何约束。
> `local.net` 是声明式网络权限：声明后可用 `ctx.local.fetch` 访问本机/局域网 HTTP(S)（如本地模型、音乐库、NAS）；不做逐主机/端口白名单。仅 v2 capability 可调用，v1 `betterncm.host.net.fetch` 仍只允许 HTTPS 公网。详见 [api-reference-v2.md](api-reference-v2.md)。

helper 的并发模型按能力区分：

- **overlay**：`showPage` 为多 owner 并发（每 owner 最多 4 个、全局最多 8 个活跃 page 窗口），page 窗口可与旧文本 overlay 共存；带 `id` 的 handle 方法按 owner 校验，其它 owner 不能关闭/修改。旧文本 overlay 仍单实例：已有文本 owner 时，其它 owner 调用 `showText/update/hide/show/setClickThrough` 等无 id 文本方法（含 `update`）会收到“正被插件 X 占用”错误；无 id `close()` 只关闭自己的文本 overlay 与自己的 page 窗口，不影响其它 owner；仅 page 的插件调用无文本 `hide()` / `setClickThrough()` 不创建、不占文本槽（no-op）。
- **FFT**：`ctx.audio.openFFT` 为多订阅共享采集，不再有单实例占用错误。多插件、同插件多次调用可并发，各自获得唯一 `streamId`，共享一路 helper 采集；采集配置取活跃订阅请求的最大 bins/fps，单订阅按请求降采样与节流；`close()` / 卸载只移除自己的订阅，最后一个订阅离开才停止采集。采集源为 capture 级（按请求的逻辑 source 比较），不同 source 的订阅返回 `available:false` + `activeSource`；`source:'netease'` 失败（含 PID 不存在/不可验证的存活校验失败）会回退系统输出并带 `sourceUsed/fallback/fallbackReason`，不会把未验证 PID 当作 netease 成功。
- **PCM 流（`audio.stream`）**：与 `audio.fft` 分离的更强权限：PCM 可含原始音频，可被插件录音/转存；安装/授权前必须明确提示并确认插件可信。`openStream` 与 `openFFT` 共享 helper 采集，source 跨两者统一仲裁；PCM 采集配置取活跃订阅 max channels/min chunkMs，只升不降直到全部停止；宿主只做采集/声道适配/分块，不做 FFT/波形/RMS。
- **状态**：`/api/helper/status` 的 `owners.overlay` 为 `{ text, pages, pageCount }`；`owners.audioFft` 为 `{ subscribers: [{ streamId, slug, bins, fps, source }], capture: { bins, fps, source } | null }`（`/api/audio/fft/status` 的 `capture` 另带 `sourceUsed/fallback/fallbackReason`，并含最新帧状态 `latestAt/latestAge/latestError`）。
- v1 原始 overlay 通道（无插件身份）在存在任意 v2 overlay owner 时被拒绝；没有 v2 overlay owner 时保持 legacy 行为。

完整 helper 能力、协议、Windows 版本/进程 loopback、DPI/多屏等限制见 [helper.md](../framework/helper.md)。

## 外部可执行文件

- **已实现**：v2 可声明 `process.spawn` + `binaries` 携带包内外部程序；`ctx.process.spawn` 只启动声明过的二进制，校验 sha256、平台与包内路径，不走 shell、cwd 固定为 `plugin-data/<slug>/`，宿主负责进程生命周期（禁用/卸载结束进程树），`ctx.process.kill` 可结束本插件进程。未声明的包内可执行文件仍会被校验拒绝。
- **未实现**：`exec`（任意系统命令）是预留的高风险权限；`ctx.process.exec` 运行时 API 尚未实现，声明 `exec` 目前只做 manifest/安装确认，不会获得任意命令执行能力。
- v1 插件为兼容存量生态仍允许携带外部程序，但管理器会显示风险标记（扫描覆盖顶层与嵌套 ZIP 内的可执行文件），且 v1 不受 v2 权限模型保护（`app.exec` 等仍可用）。

稳定性与边界：`process.spawn` 属于 Stable 契约；`exec` 明确不提供运行时实现。详见 [spec-v2.md](./spec-v2.md) §5.5 与 [stability.md](./stability.md) §4 / §18。

## 7. 管理器位置

- 插件详情只显示**只读权限列表**，不提供开关；
- 权限确认发生在安装/更新弹窗；
- 配置页只负责配置，不再承载授权操作；
- v1 插件详情显示兼容提示，不限制调用。

## 8. 限制与必要的放权

- 权限检查发生在按插件提供的 host API 入口；插件与 v1 兼容运行时共享页面上下文和 host token，仍可通过 v1 兼容 API 或直接调用宿主接口绕过部分检查；
- **v2 对 v1 兼容桥做词法守卫**：通过 v2 词法参数拿到的 `betterncm` / `betterncm_native` / `betterncmFetch` / `require('betterncm')` 中，安全/通用能力继续直接放行（`ncm` 播放、`services`、`utils`、`app` 只读信息、`dom` 等）；高风险 v1 能力被拦截（`app.exec`、`app.openFileDialog`、`betterncm.fs.*`、`betterncm.host.*`、`betterncm.plugin.*`、`betterncm_native.fs.*`、`betterncmFetch`）；中等风险能力首次调用给插件开发者控制台提醒（`ncm.dispatch/call`、`app.readConfig/writeConfig` 等）。完整表见 [v2-compat-guard.md](./v2-compat-guard.md)。这样 v1 插件不能只改 `manifest_version` 就继承高风险能力；
- **v2 仍保留必要放权，但守卫不是沙箱**：`window.betterncm`、`window.betterncm_native`、`window.betterncmFetch`、`window.__EXTRANCM_CONFIG__`（页面 token）、DOM、`legacyNativeCmder` 等原始入口仍可绕过；`ctx.ncm` / `ctx.services` 是原始对象别名，不经过守卫。v1 插件不受守卫影响；
- 不做 v2 沙箱、不改写 v1 兼容层/原始全局：注入网易云的项目从根本上依赖同页面上下文与客户端能力，强行“锁死”会破坏存量插件与真实需求；v2 的拦截只发生在词法兼容桥与托管入口，刻意绕过原始全局的插件由来源审查/静态检查兜底；
- 因此权限模型的正确定位是：**透明声明 + 托管路径调用检查 + 安装/更新确认**，用于减少误用、明确能力边界，而不是安全沙箱；真正的信任边界是来源与“只安装可信插件”；
- 插件仍可通过其他未带 slug 的兼容通道或页面全局对象绕过部分检查；
- **v2 的 files 权限只到 plugin-data/<slug>/，即使有 files 也不允许写客户端安装目录；客户端本体始终视为只读。**
- v2 不提供任意 app.exec；需要启动参数/重启时走宿主受控流程（`client.launch` / 管理器重启）；需要启动包内程序时使用 `process.spawn` + `binaries`；
- v2 插件源必须声明 `market.sources`，宿主记录 `ownerSlug`，禁用/卸载时清理；
- `ctx.layers` 的层级约定、`config.page` 的 iframe 隔离与 v2 守卫都不是完整安全沙箱；完整边界见 [stability.md](./stability.md) 与 [boundary.md](../framework/boundary.md)。
