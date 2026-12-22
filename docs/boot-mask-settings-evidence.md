# 启动遮罩设置（2026-12-22，未发布）

管理器「设置 → 启动遮罩」子页：从设置卡片按钮进入，带模拟预览、显示开关、背景/文字/转圈色、背景图片 URL、字体与恢复默认。

- 设置键：app.bootMask 对象，默认 { enabled: true, backgroundColor: #17181b, textColor: #cfd2d6, spinnerColor: #1db954, backgroundImage: , fontFamily: }。
- 共用：官方 runtimeConfig 加 bootMask，src/page/runtime/boot-mask.js 读 window.__EXTRANCM_CONFIG__.bootMask；OO plugin/main.mjs 从 %LOCALAPPDATA%/ExtraNCM/config.json 读 app.bootMask，随 pre-document source 注入 __OO_BOOT_MASK_SETTINGS__。
- 校验：颜色必须 #RRGGBB；背景图只接受 http(s) 或 data:image/(png|jpeg|jpg|webp|gif);base64 数据，字体填 CSS font-family（受限字符），越界回退默认；enabled=false 时 showBootMask / OO boot mask 不创建遮罩。
- 实机 OO：保存自定义 #123456 / #ffffff / #ff8800、data PNG、Microsoft YaHei 后 reload，读到计算样式 rgb(18,52,86) / rgb(255,255,255) / rgb(255,136,0)、fontFamily=Microsoft YaHei, sans-serif、backgroundImage data URL；历史 0/5→5/5，3.4s 后 hidden。enabled=false reload：visible false、created false、shownAt 0，loaded5。恢复默认保存并 reload：default style visible→hidden、loaded5。
- 截图：runtime/oo-compat/screens/bootmask-settings-preview.jpg；证据 JSON：runtime/bootmask-settings-smoke-oo.json。
- 测试：主仓 npm test 247 pass（含 test/boot-mask-settings.test.mjs）；adapter npm test 39 pass。改 UI 后 npm run build:ui 通过。
- 官方实机：临时写 custom 配置后调用 `/api/runtime/reload`，CDP 在 263ms 捕获 `#__extrancm_boot_mask__`：bg `rgb(18,52,86)`、color `rgb(255,255,255)`、spinner `rgb(255,136,0)`、font `Microsoft YaHei`、data-url 背景图，文本「正在重新加载客户端…」；随后通过 config API 恢复默认并 `/api/client/stop`。
