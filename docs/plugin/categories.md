# 插件分类与独占槽位

> 状态：v2 槽位与 library 元数据已实现（manifest 校验、记录、冲突处理、市场安装、管理器分组）。  
> 目标只解决三类冲突：多个主题、多个播放页接管、组合插件与其他插件。

## v1 的现实

BetterNCM v1 manifest 只有 type: extension / theme，没有播放页接管声明。

因此 v1 只能做：

- type=theme：主题互斥；
- 其他：普通扩展，不做播放页独占推断。

v1 不自动判断播放页冲突，避免误伤普通插件。

## v2 manifest 写法

槽位字段：

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "slots": ["theme"],
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

允许值：

| 值 | 含义 | 独占 |
|---|---|---|
| theme | 全局主题 | 是 |
| player | 正在播放页接管：仅在播放页可见时挂载，不常驻 | 是 |

写法示例：

~~~json
"slots": ["theme"]                 // 主题插件
"slots": ["player"]                // 播放页插件
"slots": ["theme", "player"]       // 主题 + 播放页组合
"slots": []                        // 普通扩展
~~~

规则：

- slots 可省略：仅写 `type: "theme"` 且未写 `slots` 时按兼容映射归一化为 `["theme"]`（v1/v2 一致）；其它类型省略等价于 `[]`；
- 数组内值不能重复；
- 未知值拒绝或忽略（建议严格拒绝）；
- 顺序无意义；
- 一个插件占多个槽位时，视为同时占这些槽位，不需要新增“组合类型”。

## 冲突规则

只按槽位判断，不做跨槽兼容性分析：

~~~text
两个插件冲突 = 它们的 slots 有交集
~~~

于是自然得到：

- 主题 A + 主题 B：theme 交集，冲突；
- 播放页 A + 播放页 B：player 交集，冲突；
- 主题+播放页组合 + 主题：theme 交集，冲突；
- 主题+播放页组合 + 播放页：player 交集，冲突；
- 主题 A + 播放页 B：无交集，允许自由组合。

注意：

- **主题 + 播放页分开装是允许的**；
- 组合插件与任何占用了它槽位的插件冲突；
- 主题和播放页之间是否视觉兼容，不在框架检查范围，由插件自己负责。

启用时的处理：

1. 计算与目标插件 slots 有交集的所有已启用插件；
2. 提示用户哪些插件会被停用；
3. 用户确认后停用它们，再启用目标插件；
4. 普通扩展（slots 为空）不参与，不提示。

安装/更新时同理，只是显示冲突计划，不静默改状态。

## 管理器展示分组

按 slots 派生，纯 UI：

| 显示分组 | 条件 |
|---|---|
| 主题 | slots 只有 theme |
| 播放页 | slots 只有 player |
| 主题+播放页 | slots 同时包含 theme 和 player |
| 扩展 | slots 为空 |

不把“主题+播放页”作为独立 manifest 类型；它只是两个槽位的组合。


## 依赖 / 库插件

有些插件没有用户可见功能，也没有配置页，只被其他插件依赖。不要用“有没有配置页”来判断，应该显式声明：

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "shared-library",
  "name": "Shared Library",
  "version": "1.0.0",
  "type": "library",
  "userVisible": false,
  "library": { "apiVersion": "1" },
  "slots": [],
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

字段含义：

| 字段 | 说明 |
|---|---|
| type: "library" | 纯共享库：没有独立用户功能/UI，只给其他插件提供代码或 API |
| type: "dependency" | 被其他插件依赖的普通插件：可能仍有自己的功能/UI，只是主要用途是作为依赖 |
| userVisible: false | 默认 true；显式 false 表示纯库/不直接展示，放到“依赖 / 库”分类；不是彻底隐藏 |
| slots: [] | 不占用主题/播放页槽位 |

当前实现中 library 和 dependency：

- 都会正常加载；
- 都可以被 requirements 自动安装；
- 都不参与主题/播放页槽位冲突；
- 市场类型筛选分别统计；
- 插件页统一归到“依赖/库”分组；
- v2 library 通过 `ctx.library.export` 导出 API，依赖方通过 `ctx.libraries.require` 获取；v1 library 仍只能靠全局变量。

库导出契约：

- manifest 必须声明 `library.apiVersion`；
- 库加载时调用 `ctx.library.export(api)`；
- 依赖方必须在 `requirements` 中声明库；
- `ctx.libraries.require` 等待导出并校验 API 版本；
- 插件卸载/禁用后导出失效。

行为差异很小，主要是语义：**没有用户功能就写 library；有独立功能但常被依赖就写 dependency。**

如果插件本身有功能，只是也常被别的插件当依赖，则：

~~~json
{
  "type": "extension",
  "userVisible": true
}
~~~

由依赖它的插件在自己的 requirements 中声明，管理器显示“被 N 个插件依赖”，而不是把它标成 library。

管理器行为建议：

- “依赖 / 库”单独一个筛选/分组；
- 仍然显示版本、更新、卸载、加载状态；
- 有启用中的依赖方时禁止直接卸载，或提示先处理依赖；
- 安装依赖计划时自动安装，不要求用户手动找库；
- library 不参与主题/播放页槽位冲突。

v1 兼容：

- v1 没有 userVisible 正式字段，可以把 type 写成 library/dependency，管理器只做展示；
- 真正让依赖自动安装的仍然是依赖方的 requirements；
- v1 的 library 仍按普通插件加载，不能跳过注入。

## 插件库怎么写

插件库的 manifest 原样保留 slots；市场索引生成时把 slots 复制到 plugins.json 条目，例如：

~~~json
{
  "slug": "my-plugin",
  "version": "1.0.0",
  "file": "my-plugin-1.0.0.plugin",
  "slots": ["theme", "player"]
}
~~~

构建脚本不需要改插件代码，只需要：

1. 读取 zip/目录里的 manifest；
2. 校验 slots 是数组且值合法；
3. 原样写入索引。

## v1 映射与迁移

v1 插件迁移到 v2 时：

- v2 插件应显式声明 `slots`；兼容映射：`type: "theme"` 且没有 `slots` 时按 `slots: ["theme"]` 处理（v1/v2 一致），`type: "player"` 不自动推断播放页槽位；
- 其它未声明 `slots` 的类型（v1/v2）：按 `[]` 处理；
- 需要播放页独占能力的新插件，必须显式写 slots: ["player"]，不能从 type 推断。

## 实现状态

- [x] v2 manifest 校验 slots / userVisible；
- [x] 插件记录/市场索引透传 slots / userVisible；
- [x] 启用插件时按槽位交集停用冲突插件；
- [x] 市场安装阶段按槽位冲突计划并移入 _uninstalled；
- [x] 管理器增加主题/播放页/组合/扩展/依赖库分组；
- [x] 安装计划展示槽位冲突停用列表；
- [x] client.launch 白名单启动参数（--force-device-scale-factor）
- [x] v1 type=theme 兼容映射为 slots: ["theme"]；
- [x] 单元测试覆盖 normalize / 冲突矩阵 / manifest 校验。
