# 打开插件/数据目录

目标：管理器里的目录按钮始终能打开资源管理器，窗口在前台；重复点击不重建窗口。

## 最终调用链

```text
管理器 UI
  → POST /api/app/open-folder { kind }
  → host folderPath(kind)
  → scripts/open-folder.ps1 -Path <dir>
      ├─ Shell.Application.Windows() 按 Document.Folder.Self.Path 精确查找
      ├─ 已存在：ShowWindow + BringWindowToTop + SetForegroundWindow
      └─ 不存在：Shell.Application.Open → 等待 → 再查找并置前
  → 返回 { path, via, hwnd }
```

## 为什么比看起来麻烦

- Windows 资源管理器是单实例 shell，不适合直接反复 `explorer.exe <path>`；
- 从后台进程启动的窗口可能没有前台权限，需要 `AttachThreadInput` 辅助置前；
- 窗口标题并不可靠，不能靠 `plugins` 子串判断目录，必须用 Shell COM 的 `Document.Folder.Self.Path`；
- 重复调用 `Shell.Application.Open` 可能让已有窗口消失，所以必须先查后聚焦；
- 曾尝试过 WebView2 自定义协议与 helper 启动 Explorer，但在当前进程上下文里不可靠，已移除。

## 代码位置

- 管理器 UI：`ui/src/App.jsx` 的 `openFolder`；
- host 路由：`src/host/server.mjs` 的 `/api/app/open-folder`；
- host 实现：`src/main.mjs` 的 `folderPath` / `openFolder`；
- 关键脚本：`scripts/open-folder.ps1`；
- 兜底：helper 的 `app.openFolder`，最后 `explorer.exe` spawn。
