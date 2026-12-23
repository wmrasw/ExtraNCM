# 启动遮罩设置（2026-12-22，1.1.11）

管理器「设置 → 启动遮罩」子页：从设置卡片按钮进入，带模拟预览、显示开关、背景/文字/转圈色、背景图片 URL、字体与恢复默认。

- 设置键：app.bootMask 对象，默认 { enabled: true, backgroundColor: #17181b, textColor: #cfd2d6, spinnerColor: #1db954, backgroundImage: , fontFamily: }。
- 共用：官方 runtimeConfig 加 bootMask，src/page/runtime/boot-mask.js 读 window.__EXTRANCM_CONFIG__.bootMask；OO plugin/main.mjs 从 %LOCALAPPDATA%/ExtraNCM/config.json 读 app.bootMask，随 pre-document source 注入 __OO_BOOT_MASK_SETTINGS__。
- 校验：颜色必须 #RRGGBB；背景图只接受 http(s) 或 data:image/(png|jpeg|jpg|webp|gif);base64 数据，字体填 CSS font-family（受限字符），越界回退默认；enabled=false 时 showBootMask / OO boot mask 不创建遮罩。
- 实机 OO：保存自定义 #123456 / #ffffff / #ff8800、data PNG、Microsoft YaHei 后 reload，读到计算样式 rgb(18,52,86) / rgb(255,255,255) / rgb(255,136,0)、fontFamily=Microsoft YaHei, sans-serif、backgroundImage data URL；历史 0/5→5/5，3.4s 后 hidden。enabled=false reload：visible false、created false、shownAt 0，loaded5。恢复默认保存并 reload：default style visible→hidden、loaded5。
- 截图：runtime/oo-compat/screens/bootmask-settings-preview.jpg；证据 JSON：runtime/bootmask-settings-smoke-oo.json。
- 测试：主仓 npm test 247 pass（含 test/boot-mask-settings.test.mjs）；adapter npm test 39 pass。改 UI 后 npm run build:ui 通过。
- 官方实机：临时写 custom 配置后调用 `/api/runtime/reload`，CDP 在 263ms 捕获 `#__extrancm_boot_mask__`：bg `rgb(18,52,86)`、color `rgb(255,255,255)`、spinner `rgb(255,136,0)`、font `Microsoft YaHei`、data-url 背景图，文本「正在重新加载客户端…」；随后通过 config API 恢复默认并 `/api/client/stop`。


## 扩展（2026-12-22 第二轮）

- 新设置字段：`spinnerImage`（GIF/动图替代转圈）、`showSpinner`（默认 true；false 时只隐藏转圈 / 动图，n/N 加载文案继续更新）、`position`（`center` / `bottom-right`，转圈或动图 + 文案整体移动，背景仍全屏）。
- 本地图片：`backgroundImage` / `spinnerImage` 支持 Windows 绝对路径、UNC 或 `file://`，扩展名限 png/jpg/jpeg/webp/gif/bmp/apng，单文件 ≤8MB；host runtime 读文件转 data URL 注入；UI 预览通过 `POST /api/app/bootmask-image` 读本地路径（受 token 保护）。
- 更正：初版把「显示加载进度条」误作 n/N 文案开关（曾用 `showProgress`）；按用户澄清改为 `showSpinner` 控制转圈 / 动图，n/N 文案始终显示。
- OO 实机（`showSpinner:false` + spinnerImage 本地 GIF）：visible DOM children=`STYLE,DIV`（无转圈、无 img），初显 `正在加载插件…`，随后 history 0/5→5/5，最终 label 5/5；1.2s visible、3.4s hidden、loaded5。本地背景/GIF/右下角的样式实测此前已通过。
- 官方实机（`showSpinner:false` + spinnerImage 本地 GIF）：mask children=`STYLE,DIV`（无转圈、无 img），随后 n/N 正常更新到 `正在加载插件 0/2…`；之后停止客户端并恢复默认。
- 恢复默认：UI 恢复默认后 config 回到 `showSpinner:true, position:center, spinnerImage:""`；OO 重载默认遮罩 children=`STYLE,DIV,DIV`（转圈恢复）并 hidden，loaded5。
- 截图：`runtime/oo-compat/screens/bootmask-settings-v2-preview.jpg`；证据：`runtime/bootmask-v3-smoke-oo.json` / `bootmask-v3-smoke-official.json`。
- 测试：主仓 247 pass，adapter 39 pass（更新 `test/boot-mask-settings.test.mjs` / `test/boot-mask.test.mjs`）；`npm run build:ui` 通过。

## 第三轮（2026-12-22）

- UI：开关文案改为「加载动画」；位置说明改为「右下角时：文案在左、加载动画在最右，整体靠右下」；新增「缩放比例」InputNumber（50–200%，默认 100）。
- 布局：右下角改 `flex-direction:row-reverse; justify-content:flex-start; align-items:flex-end; padding:0 28px 26px`。DOM 顺序 spinner,label 经 row-reverse 后在视觉上文案左、spinner 右并 bottom 对齐（原先为 column、spinner 在文本上方）。
- 缩放：`scalePercent` → scale=clamp(50..200)/100；mask font-size 13px*scale、spinner 28px*scale、GIF 42px*scale、gap 10/14px*scale；preview 同步缩放。默认 100。
- OO 实机 150% + bottom-right：computed flexDirection=row-reverse, justifyContent=flex-start, alignItems=flex-end, fontSize=19.5px, gap=15px；spinner rect x=987,w=42（右边 1029=innerWidth1057-28 padding），text x=841,w=131；spinner 在文本右侧且两者底边 628。history 0/5→5/5，hidden，loaded5。截图 `runtime/oo-compat/screens/bootmask-v4-bottomright-150.png`。
- 官方实机 150% + bottom-right：flexDirection=row-reverse, justifyContent=flex-start, alignItems=flex-end, fontSize=19.5px, gap=15px；spinner x=981,w=58，text x=809,w=165（spinner 在右）；text 捕获「正在加载插件 2/2…」。
- 恢复默认：UI 恢复默认 → scale 100、position center、showSpinner true；config 与预期一致。

## 第四轮（2026-12-22）

- 右下角对齐：新增 content 行包裹（row-reverse）；mask 靠右下（justify-content:flex-end; align-items:flex-end），content 内 `align-items:center`，文本与加载动画中轴对齐（cy 相同）。
- 背景：`backgroundBlur` 为背景图单独建 absolute 层（filter: blur(14px); transform: scale(1.08)），不模糊文字/动画；`backgroundDim` 叠加 `rgba(0,0,0,0.35)` 层；无背景图时压暗同样作用于背景色。
- OO 实机 bottom-right 150% + blur + dim：content flexDirection=row-reverse, alignItems=center；spinner cy=607、text cy=607；bg filter=blur(14px), transform=matrix(1.08…), dim=rgba(0,0,0,0.35)；截图 `runtime/oo-compat/screens/bootmask-v5-blur-dim-centered.png`。
- 官方实机：mask justify-content/align-items=flex-end，content fd=row-reverse, ai=center，spinner/content cy=705 相同，bg filter=blur(14px), dim rgba；text `正在加载网易云…`。
- 恢复默认：backgroundBlur=false、backgroundDim=false、position=center、scalePercent=100、showSpinner=true。

## 第五轮（2026-12-22）

- `backgroundBlur` / `backgroundDim` 仅当 `backgroundImage` 为有效图片时接受 true；normalize 无图时强制 false（旧配置同样回退 false）。
- UI 无背景图时两个开关 disabled；输入背景路径后启用；启用模糊后清空背景图会自动把 blur/dim 置 false。预览仅在背景图存在时叠模糊层/压暗层，dim 条件同 gate。
- UI 实机：默认无图 → 两个 switch states=[disabled]；输入背景路径 → enabled；开启模糊 → checked；清空路径 → checked=false + disabled。未保存，config 保持默认。
- 测试：主仓 247 pass，adapter 39 pass；`npm run check:links` 通过；`npm run build:ui` 通过。

## 第六轮（2026-12-23）：未保存守卫与文件选择

- 未保存守卫：启动遮罩子页维护 `bootMaskBaseline` 与 draft 对比；修改后标题出现「有未保存的更改」，保存由禁用变启用；首次打开或与基线一致时保存 disabled。
- 离页：点侧栏导航或「← 返回」经 `requestGuardedNavigation` 弹出与 config.schema 相同的三选一：「留在此页 / 放弃并离开 / 保存并离开」。
- 浏览器（隔离 source host / 临时 LOCALAPPDATA）实测：改背景图 → dirty tag；点插件 → 弹窗；留在此页 → 仍在启动遮罩且 dirty 保留；再点返回 → 再弹窗；放弃并离开 → 回设置页，重开启动遮罩无 dirty；再次改背景图 → 保存并离开 → 跳到插件页，config 的 `app.bootMask.backgroundImage` 已保存。
- 文件选择：背景图片与动图（进度圈）字段旁均新增「选择文件…」。点击后请求 `/api/app/pick-bootmask-image`，helper 的 `app.openFileDialog` 打开原生「打开」对话框（图片过滤器、8MB 上限校验，返回路径后回填输入框）。测试机自动化成功看到 Windows「打开」窗口（文件名 Edit + 打开按钮），但窗口位于屏幕外、自动化点击未能在 helper 120s 超时内完成提交，故「选完文件 → 回填 → 预览」需人工点一次确认。
- 检查：`npm test` 256 pass；`npm run check`、`npm run check:links`、`npm run build:ui` 通过。

## 第七轮（2026-12-23）：系统字体选择

- host 新增 `GET /api/app/fonts`：异步调用 PowerShell/.NET `InstalledFontCollection`，缓存系统字体家族；本机返回 338 个字体，含中文名（微软雅黑、华文楷体、宋体…）。
- 新增可复用 `ui/src/FontFamilySelect.jsx`：Arco `AutoComplete` + `virtualListProps`，保留手动输入，选项 `<span style={{ fontFamily: fontFamilyCss(name) }}>` 按字体自身预览，搜索走 AutoComplete 默认按 value 过滤；字体列表模块级缓存。
- 启动遮罩「文本字体（可选）」由普通 Input 换成 `FontFamilySelect`。浏览器冒烟：打开下拉，选中「华文楷体」后 input value=`华文楷体`、出现「有未保存的更改」、选项 computed `fontFamily` 为华文楷体；未保存。
- 复用边界：组件只依赖 `value/onChange` 和 `/api/app/fonts`，后续 `config.schema` 的字体格式字段可直接使用；当前未新增 schema `format`。
- 测试：`npm test` 258 pass；`npm run check`、`check:links`、`build:ui` 通过。

## 第八轮（2026-12-23）：文案精简

- 顶部卡片介绍改为「对客户端启动 / 重载时显示的遮罩进行自定义；官方客户端与 Open Orpheus 共用此设置。」并移除「显示启动遮罩」旁重复的共用提示。
- 缩短加载动画、位置、背景模糊/压暗的帮助文案；底部总说明按当前能力校正：支持 URL / data:image / 本地路径 / 选择文件、8MB、动图留空使用转圈颜色、系统字体选择或手动 CSS font-family、保存生效及无效值回退。

- 删除预览下方的「模拟预览（缩小版）」/「已关闭：下次启动不会显示遮罩；以上仅为配色预览」状态行。

## 第九轮（2026-12-23）：文件选择框 TopMost 修复

- 用户反馈：helper 的「打开」对话框打开后始终置顶，连右键菜单都被压在下面。根因：`helper/ExtraNCMHelper.cs` 的 `owner.TopMost = true` + 120ms timer 持续 `SetWindowPos(popup, HWND_TOPMOST, ...)`。
- 修复：仅首次出现时临时置顶并聚焦；`GetForegroundWindow() == popup`（或最多 10 个 tick ≈ 1.2s）后对对话框 `HWND_NOTOPMOST` 且 `owner.TopMost = false`，停止 timer。
- 已重建 helper 并触发 picker 验证：对话框 `exstyle=65793`、`topmost=False`，owner `exstyle=589824`、`ownertopmost=False`；截图确认对话框仍显示在前。右键菜单待用户点一次确认。


## 第十轮（2026-12-23）：可自定义提示文字

- 新增 `bootMask.loadingText`（默认空，≤80 字，换行/tab 归一为空格），启动遮罩与预览共用 `formatBootMaskLoadingText`：留空使用原阶段文案；静态模板始终覆盖；含 `{loaded}` / `{total}` 的模板仅在计数可用时插值，否则回退默认进度文案。
- 插件加载调用改用 `setBootMaskLabel(text, bootLoaded, bootTotal)`（`plugins.js`），早期 `0/N` 与逐插件进度都能套用模板；`holdBootMask` / 初始 label 走同一 `bootMaskLabel` helper。
- 浏览器 smoke（隔离 source host / 临时 LOCALAPPDATA）：设置 → 启动遮罩显示「提示文字（可选）」输入与说明；空值预览「正在加载插件 1/5…」；输入「正在启动 {loaded}/{total}…」后预览实时变「正在启动 1/5…」并出现「有未保存的更改」；保存后 dirty 清除，host `app.bootMask.loadingText` 为「正在启动 {loaded}/{total}…」。
