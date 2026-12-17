# 1.1.2 基线补跑与 loader reload 健康计时修复

> 日期：2026-12-17
> 框架：ExtraNCM 1.1.3（包含 1.1.2 之后未发布的 loader reload 健康计时修复）
> 客户端：3.1.41.205564 与 3.1.44.205670
> 相关：[baseline.md](baseline.md)、[COMPATIBILITY.md](../../COMPATIBILITY.md)

本轮补跑两项旧缺口：3.1.41 基线 smoke，以及全量 P0 10 插件同实例 smoke；随后修复了复测中暴露的 loader 健康计时问题并复测。只覆盖 `npm run smoke` 与加载/页面健康，不替代逐插件人工功能复测。

## 环境

- 3.1.41.205564：从本机 `NCM-backup` 的 3.1.41 备份安装目录启动 `cloudmusic.exe`，复制备份 `userdata` 到隔离 `LOCALAPPDATA`；未改 `Program Files` 或日常数据。
- 3.1.44.205670：官方安装版 `C:/Program Files/Netease/CloudMusic/cloudmusic.exe`，使用空的隔离 `LOCALAPPDATA`。
- 两端均由 1.1.2 源码 host 以 `--remote-debugging-port` 注入；插件从 `BetterNCM/BetterNCM-Packed-Plugins` 当前索引安装。
- P0 7 稳定子集：`advanced-playbar` 1.3.0、`AppleNowPlaying` 0.6.0、`ncm-better-mv` 1.1.0、`md3e-glass-theme` 1.0.12、`RefinedNowPlayingNext` 3.0.2、`TinyNCM` 1.0.3、`daily-recommend-history-30` 2.2.1。
- 全量 P0 10：上述 7 个 + `FuriganaapifixedJanpaneseFonts` 1.2.0、`jp-furigana` 1.2.1、`jp-furigana-plus` 1.6.5（3 个重字体插件）。

## 修复前（1.1.2 原样）

| 客户端 | 插件集 | 结果 | 备注 |
|---|---|---|---|
| 3.1.41.205564 | P0 7 | ✅ `npm run smoke` 17/17 | 7 个 loaded；`hijack` 2 规则 0 错误、`rnp` 生效、`v2` 通过 |
| 3.1.41.205564 | P0 10 | ⚠️ 不作通过结论 | smoke 命令本身 17/17；随后 smoke 清理 `v2-smoke` 触发 dev reload 时，页面被判定 `page root empty after load` 并自动重启（CDP port 60018→49607，host bootId 不变）；重启后 10 个插件重新 loaded |
| 3.1.44.205670 | P0 7 | ✅ `npm run smoke` 17/17 | 与历史一致 |
| 3.1.44.205670 | P0 10 | ❌ 16/17 | 安装重字体后先发生一次 `page root empty after load` 自动重启；随后 v2-smoke reload 后 smoke 唯一失败：`v2 runtime 未加载`；之后 10 个插件 loaded |

## 根因与修复

- 根因：loader 的 18s 健康阈值用 `loadAt` 计时；`loadAt` 在 attach / loader 自己的 reload 更新，但 plugin-state / dev-change 触发的 `loader.reloadPage` 没有重置它。页面刚被外部 reload、root 仍为空时，watchdog 按旧时间戳判 `page root empty after load` → `recoverRuntime` 自动重启。
- 修复：`src/loader/index.mjs` 的主框架 `Page.frameNavigated` 事件与 `reloadPage` 均重置 `loadAt`，让每次主文档加载都获得完整健康宽限。
- 回归：`test/loader-reload-health.test.mjs`；`npm test` **210 pass / 0 fail**，`npm run check` **154 文件 0 失败**。

## 修复后复测

| 客户端 | 插件集 | 结果 | 备注 |
|---|---|---|---|
| 3.1.44.205670 | P0 10 | ✅ `npm run smoke` 17/17 | smoke 后 dev reload：plugins loaded 11→10；无 `page root empty after load` / 自动重启；稳定保持 10 loaded |
| 3.1.41.205564 | P0 10 | ✅ `npm run smoke` 17/17 | 同上；无自动重启 |

- 修复后两个版本均 Cold start 到 10 loaded，再跑 `npm run smoke` 17/17，清理 `v2-smoke` 后的 dev reload 正常回到 10 loaded。
- P0 7 子集在修复前已分别在 3.1.41 / 3.1.44 通过 17/17；修复未改变该结论。

## 仍未覆盖

- FM / 语音 / 一起听真实页面、WebView2 缺失/数据保留分支、完整人工功能复测仍待补跑。