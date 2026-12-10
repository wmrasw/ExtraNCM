> **历史快照（2026-12-07）**：早期路线/决策，部分内容已被现行实现推翻；当前边界见 [docs/framework/boundary.md](../framework/boundary.md)。

# BetterNCM 接手 / 从零重构 — 决策与路线建议

> 生成时间：2026-12-07（Asia/Shanghai）
> 依据：本地 recon（recon/ 下参考仓库快照 + 3 份侦察笔记）、线上仓库状态、以及本机环境探测（recon/env.ps1）。
> 结论会随网易云客户端/前端包更新而变化，本文所有"事实"都标注了来源与日期。

---

## 0. TL;DR

1. "接手 BetterNCM 这个品牌"不可行：上游仓库已改名 chromatic，master 分支没有 LICENSE、也不含网易云代码；v2 分支才是 BetterNCM 1.3.4，GPL-3.0；插件库/插件源仍由原作者 MicroBlock 控制且仍在活跃维护。没有可接手的官方入口。
2. "接手插件生态"可行且值得做：插件索引现在有 89 个插件、插件库 2026-12-07 仍在合并更新；3.1.41 上已有实现实测 21/22 个真实插件可加载。生态是护城河，注入器/分发层反而是可以重写的部分。
3. 不要从零发明插件 API：兼容 BetterNCM v2 的插件契约（betterncm.*、plugin 生命周期、React 桥、.plugin/manifest）是 MVP 最短路径；GPL-3.0 允许复用 v2 的 JS 框架（保留版权与许可声明）。
4. 首版注入走 CDP（调试端口），不要先做 DLL 代理：免管理员、零文件改动、绕开客户端对 msimg32.dll 的文件名检测；本机（非管理员、无 MSVC）也只有这条路能当天跑通。原生代理留作 P4 可选增强。
5. 真正的长期成本在版本适配：客户端约一月一更（本机已是 3.1.37，社区最新约 3.1.44），前端包 web.pack 还会独立热更新（CSS-module 哈希、webpack chunk 名都会变）。框架必须把选择器/hijack/版本矩阵做成数据而不是代码。
6. 本机 P0 验证只需一次重启：poc/cdp-probe.mjs 已写好，验证 3.1.37 是否接受 --remote-debugging-port、能否读到 window.channel。需要确认后执行（会中断当前播放）。

---

## 1. 现状事实（截至 2026-12-07）

### 1.1 上游时间线

| 时间 | 事实 | 证据 |
|---|---|---|
| 2023-12-17 | BetterNCM 1.3.1 适配网易云 3.0.x | releases |
| 2024-10-02 | BetterNCM 最后正式版 1.3.4 | releases atom |
| 之后 | 作者说明"去用 QQ 音乐了，本项目维护优先级低"，代码重写为通用注入器 chromatic，原仓库名 301 重定向 | chromatic README |
| 2025-06-21 | chromatic 发布 2.0.0-pre，之后无正式版 | releases |
| 2026-03-31 | chromatic 最后一次提交（之后 8 个月无提交） | commits atom |
| 2026-12-07 | BetterNCM 插件库仍在更新（当天有合并），原作者 MicroBlock 仍在合并插件 PR | commits + contributors |
| 2026-12-07 | 社区出现多个 3.1.x 兼容实现（见 2.2） | 各仓库 |

### 1.2 许可证现状（决定"能拿什么"）

| 资产 | 许可证 | 能否复用/再分发 |
|---|---|---|
| std-microblock/chromatic 的 v2 分支（= BetterNCM 1.3.4，含 C++ 原生 + JS 框架） | GPL-3.0（LICENSE 35,149 B） | 可 fork/修改/再分发，需保留 GPL 与版权声明 |
| std-microblock/chromatic 的 master（现 chromatic 通用注入器） | 无 LICENSE（API license=null） | 默认保留所有权利，不可再分发；只可作阅读参考 |
| BetterNCM/js-framework（v2 的子模块仓） | 仓库自身无 LICENSE（随 v2 整体以 GPL-3.0 分发） | 从 v2 仓库取用并在 GPL 下分发；单独取该仓有风险 |
| BetterNCM/BetterNCM-Plugins（插件索引） | 仓库无 LICENSE；各插件各自有许可证 | 索引数据可镜像引用，插件遵循各自许可 |
| 各社区兼容层 | 见 2.2（Leafmy GPL-3.0；NextNCM 无许可证） | 见下 |

> 这条很关键：NextNCM 是 chromatic master 的 fork，而 master 无许可证，因此 NextNCM 的代码默认不可合法再分发。如果目标是公开项目，参考它的思路可以，直接拿它的代码不行。

### 1.3 客户端侧（3.1.4x，来自 recon 实测与文档）

- 多进程 CEF 91（Main / GPU / Renderer，--no-sandbox），页面 orpheus://orpheus/pub/app.html。
- 前端会独立热更新：安装包 orpheus.ntpk 与用户目录 web.pack 是两个构建，CSS-module 类名/hash 与 chunk 名会变，因此改包方案无效，只能运行期注入。
- 包签名：NTPK = RSA-512/SHA-1 签名，无私钥，不能改包。
- 反篡改：3.1.35+ 客户端会检查安装目录是否存在 msimg32.dll（文件名检测，不是内存扫描），命中则上报 existThirdPlugin 并可能拒绝启动；检测名单目前只发现这一个名字。
- 可用通道：version.dll 代理（需管理员写 Program Files，实测 Main/Gpu/Renderer 全命中）、CDP --remote-debugging-port（实测可用，页面内可注入 JS/CSS）、winmm.dll（备选）。
- JS 与原生桥：页面自带 V8 extension window.channel（13 个函数）与 dbg.Command（250 条命令 / 15 个命名空间），这是新框架可以直接复用的客户端能力。
- 风险项（远程 abtest 可切）：单进程化（--type=renderer 消失则注入静默失效）、网易自身 CEF hook（enableCefHook）、遥测上报。

### 1.4 本机环境（实测，2026-12-07）

| 项 | 值 | 对方案的含义 |
|---|---|---|
| 网易云 | C:/Program Files/Netease/CloudMusic，3.1.37.205354（官方安装版） | 低于社区适配基线 3.1.41，需实测兼容性；建议 P0 后升级到 3.1.41/3.1.44 再定基线 |
| 运行状态 | 正在运行，Main/GPU/Renderer 多进程，--no-sandbox | 结构符合 CDP 注入前提 |
| 前端包 | %LOCALAPPDATA%/Netease/CloudMusic/web.pack 36.7 MB（2026-08-21） | 独立于客户端版本，适配要记录 COMMITHASH |
| 权限 | 非管理员 | 写 Program Files 的 DLL 代理路线当前不可行，首选 CDP |
| 工具链 | Node 24.21、npm、git、python 3.14、dotnet；无 MSVC/cl/cmake/cargo/xmake | 纯 JS/TS 路线现实；原生代理需先装 VS Build Tools（P4 再考虑） |
| 现有 mod | 未安装 BetterNCM（无 C:/betterncm、无 %LOCALAPPDATA%/BetternCM） | 干净环境，可做 P0，不影响既有数据 |

---

## 2. 三条路线怎么选

### 路线 A：接手上游 BetterNCM / 成为官方维护者 —— 不可行

- 上游没有交接入口：作者仍控制 chromatic 与 BetterNCM 组织；master 无许可证；插件库仍在正常运转（作者亲自合并 PR），没有求接手的信号。
- 唯一合法路径是 fork v2（GPL-3.0），但那不叫接手，叫另起分支。
- 结论：不要把它当作路线，只把它当作代码与契约来源。

### 路线 B：接手一个现成的社区兼容项目 —— 可作为参考/合作，不宜作为收购靶子

| 项目 | 目标客户端 | 现状 | 能不能接 |
|---|---|---|---|
| Leafmy/BetterNCM-v3 | 3.1.41（官方安装版） | GPL-3.0；单 commit 快照（2026-10-15）；有 Setup/Portable 发行包；文档 4000 行；实测插件 21/22；0 星 | 来源干净、工程完整，但无社区、无后续维护；可作参考实现或联系作者合作 |
| yuzh0816/NextNCM | 商店 MSIX 3.1.23 | chromatic master fork（2026-12-05），无许可证；无 Release，需自编译；注入思路（MSIX 激活 + 线程劫持 + IAT hook）有参考价值 | 代码不可再分发；只能参考思路 |
| OyangDer/betterncm-mac | macOS 3.1.14 | GPL-3.0，活跃，7 星 | 平台不同，可参考 CDP 注入实现 |
| EatKFCinMc/better-orpheus | 自建客户端 Open Orpheus，锁 2.10.13 | 活跃，GPL | 不是新版客户端方案 |

结论：这些项目都是单人、单点快照，还没有形成社区项目；接手它们不如直接做自己的，但要把它们当参考实现与兼容性测试素材。

### 路线 C：新项目 + 兼容既有插件生态（推荐）

定位：接住 89 个插件的 3.1.x 运行时，而不是重写一个 BetterNCM。

- 加载器/注入/宿主/安装器/市场 = 自研；
- 插件契约 = 兼容 v2（GPL 复用 JS 框架，保留声明）；
- 插件本身 = 不重写，让现有插件跑起来；对 2.x DOM 断层导致的失效插件，逐个做 3.x 适配（这是差异化价值）。
- 品牌/名称必须新起（不能用 BetterNCM；参考第 6 节的命名冲突提醒）。

为什么不是纯从零：插件 API/生命周期/React 桥/市场索引是三年积累的事实契约，89 个插件不会为新 API 重写；从零应指底层（注入、宿主、分发），不是生态。

---

## 3. 推荐架构（新项目）

    NCM 客户端(CEF91)                    你的项目
    ┌────────────────────┐   CDP(WS)   ┌─────────────────────────────────────┐
    │ Main/GPU/Renderer  │◄───────────►│ loader / agent (Node, 常驻托盘)      │
    │  orpheus://app.html│             │  · 定位客户端/启动带调试端口/守护     │
    │  window.channel    │             │  · CDP 连接、document-start 注入     │
    │  dbg.Command       │             │  · 崩溃/刷新后自动重注入             │
    └────────────────────┘             │  · 版本探测 + 适配选择               │
                                       ├─────────────────────────────────────┤
                                       │ preload.js (document-start)          │
                                       │  · webpack hijack 规则（数据驱动）   │
                                       ├─────────────────────────────────────┤
                                       │ framework.js (兼容 v2 契约)          │
                                       │  · betterncm.* API / plugin 生命周期 │
                                       │  · React 桥 / 管理面板               │
                                       ├─────────────────────────────────────┤
                                       │ host (本地 HTTP, 127.0.0.1 + token)  │
                                       │  · fs(限定目录)/配置/插件发现        │
                                       │  · channel.call 原生命令代理         │
                                       │  · 市场索引/镜像/校验/下载           │
                                       └─────────────────────────────────────┘

### 3.1 组件与取舍

| 组件 | 建议实现 | 复用/自研 | 备注 |
|---|---|---|---|
| 注入 | CDP --remote-debugging-port，Page.addScriptToEvaluateOnNewDocument 注入 preload；断线/刷新自动重注入 | 自研（参考 Leafmy tools/cdp_*.mjs） | 免管理员；限制：桌面歌词/迷你播放器是独立窗口，不在 CDP target 内 |
| 原生能力 | 本地 host 用 Node fs/child_process 做 shim；channel.call 走页面内代理转发 | 自研 | 覆盖 v2 插件绝大多数 fs/app 需求 |
| 插件契约 | 兼容 v2：.plugin(zip)、manifest、plugin 生命周期、betterncm.*、React 桥 | 复用 v2 js-framework（GPL）并改造 | v2 JS 框架约 2k 行，原生桥接口替换为 HTTP |
| 管理 UI | 复用 v2 plugin-manager 或自写轻量面板 | 复用+自研 | 入口按钮要自适应（3.x 原选择器已失效） |
| 市场 | 兼容官方 plugins-list 索引；多镜像（gitcode 403 时回退）；sha256 校验；离线内置源 | 自研 | 89 个插件，索引每天更新 |
| 版本适配 | selectors.json（按客户端版本+web.pack hash）、hijacks.json 规则、启动自检 + 诊断页 | 自研（数据驱动） | 长期维护成本的核心 |
| 分发 | Portable（免安装、用户目录、免管理员）优先；安装器做备份/还原/卸载 | 自研 | 不做全局注入，避免杀软与权限问题 |
| 原生代理（可选） | version.dll 代理（管理员），补 native_plugin/fs.mountFile 等 | P4 | 需 MSVC；且避开 msimg32 文件名 |

### 3.2 技术栈建议（贴合本机）

- TypeScript + Node 24（loader/host/preload/framework 全 JS 生态）；打包用 Node SEA 或自带 node.exe（参考 Leafmy 自带 Node 24 的做法）。
- 前端面板：React（与 v2 插件生态同栈，避免再引入 React 版本冲突；3.1.x 页面自带 React 版本需实测）。
- 原生代理：暂不做；如确需，再引入 C++/xmake 或 Rust，并单独评估管理员权限/杀软。
- 测试：以真实插件为回归集（先锁定 5 到 10 个高频插件：RefinedNowPlayingNext、LyricBar、MaterialYouTheme、TaskBarLyrics、InfLink、AppleNowPlaying、BGEnhanced、FluentMusicCover 等），每次客户端/前端更新跑兼容矩阵。

### 3.3 最小可行插件 API 集（P1 目标）

P1 只实现让上述插件跑起来的最小集（细节见 recon/notes/plugin-api.md）：

- 插件发现/加载：.plugin 与解包目录、manifest 解析、ncm3-compatible 与 ncm-version-req 门禁、startup_script 与 main 入口、插件隔离与错误上报。
- betterncm.fs（读插件目录、插件数据目录）、betterncm.app（版本、重启、日志）、betterncm.ncm（播放状态/控制，3.1.x 部分失效需用 channel.call 与 InfLink 兜底）、betterncm.utils、React 桥 window.h 与 window.f。
- 管理面板：插件列表/开关/重载/安全模式/日志/诊断。
- 市场：读索引、下载、装/卸/更新。

---

## 4. 路线图与工作量（单人 + AI 辅助的估算）

| 阶段 | 内容 | 验收标准 | 估时 |
|---|---|---|---|
| P0 | CDP 可行性探针（本机 3.1.37）：调试端口、window.channel、APP_CONF、web.pack COMMITHASH、DOM 选择器基线 | poc/cdp-probe.mjs 输出完整 JSON；能注入一个可见标记 | 0.5 到 1 天 |
| P1 | loader + preload + framework 骨架 + host fs/app shim + 管理面板；目标插件 5 个 | 5 个插件在 3.1.37/3.1.41 上加载、面板可开关 | 1 到 2 周 |
| P2 | 市场（索引/镜像/校验/离线）+ 插件数据目录约定 + 安全模式 + 诊断日志 | 能从市场安装并运行 10 个插件 | 1 周 |
| P3 | 版本适配层 + 兼容矩阵脚本 + Portable 打包 + 自更新/卸载 | 换 3.1.41/3.1.44 不改代码（只改 json）；一键卸载可还原 | 1 到 2 周 |
| P4（可选） | version.dll 原生代理（管理员）+ native_plugin/fs.mountFile | 原生插件可用；杀软误报评估 | 2 到 4 周 |
| 持续 | 客户端/前端更新后的适配、插件兼容回归、市场运维 | 每次更新 1 到 3 天内恢复 | 每周数小时到 1 天 |

参考体量：Leafmy/BetterNCM-v3 是约 9k 行实现 + 约 4k 行文档（单 commit 快照）；NextNCM 只做了注入层（launcher/bootstrap 约 2.9k 行 + 1.7k 行 compat 插件）。这说明"可用 MVP"在有 AI 辅助的开发者手里是数周级，而不是数月级。

---

## 5. 风险与合规

| 风险 | 说明 | 缓解 |
|---|---|---|
| 客户端反篡改升级 | 目前只检测 msimg32.dll 文件名；未来可能扩展名单或加内存扫描 | 不用被检测的文件名；首选 CDP 零文件改动；不 patch 代码段 |
| 远程 abtest | 单进程化 / 网易自身 CEF hook 可让注入静默失效 | 启动自检 + 明确诊断；CDP 与原生代理互为回退 |
| 前端热更新 | web.pack 独立更新导致选择器/hijack 失效 | 适配数据化 + COMMITHASH 记录 + 自愈重注入 + 快速发布机制 |
| 账号/ToS | 注入客户端可能违反服务条款，存在账号风险 | 不提供去广告/绕过会员/DRM 功能；免责声明；开源透明 |
| 杀软误报 | DLL 代理/注入易被标记 | 首版不做 DLL；Portable 模式；不写系统目录 |
| GPL 合规 | 复用 v2 代码必须 GPL 分发 | 保留 LICENSE/NOTICE；不复用无许可证的 chromatic master/NextNCM 代码 |
| 品牌 | BetterNCM 属于原作者 | 新名称 + 明确"兼容 BetterNCM 插件"表述 |
| 维护成本 | 客户端约月更、前端热更，单人维护压力大 | 数据驱动适配 + 兼容矩阵 CI + 插件作者社区 |

---

## 6. 需要你拍板的 5 件事

1. 路线：直接 C（新项目 + 兼容生态），还是先用 B 里的 Leafmy 项目跑起来验证需求，再决定自研？
2. 平台范围：Windows 官方安装版优先？商店 MSIX 版、macOS 是否要覆盖（覆盖会显著增加注入层工作量）？
3. 插件兼容目标：只保证主流 10 个插件可用，还是要追 89 个索引插件的整体兼容率？
4. 分发形态：公开开源项目（需要命名、GPL、发布/更新/杀软策略），还是先自用（可以更激进、少做打磨）？
5. P0 授权：是否允许我在你机器上重启一次网易云做 CDP 探针（会中断当前播放；探针只读、不改客户端文件）？

另：项目公开名定为 **ExtraNCM**，避免与 yuzh0816 的仓库重名（且该仓库无许可证），也避免品牌/检索问题。

---

## 7. 参考材料索引

- recon/：chromatic（master）、chromatic-v2（GPL 原生实现）、js-framework、plugin-market、nextncm、betterncm-v3 的快照副本。
- recon/betterncm-v3/docs/：00 基线、01 架构、03 原生桥、04 反篡改、05 兼容矩阵、06 插件框架、11 hijack 引擎、14 插件开发、19 发行、21 市场（4000 行高密度实测文档，强烈建议通读）。
- recon/notes/plugin-api.md、recon/notes/betterncm-v3-arch.md、recon/notes/native-injection.md：本轮三个侦察子代理的产出（API 契约、兼容层架构、注入路线对比）。
- poc/cdp-probe.mjs：P0 探针（待授权运行）。

---

## 8. 注入层侦察补充（recon-injection，2026-12-07）

- **BetterNCM 1.3.4 的 JS 与原生通道不是命名管道**：是 127.0.0.1 上的 HTTP（httplib）+ 每次启动随机 64 字节 API key（chromatic-v2/src/App.cpp:44-47,486-488）；named pipe / 共享内存代码存在但未使用。新项目用自己的本地 HTTP host 是同一思路，可直接沿用。
- **v3 的 version.dll 代理只到 milestone 1**：payload 仅实现到早期阶段（betterncm-v3/loader/version_proxy/payload.cpp:150-184），它真正能工作的路径是 CDP；且 MSIX 版不适用（全仓无 WindowsApps/MSIX 处理）。这进一步支持"首版只做 CDP"。
- **CDP 在商店 MSIX 版上是否可用未实测**（激活时能否带 --remote-debugging-port 无本地证据）→ 若将来要覆盖商店版，这是第一个待验证项。
- 推荐的降级链：L0 全原生（最强、维护最重）→ L1 自研 injectee（参考 chromatic/src/injectee 的 QuickJS + 文件热重载）→ **L2 纯 CDP（先落地）** → L3 只读主题。
- 已知坑（3.1.4x）：document-start 时无 body、注入不跨页面 reload、Page.captureScreenshot 超时、桌面歌词/迷你播放器是独立窗口不在 CDP target、拦截 webpackJsonp 但规则为空也会白屏、单进程 abtest 会让 --type=renderer 分支消失。

---

## 9. 插件契约侦察补充（recon-plugin-api，2026-12-07）

- **兼容门禁要自己定，别照抄上游**：原生硬门禁 = disable_list 命中 /（3.x 且 ncm3-compatible !== true）/ ncm-version-req 不满足 → 连解压都不做；而 ncm3-compatible 原生默认 false，上游在 3.x 会静默禁用 17/22（77%）真实插件。v3 实测放宽为"未声明也加载" → 新项目建议默认加载 + 诊断提示。
- **官方 JS 框架的 loadAfter 排序是坏的**（在空数组上排序，之后 Promise.all 并发加载）→ 新框架必须自己修，否则插件加载顺序不可控。
- **API 是两层**：betterncm_native = C++ V8 同步注入（官方 d.ts 只声明 7 个）；betterncm.* = 薄 HTTP 客户端打本机 httplib（带 BETTERNCM_API_KEY 的 /api/*，401 兜底）；纯 JS 只有 utils/react/plugin 与 ncm 搜索。我们的"本地 host + 页面 shim"与其同构。
- **startup_script 与 injects.Main 不是一回事**：前者由原生在 onLoadStart（页面脚本前）注入、没有 plugin 对象；后者由 JS 在 DOMContentLoaded 后执行、带 plugin 形参。官方 JS 完全不读 startup_script，v3 也不执行 → 依赖它的插件会静默变空插件。新项目可以用 CDP 的 addScriptToEvaluateOnNewDocument 真正支持 startup_script（差异化机会）。
- **市场契约**：索引是顶层数组；URL 规则为 base + plugins.json 与 base + file-url（file-url 需含 plugins/ 前缀）；官方自动更新的源来自 microblock.cc/bncm-config.txt 两行（文档未写，从原生源码读出）→ 自建项目应自带源与镜像，不依赖原作者服务器。
- **最小兼容集**：8 项必须 + 6 项建议 + 4 项可省；6 个真实踩坑（plugin 必须是闭包形参、未实现 API 要返回正确空值、APP_CONF 只读、多参回调只取第一个、非 ESM 入口、插件 slug 不能改）。
- **最优先待验证**：window.APP_CONF 在 3.1.41 究竟存不存在（两份本地文档矛盾：01-architecture 说实测存在，06/PLUGIN-COMPAT 说 undefined）→ P0 的 CDP 探针一次定案（探针已读 APP_CONF.appver）。

---

## 后续计划更新（2026-12-08）：跨宿主兼容（Open Orpheus）

- **结论**：列入后续计划 P2，不改变当前 Windows 优先路线；
- **理由**：Open Orpheus 为 MIT，与我们 Apache-2.0 兼容；它是跨平台新宿主（Electron），兼容后可把 BetterNCM 插件兼容层 + 管理器/市场带给 Linux/macOS 用户；
- **形态**：优先以 Open Orpheus 宿主插件（main realm）做适配器，而非 fork 其宿主；
- **前置条件**：Windows 版本发布且核心稳定（真实插件矩阵、hijack 策略确定）、上游插件 API 稳定或愿意协作；
- **工作量**：services（托盘/热键/通知/桌面歌词）重实现、页面运行时注入方式改造、市场格式差异评估；
- 详细分析：docs/host-portability.md、docs/landscape.md。

## hijack 路线最终选择（2026-12-08）

- CDP Fetch 改写 orpheus:// 不可行（实验确认）；
- 不采用 webpackJsonp 拦截（白屏风险）；
- 采用 **CDP Debugger 在 chunk 执行前改写脚本**：版本区间 + URL 前缀 + 四种动作，已真机验证；
- `getSucceededHijacks` 对接、诊断 `/api/hijacks`；
- 详见 docs/hijacks-plan.md。
