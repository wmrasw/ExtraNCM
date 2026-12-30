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
    [DllImport("user32.dll")] private static extern IntPtr SetCapture(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern uint GetDpiForSystem();
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr lprcUpdate, IntPtr hrgnUpdate, uint flags);
    [DllImport("dwmapi.dll")] private static extern int DwmFlush();
    [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS margins);
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hWnd, int attr, ref int value, int size);
    [StructLayout(LayoutKind.Sequential)] private struct MARGINS { public int cxLeftWidth, cxRightWidth, cyTopHeight, cyBottomHeight; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string className, string windowName);
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, ref COPYDATASTRUCT lParam);
    [DllImport("user32.dll")] private static extern IntPtr GetSystemMenu(IntPtr hWnd, bool bRevert);
    [DllImport("user32.dll")] private static extern int TrackPopupMenuEx(IntPtr hMenu, uint uFlags, int x, int y, IntPtr hwnd, IntPtr lptpm);
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern uint EnableMenuItem(IntPtr hMenu, uint uIDEnableItem, uint uEnable);
    [DllImport("user32.dll")] private static extern bool SetMenuDefaultItem(IntPtr hMenu, uint uItem, uint fByPosition);
    [StructLayout(LayoutKind.Sequential)] private struct COPYDATASTRUCT { public IntPtr dwData; public int cbData; public IntPtr lpData; }
    private const uint WM_COPYDATA = 0x004A;
    private const uint WM_SYSCOMMAND = 0x0112;
    private const int SC_KEYMENU = 0xF100;
    private const uint WM_NCHITTEST = 0x0084;
    private const uint WM_NCLBUTTONDOWN = 0x00A1;
    private const uint WM_NCLBUTTONDBLCLK = 0x00A3;
    private const uint WM_MOUSEMOVE = 0x0200;
    private const uint WM_LBUTTONDOWN = 0x0201;
    private const uint WM_LBUTTONUP = 0x0202;
    private const uint WM_CAPTURECHANGED = 0x0215;
    private const int HTCAPTION = 2;
    private const int HTSYSMENU = 3;
    private const int HTMAXBUTTON = 9;
    private const int HTLEFT = 10;
    private const int HTRIGHT = 11;
    private const int HTTOP = 12;
    private const int HTTOPLEFT = 13;
    private const int HTTOPRIGHT = 14;
    private const int HTBOTTOM = 15;
    private const int HTBOTTOMLEFT = 16;
    private const int HTBOTTOMRIGHT = 17;
    private const uint WM_ACTIVATE = 0x0006;
    private const uint WM_SIZE = 0x0005;
    private const uint WM_NCCALCSIZE = 0x0083;
    private const uint WM_DWMCOMPOSITIONCHANGED = 0x031E;
    private const uint WM_CONTEXTMENU = 0x007B;
    private const uint WM_NCMOUSEMOVE = 0x00A0;
    private const uint WM_NCMOUSELEAVE = 0x02A2;
    private const uint WM_MOUSELEAVE = 0x02A3;
    private const uint WM_NCRBUTTONUP = 0x00A5;
    private const uint WM_RBUTTONUP = 0x0205;
    private const uint TPM_RETURNCMD = 0x0100;
    private const uint TPM_RIGHTBUTTON = 0x0002;
    private const uint MF_GRAYED = 0x0001;
    private const uint MF_ENABLED = 0x0000;
    private const uint MF_BYCOMMAND = 0x0000;
    private const uint SC_RESTORE = 0xF120;
    private const uint SC_MOVE = 0xF010;
    private const uint SC_SIZE = 0xF000;
    private const uint SC_MINIMIZE = 0xF020;
    private const uint SC_MAXIMIZE = 0xF030;
    private const uint SC_CLOSE = 0xF060;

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

    // 标题栏子窗口只负责绘制与最小化/关闭按钮；在标题栏空白/标题/最大化/边缘区域返回
    // HTTRANSPARENT，让命中测试落到顶层 ManagerForm 的 WM_NCHITTEST，交还原生行为。
    // AntdUI PageHeader 自带 SVG 的三大按钮比例与系统标题栏不一致（最大化偏宽、关闭偏小），
    // 且没有单独替换图标的接口；这里保留它的命中/点击/Tooltip/悬停状态，仅重绘按钮区域，
    // 使用 Windows 标准比例的图标，并让激活态图标与标题同为 ForeColor。
    private sealed class ManagerPageHeader : AntdUI.PageHeader {
      public Func<Point, int> HitTest;
      public bool SuppressMouseLeave;
      public Action MenuClick;
      private const int BtnNone = 0, BtnMin = 1, BtnMax = 2, BtnClose = 3, BtnMenu = 4;
      private static readonly Color HoverBack = Color.FromArgb(54, 55, 60); // 12% 白叠加 #1B1C21
      private static readonly Color CloseHoverBack = Color.FromArgb(220, 68, 70);
      private static readonly Color ClosePressedBack = Color.FromArgb(173, 57, 58);
      private static readonly Color InactiveGlyph = Color.FromArgb(175, 176, 178);
      private int hoverButton;
      private int pressButton;

      protected override void WndProc(ref Message m) {
        if (m.Msg == WM_MOUSELEAVE && SuppressMouseLeave) { m.Result = IntPtr.Zero; return; }
        if (m.Msg == WM_NCHITTEST && HitTest != null) {
          try {
            long lp = m.LParam.ToInt64();
            Point screen = new Point(unchecked((short)(lp & 0xFFFF)), unchecked((short)((lp >> 16) & 0xFFFF)));
            if (HitTest(screen) != 0) { m.Result = new IntPtr(-1); return; }
          } catch (Exception) { }
        }
        base.WndProc(ref m);
      }

      private int ButtonAt(Point p) {
        if (!ShowButton || Height <= 0 || Width <= 0) return BtnNone;
        if (p.Y < 0 || p.Y >= Height || p.X < 0 || p.X >= Width) return BtnNone;
        int btn = Height, fromRight = Width - p.X;
        if (fromRight <= btn) return BtnClose;
        if (fromRight <= btn * 2) return BtnMax;
        if (fromRight <= btn * 3) return BtnMin;
        if (fromRight <= btn * 4) return BtnMenu;
        return BtnNone;
      }

      protected override void OnMouseMove(MouseEventArgs e) {
        base.OnMouseMove(e);
        int next = ButtonAt(e.Location);
        if (next != hoverButton) {
          hoverButton = next;
          if (!IsDisposed) Invalidate();
        }
      }

      protected override void OnMouseLeave(EventArgs e) {
        base.OnMouseLeave(e);
        if (hoverButton != BtnNone || pressButton != BtnNone) {
          hoverButton = BtnNone;
          pressButton = BtnNone;
          if (!IsDisposed) Invalidate();
        }
      }

      protected override void OnMouseDown(MouseEventArgs e) {
        if (e.Button == MouseButtons.Left) {
          int next = ButtonAt(e.Location);
          if (next == BtnMenu) {
            // 更多菜单按钮由自己接管，不能让 PageHeader 当作标题栏拖动或双击最大化。
            pressButton = BtnMenu;
            hoverButton = BtnMenu;
            if (!IsDisposed) Invalidate();
            return;
          }
          if (next != pressButton) {
            pressButton = next;
            if (!IsDisposed) Invalidate();
          }
        }
        base.OnMouseDown(e);
      }

      protected override void OnMouseUp(MouseEventArgs e) {
        if (pressButton == BtnMenu) {
          pressButton = BtnNone;
          bool openMenu = ButtonAt(e.Location) == BtnMenu;
          if (!IsDisposed) Invalidate();
          if (openMenu && MenuClick != null) {
            // 延后到鼠标抬起消息处理完之后再弹出菜单，避免菜单刚显示就被本次点击/捕获关闭。
            try { BeginInvoke(new Action(delegate { try { MenuClick(); } catch (Exception) { } })); } catch (Exception) { }
          }
          return;
        }
        if (pressButton != BtnNone) {
          pressButton = BtnNone;
          if (!IsDisposed) Invalidate();
        }
        base.OnMouseUp(e);
      }

      protected override void OnDraw(AntdUI.DrawEventArgs e) {
        base.OnDraw(e);
        if (!ShowButton || Width <= 0 || Height <= 0) return;
        try { PaintCaptionButtons(e.Canvas); } catch (Exception) { }
      }

      private static void DrawOutline(AntdUI.Canvas g, Color color, int x, int y, int size, int stroke) {
        g.Fill(color, new Rectangle(x, y, size, stroke));
        g.Fill(color, new Rectangle(x, y + size - stroke, size, stroke));
        g.Fill(color, new Rectangle(x, y, stroke, size));
        g.Fill(color, new Rectangle(x + size - stroke, y, stroke, size));
      }

      private void PaintCaptionButtons(AntdUI.Canvas g) {
        int btn = Height;
        float u = btn / 48F;
        // 按钮图标按 Windows 标准比例绘制：最小化为等宽横线，最大化/关闭同宽同高；
        // 150% 下为 16px（此前 AntdUI 自带图标为 20×16 / 14×15，显得偏宽且不一致）。
        int icon = Math.Max(3, (int)Math.Round(10.5 * (double)u, MidpointRounding.AwayFromZero));
        int stroke = Math.Max(1, (int)Math.Round((double)u, MidpointRounding.AwayFromZero));
        Form form = FindForm();
        bool active = false, isMax = false;
        if (form != null) {
          try { active = Form.ActiveForm == form; } catch (Exception) { }
          isMax = form.WindowState == FormWindowState.Maximized;
        }
        Color glyph = active ? ForeColor : InactiveGlyph;
        Color back = BackColor;
        Rectangle rMenu = new Rectangle(Width - btn * 4, 0, btn, btn);
        Rectangle rMin = new Rectangle(Width - btn * 3, 0, btn, btn);
        Rectangle rMax = new Rectangle(Width - btn * 2, 0, btn, btn);
        Rectangle rClose = new Rectangle(Width - btn, 0, btn, btn);
        bool minHot = hoverButton == BtnMin;
        bool maxHot = hoverButton == BtnMax;
        bool closeHot = hoverButton == BtnClose;
        bool menuHot = hoverButton == BtnMenu;
        bool closePress = closeHot && pressButton == BtnClose;
        Color menuBack = menuHot || pressButton == BtnMenu ? HoverBack : back;
        Color minBack = minHot ? HoverBack : back;
        Color maxBack = maxHot ? HoverBack : back;
        Color closeBack = closePress ? ClosePressedBack : (closeHot ? CloseHoverBack : back);
        g.Fill(menuBack, rMenu);
        g.Fill(minBack, rMin);
        g.Fill(maxBack, rMax);
        g.Fill(closeBack, rClose);
        int ix = (btn - icon) / 2;
        int iy = (btn - icon) / 2;
        // 更多菜单（…）
        int dot = Math.Max(2, (int)Math.Round(2.0 * (double)u, MidpointRounding.AwayFromZero));
        int dotGap = Math.Max(2, (int)Math.Round(2.5 * (double)u, MidpointRounding.AwayFromZero));
        int dotsW = dot * 3 + dotGap * 2;
        int dx = rMenu.X + (btn - dotsW) / 2;
        int dy = (btn - dot) / 2;
        g.FillEllipse(glyph, new Rectangle(dx, dy, dot, dot));
        g.FillEllipse(glyph, new Rectangle(dx + dot + dotGap, dy, dot, dot));
        g.FillEllipse(glyph, new Rectangle(dx + (dot + dotGap) * 2, dy, dot, dot));
        // 最小化
        g.Fill(glyph, new Rectangle(rMin.X + ix, (btn - stroke) / 2, icon, stroke));
        // 最大化 / 还原
        int mx = rMax.X + ix, my = iy;
        if (isMax) {
          int off = Math.Max(1, (int)Math.Round(2.5 * (double)u, MidpointRounding.AwayFromZero));
          int box = icon - off;
          if (box > stroke * 2 + 1) {
            DrawOutline(g, glyph, mx + off, my, box, stroke);
            g.Fill(maxBack, new Rectangle(mx + stroke, my + off + stroke, box - stroke * 2, box - stroke * 2));
            DrawOutline(g, glyph, mx, my + off, box, stroke);
          } else DrawOutline(g, glyph, mx, my, icon, stroke);
        } else DrawOutline(g, glyph, mx, my, icon, stroke);
        // 关闭
        Color closeGlyph = closePress || closeHot ? Color.White : glyph;
        int cx = rClose.X + ix, cy = iy;
        float pad = stroke * 0.5F;
        g.DrawLine(closeGlyph, stroke, cx + pad, cy + pad, cx + icon - pad, cy + icon - pad);
        g.DrawLine(closeGlyph, stroke, cx + icon - pad, cy + pad, cx + pad, cy + icon - pad);
      }
    }

    private sealed class ManagerForm : AntdUI.Window {
      private ManagerPageHeader pageHeader;
      private Form titleMenuForm;
      private int titleMenuClosedTick;
      private bool titleMenuClosedOnButton;
      private bool closingTitleMenuProgrammatically;
      private float uiScale = 1F;
      private readonly WebView2 webView;
      private readonly string url;
      private readonly string dataFolder;
      private Uri managerOrigin = null;
      private ulong blockedNavigationId = 0;
      private bool wasMinimized;
      private bool maximizePressed;
      private bool maxHover;
      private System.Windows.Forms.Timer maxHoverTimer;
      private bool systemMenuOpen;
      private int systemMenuClosedTick;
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
        // 禁止孤立 Alt/F10 进入 WinForms 隐藏菜单循环；Alt+Space 弹原生系统菜单。
        if (m.Msg == WM_SYSCOMMAND && ((m.WParam.ToInt64() & 0xFFF0) == SC_KEYMENU)) {
          if (m.LParam.ToInt64() == 0x20) {
            try { ShowSystemMenu(PointToScreen(new Point(0, pageHeader == null ? 0 : pageHeader.Height))); } catch (Exception) { }
          }
          m.Result = IntPtr.Zero;
          return;
        }
        if (m.Msg == WM_NCRBUTTONUP) {
          try {
            Point pt = ScreenPointFromLParam(m.LParam);
            if (IsInTitleBar(pt)) { ShowSystemMenu(pt); m.Result = IntPtr.Zero; return; }
          } catch (Exception) { }
        }
        if (m.Msg == WM_CONTEXTMENU) {
          try {
            long lp = m.LParam.ToInt64();
            if (lp != -1) {
              Point pt = new Point(unchecked((short)(lp & 0xFFFF)), unchecked((short)((lp >> 16) & 0xFFFF)));
              if (IsInTitleBar(pt)) { ShowSystemMenu(pt); m.Result = IntPtr.Zero; return; }
            }
          } catch (Exception) { }
        }
        if (m.Msg == WM_RBUTTONUP) {
          try {
            Point pt = Cursor.Position;
            if (IsInTitleBar(pt)) { ShowSystemMenu(pt); m.Result = IntPtr.Zero; return; }
          } catch (Exception) { }
        }
        if (m.Msg == WM_NCMOUSEMOVE) {
          if (m.WParam.ToInt64() == HTMAXBUTTON) SetMaxHover(); else ClearMaxHover();
        } else if (m.Msg == WM_NCMOUSELEAVE) {
          ClearMaxHover();
        }
        if (m.Msg == WM_NCHITTEST) {
          try {
            int hit = TitleBarHitTest(ScreenPointFromLParam(m.LParam));
            if (hit != 0) { m.Result = (IntPtr)hit; return; }
          } catch (Exception) { }
        }
        // 最大化按钮命中 HTMAXBUTTON 以启用 Win11 Snap Layouts；点击在顶层自行接管，
        // 避免 DefWindowProc 进入原生 caption 按钮捕获循环。
        if ((m.Msg == WM_NCLBUTTONDOWN || m.Msg == WM_NCLBUTTONDBLCLK) && m.WParam.ToInt64() == HTMAXBUTTON) {
          maximizePressed = true;
          SetCapture(Handle);
          return;
        }
        if (maximizePressed) {
          if (m.Msg == WM_LBUTTONUP) {
            maximizePressed = false;
            ReleaseCapture();
            if (IsInMaximizeButton(Cursor.Position)) MaxRestore();
            return;
          }
          if (m.Msg == WM_MOUSEMOVE || m.Msg == WM_LBUTTONDOWN) return;
          if (m.Msg == WM_CAPTURECHANGED) maximizePressed = false;
        }
        base.WndProc(ref m);
        if (m.Msg == WM_ACTIVATE || m.Msg == WM_NCCALCSIZE || m.Msg == WM_SIZE || m.Msg == WM_DWMCOMPOSITIONCHANGED) ResetDwmFrame();
      }

      // AntdUI.Window 用 DwmExtendFrameIntoClientArea(1px) 扩展 DWM 边框；该设置会让 Win11
      // Snap Layouts 的悬停弹层不出现。这里把边距复位为 0（DWM 圆角/阴影仍保留），
      // 并在 AntdUI 可能重设边距的消息之后重复复位。
      public override void RefreshDWM() { ResetDwmFrame(); }

      private void ResetDwmFrame() {
        try {
          if (Handle == IntPtr.Zero) return;
          var margins = new MARGINS();
          DwmExtendFrameIntoClientArea(Handle, ref margins);
          // 显式要求 Win11 圆角：DWM 边距复位后默认 corner preference 会变成直角。
          int corner = 2; // DWMWCP_ROUND
          DwmSetWindowAttribute(Handle, 33, ref corner, 4);
        } catch (Exception) { }
      }

      private static Point ScreenPointFromLParam(IntPtr lParam) {
        long lp = lParam.ToInt64();
        return new Point(unchecked((short)(lp & 0xFFFF)), unchecked((short)((lp >> 16) & 0xFFFF)));
      }

      private bool IsInTitleBar(Point screenPoint) {
        if (pageHeader == null || !pageHeader.IsHandleCreated) return false;
        int titleH = pageHeader.Height;
        if (titleH <= 0) return false;
        Point p = PointToClient(screenPoint);
        return p.Y >= 0 && p.Y < titleH && p.X >= 0 && p.X < ClientSize.Width;
      }

      // 最大化按钮由 OS 以 HTMAXBUTTON 命中（为了 Snap Layouts），PageHeader 收不到真实鼠标事件；
      // 这里把非客户区 hover 转发给它，保留按钮高亮动画，并在离开按钮后清除。
      private void SetMaxHover() {
        try {
          if (pageHeader == null || !pageHeader.IsHandleCreated) return;
          if (!maxHover) {
            maxHover = true;
            pageHeader.SuppressMouseLeave = true;
            if (maxHoverTimer == null) {
              maxHoverTimer = new System.Windows.Forms.Timer();
              maxHoverTimer.Interval = 100;
              maxHoverTimer.Tick += delegate { if (maxHover && !IsInMaximizeButton(Cursor.Position)) ClearMaxHover(); };
            }
            maxHoverTimer.Start();
          }
          Point local = pageHeader.PointToClient(Cursor.Position);
          PostMessage(pageHeader.Handle, WM_MOUSEMOVE, IntPtr.Zero, (IntPtr)((local.Y << 16) | (local.X & 0xFFFF)));
        } catch (Exception) { }
      }

      private void ClearMaxHover() {
        if (!maxHover) return;
        maxHover = false;
        try { if (maxHoverTimer != null) maxHoverTimer.Stop(); } catch (Exception) { }
        try {
          if (pageHeader == null || !pageHeader.IsHandleCreated) return;
          pageHeader.SuppressMouseLeave = false;
          Point local = pageHeader.PointToClient(Cursor.Position);
          if (local.X < 0 || local.Y < 0 || local.X >= pageHeader.Width || local.Y >= pageHeader.Height) local = new Point(-1, -1);
          PostMessage(pageHeader.Handle, WM_MOUSEMOVE, IntPtr.Zero, (IntPtr)((local.Y << 16) | (local.X & 0xFFFF)));
        } catch (Exception) { }
      }

      // 自定义标题栏下 WinForms 不会自动弹系统菜单；这里用系统菜单本身（含本地化文案、
      // Alt+F4、默认项与各命令），按当前窗口状态刷新可用项后原生弹出。
      private void ShowSystemMenu(Point screenPoint) {
        if (systemMenuOpen) return;
        int closedAgo = unchecked(Environment.TickCount - systemMenuClosedTick);
        if (systemMenuClosedTick != 0 && closedAgo >= 0 && closedAgo < 300) return;
        systemMenuOpen = true;
        try {
          IntPtr menu = GetSystemMenu(Handle, false);
          if (menu == IntPtr.Zero) return;
          bool maximized = WindowState == FormWindowState.Maximized;
          bool minimized = WindowState == FormWindowState.Minimized;
          bool normal = !maximized && !minimized;
          EnableMenuItem(menu, SC_RESTORE, MF_BYCOMMAND | ((maximized || minimized) ? MF_ENABLED : MF_GRAYED));
          EnableMenuItem(menu, SC_MOVE, MF_BYCOMMAND | (normal ? MF_ENABLED : MF_GRAYED));
          EnableMenuItem(menu, SC_SIZE, MF_BYCOMMAND | (normal ? MF_ENABLED : MF_GRAYED));
          EnableMenuItem(menu, SC_MINIMIZE, MF_BYCOMMAND | MF_ENABLED);
          EnableMenuItem(menu, SC_MAXIMIZE, MF_BYCOMMAND | (maximized ? MF_GRAYED : MF_ENABLED));
          EnableMenuItem(menu, SC_CLOSE, MF_BYCOMMAND | MF_ENABLED);
          SetMenuDefaultItem(menu, SC_CLOSE, 0);
          int cmd = TrackPopupMenuEx(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON, screenPoint.X, screenPoint.Y, Handle, IntPtr.Zero);
          if (cmd != 0) PostMessage(Handle, WM_SYSCOMMAND, (IntPtr)cmd, IntPtr.Zero);
        } catch (Exception) { } finally {
          systemMenuOpen = false;
          systemMenuClosedTick = Environment.TickCount;
        }
      }

      private static string GetManagerVersion() {
        try {
          var asm = System.Reflection.Assembly.GetExecutingAssembly();
          var attr = (System.Reflection.AssemblyInformationalVersionAttribute)System.Attribute.GetCustomAttribute(asm, typeof(System.Reflection.AssemblyInformationalVersionAttribute));
          if (attr != null && !string.IsNullOrEmpty(attr.InformationalVersion)) return attr.InformationalVersion;
          var v = asm.GetName().Version;
          if (v != null) return v.Major + "." + v.Minor + "." + v.Build;
        } catch (Exception) { }
        return "";
      }

      private static string GetBuildCommit() {
        try {
          string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "build-info.json");
          if (!File.Exists(file)) return "";
          string text = File.ReadAllText(file);
          var m = System.Text.RegularExpressions.Regex.Match(text, "\"shortCommit\"\\s*:\\s*\"([^\"]+)\"");
          if (m.Success) return m.Groups[1].Value;
          m = System.Text.RegularExpressions.Regex.Match(text, "\"commit\"\\s*:\\s*\"([0-9a-fA-F]+)\"");
          if (m.Success) return m.Groups[1].Value.Length > 7 ? m.Groups[1].Value.Substring(0, 7) : m.Groups[1].Value;
        } catch (Exception) { }
        return "";
      }

      private static Image LoadAppImage() {
        try {
          using (var stream = typeof(ManagerForm).Assembly.GetManifestResourceStream("ExtraNCM.AppIcon.png")) {
            if (stream != null) { using (var image = Image.FromStream(stream)) return new Bitmap(image); }
          }
        } catch (Exception) { }
        return null;
      }

      private void ShowAboutDialog() {
        string version = GetManagerVersion();
        string commit = GetBuildCommit();
        string versionLine = "版本 " + (string.IsNullOrEmpty(version) ? "未知" : version) + (string.IsNullOrEmpty(commit) ? "" : "（构建 " + commit + "）");
        string description = "面向网易云音乐 3.1.x 的插件框架与管理器";
        string copyright = "Copyright © 2026 wmrasw · Apache-2.0";
        float scale = uiScale;
        Func<int, int> S = delegate(int v) { return (int)Math.Round(v * scale); };
        using (var form = new Form()) {
          form.Text = "关于 ExtraNCM 管理器";
          form.ClientSize = new Size(S(460), S(220));
          form.StartPosition = FormStartPosition.CenterParent;
          form.FormBorderStyle = FormBorderStyle.FixedDialog;
          form.MinimizeBox = false;
          form.MaximizeBox = false;
          form.ShowInTaskbar = false;
          form.BackColor = Color.FromArgb(23, 24, 27); // 与 WebView2 页面正文 #17181B 一致，配系统深色标题栏
          form.ForeColor = Color.FromArgb(238, 239, 242);
          form.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
          try { form.Icon = this.Icon; } catch (Exception) { }
          form.HandleCreated += delegate {
            try {
              int dark = 1;
              DwmSetWindowAttribute(form.Handle, 20, ref dark, 4); // DWMWA_USE_IMMERSIVE_DARK_MODE
              DwmSetWindowAttribute(form.Handle, 19, ref dark, 4); // 旧版 Win10 属性号
            } catch (Exception) { }
          };
          Image appImage = LoadAppImage();
          if (appImage == null) { try { if (this.Icon != null) appImage = this.Icon.ToBitmap(); } catch (Exception) { } }
          try {
            var icon = new PictureBox { Location = new Point(S(24), S(24)), Size = new Size(S(40), S(40)), SizeMode = PictureBoxSizeMode.Zoom, BackColor = Color.Transparent, Image = appImage };
            var title = new Label { AutoSize = true, Text = "ExtraNCM 管理器", Location = new Point(S(80), S(22)), ForeColor = Color.FromArgb(238, 239, 242), BackColor = Color.Transparent, Font = new Font(form.Font.FontFamily, 12.5F, FontStyle.Regular, GraphicsUnit.Point) };
            var ver = new Label { AutoSize = true, Text = versionLine, Location = new Point(S(81), S(51)), ForeColor = Color.FromArgb(169, 171, 178), BackColor = Color.Transparent };
            var desc = new Label { AutoSize = true, Text = description, Location = new Point(S(24), S(98)), ForeColor = Color.FromArgb(213, 215, 220), BackColor = Color.Transparent };
            var copy = new Label { AutoSize = true, Text = copyright, Location = new Point(S(24), S(126)), ForeColor = Color.FromArgb(138, 141, 148), BackColor = Color.Transparent };
            var ok = new AntdUI.Button { Text = "确定", DialogResult = DialogResult.OK, Type = AntdUI.TTypeMini.Primary, ColorScheme = AntdUI.TAMode.Dark, Radius = 6, Size = new Size(S(88), S(32)) };
            ok.Location = new Point(form.ClientSize.Width - S(24) - ok.Width, S(170));
            form.Controls.AddRange(new Control[] { icon, title, ver, desc, copy, ok });
            form.AcceptButton = ok;
            form.CancelButton = ok;
            form.ShowDialog(this);
          } finally { if (appImage != null) appImage.Dispose(); }
        }
      }

      private bool IsCursorOnTitleMenuButton() {
        try {
          if (pageHeader == null) return false;
          int btn = pageHeader.Height;
          Rectangle rect = RectangleToScreen(new Rectangle(ClientSize.Width - btn * 4, 0, btn, btn));
          return rect.Contains(Cursor.Position);
        } catch (Exception) { return false; }
      }

      private void ShowTitleMenu() {
        try {
          // 菜单已打开时再点「…」= 收起，而不是关闭后立刻又弹出。
          if (titleMenuForm != null && !titleMenuForm.IsDisposed) {
            closingTitleMenuProgrammatically = true;
            try { titleMenuForm.Close(); } catch (Exception) { closingTitleMenuProgrammatically = false; }
            titleMenuClosedOnButton = false;
            return;
          }
          // AntdUI 菜单在点击外部时可能先把菜单关掉，再让本次鼠标抬起走到这里；
          // 若刚才是在「…」按钮上按下的关闭，则把这次点击当作收起，不再重开。
          if (titleMenuClosedOnButton) {
            titleMenuClosedOnButton = false;
            int elapsed = unchecked(Environment.TickCount - titleMenuClosedTick);
            if (elapsed >= 0 && elapsed < 600) return;
          }
          int btn = pageHeader == null ? 48 : pageHeader.Height;
          // 深色菜单提亮：底色高于标题栏/页面，悬停再提亮一档，避免弹出层比背景更暗。
          AntdUI.Style.Set(AntdUI.Colour.BgElevated, Color.FromArgb(42, 43, 48), "ContextMenuStrip");
          AntdUI.Style.Set(AntdUI.Colour.PrimaryBg, Color.FromArgb(58, 61, 70), "ContextMenuStrip");
          AntdUI.Style.Set(AntdUI.Colour.BorderColor, Color.FromArgb(59, 61, 69), "ContextMenuStrip");
          // 使用 AntdUI 自带的深色圆角菜单（带图标、悬停和阴影）；BL 让右边缘对齐「…」按钮右边缘。
          const string refreshSvg = "<svg viewBox=\"0 0 24 24\"><path d=\"M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z\"/></svg>";
          const string aboutSvg = "<svg viewBox=\"0 0 24 24\"><path d=\"M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z\"/></svg>";
          const string noticeSvg = "<svg viewBox=\"0 0 24 24\"><path d=\"M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5a6 6 0 0 0-5-5.91V4a1 1 0 1 0-2 0v1.09A6 6 0 0 0 6 11v5l-2 2v1h16v-1l-2-2z\"/></svg>";
          var items = new AntdUI.IContextMenuStripItem[] {
            new AntdUI.ContextMenuStripItem("公告") { ID = "announcements", IconSvg = noticeSvg, Fore = Color.FromArgb(238, 239, 242) },
            new AntdUI.ContextMenuStripItem("重新加载页面") { ID = "reload", IconSvg = refreshSvg, Fore = Color.FromArgb(238, 239, 242) },
            new AntdUI.ContextMenuStripItem("关于 ExtraNCM 管理器") { ID = "about", IconSvg = aboutSvg, Fore = Color.FromArgb(238, 239, 242) }
          };
          var cfg = new AntdUI.ContextMenuStrip.Config(this, delegate(AntdUI.IContextMenuStrip item) {
            try {
              if (item.ID == "reload") {
                if (webView != null && webView.CoreWebView2 != null) { navRetries = 0; webView.CoreWebView2.Reload(); }
              } else if (item.ID == "announcements") {
                if (webView != null && webView.CoreWebView2 != null && IsAllowedWebViewSource()) webView.CoreWebView2.PostWebMessageAsString("open-announcements");
              } else if (item.ID == "about") {
                ShowAboutDialog();
              }
            } catch (Exception) { }
          }, items);
          cfg.ColorScheme = AntdUI.TAMode.Dark;
          cfg.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Regular, GraphicsUnit.Point);
          cfg.Radius = 8;
          cfg.Align = AntdUI.TAlign.BL;
          cfg.Location = PointToScreen(new Point(ClientSize.Width - btn * 3, btn));
          cfg.UFocus = true;
          cfg.OnClose = delegate {
            titleMenuForm = null;
            if (closingTitleMenuProgrammatically) {
              closingTitleMenuProgrammatically = false;
              titleMenuClosedOnButton = false;
              return;
            }
            titleMenuClosedTick = Environment.TickCount;
            titleMenuClosedOnButton = (Control.MouseButtons & MouseButtons.Left) != 0 && IsCursorOnTitleMenuButton();
          };
          titleMenuForm = AntdUI.ContextMenuStrip.open(cfg);
        } catch (Exception) { }
      }

      // 标题栏与窗口边缘统一在顶层做命中测试：
      // - 最大化按钮返回 HTMAXBUTTON，启用 Win11 Snap Layouts（点击由本类 WndProc 处理）；
      // - 最小化/关闭/更多菜单保持 HTCLIENT，继续由 PageHeader 处理 hover/点击；
      // - 标题栏其余区域返回 HTCAPTION，拖动、双击最大化、右键系统菜单全部交还原生；
      // - 四边/四角返回原生缩放命中码，配合 WebView2 四周保留的窄边框处理缩放。
      private int TitleBarHitTest(Point screenPoint) {
        if (pageHeader == null || !pageHeader.IsHandleCreated) return 0;
        int w = ClientSize.Width, h = ClientSize.Height, titleH = pageHeader.Height;
        if (w <= 0 || h <= 0 || titleH <= 0) return 0;
        Point p = PointToClient(screenPoint);
        // 标题栏高 48 DIP，与 PageHeader 默认 CloseSize（48 DIP）一致，因此按钮宽度即 titleH。
        int btn = titleH;
        if (p.Y >= 0 && p.Y < titleH) {
          if (p.X >= w - 2 * btn && p.X < w - btn) return HTMAXBUTTON;
          if (p.X >= w - 4 * btn) return 0;
        }
        // 标题栏左侧应用图标沿用 Windows 3.x 的系统菜单按钮语义：单击开系统菜单、双击关闭窗口。
        float u = titleH / 48F;
        int iconLeft = (int)Math.Round(8 * u);
        int iconRight = (int)Math.Round(44 * u);
        int iconTop = (int)Math.Round(8 * u);
        int iconBottom = (int)Math.Round(40 * u);
        if (p.X >= iconLeft && p.X < iconRight && p.Y >= iconTop && p.Y < iconBottom) return HTSYSMENU;
        if (WindowState != FormWindowState.Maximized) {
          int edge = WebViewPadding();
          bool left = p.X >= 0 && p.X < edge;
          bool right = p.X < w && p.X >= w - edge;
          bool top = p.Y >= 0 && p.Y < edge;
          bool bottom = p.Y < h && p.Y >= h - edge;
          if (left && top) return HTTOPLEFT;
          if (right && top) return HTTOPRIGHT;
          if (left && bottom) return HTBOTTOMLEFT;
          if (right && bottom) return HTBOTTOMRIGHT;
          if (left) return HTLEFT;
          if (right) return HTRIGHT;
          if (top) return HTTOP;
          if (bottom) return HTBOTTOM;
        }
        if (p.Y >= 0 && p.Y < titleH) return HTCAPTION;
        return 0;
      }

      private bool IsInMaximizeButton(Point screenPoint) {
        if (pageHeader == null || !pageHeader.IsHandleCreated) return false;
        int w = ClientSize.Width, titleH = pageHeader.Height;
        if (titleH <= 0) return false;
        Point p = PointToClient(screenPoint);
        return p.Y >= 0 && p.Y < titleH && p.X >= w - 2 * titleH && p.X < w - titleH;
      }

      // AntdUI.Window 最小化恢复后标题栏子窗口会被移到屏幕外，恢复可见时强制复位。
      private void RestorePageHeaderPosition() {
        try {
          if (pageHeader == null || !pageHeader.IsHandleCreated) return;
          pageHeader.Location = Point.Empty;
          if (pageHeader.Width != ClientSize.Width) pageHeader.Width = ClientSize.Width;
          SetWindowPos(pageHeader.Handle, IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0004 | 0x0010);
          pageHeader.Invalidate();
        } catch (Exception) { }
      }

      private Rectangle WebViewBounds() {
        int top = pageHeader == null ? 0 : pageHeader.Height;
        int pad = WebViewPadding();
        return new Rectangle(pad, top, Math.Max(0, ClientSize.Width - pad * 2), Math.Max(0, ClientSize.Height - top - pad));
      }

      // WebView2 四周留出的可命中边框（约 5 DIP；150% 下 8px），供顶层 WM_NCHITTEST 做原生缩放。
      private int WebViewPadding() {
        int titleH = pageHeader == null ? 0 : pageHeader.Height;
        if (titleH <= 0) return 4;
        return Math.Max(4, (int)Math.Round(5 * (titleH / 48.0)));
      }

      private void ForceWebViewRepaint() {
        try {
          webView.Visible = true;
          webView.Bounds = WebViewBounds();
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
        AutoHandDpi = false; // 已按 GetDpiForSystem 手动缩放，避免 AntdUI 再次放大窗口
        // 保留 AntdUI 自带的边缘命中（EnableHitTest 默认 true）；WebView2 四周留出窄边框后，
        // 它和顶层 WM_NCHITTEST 的缩放命中码配合完成原生拖边缩放。
        HandleCreated += delegate { ResetDwmFrame(); };
        Shown += delegate { ResetDwmFrame(); };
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
        uiScale = scale;
        Rectangle wa = Screen.PrimaryScreen.WorkingArea;
        int minW = Math.Min((int)(1160 * scale), wa.Width - 40);
        int minH = Math.Min((int)(720 * scale), wa.Height - 80);
        Width = minW;
        Height = minH;
        MinimumSize = new Size(minW, minH);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(27, 28, 33); // 对齐管理器页面页头/侧栏基色 #1B1C21
        try { Mode = AntdUI.TAMode.Dark; BorderColor = Color.FromArgb(45, 47, 53); } catch (Exception) { }
        webView = new WebView2();
        webView.Dock = DockStyle.None;
        try { webView.DefaultBackgroundColor = Color.FromArgb(255, 23, 24, 27); } catch (Exception) { }
        webView.Visible = false;
        Controls.Add(webView);
        pageHeader = new ManagerPageHeader();
        pageHeader.HitTest = TitleBarHitTest;
        pageHeader.MenuClick = ShowTitleMenu;
        pageHeader.Dock = DockStyle.Top;
        pageHeader.Height = (int)Math.Round(48 * scale);
        pageHeader.ShowButton = true;
        pageHeader.ShowIcon = true;
        pageHeader.EnableDoubleClickMaximize = true;
        pageHeader.DragMove = true;
        pageHeader.ColorScheme = AntdUI.TAMode.Dark;
        pageHeader.BackColor = Color.FromArgb(27, 28, 33); // 与页面页头 #1B1C21 一致，避免标题栏衔接色差
        pageHeader.ForeColor = Color.White; // 激活态标题与按钮图标统一为白色
        pageHeader.UseForeColorDrawIcons = true;
        pageHeader.UseSystemStyleColor = true;
        pageHeader.Text = Title;
        // 对齐 Microsoft Office 标题栏排版：图标约 24px、图标→标题间距 24px、标题 9.5pt 常规。
        pageHeader.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Regular, GraphicsUnit.Point);
        pageHeader.Gap = 16;
        try { pageHeader.Icon = this.Icon.ToBitmap(); } catch (Exception) { }
        Controls.Add(pageHeader);
        pageHeader.MouseUp += delegate(object sender, MouseEventArgs e) {
          if (e.Button == MouseButtons.Right) {
            try { Point pt = Cursor.Position; if (IsInTitleBar(pt)) ShowSystemMenu(pt); } catch (Exception) { }
          }
        };
        try { webView.Bounds = WebViewBounds(); } catch (Exception) { }
        Resize += delegate {
          if (WindowState == FormWindowState.Minimized) { wasMinimized = true; return; }
          RestorePageHeaderPosition();
          if (webView != null) {
            try { webView.Bounds = WebViewBounds(); webView.Invalidate(); } catch (Exception) {}
          }
        };
        Activated += delegate {
          try {
            BeginInvoke(new Action(delegate {
              try {
                if (wasMinimized && WindowState != FormWindowState.Minimized) {
                  wasMinimized = false;
                  RestorePageHeaderPosition();
                  if (webView != null) {
                    webView.Visible = false;
                    webView.Visible = true;
                    webView.Bounds = WebViewBounds();
                    webView.Invalidate();
                  }
                }
              } catch (Exception) {}
            }));
          } catch (Exception) {}
        };
        Shown += async delegate {
          // 标题栏是独立子窗口；窗口出现后若先初始化 WebView2，冷启动可能阻塞消息循环，
          // 导致暗色底板已绘制而 PageHeader 还没完成首帧（标题栏区域短暂透明）。
          // 在这里先把标题栏同步画完，再开始 WebView2 初始化。
          try { pageHeader.CreateControl(); pageHeader.Refresh(); } catch (Exception) { }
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
