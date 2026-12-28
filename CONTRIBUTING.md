# 贡献指南（Contributing）

感谢你愿意参与。这个项目的目标是成为网易云音乐 3.1.x 的**公共插件宿主框架**，
定位类似 BetterNCM（面向单款软件的插件框架）：框架只负责加载器、管理器、插件 API 和 UI 基座，功能一律由插件提供。

## 可以先看这些

- 项目边界：[docs/framework/boundary.md](docs/framework/boundary.md)
- v2 插件契约：[docs/plugin/spec-v2.md](docs/plugin/spec-v2.md)
- 当前状态：[docs/STATUS.md](docs/STATUS.md)
- 路线与验收等内部资料：工作区 `../ExtraNCM-internal-docs/NextNCM/docs/framework/roadmap.md`

## 欢迎的贡献

- **适配规则**：客户端版本变化后的选择器映射、hijack 规则、版本矩阵数据（最容易上手）；
- **插件适配**：让某个存量插件在新版客户端可用，并补一条兼容记录；
- **测试与夹具**：纯逻辑单测、插件包样例、兼容性脚本；
- **文档**：安装/使用/插件开发/迁移说明、英文翻译；
- **UI / 组件库**：管理器界面、设置页 schema、主题 token（需要先讨论设计）。

## 不接受的贡献

- 把业务功能（美化、优化、歌词、主题等）写进核心；它们应该是标准插件；
- 任何来源的 GPL/AGPL 代码、或从前项目复制来的代码/文档原文（本项目是 clean-room 重写）；
- 绕过客户端签名、完整性校验、DRM、会员限制的代码；
- 给“官方插件”或某个插件开后门/私有权限的设计；
- 以“阻止更新/突破限制”为目标的框架内置能力（这类只能以独立插件形式存在）。

## 许可与 DCO

- 代码贡献按 **Apache-2.0** 授权（见 `LICENSE`）。
- 文档、README、文档图片按 **CC BY 4.0** 授权（见 `LICENSE-DOCS`）；提交文档即表示同意以该许可发布。
- 插件示例目录中的代码仍按 Apache-2.0，不作为文档 relicensing。
- 提交需要 DCO 签署：`git commit -s`。
- 不要提交来源不明的第三方文档、图片或代码；引用他人内容需保留署名和许可。

## 开发环境

需要 Node.js 20+（CI 使用 22/24，开发机验证 24）。

    npm ci
    npm run build      # 构建页面运行时 bundle + 管理器 UI
    npm test           # 单测（pretest 会先构建）
    npm start          # 需要先以调试端口启动客户端
    npm run check:links # 文档链接检查

先启动客户端调试端口：

    powershell -File poc/restart-debug.ps1

## 代码结构

- src/main.mjs：入口（本地 host + loader + 插件扫描）
- src/host/：本地服务、插件扫描、文件 API
- src/loader/：CDP 连接、注入、重连
- src/page/runtime/：页面内运行时（模块化，构建成单文件注入）
- src/page/runtime/index.js：运行时入口
- build/：构建产物（不提交）
- poc/：探针脚本与实验
- docs/：设计文档与插件契约（见 docs/README.md）
- packages/、types/：脚手架包与 v2 类型声明

## PR 规则

1. 小步提交：一个 PR 只做一件事；内核与适配规则尽量分开。
2. 必须能过 CI：语法检查、文档链接、发布事实源、单测与示例构建；Windows build 另做宿主/helper/便携版/安装器构建。
3. 行为变化要有测试或兼容记录；修适配要附客户端版本与复现步骤。
4. 提交信息用 Conventional Commits 风格（feat/fix/docs/test/chore/refactor）。
5. 所有提交需要 Developer Certificate of Origin（DCO），使用 `git commit -s` 签署；PR 会用 CI 自动检查。
6. 涉及安全或注入行为的改动，先开 issue 讨论，不要直接提大 PR。

## 兼容性承诺

本项目**不承诺永久兼容**。客户端会持续更新，我们采用：

- 已验证 / 兼容模式 / 不支持 三档标注；
- 兼容矩阵与适配数据化，客户端更新后优先修数据而不是改内核；
- 不承诺“所有插件可用”，只承诺“目标插件集合 + 明确已知问题”。


## 安全问题

请不要在公开 issue 中披露可被利用的安全问题，按 SECURITY.md 的流程私密报告。
