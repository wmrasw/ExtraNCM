# player-takeover 布局验证（0.13.2 开发期）

> 日期：2026-12-14（2026-12-15 补全屏/语音验证）；客户端：网易云音乐 3.1.44.205670；框架：0.13.2 安装版；临时 LOCALAPPDATA，安装 theme-accent + player-takeover。

## 已覆盖

| 布局 | 结果 | 说明 |
|---|---|---|
| 黑胶播放页（正常） | ✅ | takeover 挂载 z=1500，rect 0,72 1058×587；原生 header/footer 保留；框架隔离 home/songplay（hidden/inert/aria-hidden）；自绘退出与原生返回均可关闭并恢复 |
| 漫游 / FM（3.1.44） | ✅（走黑胶路径） | 点击左侧“漫游”会开始 FM 播放并由客户端打开黑胶页；`ctx.pages` 返回 `source:'vinyl'`，player-takeover 正常接管；**3.1.44 未走旧式 `#page_pc_userfm_songplay` 回退页** |
| 窗口全屏（3.1.44） | ✅ | 点击原生“全屏纯享”：窗口 1058×752 → 1707×1067；`player.fullscreen=true`；header/footer 自动隐藏后 `headerHidden/footerHidden=true`，region 更新为 0,0 1707×1067，自绘页同步铺满并继续隔离 `page_pc_songplay`；按 Esc 退出后窗口恢复 1058×752、region 回到 0,72 1058×587、自绘页恢复 |
| 播客页面（3.1.44） | ⚠️ 仅页面可达 | 点击“播客”进入 `main=page_pc_voice`，卡片可进入 `page_pc_voicelist`；点击播客播放按钮未触发语音播放（可能需登录/VIP 或该条目不可播），`#page_pc_voiceplay` 仍为 0×0，未进入 takeover |
| 旧式/FM/语音回退页（`source:'page'`） | ⚠️ 合成验证 | 通过注入可见 `#page_pc_voiceplay` 验证：`source:'page'`、region 主页面模式 205,72 853×587、takeover 隔离、移除后恢复；`back()` 尝试 Esc，失败返回 unsupported。真实旧布局客户端待测 |
| 页面切换/退出/重入 | ✅ | player 迁移到 `ctx.pages.mount` 后，exit 恢复 home visible/非 inert、takeover 层清空；已修复 mount 内同步 onChange 导致重复挂载的问题 |
| 进度与 seek | ✅ | 0.13.2 修复 seek 后回读偏移，恢复点击/←→跳转；实测连续 seek 回读正确；安装版 0.13.2 真机点击进度条：0:03 → 1:47；原生 footer 拖动不在 offset 校正范围 |

## 未覆盖 / 待补

| 项目 | 原因 |
|---|---|
| 一起听/房间播放 | 当前登录态未出现“一起听”入口；依赖房间与双端环境，未测 |
| 语音 / 播客播放页 | 播客页可达，但未成功触发语音播放；语音播放页（`#page_pc_voiceplay`）的 takeover 尚未真机覆盖 |
| 3.1.41.205564 基线 | 当前环境仅安装 3.1.44 |
| macOS / 非 Windows | 项目不支持 |
| 原生 footer 拖动 | 不经过 `noteSeek` offset 校正，进度回读可能滞后；API seek 正常 |

## 结论

- 3.1.44 的主路径（黑胶页、FM 经黑胶页、窗口全屏）通过；
- 回退页检测与隔离由框架负责并有合成验证，真实旧布局待补；
- 全屏、一起听、语音、3.1.41 列入 0.13.x 兼容矩阵继续补齐，不阻塞 0.13.2。

## 手动测试发现：关闭播放页后主界面空白（2026-12-15，已修复）

**现象**：连续打开/关闭播放页后，客户端侧栏与顶栏仍在，但主内容区空白，右下角残留一个小圆角块；`ctx.pages.current()` 显示播放页已 `closed`、主页面为 `page_pc_home`。

**根因**：

- 客户端原生关闭 vinyl 后，`document.body` 可能残留 `vinyl-mode`（以及 `vinyl-mainpage-hidden`）；`should-hide-under-vinyl-mode` 因此把主内容隐藏，右下角小块是原生 vinyl 模式相关控件。
- 原生 `vinyl-mode` 有两套写入：状态机 `BehaviorSubject`（`opened` 1 秒后置 true，`closing/closed` 置 false）与页头 `mouseleave` 定时器直接 `classList.add("vinyl-mode")`；两者不同步，快速打开/关闭或点击穿透时，直接写入可能发生在状态机已为 false 之后，导致关闭后类名残留。
- 退出点击后接管层在 `closing` 阶段立即卸载，第二次点击可能穿透到底层页面（如首页卡片），触发重新打开/导航，放大上述竞态。

**修复**：

- `ctx.pages`：播放页 `closed` 且 `#vinyl-page-container` 不可见时，自动清理残留的 `body.vinyl-mode` / `vinyl-mainpage-hidden`（100ms 轮询内生效）。
- player-takeover：`closing` 期间保留接管层；退出时在 `overlay` 层放置短时透明点击盾，关闭完成后约 400ms 再移除，阻挡双击/连点穿透。

**验证（0.13.2 安装版 + 源码修复，临时数据目录）**：

- 手动添加 `body.vinyl-mode` 模拟残留：约 100ms 内自动移除，首页内容恢复。
- 首页打开播放页 → 点击退出 → 300ms 后可见 `page=closing`、接管层保留、点击盾存在；600ms 时第二次点击被盾拦截；最终 `closed`、`home` 可见、body 无 `vinyl-mode`、未重新打开。
- 原生返回、全屏 Esc、连续正常开关仍通过。

**追加修复：打开/收起动画（2026-12-15）**：

- 打开时接管层曾在 `opened` 才出现（原生展开约 600ms，期间先看到原生播放页）；现在 `opening` 阶段 `region('content')` 返回整个视口，player-takeover 立即铺满接管，`opened` 后收缩到 `0,72 1059×587`（CSS 180ms 过渡）。采样：162ms 时 root 已为 1059×752@0,0，533ms `opened` 后过渡到 0,72 1059×587。
- 收起时曾因 `closing` 不在 `PLAYER_OPEN_STATES`，region 立即切回主页面模式（`205,72 854×587`），接管层被挤到右侧；现在 `closing` 仍为 `open:true/source:'vinyl'`，region 按页头/页脚高度保持稳定；采样：整个 closing 期间 root 稳定在 `0,72`，宽度 1059（高度 587→600 平滑），不再右移；`closed` 后卸载，首页恢复。

**发布状态**：修复位于 `master`（0.13.2 之后）；0.13.2 安装版仍包含旧运行时与旧示例，需下个补丁版或手动替换示例插件。
