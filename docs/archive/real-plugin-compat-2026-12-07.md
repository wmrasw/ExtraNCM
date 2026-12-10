> **历史快照（2026-12-07）**：结论已被根目录 [COMPATIBILITY.md](../../COMPATIBILITY.md) 取代；仅用于复盘，不作为当前兼容结论。

# 真实插件兼容记录（Real Plugin Compat）

> 每验证一个真实插件就追加一条。测试环境默认：Windows 11 / 网易云 3.1.41.205564 / CEF 91 / 官方安装版 / 非管理员 / 纯 CDP 注入。

## 2026-12-07 · RemoveTrackingAttribute（纯净分享链接）

| 项 | 值 |
|---|---|
| 插件 | RemoveTrackingAttribute / 名称“纯净分享链接” |
| 版本 | 1.0.2（official index） |
| 作者 | solstice23 |
| 来源 | `BetterNCM/RemoveTrackingAttribute`（MIT 之外未声明，仅本地测试） |
| 体量 | manifest + main.js（412 字节） |
| 依赖 | 无（只用 `plugin.onLoad` + 客户端自带 `channel.call`） |
| 安装方式 | 打包为 `.plugin` 放入 `%LOCALAPPDATA%/ExtraNCM/plugins` |
| 加载结果 | ✅ 成功（`loadedPlugins` 出现 `remove-tracking-attribute`，无页面异常） |
| 功能验证 | ✅ 通过 |

### 功能验证方法（可复现）

1. 页面内调用（模拟客户端分享复制；注意 `channel.call` 第二参必须是函数）：

       channel.call('winhelper.setClipBoardData', function(){}, ['https://music.163.com/song?id=123&userid=456&x=1'])

2. 读取剪贴板：

       powershell -Command Get-Clipboard -Raw

3. 期望输出（追踪参数 `userid` 被移除）：

       https://music.163.com/song?id=123&x=1

实测结果：剪贴板内容 = `https://music.163.com/song?id=123&x=1` ✅（测试后已还原剪贴板）。

### 结论与经验

- 真实生态插件可以零改动跑在我们的加载器上（至少这类“生命周期 + 客户端原生桥”插件）。
- `channel.call(name, ret, args)` 的 `ret` 必须是**函数**（原生侧校验），这也反证了插件 patch 逻辑里 `args[1][0]` 的取值方式。
- 本插件不依赖 `betterncm.*`，因此 **API 兼容层还没有被真实插件验证过**；下一步选一个用 API 的插件（如 LibEAPIRequest / ActionEnhancement）。

## 2026-12-07 · LibEAPIRequest（EAPI 请求库）

| 项 | 值 |
|---|---|
| 版本 | 1.6.2（official index，cwd repo `BetterNCM/LibEAPIRequest`） |
| 类型 | 库类插件（无独立 UI，向其它插件导出 API） |
| 加载结果 | ✅ 成功（`loadedPlugins.LibEAPIRequest`，无页面异常） |
| 导出 API | ✅ `isRequestAvailable` / `getRequestFnName` / `eapiRequest`（挂在 mainPlugin 上） |
| 功能结果 | ⚠️ `isRequestAvailable() = false`，`getRequestFnName() = ""` |
| 框架侧进展 | ✅ `findApiFunction` 已实现：window 属性 + webpack 模块缓存（1862 个模块）扫描，支持字符串/谓词两种模式、返回 `[fn, container]`；实测单次调用约 6~10ms（有预算上限） |
| 仍失败的原因 | 3.1.x 客户端重构了 EAPI 请求实现：特征串 `/api/register/anonimous` 存在于两个已加载模块（id 15 / 1369）的**工厂源码**里，但不再作为可直接调用的导出函数暴露；插件 1.6.2 的启发式在 3.1.x 上找不到目标 |
| 结论 | **框架侧能力已具备；这是插件层面的 3.x 不兼容**，需要 LibEAPIRequest 更新启发式或提供 3.x 适配；不应在框架里为单个插件写死特判 |

### 需要补的兼容能力

1. `findApiFunction` 支持两种模式：字符串（返回函数）与谓词（返回 `[fn, 容器对象]`）；
2. 数据源不能只看 `window`，需要拿到客户端 webpack 运行时并扫描已加载模块的 exports；
3. 捕获方式候选：拦截 `webpackJsonp.push` 拿到 `__webpack_require__` / 模块缓存（待实现与验证）。

## 2026-12-07 · ActionEnhancement（右键/粘贴/音量增强）

| 项 | 值 |
|---|---|
| 版本 | 0.1.9（official index，`BetterNCM/ActionEnhancement`） |
| 体量 | main.js 3.7 KB，纯 DOM/React 内部结构，无 `betterncm.*` 依赖 |
| 加载结果 | ✅ 成功（`actionenhancement`，无页面异常） |
| DOM 兼容性（页面加载完成后实测命中数） | ⚠️ 部分 |

| 选择器 | 命中数 | 结论 |
|---|---:|---|
| `.btn-share, span[aria-label=morefunctions]` | 14 | 分享按钮存在，分享相关功能可能可用 |
| `.j-search-input, .searchbox .cmd-input` | 1 | 搜索框存在，粘贴链接搜索可能可用 |
| `#root > *` | 2 | React 根存在，内部结构需实测 |
| `*[data-res-action=opencomment]` | 0 | 旧属性已不存在 |
| `.j-vol, .cmd-icon-volume` / `[class^=VolumnSlider_]` 等音量选择器 | 0 | 音量滚轮功能预期失效 |
| `.cl.j-item` / 搜索历史等 | 0 | 对应功能预期失效 |

结论：**DOM 类插件处于“能加载、部分功能可用”状态**，需要 2.x→3.x 选择器映射/适配层才能完整兼容。

## 待验证队列

- [ ] `findApiFunction` webpack 模块扫描（LibEAPIRequest 阻塞项）
- [ ] DOM 选择器适配层（ActionEnhancement / LyricBar / RNP 等 2.x→3.x 映射）
- [ ] FluentProgressBar（依赖 hijacks 引擎，预期“能加载但功能不生效”，用于验证降级行为）
- [ ] RefinedNowPlayingNext / LyricBar（重 DOM，放到管理器与设置页阶段）

- LibEAPIRequest（库类，API 调用多、无 UI）
- ActionEnhancement（DOM/React 内部结构、右键菜单）
- FluentProgressBar（依赖 hijacks 引擎，预期“能加载但功能不生效”，用于验证降级行为）
- RefinedNowPlayingNext / LyricBar（重 DOM，放到管理器与设置页阶段）
