# 项目进度归档（收尾于 2026-12-08）

## 现在是什么状态

- 阶段：**可运行骨架 + 兼容内核 A1 完成**；后续 A2~A5、管理器产品化未开始。
- 已能跑通：CDP 注入 → 页面运行时 → 本地 host → 插件扫描/执行 → betterncm API 最小集 → 管理面板（开发者用）。
- 已验证的真实插件：
  - `RemoveTrackingAttribute`：加载 + 功能验证通过（分享链接追踪参数被剔除）；
  - `LibEAPIRequest`：加载与导出通过；**插件自身 3.x 启发式失效**（客户端重构了 EAPI 请求实现）；
  - `ActionEnhancement`：加载通过；DOM 部分兼容（分享/搜索可用，音量/评论等旧选择器失效）。

## 运行环境（当前机器）

| 项 | 值 |
|---|---|
| 客户端 | 网易云 3.1.41.205564（官方安装版，CEF 91.0.4472.169） |
| 需要注入时 | `powershell -File poc/restart-debug.ps1`（会以 `--remote-debugging-port=9223` 重启客户端） |
| 正常使用 | 直接启动客户端即可（**不带**调试端口，无任何注入） |
| 数据目录 | `%LOCALAPPDATA%/ExtraNCM`（plugins / plugins_dev / config.json） |
| 骨架启动 | `npm start`（需先有调试端口的客户端；会自动附加） |
| 调试信息 | `runtime/runtime.json`（host 端口 + token + cdp 端口 + 数据目录） |

## 已完成清单

- [x] P0 可行性验证：CDP 注入、document-start、页面信息、截图（3.1.37/3.1.41 均验证）
- [x] 最小骨架：host 本地服务（随机端口 + token）、loader 附加/重连、页面运行时与 Shadow DOM 面板
- [x] 插件扫描：`.plugin` zip + `plugins_dev` 目录 + manifest 校验 + 坏包错误上报
- [x] 插件执行：`plugin` 上下文、`onLoad`/`onConfig`/`onAllPluginsLoaded`、`mainPlugin`、`getConfig/setConfig`、`loadedPlugins`、错误隔离
- [x] `betterncm` API 最小集：fs / app / ncm / utils / dom / h·f React 桥 / `betterncm_native` 同步桥（部分能力为类型正确的占位）
- [x] `findApiFunction`：window + webpack 模块缓存扫描，字符串/谓词双模式，带 40ms 预算（实测亚毫秒~10ms）
- [x] webpack `__webpack_require__` 捕获（dummy chunk，一次/页面）
- [x] 崩溃监测（`Inspector.targetCrashed` 日志）
- [x] 兼容基线 / 真实插件记录 / 事故规则文档

## 已知问题与风险

1. **LibEAPIRequest 无法在 3.1.x 工作**：特征串只存在于模块工厂源码，不再作为导出函数暴露；需要插件侧更新，框架不应写死特判。
2. **DOM 类插件部分失效**：2.x 选择器大量消失（音量、评论等）；需要 A3 选择器适配层。
3. **播放状态 API 未实现**：`getPlayingSong`/`getPlaying` 目前返回 null（A2 任务）。
4. **未实现**：hijacks、startup_script、native_plugin、fs.mount*、fs.unzip、app.exec、截图。
5. **两次渲染进程崩溃**均由开发期无界扫描引起（详见 `docs/incidents.md`），规则：页面侧扫描必须非递归 + 有预算。
6. **管理器仍是页面内面板**，尚未拆分为独立窗口；UI 组件库/设置页 schema 未开始。

## Phase F 进度（2026-12-08 更新）

- [x] F1 治理：LICENSE / NOTICE / CONTRIBUTING / CODE_OF_CONDUCT / SECURITY / DCO / 模板 / CHANGELOG / .editorconfig
- [x] F2 工程底座：页面运行时拆分为 ESM 模块 + esbuild 构建（带执行守卫）+ node:test 单测（6 个）+ GitHub Actions CI
- [x] 运行时模块化：core / webpack / betterncm / plugins / ui / index；构建产物 build/runtime.js（不提交）
- [x] 真实客户端回归：3.1.41 上注入、面板、3 个插件加载、findApiFunction 均正常
- [x] F3（第一版）适配数据 + 兼容脚本：data/selectors.json（probes/aliases）、data/client-matrix.json、scripts/compat.mjs（npm run compat，生成 docs/compat/ 快照）
- [ ] F3（剩余）：hijacks 数据、compat 结果自动并入矩阵、选择器巡检等待页面稳定/路由差异
- [ ] F4 插件 SDK：类型定义 + 插件开发指南 + 迁移说明
- [x] F5 客户端托管服务实验：托盘/热键/通知全部可用（结果见 docs/services-probe.md），确认使用 legacyNativeCmder 高层 API，无需桌面壳

## 兼容内核进展（2026-12-08）

- [x] **startup_script**：document-start 注入、先装 betterncm 再执行、只注入启用插件；真机验证时机与全局正确
- [x] 研究：播放状态（docs/playback-state.md）与 hijacks 路线（docs/hijacks-plan.md）已侦察完成
- [x] A2 播放状态：真机实验完成（__autotest__ 不存在；fiber store 可行；Fetch 不能拦截 orpheus 但 Network 可读正文）
- [x] A2 实现（第一版）：同步 `getPlayingSong/getPlaying`（store 缓存）+ play/pause/togglePlay（真机验证）
- [x] A2 进度：`getPlayingProgress()` 用 `audioplayer.getPlayedTime` 每秒轮询；事件 `PlayProgress` 已验证存在但注册时机不稳，暂作备选
- [x] B 层规划：docs/host-services-plan.md（桌面歌词悬浮窗/SMTC/Discord/Steam/音频）
- [x] `fs.mountFile/mountDir`：同步返回 host 挂载 URL（token 内嵌），页面可加载本地图片/字体/CSS；文件访问限制在数据目录/插件目录；真机验证（图片 1280x900 加载成功、mountDir 读 CSS 200、越权路径 404）
- [x] 插件热启用/禁用：运行时 4s 轮询差异，动态 load/unload；cleanup tracker 清理定时器/监听器/原生订阅/head 节点；新增 `plugin.onUnload/onDisable`；真机验证禁用/启用无需重载页面
- [x] B 层 P1：csc 编译 WinForms 伴生助手（透明置顶悬浮窗）+ host JSON-RPC + 页面 `betterncm.host.overlay.*`；真机桌面截图验证
- [x] 管理器宿主迁移：WebView2 独立 EXE（WinForms，MinimumSize 1000×660、单实例），取代 Edge app 窗口；新增 `npm run build:manager-host`
- [x] 客户端内插件面板修复：补 `RUNTIME_VERSION` 导入，修复面板「连接失败 / RUNTIME_VERSION is not defined」；面板文案更新为当前功能说明
- [x] 新插件规范：docs/plugin-spec.md（v1 兼容 + v2 manifest/lifecycle/permissions/config.page）；扫描器已接受 manifest_version 2
- [x] 诊断页：管理器「诊断」页展示运行时/客户端/Hijack/插件/助手/管理器/热键状态，host 提供 /api/diagnostics
- [x] 全局热键：helper 用 RegisterHotKey 注册 Ctrl+Alt+Shift+M，客户端失焦时也能打开并置顶 WebView2 管理器
- [x] 管理器 UI 修正：统计卡固定 4 列（不再窄屏重排）、移除表格无用横向滚动条
- [x] 管理器尺寸：默认即最小 1160×720（逻辑，保证头部单行）；刷新/重启/重载按钮固定宽度，loading 不挤压布局
- [x] 管理器最小化恢复：WebView2 在 restore 时强制重绘，快捷键唤起不再灰屏
- [x] 管理器响应式：窄窗口头部换行/隐藏安全模式文字、统计卡 2×2、表格横向滚动；最小窗口 1000×660（PowerShell watcher 强制）
- [x] 市场默认源改为 BetterNCM 官方 Packed-Plugins（93 个插件），保留 unpkg 与 v3 社区镜像
- [x] 管理器首次打开置顶：只在窗口出现前重试，窗口出现后立刻停止聚焦，避免用户切走后被反复抢前台
- [x] 管理器首次打开置顶：spawn Edge 后轮询聚焦（CLI 同步等待，host 异步重试），解决第一次出现在客户端后面
- [x] 管理器窗口复用：已有同 URL 窗口时直接 Win32 置顶聚焦，不再关闭重开（CLI/host API/快捷键一致）；host 重启导致 token 变化时才重建
- [x] 管理器窗口单例：绝对 profile 路径 + 清理 Singleton 锁 + 打开前关闭并等待旧窗口消失（host API/CLI 一致）；重复打开验证只剩 1 个窗口
- [x] 生命周期解耦：host 单例常驻；客户端退出只停注入、管理器保持可用；空闲超时回收；`npm run manager` 独立于客户端；`npm start` 仍自动拉起客户端
- [x] 框架进程清理：`npm run manager` 检测多个遗留框架（保留活动已连接框架）；`npm run stop` 清理全部 src/main.mjs 进程
- [x] 管理器入口修正：焦点在客户端时用 DOM keydown 兜底打开管理器（已验证）；客户端窗口置前脚本修复（Win32 AttachThreadInput/SetForegroundWindow）
- [x] 管理器全局热键入口：默认 Ctrl+Alt+Shift+M，可在「设置」页配置，客户端内 5 秒生效；真机模拟按键成功打开管理器
- [x] 市场安装→权限确认闭环：安装提示待授权、自动打开详情、市场「待授权/授权」入口
- [x] 权限模型 v1：manifest.permissions 声明、管理器逐个授权、net.fetch/secrets/helper.overlay 强制检查；真机验证拒绝→授权→放行
- [x] 市场增强：依赖递归安装、成环/缺失中止、主题互斥（旧主题移到 _uninstalled）
- [x] 插件市场 v1：兼容 BetterNCM PluginMarket `plugins.json`、源管理、索引缓存、安装/更新/卸载（sha256/size 校验、备份/回滚）；管理器市场页真机 UI 验证；安装流水线单测通过
- [x] `host.net.fetch` 受控网络代理：https-only、公网 IP/DNS 校验、重定向逐跳校验、超时/大小限制；真机验证（GitHub API 200，localhost/http 被拒）
- [x] `host.secrets` / `plugin.secrets`：敏感字段存 secrets.json，管理器密码字段、页面/插件 API；host 端点真机验证
- [x] schema 配置页 v1：manifest `config.schema` + host 配置存储 + 管理器表单 + runtime hydrate/config-changed 同步；真机验证配置写入与插件读取
- [x] 插件配置页（兼容层）：管理器触发 → host 动作队列 → 客户端内渲染旧插件 `onConfig`（Shadow DOM 浮层）；真机验证
- [x] 管理器：插件详情抽屉 + 市场/更新/诊断/设置页面骨架（真机 UI 验证）
- [x] 系统集成边界：Steam/Discord 等由标准插件实现，核心只留通用能力口（docs/system-integrations.md）
- [x] 官方歌词控制 API（`betterncm.ncm.lyrics`）：slogan/offset/lineMode/horizontal/translate/align/status 等真机验证 true；color/font/topMost 需桌面歌词窗口激活（返回 false，已记录）
- [x] **真实插件验证**：RefinedNowPlaying 3.0.2 从市场安装 → 两条 builtin hijack 应用 → 页面正常、rnpDispatchHook/onProcessLyrics 存在、无失败提示；测试后已卸载
- [x] 配置页定位：旧 onConfig 作为兼容适配层（客户端内），新插件推荐 manifest `config.schema` 在管理器渲染；已上报 `hasConfigPage` 供管理器判断
- [x] 主题插件兼容：插件若用 defineProperty 定义 `loadedPlugins[slug]` getter，运行时改用 defineProperty 注册，MaterialYouTheme 现已正常出现在 loadedPlugins 且主题生效
- [x] 插件加载：加载失败错误日志输出到控制台，便于定位
- [x] 插件包静态文件：/local/plugins/<slug>/ 懒解包服务；StyleSnippet editor.html 可访问，editor URL 计算验证通过
- [x] 兼容策略：明确只支持网易云 3.x；2.x 专用/native/未声明 3.x 插件不做适配，市场安装按钮禁用并显示标签
- [x] 未声明 3.x 插件恢复可安装：点击安装先弹「可能不兼容」确认框；「显示不支持插件」只在「全部」标签控制原生插件可见性
- [x] 未声明 3.x 条目按旧插件处理：市场只展示、不提供安装（避免实际是 2.x 的插件被安装）；默认仍只进 3.x 兼容
- [x] 主题矩阵：主题安装互斥正常；回滚主题会残留双主题，已修为回滚时停用其他主题并加单测
- [x] HideLyric 矩阵：插件包内 exe 解包 + pluginPath 指到真实目录；app.exec 启动 daemon 成功，`127.0.0.1:10086/ping` 返回 pong
- [x] 已移除弹窗 popup shim：没有插件实际受益，恢复标准 window.open 行为；拦截 /local/ 的 window.open，改为内嵌 iframe，并给插件页注入 window.opener=window.parent；直接调用可加载 editor.html
- [x] StyleSnippet 矩阵：补 APP_CONF 后配置 UI 正常渲染；editor.html/URL 正确，但 CEF 拦截 window.open，编辑窗口暂不可用
- [x] 注入启动优化：页面仍在启动时跳过无意义的 hijack bootstrap reload，只在页面已渲染/旧 runtime 时重载；连续两次客户端 stop/start 后 hijack 仍一次应用成功
- [x] 剩余兼容/体验：fs.unzip 实现并加单测；配置表单支持 group/section 分组与重置默认值；host 增加休眠/长时间挂起检测日志；smoke 增加 runtime-report 断言（15 项）
- [x] 管理器布局：侧栏/顶栏固定，只有中间内容区独立滚动；内容区内部保持 max-width 居中
- [x] 配置页改为全宽主从结构：配置主页全宽插件列表；点配置后整个内容区给插件，顶部 ← 返回回到配置主页（不再边栏套边栏）
- [x] 细节修正：去掉「依赖关系」标题只留依赖行；修复预览 API 结果未解包导致全部预览失败
- [x] 插件详情底部增加卸载按钮（带确认，依赖保护仍生效）；市场卸载同样加确认
- [x] 卸载默认永久删除插件文件；开发者可在设置开启「保留 _uninstalled 备份」；单测覆盖
- [x] 单主题约束：启用主题自动禁用其他主题；市场安装主题前提示将被禁用的现有主题；插件页检测多主题同时启用
- [x] P0 市场安全：安全更新判定（3.x 已安装不自动更到索引未声明目标）、源冲突拒绝覆盖、安装前依赖/来源预览确认、索引未声明标签
- [x] 官方 v1.0.8 主题设置菜单在 3.1.41 无法渲染（onConfig 依赖的 #md-theme-setting-btn 缺失），回退到可用的 v1.0.4 兼容构建；旧版 BetterNCM fs 路由补 BETTERNCM_API_KEY 认证与 snake_case 端点
- [x] 主题去 repack：卸载自定义 MaterialYouTheme 1.0.4，安装官方 material-u-theme-ncmv3 v1.0.8；消除市场误报“可更新到 2.9.0”的问题
- [x] 删除无用兼容：popup-shim、/local 的 window.opener 注入、旧 DOM 垫片；保留 APP_CONF/loadedPlugins/文件路径等通用能力
- [x] 官方 RNPNext：卸载旧 LyricBar 与 repack RNP，安装官方 RefinedNowPlayingNext 3.0.2；删除 DOM anchor 垫片；hijack 1 条规则生效，smoke 15 项通过
- [x] 移除旧兼容缠绕：卸载 repack 的 RefinedNowPlaying 与旧 LyricBar，安装官方 RefinedNowPlayingNext 3.0.2；删除 #main-player DOM 垫片，LyricBar 待其自身更新
- [x] 依赖关系上移：详情顶部独立「依赖关系」区块，不再埋在元信息底部；市场预览图改由 host 代理为 data URL，WebView2 进程失败自动 reload
- [x] 市场预览兜底：有图显示图，无图有描述显示文本预览，无图无描述显示灰色禁用预览按钮
- [x] 市场排序：筛选栏增加默认/名称 A-Z/版本从新到旧/已安装优先，不持久化
- [x] 市场筛选收尾：类型/兼容性选项实时计数，筛选无结果显示空状态与重置；筛选条件不做持久化
- [x] 权限安装/更新回归：market plan 带出 permissions/installedPermissions/addedPermissions；本地 install-local 前 inspect-local；market 单测新增权限计划断言；npm test/smoke 通过
- [x] 插件详情滚动跳动：根因是 Drawer autoFocus 聚焦内部元素触发滚动；改为 autoFocus=false，移除 afterOpen/key 临时重置
- [x] v1 onConfig 主题：配置浮层使用客户端 body 背景/文字色，修复浅色主题下控件文字不可见
- [x] v1 插件 CSS：运行时自动注入 index.css/style.css/styles.css；修复 BGEnhanced 背景/设置样式
- [x] v1 兼容测试：30 个 BetterNCM 3.x 插件加载通过；发现并修复“启动后安装 RNP 时 hijack 断点未刷新”框架问题
- [x] config.page ready 握手：5 秒未 ready 显示错误；示例 settings.html 已更新
- [x] Windows CI：manager-host / helper 构建接入 GitHub Actions
- [x] 自动恢复计数：客户端稳定 5 分钟后重置
- [x] v2 能力票据：ctx 调用携带 ticket，host 校验 slug+声明权限；v2 调用 v1 兼容 `/api/app/exec`、`/api/fs` 会被拒绝；v1 通道保持
- [x] 安全/健壮性修复：安全解压上限（数量/单文件/总量/路径）、`/local`+`/ui` 路径包含校验、市场安装失败回滚、文档状态同步
- [x] 开发监听启动抖动：按文件 mtime 忽略 fs.watch 启动时回放的旧事件，避免刚注入就多一次重载
- [x] 项目定名 ExtraNCM：包名/管理器/助手/数据目录/运行时全局/header/配置页协议/manifest engine 全量改名；数据目录改名，不保留旧 header/协议/engine 别名
- [x] config.page 硬化：CSP/nosniff/no-referrer；iframe HEAD 预检 + 12s 超时 + 错误重试；save 大小/类型校验；本地配置页资源签名失效
- [x] 客户端生命周期加固：启动前等待旧 cloudmusic 退出；并发 client/start 拒绝；reload 与启动互斥；loader 附加失败回收 CDP 并退避重试；自动恢复上限 2 次
- [x] 市场计数修复：Tabs 计数改为按类型/兼容性/搜索统计，不受当前选中 Tab 影响；已安装 Tab 下全部仍显示 85
- [x] 市场对齐修复：自定义 td padding 只改了内容侧，header 内层仍是 16px；移除 padding 覆盖后表头/内容重新对齐
- [x] 市场表格微调：预览列 72px 且标题不换行，插件列 292px，各列左对齐
- [x] 市场行操作重设计：安装/更新 + 卸载直接展示，移除单一项「更多」菜单；预览列加宽到 84px
- [x] 市场表格压缩：列宽 64/280/70/90/90/150，默认窗口无横向滚动；搜索框 180px；插件源默认折叠
- [x] UI 调整：市场搜索框固定 200px 保持单行；插件源默认折叠；插件页统计卡去掉“来自已注入客户端”副标题
- [x] 权限模型重构：安装/更新确认声明权限，安装后不手动授权；v2 运行时检查 manifest 声明，v1 只提示不限制；本地/市场安装 prompt，详情只读权限列表
- [x] 权限界面简化：移除应用图标/风险徽章，权限操作使用框架内置 Arco Switch/Button/Alert；权限区与配置页扁平化
- [x] 权限界面重构：配置页应用摘要 + 权限卡片（友好名/范围/风险/状态）、仅权限插件、待授权 alert、全部授权、config.page 权限抽屉；详情只保留摘要入口
- [x] 授权示例：permission-demo 声明 files，未授权不加载；真机授权后加载并写 plugin-data，撤销后卸载；当前保持未授权供手动体验
- [x] v2 权限/引擎硬化：v2 非 storage 权限未授权不加载；授权后重载加载；engines.api 强制校验；权限 UI 隐藏 storage 基线
- [x] 示例插件收尾：新增 `npm run build:examples` 打包脚本，输出 hello-v2/wooden-fish/wooden-fish-page 三个 .plugin；示例索引与二选一说明
- [x] 配置兜底修复：管理器 schema 表单用 default 补齐缺失值，保存时合并默认；木鱼空配置不再显示全空
- [x] 卸载清理：默认删除配置/权限/密钥/plugin-data/框架 localStorage；page runtime 调用 onUninstall；keepData 分支保留数据；packed 临时插件实测两种分支
- [x] 文档：重写 docs/plugin-config.md，补齐 schema/config.page 全区域布局、init/save/notify 协议、onConfigChange 生效链路、v1 兼容与安全边界
- [x] 管理器配置页高度修复：移除 schema/旧版提示 Card 的 minHeight:420，卡片按内容收缩；真机验证旧版提示卡 131px
- [x] config.page 全区域布局：自定义页 iframe 占满右侧内容区，外层隐藏滚动；新增 wooden-fish-page 自定义设置页示例（真机验证 iframe 1080x743 全区域）
- [x] v2 示例插件「电子木鱼」：右下角可敲、计数、音效、schema 配置、onConfigChange 热更新；已安装到 plugins_dev
- [x] 市场筛选重构：状态 Tabs（全部/可更新/已安装）+ 类型/兼容性下拉 + 搜索组合筛选；表格显示类型标签
- [x] 管理器 UI 调整：安装本地插件移到插件列表右上角；配置页底部增加无配置插件提示
- [x] 客户端内悬浮面板改为开发者选项、默认关闭；默认不注入可见客户端 UI，runtimeConfig.clientPanel 控制
- [x] 重载按钮修复：host 等待 loader.reloadPage 异步结果，/api/runtime/reload 正确返回 reloaded:true，管理器不再误报“客户端未注入”
- [x] 重载体验：插件变更/手动重载时刷新注入配置并携带 reloadText，启动遮罩显示对应文案；真机验证“正在应用插件状态…”
- [x] v2 真实插件迁移 dogfood：RemoveTrackingAttribute 1.0.2 → v2 1.1.0（无 config、无旧配置页），安装后 apiVersion=2、加载正常、无 hasConfigPage；已恢复 v1 1.0.2
- [x] v2 dogfood：`npm run smoke` 临时创建 v2 dev 插件，验证 ctx/schema/旧配置页禁用；smoke 17 项通过，自动清理
- [x] v2 严格校验/engines：v2 validator（slug/semver/入口/injects 路径/config/权限）接入扫描；engines.ncm/extrancm 在运行时加载前拦截；版本升到 0.2.0；新增 validator/semver 单测
- [x] v2 ctx.fs：按 slug 隔离到 ExtraNCM/plugin-data/<slug>，host 强制 files 权限；读写/二进制/解压；越界单测；真机插件读写通过
- [x] v2 config.page：sandbox iframe 加载插件 HTML，postMessage 初始化/保存/通知；dev 插件资源镜像到 /local；临时插件实测 iframe 200、bridge 通知正常
- [x] v2 规范落地：injects.Main 作为入口、ctx 基础能力（logger/storage/config/saveConfig/http/ncm/services/dispose/target）、onLoad 传参、v2 禁用旧版配置页、文档/迁移/示例
- [x] 目录打开代码梳理：移除未使用的 WebView2 自定义协议/folder-path API；host 解析脚本结果；新增 docs/folder-open.md 记录调用链与 Windows 坑
- [x] 插件目录不响应修复：Shell.Application.Windows 的 Document.Folder.Self.Path 精确匹配目标目录，避免标题 substring 把 data/plugins 窗口混淆；重复点击仍只 focus 已有窗口
- [x] 目录重复点击修复：open-folder.ps1 先查已有 CabinetWClass 窗口，命中则只 ShowWindow/SetForegroundWindow，不再重复 Shell.Application.Open；实测连续点击保持 1 个窗口
- [x] 目录入口改为始终走 host `/api/app/open-folder`，移除 UI 对 extrancm.local 自定义 scheme 的依赖；host 用 Shell.Application + AttachThreadInput 置前
- [x] 目录入口最终修复：Shell.Application 打开 Explorer，并用 AttachThreadInput + SetForegroundWindow 把新窗口切到前台；实测前台窗口变为目标目录
- [x] 目录入口二次修复：manager-host 注册 extrancm.local 自定义资源，由可见的 WebView2 进程打开 Explorer；host 提供 folder-path API；链接样式改为继承文本色+下划线
- [x] 目录入口修复：helper 用 explorer.exe 打开目录（.NET Process 直接启动），UI 成功 toast；author_link 兼容 author_links 复数数组，详情作者链接实测显示
- [x] 管理器实用功能：设置页打开插件/数据/管理器目录；诊断页导出诊断 JSON；插件详情作者链接通过 host 打开外部浏览器
- [x] 管理器本地安装 .plugin：插件页按钮选择文件，host 校验 zip/manifest，覆盖旧包备份到 _replaced，主题冲突处理，单测与 API 实测
- [x] 任意额外页面注入：loader 目标从 app/subApp 扩展到任意 orpheus/pub/*.html；管理器诊断页新增「打开客户端 DevTools」
- [x] injects 完整解析：保留 Main/其它路径文件列表；runtime 按当前页面选择脚本，Main 支持多个 JS 顺序执行；实测两文件注入执行顺序正确
- [x] 插件详情展示 author_link/fork_of/require_restart；require_restart 安装后提示并给重启按钮
- [x] 稳定性 soak 脚本：host/context/attach/page root/plugin loaded/hijack 检查，可自动恢复并输出 soak-last.json；1 分钟实测 12 次全 OK
- [x] Native `fs.watchDirectory`：host 目录快照 + 页面 600ms 轮询，回调变更/删除文件；fsapi snapshot 单测
- [x] 开发期能力：plugins_dev 递归监听 + 700ms 防抖自动重载，支持 manifest.noDevReload；app.showConsole 打开 CEF CDP DevTools；manifest 增加 preview/author_link/fork_of/require_restart/noDevReload
- [x] 文件对话框 TopMost 修正：EnumThreadWindows 查找 #32770 对话框，持续设置 HWND_TOPMOST；自动探针确认 topmost=true，取消后可再次打开
- [x] 文件对话框再修：轮询 GetLastActivePopup，对实际对话框 HWND 设置 TOPMOST/Foreground，确保在其他窗口之上
- [x] 文件对话框重写：独立 STA 线程 + 置顶临时 owner，避免被 NCM 压到后面；取消后可重复打开；helper 圆角失败时走 PowerShell DWM 兜底
- [x] helper API 修正：文件对话框以 NCM 窗口为 owner 置顶、窗口圆角增加 PowerShell/DWM 兜底、补 `betterncm.app.restart()`；client-console 实测圆角返回 true
- [x] 手动调试入口：新增 scripts/client-console.mjs（CDP 页面 JS 控制台）与 scripts/open-client-devtools.mjs；F12 不可用时替代
- [x] API 框架第一批：补齐 native fs 全部基础方法、utils interval 签名、fs.unzip 默认目录、app datapath/ncmpath/version 可调用、helper 窗口坐标/圆角/文件对话框/截图，新增 api-coverage 文档与 smoke api-surface 断言
- [x] 依赖关系：安装记录源侧依赖，详情显示「依赖/被依赖」状态；被依赖插件禁止直接卸载；单测覆盖
- [x] 市场插件源选择器：插件源卡片顶部可选当前源，列表/安装/更新/依赖都走当前源，选择持久化在管理器 localStorage
- [x] 管理器「配置」独立页：左侧可配置插件列表，右侧整块配置区域；顶部返回+插件名；标准 schema 表单直接渲染，旧版配置给友好提示并可打开客户端旧配置窗口
- [x] 插件状态标签清理：移除含糊的「已识别」，改为已加载/未加载/加载失败/已禁用/待授权/异常；详情移除重复类型徽章，类型放进元信息行
- [x] 管理器插件详情：页面 runtime 上报 loaded/error 状态，详情抽屉显示运行状态、加载错误、Hijack 规则
- [x] 冒烟扩展：新增 LyricBar `.lyric-bar`、MaterialYou body class/token style、RNP hijack+body class 功能断言，共 14 项全通过
- [x] E2E 冒烟：`npm run smoke` 检查 host/attach/hijack/manager UI/页面 root/插件/boot mask/runtime/诊断，当前 11 项全通过
- [x] 市场默认「3.x 兼容」标签，新增「已安装」标签；标签顺序：3.x 兼容 / 可更新 / 已安装 / 未声明 3.x / 全部
- [x] 市场页整合更新：移除独立「更新」导航，市场增加「可更新」标签；新增「全部/可更新/3.x 兼容/未声明 3.x」筛选与「显示不支持插件」勾选（默认隐藏原生/2.x）
- [x] 市场预览：列表首列加「预览」按钮 + 受控 Modal 显示插件预览图（保留列表，不做大卡片）
- [x] hijack 启动竞态优化：重载前不再立即 eval 整段 runtime（改由 addScriptToEvaluateOnNewDocument 注入），attach 到运行中客户端实测 hijack 两条规则一次成功、无白屏；hijack 应用失败时直接请求客户端重启
- [x] 注入恢复升级：root 长时间为空时自动以注入模式重启客户端（而非留下无 hijack 页面），重启后 hijack/RNP 自动恢复；已用清空 root 强制触发验证
- [x] 注入恢复：页面 runtime 请求宿主 `/api/runtime/recover`，loader 禁用 hijack 后重载；loader 健康检查作为第二道兜底
- [x] 注入稳定性：hijack 超时缩短、暂停 watchdog 拉长；fallback 只在页面可渲染时重载；loader 25s 健康检查检测 root 空时禁用 hijack 并恢复重载
- [x] 启动白屏防护：boot mask 在 root 未渲染时不再 12s 后强制消失；15s 未渲染自动重载一次，仍失败则提示重启客户端
- [x] 插件生命周期：安装/卸载/启用/禁用/权限变更后自动重载客户端页面，保证干净状态；配置页在插件卸载时自动关闭
- [x] 兼容垫片：缺失的全局 `APP_CONF` 按客户端版本补基础对象，StyleSnippet 配置 UI 正常渲染
- [x] 功能级验证：AppleNowPlaying 保存封面真机通过；fs 绝对路径/插件外部路径访问修复；StyleSnippet 配置 UI 仍待 APP_CONF 垫片
- [x] 兼容 API：BETTERNCM_FILES_PATH（/local 只读文件服务）+ pluginPath=slug；StyleSnippet 加载通过
- [x] 兼容 API：`betterncm.fs` 二进制 readFile/writeFile（base64 通道）+ `betterncm.app.exec`（可信插件命令执行）已实现并真机验证
- [x] 插件矩阵回归：RNP/LyricBar/MaterialYou/AppleNowPlaying/HideLyric/AdvancedPlayBar/TinyNCM 加载通过；StyleSnippet 缺 BETTERNCM_FILES_PATH
- [x] 兼容修复：manifest 缺 slug 时按索引 slug 归一化安装；插件入口 `./dist/main.js` 路径兼容；subApp.html 多 target 注入
- [x] 插件加载顺序：requirements/loadAfter/loadBefore 稳定拓扑排序，初始加载与动态热加载都生效；成环保持原序并记录
- [x] 多 target 注入：主 app.html 之外，自动发现并注入其它 `/pub/app.html` 页面 target（subApp/桌面歌词/迷你窗），各自独立注入运行时与 hijack；过滤 crashrestore/启动页
- [x] 管理器热键：移除会吞键的系统级注册，改为客户端页面 keydown 捕获；真机按键验证可打开管理器
- [x] 管理器 Edge profile：持久化 + 禁用 sync/扩展/后台网络，修复每次打开触发 Edge 后台同步和扩展安装
- [x] 管理器 UI：改用受控 Modal + 自带 toast，修复 Arco 静态 Modal/Message 在 React 18 构建下 `st.render` 报错导致「以注入模式重启」无反应
- [x] 配置页渲染修正：light DOM 让插件 CSS 生效；点击背景不关闭；管理器打开设置页时客户端窗口置前
- [x] 旧插件 DOM 兼容层：`data/dom-anchors.json` + 运行时隐藏锚点（`#main-player`），LyricBar 可正常挂载 `.lyric-bar`
- [x] hijack 可靠性：断点/调试器诊断日志 + 未命中时一次「遮罩内 fallback reload」
- [x] 启动遮罩：淡出 + 深色背景兜底，避免遮罩消失瞬间白闪
- [x] 启动遮罩：页面首帧前显示「正在加载网易云…」，应用根节点就绪后移除；reload 期间自动重建，覆盖白屏
- [x] 启动体验：hijack 引导只做一次「尽早 reload」，移除版本已知后的第二次 reload（修复“界面加载完成后白屏→自动加载一次”的问题）
- [x] v3 builtin 规则支持（`rule: builtin:*` + `module:` 目标映射到 chunk）；暂停看门狗/超时防半挂起
- [x] **hijacks**：CDP Debugger 脚本改写实现并通过真机验证（版本区间/URL 前缀/replace/regex/append/prepend，applied 记录与 getSucceededHijacks 对接）；Fetch 路线确认不可行、未采用 webpackJsonp 方案

## 同类项目

- [x] 跨宿主兼容（Open Orpheus，MIT）列入后续计划 P2：Windows 稳定后以宿主插件适配器实现；详见 docs/host-portability.md
- [x] 决策：暂不兼容 Open Orpheus 宿主（docs/host-portability.md，含触发条件与工作量）
- [x] 观察 Open Orpheus（Electron 跨平台宿主 + 实验性宿主插件系统，与 BetterNCM 不兼容）；定位、可借鉴点、差异见 docs/landscape.md

## Phase B 进度（先落地管理器壳）

- [x] 管理器 V0 独立窗口：host 提供 `/ui/`，`/api/manager/open` 用 Edge app 模式打开（独立浏览器 profile），客户端面板加「管理器窗口」入口
- [x] 管理器 V0.1：Vite + React + Arco Design（现成组件库），状态卡片 + 插件表格；headless 截图验证渲染正常
- [x] services 层：`betterncm.services`（托盘状态/点击、全局热键注册注销、系统通知、通知状态、打开管理器），真机验证通过
- [x] 管理器 V0.2：侧栏 + tabs + 搜索 + 启用/禁用开关 + 重载页面；禁用状态持久化在 plugin-state.json
- [ ] 正式管理器 UI：插件详情抽屉、市场页、更新页、诊断页
- [ ] 插件启用/禁用/重载 + 安全模式
- [ ] 旧插件设置页兼容弹层；新规范 schema 设置页
- [ ] services 层（托盘/热键/通知封装 legacyNativeCmder）
- [ ] 市场 / 权限 / 安装器

## 下一步任务（按优先级）

- A2：播放状态/控制 API（封装 `channel.call`/`dbg.Command`，让 `getPlayingSong`/`getPlaying` 可用）
- A3：DOM 选择器适配层（2.x→3.x 映射 + 诊断）
- A4：hijacks（replace）+ startup_script
- A5：固定 5~8 个目标插件回归矩阵（每次客户端更新跑）
- B：插件启用/禁用/重载与安全模式 → 管理器拆分独立窗口（浏览器 app 模式 + 托盘入口 + 开发者覆盖层）→ UI 组件库 + 设置页 schema
- C：市场、权限声明、安装器/卸载还原、Apache-2.0 发布准备

## 关键文件索引

- `src/main.mjs`：入口（host + loader + 插件扫描）
- `src/host/`：server / plugins / fsapi
- `src/loader/`：cdp / attach / 重连 / 注入
- `src/page/runtime.js`：页面内运行时（面板 + API 兼容层 + 插件执行 + webpack 探测）
- `spec/00-plugin-contract.md`：BetterNCM 插件契约行为规格
- `docs/compat-baseline.md`：客户端兼容基线
- `docs/real-plugin-compat.md`：真实插件兼容记录
- `docs/incidents.md`：事故与开发规则
- `docs/00-决策与路线.md`：早期决策与路线
- `docs/02-boundary.md`：核心 vs 插件边界（UI 库属于核心）
- `poc/`：探针脚本与测试插件生成器

## 收尾状态

- 后台开发进程已停止；客户端已恢复**普通启动（无调试端口）**，不影响正常使用。
- 下次继续：先跑 `poc/restart-debug.ps1`，再 `npm start`，然后从 A2 开始。
