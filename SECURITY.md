# 安全策略（Security Policy）

## 报告问题

请使用 GitHub 的私密漏洞报告（Security → Advisories → New draft security advisory），
不要在公开 issue 中披露细节。

报告时请附上：框架版本、客户端版本、复现步骤、影响范围（是否可导致任意代码执行、
权限绕过、数据泄露、拒绝服务等）。

## 支持范围

- 本项目代码（loader / host / 页面运行时 / 管理器）；
- 不包含第三方插件本身的问题（请报告给插件作者）；
- 不包含网易云音乐客户端自身的问题（请报告给网易）。

## 处理方式

- 确认后尽快修复并在 release notes 中说明；
- 恶意插件会被移出官方索引并加入黑名单；
- 框架不提供绕过客户端签名/完整性校验的能力；相关“功能”不属于本项目范围。

## 更新信任模型

- 自动更新信任 GitHub 仓库 master 的 `update.json` 与对应 GitHub Release 资产；
- 当前不对更新清单做独立签名；HTTPS、SHA256 和 `check:release` 只能防传输错误/配置错误，不能防 GitHub 账号或仓库被接管；
- 当前已启用 GitHub `release` environment 人工审批（reviewer 为维护者，允许自审，admin 可绕过）；**master 分支保护与 tag protection 尚未启用**（GitHub 实测 404 / rulesets 为空），`release` environment 也未限制仅 master 分支部署；发布窗口内必须冻结 master，workflow 已锁定 build/publish 同一 `github.sha`（详见 [docs/framework/release.md](docs/framework/release.md)）；
- 维护者仍须启用 GitHub 2FA、分支保护与 tag protection，并限制 Release 发布权限；2FA 属于维护者账号要求，本仓库文档不声称已核验；在分支/tag 保护启用前，不要将现有 `release` environment 审批理解为已具备这些保护；
- 需要独立验证的用户应关闭自动更新，手动下载 Release 资产并自行核对构建来源/哈希。
