using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Krypton.Toolkit;

namespace ExtraNCMManagerHost {
  internal static class Program {
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr l);
    private delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] private static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr h, StringBuilder sb, int n);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] private static extern uint GetDpiForSystem();
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr lprcUpdate, IntPtr hrgnUpdate, uint flags);
    [DllImport("dwmapi.dll")] private static extern int DwmFlush();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string className, string windowName);
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, ref COPYDATASTRUCT lParam);
    [StructLayout(LayoutKind.Sequential)] private struct COPYDATASTRUCT { public IntPtr dwData; public int cbData; public IntPtr lpData; }
    private const uint WM_COPYDATA = 0x004A;
    private const uint WM_SYSCOMMAND = 0x0112;
    private const int SC_KEYMENU = 0xF100;

    private const string Title = "ExtraNCM 管理器";
    // WebView2 默认文本菜单包含表情、导入密码、书写方向、更多工具等浏览器功能；
    // 只保留文本编辑快捷键对应的项目（按快捷键而不是本地化 Label 判断）。
    private static readonly string[] ContextMenuTextShortcuts = { "CTRL+Z", "CTRL+Y", "CTRL+X", "CTRL+C", "CTRL+V", "CTRL+SHIFT+V", "CTRL+SHIFT+Z", "CTRL+A" };

    private static string NormalizeContextMenuShortcut(string value) {
      if (string.IsNullOrEmpty(value)) return "";
      return value.Replace(" ", "").Replace("\t", "").ToUpperInvariant();
    }

    private static void CustomizeContextMenu(CoreWebView2ContextMenuRequestedEventArgs args) {
      try {
        if (args == null || args.MenuItems == null) return;
        // 统一按快捷键白名单筛掉浏览器功能。空白位置 / 普通页面的菜单没有白名单项，会被整张隐藏；
        // 输入框的文本编辑项（撤消 / 恢复 / 剪切 / 复制 / 粘贴 / 粘贴为纯文本 / 全选）保留。
        string[] allowed = ContextMenuTextShortcuts;
        var items = args.MenuItems;
        for (int i = items.Count - 1; i >= 0; i--) {
          if (items[i].Kind == CoreWebView2ContextMenuItemKind.Separator) continue;
          string shortcut = NormalizeContextMenuShortcut(items[i].ShortcutKeyDescription);
          if (Array.IndexOf(allowed, shortcut) < 0) items.RemoveAt(i);
        }
        for (int i = items.Count - 1; i >= 0; i--) {
          if (items[i].Kind != CoreWebView2ContextMenuItemKind.Separator) continue;
          if (i == 0 || i == items.Count - 1 || items[i - 1].Kind == CoreWebView2ContextMenuItemKind.Separator) items.RemoveAt(i);
        }
        if (items.Count == 0) args.Handled = true;
      } catch (Exception) { }
    }

    [STAThread]
    private static void Main(string[] args) {
      try { Environment.SetEnvironmentVariable("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "0xFF17181B"); } catch (Exception) { }
      string url = null;
      string data = null;
      for (int i = 0; i < args.Length; i++) {
        if (args[i] == "--url" && i + 1 < args.Length) url = args[++i];
        else if (args[i] == "--data" && i + 1 < args.Length) data = args[++i];
      }
      if (string.IsNullOrEmpty(url)) { MessageBox.Show("缺少 --url 参数"); return; }
      bool created;
      using (var mutex = new Mutex(true, "ExtraNCMManagerHost_v1", out created)) {
        if (!created) { SendUrlToExisting(url); FocusExisting(); return; }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        KryptonManager.UseThemeFormChromeBorderWidth = true;
        Application.Run(new ManagerForm(url, data));
      }
    }

    // 不使用 keybd_event 模拟 Alt：在已前台的无菜单 WinForms 窗口上注入孤立 Alt 会触发
    // WM_SYSCOMMAND/SC_KEYMENU 隐藏菜单循环（GUI_INMENUMODE），WebView2 输入全部失效直到点击/Esc。
    private static void ForceForeground(IntPtr h) {
      if (h == IntPtr.Zero) return;
      try {
        if (GetForegroundWindow() == h) return;
        if (IsIconic(h)) ShowWindow(h, 9);
        IntPtr fg = GetForegroundWindow();
        uint fgPid;
        uint fgThread = GetWindowThreadProcessId(fg, out fgPid);
        uint current = GetCurrentThreadId();
        bool attached = false;
        if (fgThread != 0 && fgThread != current) attached = AttachThreadInput(fgThread, current, true);
        try {
          BringWindowToTop(h);
          if (!SetForegroundWindow(h)) {
            SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
            SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
            BringWindowToTop(h);
            SetForegroundWindow(h);
          }
        } finally {
          if (attached) AttachThreadInput(fgThread, current, false);
        }
      } catch (Exception) {}
    }

    private static void SendUrlToExisting(string url) {
      try {
        IntPtr hwnd = FindWindow(null, Title);
        if (hwnd == IntPtr.Zero) return;
        byte[] bytes = Encoding.Unicode.GetBytes(url + "\0");
        IntPtr ptr = Marshal.AllocHGlobal(bytes.Length);
        try {
          Marshal.Copy(bytes, 0, ptr, bytes.Length);
          var data = new COPYDATASTRUCT { dwData = IntPtr.Zero, cbData = bytes.Length, lpData = ptr };
          SendMessage(hwnd, WM_COPYDATA, IntPtr.Zero, ref data);
        } finally { Marshal.FreeHGlobal(ptr); }
      } catch (Exception) {}
    }

    private static void FocusExisting() {
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h)) return true;
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        if (string.Equals(sb.ToString(), Title, StringComparison.Ordinal)) {
          ForceForeground(h);
          return false;
        }
        return true;
      }, IntPtr.Zero);
    }

    private static void FocusClientWindow(string target) {
      try {
        bool openOrpheus = !string.IsNullOrEmpty(target) && target.IndexOf("open-orpheus", StringComparison.OrdinalIgnoreCase) >= 0;
        string wantedProcess = openOrpheus ? "open-orpheus" : "cloudmusic";
        string wantedClass = openOrpheus ? "Chrome_WidgetWin_1" : "OrpheusBrowserHost";
        IntPtr hiddenFallback = IntPtr.Zero;
        EnumWindows(delegate(IntPtr h, IntPtr l) {
          try {
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            if (pid == 0) return true;
            var proc = Process.GetProcessById((int)pid);
            if (!string.Equals(proc.ProcessName, wantedProcess, StringComparison.OrdinalIgnoreCase)) return true;
            var cls = new StringBuilder(128);
            GetClassName(h, cls, 128);
            if (!string.Equals(cls.ToString(), wantedClass, StringComparison.Ordinal)) return true;
            var title = new StringBuilder(256);
            GetWindowText(h, title, 256);
            if (title.Length == 0) {
              if (hiddenFallback == IntPtr.Zero) hiddenFallback = h;
              return true;
            }
            // 托盘/最小化时主窗口可能不可见；ForceForeground 里会 ShowWindow。
            ForceForeground(h);
            hiddenFallback = IntPtr.Zero;
            return false;
          } catch (Exception) { }
          return true;
        }, IntPtr.Zero);
        if (hiddenFallback != IntPtr.Zero) ForceForeground(hiddenFallback);
      } catch (Exception) { }
    }

    private sealed class ManagerForm : KryptonForm {
      private readonly WebView2 webView;
      private readonly string url;
      private readonly string dataFolder;
      private Uri managerOrigin = null;
      private ulong blockedNavigationId = 0;
      private bool wasMinimized;
      private string pendingUrl = null;
      private string webview2Version = "";
      private string presenceUrl = null;
      private string presenceToken = null;
      private int presenceBusy = 0;
      private string snapshotUrl = null;
      private string snapshotToken = null;
      private int snapshotBusy = 0;
      private string snapshotLastText = null;
      private System.Windows.Forms.Timer snapshotTimer = null;
      private volatile bool snapshotSuspended = false;
      private int navRetries = 0;
      private System.Windows.Forms.Timer presenceTimer = null;
      private System.Windows.Forms.Timer reloadTimer = null;
      protected override void WndProc(ref Message m) {
        if (m.Msg == WM_COPYDATA) {
          try {
            var data = (COPYDATASTRUCT)Marshal.PtrToStructure(m.LParam, typeof(COPYDATASTRUCT));
            string next = Marshal.PtrToStringUni(data.lpData);
            if (!string.IsNullOrEmpty(next)) BeginInvoke(new Action(delegate { NavigateTo(next); }));
            m.Result = new IntPtr(1);
            return;
          } catch (Exception) { }
        }
        // 无原生菜单：禁止孤立 Alt/F10 进入 WinForms 隐藏菜单循环；任何 SC_KEYMENU 都直接吞掉。
        if (m.Msg == WM_SYSCOMMAND && ((m.WParam.ToInt64() & 0xFFF0) == SC_KEYMENU)) {
          m.Result = IntPtr.Zero;
          return;
        }
        base.WndProc(ref m);
      }

      private void ForceWebViewRepaint() {
        try {
          webView.Visible = true;
          webView.Bounds = ClientRectangle;
          webView.Focus();
          webView.Invalidate();
          RedrawWindow(webView.Handle, IntPtr.Zero, IntPtr.Zero, 0x0001 | 0x0004 | 0x0080 | 0x0100);
          Invalidate(true);
          Update();
          try { DwmFlush(); } catch (Exception) { }
        } catch (Exception) { }
      }

      private void ScheduleReload(int delayMs) {
        if (reloadTimer != null) return;
        reloadTimer = new System.Windows.Forms.Timer { Interval = delayMs };
        reloadTimer.Tick += delegate {
          try { reloadTimer.Stop(); reloadTimer.Dispose(); } catch (Exception) {}
          reloadTimer = null;
          try { webView.Reload(); } catch (Exception) {}
        };
        reloadTimer.Start();
      }

      private static bool SameOrigin(Uri a, Uri b) {
        if (a == null || b == null) return false;
        return string.Equals(a.Scheme, b.Scheme, StringComparison.OrdinalIgnoreCase)
          && string.Equals(a.Host, b.Host, StringComparison.OrdinalIgnoreCase)
          && a.Port == b.Port;
      }

      private static bool IsLoopbackHttpUri(Uri u) {
        return u != null && u.IsAbsoluteUri && u.IsLoopback
          && string.Equals(u.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase);
      }

      // 顶层导航只允许当前管理器 origin（WebView2 初始 about:blank 也放行）。
      private bool IsAllowedNavigation(string rawUri) {
        try {
          var u = new Uri(rawUri, UriKind.Absolute);
          if (string.Equals(u.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase) && SameOrigin(u, managerOrigin)) return true;
          return string.Equals(u.AbsoluteUri, "about:blank", StringComparison.OrdinalIgnoreCase);
        } catch (Exception) { return false; }
      }

      // 新窗口请求永不进入 WebView2；仅 http(s) 经 ShellExecute 交给默认浏览器（不走 cmd.exe）。
      private static void OpenExternalUrlSafely(string rawUri) {
        try {
          var u = new Uri(rawUri, UriKind.Absolute);
          if (u.Scheme != Uri.UriSchemeHttp && u.Scheme != Uri.UriSchemeHttps) return;
          if (string.IsNullOrEmpty(u.Host)) return;
          Process.Start(new ProcessStartInfo { FileName = u.AbsoluteUri, UseShellExecute = true });
        } catch (Exception) { }
      }

      private bool IsAllowedWebViewSource() {
        try {
          if (webView == null || webView.CoreWebView2 == null) return false;
          string current = webView.CoreWebView2.Source;
          if (string.IsNullOrEmpty(current)) return false;
          return SameOrigin(new Uri(current, UriKind.Absolute), managerOrigin);
        } catch (Exception) { return false; }
      }

      private void NavigateTo(string next) {
        if (string.IsNullOrEmpty(next)) return;
        Uri target;
        try { target = new Uri(next, UriKind.Absolute); } catch (Exception) { return; }
        // WM_COPYDATA 是主程序同机通道：只接受 loopback HTTP 的管理器 URL，并据此更新允许的 origin
        //（host 重启后端口可能变化）；外部 origin 一律拒绝。
        if (!IsLoopbackHttpUri(target)) return;
        managerOrigin = target;
        navRetries = 0;
        SetPresenceEndpoint(next);
        try {
          if (webView != null && webView.CoreWebView2 != null) webView.Source = new Uri(AppendWebView2Version(target.AbsoluteUri));
          else pendingUrl = next;
          ForceForeground(Handle);
        } catch (Exception) { }
      }

      private string AppendWebView2Version(string raw) {
        if (string.IsNullOrEmpty(webview2Version) || string.IsNullOrEmpty(raw)) return raw;
        try {
          var u = new Uri(raw, UriKind.Absolute);
          string query = u.Query.StartsWith("?") ? u.Query.Substring(1) : u.Query;
          var parts = new System.Collections.Generic.List<string>();
          foreach (string part in query.Split(new char[] { '&' }, StringSplitOptions.RemoveEmptyEntries)) {
            if (!part.StartsWith("wv2=", StringComparison.Ordinal)) parts.Add(part);
          }
          parts.Add("wv2=" + Uri.EscapeDataString(webview2Version));
          var builder = new UriBuilder(u);
          builder.Query = string.Join("&", parts.ToArray());
          return builder.Uri.AbsoluteUri;
        } catch (Exception) { return raw; }
      }

      private void SetPresenceEndpoint(string raw) {
        try {
          var uri = new Uri(raw);
          string query = uri.Query;
          if (query.StartsWith("?")) query = query.Substring(1);
          foreach (string part in query.Split(new char[] { '&' }, StringSplitOptions.RemoveEmptyEntries)) {
            string[] kv = part.Split(new char[] { '=' }, 2);
            if (kv.Length > 0 && kv[0] == "token") presenceToken = Uri.UnescapeDataString(kv.Length > 1 ? kv[1] : "");
          }
          presenceUrl = "http://127.0.0.1:" + uri.Port + "/api/manager/presence";
          snapshotUrl = "http://127.0.0.1:" + uri.Port + "/api/snapshot";
          snapshotToken = presenceToken;
        } catch (Exception) { }
      }

      private void SendPresence() {
        string endpoint = presenceUrl;
        string token = presenceToken;
        if (string.IsNullOrEmpty(endpoint) || string.IsNullOrEmpty(token)) return;
        if (Interlocked.CompareExchange(ref presenceBusy, 1, 0) != 0) return;
        Task.Run(delegate {
          try {
            var req = (HttpWebRequest)WebRequest.Create(endpoint);
            req.Method = "POST";
            req.ContentType = "application/json";
            req.Headers["x-extrancm-token"] = token;
            req.Timeout = 3000;
            req.ReadWriteTimeout = 3000;
            byte[] bytes = Encoding.UTF8.GetBytes("{}");
            req.ContentLength = bytes.Length;
            using (var stream = req.GetRequestStream()) stream.Write(bytes, 0, bytes.Length);
            using (var res = (HttpWebResponse)req.GetResponse()) { }
          } catch (Exception) { }
          finally { Interlocked.Exchange(ref presenceBusy, 0); }
        });
      }

      private void StartSnapshotPolling() {
        if (snapshotTimer != null) return;
        snapshotTimer = new System.Windows.Forms.Timer { Interval = 4000 };
        snapshotTimer.Tick += delegate { SendSnapshot(); };
        snapshotTimer.Start();
        SendSnapshot();
      }

      private void SetSnapshotSuspended(bool suspended) {
        snapshotSuspended = suspended;
        snapshotLastText = null;
        if (!suspended) SendSnapshot();
      }

      private void SendSnapshot() {
        if (snapshotSuspended) return;
        string endpoint = snapshotUrl;
        string token = snapshotToken;
        if (string.IsNullOrEmpty(endpoint) || string.IsNullOrEmpty(token)) return;
        if (Interlocked.CompareExchange(ref snapshotBusy, 1, 0) != 0) return;
        Task.Run(delegate {
          try {
            var req = (HttpWebRequest)WebRequest.Create(endpoint);
            req.Method = "GET";
            req.Headers["x-extrancm-token"] = token;
            req.Timeout = 3000;
            req.ReadWriteTimeout = 3000;
            req.Proxy = null;
            string text = null;
            using (var res = (HttpWebResponse)req.GetResponse())
            using (var reader = new System.IO.StreamReader(res.GetResponseStream(), Encoding.UTF8))
              text = reader.ReadToEnd();
            if (!string.IsNullOrEmpty(text)) {
              BeginInvoke(new Action(delegate {
                try {
                  if (snapshotSuspended) return;
                  if (text == snapshotLastText) return;
                  if (!IsAllowedWebViewSource()) return; // 只有当前管理器 origin 的文档才接收 snapshot
                  snapshotLastText = text;
                  if (webView.CoreWebView2 != null) webView.CoreWebView2.PostWebMessageAsString("snapshot:" + text);
                } catch (Exception) { }
              }));
            }
          } catch (Exception) { }
          finally { Interlocked.Exchange(ref snapshotBusy, 0); }
        });
      }

      public ManagerForm(string url, string dataFolder) {
        this.url = url;
        this.dataFolder = dataFolder;
        PaletteMode = PaletteMode.Microsoft365BlackDarkMode;
        UseThemeFormChromeBorderWidth = true;
        try {
          foreach (var st in new[] { StateActive, StateInactive }) {
            st.Header.Back.Color1 = Color.FromArgb(23, 24, 27);
            st.Header.Back.Color2 = Color.FromArgb(23, 24, 27);
            st.Header.Back.ColorStyle = PaletteColorStyle.Solid;
          }
        } catch (Exception) { }
        try { managerOrigin = new Uri(url); } catch (Exception) { managerOrigin = null; }
        SetPresenceEndpoint(url);
        presenceTimer = new System.Windows.Forms.Timer();
        presenceTimer.Interval = 5000;
        presenceTimer.Tick += delegate { SendPresence(); };
        presenceTimer.Start();
        SendPresence();
        FormClosed += delegate { try { presenceTimer.Stop(); } catch (Exception) { } try { if (snapshotTimer != null) snapshotTimer.Stop(); } catch (Exception) { } };
        Text = Title;
        try { this.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) {}
        float scale = 1f;
        try { uint dpi = GetDpiForSystem(); if (dpi > 0) scale = dpi / 96f; } catch (Exception) {}
        Rectangle wa = Screen.PrimaryScreen.WorkingArea;
        int minW = Math.Min((int)(1160 * scale), wa.Width - 40);
        int minH = Math.Min((int)(720 * scale), wa.Height - 80);
        Width = minW;
        Height = minH;
        MinimumSize = new Size(minW, minH);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(23, 24, 27);
        webView = new WebView2();
        webView.Dock = DockStyle.Fill;
        try { webView.DefaultBackgroundColor = Color.FromArgb(255, 23, 24, 27); } catch (Exception) { }
        webView.Visible = false;
        Controls.Add(webView);
        Resize += delegate {
          if (WindowState == FormWindowState.Minimized) { wasMinimized = true; return; }
          if (webView != null) {
            try { webView.Bounds = ClientRectangle; webView.Invalidate(); } catch (Exception) {}
          }
        };
        Activated += delegate {
          try {
            BeginInvoke(new Action(delegate {
              try {
                if (wasMinimized && WindowState != FormWindowState.Minimized) {
                  wasMinimized = false;
                  if (webView != null) {
                    webView.Visible = false;
                    webView.Visible = true;
                    webView.Bounds = ClientRectangle;
                    webView.Invalidate();
                  }
                }
              } catch (Exception) {}
            }));
          } catch (Exception) {}
        };
        Shown += async delegate {
          try {
            string folder = dataFolder;
            if (string.IsNullOrEmpty(folder)) folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ExtraNCM", "webview2");
            Directory.CreateDirectory(folder);
            var envOptions = new CoreWebView2EnvironmentOptions();
            envOptions.AdditionalBrowserArguments = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
            var env = await CoreWebView2Environment.CreateAsync(null, folder, envOptions);
            await webView.EnsureCoreWebView2Async(env);
            try { webview2Version = webView.CoreWebView2.Environment.BrowserVersionString; } catch (Exception) { }
            try {
              webView.CoreWebView2.ProcessFailed += delegate(object sender, CoreWebView2ProcessFailedEventArgs args) {
                ScheduleReload(800);
              };
            } catch (Exception) {}
            webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            // WebView2 原生右键菜单负责文本框的剪切 / 复制 / 粘贴 / 全选；关闭它会导致管理器所有输入框无法右键粘贴。
            webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            // 管理器是固定桌面 UI：关闭 Ctrl+滚轮 / 触控板双指 / 触屏 pinch 的页面缩放，避免误触后界面被放大。
            try { webView.CoreWebView2.Settings.IsZoomControlEnabled = false; } catch (Exception) { }
            try { webView.CoreWebView2.Settings.IsPinchZoomEnabled = false; } catch (Exception) { }
            try { webView.ZoomFactor = 1.0; } catch (Exception) { }
            try {
              webView.CoreWebView2.ContextMenuRequested += delegate(object sender, CoreWebView2ContextMenuRequestedEventArgs args) { CustomizeContextMenu(args); };
            } catch (Exception) { }
            try {
              webView.CoreWebView2.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs args) {
                try {
                  if (IsAllowedNavigation(args.Uri)) { blockedNavigationId = 0; return; }
                  blockedNavigationId = args.NavigationId;
                  args.Cancel = true; // 外部/未知顶层导航取消，避免 snapshot 等后续消息发给外部页面
                } catch (Exception) { try { args.Cancel = true; } catch (Exception) { } }
              };
              webView.CoreWebView2.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs args) {
                try {
                  args.Handled = true; // 取消 WebView2 新窗口；http(s) 才交给系统默认浏览器
                  OpenExternalUrlSafely(args.Uri);
                } catch (Exception) { }
              };
            } catch (Exception) { }
            webView.CoreWebView2.WebMessageReceived += delegate(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
              try {
                if (!string.IsNullOrEmpty(e.Source) && !IsAllowedNavigation(e.Source)) return;
                string text = e.TryGetWebMessageAsString();
                if (!string.IsNullOrEmpty(text) && text.StartsWith("hostmode:", StringComparison.Ordinal)) {
                  string hostMode = text.Substring("hostmode:".Length);
                  bool suspend = string.Equals(hostMode, "open-orpheus", StringComparison.OrdinalIgnoreCase);
                  BeginInvoke(new Action(delegate { SetSnapshotSuspended(suspend); }));
                  return;
                }
                if (!string.IsNullOrEmpty(text) && text.IndexOf("focus-client", StringComparison.Ordinal) >= 0) BeginInvoke(new Action(delegate { FocusClientWindow(text.IndexOf("open-orpheus", StringComparison.OrdinalIgnoreCase) >= 0 ? "open-orpheus" : "cloudmusic"); }));
              } catch (Exception) { }
            };
            webView.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs args) {
              if (!args.IsSuccess && blockedNavigationId != 0 && args.NavigationId == blockedNavigationId) {
                blockedNavigationId = 0;
                return; // 被取消的外部导航不触发 ScheduleReload，避免误重载管理器页面
              }
              if (args.IsSuccess) {
                navRetries = 0;
                webView.Visible = true;
                try { webView.Focus(); ActiveControl = webView; } catch (Exception) { }
                StartSnapshotPolling();
                foreach (int delay in new int[] { 100, 500, 1500 }) {
                  var repaintTimer = new System.Windows.Forms.Timer { Interval = delay };
                  repaintTimer.Tick += delegate { try { repaintTimer.Stop(); repaintTimer.Dispose(); } catch (Exception) {} ForceWebViewRepaint(); };
                  repaintTimer.Start();
                }
                return;
              }
              if (navRetries < 20) { navRetries += 1; ScheduleReload(1000); }
            };
            webView.Source = new Uri(AppendWebView2Version(pendingUrl != null ? pendingUrl : url));
            ForceForeground(Handle);

          } catch (Exception ex) {
            MessageBox.Show(this, "WebView2 初始化失败：\n" + ex.Message + "\n\n数据目录: " + dataFolder + "\n请安装 Microsoft Edge WebView2 Runtime。", Title);
            Close();
          }
        };
      }
    }
  }
}
