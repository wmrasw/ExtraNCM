# Schema 表单示例（schema-showcase）

v2 `config.schema` 全控件示例。**此 1.2.0 版需要 ExtraNCM ≥ 1.1.18**（`visibleWhen` 与可折叠分组在该版本加入；`format: "font"` 自 1.1.16 起）；不改变客户端行为，只显示一个左下角状态徽标。

## 演示的 schema 字段

| 字段 | 类型 / 格式 | 说明 |
|---|---|---|
| `hint` | `format: "notice"` | 只读提示块，不写入配置 |
| `enabled` | boolean | Switch |
| `label` | string + `required: true` | 必填文本；清空后字段级错误并阻断保存 |
| `showExtraDetail` | boolean | 打开后才会出现「补充说明」字段 |
| `extraDetail` | string + `visibleWhen` | 仅当 `showExtraDetail == true` 时显示；徽标会追加该文本 |
| `mode` | enum | 下拉框 |
| `opacity` | integer + `format: "slider"` | 滑块 + 数字输入（0–100 / 步长 5） |
| `interval` | integer | 数值范围 1–3600 |
| `accent` | string + `format: "color"` | 取色器 + 十六进制文本 |
| `fontFamily` | string + `format: "font"` | 可搜索的系统字体选择器，也支持手动 font-family；应用到左下角徽标 |
| `startDate` | string + `format: "date"` | 日期选择器（YYYY-MM-DD） |
| `banner` | string + `format: "file"` | 选择文件后回填相对路径；可 `accept` / `maxBytes` |
| `notes` | string + `format: "textarea"` | 多行文本；归入「高级设置」组 |
| `apiToken` | string + `format: "password"` + `secret: true` | 写入 host secrets，不进入 `ctx.config`；归入「高级设置」组 |
| `advanced` | string | 可留空的可选文本；归入「高级设置」组 |

### 条件显示与可折叠分组

- `extraDetail.visibleWhen = { field: "showExtraDetail", equals: true }`：关闭「显示补充说明」时该字段完全不渲染；打开后显示，再关掉会隐藏（值仍保留并随保存写入）。
- `config.schema.groups["高级设置"] = { collapsible: true, defaultOpen: false, description: "…" }`：`notes` / `apiToken` / `advanced` 默认收在「高级设置」组内；点组标题展开，再次点击收起。
- 组内字段校验失败时保存会先展开该组并定位错误字段。

## 权限

- `files`：提供「选择文件…」（`/api/plugin-data/pick-file`），副本落到 `plugin-data/schema-showcase/imports/`；
- `secrets`：保存 `apiToken` 到 host secrets；**留空保持原值**，不会回填明文。

## 如何体验

1. `npm run build:examples` → 在管理器「插件」页安装 `build/examples/schema-showcase-1.2.0.plugin`；
2. 「配置」→「Schema 表单示例」修改任意字段，观察「有未保存的更改」；
3. 清空「显示文字」后点保存，可看到字段级错误阻挡；修改后切换侧栏会弹出「留在此页 / 放弃并离开 / 保存并离开」；
4. 切换「显示补充说明」：关闭时「补充说明」不显示，打开后出现并可在徽标看到；
5. 点「高级设置」展开默认折叠的 3 个字段；
6. 保存后左下角徽标通过 `ctx.onConfigChange` 更新。

> 这是教学示例，不会作为市场插件上架。官方 validation / dirty / 新控件文档见 [config.md](../../config.md) 与 [spec-v2.md](../../spec-v2.md)。
