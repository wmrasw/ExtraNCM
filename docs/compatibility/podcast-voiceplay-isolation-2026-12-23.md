# 3.1.44 播客 / 语音播放页隔离修复（2026-12-23）

> 状态：未发布（1.1.13 之后修复）。环境：官方客户端 3.1.44.205670，ExtraNCM 1.1.13，隔离 profile，仅启用 theme-accent 2.0.0 + player-takeover 2.0.0。

## 现象

播客节目开始播放后，player-takeover 的自绘页与原生播客详情内容同屏叠层：右侧的「主播 / 发布时间 / 听了该声音的人也在听」等原生内容从自绘页背后透出，并覆盖在进度条/文案之上。

![修复前：播客内容与 player-takeover 叠层](../assets/screenshots/podcast-takeover-leak-2026-12-23.png)

## 根因

3.1.44 的播客/语音播放页不是顶层 `#page_pc_voiceplay`，而是嵌在 `#vinyl-page-container` 内的 `#page_pc_voiceplay`（`#page_pc_userfm_songplay` 同理）。player-content 的隔离逻辑只隐藏 `#vinyl-page-container #page_pc_songplay`，因此 voiceplay 的原生 DOM 保持 visible，与挂载的 player-content 插槽同屏。

DOM 实测：`#vinyl-page-container` rect 1059×752，`#extrancm-player-takeover` rect 0,0,1059×752，`#page_pc_voiceplay` 计算 `visibility:visible` 且其子卡片在 elementsFromPoint 中高于接管层。

## 修复

`src/page/runtime/layers.js`：

- `PLAYER_CONTENT_IDS` 覆盖 `page_pc_songplay` / `page_pc_voiceplay` / `page_pc_userfm_songplay`，均查 `#vinyl-page-container` 内匹配；
- 用 Map 记录每个被隔离元素的 visibility / aria-hidden / inert，范围变化时逐个恢复；
- 退出播放页或卸载 player-content 挂载后恢复全部原状态。

## 验证

- 修复前：播客播放后 `page_pc_voiceplay` 可见，画面叠层（见上图）。手动给它设 visibility:hidden 后叠层消失，确认根因。
- 构建运行时的修复并重启隔离 host 后，重走「播客 → 节目 → 播放」：`page_pc_voiceplay` 为 visibility:hidden / aria-hidden=true / inert，画面只剩 player-takeover（下图）。
- 点「退出播放页」后：takeover root 移除、vinyl 关闭、`page_pc_voiceplay` 恢复 visibility:visible 且 aria-hidden / inert 已移除，回到播客页。
- `node --test test/pages.test.mjs` 5 pass；`npm test` 253 pass；`npm run check` 通过。

![修复后：只剩 player-takeover](../assets/screenshots/podcast-takeover-fixed-2026-12-23.png)

## 仍未完成

FM 真实页面、一起听（需房间/双端）、旧式回退页与 3.1.41 真机仍未逐项验证。
