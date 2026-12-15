# player-takeover 布局验证（0.13.2 开发期）

> **历史快照提示**：本文记录 0.13.2 开发期及后续补充（全屏/语音、进度同步、0.14 插槽）的验证；**当前实现与行为以 [player-takeover README](../plugin/examples/player-takeover/README.md) 和 [player-takeover-0.14.md](./player-takeover-0.14.md) 为准**。文中“最终方案”等表述是当时结论，0.14 时期的框架代管几何/chrome 方案已在 1.0 起被最小 `player-content` 插槽取代（见文内补记）。
>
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
| 原生 footer 拖动 | （0.13.2 时点）不经过 `noteSeek` offset 校正，进度回读可能滞后；API seek 正常。**0.14 已通过 `AudioPlayer.subscribePlayStatus` 同步解决**，见下文“进度同步修复”与 0.14 记录 |

## 结论

- 3.1.44 的主路径（黑胶页、FM 经黑胶页、窗口全屏）通过；
- 回退页检测与隔离由框架负责并有合成验证，真实旧布局待补；
- 全屏、一起听、语音、3.1.41 列入 0.13.x 兼容矩阵继续补齐，不阻塞 0.13.2。

> 0.14 更新：窗口全屏已在 3.1.44 验证；一起听、真实语音/旧式回退页、3.1.41 仍待补，见 [STATUS.md](../STATUS.md) 与 [player-takeover README](../plugin/examples/player-takeover/README.md)。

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

**追加修复：与原生展开/收起同步（2026-12-15）**：

- **纠正早先判断**：原生有收起动画。`#vinyl-page-container` 打开时 `translateY(752px → 0)`，关闭时 `translateY(0 → 752px)`，两者都约 450ms（关闭前约 60ms 起步延迟）；早先采样得到“关闭立即 752”是错误观测，已废弃。
- **原生结构**：`#vinyl-page-container` 固定 z-index 1000，内部为 `.page-header`、`#page_pc_songplay`（播放页内容）、`.page-footer`；打开/关闭时整个容器平移，页头/页脚与内容一起滑入/滑出。
- **框架改动**：
  - `closing` 纳入 `PLAYER_OPEN_STATES`（`open:true`、`source:'vinyl'`）；`region('content')` 在 opening/closing 期间按原生页头/页脚真实位置返回，并以约 16ms 的过渡 ticker 刷新，接管层可贴合原生动画；
  - `ctx.pages.mount(..., { isolate: 'player' })`：只隐藏 `#vinyl-page-container #page_pc_songplay`（原生播放页内容），保留原生页头/页脚与主页面；因此原生页头/页脚可与接管内容一起滑入/滑出，主页面在滑入/滑出时自然露出，原生播放页内容始终不可见；
  - 默认 `isolate:true` 的整层隔离行为保持不变。
- **示例改动**：`player-takeover` 使用 `isolate:'player'`，opening/opened/closing 都显示接管层、跟随 region 几何；去掉全窗口滑入/立即隐藏逻辑；保留退出点击盾与残留 `vinyl-mode` 自愈。
- **真机验证（3.1.44，0.13.2 后 master）**：
  - 打开采样：原生 y=752→0 约 450ms；接管层 region/几何逐帧跟随（约 171ms 起出现并增长，265ms 544×208，412ms 600@73，558ms opened 1059×587@0,72）；原生页头/页脚与接管内容一起上滑；`#page_pc_songplay` 全程 `visibility:hidden/inert/aria-hidden`，原生播放页内容未露出；主页面在页头之上可见。
  - 关闭采样：原生 y=0→752 约 450ms；接管层跟随 region 下移（95ms 587 高、304ms 476@276、328ms 259@493、407ms 卸载），主页面在上方露出，点击盾一直存在到 closed 后约 400ms；无右侧挤压、无原生内容露出。
  - 录屏帧检查：打开可见“原生页头/页脚 + 插件内容”一起滑入；关闭可见二者一起滑下并露出原页面；`#page_pc_songplay` 未出现在画面中。

## 其他插件如何让原生播放页“完全不露面”（调研）

| 插件 | 做法 | 与 v2 的关系 |
| --- | --- | --- |
| **RefinedNowPlayingNext** | 通过 hijack 暴露 redux dispatch 钩子；把 `#rnp-view` 注入原生播放页，隐藏原生 `.n-single` 内容，直接用原生播放页容器与原生展开/收起动画； | v1 信任模式，依赖客户端内部 DOM/hijack，不属于 v2 受控 overlay |
| **Apple-Music-like-lyrics 2.0** | `MutationObserver` 监听原生播放页出现；把自己的节点 prepend 到 `.n-single` 父节点，并给 `.n-single` 设置 `display:none`，让原生容器动画带着自己的内容移动； | 同上；还使用 hijack 调整 CSP 以加载 worker |
| **AppleNowPlaying** | 直接改写原生 `page:vinylPage` 状态流：拦截 `opening/opened` 不转发，阻止原生页打开；给 body 加类使 `#vinyl-page-container{display:none!important}`；渲染自己的 `position:fixed;inset:0;z-index:2147483600` 全屏页，自己实现打开/关闭动画（约 360/380ms）与窗口控制； | 完全替换方案；需要状态流 hack、隐藏原生容器、自绘全屏与窗口控制 |

共同点：

- **要么在原生页内部替换内容**（原生容器动画天然驱动插件 UI，原生内容被隐藏）；
- **要么完全接管并隐藏原生容器**（自建全屏页与动画）；
- 都需要访问客户端内部 DOM / store / hijack，属于 v1 能力；在 0.13.2 时点 v2 只提供受控层和 region，无法在原生页内部插槽，也无法重写播放页组件（0.14 起已提供 `player-content` 插槽，1.0 起精简为最小插槽，见下节与 README）。

v2 的初版折中方案（已升级）：保留原生页头/页脚，只隐藏原生播放页内容，接管层逐帧跟随原生 region 动画；视觉上与原生页头/页脚一起滑入/滑出。进一步新增**原生播放页内容插槽**（见下节），实现与 RNP / Apple Music-like lyrics 同类的“原生容器动画带动插件内容”，不再需要逐帧追踪或重排（0.14 加入；1.0 起精简为最小插槽）。

**0.14 时期的方案：原生播放页内容插槽（0.14，`slot: player-content`；1.0 起已精简）**：

- **历史说明（2026-12-15 补记）**：下节记录的是 0.14 时期“框架代管节点几何与 chrome”的 `slot: player-content` 方案及真机验证；1.0 起 `player-content` 只保留“插入容器 + 隔离原生内容 + 卸载清理”，不再写节点几何/inset、不代管 chrome/底栏/安全区；整页布局、chrome 透明化、隐藏底栏与安全区由 `player-takeover` 示例用 DOM/CSS 自行处理，当前行为见 [README](../plugin/examples/player-takeover/README.md)。验证记录保留作历史。
- **API**：`ctx.pages.mount(node, { slot: 'player-content' })`（0.14 新增）。框架把节点插入原生 `#vinyl-page-container` 的原生页头/页脚之间，隐藏原生播放页内容 `#page_pc_songplay`，并自动维护节点在容器内的几何；节点随原生容器一起展开/收起，原生页头/页脚与主页面保留。仅黑胶页可用；回退页抛错，示例自动回退到 takeover + region。卸载时移除节点并恢复原生内容。
- **几何**：节点是 `#vinyl-page-container` 的绝对定位子节点，初始/每次更新按原生页头下沿与页脚上沿的容器内坐标设置 `left/top/width/height`；全屏切换时原生页头/页脚可能卸载/重建，每次重新查询。展开/收起期间节点局部几何保持稳定，动画完全由原生容器的 `transform` 驱动，无逐帧 region 追赶、无内容重排、无原生内容露出。
- **示例**：`player-takeover` 使用 `slot:'player-content'`；`opening`/`opened`/`closing` 保持挂载，`closed` 后卸载；退出点击盾约到 `closed` 后 400ms；旧式/FM/语音回退页回退到 `takeover` 层。
- **真机验证（3.1.44）**：
  - opened：root 父节点为 `vinyl-page-container`，inline `position:absolute; left:0px; top:72px; width:1059px; height:587px`，视口 rect `(0,72) 1059×587`；`#page_pc_songplay` 为 `visibility:hidden/inert/aria-hidden`。
  - 打开：43ms 时 root 已在原生容器内（视口 y=824=`vinylY 752 + 72`，高 600），全程满足 `root.y = vinylY + 72`（170ms：752/680；248ms：328/256；419ms：73/1）；原生内容全程 hidden；514ms opened 时 root 变为 `(0,72) 1059×587`（页脚由 80 变 93，局部高度 600→587）。
  - 关闭：全程 `root.y = vinylY + 72`（228ms：328/256；411ms：822/750），428ms root 到 824/vinyl 752；464ms closed 后卸载；点击盾全程存在；原生内容保持 hidden，主页面随容器下移自然露出，无右侧挤压、无原生内容露面。
  - 全屏：root 为 `(0,0) 1707×1067` 铺满窗口（原生页头重建/页脚收起）；Esc 退出全屏后 root 恢复 `(0,72) 1059×587`；closed 后 root 卸载、`#page_pc_songplay` 恢复 visible。
  - 录屏帧检查：打开与关闭均可看到“原生页头/页脚 + 插件页面”整体滑入/滑出、主页面在上方露出；全过程无原生播放页内容、无内容重排或右侧挤压。

**进度同步修复：原生进度条拖动 / 暂停中 seek / 恢复播放（2026-12-15）**：

> 该进度同步机制沿用至 1.0：当前 `src/page/runtime/store.js` 仍优先 `AudioPlayer.subscribePlayStatus`、找不到时回退旧 `legacyNativeCmder` 事件桥；下述真机记录仍适用。

- **现象**：拖动自绘进度条，原生进度条会变；拖动原生进度条，自绘进度条不变；随后开始播放，自绘进度仍停在旧位置。
- **根因**：`getPlayedTime` 在 seek 后返回旧时间轴，框架靠 `progressOffset` 校正；但 offset 只在 `ctx.ncm.seek` 时更新，用户直接拖原生进度条不经过该路径；恢复播放后旧时间轴继续前进，offset 仍是旧值。另外 `legacyNativeCmder` 事件桥在新版客户端中可能收不到回调，`onSeek` 在部分路径缺失，playId 也可能先于 store 快照切换。
- **修复**（`src/page/runtime/store.js`）：
  - 优先在客户端 webpack 模块缓存中定位 `AudioPlayer`，调用 `AudioPlayer.subscribePlayStatus` 订阅 `playprogress`（`{playId,current,cacheProgress}`）、`seek`（`{playId,position,seekId,code}`）、`playstate`（`{playId,resumeOrPauseId,state}`）——这是客户端原生 footer 使用的同一套进度/状态来源；找不到 `AudioPlayer` 时回退旧 `legacyNativeCmder` 的 `Seek`/`PlayProgress` 事件桥；
  - 记录最近一次 `getPlayedTime` 原始时间轴基线（`lastRawProgress`），收到 seek 位置时重算 `progressOffset = target - rawAtSeek`；原始基线缺失或事件 playId 先于快照切换时记录 pending target，待回读/快照追上后校准；
  - `ctx.ncm.seek` 已做乐观更新，随后原生回传同一目标的 seek 事件按时间/目标去重；
  - 播放中约每 250ms 用原生 playprogress 的真实位置对齐 offset 并发出 `progress` 事件，即使 seek 事件漏掉或恢复播放也能追平；`playstate` 即时更新快照并发出 `playback-state`；暂停时 playprogress 可能停在旧值，暂停中的 seek 只信 `seek` 事件与回读，恢复播放后再由 playprogress 对齐；
  - 原有 `progress` 事件与 `getPlayingProgress()` 接口不变，示例插件无需修改（示例仅在原生位置变化时自动清除“已跳转到 …”提示）。
- **验证方式更正**：此前我们使用 CDP `Input.dispatchMouseEvent` 合成拖动原生进度条，会让原生进入 inSeek/loading 卡住（进度不再前进、顶部出现加载提示），并污染后续观察——用户截图中的 `自绘 0:49 / 原生 2:19` 以及“拖动后卡住”均与这种合成输入有关。以下结果改为**重启干净客户端 + Windows 真实鼠标输入（SetCursorPos + mouse_event）**验证；不再用 CDP 合成拖动原生条。
- **真机验证（3.1.44，真实鼠标）**：
  - 播放中拖原生条 35%→65%：自绘 `147.7`（2:27）/ 原生 `02:27`（aria 146.9），`loading` 为空、原生继续前进；2.2s 后自绘 `149.2` / 原生 `02:29`，3.7s 后 `150.7` / `02:30`；
  - 原生暂停：自绘 `156.6` / 原生 `02:36`，状态 paused/按钮“播放”；暂停中拖原生条到 25%（目标 57s）：自绘 `57.0`（0:56）；恢复播放后自绘 `58.2` / 原生 `00:58`，1.5s 后 `59.7` / `00:59`，状态 playing/按钮“暂停”，`loading` 为空；
  - 自绘点进度到 0:33：自绘 `34.8`（0:34）/ 原生 `00:34`；随后真实拖动原生条到 35%：自绘 `80.1`（1:20）/ 原生 `01:20`（aria 80.0），1.5s 后 `81.6` / `01:21`；提示从“已跳转到 0:33”自动恢复为默认提示；
  - 暂停中从 thumb 拖到 60%：自绘 `135.4`（2:15）；恢复播放后自绘 `136.8` / 原生 `02:16`；原生暂停时的预览显示可能短暂停在另一值，恢复后与实际一致；
  - 播放中拖原生条到 40%（目标 90.4s）：自绘 `91.1`（1:31），原生显示 01:30；1.5s 后自绘 `93.1` 继续前进。

**发布状态（当时记录）**：修复位于 `master`（0.13.2 之后）；0.13.2 安装版仍包含旧运行时与旧示例，需下个补丁版或手动替换示例插件。后续 0.14.0 已发布并包含上述进度/状态同步与 `player-content` 插槽（发布时为 `fullBleed`/`hideFooter` 版本；1.0 起精简为最小插槽，见 README 与 0.14 记录）。
