# 管理器 UI 设计参考与选型（2026-12-08 设计稿）

> **历史/设计稿说明**：本文主体为 2026-12-08 的管理器信息架构与 UI 库选型稿；3.9 以后各节为后补实现记录，功能已多次迭代。**与当前实现不一致处，以本节、各节内“现状（2026-12-16）”说明及 [STATUS.md](../STATUS.md) / `ui/src/` 为准。**
>
> 参考对象：BetterNCM 1.3.4 的内置管理界面（B 站视频截图）。只吸收信息架构与交互经验，不复制视觉与代码。

## 当前实现速览（2027-01-01，1.2.2）

> 按 `ui/src/App.jsx` 与 [STATUS.md](../STATUS.md) 简述现状，用于快速纠正下文 2026-12-08 设计稿中的过时描述。

- **导航与页面**：左侧 `插件 / 配置 / 市场 / 兼容层 / 诊断 / 设置`（兼容层页 1.1.17 起），底部独立 `关于`；**没有独立“更新”页**——软件更新在“关于 → 软件更新”，插件更新在市场页。顶部工具栏随页面变化：搜索（插件/配置）、刷新、安全模式开关、“以注入模式重启”、“重载客户端页面”；配置内容页与关于页为返回/刷新。
- **插件页**：四张统计卡（客户端版本、注入状态、插件有效/总数、已禁用）；类型标签 `全部 / 主题 / 播放页 / 主题+播放页 / 扩展 / 依赖库 / 已禁用`；高密度表格（名称/slug/类型/来源、版本、作者、启用开关、详情）；“安装本地插件”先做身份/权限/可执行文件/Hijack/不兼容声明确认。
- **插件详情（Drawer）**：当前不是“概览/设置/权限/文件/日志”多 tab，而是单页信息：运行状态与加载错误、Hijack 应用/声明、启动参数冲突、不兼容声明、只读权限清单（v1 标注“权限仅作提示”）、依赖/被依赖、API 版本/类型/slug/版本（包根 `CHANGELOG.md` 存在时显示“更新日志”Modal）、作者/Fork/来源/市场源/入口/文件/大小/状态、作者链接与主页/源码链接，以及启用/禁用、打开配置、重载页面、重启客户端、卸载插件。
- **配置页**：v2 使用 `config.schema` 自动表单或 `config.page` 沙箱 iframe（postMessage + `extrancm:ready` 握手，加载失败/超时提示）；v1 旧版 `onConfig` 仍通过“打开应用旧配置窗口”在客户端内打开。schema 表单含行内 description、字段级校验/错误定位、dirty 状态与三选一离页确认，支持 date / file / slider / textarea / notice 控件（2026-12-22）。
- **市场页**：插件源管理（多源 + 自定义 HTTPS 源、owner 标记）；标签 `全部 / 可更新 / 已安装`；类型与兼容性筛选、搜索、排序（默认/名称 A-Z/版本从新到旧/已安装优先）；安装计划展示依赖/权限/新增或移除权限/槽位冲突/原生依赖阻断；流式下载安装与更新。
- **诊断页**：运行时（版本/端口/数据目录/安全模式等）、运行日志（打开日志目录 / 查看最近 300 行）、客户端/注入器（含“兼容状态”：已验证 / 部分验证 / 未验证）、Hijack、插件、助手/管理器/热键；支持**导出诊断**（`/api/diagnostics/export`）与打开客户端 DevTools。
- **设置页**：文件位置、管理器快捷键、开发者选项（保留卸载文件备份、客户端内悬浮面板）、网易云客户端路径。
- **标题栏更多菜单**：最小化按钮左侧「…」菜单（AntdUI 深色圆角菜单，底色 `#2A2B30`、悬停 `#3A3D46`，带图标；菜单打开时再点按钮会收起）提供「收件箱」（信封图标，打开只读公告弹窗）、「重新加载页面」（重载 WebView2 页面）与「关于 ExtraNCM 管理器」（简洁深色弹窗：图标、版本/构建、简短说明、版权；不替代完整关于页）。
- **公告**：只读公告弹窗，默认显示「收件箱」卡片（标题/摘要/级别/已读状态），点击进入完整详情并可返回收件箱；标题栏「… → 收件箱」通过 WebView2 消息打开，管理器打开时有未读「重要」公告直接打开该条详情，其余未读仅右上角提示「有 N 条新公告」（查看公告/忽略；让位首次客户端路径弹窗）；关闭详情只标记当前这条、剩余未读转提示，关闭收件箱/忽略才批量记已读；支持手动刷新与缓存回退提示；纯文本 + 白名单 HTTPS 外链；详见 [announcements.md](announcements.md)。
- **关于页**：版本、构建提交（短 hash，可跳转 GitHub commit）、客户端版本、Node.js 版本、WebView2 版本、数据目录；GitHub 仓库、Releases、打开数据目录、开发者B站主页；版权 `© 2026 wmrasw`；开源许可声明；**软件更新**（检查更新、更新说明、下载进度/取消、SHA256 校验、安装更新；不提供自动回滚）。
- **权限与更新**：安装/更新弹窗确认权限声明（声明即申请；安装后不逐项授权，启用不再二次确认）；详情权限只读；**不提供自动回滚/回滚按钮**（卸载可选保留数据或备份文件；更新失败提示，需手动重装/替换）。
- **后补实现记录**：状态快照推送（3.9）、后台保活（3.10）、快捷方式（4.0）、首次启动/客户端路径（4.1）、关于页（4.2）、详情与本地安装（5.0）、长操作遮罩（5.1）、不兼容声明（6）、卸载残留检测见后文；与 1.0 现状有出入处以 [STATUS.md](../STATUS.md) 与 `ui/src/` 为准。

## 1. BetterNCM 界面里值得吸收的点

| 设计点 | 说明 | 我们的做法 |
|---|---|---|
| 左侧插件列表 | 已安装插件常驻侧栏，快速切换 | 现状：侧栏导航（插件/配置/市场/诊断/设置 + 关于），插件列表在内容区 |
| 扩展 / 主题 / 已安装 tabs | 按类型与安装状态筛选 | 现状：插件页 全部/主题/播放页/主题+播放页/扩展/依赖库/已禁用；市场页 全部/可更新/已安装 |
| 搜索 + 排序 + 筛选图标 | 插件多时快速定位 | 现状：搜索框；市场页有类型/兼容性筛选与排序；插件页暂无排序 |
| 插件卡片 + 预览图 + NEW 标记 | 市场浏览体验好 | 市场页沿用卡片；已安装页用高密度表格 |
| 插件源管理（多源单选、自定义源、当前源 URL） | 解决镜像/可用性问题 | 市场页保留并扩展为多源 + 自定义 HTTPS 源 + owner 标记/清理；安装/更新做来源/依赖/权限校验；不提供自动回滚 |
| 顶部快捷操作（打开插件文件夹/控制台/重载/版本） | 开发与排障方便 | 现状：重载页面、打开文件夹、安全模式、以注入模式重启；诊断页可打开 DevTools/导出诊断 |
| 设置页内嵌在管理器 | 操作连贯 | 现状：v2 配置在管理器内渲染（`config.schema` 表单或 `config.page` 沙箱 iframe）；v1 旧插件设置页仍在客户端内打开 |

**不照抄的原因**：BetterNCM 的管理界面是注入进客户端的，受 CEF 91 与 DOM 漂移限制，空间局促且容易随客户端更新失效；我们独立窗口可以做得更宽、更稳、更信息密集。

## 2. 我们的信息架构（2026-12-08 设计稿；现状见上节）

- 侧栏：插件 / 配置 / 市场 / 诊断 / 设置 + 底部关于；
- 顶部工具栏：搜索、刷新、安全模式开关、以注入模式重启、重载客户端页面（随页面变化）；
- 状态卡片：客户端版本、注入状态、插件有效数、已禁用数；
- 列表：名称+slug+类型+来源、版本、作者、启用开关、详情；
- 标签页：插件页 `全部 / 主题 / 播放页 / 主题+播放页 / 扩展 / 依赖库 / 已禁用`；市场页 `全部 / 可更新 / 已安装`；
- 已实现：详情抽屉（单页信息，含更新日志/主页/源码等，见上节）、市场表格/卡片页、诊断页（兼容报告/选择器/日志，支持导出诊断）、长操作遮罩/超时；
- **没有独立“更新页”**：插件更新入口在市场页；软件更新入口在“关于 → 软件更新”。

## 3. 相对 BetterNCM 的增强

- **兼容性标签 + 客户端版本矩阵**：插件/市场使用 `3.x 兼容` / `非 3.x（不兼容）` / `原生插件（不支持）` / `索引未声明 3.x`；客户端矩阵在诊断页显示“已验证 / 部分验证 / 未验证”（`data/client-matrix.json`）。原稿“三档 + 启用确认”已按现状改写；
- **权限展示与确认**：详情只读展示声明权限；确认发生在安装/更新弹窗（声明即申请；v1 仅提示）；安装后不逐项授权、启用不二次确认；
- **安全模式 / 诊断 / 手动恢复**：支持安全模式、加载错误与 Hijack 状态、诊断导出、卸载保留数据/备份文件；**不提供自动回滚或回滚按钮**（更新失败提示，需手动重装/替换；便携版可手动切回保留的旧版本目录）；
- **独立窗口 + 客户端关闭也可管理**；
- **旧插件设置在客户端内打开**（保留兼容），v2 配置在管理器内渲染（schema 表单或 config.page 沙箱 iframe）；
- **诊断导出**（`/api/diagnostics/export`，含兼容报告/运行日志/插件与 Hijack 状态等，给作者/我们排障）。

## 4. UI 组件库选型

Arco Design 是字节跳动的开源项目（MIT）。可选方案对比：

| 库 | 许可证 | 出品方 | 优势 | 代价 |
|---|---|---|---|---|
| Arco Design（当前） | MIT | 字节跳动 | 许可证匹配、中文文档、深色好看、已集成 | 生态与 AI 语料略少于 AntD |
| Ant Design | MIT | 阿里 / Ant Group | 生态最大、中文文档最全、AI 最熟、组件全 | 更重、默认后台风 |
| Semi Design | MIT | 字节跳动 | 现代、精致、较轻 | 生态小于 AntD |
| Mantine | MIT | 社区 | 现代、组件多、深色好 | 中文资料少 |
| shadcn/ui + Radix | MIT | 社区 | 外观完全可控、运行时最小 | 需要自己组装，工作量大 |
| Blueprint | Apache-2.0 | Palantir | 桌面工具感、信息密度高、深色优秀 | 视觉偏“专业工具”，中文少 |
| Fluent UI | MIT | Microsoft | Windows 原生感、和系统一致 | 管理后台型组件不如 AntD 全 |
| Carbon | Apache-2.0 | IBM | 企业级、可访问性好 | 风格偏重、体积大 |

**结论**：
1. 许可证上 Arco / AntD / Semi / Mantine / shadcn（MIT）与 Carbon / Blueprint（Apache-2.0）都兼容本项目；
2. 现阶段**保持 Arco**：已集成、深色效果好、许可证与项目偏好一致；
3. 若更看重生态与 AI 辅助效率，**Ant Design** 是更稳的替换项；若更看重现代轻量，**Semi** 可选；
4. 界面层已做隔离（`ui/src` 独立工程），换库成本低，等功能稳定后再评估即可，不必现在纠结。

## 5. 设计原则

- 深色优先、信息密度适中（管理工具不是展示页）；
- 状态永远可见：注入状态、兼容档位、启用状态、最近错误；
- 危险操作（禁用/卸载）二次确认；卸载可选保留数据/备份文件；不提供自动回滚；
- 出错可诊断：诊断页一键导出诊断（含兼容报告/日志）；
- 键盘可操作：管理器全局热键可配置；界面内键盘快捷键仍非重点（后续补）。

## 3.9 状态快照推送（1.0.2 统一）

管理器宿主每 4 秒请求 host `/api/snapshot`，通过 WebView2 `PostWebMessageAsString("snapshot:" + JSON)` 推送；页面监听消息后静默更新插件、客户端和 Hijack 状态。

- 页面首次加载与手动刷新也统一请求 `/api/snapshot`，与宿主推送共用 `ui/src/state-sync.js` 的 payload 解析和 revision 去重；主状态不再分别请求 `/api/context`、`/api/plugins`、`/api/hijacks`；
- 宿主侧先比较完整文本、页面再按 revision 去重；快照按 `context.bootId` + `eventLoop.samples/at` 判定先后（旧快照不得回退新状态），每次 `load()` 领递增 token，仅最新响应生效；
- 诊断页保留自身 5 秒 `/api/diagnostics` 轮询（仅该页挂载时）；市场、关于、更新等页面仍各自按需加载。

## 3.10 后台保活

管理器宿主每 5 秒独立发送 `/api/manager/presence`，不依赖 WebView 页面计时器；WebView2 同时关闭后台计时器节流。窗口后台/最小化时 host 不会因管理器心跳超时退出。

1.0.2 起页面不再重复 POST `/api/manager/presence`，presence 只由宿主发送。

## 4.0 快捷方式行为

- 客户端已运行：只恢复/置顶已打开窗口，最小化/托盘状态也恢复；不重启客户端。
- 客户端未运行：以注入模式启动客户端。
- 已注入且窗口开着：不做重载。

## 4.0.1 设置 → 快捷方式（2026-12-27，1.1.21）

- 「设置 → 快捷方式 → 重新创建快捷方式」调用 `POST /api/shortcuts/recreate`，host 通过已安装/便携的 `ExtraNCM.exe --recreate-shortcuts` 重建快捷方式；
- 按当前管理模式：官方客户端 = 开始菜单/桌面的「ExtraNCM 管理器」+「网易云音乐（ExtraNCM）」；Open Orpheus = 只建「ExtraNCM 管理器」并清理旧网易云入口；
- 适用于快捷方式被误删/安装时未创建的情况；无需重启管理器。

## 4.1 首次启动与客户端路径

- 便携版首次启动且没有 `client-path.txt` 时，启动器打开管理器；管理器自动弹出“配置网易云音乐位置”向导；
- 支持自动检测、浏览文件、手动填写；保存后写入 `client-path.txt`；
- 设置页「网易云客户端路径」可随时修改，保存后 host 立即使用新路径；
- Windows 前台限制下，重复打开管理器会恢复/置顶已有窗口，并支持切换到新的 host URL。

## 4.2 关于页

左侧栏底部独立“关于”入口，不占主菜单。页面包含：

- 关于页标题不显示图标；页面 favicon 为 `ui/public/favicon.png`；窗口/任务栏与可执行文件图标来自 `assets/extrancm.ico`（管理器宿主通过 `win32icon` 与 `Form.Icon` 接入，便携版启动器/应用快捷方式共用）；安装器仅向导右上角用新图标（`WizardSmallImageFile`），Setup 程序图标保持 Inno 默认；
- 名称、版本、版权与许可证摘要；版权行 `© 2026 wmrasw · Apache License 2.0`（`NOTICE` 同步）；
- 版本、**构建提交**、客户端版本、Node.js 版本、WebView2 版本、数据目录（当前关于页不单独展示平台/程序目录；平台在诊断页显示）；构建提交来自 `/api/app/info` 的 `buildCommit`，由 `EXTRANCM_BUILD_COMMIT`（Actions 注入 `github.sha`，本地回退 `git HEAD`）写入 `build/build-info.json` 并随包打包；显示 7 位短 hash，点击跳转 `https://github.com/wmrasw/ExtraNCM/commit/<sha>`；
- GitHub 仓库、Releases、打开数据目录、**开发者B站主页**（`https://space.bilibili.com/384790552`）（当前无独立“问题反馈”按钮）；
- “查看开源许可声明”按钮打开左侧许可证列表（含第三方）+ 右侧完整文本的 Arco Modal（当前没有单独的“第三方声明汇总”按钮）；
- 许可证列表由 host 白名单读取，不允许路径穿越；第三方声明避免 Markdown 表格，便于 Inno/关于页按纯文本展示；
- 关于页「软件更新」卡片提供“检查更新”，显示当前/最新版本和更新说明（`update.json` 的 `notes`，来自 CHANGELOG 当前版本段摘要；仅在发现新版本时展示，1.0.2 起不再显示“ExtraNCM x.y.z”占位）；发现新版本时可下载对应包，显示进度、已下载大小和取消按钮，完成后提示 SHA256 校验通过；下载完成后可点“安装更新”，便携版切换 `current.txt`，安装版交给 Inno Setup，管理器自动重启；不提供自动回滚。

参考成熟项目的 About 结构：identity/version、links、legal/credits 分区；不复制其视觉。

## 5.0 插件详情与本地安装

- 详情抽屉显示插件主页、源码链接；仅 http(s) 链接通过系统浏览器打开；
- 包根目录有 `CHANGELOG.md` 时，版本行出现“更新日志”按钮，点击打开 Arco Modal，按纯文本/Markdown 文本展示，不执行 HTML；
- 本地 `.plugin` 安装统一先显示身份确认（名称、作者、版本、slug、文件、大小、权限、可执行文件），不再直接安装；
- 市场安装继续使用安装计划和权限确认，不增加重复弹窗。

## 5.1 长操作遮罩与超时

市场安装、更新、卸载、安装计划和本地安装检查会显示 Arco Modal + Spin 遮罩（使用 Arco 的 4px 直角/小圆角、深色 bg-3 和遮罩层）：

- 阻止重复点击和页面误操作；
- 显示当前操作、已用时间；
- 超过 10 秒显示慢提示（如“网络较慢/操作可能需要更久”，按操作传入的提示而定）；
- UI 请求有超时，超时后关闭遮罩并提示“操作可能仍在后台进行，请刷新确认”；
- 当前不提供“取消安装”按钮，避免文件替换阶段留下半安装状态。

## 6. 不兼容声明提示

插件 manifest 可用 `incompatibleWith` 声明已知可能冲突的插件 slug。管理器在：

- 本地安装确认；
- 市场安装计划确认；

发现声明列表中的插件已安装时，显示作者警告；同时做反向检查：已安装插件的 `incompatibleWith` 包含新插件时也提示；同一批安装内部互相声明冲突同样提示。

~~~text
插件作者声明：该插件可能与已安装的 xxx 不兼容。
已安装的 xxx 声明与本插件可能不兼容。
~~~

插件详情页无论冲突插件是否已安装，都展示作者声明的 slug；已安装的会标记。

这只是作者提示，不阻止安装、不自动禁用；最终由用户判断。

## 卸载残留检测

- 安装插件前由页面 runtime 记录 localStorage key 快照；
- 卸载时对比快照，只把“安装前不存在、卸载后仍存在”的 key 视为疑似残留；
- 管理器弹出确认框，展示 key 名，用户可保留或清理；
- 只清理该插件安装期间新增的 key，并过滤已知的网易云客户端前缀（`WM_`、`config.*`、`currentTime_`、`playingInfo` 等），不碰客户端已有 key；
- 基线文件：`<ExtraNCM data>/plugin-storage-baselines.json`，只保存 key 名，不保存值；
- 无法保证识别所有客户端动态生成的未知 key，因此清理动作必须由用户确认；
- 客户端未注入、安装前无快照、插件主动保留数据（`keepData`）时不会执行自动对比；
- 该功能只覆盖 v1 插件自定义 localStorage；v2 优先 `ctx.storage` / `ctx.fs` / `ctx.secrets`；
- **实验性限制**：只按安装前全局 key 快照做差异对比，无法证明 key 归属；多插件安装/非逆序卸载时可能把其他插件的 key 误判为残留。管理器会显示警告，清理必须由用户确认。

## 输入卡死修复（1.0.2）

- 管理器宿主与 `scripts/manager-window.ps1` / `scripts/focus-client.ps1` 不再注入孤立 Alt（`keybd_event(0x12)`）来抢前台；聚焦前先判断 `GetForegroundWindow()`，目标已在前台直接返回，仅最小化/隐藏时恢复。
- `ManagerForm.WndProc` 拦截 `WM_SYSCOMMAND/SC_KEYMENU`：无菜单栏的管理器即使收到 Alt/F10 也不会进入隐藏菜单循环。
- 移除导航后 repaint/focus 定时器中的重复 `ForceForeground` 调用；`/api/manager/open` 的 900ms focus 仍保留，但已前台时为 no-op。
- 回归测试见 `test/manager-focus-guard.test.mjs`；根因、A/B 证据与规则见 incidents.md 的 2026-12-16 条目。

## 状态同步统一（1.0.2）

- 新增 `ui/src/state-sync.js`：`normalizeSnapshot` / `parseSnapshotMessage` / `createSnapshotGate` 统一处理 `/api/snapshot` 与宿主 `snapshot:` 消息；主状态首次加载、手动刷新、宿主推送共用同一解析与 revision 去重。
- 移除页面 5 秒 `/api/manager/presence` 心跳；presence 只由 `ManagerHost.SendPresence` 独立发送。
- 页面空闲时不再产生轮询请求；诊断页的 5 秒 `/api/diagnostics` 轮询只在诊断页挂载期间运行。
- 隔离真机验证（源码 host + 2 插件）：首次加载只请求 `/api/snapshot`；空闲 10 秒页面 API 请求数为 0；通过 host API 禁用/启用 `theme-accent` 后页面由宿主快照推送更新为“已禁用”/恢复，期间页面无请求；点击顶部“刷新”发出 `/api/snapshot`；页面 `/api/manager/presence` 请求数为 0。
- 回归测试：`test/manager-state-sync.test.mjs`（payload 解析、消息前缀、revision 去重、无重复页面心跳）。

## 官方模式：客户端随机 CDP 端口的晚到发现（2026-12-19）

- 现象：管理器显示「客户端正在运行，但没有以调试端口启动」，但同一时间另一 host 已注入（`attached:true`）。
- 根因：用户侧同时存在安装版 1.1.3 与源码 1.1.4 host；1.1.3 host 以随机端口 52518 启动了客户端并注入，1.1.4 host 在客户端启动前已进入 host-only，轮询只查 `currentCdpPort` / 9223，没有调用 `findClientDebugPort()`。两个 host 都看到同一个 `cloudmusic.exe`，一个 `attached:true`、一个 `false`。
- 修复：客户端轮询在 `!attached && 距上次 attach 尝试 >15s` 时，每 10 秒限频调用 `findClientDebugPort()`，把实际随机端口并入候选后 `startLoaderOnPort(p)`。实测：客户端以 59641 端口外部启动 → ~4 秒后 context `attached:true`、`cdpPort:59641`、loaded 3/3；`已注入`。
- 现场清理：结束残留 1.1.3 host 和其 cloudmusic 子进程，重启单一 1.1.4 host；`/api/client/start` 重新启动并注入 3/3。
- 已修（1.1.29）：host 单例锁从 app root `runtime/host.lock` 提升到共享用户数据目录 `%LOCALAPPDATA%/ExtraNCM/host.lock`；锁记录 `runtimeFile`/`coreVersion`，跨版本 host 用锁主的 runtime.json 做健康检查并复用其 URL，避免按版本目录分家产生双 host（见 host-singleton-lock-2026-12-28.md）。旧于该修复的版本仍各自用旧锁。1.1.30 起新 host 启动前会扫描旧版 per-root lock：健康旧 host 复用 URL、不抢占；但旧版代码无法反向感知新共享锁。

## 旧版 onConfig 配置页：面板跟随 prefers-color-scheme（2026-12-19）

- 现象：官方模式 AppleNowPlaying 0.6.0 的 onConfig 设置页，系统深色偏好下插件 `@media (prefers-color-scheme: dark)` 把文字变量设为浅色（`#e8eff7`）、卡片设深色，但 ExtraNCM 配置面板按网易云 body 判定为浅色（`#f7f9fc`），导致 h2/分组标题浅色字落在浅色底上几乎不可读。
- 修复：`src/page/runtime/config-page.js` 的 `clientTheme()` 改为按 `matchMedia("(prefers-color-scheme: dark)")` 选面板主题，并给 host/panel 设置对应 `color-scheme`。与会按媒体查询取色的旧版插件 CSS 对齐；不再以 NetEase body 的颜色覆盖系统偏好。
- 实机验证：`matchMedia` dark=true → panel bg `rgb(27,28,33)` / 文本 `rgb(232,239,247)`；`.apple-now-playing-settings h2`/分组标题清晰，卡片保持 `rgb(34,43,56)`；截图 `runtime/screenshots/apple-config-after.png`（gitignored）。
- 回归：`test/config-theme.test.mjs` 验证 dark/light 返回；当前全量 `npm test` 238 pass；`npm run check` 通过。

## 插件卸载 Modal 统一（2026-12-19）

- 删除官方市场专用 `marketUninstallTarget` 与「卸载市场插件？」Modal；官方市场行与 OO 市场行都复用插件详情已有的 `uninstallTarget` / 「卸载插件？」Modal。
- 两个模式确认框显示同一组：备份/永久删除说明 + 被依赖拒绝提示 + 「保留配置和插件数据（重装后恢复）」Checkbox + 「会先调用 onUninstall，再清理框架管理的插件配置、状态与存储」说明。
- 两个 uninstall handler 共用 `reportUninstallOutcome`：根据 `fileAction` 显示插件文件已删除/已备份，根据 `dataCleaned` 显示数据已清理/已保留/清理未完成；清理失败附 `cleanup.error`。`storageResidue` 非空时两模式打开同一个实验性残留 Modal（清理调用同一个 `/api/plugin-storage/cleanup`）。
- 实机 OO：cleanup-probe 卸载出现 3 个残留 key → 统一残留 Modal 对应清理成功；keepData=true 时配置与 storage 保留、onUninstall 未跑。官方：async onUninstall 后 `cleanup.hooks:1`、`removedKeys` 2，3 个残留经 cleanup endpoint 清除。

## OO 打开配置页的置顶（2026-12-20）

- 官方路径开 onConfig 后会发 `focus-client` 给 ManagerHost 并走 `FocusClientWindow`；OO 路径补齐同一链路：`postClientFocusMessage()` 在 OO 发送 `focus-client:open-orpheus`（0/600ms），ManagerHost 识别后选择 `open-orpheus` 进程的 `Chrome_WidgetWin_1` 主窗口（标题非空，隐藏窗口兜底）并复用 `ForceForeground`；host `focusClientWindow` 按 `app.managerHostMode` 给 `focus-client.ps1` 传 `-ProcessName open-orpheus`。
- 实测 `focus-client.ps1 -ProcessName open-orpheus`：`focused 29508 hwnd=32377616 class=Chrome_WidgetWin_1 … ok=True`；`npm run build:manager-host` 编译通过。


## 管理器禁止页面缩放

- 固定桌面布局：`ManagerHost` 在 WebView2 初始化后设置 `Settings.IsZoomControlEnabled = false`（Ctrl+滚轮 / Ctrl+±）与 `Settings.IsPinchZoomEnabled = false`（触控板双指 / 触屏 pinch），并用 `webView.ZoomFactor = 1.0` 归位；管理界面误触缩放不会改变。
- 验证（2026-12-23）：重建 ManagerHost 并聚焦后，UIA 读取「设置」菜单矩形 `275×61 @ (434,620)`，发送 Ctrl+- ×5 与 Ctrl++ ×5 后矩形保持完全一致；另检查 `GetForegroundWindow() == ManagerHost.MainWindowHandle`。

## 关于页显示 WebView2 版本

- ManagerHost 在 `EnsureCoreWebView2Async` 后读取 `CoreWebView2.Environment.BrowserVersionString`，并在管理器 URL 上追加 `wv2` 查询参数（`NavigateTo` 重导航也会保留）。
- 关于页从 `URLSearchParams(window.location.search).get('wv2')` 读取，显示在 Node.js 版本 与数据目录之间，标签「WebView2 版本」；普通浏览器无此参数时显示 `-`。
- 2026-12-23 验证：UIA 读取 About 行 `WebView2 版本` = `159.0.4402.78`，与注册表 Edge WebView2 Runtime 的 `pv` 一致。


## 「兼容层」管理页信息层级（2026-12-24）

- 顶部用 `ui/src/orpheus-status.js` 的 `describeOrpheusStatus(overview)` 生成用户态摘要（未安装 / 版本不匹配 / 未检测到 Open Orpheus / 已安装等待生效 / 已连接等待注入 / 运行中 / 已安装未连接）与下一步说明，替代原先十行原始字段平铺。
- 按状态只给需要的主动作：「安装最新版本 vX」或「更新到 vX」；进入 Orpheus 页自动检查一次兼容层最新版本（静默失败→页内错误+重试），更新状态直接标在「最新版本」行（已是最新 / 有可用更新）。
- 只保留 `当前版本 / Open Orpheus 版本 / 最近注入结果` 三项摘要；插件名称/ID、版本守卫、控制通道、实时注入状态与目录收进「详细状态与目录」折叠；目录按钮同处其中。卸载按钮与主操作分隔，并说明「只移除兼容层插件；ExtraNCM插件会保留。」；卸载确认弹窗同步说明保留 `extrancm-openorheus/plugins` 中的 ExtraNCM 插件。
- `src/shared/semver.mjs` 的 prerelease 段改为按 semver 数字标识符比较，修复 `0.1.0-alpha.15` 被误判为可更新到 `0.1.0-alpha.9`；`orpheusLatestIsLatest` 使用共享 `compareVersions`。
- GitHub 未登录 API 限流防护：`adapter/latest` 成功结果 10 分钟缓存，失败 60 秒退避并保留旧值；UI 自动检查 10 分钟一次，手动检查 `refresh=1` 才强制请求。403 时显示限流说明并提示可用「从本地 ZIP 安装…」。
- 侧栏菜单与页标题由「Orpheus」改为「兼容层」（仍保留产品名 Open Orpheus 在正文/提示中），菜单顺序：插件 / 配置 / 市场 / 兼容层 / 诊断 / 设置；顶部状态标题前不再重复放状态徽章。
- source host + 真实 Open Orpheus overview：OO 未运行时状态标题「兼容层已安装，但没有检测到运行中的 Open Orpheus」，启动后「兼容层已连接并完成注入」；最近注入 `5 / 5 个已加载 · 2026/12/24 16:08:35`，最新版本 `0.1.0-alpha.15` / 「已是最新」；无错误更新按钮；自动 latest 请求 1 次。
- 1.2.0 OO 模式修复：Open Orpheus 未运行/未注入时，已安装的 v1/v2 插件文件仍会出现在插件列表与市场「已安装」（overview 扫描 `plugins/` 补齐 `installedOnly` 行，`loaded:false`；无注入结果时也保留）；安装/卸载的自动重载在控制通道不可用（HTTP 503）时显示「启动 Open Orpheus 后生效」的信息提示，不再出现绿色「已安装」后紧跟红色「自动重载失败」；重载按钮 503 给出启动提示。
- 1.2.0 兼容性预检：按已安装兼容层版本检查 v2 插件权限/`engines`——`audio.fft`/`audio.stream` 需 0.2.5+、基础权限需 0.2.0+、`engines.extrancm` 按 0.2.0–0.2.3→1.1.34 / 0.2.4→1.1.44 / 0.2.5→1.1.45；安装计划与本地安装弹窗显示不兼容原因并禁用确认，host 安装 API 同样拦截；已安装但不兼容的插件在列表标「需更新兼容层」、详情说明原因。
- 1.2.2 Open Orpheus 补全：v2 插件详情读取清单补全「文件 / 文件大小」（不再固定为空）；兼容性预检识别兼容层 0.3.0（`engines.extrancm` 基线 1.1.45，权限判定与 0.2.5 一致）。
- 1.2.1 兼容层在线更新：GitHub Releases API 请求补 `User-Agent` / `Accept`，403 错误附带 GitHub 返回 `message`（区分主限流/二次限流/其他拒绝）；兼容层在线「检查更新」可正常获取 0.2.5，本地 ZIP 安装保留。


## 关于页软件更新自动检查（2026-12-24）

- 进入关于页时最多每 10 分钟自动 GET `/api/update/check`（不强制刷新，宿主 update checker 自带 5 分钟缓存）；手动「检查更新」才带 `?refresh=1`。
- 有结果时显示「当前已是最新版本」或「发现新版本 vX」标题（不加粗），以及 `当前版本 · 最新版本 · 通道 · 检查时间`；去掉旧的状态 Tag。更新说明默认折叠为 `<details>`「更新说明」，最新 release 带 notes 时始终显示（已是最新也显示）。关于信息表使用与诊断/兼容层相同的 `ncm-row` 样式（无外框、156px 标签列）。有更新时「检查更新」降为普通按钮，下载/安装保持主动作；顶栏「刷新」顺带触发一次非强制检查。
- 浏览器实测（source host）：首次进入关于页 `/api/update/check` 1 次且无 query；切到插件再回关于无新增检查请求；手动点「检查更新」发送 `?refresh=1` 且检查时间更新 16:09:44→16:10:58；截图 `docs/assets/screenshots/about-update-2026-12-24.png`。


## config.schema 条件显示与可折叠分组（2026-12-25）

- `visibleWhen: { field, equals }` 字段级条件显隐：支持 `notEquals` / `in` / `truthy`，判定值取当前表单值并回退 `default`；隐藏字段不渲染、跳过 required 等校验，但值保留并随保存写入。
- `config.schema.groups.<组名> = { collapsible: true, defaultOpen: false, description? }`：分组显示为可点击的 `<details><summary>`（默认展开；`defaultOpen:false` 收起，显示「已折叠 N 项，点击展开」）。组内字段在折叠时不渲染；保存遇到组内首个字段错误时自动展开该组并延迟定位字段。
- schema-showcase 1.2.0 实测：默认 `extraDetail` 不渲染；切换 `showExtraDetail` 后出现；高级设置默认 `open=false`（3 项），点击 `summary` 后 `open=true` 显示 notes/apiToken/advanced；切回默认值后 dirty=false。
