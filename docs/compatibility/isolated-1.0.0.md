# 隔离兼容性自动报告（1.0.0）

> 自动生成，不代替人工功能结论；人工矩阵见 [COMPATIBILITY.md](../../COMPATIBILITY.md)。
> 本次为 1.0.0 发布后 P0 10 插件隔离复测：每个插件独立数据目录与 host/client，只验证安装、加载与页面健康，不代表完整功能测试。

| 项 | 值 |
|---|---|
| 生成时间 | 2026-12-16T06:22:12.285Z |
| 框架版本 | 1.0.0（tag `v1.0.0` / commit `9a84a07`） |
| 客户端版本 | 3.1.44.205670 |
| 结果 | **10 / 10 通过** |
| 命令 | `npm run compat:isolated -- --plugins advanced-playbar,AppleNowPlaying,ncm-better-mv,FuriganaapifixedJanpaneseFonts,md3e-glass-theme,RefinedNowPlayingNext,TinyNCM,daily-recommend-history-30,jp-furigana,jp-furigana-plus --strict --timeout 90000` |
| 源 | https://raw.githubusercontent.com/BetterNCM/BetterNCM-Packed-Plugins/master/ |

## 自动健康

| 插件 | 结果 | 版本 | 备注 |
|---|---|---|---|
| advanced-playbar | ✅ | 1.3.0 | loaded |
| AppleNowPlaying | ✅ | 0.6.0 | loaded（上游最新，之前矩阵记录为 0.5.70） |
| ncm-better-mv | ✅ | 1.1.0 | loaded |
| FuriganaapifixedJanpaneseFonts | ✅ | 1.2.0 | loaded |
| md3e-glass-theme | ✅ | 1.0.12 | loaded |
| RefinedNowPlayingNext | ✅ | 3.0.2 | loaded |
| TinyNCM | ✅ | 1.0.3 | loaded |
| daily-recommend-history-30 | ✅ | 2.2.1 | loaded |
| jp-furigana | ✅ | 1.2.1 | loaded |
| jp-furigana-plus | ✅ | 1.6.5 | loaded |

## 说明与边界

- 本次只覆盖 P0 10 个插件的隔离安装/加载/页面健康；完整 30 插件矩阵、3.1.41 与人工功能复测未在 1.0.0 重跑。
- 同实例批量加载会互相覆盖主题/播放页/DOM，批量 smoke 结果不能作为单个插件兼容结论；P0 10 插件逐个隔离结果见上。
- 1.0.0 同实例 smoke：使用 P0 稳定子集 7 插件（advanced-playbar、AppleNowPlaying、ncm-better-mv、md3e-glass-theme、RefinedNowPlayingNext、TinyNCM、daily-recommend-history-30）在 3.1.44 隔离环境通过 **17/17**（hijack 3 规则、boot mask、v2、管理器等）；把 3 个重字体插件也同装时，dev 重载会使页面恢复超过阈值触发客户端自动重启，未作为 smoke 结论。
