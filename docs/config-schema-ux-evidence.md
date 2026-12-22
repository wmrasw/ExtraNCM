# v2 config.schema 表单 UX 验证（2026-12-22）

> 状态：未发布。Open Orpheus 当前不支持 v2，本轮验证用「真实构建的管理器 UI + 本地 mock host + 合成 v2 快照」做浏览器 smoke；避免为测试向真实插件目录或客户端安装目录写入模拟插件。

## 实现摘要

- 字段级校验：`required`、number/integer 的 `minimum` / `maximum` / `multipleOf`、`pattern`、`format:"color"`、`enum`、`format:"date"`；错误显示在字段下，保存前阻断并滚动聚焦第一个错误字段。
- 表单状态：`description` 行内显示；有未保存更改时显示状态标签并启用保存，无变更时禁用保存；支持「放弃更改」「重置默认值」。
- 离页守卫：dirty 时点击侧栏、关于、返回都会弹出「留在此页 / 放弃并离开 / 保存并离开」三选一；保存失败留在本页并保留修改。
- 新控件：`format:"date"`（DatePicker）、`format:"file"`（选文件走 `/api/plugin-data/pick-file`，回填相对路径）、`format:"slider"`（Slider + InputNumber）、`format:"textarea"`、`format:"notice"`（只读 Alert，不写入配置）。
- allowClear：文本 / 密码 / 颜色文本 / 文件路径 / 日期 / 下拉。

## 测试方式与范围

![v2 config.schema 表单（浏览器 smoke）](assets/screenshots/config-schema-ux-2026-12-22.png)

- 本地 mock host 提供真实构建的 `/ui/`、`/api/snapshot`、`/api/plugin-config`、`/api/secrets/*`、`/api/plugin-data/pick-file`（源码与快照在 `runtime/schema-form-harness/`，运行态不提交）。
- 合成 v2 `schema-lab` 插件含 12 个字段：notice、boolean、required text、enum、slider integer、integer、color、date、file、textarea、secret、optional text。
- 在真实 Chromium 中用管理器构建 UI 完成下列操作并核对 DOM 与 mock 状态：初始 12 字段、description 行内；重复显示「已保存」且保存禁用；清空 required 后出现「必填」并 dirty；点保存显示「有 1 个字段需要修正：显示名称必填」且 mock `saves=0`；dirty 点侧栏弹出三选一，留在此页保留错误；放弃并离开后插件列表、mock `saves=0`，重开仍是原值；选择文件后回填 `imports/mock-selected-banner.png` 并 dirty；改名称与数值后选「保存并离开」→ mock `saves=1`、name=保存后的名字、interval=3600、banner=imports/mock-selected-banner.png、无 notice 字段，UI 回到插件页；重开值持久化；secret 输入后 dirty，保存后 `plugin.schema-lab.token` 写入 secrets、config 不含 token、占位符变「已设置」且回到已保存；allowClear 的 X 可清空字段并触发校验。
- 纯逻辑单测：`test/config-schema-ux.test.mjs` 新增 4 条，覆盖 date/required、新控件映射、notice/secret、dirty 快照、源码接线。
- 未覆盖：OO v2（当前不支持 v2，不适用）；未修改真实插件目录与客户端安装目录。

## 回归

- `npm test` 252 pass；`npm run build:ui`、`npm run check`、`npm run check:links` 通过。
