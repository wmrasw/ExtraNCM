# v1 → v2 迁移指南

v2 不要求重写插件，绝大多数插件只需要改 manifest。

## 1. manifest

```diff
- "manifest_version": 1,
+ "manifest_version": 2,
+ "api_version": "2.0",
  "slug": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "...",
  "injects": { "Main": [{ "file": "main.js" }] }
```

## 2. 运行时

旧写法仍然可用：

```js
plugin.onLoad(function () {
  // 原逻辑
});
```

如果想用 v2 能力，把回调参数接上：

```js
plugin.onLoad(function (ctx) {
  ctx.logger.info('hello');
  ctx.storage.set('x', 1);
  ctx.dispose(function () {
    // 清理
  });
});
```

## 3. 配置

配置是**可选**的：不需要配置的插件可以继续不写 `config`，管理器不会显示配置入口，这一点与 v1 一致。

需要配置时，v2 **不再支持旧版 `onConfig` 配置页**。

把配置改成 schema：

```json
"config": {
  "schema": {
    "type": "object",
    "properties": {
      "enabled": { "type": "boolean", "title": "启用", "default": true }
    }
  }
}
```

复杂 UI 使用 `config.page`（管理器 iframe 沙箱已实现，支持 init/save/notify）。

## 4. 旧能力

v2 不提供正式 API：

- 任意路径 `fs`；
- 未经权限的 `app.exec`；
- native DLL 插件。

这些能力只保留在 v1 兼容语义里。

## 5. 检查清单

- [ ] manifest_version 改为 2
- [ ] 补 api_version
- [ ] 确认 slug 稳定
- [ ] 补 config.schema
- [ ] 需要清理的资源改用 ctx.dispose
- [ ] 不再依赖旧版配置页
