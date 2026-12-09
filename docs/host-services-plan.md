# Host 伴生原生能力（B 层）规划

> 背景：9 个 native_plugin 插件依赖进程内 DLL；我们不支持进程内 DLL，但可以用“host 伴生进程”覆盖它们的**使用场景**。
> 原则：原生能力放在客户端之外（host 进程 / 可选 .NET 助手），不进入网易云进程；默认最小权限、可关闭。

## 0. 与官方桌面歌词的关系（重要定位修正）

网易云客户端**自带桌面歌词**，且通过命令表暴露了较完整的定制能力：
- `player.setLyrics`（内容）、`player.setLRCColor` / `setLRCFont` / `setLRCDJ` / `setLRCEmpty` / `setLRCSlogan`（样式）、
- `player.setDesktopLyricTopMost`、`showHorizontalLyric`、`showTranslateLyric`、`renderLRCImage` 等。

因此：
1. **桌面歌词默认走官方窗口 + JS 命令封装**，不自绘、不重复造轮子；
2. 官方还支持 **SMTC**（系统媒体控制；已在客户端包 `app.chunk.83304b1.js` 等 3 个文件确认含 SMTC 字符串）——所以也不需要用 helper 实现 SMTC；
3. 伴生助手**不是歌词软件**，它只做官方能力之外的补充：
   - 系统集成（Discord RPC / Steam 状态 / 音频 loopback）；
   - 官方歌词做不到的内容：任务栏嵌入、跨应用悬浮、插件自定义内容（翻译/罗马音/AMLL 动画/统计/提示）；
4. native 歌词插件的“桌面歌词”需求由官方覆盖；“任务栏嵌入”用任务栏旁悬浮条近似替代，不追求 DLL 兼容；
5. helper overlay 是“插件自定义内容”的逃生通道，不是框架默认歌词方案；
6. **helper 的最终剩余价值**：跨应用悬浮窗/自定义内容（AMLL 风格动画、翻译/罗马音、可视化）、任务栏旁挂件、窗口/音频等官方未暴露能力；纯系统集成（Discord/Steam）优先用 Node 实现，不依赖 helper。

## 0.1 哪些插件不需要 helper

**自定义播放页/主题/歌词样式类插件不需要 helper**，因为它们的本质是在客户端页面内改 DOM/CSS/React：
- 主题、配色、布局、播放页重绘、歌词样式、组件替换：CDP 注入的页面 JS 直接就能做；
- 资源替换（换图片/字体/CSS）：用 `fs.mountFile/mountDir` 把本地文件挂到 host URL 即可，也不需要原生能力；
- 少数需要改页面模块内部逻辑的（hijacks），属于页面 JS 层，不是 native 问题。

helper 只在“内容必须离开客户端页面”时才有意义：窗口装饰（圆角/亚克力/透明）、任务栏旁挂件、跨应用悬浮、音频采集/可视化数据、其他进程窗口操作。

## 1. 目标能力（对应 native 插件）

| 能力 | 覆盖的插件 | 实现层 | 优先级 |
|---|---|---|---|
| 桌面歌词悬浮窗 | RuLyrics / TaskBarLyrics（部分） | .NET WPF/WinForms 透明置顶窗口 | P1 |
| 任务栏/托盘歌词条 | TaskBarLyrics | 托盘 tooltip 或任务栏旁悬浮条（真嵌入任务栏暂不做） | P2 |
| ~~SMTC（系统媒体控制）~~ | InfLink / InfLink-rs | **官方已支持（客户端包内确认含 SMTC 字符串），不需要 helper** | ❌ 移除 |
| Discord Rich Presence | InfLink | Node（Discord RPC IPC） | P2 |
| Steam 好友状态 | yySync-NCM | Node（Steam Web API + 用户 token） | P3 |
| 播放状态/进度 | 6K Labs / 通用 | 页面 store（A2）+ host 转发 | P1（A2 已做基础） |
| 音频循环采集/可视化 | 音频可视化类 | 可选 .NET WASAPI loopback | P3 |
| 窗口/文件/对话框辅助 | 杂项插件 | Node + .NET | P2 |

明确**不做**：进程内 DLL 加载、hook 客户端内部行为（CrashFix 类）、绕过客户端限制。

## 2. 架构

    ┌───────────────┐    HTTP/WS    ┌────────────────┐   JSON-RPC   ┌──────────────────┐
    │ 页面运行时/插件 │ ────────────► │ 本地 host (Node)│ ───────────► │ 可选 .NET 助手    │
    └───────────────┘               └────────────────┘              │ extrancm-helper  │
                                                                     │ SMTC/悬浮窗/音频 │
                                                                     └──────────────────┘

- 页面侧统一入口：`betterncm.host.*`（异步），权限受控；
- host 负责：能力发现（helper 是否存在/版本）、权限确认、转发、超时与降级；
- helper 独立安装/可关闭；不可用时插件得到明确的“不支持”错误。

## 3. API 草案

- `host.overlay.create({kind:'lyrics', topmost, clickThrough, bounds})` / `update` / `close`；
- `host.smtc.publish({title, artist, album, duration, position, playing})` / `clear`；
- `host.discord.setActivity({details, state, timestamps})` / `clear`；
- `host.steam.setStatus({text})`；
- `host.audio.loopbackStart()` → 推流/事件（后续）；
- `host.capabilities()` → 返回 helper 版本与可用能力。

## 3.5 构建方式（已确认环境）

- 机器上**只有 .NET 运行时**（7/8/9 + WindowsDesktop），没有 SDK（`dotnet --list-sdks` 为空）；
- 但没有 SDK 也能编译 WinForms 助手：系统自带 `C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe`（.NET Framework 4.x），单文件 C# + `/target:winexe` 即可产出 exe；
- 备选：用 `dotnet-install.ps1` 装用户级 SDK（约 200MB，免管理员）后 `dotnet publish`；
- 推荐先用 csc 方案做 P1（零安装、Win11 自带 .NET Framework 4.8），验证后再决定是否迁移 SDK。

## 3.6 P1 已完成（2026-12-08）

- `helper/ExtraNCMHelper.cs`：WinForms 透明置顶窗口，DPI-aware，支持 overlay.create/update/show/hide/close/setClickThrough；
- 编译：`npm run build:helper`（csc.exe，无需 SDK），产物 `helper/bin/extrancm-helper.exe`；
- host：`src/host/helper.mjs` 管理子进程 + JSON-RPC（stdin/stdout），接口 `/api/helper/status`、`/api/helper/rpc`；
- 页面 API：`betterncm.host.helperStatus()`、`betterncm.host.capabilities()`、`betterncm.host.overlay.showText/update/hide/close/setClickThrough`；
- 真机验证：桌面截图可见底部居中悬浮窗（页面 API 调用成功）；
- 默认位置：工作区底部居中，可用 `x/y/width/height/fontSize/opacity` 覆盖。

## 3.7 修正后的优先级

1. **官方歌词控制 API（JS，无 helper）**：封装 `setLyrics/setLRCColor/setLRCFont/setDesktopLyricTopMost/showTranslateLyric` 等，真机验证后作为默认歌词方案；
2. **helper P2**：Discord RPC（Node 侧）+ Steam 状态（Node 侧）——官方不做的第三方集成；SMTC 已由官方覆盖，移除；
3. **任务栏旁悬浮条**：近似替代 TaskBarLyrics，不追求嵌入任务栏；
4. **自定义 overlay 示例**：给插件用的内容宿主（非默认歌词）。

## 4. 分阶段

1. **P1**：helper 骨架（.NET 单文件 exe，stdin/stdout JSON-RPC）+ host 能力发现 + 桌面歌词悬浮窗（读 A2 播放状态）；
2. **P2**：托盘/任务栏旁歌词条；SMTC 发布；Discord RPC（Node 原生实现，无需 helper）；
3. **P3**：Steam 状态、音频 loopback、更多窗口能力；
4. **P4**（可选）：评估真正的任务栏嵌入（收益低、兼容差，暂缓）。

## 5. 风险与约束

- helper 是额外 exe：杀软误报、签名、安装/更新成本 → 独立安装、默认不随核心捆绑；
- .NET 运行时依赖：优先 self-contained 单文件发布（体积换易用性）；
- 权限：SMTC/Discord/Steam/窗口能力都要显式授权；
- 维护：helper 与客户端版本无关（不注入），维护成本远低于 native_plugin；
- 对外表述：宿主提供“桌面歌词/SMTC/Discord 等能力”，不承诺兼容具体 native DLL。

## 6. 验收

- 桌面歌词悬浮窗：能用 A2 播放状态驱动显示/隐藏，不遮挡操作、可点穿透；
- SMTC/Discord：系统媒体面板/Discord 状态正确显示；
- 文档：用户能理解“为什么某些插件需要安装伴生组件/替代方案”。
