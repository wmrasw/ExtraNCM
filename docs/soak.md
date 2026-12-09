# 稳定性 soak

用于长时间观察注入、页面渲染、插件加载、hijack 状态，并记录异常。

## 运行

```powershell
# 24 小时，每 30 秒检查一次
npm run soak -- --hours 24 --interval 30

# 短测
npm run soak -- --minutes 2 --interval 5
```

## 检查内容

- host 是否可访问；
- 客户端是否运行、是否已注入；
- 页面 `#root` 是否为空、boot mask 是否残留；
- 页面 runtime 上报的 loaded 插件是否覆盖应有插件；
- hijack 是否有错误；
- 连续 boot 失败时，可选调用 `/api/runtime/recover`。

## 输出

- 控制台日志；
- `runtime/soak.log`；
- `runtime/soak-last.json` 汇总（checks / failures）。

## 参数

| 参数 | 默认 | 说明 |
|---|---|---|
| `--hours` | 24 | 持续小时数 |
| `--minutes` | 0 | 持续分钟数，优先于 hours |
| `--interval` | 30 | 检查间隔秒数，最低 2 |
| `--no-recover` | false | 不自动请求恢复 |
