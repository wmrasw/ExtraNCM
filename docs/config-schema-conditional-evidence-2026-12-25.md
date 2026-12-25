# config.schema 条件显示与可折叠分组（2026-12-25，未发布）

## 能力

- `visibleWhen: { field, equals }`：字段级条件显隐；同一 schema 的其他字段值（缺省回退 `default`）满足条件才显示。支持 `notEquals`、`in`、`truthy: true`；未知条件按可见处理。
- 隐藏字段不渲染、跳过 required 等校验，但值保留并随保存写入；条件回到满足时恢复显示。dirty 仍按完整 snapshot 对比，避免隐藏的修改静默丢失。
- 可折叠分组：`config.schema.groups.<组名> = { collapsible: true, defaultOpen: false, description? }`；配合原有的 `group` / `section` 字段归属。标题为 `<details><summary>`，默认展开、可 `defaultOpen:false` 收起；折叠时不渲染字段。
- 保存时若第一个错误位于折叠组内，会展开该组并延迟 60ms 滚动/聚焦到字段。

## 示例

- `docs/plugin/examples/schema-showcase` 升至 1.2.0，`engines.extrancm >=1.1.18`：新增 `showExtraDetail` / `extraDetail` 的 `visibleWhen` 示例；`notes` / `apiToken` / `advanced` 归入默认收起的「高级设置」组；`main.js` 仅在 `showExtraDetail` 为真时把 `extraDetail` 追加到徽标。

## 截图（source host + 隔离 profile + schema-showcase 1.2.0 测试副本）

默认（`showExtraDetail=false`，`extraDetail` 不渲染；页面下方「高级设置」默认收起）：

![default](assets/screenshots/config-schema-conditional-default-2026-12-25.png)

打开「显示补充说明」后（`extraDetail` 字段出现）：

![visibleWhen shown](assets/screenshots/config-schema-conditional-shown-2026-12-25.png)

高级设置折叠时（已折叠 3 项，点击展开）：

![group collapsed](assets/screenshots/config-schema-conditional-group-2026-12-25.png)

点开高级设置后（notes / apiToken / advanced 显示）：

![group open](assets/screenshots/config-schema-conditional-group-open-2026-12-25.png)

## 验证

- `npm test` 270 pass（新增 `test/config-schema-conditional.test.mjs` 2 条）；`npm run check` / `check:links` / `build:ui` / `build:examples` 通过。
- source host（`--plugins-dev-dir` + 隔离 `LOCALAPPDATA`）加载 schema-showcase 1.2.0（测试副本临时把 engines.extrancm 放宽到 >=1.1.17，因为 source 仍报告 1.1.17；正式示例要求 >=1.1.18）。
- Browser smoke：初始 `[data-cfg-field]` 无 `extraDetail`；切换显示补充说明后出现（fields 含 extraDetail）；切回后消失且 dirty=false；初始 `details.open=false`（summary「高级设置 已折叠 3 项，点击展开」），点击 summary 后 `open=true` 且 fields 增加 notes/apiToken/advanced；再点收起。
- 需要额外验证时：折叠组内字段错误自动展开尚未在浏览器中构造真实错误，由源码断言 + `saveConfigFor` 的同一路径覆盖。

## 待办

- 1.1.18 发版后，把 schema-showcase 1.2.0 同步到 ExtraNCM-plugins（当前在线仍为 1.1.0）并更新 examples.json。
