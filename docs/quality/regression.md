# 回归测试清单

> 目标：每次改 host / runtime / 管理器 / helper 后，按本清单确认没有破坏已有能力。
> 建议使用独立数据目录，避免动日常插件和配置。

## 1. 自动检查

~~~bash
npm ci
npm run check
npm test
npm run check:links
npm run build:examples
npm run build:helper
node scripts/check-release.mjs --source   # 发布事实源（发版时加 --expect-version）
npm run build:manager-host   # 首次或管理器宿主改动时
npm run build:portable       # 发行包改动时
npm run build:installer      # 安装器改动时（需要 Inno Setup 6，会联网下载 WebView2 Bootstrapper fallback）
~~~

期望：

```text
check: 0 failed
test: 全部 pass
build: runtime / ui 成功
build:helper: helper/bin/extrancm-helper.exe
```

## 1.5 隔离插件复测（推荐）

~~~bash
npm run compat:isolated -- --plugins jp-furigana,StyleSnippet,TinyNCM
~~~

每个插件使用独立数据目录、独立 host/client，输出 `runtime/compat-isolated/<stamp>/report.{json,md}`。

> 不要批量安装多个插件后再判断兼容性；主题、播放页和已声明不兼容插件会互相覆盖，结果不可信。

## 2. 启动隔离环境

~~~bash
npm run stop
LOCALAPPDATA=D:/ExtraNCM-test node src/main.mjs
~~~

检查：

- 客户端自动以注入模式启动；
- 管理器可打开；
- 页面 boot mask 消失（应在插件加载完成后消失，不早于插件首轮渲染）；
- 插件列表为测试数据；
- 不污染 `%LOCALAPPDATA%/ExtraNCM`。

## 3. v1 兼容回归

装一个带 hijack 的插件（如 RefinedNowPlayingNext）：

- 启动后安装、页面 reload 后无 Hijack 错误；
- 播放页/hijack 规则生效；
- 卸载后客户端恢复。

再选一个 v1 `onConfig` 插件（如 BGEnhanced / DSTrans / Furigana）：

- 配置浮层能打开；
- 浅色主题下文字可读；
- 插件自绘 tooltip 不被配置浮层盖住；
- 关闭配置后不残留 DOM / body 类；
- 不再出现“配置页未发送 extrancm:ready 握手”。

## 4. 外部页面回归

- 打开“我的会员”等客户端内嵌外部页面；
- 不应黑屏 / 一直“正在加载网易云”；
- 不应触发自动重载；
- iframe 页面不应挂载 runtime / 创建 boot mask。

## 5. 管理器 / 客户端焦点

- 从管理器点“打开配置”；
- 客户端主窗口应被拉到前台；
- 不应选中桌面歌词窗口；
- 客户端不能变成永久 topmost；
- 其他窗口仍能覆盖客户端。

## 6. v2 槽位回归

准备 v2 插件（theme / player / combo）：

- theme + player 分开装：允许共存；
- 第二个 theme：提示并停用旧 theme；
- 第二个 player：提示并停用旧 player；
- combo：同时与 theme、player 冲突；
- 市场安装计划显示冲突列表；
- 旧插件移入 `_uninstalled`；
- 管理器分组正确：主题 / 播放页 / 主题+播放页 / 扩展 / 依赖库。

## 7. v2 能力回归

### client.launch

- v2 插件声明 `client.launch` + `--force-device-scale-factor=1.1`；
- 重启客户端后命令行包含该参数；
- 禁用插件后重启，参数消失；
- 多插件同 key 不同值：日志提示，先声明值生效；
- 插件详情显示启动参数和冲突。

### market.sources

- v2 插件添加 HTTPS 源；
- 管理器源列表出现“插件 XXX”标记；
- 插件禁用/卸载后源消失；
- 非 HTTPS / 带凭据 / 重复源被拒绝；
- 每插件最多 8 个。

### audio.fft / 官方市场插件

- 官方市场源安装 `spectrum-overlay`（权限 `audio.fft`）：播放中 FFT bins 非零、HUD canvas 与调试浮窗出现、Ctrl+Alt+Shift+S 可切换；禁用后 `audioFft` owner 释放、HUD 移除，启用后重新占用；卸载后文件/数据/owner 清理并提示残留 localStorage key；
- 构建 helper；
- v2 插件 `ctx.audio.openFFT({ bins: 64, fps: 20, onData })`；
- 插件收到 bins 数组；
- 关闭流后 helper 停止采集；
- helper 未构建时返回 `available:false`；
- 单实例独占：A 启动后 B 收到 `{ available:false, busy:true, owner:'A', error }`；A 关闭/禁用/重载后 B 可启动；
- 非 owner 订阅 `/api/audio/fft/stream` 被拒绝；`/api/helper/status` 的 `owners.audioFft` 正确。

### helper 权限与单实例

- 带票据的 v2 插件调用 `/api/helper/rpc` 的 `app.captureScreen`/`app.openFileDialog`/`app.openFolder`/`hotkey.register`/`audio.fft.*` 被拒（仅允许 `overlay.*`）；
- v2 `ctx.host.overlay`：A 打开后 B 收到“正被插件 A 占用”；A `close()` 后 B 可打开；A 禁用/页面重载后 owner 自动释放并关闭悬浮窗；
- v1 原始 token 通道保持兼容（无 slug 可调用 helper 其他方法）；
- `/api/helper/status` 返回 capabilities（含 version）与 owners；
- 单测：`test/helper-ownership.test.mjs`、`test/server.test.mjs`。
- helper 空闲时不应出现在 Alt+Tab/窗口预览：`HiddenForm` 的窗口 `IsWindowVisible=false`、`MainWindowHandle=0`，ex-style 含 `WS_EX_TOOLWINDOW`；`OverlayForm` 同样使用 `WS_EX_TOOLWINDOW`；新增 `test/helper-hidden-window.test.mjs`。

### v2 兼容桥守卫 / 旧配置页

- v2 插件词法调用 `betterncm.app.exec` / 任意路径 `fs` / `host.*` / `plugin.*` / `betterncmFetch` / `native.fs`：抛 `EXTRANCM_V2_COMPAT_BLOCKED` 且不触达原始实现；
- 中等风险（`ncm.dispatch/call/findApiFunction`、`app.readConfig/writeConfig`、`takeBackgroundScreenshot`、`native.app.restart`）首次调用在插件开发者控制台输出一次 `[v2-compat]`，不进入用户界面；
- 放行：`ncm` 播放/歌词/控制、`services`、`utils`、`app` 只读、`dom`、`require('betterncm')`；
- v2 `plugin.onConfig` 被忽略并提醒；旧配置页渲染器拒绝 v2；v1 旧配置页仍可渲染；
- 直接 `window.betterncm` 等原始全局仍可绕过（审查边界，不是沙箱）；
- 单测：`test/v2-compat-guard.test.mjs`、`test/pages.test.mjs`；真机探针见 STATUS。

### 发布门禁

- 版本/CHANGELOG 同步后：`node scripts/check-release.mjs --source --expect-version x.y.z`；
- `node scripts/release-notes.mjs --version x.y.z` 必须输出真实变更而非回退占位；
- 发布后 `npm run check:release` 校验根 `update.json`；
- 单测：`test/release-manifest.test.mjs`、`test/release-workflow.test.mjs`、`test/release-notes.test.mjs`。

## 8. 市场 UI 回归

- v2 徽章 / v2 兼容筛选正常；
- 只有权限时，安装确认只显示权限，不显示安装列表；
- 有依赖时显示依赖列表；
- 原生插件依赖安装计划被阻断，确认按钮置灰；
- 安装/更新/卸载后列表和状态刷新。

## 9. 快速 smoke

`npm run smoke` 是端到端冒烟，但要求：

- 客户端已启动并注入；
- 至少若干插件已加载；
- hijack 已应用；
- 管理器宿主已构建。

它适合在“已装好基线插件”的环境跑，不适合全新空数据目录。

## 10. 记录

失败项按分类记录：

- 框架：修复并补测试；
- 客户端更新：记录版本/选择器变化；
- 插件自身：记录到 [COMPATIBILITY.md](../../COMPATIBILITY.md) / [docs/compatibility/notes.md](../compatibility/notes.md)。

## 11. 管理器长操作

- 市场安装/更新、卸载、安装计划、本地安装检查时出现 Arco Modal + Spin 遮罩；
- 遮罩阻止重复点击；
- 显示当前操作和已用时间；
- 超过 10 秒显示网络较慢提示；
- 请求超时后遮罩关闭并提示；不出现半安装状态。

## 12. 生命周期

使用加速参数：

~~~bash
node src/main.mjs --manager-stale=2 --exit-grace=2
~~~

- 无客户端、无管理器心跳 → 约数秒退出；
- 管理器持续心跳 → host 保持；
- 停止心跳 → 宽限期后退出；
- 退出后无残留 Node/helper/热键。

## 13. 安装器 / 便携版

> **自动化/DSH 环境注意**：手工验证安装器时，先把安装包**复制到桌面**再运行；不要从仓库 `runtime/`、`dist/` 路径或自动化终端直接启动 Setup（可能报临时目录无法创建或覆盖 `unins000.exe` 拒绝访问）。管理器内更新由宿主拉起 Setup，不受此限制。

- 便携 ZIP 解压后直接运行，不需要系统 Node；
- 安装器 per-user 安装、开始菜单/桌面入口正确；
- “网易云音乐（ExtraNCM）”入口使用可选网易云图标；
- 公共桌面官方快捷方式不被修改；
- 客户端路径页面自动检测/浏览选择，写入 `client-path.txt`；
- 卸载移除非公共桌面入口，询问是否保留用户数据；
- 升级重新运行安装器后，注册表 DisplayVersion 与实际版本一致。
- 点击管理器「打开数据目录 / 打开日志目录」：Explorer 窗口出现在管理器前方并取得焦点（含冷启动 6s 内）。
- Explorer 属性里三个自研 exe（`ExtraNCM.exe` / `ExtraNCMManager.exe` / `extrancm-helper.exe`）FileVersion=`x.y.z.0`、ProductVersion=`x.y.z`、ProductName=`ExtraNCM`、Company=`wmrasw`（由 `scripts/assembly-info.mjs` 从 package.json 生成）；`test/exe-version.test.mjs`。

## 14. WebView2

在快照 VM 上验证：

- 无 WebView2 时 GUI 安装出现下载页，显示进度/已下载数据/取消；
- 取消下载后不继续安装；
- 下载完成后自动安装并继续；
- 静默安装使用内置 Bootstrapper fallback；
- 管理器启动前缺失提示并打开官方下载页。

> 不要在非快照机器上删除 WebView2。


## 15. 插件详情与本地安装

- 插件包根目录放 `CHANGELOG.md`，详情页版本行出现“更新日志”按钮；
- 点击后 Modal 显示文本，不执行 HTML；超过 64 KB 提示截断；
- manifest 声明 `homepage`/`repository` 时详情页显示主页/源码链接；
- 非法协议链接不显示；
- 市场索引 `repo` 作为源码链接回退；
- 本地安装任意 `.plugin` 都先显示名称、作者、版本、slug、文件大小、权限、可执行文件；
- 取消后不安装；确认后才执行安装。


## 16. 客户端路径 / 首次启动

- 便携版没有 `client-path.txt` 时，首次启动打开管理器并显示配置向导；
- 自动检测预填默认路径；浏览按钮能打开系统文件选择；
- 保存后 `client-path.txt` 存在，host context 的 `clientPathConfigured/clientPathFound` 为 true；
- 设置页可修改路径并保存，非法/不存在的路径被拒绝；
- 保存后重启客户端使用新路径。

## 17. 管理器前台

- 管理器已打开时再次打开会恢复/置顶已有窗口；
- 最小化后再次打开会还原到前台；
- host 端口变化导致管理器 URL 变化时，已有管理器窗口能切换到新 URL；
- 新建管理器窗口启动后处于前台。


## 18. 快捷方式语义

- 客户端已运行、窗口开着：点击“网易云音乐（ExtraNCM）”不重启/不重载，只保持窗口；
- 客户端已运行、最小化：恢复并置顶；
- 客户端已运行、托盘隐藏：显示并置顶；
- 客户端未运行：启动并注入；
- 客户端已运行但未注入：不自动重启，管理器显示未注入。


## 19. 关于页

- 左侧栏底部有“关于”，主菜单不出现版本号/横线；
- 版本、构建提交（7 位短 hash，可点击跳转 GitHub commit）、客户端版本、Node.js、数据目录显示正确；平台在诊断页显示，关于页不单独展示平台/程序目录；
- 版权行显示 `© 2026 wmrasw · Apache License 2.0`；
- GitHub 仓库、Releases、打开数据目录、开发者B站主页按钮可用（当前无独立 Issues/问题反馈按钮）；
- 开源许可声明 Modal 左侧列表、右侧全文滚动正常；
- 切换 Node/React/WebView2 等许可证后内容更新；
- 未知许可证 id 不可读取；
- “软件更新”入口位于关于页（检查更新、更新说明、下载进度/取消、SHA256 校验与安装更新，详见 §20；不提供自动回滚）。


## 20. 检查更新

- 关于页「软件更新」点击检查更新，显示当前/最新版本；
- 当前版本等于 update.json 时显示“已是最新”；
- update.json 版本更高时显示“有新版本”和 notes；
- update.json 无效/网络失败时显示错误，不影响关于页其他内容；
- 发现新版本后可下载对应包：进度、已下载/总大小、取消按钮；
- 完成后显示 SHA256 校验通过；取消/失败不留下半文件；
- 下载完成后点“安装更新”：便携版切换版本并重启，安装版由 Inno 静默升级并重启；失败不应破坏旧版本；
- 安装器失败时启动器恢复旧 current.txt 并重新打开管理器；错误写入 update-error.txt，管理器启动后提示并可从关于页清除；
- 静默更新不得覆盖用户之前选择的网易云图标；更新时 Inno 应显示进度窗口而不是全程隐藏；
- 更新重启后应清理旧 app/<version>，但当前运行版本不能被删除。
- 安装器不能覆盖正在运行的 ExtraNCM.exe：更新流程应从临时复制的 updater 运行 Setup。
