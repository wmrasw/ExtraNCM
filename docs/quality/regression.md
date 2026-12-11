# 回归测试清单

> 目标：每次改 host / runtime / 管理器 / helper 后，按本清单确认没有破坏已有能力。
> 建议使用独立数据目录，避免动日常插件和配置。

## 1. 自动检查

~~~bash
npm ci
npm run check
npm test
npm run build
npm run build:helper
npm run build:manager-host   # 首次或管理器宿主改动时
~~~

期望：

```text
check: 0 failed
test: 全部 pass
build: runtime / ui 成功
build:helper: helper/bin/extrancm-helper.exe
```

## 1.5 隔离插件复测（推荐）

~~~bash
npm run compat:isolated -- --plugins jp-furigana,StyleSnippet,TinyNCM
~~~

每个插件使用独立数据目录、独立 host/client，输出 `runtime/compat-isolated/<stamp>/report.{json,md}`。

> 不要批量安装多个插件后再判断兼容性；主题、玩家页和已声明不兼容插件会互相覆盖，结果不可信。

## 2. 启动隔离环境

~~~bash
npm run stop
LOCALAPPDATA=D:/ExtraNCM-test node src/main.mjs
~~~

检查：

- 客户端自动以注入模式启动；
- 管理器可打开；
- 页面 boot mask 消失（应在插件加载完成后消失，不早于插件首轮渲染）；
- 插件列表为测试数据；
- 不污染 `%LOCALAPPDATA%/ExtraNCM`。

## 3. v1 兼容回归

装一个带 hijack 的插件（如 RefinedNowPlayingNext）：

- 启动后安装、页面 reload 后无 Hijack 错误；
- 播放页/hijack 规则生效；
- 卸载后客户端恢复。

再选一个 v1 `onConfig` 插件（如 BGEnhanced / DSTrans / Furigana）：

- 配置浮层能打开；
- 浅色主题下文字可读；
- 插件自绘 tooltip 不被配置浮层盖住；
- 关闭配置后不残留 DOM / body 类；
- 不再出现“配置页未发送 extrancm:ready 握手”。

## 4. 外部页面回归

- 打开“我的会员”等客户端内嵌外部页面；
- 不应黑屏 / 一直“正在加载网易云”；
- 不应触发自动重载；
- iframe 页面不应挂载 runtime / 创建 boot mask。

## 5. 管理器 / 客户端焦点

- 从管理器点“打开配置”；
- 客户端主窗口应被拉到前台；
- 不应选中桌面歌词窗口；
- 客户端不能变成永久 topmost；
- 其他窗口仍能覆盖客户端。

## 6. v2 槽位回归

准备 v2 插件（theme / player / combo）：

- theme + player 分开装：允许共存；
- 第二个 theme：提示并停用旧 theme；
- 第二个 player：提示并停用旧 player；
- combo：同时与 theme、player 冲突；
- 市场安装计划显示冲突列表；
- 旧插件移入 `_uninstalled`；
- 管理器分组正确：主题 / 播放页 / 主题+播放页 / 扩展 / 依赖库。

## 7. v2 能力回归

### client.launch

- v2 插件声明 `client.launch` + `--force-device-scale-factor=1.1`；
- 重启客户端后命令行包含该参数；
- 禁用插件后重启，参数消失；
- 多插件同 key 不同值：日志提示，先声明值生效；
- 插件详情显示启动参数和冲突。

### market.sources

- v2 插件添加 HTTPS 源；
- 管理器源列表出现“插件 XXX”标记；
- 插件禁用/卸载后源消失；
- 非 HTTPS / 带凭据 / 重复源被拒绝；
- 每插件最多 8 个。

### audio.fft

- 构建 helper；
- v2 插件 `ctx.audio.openFFT({ bins: 64, fps: 20, onData })`；
- 插件收到 bins 数组；
- 关闭流后 helper 停止采集；
- helper 未构建时返回 `available:false`。

## 8. 市场 UI 回归

- v2 徽章 / v2 兼容筛选正常；
- 只有权限时，安装确认只显示权限，不显示安装列表；
- 有依赖时显示依赖列表；
- 原生插件依赖安装计划被阻断，确认按钮置灰；
- 安装/更新/卸载后列表和状态刷新。

## 9. 快速 smoke

`npm run smoke` 是端到端冒烟，但要求：

- 客户端已启动并注入；
- 至少若干插件已加载；
- hijack 已应用；
- 管理器宿主已构建。

它适合在“已装好基线插件”的环境跑，不适合全新空数据目录。

## 10. 记录

失败项按分类记录：

- 框架：修复并补测试；
- 客户端更新：记录版本/选择器变化；
- 插件自身：记录到 [COMPATIBILITY.md](../../COMPATIBILITY.md) / [docs/compatibility/notes.md](../compatibility/notes.md)。