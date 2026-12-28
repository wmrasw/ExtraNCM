# 1.1.34 ctx.menu 回归收口（2026-12-28）

## 基线

- 1.1.33 发布后：`npm test` **308 pass**（含 native-menu 5 + coexist 1）；`check` / `check:links` / `build:examples` / `build:helper` / `check:release` 通过。
- 官方 3.1.44 隔离 smoke 环境：6 个基线 v1 插件（MaterialYouTheme、RefinedNowPlayingNext 3.0.2、advanced-playbar 1.3.0、AppleNowPlaying 0.5.70、ncm-better-mv 1.1.0、TinyNCM 1.0.3），hijack on，3 规则。

## 发现并修复

1. **`channel.call` 原调用同步抛错时重复调用**（静态审计发现）
   - `try { ... return original.apply(this, nextArgs) } catch { return original.apply(this, args) }`：原调用抛错会进 catch 再调一次原函数，副作用可能跑两遍。
   - 修复：所有改写准备在 try 内；`return original.apply(this, outArgs)` 移到 try/catch 外，只调用一次、异常原样抛出。
   - 回归：`test/native-menu-coexist.test.mjs`「原调用同步抛错只调用一次」。
2. **window.channel 对象被替换后不重新 hook**（静态审计发现）
   - 旧 `hookState.installed` 布尔值永远 true，channel 实例替换后 `onOpen` 不再包装新 channel。
   - 修复：`hookState.channel === window.channel` 才视为仍已安装；对象替换时重置 menuclick bridge 并重新安装。v1 theme 在同一 channel 对象上包一层仍是正常链，不重包（保持 1.1.33 顺序）。
   - 回归：同文件「channel 对象被替换后重新包装」。
3. **smoke 的 RNP 检查因 slug 大小写被跳过**
   - 实际加载 slug 是 `refinednowplayingnext`；smoke 只查 CamelCase，结果 PASS 但 rnp 行显示「未加载，跳过」。
   - 修复 `scripts/smoke.mjs` 大小写无关匹配；重跑得到真正 `PASS rnp hijack + body class 生效`，总 **17/17**。

## 回归结果

- 官方 3.1.44 smoke：**17/17**（含 theme、rnp 实际检查、v2 smoke、api-surface、manager-ui）。
- `compat:isolated` P0 10 插件（独立数据目录/host/client）：首轮 **9/10**，`FuriganaapifixedJanpaneseFonts` 报「插件记录不存在」（源索引临时问题）；单插件复跑 **PASS** ⇒ 实质 **10/10**。其余：advanced-playbar 1.3.0、AppleNowPlaying 0.6.0、ncm-better-mv 1.2.2、md3e-glass-theme 1.0.12、RefinedNowPlayingNext 3.0.2、TinyNCM 1.0.3、daily-recommend-history-30 2.2.1、jp-furigana 1.2.1、jp-furigana-plus 1.6.5。
- 修复后 main **309 pass**、adapter **99 pass**。
- 未做：subApp 冷启动 / channel 不存在时的早期 hook 覆盖（现有 main 冷启动已覆盖）；remaining latent：若同一 channel 对象上 provider 用旧引用替换 .call 而不是包一层，无法检测。
