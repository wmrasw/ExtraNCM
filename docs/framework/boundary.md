# 核心能力 vs 插件：边界定义

> 架构定位类似 BetterNCM（面向单款软件的插件框架）：它是框架（管理器 + 模块加载 + API），功能由模块提供。我们同理。
> 类比说明：Windows 上接近 LSPosed 定位的是 Windhawk 这类跨应用模块框架；ExtraNCM 只面向网易云音乐，定位更接近 BetterNCM。
> 但 **UI 组件库属于框架能力，不是可卸载插件**。

## 1. 属于核心（随管理器一起发布，不可禁用/卸载）

| 能力 | 说明 |
|---|---|
| 注入器 / Loader | 启动客户端、CDP 连接、document-start 注入、断线重连、页面运行时刷新 |
| 管理器 UI | 插件列表、详情、启用/禁用、市场、日志、诊断、设置入口 |
| 页面兼容运行时 | `plugin` 生命周期、`betterncm.*` API 桥、`loadedPlugins`、错误隔离 |
| **UI 组件库 + 设置页 schema 运行时** | 基础控件（开关/输入/下拉/滑块/颜色/路径/快捷键…）、布局、主题 token、由 schema 渲染设置页的运行时 |
| 权限 / 诊断 / 日志 / 兼容报告 | 插件声明权限、管理器展示、缺 API 统计、兼容矩阵信息 |
| 市场客户端 | 索引、下载、校验、安装/卸载/回滚（后端在本地 host） |

**为什么 UI 库必须在核心：**

1. **依赖方向**：插件设置页要调用它；如果它可被卸载，所有用到它的设置页会一起坏掉。
2. **版本一致性**：UI 库必须和运行时 API 同版本发布、同版本兼容，拆成插件会产生版本漂移。
3. **安全与体积**：核心代码可信且受控；UI 库是“基础设施”，不是功能。
4. **避免循环依赖**：市场里的插件可以依赖“核心 UI”，但不能出现“插件 A 依赖插件 B 才能显示设置页”。

## 2. 属于插件（标准 .plugin，可安装/禁用/卸载）

- 主题、美化、歌词页、播放页、任务栏歌词、桌面歌词、工具增强、统计、自动化……
- **我们未来发布的任何美化/优化功能，也必须是标准插件**：同样的 manifest、同样的 API、可被用户禁用和卸载，不使用核心私有权限。
- 组件库的“重型扩展”（如图表、可视化）可以由官方插件提供，但**基础控件必须在核心**，保证插件设置页永远可用。

## 3. 版本策略

- 核心暴露 `apiVersion`（插件运行时 API）；manifest 版本与设置页 schema 各自独立，不再暴露不存在的 `uiVersion`。
- 插件 manifest 可声明最低依赖版本；管理器保证旧插件在兼容范围内继续工作。
- 核心升级遵循“先加后弃”：新增能力不破坏旧行为，废弃给过渡期与诊断提示。

## 4. 安全与信任边界

- 核心代码 = 可信；插件代码 = 不可信（v1 与页面同上下文运行；v2 `config.page` 已使用管理器 iframe 沙箱，但插件页面本身仍不是安全沙箱）。
- 插件权限清单（文件范围/执行/网络）由核心展示，新规范插件默认按最小权限。
- 任何“需要框架私有权限才能用”的能力，都不应开放给普通插件，也不应成为官方插件的特权。

---

## 5. 能力边界决策（2026-12-08 讨论定稿）

| 议题 | 结论 | 实现边界 |
|---|---|---|
| 客户端自动更新 / 阻止更新 | **由插件提供**，框架不内置 | 框架只提供通用能力（受权限约束的进程/文件访问），默认关闭；插件需显式声明高风险权限并在市场标注；框架**不**协助绕过签名/完整性校验，也不默认启用任何更新拦截 |
| 全局快捷键 / 托盘 | **框架服务，由网易云客户端托管**（2026-12-08 调研修正） | 通过注入的客户端原生命令实现，**不需要额外桌面壳**：`trayicon.*`（install/uninstall/setIcon/setToolTip/getIcon/getToolTip/wasInstall/popBalloon）、`winhelper.registerHotkey/unregisterHotkey`、`winhelper.popupMenu`。框架统一管理单例，插件通过 `services.*` 调用；需要权限声明 |
| 系统通知 | **由网易云发**（2026-12-08 调研修正） | 用 `trayicon.popBalloon({title,text,icon,hasSound,delayTime})` 发系统气泡；先用 `os.queryUserNotificationState` 判断通知可用性；框架封装 `services.notify`，失败时降级为管理器内提示；不做通知中心 |
| 主题引擎 | **保持 BetterNCM 语义 + 好的实现** | 沿用 `type: theme`（互斥、单活、可切换）；框架提供主题注册/切换/落盘/回滚、稳定挂载点与 CSS token；具体主题由插件提供，不强制旧主题迁移 |
| 运行时沙箱 | **暂不做** | 生态先例为零；插件需要同页面 DOM/React 上下文，iframe/isolated world 会大面积破坏兼容；替代方案见下 |
| 兼容性承诺 | **不承诺“不坏”** | 客户端更新可能短期失效；采用“已验证 / 兼容模式 / 不支持”三档 + 兼容矩阵 + 数据化适配 + 安全模式/回滚，并在文档与市场中明示 |

### 5.1 为什么不做运行时沙箱

- 本生态现状：BetterNCM 原版、BetterNCM-v3、NextNCM 均**没有** iframe/worker/沙箱，插件与页面、插件与插件共享同一 JS 上下文与 DOM（`recon/notes/plugin-api.md:168,174`）；客户端本身以 `--no-sandbox` 运行。
- 功能需求冲突：插件要改 DOM、拿 React 实例、调客户端 `channel`/`dbg`、渲染设置页 DOM；iframe 会切断这些，isolated world 虽共享 DOM 但 JS 上下文不同，旧插件会大面积失效。
- 结论：运行时沙箱属于“新生态”方案，不属于“兼容层”方案；如果未来有需求，只作为**新规范插件的可选隔离模式**（且不回填旧插件）。

### 5.2 不用沙箱，安全靠什么

1. **能力权限化**：文件限定在数据目录/插件目录；执行、挂载、写客户端目录等敏感能力需显式声明 + 用户确认；
2. **错误隔离与自愈**：单插件异常只标记该插件；崩溃后自动禁用并提供安全模式；
3. **信任链**：来源/校验和、市场审核、可复现构建、开源要求、权限透明展示；
4. **可逆**：安装/卸载/回滚全部留痕（备份 + 校验 + 可恢复）。

### 5.3 架构影响（2026-12-10 现状修正）

- 托盘 / 全局快捷键 / 系统通知**全部可以借网易云客户端托管**：客户端自己就调用 `trayicon.*`、`winhelper.registerHotkey`、`winhelper.popupMenu`、`os.queryUserNotificationState`，我们通过注入后的 `channel.call` 复用同一套原生能力。
- **host 仍是 Node + CDP**；管理器已是独立的 WebView2 WinForms 宿主，helper 为可选伴生进程（悬浮窗/截图/FFT 等）。客户端内仍保留开发者覆盖层与 v1 设置页兼容弹层。
- 设计约束：
  1. **单例原则**：托盘和热键由框架统一管理，插件通过 `services.tray/hotkey/notify` 注册动作，不允许插件各自抢托盘/热键；
  2. **可还原**：修改前用 `trayicon.getIcon/getToolTip` 保存原状态，退出/卸载时恢复；热键在卸载时全部 `unregisterHotkey`；
  3. **冲突处理**：客户端自身已注册托盘 click/rightclick 和部分全局热键（如 `Ctrl+Alt+P` 播放/暂停）；注册前要检测结果码，冲突时降级或让用户改键；
  4. **能力探测 + 适配**：这些是内部命令，按客户端版本做能力探测与 adapter，命令缺失时禁用对应服务而不是报错。
- **2026-12-08 真机验证结果（3.1.41.205564，详见 [services-probe.md](services-probe.md)）**：
  - 实际可用的高层 API 是 `legacyNativeCmder`：`appendRegisterCall` / `removeRegisterCall` / `clearRegisterCall` / `triggerRegisterCall` / `call` / `createPromiseFromNativeRegisterCall` 等；
  - `os.queryUserNotificationState` 返回 **5**（Windows `SHQueryUserNotificationState` 的 `QUNS_ACCEPTS_NOTIFICATIONS`）→ 当前系统接受通知；
  - 托盘已安装（`wasInstall=true`），可读取 icon 与 tooltip；但 tooltip 由客户端随播放歌曲动态更新 → 框架**不要长期占用 tooltip**，只在必要时临时修改并恢复；
  - `click` / `rightclick` 可注册与移除，无冲突报错；但 `clearRegisterCall` 会清掉该事件**包括客户端自己**的回调 → **禁止使用**，只用自己的回调调 `removeRegisterCall`；
  - `winhelper.registerHotkey(name, keyCodes[], isGlobal, {id})` 成功返回 `code=0`，`unregisterHotkey` 注销成功；冲突返回码表待补（先用 0/非 0 判断）；
  - `trayicon.popBalloon({title,text,icon,hasSound,delayTime})` 调用成功，系统通知可见。

### 5.4 对路线的影响

- Foundation 阶段增加：权限模型设计、**客户端托管服务的能力探测实验**（托盘/热键/通知）、`services` API 草案；
- 兼容性策略在 README、市场 UI、兼容报告中统一使用“三档 + 矩阵”表述，避免“保证兼容”的承诺。

## 6. 管理页面形态（2026-12-08 确认）

- **管理器 = 独立窗口（本地 Web UI），不是客户端内嵌面板**；客户端关闭时也能装/卸/配置插件。
- 客户端内只保留三样：可选的极小入口按钮（点击打开独立窗口）、开发者模式覆盖层（默认关）、旧插件设置页兼容弹层（旧插件 `onConfig` 返回页面 DOM，只能在客户端内渲染）。
- 打开入口：托盘菜单 / 全局快捷键 / 桌面快捷方式 / 可选的客户端内按钮；均由客户端托管服务或本地快捷方式实现。
- 通信：管理器 ↔ 本地 host（HTTP/WS）为唯一数据源；页面运行时只负责插件加载与 API 桥。
- 壳的选择：**已使用 WebView2 WinForms 宿主**（`manager-host/`）；不把管理器 UI 塞进客户端页面。

## 7. UI 政策（2026-12-08）

- **管理器自身 UI**：使用成熟的现成组件库（Apache-2.0/MIT，如 Arco Design、Semi 等），不自研基础控件；管理器是独立窗口，不受客户端 CEF 91 限制。
- **插件设置页**：管理器提供**推荐**的组件库与 settings schema，**不是强制**。插件完全允许自写页面。
- 允许自写的条件（“不出乱子”的底线）：
  1. **隔离**：设置页/自定义 UI 必须渲染在独立容器（Shadow DOM 或 iframe）内，不能污染管理器的全局 CSS/DOM；
  2. **无全局副作用**：不得修改管理器的全局对象、路由、事件系统；不得依赖客户端页面结构（管理器中无客户端 DOM）；
  3. **可清理**：关闭设置页/禁用插件时释放监听器、定时器、样式与 DOM；
  4. **兼容**：管理器运行在正常浏览器内核（非 CEF 91），但仍需处理深色/浅色主题与窗口缩放；
  5. **资源有界**：不得无限增长 DOM/内存，加载失败要降级显示错误。
- 旧插件（`onConfig` 返回客户端页面 DOM）继续走客户端内兼容弹层，管理器只负责触发与容器。

## 8. v2 边界：v1 的扩展，不是全能框架（2026-12-15 定稿）

- **v2 = v1 的扩展**：只增加有用能力、清理明显不好的设计（native DLL、通用 mount/exec 等）；不重写开发习惯，也不把插件能自己做的事全部收进框架。
- **v1 兼容桥：安全能力直接用，高风险对 v2 拦住**：v2 词法参数中的 `betterncm` / `betterncm_native` / `betterncmFetch` / `require('betterncm')` 经过守卫——`ncm` 播放/歌词/控制、`services`、`utils`、`app` 只读信息、`dom` 等放行；`app.exec`、任意路径 `fs`、原始 `host.*`、`plugin.*`、`openFileDialog`、`betterncmFetch`、`native.fs` 拦截；`ncm.dispatch/call`、`app.readConfig/writeConfig` 等首次调用提醒插件开发者。详见 [v2-compat-guard.md](../plugin/v2-compat-guard.md)。`ctx.ncm` / `ctx.services` 是原始对象别名；v1 插件完全不经过守卫。用得上就直接用，不要为了统一再包一层。
- **框架只做“便利 + 集成 + 长期兼容价值”**：页面状态/region/back、主题样式托管与 owner、受控层、事件、插件数据目录/密钥/网络/进程等需要宿主协作或集中修复的能力留在框架；布局、原生 chrome 样式、隐藏底栏、视觉与产品策略由插件自己用 DOM/CSS 实现。
- **反臃肿准入门槛**：新增框架 API 至少满足“多个插件共性需求”“无法合理用现有 DOM/`betterncm.*` 完成”“能长期承担客户端兼容维护”；不为单个示例或单个 UI 偏好加选项。`player-content` 的界面选项与原生 chrome 同步因此不在框架里，而由 player-takeover 示例自己用 DOM/CSS 处理；0.14 的 v2 属内部实验期，不保留兼容分支；1.0 起按 [stability.md](../plugin/stability.md) 冻结契约。
- **安全是必要的，但不是沙箱**：注入网易云依赖同页面上下文与客户端能力，从根本上不可能强隔离；权限声明、托管路径检查、安装确认、来源校验有用且保留；v2 兼容桥守卫让“改个 manifest 就继承 v1 高风险能力”不再成立，但直接访问 `window.betterncm` / `window.__EXTRANCM_CONFIG__` / DOM 等原始全局仍可绕过（由审查兜底）；不做 v2 沙箱、不改写 v1 原始全局，安全底线是只安装可信插件。
