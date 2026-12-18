# Open Orpheus BetterNCM v1 兼容层 PoC 归档（2026-12-18）

> 历史快照，不作为当前主线实现依据。当前状态以 [docs/STATUS.md](../../STATUS.md) 为唯一事实源；结论摘要见 [docs/framework/landscape.md](../../framework/landscape.md) §8。

本目录是在 2026-12-18 把被 gitignore 的 `runtime/review/bnm-compat-poc/` 冻结复制到版本库的存档：Open Orpheus 0.22.3 上、以外部 main-realm 插件实现的 BetterNCM v1 兼容层可行性 PoC。

## 怎么读

- [`RUNBOOK.md`](RUNBOOK.md)：原 PoC 工作记录（英文，按时间追加，含 §8.1–§8.25 的每轮流程与数字）；
- [`oo-plugin/`](oo-plugin/)：PoC 源码（`main.mjs`、`bootstrap-multi.js`、`preload.cjs`、`config-host.css`、`metadata.json`、历史 `bootstrap.js`）；
- [`startup-hijack-template.js`](startup-hijack-template.js)：startup pre-script + webpackJsonp accessor + manifest hijacks 的运行时代码；
- `results-*.json`、`log-*.txt` / `log-through-*.txt`、`screenshot-*.png`：逐轮原始证据；
- `cleanup-probe-src/`、`fixture-src/`、`lifecycle-src/`、`playback-src/`、`order-fixtures/`：自建的临时测试 fixture / 探针；
- `install.cjs`、`cleanup.cjs`、`pack-*.cjs` 等：本机安装/清理/打包脚本（只在这台机器的 Open Orpheus profile 上跑过）。

## 最终证明到哪一步

- 外部 main-realm 插件注入页面、`window.betterncm` 基础兼容、ncm 播放/seek、fs/CORS fetch 桥、多插件加载/生命周期、清理 tracker、依赖排序、Windows 式配置宿主；
- 8 插件真实加载回归（MaterialYouTheme / advanced-playbar / ncm-comment-filter / lifecycle probe / BGEnhanced / TinyNCM / daily-recommend-history-30 / AppleNowPlaying）；真实功能抽查：BGEnhanced CSS 背景、daily 导出、AppleNowPlaying 歌词；
- hijack：CDP Debugger `setScriptSource` 被当前 V8 禁用 → 改走 startup pre-script + `Object.defineProperty(webpackJsonp,"push")` accessor + module factory 包装；manifest 版本门、URL 前缀、replace/regex/prepend/append、builtin 展开；
- 真 RNP 3.0.2：`redux-dispatch-hook` 规则 applied、`getSucceededHijacks()` 补齐、`#rnp-view`（1057×654）、ncm.play 后 55 行歌词；
- 冲突归因：9 插件（8 回归集 + RNP）可 loaded 9；但 AppleNowPlaying 的 capture handleVinyl 会抢占同一 mini-bar click，RNP now-playing 不出现（去掉 Apple 的 8 插件对照恢复 55 行歌词）。两者应视作互斥的 now-playing 替代。版本门负向测试（clientVersion=3.1.10 时 >=3.1.11 规则被跳过，applied=0）通过。

## 已知未做 / 边界（不装成完成）

- 不是产品：无安装器/管理器入口、无原生 Open Orpheus configuration 接入、无冲突提示或强制互斥、无 dry-run/回退诊断；
- hijack 仍是 PoC 级：非完整 v1 规则引擎（如 builtin.chunks 推断、RNP core 规则在当前 payload 无匹配、wrap-export 未做），依赖当前 webpackJsonp / startup reload；
- RNP 验证中 `onProcessLyrics` 调用仍 0（歌词通过页面自身数据渲染），1057px 宽度有版面裁切观察；
- 已知插件/环境旧错未修：TinyNCM `skin.ls.css` 404 导致的 color regex、MaterialYou 跨域封面 getImageData SecurityError；
- hijack 的全局副作用只在 startup 脚本临时挂载；测试后 Open Orpheus 已关闭、PoC 插件目录和 `plugins.enabled` 行已恢复，fixture 默认 4 插件。

## 未随归档分发的第三方文件

`candidates/` 与 `oo-plugin/fixture/`（真实第三方 `.plugin` zip、`active.plugin`、备份）没有提交：它们是上游作者的分发物。需要复现时按 [`EXCLUDED-THIRD-PARTY.json`](EXCLUDED-THIRD-PARTY.json) 里的 path/bytes/sha256 重新取得同名同 hash 的插件文件；自建的 04 lifecycle probe 与 bnm-poc fixture 可在根目录 `lifecycle-src` / `fixture-src` 重建。

## 归档完整性

- 来源：`runtime/review/bnm-compat-poc/`（未提交的本地工作目录）；
- 归档时排除了：`candidates/`、`backup/`、`oo-plugin/fixture/`、`oo-plugin/bootstrap.js.corrupted`；其余源码、证据与脚本原样拷贝；
- 归档时间：2026-12-18。后续若继续工作，请以 [docs/framework/landscape.md](../../framework/landscape.md) 的最新 §8 为准（如果存在）。
