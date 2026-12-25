# 插件配置

> 当前实现：v2 `config.schema` / `config.page` 已接入；v1 旧版 `onConfig` 继续兼容，但只在客户端页面内打开。
> 稳定性分级见 [stability.md](./stability.md)；v2 配置规范见 [spec-v2.md](./spec-v2.md) §4。

## 1. 三种配置方式

| 方式 | 配置写在哪 | 布局由谁控制 | 适用 |
|---|---|---|---|
| `config.schema` | 管理器自动生成的表单 | 管理器 | 简单配置、标准控件 |
| `config.page` | 插件自己的 HTML 页面 | 插件页面 | 复杂 UI、品牌化设置页 |
| v1 `plugin.onConfig` | 客户端页面内旧浮层 | 插件旧代码 | 只用于 v1 兼容 |

v2 插件**使用 schema 或 page**，不再提供旧版 `onConfig` 配置页兼容。

配置是可选的：不需要管理器渲染配置的插件可以完全不写 `config`，管理器不会显示配置入口。**若声明 `config`，必须提供 `config.schema` 或 `config.page`**（否则 manifest 校验失败）；同时声明两者时管理器优先渲染 schema，建议二选一。

## 2. schema 表单

manifest：

```json
"config": {
  "schema": {
    "type": "object",
    "properties": {
      "enabled": { "type": "boolean", "title": "启用", "default": true, "group": "外观" },
      "mode": { "type": "string", "title": "模式", "enum": ["a", "b"], "default": "a" }
    }
  }
}
```

支持的子集：

- `type`: object / string / number / integer / boolean
- `enum` → 下拉框
- `title` / `description`
- `default`
- `group` / `section` → 分组；`config.schema.groups.<组名> = { collapsible: true, defaultOpen: false, description? }` → 可折叠分组（1.1.18 起；默认展开，`defaultOpen:false` 时默认收起）
- `visibleWhen: { field, equals }` → 条件显示（1.1.18 起；支持 `notEquals` / `in` / `truthy:true`）；隐藏字段不参与 required 等校验，但值保留并随保存写入
- `secret: true` / `format: "password"` → 密钥字段
- `minimum` / `maximum` / `multipleOf` → number/integer 输入范围与步进（0.13 起；插件仍应自行归一化，避免配置被手工改写）
- `pattern` → string 正则校验；`format: "color"` → 十六进制颜色（`#RGB`/`#RGBA`/`#RRGGBB`/`#RRGGBBAA`），管理器显示取色器 + 文本输入并在保存前校验（0.13 起）
- `required: true` → 必填；空值会在字段下显示错误并阻止保存
- `format: "date"` → 日期选择器（`YYYY-MM-DD`；可选 `minimum` / `maximum` 日期范围）
- `format: "slider"` → number/integer 的滑块 + 数字输入（沿用 `minimum` / `maximum` / `multipleOf`）
- `format: "file"` → 文件路径 +「选择文件…」；经 host `/api/plugin-data/pick-file` 复制到 `plugin-data/<slug>/imports/` 并回填相对路径，需 `files` 权限。可选 `accept`（默认 `["*/*"]`）与 `maxBytes`（默认 64MB）
- `format: "font"` → 字体选择器：string 字段使用可搜索的已安装系统字体列表（`GET /api/app/fonts`，本机缓存），选项按各自字体预览，也可手动输入 CSS font-family；值仍为普通字符串，留空使用默认字体。
- `format: "textarea"` → 多行文本；`format: "notice"` → 只读提示块（`title` / `description` / `level`，不写入配置）

管理器渲染表单时会用 `schema.default` 补齐缺失配置；保存时也会合并默认值。插件端仍应自己做一次默认值归一化，避免配置为空或旧版本缺字段时出错。

表单 UX：`description` 行内显示；字段级校验错误会定位到字段并阻断保存；dirty 时显示「有未保存的更改」，离开页面会弹出「留在此页 / 放弃并离开 / 保存并离开」；文本、密码、颜色文本、文件路径、日期和下拉等控件支持 allowClear。完整可运行示例见 [examples/schema-showcase](./examples/schema-showcase/README.md)。

保存流程：

```text
管理器表单
→ POST /api/plugin-config { slug, config, notify: true }
→ host 写入 plugin.<slug>
→ runtime action: config-changed
→ 页面 runtime 更新 localStorage
→ 插件收到 onConfigChange(ctx, next)
```

### 2.1 密钥字段（`secret: true` / `format: "password"`）

- 标记为密钥的字段**不会写入** `config.json` / `ctx.config`，也不会出现在管理器保存的普通配置对象中；
- 管理器在保存表单时，把非空值写入 host secrets 存储的 `plugin.<slug>.<name>` 键（`name` 为 schema 属性名）；插件必须声明 `secrets` 权限，并用 `await ctx.secrets.get(name)` 读取，不能读 `ctx.config[name]`；
- 表单**留空表示保持已有密钥不变**，不会清空；管理器只显示“已设置/未设置”，不回填明文；当前表单不提供直接清除，需要删除时由插件在清理流程调用 `ctx.secrets.remove(name)` 或由用户在密钥存储中管理；
- 卸载时按“保留/删除插件数据”语义处理：默认由 host 清理 `plugin.<slug>.*`，勾选保留数据时保留；
- `ctx.secrets.get` 的返回语义与错误降级见 [api-reference-v2.md](./api-reference-v2.md) `ctx.secrets`。

## 3. config.page 自定义页

manifest：

```json
"config": { "page": "settings.html" }
```

### 3.1 布局

- 仅声明 `config.page`（且没有 `config.schema.properties`）时，管理器提供右侧整个内容区域；
- 外层不滚动，也不额外套管理器的 Card；
- 页面内部的 padding、宽度、卡片和滚动由插件页面自己决定；
- iframe 使用 sandbox，不允许直接访问管理器 DOM/token；
- 页面加载有 12 秒超时与错误重试；`ready` 握手 5 秒超时。

### 3.2 管理器 → 插件页：init

iframe 加载完成后，管理器发送：

```js
{
  type: 'extrancm:init',
  payload: {
    plugin: { slug, name, version },
    config: { /* 当前配置 */ },
    locale: 'zh-CN',
    theme: 'dark',
    colorScheme: 'dark'
  }
}
```

插件页应在收到 init 后再填充控件，不要假设页面一加载就能直接读到配置。

> 当前 `locale` 固定为 `'zh-CN'`，`theme` / `colorScheme` 固定为 `'dark'`（尚未随管理器主题/语言变化）；配置页应按深色背景设计并自行适配。

### 3.2.1 插件页 → 管理器：ready

iframe 加载完成后，管理器会发送 init。插件页处理完 init 后必须发送：

```js
window.parent.postMessage({ type: 'extrancm:ready' }, '*');
```

管理器收到 ready 后才把配置页标记为可用；5 秒内没有 ready 会显示加载失败并允许重试。

### 3.3 插件页 → 管理器：save

```js
window.parent.postMessage({
  type: 'extrancm:save',
  payload: {
    config: {
      enabled: true,
      size: 'large',
      label: '功德',
      sound: false
    }
  }
}, '*');
```

注意：

- 发送的是**完整配置对象**，管理器会整体替换，不是按字段 merge；
- 管理器会校验 `event.source === iframe.contentWindow`；
- 管理器随后调用 `POST /api/plugin-config`，并带上 `notify: true`。

### 3.4 插件页 → 管理器：notify

```js
window.parent.postMessage({
  type: 'extrancm:notify',
  payload: { level: 'success', text: '已保存' }
}, '*');
```

`level` 支持 success / info / warning / error；映射到管理器 toast（`error` → error，`warning` → info，其余 → success），`text` 截断 1000 字符。

### 3.5 保存后如何生效

```text
extrancm:save
→ host 保存 plugin.<slug>
→ runtime action config-changed
→ host 通过 SSE /api/runtime/actions/stream 推送（约 150ms）
→ 更新 ctx.config
→ 调用插件的 plugin.onConfigChange(ctx, next)
```

插件注册：

```js
plugin.onConfigChange(function (ctx, next) {
  applyConfig(next);
});
```

如果没有注册 `onConfigChange`，配置仍然会保存，但要等下次页面加载才生效。

### 3.6 安全边界

- config.page 是 sandbox iframe（`allow-scripts allow-forms allow-modals`，没有 `allow-same-origin`）；
- 插件页没有 host token，不能直接调用宿主 API；
- host 对所有 `/local/**` 响应返回 CSP（实际值）：
  ```text
  default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none';
  media-src 'self' data: blob:; object-src 'none'; base-uri 'none';
  form-action 'none'; frame-src 'none';
  ```
- 因此 config.page 不能发起网络请求（`connect-src 'none'`），也不能嵌入外部 frame；如需联网/宿主能力，由客户端插件按配置调用 `ctx.http.fetch` 等托管 API；
- 管理器只接受来自当前 iframe `contentWindow` 的 postMessage；
- `save.config` 必须是普通对象，序列化后长度不超过 256 KiB（按字符数校验）；
- 当前 `theme` / `colorScheme` 固定 `'dark'`，`locale` 固定 `'zh-CN'`；
- 插件仍是可信本地代码，`config.page` 是 UI 隔离，不是完整安全沙箱（插件主代码仍在客户端页面上下文运行）。

### 3.7 示例

- [wooden-fish-page](./examples/wooden-fish-page)：全区域自定义页 + init/save/notify + `onConfigChange`。

## 4. v1 旧版 onConfig

v1 插件：

```js
plugin.onConfig(function () {
  return document.createElement('div');
});
```

管理器只负责：

- 显示“该插件使用旧版应用内设置页”；
- 提供「打开应用旧配置窗口」按钮；
- 请求 host 打开客户端内的旧浮层。

旧版配置页依赖客户端页面上下文，无法搬到管理器里；这是兼容层，不是 v2 推荐方式。

## 5. 运行时动作通道

host 的 `/api/runtime/actions` 用于把管理器操作送到页面运行时：

- `config-changed`：配置变更；
- `config-page`：打开 v1 旧版配置浮层；
- 0.13.1 起页面运行时优先通过 SSE `/api/runtime/actions/stream` 接收（约 150ms 送达）；EventSource 不可用时退回 1.5 秒轮询 `/api/runtime/actions`。

## 6. 当前状态

| 能力 | 状态 |
|---|---|
| schema 表单 | ✅ |
| schema 密钥字段 | ✅ |
| config.page iframe | ✅ sandbox + CSP |
| config.page 全区域布局 | ✅ 仅声明 page 时全区域；schema+page 优先 schema |
| init/save/notify/ready | ✅ 含大小/类型校验；ready 超时显示错误 |
| onConfigChange 热更新 | ✅ |
| v1 onConfig 兼容 | ✅ |
| config.page 加载错误/超时 | ✅ 管理器提示 + 重试 |
| config.page 固定主题/语言 | ✅ `theme/colorScheme: 'dark'`、`locale: 'zh-CN'`（当前固定值） |
