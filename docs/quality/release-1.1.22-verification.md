# 1.1.22 / adapter 0.2.0-alpha.1 发布后验收（2026-12-27）

- 从 GitHub Release 下载 1.1.22 的 ZIP / Setup / SHA256SUMS 到临时目录：
  - ZIP `a3492a0e1713a1948b659b0bd405a2cf86c6d5f20e1f342f9146f0dc6fbbf151`（61,169,789 B）
  - Setup `fe9f861d7a6a964d1e5f9ca9fc6d069dbb4c455f631ad415318b16b735266f33`（51,075,586 B）
  - 与根 `update.json` 的 sha256/size、Release `SHA256SUMS.txt` 完全一致；`update.json.version=1.1.22`。
- 解压便携 ZIP：`current.txt=1.1.22`、`app/1.1.22/package.json version=1.1.22`、`build/build-info.json` 的 commit `f8ce08efbc0488f9dbb8d4edb3c6fb579ca92144`（short `f8ce08e`）、builtAt `2026-12-27T14:26:52.531Z`。
- 用便携版自带 `app/1.1.22/node.exe src/main.mjs --no-launch --keep-alive` + 临时 LOCALAPPDATA 启动发布宿主并请求 `/api/app/info`：`runtimeVersion:'1.1.22'`、`buildCommit:'f8ce08efbc0488f9dbb8d4edb3c6fb579ca92144'`、`installMode:'portable'`、node v24.21.0。
- 下载 adapter `0.2.0-alpha.1` Release zip（120,557 B；sha256 `5e6ef3cc…`）并解压覆盖到 OO 插件目录（metadata → 0.2.0-alpha.1）；临时加入 `hello-v2-1.0.0.plugin` 并启动 OO：
  - `alpha-results.json`: 5 个 v1 loaded；`alpha-results-v2.json`: `hello-v2` loaded、runtimeErrors []；
  - `readOpenOrpheusOverview()`: loaded 5 v1 + hello-v2，hello-v2 row `apiVersion:2` / `loaded:true`。
  - 从发布 adapter 的 control 通道 uninstall hello-v2 并删除文件/reload → v2 results 清空、v1 loaded5 稳定；adapter 保持 0.2.0-alpha.1。
- 未执行：Setup 的覆盖安装/升级（只核对 SHA-256/size，未在真实安装环境运行 Setup）；1.1.21→1.1.22 VM 候选升级未重跑。
