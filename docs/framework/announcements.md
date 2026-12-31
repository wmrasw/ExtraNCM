# 只读公告

> 维护者单向发布兼容提醒、特殊情况说明的轻量通道。**不包含远程配置、远程命令、功能开关、自动更新或用户数据上报。**

## 用户可见行为

- **手动入口**：管理器标题栏「…」→「收件箱」（信封图标）。WinForms 宿主只发送 `open-announcements` 消息，由 WebView2 页面打开公告弹窗；没有公告时显示空态。
- **自动提醒**：管理器页面加载约 800ms 后调用 host 拉取公告（6 小时内命中缓存时直接返回缓存结果，不联网）。若有当前有效且未读的「重要」（`critical`）公告，**直接打开该条重要公告的详情**（多条时取排序最前的一条；可点「← 返回收件箱」查看全部）；若只有「提醒/公告」（`warning`/`info`），不自动弹窗，只在右上角弹出「有 N 条新公告」提示，提供「查看公告」与「忽略」按钮（约 8 秒后自动消失）。点「忽略」会关闭提示并把当前有效未读记为已读；提示自动消失不会记已读，下次打开仍会提醒；若首次启动的「配置网易云音乐位置」弹窗正打开，则等它关闭后再提醒，避免叠加；每次页面加载最多提醒一次；关闭重要公告详情后，其余未读会转为「有 N 条新公告」提示。
- **已读**：在**收件箱**关闭弹窗（「知道了」、右上角关闭、遮罩或 Esc）时，把当前所有有效未读公告记为已读；在**公告详情**关闭时只把当前查看的这一条有效未读公告记为已读，若还有剩余有效未读公告，会紧接着在右上角提示「有 N 条新公告」（剩余未读保留，下次打开仍按分级规则提醒）。点击提示里的「忽略」把当时所有有效未读记为已读；「查看公告」只打开收件箱，不立即记已读；已读保存在 host 配置，重启后仍生效，同一 ID 不会再次自动弹出。
- **收件箱与详情**：弹窗打开时默认显示「收件箱」（公告列表），每条公告一张卡片（级别、未读/已读/未生效标签、标题、正文两行摘要、发布时间）；点击卡片进入完整详情，标题为「公告」，可「← 返回收件箱」。弹窗保持垂直居中，高度限制在视口内；标题与底部按钮固定，仅中间收件箱/详情内容区内滚动。收件箱排序：有效未读 → 有效已读 → 未生效；有效未读内按 `critical > warning > info`、再按发布时间倒序。标签显示 `重要 / 提醒 / 公告`；未生效显示 `尚未生效 / 已过期 / 不适用当前版本`。
- **刷新**：「刷新公告」强制重新拉取并显示加载态；失败时保留上次缓存并在弹窗内提示，不打断管理器启动或使用。

## 数据文件

公开仓库根目录的 [`announcements.json`](../../announcements.json) 是公告源；默认由 host 拉取：

`https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/announcements.json`

修改 `master` 分支上的文件并推送即可发布，无需发版或额外服务器。示例：

```json
{
  "schemaVersion": 1,
  "announcements": [
    {
      "id": "client-3-1-46-compat",
      "level": "warning",
      "title": "客户端 3.1.46 兼容提醒",
      "body": "升级到 3.1.46 前请确认常用插件已适配。\n旧版本仍可继续使用。",
      "publishedAt": "2026-12-30T08:00:00Z",
      "expiresAt": "2027-01-31T00:00:00Z",
      "minVersion": "1.1.0",
      "maxVersion": "1.1.99",
      "link": { "label": "兼容说明", "url": "https://github.com/wmrasw/ExtraNCM/blob/master/COMPATIBILITY.md" }
    }
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `schemaVersion` | 建议 | 若提供必须为 `1`；顶层数组也兼容，但推荐对象格式 |
| `id` | 是 | `[A-Za-z0-9][A-Za-z0-9._-]{0,119}`；已读与去重键，不要复用旧 ID 表示新内容 |
| `level` | 否 | `info`（默认）/ `warning` / `critical`；影响标签与排序 |
| `title` | 是 | 纯文本，≤120 字符 |
| `body` | 是 | 纯文本，≤4000 字符；换行保留，按 `pre-wrap` 显示，不渲染 HTML |
| `publishedAt` | 否 | ISO 时间；缺省立即生效，未来时间表示定时生效 |
| `expiresAt` | 否 | ISO 时间；到该时刻失效（`<= publishedAt` 的条目整条忽略） |
| `minVersion` / `maxVersion` | 否 | semver 闭区间，按当前框架版本（`package.json`）过滤 |
| `link` | 否 | `{ label, url }`；`label` ≤40 字符（缺省「查看详情」），`url` 仅允许 HTTPS 且主机在白名单内 |

- 链接主机白名单：`github.com`、`www.github.com`、`raw.githubusercontent.com`、`wmrasw.github.io`。
- 单条公告任一字段非法即整条忽略；重复 `id` 只取第一条；最多 50 条；远端 feed 拉取上限 64 KB。
- 控制字符与双向格式字符会被移除，CRLF 归一为 LF；未知字段忽略。
- 生效判断：`publishedAt <= now < expiresAt` 且当前版本落在 `minVersion..maxVersion`（闭区间，缺省不限）；时间以本机时钟为准。

## 发布与撤下

1. 编辑根目录 `announcements.json`，确认 JSON 合法、`id` 唯一、时间使用带时区的 ISO 格式（推荐 UTC `Z`），并保持文件 <64 KB。
2. 提交并推送到 `master`。raw.githubusercontent.com 可能有少量缓存延迟。
3. 撤下公告：删除条目或设置 `expiresAt`。已缓存客户端在缓存到期前（最长约 6 小时）或用户手动刷新前可能继续显示旧内容；需要确定下线时间时请提前设置 `expiresAt`。
4. 修订已有公告请使用新 `id`（或配合刷新/到期），避免旧的已读记录把修订版当作已读。

## Host 行为与接口

- 拉取：异步 GET 静态 JSON；5 秒超时、64 KB 上限；6 小时内存 + 磁盘缓存（数据目录 `announcements-cache.json`）。拉取/解析失败静默保留缓存，返回 `stale=true` 与 `error`，不阻塞启动；并发刷新会合并。
- 已读：host 配置键 `app.announcementsSeen`（`%LOCALAPPDATA%\ExtraNCM\config.json`）；只接受合法 ID、去重、最多保留最近 200 个；由 UI 在关闭弹窗时上报。
- `GET /api/app/announcements`（需 host token；`?refresh=1` 强制刷新）：返回 `{ ok, result: { feedUrl, fetchedAt, cached, stale, error, announcements } }`；每条附 `active`、`inactiveReason`（`scheduled` / `expired` / `version` / `null`）与 `seen`。
- `POST /api/app/announcements/seen`（需 host token）：请求体 `{ "ids": ["..."] }`；非数组、超过 100 项、含非字符串或单项 >120 字符返回 400；经归一化后合并写入，返回合并后的已读 ID 数组。
- 只读边界：公告字段只作展示数据；不支持 HTML/图片/脚本、远程配置、命令执行、自动下载或更新；除拉取静态 feed 与本地记录已读外，不采集或上报用户信息。外链仍走既有 `/api/app/open-url` 在系统浏览器打开，host 只放行 HTTP(S)。

## 本地预览与测试

```powershell
# 隔离数据目录，避免触碰真实用户数据
$env:LOCALAPPDATA = "$env:TEMP\extrancm-ann-preview"
$env:EXTRANCM_ANNOUNCEMENTS_FILE = "$env:TEMP\feed.json"
node src/main.mjs --no-launch --keep-alive
# 然后执行 npm run manager，或手动打开 runtime/runtime.json 中的 /ui/?token=... 地址
node --test test/announcements.test.mjs
```

- `--announcements-file=<path>` / `EXTRANCM_ANNOUNCEMENTS_FILE`：读取本地 JSON，每次请求重新读取、不写磁盘缓存，适合预览/测试；读取失败时保留上一次内存内容并标 `stale`。
- `--announcements-url=<url>` / `EXTRANCM_ANNOUNCEMENTS_URL`：覆盖远端地址（仍经 host 受控网络代理，仅 HTTPS 公网目标）；默认地址见上。仓库参数解析遵循 `--name=value` 形式，空格分隔会被当作布尔开关。
- 发布前可在隔离 profile 中验证：有未读「重要」公告时直接弹该条详情、只有提醒/公告时右上角提示「有 N 条新公告」（查看公告/忽略）、标题栏「… → 收件箱」、「知道了」后重启不再自动弹，以及刷新失败缓存提示。

## 已知限制

- 无签名/验签：信任 GitHub `master` 与 TLS；能修改仓库的人即可发布公告。
- 单一公告源；无后台推送。管理器打开后除手动刷新不会主动检查（host 内存 + 磁盘缓存最长 6 小时，重启管理器同样会先读磁盘缓存）；页面打开期间或新发布的公告需在收件箱点「刷新公告」，或等缓存过期后才会自动出现。
- 自动提醒（「重要」弹窗或新公告提示）每次页面加载最多一次；提示自动消失不会记为已读，下次打开仍会提醒；关闭收件箱或点「忽略」会把当时所有有效未读公告标为已读（包括未打开详情的条目）；关闭详情只标记当前这一条，其余未读保留并转为提示。
- 清理配置/换机后，仍在有效期内的公告会再次自动弹出；已读上限 200，超出后最旧 ID 被淘汰。
- 不上报已读/展示统计；无富文本、图片、视频或自定义按钮。

相关实现：`src/host/announcements.mjs`、`src/main.mjs`、`src/host/server.mjs`、`ui/src/App.jsx`、`manager-host/ManagerHost.cs`、`test/announcements.test.mjs`。
