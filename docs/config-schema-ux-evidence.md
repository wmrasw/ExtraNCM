# v2 config.schema 表单 UX 验证（2026-12-22）

> 状态：已随 ExtraNCM **1.1.13** 发布（2026-12-22）。Open Orpheus 当前不支持 v2；本轮验证用「真实构建的管理器 UI + 本地 mock host + 合成 v2 快照」做浏览器 smoke，并在隔离 profile 下做官方客户端 3.1.44.205670 真机验收。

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
- 官方客户端真机验收（3.1.44.205670，CDP 50114）：停掉正常 host 后，用临时 `LOCALAPPDATA=runtime/v2-acceptance/profile` + `--plugins-dev-dir` 指向 `schema-lab` 测试插件启动隔离 host；host attached=true，`loaded=["schema-lab"]`，插件 DOM 初始 `Schema Lab: 未命名 / auto`。清空 required → 字段错误并阻断（host config 保持 {}）；设置 name=真机保存成功、slider=70、interval=45、accent=#ffaa00、banner=imports/real-accept.png、notes 多行、secret → dirty；点侧栏弹出三选一，选「保存并离开」；随后用日期选择器选 31 号并保存 → config.releaseDate=2026-12-31，secrets 含 plugin.schema-lab.token，config 不含 token，UI 回到已保存，官方客户端插件 DOM 更新为 `Schema Lab: 真机保存成功 / auto`（onConfigChange 生效）。完成后停隔离 host、恢复正常 installed host，原 2 个 v1 插件重新 loaded。全程未写真实 LOCALAPPDATA 插件/配置数据。
- 真实文件选择已覆盖（用户实机）：通过「选择文件…」选择本地截图成为 `banner`，`plugin-data/schema-showcase/imports/1797993848398-6ae7b824-屏幕截图 2026-12-21 111340.png` 存在（64,894 B）。OO v2 不适用；未修改客户端安装目录。

## 用户实机验证（2026-12-23）

用户在本机 1.1.13 官方管理器安装 `schema-showcase` 后完成实机验证：已测试并保存（含真实文件选择器、日期/滑块/颜色/secret）；dirty 时导航拦截正常。

## 回归

- `npm test` 255 pass（含 schema-showcase 示例守卫）；`npm run build:ui`、`npm run build:examples`、`npm run check`、`npm run check:links` 通过。

## 2026-12-23 未发布：config.schema `format: "font"` + schema-showcase 1.1.0

- 管理器 `config-validate.js` 将 `format: "font"` 映射成 `font` kind，App 渲染 `FontFamilySelect`（`GET /api/app/fonts`，可搜索、字体预览、手动输入、allowClear）；string 值不强制必须存在于系统，仅沿用 required 等通用校验。
- `schema-showcase` 升级 1.1.0，`engines.extrancm >=1.1.16`，新增 `fontFamily`（默认「微软雅黑」），`main.js` 把 `cfg.fontFamily` 应用到徽标，README/测试同步。
- 验证：`npm test` 263 pass / `check` / `check:links` / `build:ui` / `build:examples`；新增 `build/examples/schema-showcase-1.1.0.plugin` 2,658 B；隔离 source host + 临时 LOCALAPPDATA + `--plugins-dev-dir` 仅装该示例时 `attached=true`、`loaded=["schema-showcase"]`（测试副本临时把 engines.extrancm 放宽到 >=1.1.15，因为 source 仍为 1.1.15；正式 manifest 仍为 >=1.1.16 并经校验）。
- UI smoke：配置页出现「徽标字体」field，初始值「微软雅黑」且无 dirty；搜索过滤到「宋体」并选择，输入变「宋体」并 dirty；滚动后点「保存配置」，host `config.fontFamily="宋体"` 落盘、dirty 清空；CDP 读回 `#extrancm-schema-showcase.style.fontFamily="宋体"`、computed 同值。测试后停临时 host，已恢复安装版 1.1.15 host / 3 插件 loaded。
