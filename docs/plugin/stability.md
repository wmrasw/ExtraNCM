# 1.0 稳定性分级与兼容承诺

> 适用：ExtraNCM 1.x（v2 API 2.0）。最后更新：2026-12-31（未发布：helper overlay 多 owner / FFT 多订阅 / 网易云进程 loopback 契约同步）。
> 相关：[api-reference-v2.md](./api-reference-v2.md)、[spec-v2.md](./spec-v2.md)、[api-coverage.md](./api-coverage.md)、[permissions.md](./permissions.md)。
> 本文定义「哪些能力在 1.x 内保持兼容、哪些只是可用但不承诺、哪些明确不支持」。当前实现状态以 [STATUS.md](../STATUS.md) 为准；客户端覆盖情况以 [COMPATIBILITY.md](../../COMPATIBILITY.md) 与对应验证记录为准。

## 0. 分级定义

| 分级 | 含义 |
|---|---|
| **Stable（稳定契约）** | 纳入 1.x 兼容承诺：已有方法签名、返回形状、权限要求、manifest 语义与生命周期时序在 1.x 内保持向后兼容；只做安全/兼容性修复。允许新增可选字段/方法。 |
| **Experimental（实验）** | 已实现、可试用，但覆盖范围、内部细节或返回字段尚未冻结；1.x 内可能调整甚至移除，不承诺兼容；生产使用需自行做能力检测与降级。 |
| **高风险 / 不承诺** | 版本耦合、底层逃生口或依赖客户端内部结构；可能随客户端或内部实现变化失效，不纳入 1.x 兼容承诺。确需使用时自行承担风险，或保持 manifest_version 1。 |
| **明确不支持** | 不提供、不实现或永久禁止（见 §18）。 |

**重要边界**：

- 承诺只约束**框架 API 与契约**，不承诺网易云客户端内部结构永远不变。依赖客户端 store/DOM/原生命令的能力（播放进度、页面布局、hijack、lyrics 等）会随客户端版本变化，需要框架持续做兼容适配。
- 权限、槽位、兼容桥守卫是**契约与误用约束，不是安全沙箱**；插件仍与客户端页面共享上下文。
- helper 是可选伴生进程；缺失、未构建或系统环境不满足时应降级，而不是视为框架缺陷。
- 1.0 是 v2 兼容承诺的起点；**0.x 的 v2 不享有任何兼容承诺**（见 §17）。

## 1. manifest v2 / 生命周期 / ctx 核心 — Stable

| 项目 | 分级 | 说明 |
|---|---|---|
| manifest v2 校验（manifest_version 2、slug、严格 semver、入口、injects、engines、permissions 等） | Stable | 扫描器只接受 manifest_version 1 或 2；v2 走严格校验，失败不加载。规则见 [spec-v2.md](./spec-v2.md) §8。 |
| plugin.onLoad / onAllPluginsLoaded / onConfigChange / onUnload / onDisable / onUninstall / ctx.dispose | Stable | 回调收到 ctx（onConfigChange 为 (ctx, nextConfig)）。**只有 onLoad 会被等待/跟踪**（返回 Promise 时启动遮罩最多等 3 秒，异步错误记为插件错误）；其余钩子同步调用、不等待 Promise（例外：用户卸载清理路径会 await `onUninstall`，2s 总超时），关键清理须同步完成。onAllPluginsLoaded 在入口执行并注册 onLoad 后调用，不等待异步 onLoad settle。 |
| ctx 身份与核心成员（slug、apiVersion、ctx、manifest、target、logger、storage、config、getConfig、setConfig、saveConfig、assets.url、dispose、hasPermission） | Stable | ctx.manifest 是规范化摘要，不是原始 manifest；ctx.config 是当前配置快照。ctx.pluginPath / ctx.path 仅供定位，不要依赖绝对路径格式；ctx.mainPlugin 是 v1 兼容 EventTarget。 |
| ctx.env / betterncm.env（环境探测快照） | Stable | `framework`/`frameworkVersion`/`host`/`hostVersion`/可选 `adapterVersion` 只读；供插件判断官方客户端/Open Orpheus；未知 host 用 `unknown`；不是能力检测，不替代 feature detection。 |
| 生命周期隔离 | Stable | 单插件回调异常会被捕获并记录，不影响其他插件；禁用/卸载自动清理框架追踪资源，范围见 [lifecycle.md](./lifecycle.md)。 |

**1.x 内允许的演进**：为 manifest 新增**可选**字段（缺省保持现有行为）、新增 ctx 方法/可选参数、返回对象新增可选字段、事件/枚举新增取值。已有必填字段、字段类型/含义、回调参数顺序与权限要求不变。未知 manifest 顶层字段目前不报错但也不保证生效，不要依赖它传递语义。

## 2. permissions / slots / library — Stable

- **permissions**：manifest.permissions 声明即申请；安装/更新确认；运行时仅对框架托管路径（ctx.* 与对应 host API）检查；storage 是基线能力不需声明。完整权限表见 [permissions.md](./permissions.md)。不是安全沙箱。
- **slots**：theme 与 player 为独占槽位，combo 同时占用两者；启用/安装冲突时由管理器提示并停用冲突项，运行时另有 theme 槽位守卫。slots 可省略：仅写 `type: "theme"` 且未写 `slots` 时按兼容映射归一化为 `["theme"]`（v1/v2 一致，见 §7）；其它类型省略等价于 `[]`；播放页接管不做自动推断。
- **userVisible**：默认 true；false 用于纯库/不直接展示的插件，管理器将其归入依赖/库分组。
- **type: library / ctx.library / ctx.libraries**：库必须声明 library.apiVersion 与入口；仅库可 export 且只能导出一次；依赖方必须在 requirements 声明；require 等待导出最长 10 秒并校验版本；get() 在依赖未声明/库未加载时**抛错**，已加载但尚未导出时返回 undefined；库卸载会移除导出并拒绝等待中的调用。v1 库仍只能使用全局变量。详见 [categories.md](./categories.md) 与 [spec-v2.md](./spec-v2.md) §5.6 / §5.8。

## 3. config.schema — Stable

- 配置可选：不需要管理器渲染配置的插件可以完全不写 config。**若声明 config，必须提供 config.schema 或 config.page**，否则校验失败。
- schema 支持子集：object/string/number/integer/boolean、enum、title/description/default、group/section、groups 可折叠分组、visibleWhen 条件显示、secret/format:"password"、minimum/maximum/multipleOf、pattern、format:"color"、required、format:"font" / "date" / "slider" / "file" / "textarea" / "notice"；不是完整 JSON Schema。管理器提供 description 行内显示、字段级校验、dirty 状态与三选一离页确认（留在此页 / 放弃并离开 / 保存并离开）；`format:"file"` 走 `/api/plugin-data/pick-file`，需 `files` 权限。
- `secret: true` / `format: "password"` 字段不进入 `ctx.config`/`config.json`，而是由管理器写入 host secrets 的 `plugin.<slug>.<name>`；插件需声明 `secrets` 权限并用 `ctx.secrets.get(name)` 读取；表单留空表示保持原值。详见 [config.md](./config.md) §2.1。
- 管理器负责渲染、补默认值与保存前校验；插件仍应自行归一化缓存/旧配置。
- 管理器与 config.page 的保存经 SSE 动作通道触发 onConfigChange(ctx, next)（约 150ms；EventSource 不可用时回退约 1.5s 轮询）。ctx.setConfig / ctx.saveConfig 是同步本地写入 + 异步 host 持久化（notify:false），不会触发 onConfigChange。详见 [config.md](./config.md)。

## 4. ctx.fs / pickFile / http / secrets / process.spawn / market / assets / hasPermission — Stable

| 能力 | 权限 | 稳定契约与限制 |
|---|---|---|
| ctx.fs | files | 作用域固定 plugin-data/<slug>/；越界路径（如 ..）拒绝；支持 readDir/readFileText/writeFileText/readFile/writeFile/exists/mkdir/remove/unzip/rename；writeFile 接受 Blob / ArrayBuffer / 类型化数组并流式上传；客户端安装目录始终只读。不提供 mountFile/mountDir。 |
| ctx.fs.pickFile | files | 系统文件选择框（经可选 helper；helper 缺失时 reject）；accept **必填数组**（MIME 组如 image/*、扩展名如 .png、或显式 */*），不支持字符串/空数组；单次只允许一个选择框；文件复制到 plugin-data/<slug>/imports/，返回 { path, name, storedName, size }；maxBytes 默认 64MB、宿主硬上限 256MB；取消/类型不符/超限/占用均抛错；不暴露源路径、不支持目录。*/* 仅表示“所有文件”过滤，**当前没有额外二次提示**。 |
| ctx.http.fetch | net.fetch | 仅 HTTPS 公网目标（拒绝私网/本机/凭据 URL 与非法重定向；DNS 校验后固定已校验地址连接，防 rebinding）；方法 GET/POST/PUT/PATCH/DELETE；header 白名单；body 仅 string 或可 JSON 序列化对象/数组（**不支持 Uint8Array/二进制/FormData**）；timeoutMs 默认 12000ms、上限 600000ms；maxBytes 默认 2MB、上限 512MB；返回 { ok, status, contentType, size, text, bodyBase64, json }，text 最多返回前 200000 字符，json 由完整响应解析；非 2xx 仍 resolve（ok:false），网络/校验失败 reject；禁止插件指定 savePath。 |
| ctx.local.fetch | local.net | 仅 v2；允许本机/局域网 HTTP(S)（loopback、RFC1918、link-local、ULA、mapped 等；域名按 DNS 解析校验并固定地址连接）；公网目标拒绝、重定向逐跳本地校验；无逐主机白名单；其余选项/限制与 ctx.http.fetch 相同；v1 betterncm.host.net.fetch 仍仅 HTTPS 公网。 |
| ctx.secrets | secrets | 插件命名空间密钥（host secrets 存储，不写 localStorage）；get 返回 string 或 null；set/remove 返回 boolean。 |
| ctx.process.spawn / kill | process.spawn | 仅 v2；只允许启动 manifest.binaries 声明的包内二进制，校验 sha256、平台与包内路径；不走 shell、cwd 固定 plugin-data/<slug>/、最小环境变量；spawn 返回 { pid, binary, path }，kill(pid) 只能结束本插件进程；参数最多 32 项、每项 ≤2048 字符；不提供 stdout/stderr 回调；禁用/卸载时宿主结束该插件进程树。ctx.process.exec 未实现（见 §18）。 |
| ctx.market | market.sources | addSource({ name, url }) 返回 { source, sources }；id 由宿主生成（**不要传入/假设自定义 id**），移除时使用返回的 source.id；removeSource(id) 只能移除自己的源；listOwnSources() 返回 { sources }；HTTPS-only、无凭据、每插件最多 8 个、不能覆盖已有源；禁用/卸载自动移除。 |
| ctx.assets.url | 无 | 返回插件包内只读资源的本地 URL；不要拼接客户端安装目录路径。 |
| ctx.hasPermission | 无 | 返回 Promise<boolean>；v2 检查 manifest 声明，v1 恒为 true；用于分支判断，不是安全边界。 |

## 5. ctx.events — Stable

- 仅 v2 提供；事件仅 song-changed / playback-state / progress。未知事件类型或非函数 handler 会抛错。
- on(type, fn) 与 once(type, fn) 返回 unsubscribe；once 在调用前自动退订；插件卸载/禁用时自动退订；handler 同步调用，异常被捕获并记录。
- 时机：song-changed 来自共享快照轮询（约 0.5s 粒度）；playback-state 优先由原生 playstate 即时同步，回退约 0.5s；progress 播放中由原生 playprogress 驱动并约 **250ms 节流**，原生事件不可用时回退 getPlayedTime 轮询约 **1Hz**；seek 会立即发出校准后的 progress。**不是逐帧/采样级精确事件**。
- 首次进入页面或加载插件时，事件不保证重放历史；请结合 ctx.ncm.getPlayingSong() / getPlayingProgress() / getPlaybackState() 读取初始状态。payload 字段见 [api-reference-v2.md](./api-reference-v2.md)。

## 6. ctx.layers — Stable（约定/推荐，不是强制，也不是沙箱）

- 内置层级与 z-index：underlay(-1)、content(1000)、takeover(1500)、floating(10000)、overlay(20000)、modal(30000)、toast(40000)；ctx.layers.mount(layer, node) 返回卸载函数，卸载/禁用时自动清理；ctx.layers.z(layer) 返回数值；未知层级或非元素节点抛错。
- 每层是独立 stacking context，层根固定 position:fixed; inset:0 并挂在 body 末尾；underlay 节点强制 pointer-events:none，其余挂载节点恢复 pointer-events:auto；takeover 挂载即隔离底层原生内容（visibility:hidden!important + aria-hidden + inert，保留原生页头/页脚与主页面 chrome），卸载恢复。
- **约定性质**：这是推荐的稳定叠放顺序，**框架不强制禁止插件直接写 z-index 或把节点挂到 body**，也无法阻止绕过；异常插件仍可破坏层级。请按约定使用，不要宣传为沙箱。v1 插件不受此约定约束。

## 7. ctx.theme — Stable（theme 槽位）

- 仅 v2 且 manifest 的 slots 含 theme（含 combo；只写 type:"theme" 未写 slots 时按兼容映射归一化为 ["theme"]）时提供；其他插件 ctx.theme 为 undefined。
- registerStyle(css, { id })：id 默认 main，仅小写字母/数字/./_/-，长度 1–32；托管 style 节点（data-extrancm-theme-style="<slug>"、data-extrancm-theme-style-id="<id>"）；同 id 重复注册替换旧节点；返回 { id, update(css), remove() }；remove() 后再 update() 会按原 id 重建挂载。
- isActive() / owner() / onOwnerChange(({ owner, active }) => ...)：owner 信号自 0.13.1 起提供；插件加载即成为当前 owner，卸载/禁用释放并通知；运行时槽位守卫加载新 theme 前会先卸载旧 theme。
- 卸载/禁用自动移除该插件全部托管样式并清理同 slug 遗留节点；onOwnerChange 监听自动清理。
- ctx.theme 只作用于页面 DOM/CSS：原生窗口、原生右键菜单（winhelper.popupMenu）不在作用域内；CSS 内容与作用范围由插件负责，ctx.theme 不是 CSS 沙箱。v2 的 `ctx.menu` 仅做 payload 级菜单改写（见 §7.1）。

## 7.1 ctx.menu — Experimental（payload-only，v2 专属）

- 1.1.32 新增；任意 v2 插件可用、无需权限，v1 无 `ctx.menu`。
- 只在显式 `ctx.menu.onOpen(fn)` / `ctx.menu.setIconColor(color)` 后包装 `winhelper.popupMenu`；默认原样透传；不渲染 HTML。
- `onOpen(menu)` 可通过 `hide(id)` / `update(id, patch)` / `addAfter/addBefore/append/prepend` 等改菜单（`id/text/enabled/separator/icon/iconColor/hotkey/children/hidden`）；`iconColor` 用 CSS 颜色（与客户端 `#AABBGGRR` 互转）；`onClick` 项经追加的 `pc-new` namespace `winhelper.onmenuclick` 监听触发，不覆盖页面 `websdk` 的原菜单订阅。
- 限界：原生菜单背景/圆角/字体/复选框等 CSS 不受控；`push_*` 菜单跳过；不处理 `winhelper.updateMenu`；`kind` 为 best-effort；依赖客户端内部 menuclick namespace，属 Experimental（无 Stable 承诺）。
- 共存：1.1.33 起 runtime 加载时先占 channel.call，v1 theme wrapper 在外；已验证 material-u-theme-ncmv3 1.0.8 下 ctx.menu 修改最后生效。自绘菜单的 md3e-glass 会拦截 popupMenu 且不调用原调用，ctx.menu 不参与（菜单由 theme 接管）。
- OO 0.22.4 的 MenuPanel 用 `--menu-fg` 着色、不消费 image_color：`iconColor`/`setIconColor` 在 OO 无可视效果；其它 text/icon path/hide/add/onClick 生效。官方 3.1.44 的 image_color 生效。
- `onClick(info)` 为 `{menuId, actionId, appMode}`（1.1.33 更正：窗口第二参数实际是 appMode，不是 hotkey）。
- 卸载/禁用清理 onOpen 处理器与 onClick 回调；无 handler 时 wrapper 透传原参数。

## 8. ctx.pages（黑胶页 + 主页面 Stable；回退页/回退 back Experimental）

| 能力 | 分级 | 说明 |
|---|---|---|
| current() / onChange(fn) / region('content') / watchRegion('content', fn)（黑胶页与主页面） | **Stable** | 黑胶页状态来自 store page:vinylPage（opening/opened/closing/closed；closing 仍为 open:true、source:'vinyl'）；主页面取可见 #page_pc_* 容器；常规约 100ms 刷新，opening/closing 期间约 16ms 刷新 region；watchRegion 首次立即回调；region 仅支持 content；只读快照/回调副本。 |
| mount(node, { area, layer, isolate }) | **Stable** | area 仅 content；layer 为 content 或 takeover；自动跟随 region 几何；takeover 默认 isolate:true（整层隔离），isolate:'player' 只隐藏原生播放页内容，false 不隔离；返回卸载函数并恢复 inline style；卸载/禁用自动清理。 |
| mount(node, { slot: 'player-content' }) | **Stable 1.0 契约**（覆盖矩阵见 §9） | 仅黑胶页容器可用；只做插入 #vinyl-page-container、隔离原生播放页内容 #page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay、卸载时移除并恢复；不代管布局/chrome；回退页无该容器会抛错，可回退 takeover + region。 |
| back()（黑胶页） | **Stable** | 仅在播放页打开时有效；返回 { ok, method?, error? }：成功 method 为 native-button / native-button-after-wake / escape；失败 method 为 none（未打开）/ failed（未能关闭）/ error。成功时原生页面可能已先开始关闭，成功提示不一定可见；需要反馈请结合 onChange 的 closing/closed。 |
| 回退播放页（source:'page'：旧式/FM/语音可见容器）与回退页 back() | **Experimental** | 黑胶页 closed 时检测可见的 #page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay，归一化为 state:'opened'、source:'page'、pageId；回退页没有统一关闭命令，back() 只尝试 Esc 并等待，失败返回 { ok:false, method:'unsupported' }。3.1.44 真机未实际进入旧式/FM/语音回退容器（仅合成注入验证），一起听/语音/3.1.41 布局未覆盖。 |

**说明**：ctx.pages 的稳定部分是“页面模型 + region + 黑胶页关闭适配 + 黑胶/主页面覆盖”；它依赖客户端 DOM/store 结构，客户端升级后可能需框架适配。若插件必须在旧式/FM/语音/一起听等未覆盖场景工作，应自行 feature-detect 并提供降级（例如回退 takeover + region，或仅依赖原生返回）。

## 9. player-content 最小插槽 — Stable 1.0 契约（黑胶页；覆盖矩阵见下）

**决定**：将 ctx.pages.mount(node, { slot: 'player-content' }) 标为 **Stable 1.0 契约**，而不是 Experimental。理由：1.0 冻结的是**最小 API 契约**（插入容器、隔离原生内容、卸载恢复、随原生动画移动，且框架不代管布局/chrome）；签名与语义简单、可长期保持，player-takeover 2.0.0 与 1.0 已验证路径都依赖它。但**这不等于承诺所有客户端页面/布局都可用**：旧式/FM/语音回退页不走该插槽，未覆盖场景列在下方矩阵；需要跨未覆盖场景的插件仍需降级或自行接管。

**契约**：

- 需要 #vinyl-page-container 存在；节点必须是 DOM 元素，否则抛错；回退页（无黑胶容器）会抛错，可回退到 takeover + region。
- 框架把节点插入 #vinyl-page-container（位于原生 .page-header / .page-footer 之间）、隔离 #page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay（visibility:hidden!important + aria-hidden + inert，MutationObserver 维持）；卸载时移除节点并恢复原生内容。
- 节点随原生容器 translateY 展开/收起动画移动；**框架不写节点几何/尺寸/inset/z-index，不修改原生页头/页脚/底栏/wrapper 样式**；铺满容器、透明化原生 chrome、关闭 backdrop-filter、隐藏底栏、安全区 padding 全部由插件用 DOM/CSS 自行处理。
- 返回卸载函数；插件卸载/禁用时框架也会自动清理。
- **0.14 旧插槽不兼容**：0.14 的 fullBleed / hideFooter 选项已在 1.0 清理中移除，传入会被忽略，不会获得旧的整页/chrome 行为；0.14 时期的 player-takeover 1.0.0 需替换为按 1.0 最小插槽实现的版本（示例 player-takeover 2.0.0+）。

**覆盖矩阵**（截至 2026-12-15；详见 player-takeover-0.14.md、player-takeover-0.13.2.md 与示例 README）：

| 场景 | 状态 | 说明 |
|---|---|---|
| 3.1.44 黑胶页 | ✅ 真机验证 | 1.0 清理后示例以最小插槽验证插入/隔离/恢复、全屏/退出恢复；原生页头/页脚保留。 |
| 3.1.44 窗口全屏 | ✅ 真机验证 | 0.14 记录 + 1.0 示例沿用；原生页头隐藏后示例自行重算安全区。 |
| 3.1.44 FM（漫游） | ✅ 经黑胶路径 | 3.1.44 点击漫游走黑胶页（source:'vinyl'），未走旧式 #page_pc_userfm_songplay。 |
| 3.1.44 旧式/FM/语音回退容器 | ⚠️ 仅合成验证 | 注入可见 #page_pc_voiceplay 验证 source:'page'、region 与 takeover 隔离；真实旧布局未测。 |
| 3.1.44 语音/播客播放页 | ✅ 已核对（1.1.13 后修复） | 播客/语音内容嵌在 #vinyl-page-container 内的 #page_pc_voiceplay；player-content 隔离已覆盖 songplay/voiceplay/userfm_songplay，播放/退出恢复通过（见 compatibility/podcast-voiceplay-isolation-2026-12-23.md）。 |
| 一起听 / 房间播放 | ⚠️ 未覆盖 | 依赖登录态与双端环境，未测。 |
| 3.1.41 | ⚠️ 未重新真机验证 | 早期基线记录不覆盖当前插槽实现；发版前如有条件应补测。 |
| 其他/未来客户端版本 | ❌ 不承诺 | 依赖 #vinyl-page-container、.page-header/.page-footer、#page_pc_songplay / #page_pc_voiceplay / #page_pc_userfm_songplay 等客户端 DOM；结构变化时需适配。 |

## 10. ctx.ncm 播放读取 / 控制 / seek — Stable 契约

- **读取（同步）**：getPlayingSong()（同 song-changed payload，无歌曲 null）、getPlayingProgress()（{ playId, current, position, duration, ratio, updatedAt }，单位秒，无歌曲 null）、getPlaybackState()（{ state, playingState, volume, playId }）。
- **控制（同步返回 boolean，建议兼容 thenable）**：play()、pause()、togglePlay()、next()、prev()；seek(seconds) 合法参数同步返回 dispatch 结果（非法/非有限参数返回 Promise.resolve(false)），自动钳制到 [0, duration]，暂停且无 playId 时可能无效。
- **seek 与进度校准**：优先查找 webpack 模块缓存中的 AudioPlayer.subscribePlayStatus，订阅 seek / playprogress / playstate；找不到时回退旧 legacyNativeCmder 的 Seek / PlayProgress 事件桥。getPlayedTime 在 seek 后仍返回旧时间轴，框架用 offset 校正回读与事件；原生 seek 事件先于 store 快照切换时记录 pending target，待回读/快照追上后校准。
- **契约与风险**：API 签名、字段、权限（无额外权限）与返回值语义属于 Stable；但数据来自客户端 store/DOM/内部 AudioPlayer，**客户端版本覆盖不是无限承诺**：3.1.44 已真机验证进度条拖动、暂停中拖动、恢复播放与自绘 seek；一起听/3.1.41 未覆盖；播客/语音页已于 1.1.13 后修复并核对；客户端内部结构变化时由框架做兼容修复。
- 完整 ctx.ncm 方法表见 [api-reference-v2.md](./api-reference-v2.md)。

## 11. ctx.ncm 旧 v1 方法 — 高风险 / 不承诺

以下 ctx.ncm（即 betterncm.ncm 原对象）的 v1 表面**不纳入 1.x 稳定承诺**，可能随客户端/内部实现变化失效：

- 低层逃生口：dispatch(type, payload)（直接 dva store dispatch；store 未找到返回 false）、call(...)（透传 window.channel.call）。
- 内部探测：findApiFunction / searchApiFunction（window + webpack 模块缓存扫描，约 40ms / 2500 次预算）、findNativeFunction（扫描对象函数源码）、searchForData（占位，恒返回 null）。
- 客户端私有/原生通道：lyrics.*（依赖 legacyNativeCmder 与桌面歌词窗口状态；color/font/topMost 等命令在桌面歌词未激活时可能返回 false）、openUrl（os.navigateExternal）。
- 其他 v1 别名/版本读取：getPlaying、getNCMPackageVersion/getNCMFullVersion/getNCMVersion/getNCMBuild 等。

使用建议：优先使用 ctx.ncm 正式播放方法、ctx.events 与 v2 托管 API；需要上述能力时先做能力探测/异常处理；若依赖它们维持业务，考虑保持 manifest_version: 1（v1 信任模式，但同样不承诺跨客户端）。v2 兼容桥守卫对 ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData 首次调用会给开发者控制台提醒（见 §12）。

## 12. v2 兼容桥守卫 — Stable 契约（非沙箱；blocked/warn 策略）

- v2 插件通过词法作用域拿到的 betterncm / betterncm_native / betterncmFetch / require('betterncm') 由守卫提供；v1 插件不走守卫、行为不变。require 仅支持 'betterncm'。
- **放行**：betterncm.ncm 播放/歌词/控制、services、utils、app 信息/只读方法（含 getBetterNCMVersion、setRoundedCorner 占位等）、dom、h/f（React 就绪后）、require('betterncm')。
- **拦截（block，抛 EXTRANCM_V2_COMPAT_BLOCKED）**：betterncm.app.exec、betterncm.app.openFileDialog、betterncm.fs.*（含 mountFile/mountDir）、betterncm.host.*、betterncm.plugin.*、betterncm_native.fs.*、betterncmFetch。替代写法见 [v2-compat-guard.md](./v2-compat-guard.md)。
- **提醒（warn，首次调用向插件开发者控制台输出 [v2-compat]，不进用户界面）**：app.readConfig/writeConfig/restart/reloadPlugins/takeBackgroundScreenshot、ncm.dispatch/call/findApiFunction/searchApiFunction/findNativeFunction/searchForData、betterncm_native.app.restart/reloadIgnoreCache。
- **稳定承诺**：blocked/warn/放行三类策略、错误码 EXTRANCM_V2_COMPAT_BLOCKED 与“首次提醒不刷屏”在 1.x 内保持；安全修复可能收紧明显绕过（会在 CHANGELOG 说明），但不会随意把已放行的安全能力改为拦截。
- **非沙箱**：直接访问 window.betterncm、window.betterncm_native、window.betterncmFetch、window.__EXTRANCM_CONFIG__、legacyNativeCmder、channel.call、DOM 等仍可绕过；ctx.ncm / ctx.services 是原始对象别名，不经过守卫。安全底线是只安装可信插件与来源审查。

## 13. config.page — Stable 协议 + UI 隔离边界（非完整安全沙箱）

- **协议 Stable**：extrancm:init（{ plugin:{slug,name,version}, config, locale:'zh-CN', theme:'dark', colorScheme:'dark' }；locale/theme/colorScheme 当前固定值，不随管理器主题/语言变化）、extrancm:ready（5 秒内必须发送，否则加载失败可重试）、extrancm:save（发送完整配置对象，整体替换；管理器校验来源 iframe、普通对象、序列化大小 ≤256KiB）、extrancm:notify（level error/warning/info/success；warning 以 info 呈现，文本截断 1000 字符）。
- **布局 Stable**：只声明 config.page 且无 config.schema.properties 时管理器提供完整右侧内容区（外层不滚动、无 Card，padding/滚动由页面负责）；同时声明 schema 与 page 时管理器优先渲染 schema。页面加载有 12s 超时与错误重试。
- **隔离边界**：iframe sandbox="allow-scripts allow-forms allow-modals"（无 allow-same-origin，无 host token）；管理器仅接受当前 iframe contentWindow 的 postMessage；/local/** 响应带 CSP：default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; media-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none';（因此页面不能联网、不能嵌入外部 frame；需要联网时由客户端插件按配置调用 ctx.http.fetch）。
- **不是完整安全沙箱**：它隔离的是配置页 UI 与管理器页面；插件主代码仍在客户端页面上下文运行（非沙箱）。不要用 config.page 处理密钥明文展示或不可信远程内容。详见 [config.md](./config.md)。

## 14. client.launch — Stable（白名单受控启动参数）

- 权限 client.launch；manifest client.launchArgs 只允许白名单 flag（当前仅 --force-device-scale-factor=<0.5–3>），最多 8 项；无权限或非法参数校验失败。
- 只作用于 ExtraNCM 启动的客户端；启动时只收集**已启用、通过校验、声明权限**的 v2 插件参数；禁用/卸载后不再应用。
- 冲突：插件详情页展示“与 X 冲突；客户端启动时只应用先声明的值”；实际启动按扫描顺序**先声明者胜**，后续冲突值被忽略并写 host 日志；不进行安装/启用前阻断。
- 插件不能通过 v2 API 杀客户端、创建快捷方式、写客户端安装目录或修改 cloudmusic.exe；需要重启时走宿主受控重启流程。详见 [spec-v2.md](./spec-v2.md) §5.1。

## 15. helper overlay / FFT / PCM 流 — Stable 契约（helper 可选；overlay page 多 owner、旧文本单实例；FFT 多订阅共享采集；PCM 流新增；能力不承诺）

- **可选**：helper 未构建/未运行/缺失时，overlay 调用 reject，ctx.audio.openFFT resolve 为 { available:false, error, close }；插件必须降级。系统输出采集要求 32-bit float 格式；进程 loopback 内部使用 16-bit PCM 44.1kHz 立体声并转为 float32 供 FFT。进程 loopback 不可用/失败时按回退规则降级为系统 loopback，不视为 helper 缺失。
- **v2 暴露范围**：ctx.host.overlay 提供 showText(text, options) / update(text, options) / hide() / close()，以及 showPage(options) → OverlayPageHandle（update / setBounds / setOpacity / setClickThrough / hide / show / close）；页面经 window.extrancmOverlay.onData(data) 接收 host→page 数据，window.extrancmOverlay.postMessage(payload) 发 page→host 数据（插件侧 handle.onMessage(fn) 接收，返回 unsubscribe），可选 ready() / close()；handle 另有 onReady()/onClosed(reason)/onError({message})，状态粘性补发。overlay.show 与 overlay.setClickThrough 顶层 RPC 仅 v1/底层存在（页面 handle 有同名控制方法）。被识别的 v2 插件只能调用 overlay.*；app.captureScreen 等其它 helper 能力只由 host 内部或 v1 原始通道使用。
- **overlay：page 多 owner + 旧文本单实例**：`showPage` 支持多个插件并发，每个 owner 最多 4 个、全局最多 8 个活跃 page 窗口；page 窗口可与 legacy 文本 overlay 共存。每个 handle 带独立 `id`，消息与生命周期按窗口隔离；handle 控制方法（update / setBounds / setOpacity / setClickThrough / hide / show / close）按 owner 校验，其它 owner 不能修改/关闭。legacy 文本 overlay（showText / update / hide / close，及底层无 id overlay.show / overlay.setClickThrough）仍是单实例：已有文本 owner 时，其它 owner 调用 showText / update / hide / show / setClickThrough 这些无 id 文本方法（含 update）会被拒（“helper.overlay 正被插件 X 占用”）；无人持有文本 overlay 时 update() 可创建/占用（沿用旧 EnsureOverlay 语义）；无 id 的 hide/show/setClickThrough/update 只作用于文本 overlay（page 控制走带 id 的 handle 方法），hide() 不释放文本 owner；无文本时 hide()/setClickThrough 不创建、不占文本槽（no-op），update()/show() 无人持有时可创建/占用；无 id 的 close() 只关闭自己的文本 overlay 与自己的 page 窗口，不影响其它 owner；插件卸载/禁用/页面重载只清理自己的资源。v1 原始 overlay 通道（无插件身份）在存在任意 v2 overlay text/page owner 时被拒绝，否则保持 legacy 行为。helper overlay 事件保留 `ownerSlug` / `windowId`，`overlay.closed` 新增 `ownerRemaining`（该 owner 剩余 page 窗口数）。`/api/helper/status` 的 `owners.overlay` 为 `{ text: string|null, pages: { [slug]: count }, pageCount }`。
- **FFT 多订阅契约**：`openFFT({ bins, fps, source, onData, onError?, onClosed? })` 不再有单实例占用错误；多插件、同插件多次调用可并发订阅，各自获得唯一 `streamId`。返回 `{ available, streamId, bins, fps, sampleRate, channels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close }`；helper 不可用/启动失败时 resolve `{ available:false, error, close }`。`onError` 在流中断/终态错误时触发一次，`onClosed(reason)` 在关闭时触发一次（`'plugin'`/`'error'`）；`close()` 幂等；`getSnapshot()` 返回最近一帧 `{ bins, meta }` 副本或 null。`meta` 在 `{ at, sentAt, receivedAt, streamId }` 基础上增量提供 `seq`、`sampleRate`、`channels`、`sourceUsed`、`fallback`、`fallbackReason`（helper 0.6.0 提供采集侧 `at`/`seq`；旧 helper 回退 host 时间/`null` seq）；host 按 `seq` 去重（旧 helper 退回 `at`）。`source` 仅接受 `'netease'`/`'system'`，其它值 reject。所有订阅共享一路 helper 采集：采集配置 = 活跃订阅请求的最大 bins（≤256）/ 最大 fps（≤30）；新订阅需要更高配置时 host 以更高配置重启采集；单个订阅离开不收缩配置，直到所有订阅停止；每个订阅按请求 bins 平均降采样、按请求 fps 节流。`close()` / 插件卸载 / 禁用 / 页面重载只移除该订阅，最后一个订阅离开停止采集。bins 8–256（默认 64）、fps 1–30（默认 20）、固定 1024 点 FFT、对数幅度 0–1；默认只返回 FFT bins，不返回原始 PCM；无输入源/设备选择。页面经 SSE `/api/audio/fft/stream` 接收（非轮询）：必须带 capability token 与 `streamId` 查询参数，只能订阅自己的 stream；SSE 数据含 `streamId` 且按订阅 fps 调度推送降采样后的 bins；订阅失效/不属于该插件时发送终态错误帧并结束流。
- **FFT 采集源与进程 loopback**：`source:'netease'`（默认）尝试 Windows Application Loopback Audio Capture 捕获 `cloudmusic.exe` 进程树（包含目标进程树），其它应用音频被排除；官方最低要求 Windows 10 build 20348（Windows 11 / Server 2022+）；更旧 Windows、缺少客户端/PID、PID 不存在或不可验证（存活校验失败）、激活或采集失败时回退全系统 loopback（不会把未验证 PID 当作 netease 成功）；`source:'system'` 显式捕获全系统输出（之前的行为）。start/read 结果带 `source`（请求的逻辑 source）、`sourceUsed`（实际来源 `netease`/`system`）、`fallback`、`fallbackReason`。采集源按逻辑 source 判断：已有采集以逻辑 source X 运行时，新订阅请求不同 source 得到 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`（例如 `netease` 已回退 `system` 时请求 `system` 仍冲突）。限制：只捕获目标进程树；目标没有活跃渲染流时输出静音；独占模式/受保护流可能无法捕获；客户端重启后 PID 变化：当前**未实现自动重绑**；进程 loopback 采集失效时，进行中的音频流会收到终态错误（`onError(error)` + `onClosed('error')`，若 SSE 已结束也可能先收到 `available:false` 帧），插件应重新调用 `openFFT`/`openStream` 或降级（`source:'system'` 不受客户端重启影响）。host 传 cloudmusic PID 列表，helper 解析根进程树。
- **状态**：`/api/helper/status` 的 `owners.audioFft` 为 `{ subscribers: [{ streamId, slug, bins, fps, source }], capture: { bins, fps, source } | null }`（`source` 为请求的逻辑 source）；`/api/audio/fft/status` 含 `subscribers`、`capture` 与最新帧状态（`latestAt` / `latestSeq` / `latestAge` / `latestError`），其中 `capture` 另带 `sourceUsed` / `fallback` / `fallbackReason`。
- **PCM 流契约（`audio.stream`，新增）**：`ctx.audio.openStream({ channels?, chunkMs?, source?, onData, onError?, onClosed? })` 提供共享采集的处理后 PCM（Float32LE、-1..1、mono 或 stereo 交错、不重采样；`sampleRate` 为实际采集采样率；`chunkMs` 20–250，实际 `frames` 见 `meta`）；不返回宿主计算好的波形/RMS/节拍。返回 `{ available, streamId, channels, chunkMs, format:'f32le', sampleRate, captureChannels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close }`；helper 不可用/启动失败 resolve `{ available:false, error, getSnapshot, close }`。`meta` 为 `{ at, sentAt, receivedAt, streamId, seq, sampleRate, channels, frames, sourceUsed, fallback }`；`getSnapshot()` 返回最近 `{ pcm, meta }` 副本或 null；`onError`/`onClosed` 各一次、`close()` 幂等；`channels` 仅 1/2、`source` 仅 `'netease'`/`'system'`，其它值 reject。与 `openFFT` 共享 helper 采集与逻辑 source 仲裁（跨 FFT/PCM 冲突报 `audio.stream`/`audio.fft` 正在以 X 模式采集）；PCM 采集配置取活跃 PCM 订阅 max channels/min chunkMs，只升不降直到全部订阅停止；每订阅队列有界、慢消费者丢旧块；插件卸载/禁用/页面重载只移除自己的订阅；PCM 与 FFT 共用采集，客户端重启/采集中断同样通过 `onError`/`onClosed('error')` 通知（当前不自动重绑，需重新 `openStream`）。需要独立权限 `audio.stream`（可捕获原始音频，安装/授权提示需与 `audio.fft` 区分）；helper 0.6.0 提供 `audio.pcm.start/read/stop`。
- **能力不承诺**：helper 是可选伴生能力，不承诺任意系统代理、任意进程/设备音频捕获（仅网易云进程树与系统输出两种 source）、进程 loopback 在所有 Windows/受保护/独占流场景生效、超过每 owner 4 个/全局 8 个 page 窗口、PCM 流多订阅间逐样本对齐/低延迟/不丢块、设备选择、复杂非对齐跨屏布局等；页面 x/y/width/height 按 DIP、helper 以 per-monitor-v2 DPI awareness 按目标显示器换算（常见相邻混合 DPI 布局有合成单测；多屏尚未实机复核），透明/置顶/点击穿透以实机 Windows 验证为限；完整能力与限制见 [helper.md](../framework/helper.md)。

## 16. client.hijack — 高风险 / 不承诺（版本耦合）

- v2 插件声明 hijacks 必须同时声明权限 client.hijack，否则校验失败/规则被忽略；v1 历史行为继续（仅提示权限）。
- 安装/更新时显示高风险警告；安全模式禁用 hijack；应用/失败记录可在 /api/hijacks 与诊断查看。
- 规则按客户端版本区间与 URL/模块匹配，依赖客户端内部脚本结构；**规则不保证跨客户端版本生效**，客户端更新后可能失效甚至需改写；1.x 不承诺 hijack 规则兼容性。优先使用正式 ctx.* API；必须使用时自行维护版本矩阵与失败降级。

## 17. 0.x v2 无兼容承诺

- **1.0 是 v2 兼容承诺起点；0.x 的 v2 属于内部实验期，不保留旧选项/旧框架兼容分支**。0.x 时期写成的 v2 插件升级到 1.0 前需按 1.0 文档核对并重测。
- 已移除的 0.x v2 示例：
  - 0.14 player-content 的 fullBleed / hideFooter 选项与框架代管 chrome 行为 → 1.0 仅保留最小插槽（§9）；
  - 更早的重复封装 ctx.host.netFetch 已移除（使用 ctx.http.fetch）；
  - 0.x 的 ctx.pages 回退页/挂载细节、ctx.theme owner 信号等以 1.0 文档为准。
- v1 插件兼容层继续保留；不受“0.x v2 无承诺”影响（但 v1 自身仍是信任模式，且客户端内部耦合能力不承诺）。

## 18. 明确不提供 / 不实现

- native DLL 插件与 native_plugin.*；2.x 客户端；macOS/非 Windows 客户端。
- 修改/替换客户端本体、安装目录、exe/dll/资源、更新器；下载安装包做降级/重装；占位阻止更新；杀客户端替换二进制后重启；让插件自行决定客户端版本（含 DowngradeOK 类行为）。
- 任意命令执行：ctx.process.exec 未实现；process.download-exec 永久禁止；v2 不提供 app.exec（守卫拦截，仅 v1 保留）。
- 通用文件挂载：v2 不提供 mountFile/mountDir；仅 ctx.fs（plugin-data 隔离）与 ctx.fs.pickFile（用户主动选择单文件副本）；不支持目录选择。
- 安全沙箱/强隔离：不提供 v2 运行时沙箱、插件间隔离或 DOM 隔离保证；config.page 只是配置 UI 隔离；ctx.layers 只是层级约定；权限与守卫不是安全边界。
- helper 通用系统代理：任意命令、注册表/开机启动/计划任务、输入 hook、窗口注入、网络监听、任意进程/设备级音频捕获（仅提供网易云进程树 loopback 与系统输出两种 source）、原始 PCM、第二套托盘/热键实现。
- 原生菜单 CSS 主题化（背景/圆角/字体）与自绘菜单渲染；1.1.32 的 `ctx.menu` 只做 payload 级改写（可 add/hide/icon/icon color），不能改这些 CSS；深色背景与原生浅色菜单的协调仍需插件自担。
- v2 旧版 onConfig 配置页（忽略并提醒，渲染器拒绝）；v1 保留。
- 市场强制安装/更新/卸载（force-install / force-update / force-uninstall）；app.crash 真正崩溃（保留 no-op）；ncm.searchForData 深层搜索（占位返回 null）。
- 客户端更新策略/插件自动更新客户端；通用“静默写任意管理器配置”API。
- 跨客户端版本保证 hijack 规则、内部探测、原生 lyrics 命令或未覆盖页面布局。

## 19. 1.x 兼容承诺、弃用与新增字段规则

1. **冻结范围**：1.0 冻结 v2 API 2.0 与本文标 Stable 的契约；1.x（1.0.x / 1.y.0）只做安全与兼容修复，不新增破坏性功能；新增能力必须可选、不改变既有行为。
2. **Stable 承诺**：已发布 Stable 方法的签名、参数顺序、返回字段/类型/语义、权限要求、manifest 校验语义、生命周期回调参数顺序与主要时序保持向后兼容；结果对象可**新增可选字段**，枚举/状态/事件可**新增取值**，不删除、不改名、不改变已有字段含义。
3. **新增 manifest 字段**：必须可选；缺省时行为与 1.0 一致；存在时校验非法值；新权限必须显式声明并纳入安装/更新确认；新槽位/新事件/新层级必须可选且不导致既有插件被自动停用或行为改变。不要在 1.x 把可选字段改为必填。
4. **新增 API/字段**：只增不改；已有返回对象允许加字段，但不要依赖对象键顺序/严格深比较。新增 ctx 方法不要求旧插件感知。
5. **安全与兼容修复**：可修复权限绕过、守卫绕过、越界、崩溃、客户端适配与数据正确性；可能改变时序、进度频率、边界校验或未文档化细节，但不得改变 Stable 契约；需在 CHANGELOG 说明。
6. **弃用（Deprecation）**：弃用项在文档与 CHANGELOG 标注，说明替代写法与最早移除版本；1.x 内保持可用（安全原因可缩短并提前说明）；最早在 2.0 移除。1.0 当前没有计划弃用的 Stable API；0.x 已移除项和无承诺项不属于弃用。
7. **Experimental / 高风险 / 不承诺项**：不受上述兼容保证；可在 1.x 内调整/移除，使用方必须做能力检测与降级；不要用它们作为 1.x 稳定契约的依赖。
8. **客户端兼容**：框架 API 稳定不等于网易云客户端行为稳定。3.x 内部结构变化时，依赖客户端 DOM/store/原生命令的能力（ctx.pages 布局、播放进度、ctx.theme 页面样式、ctx.ncm、hijack）可能需要适配；覆盖状态以 [STATUS.md](../STATUS.md) 与 [COMPATIBILITY.md](../../COMPATIBILITY.md) 为准。
9. **版本号语义**：1.0 起运行时版本与框架 package.json 版本一致；betterncm.app.getBetterNCMVersion()、betterncm.version、betterncm_native.app.version() 返回框架版本。
10. **v1 兼容层**：1.x 继续保留 v1 信任模式与既有兼容行为；不承诺 v1 内部探测/原生命令跨客户端版本有效，也不把 v1 行为纳入 v2 稳定分级。
