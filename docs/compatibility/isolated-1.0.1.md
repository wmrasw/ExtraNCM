# 隔离兼容性自动报告（1.0.1 全量 30 插件）

> 自动生成，不代替人工功能结论；人工矩阵见 [COMPATIBILITY.md](../../COMPATIBILITY.md)。
> 本次为 1.0.1 发布后全量 30 插件隔离复测：每个插件独立数据目录与 host/client，只验证安装、加载与页面健康，不代表完整功能测试。

| 项 | 值 |
|---|---|
| 生成时间 | 2026-12-16T08:45:00.051Z |
| 框架版本 | 1.0.1（commit `faa529b`） |
| 客户端版本 | 3.1.44.205670 |
| 结果 | **29 / 30 通过** |
| 命令 | `npm run compat:isolated -- --plugins advanced-playbar,AppleNowPlaying,ncm-better-mv,FuriganaapifixedJanpaneseFonts,md3e-glass-theme,RefinedNowPlayingNext,TinyNCM,daily-recommend-history-30,jp-furigana,jp-furigana-plus,amll-ws-connector,ActionEnhancement,BGEnhanced,DSTrans,DowngradeOK,easy-audio-visualizer,FluentProgressBar-Optimized,JapaneseFonts,HideLyric,LyricBarNext,material-u-theme-ncmv3,MiniLyrics,PluginMarket,rnp-video-background,remove-tracking-attribute,RevivedSource,StyleSnippet,ZoomNCM,ncm-comment-filter,ncm-yotiman --strict --timeout 70000` |
| 源 | https://raw.githubusercontent.com/BetterNCM/BetterNCM-Packed-Plugins/master/ |

## 自动健康

| 插件 | 结果 | 版本 | 备注 |
|---|---|---|---|
|---|---|---|---|
| advanced-playbar | ✅ | 1.3.0 | loaded |
| AppleNowPlaying | ✅ | 0.6.0 | loaded |
| ncm-better-mv | ✅ | 1.1.0 | loaded |
| FuriganaapifixedJanpaneseFonts | ✅ | 1.2.0 | loaded |
| md3e-glass-theme | ✅ | 1.0.12 | loaded |
| RefinedNowPlayingNext | ✅ | 3.0.2 | loaded |
| TinyNCM | ✅ | 1.0.3 | loaded |
| daily-recommend-history-30 | ✅ | 2.2.1 | loaded |
| jp-furigana | ✅ | 1.2.1 | loaded |
| jp-furigana-plus | ✅ | 1.6.5 | loaded |
| amll-ws-connector | ❌ | - | 依赖包含原生插件：InfLinkrs；ExtraNCM 不支持原生插件 |
| ActionEnhancement | ✅ | 0.1.9 | loaded |
| BGEnhanced | ✅ | 0.3.8 | loaded |
| DSTrans | ✅ | 0.7.2 | loaded |
| DowngradeOK | ✅ | 0.0.5 | loaded |
| easy-audio-visualizer | ✅ | 0.3.2 | loaded |
| FluentProgressBar-Optimized | ✅ | 1.0.5 | loaded |
| JapaneseFonts | ✅ | 1.0.3 | loaded |
| HideLyric | ✅ | 1.1.3 | loaded |
| LyricBarNext | ✅ | 1.3.0 | loaded |
| material-u-theme-ncmv3 | ✅ | v1.0.8 | loaded |
| MiniLyrics | ✅ | 0.9.11 | loaded |
| PluginMarket | ✅ | 0.8.4 | loaded |
| rnp-video-background | ✅ | 0.2.2 | loaded |
| remove-tracking-attribute | ✅ | 1.0.2 | loaded |
| RevivedSource | ✅ | 0.1.1 | loaded |
| StyleSnippet | ✅ | 0.2.2 | loaded |
| ZoomNCM | ✅ | 0.2.0 | loaded |
| ncm-comment-filter | ✅ | 0.2.5 | loaded |
| ncm-yotiman | ✅ | 0.1.9 | loaded |

## 说明

- 唯一失败 `amll-ws-connector` 的原因与 0.11.1 基线一致：依赖包含原生插件 `InfLinkrs`，ExtraNCM 不支持原生插件（预期失败）。
- 其余 29 个插件全部安装/加载/页面健康通过；与 0.11.1 全量 29/30 基线一致，无新增失败。
- 上游更新：`AppleNowPlaying` 为 0.6.0（0.11.1 记录为 0.5.70），通过；其他版本与 0.11.1 记录一致。
- 1.0.1 运行时/API/helper 未变；本报告覆盖完整 30 项自动隔离，不代表完整功能/人工矩阵；3.1.41、FM/语音/一起听与人工功能复测仍未重跑。
- 先前 P0 10 插件隔离报告见 [isolated-1.0.0.md](isolated-1.0.0.md)；1.0.1 全量结果覆盖 P0 10 插件。
