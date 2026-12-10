# 插件分类与独占槽位（v2 设计草案）

> 状态：设计草案，尚未实现 manifest 校验与冲突管理。  
> 目标：解决主题、播放页接管和“主题+播放页”组合插件之间的互相覆盖问题。

## v1 的现实

BetterNCM v1 manifest 只有：

- type: extension / theme
- ncm3-compatible
- requirements / loadAfter / loadBefore

因此 v1 能表达的只有“主题”和“普通扩展”：

- 主题：框架可以按 type=theme 做互斥；
- 播放页接管：没有正式声明，只能算 extension；
- 主题+播放页组合：无法声明，只能算 theme 或 extension。

v1 不做播放页独占推断，否则会误伤大量普通插件；冲突由用户自行避免。

## v2：不要做三选一 type，做槽位

推荐 manifest：

~~~json
{
  "manifest_version": 2,
  "slug": "example",
  "slots": ["theme", "player"]
}
~~~

槽位定义：

| slot | 含义 | 是否独占 |
|---|---|---|
| theme | 全局视觉主题 | 是 |
| player | 正在播放页接管 | 是 |
| 无 | 普通扩展 | 否 |

规则：

- 同一个独占槽位同时最多一个启用插件；
- 插件可以占多个槽位，theme + player 就是一个插件同时占两个，不需要增加“主题+播放类”这个新 type；
- 普通扩展不占槽位，不受影响；
- 启用占槽插件时，管理器自动停用同槽位的其他插件；
- 安装/更新前展示冲突计划，让用户确认；
- 管理器 UI 可以按槽位分组：主题、播放页、主题+播放页、扩展，但这只是展示，不改变底层规则。

## 迁移建议

- v1 插件继续使用 type=theme / extension；
- v2 插件用 slots 声明意图；
- 需要兼容旧插件时，type=theme 可以映射为 slots:["theme"]；
- 未声明 slots 的 v2 插件按普通扩展处理；
- 播放页接管插件必须声明 slots:["player"]，否则不参与独占管理。

## 为什么不用第三种类别

“主题+播放页”不是一种独立类别，而是两个能力的组合：

~~~text
主题插件       = slots: ["theme"]
播放页插件     = slots: ["player"]
主题+播放页    = slots: ["theme", "player"]
~~~

用槽位组合可以避免：

- 枚举爆炸（主题、播放、主题+播放、播放+主题……）；
- 冲突规则重复；
- 以后增加更多槽位（桌面歌词、任务栏、悬浮窗等）时再改类型。
