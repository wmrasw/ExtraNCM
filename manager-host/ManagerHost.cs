using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ExtraNCMManagerHost {
  internal static class Program {
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr l);
    private delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] private static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern uint GetDpiForSystem();

    private const string Title = "ExtraNCM 管理器";

    [STAThread]
    private static void Main(string[] args) {
      string url = null;
      string data = null;
      for (int i = 0; i < args.Length; i++) {
        if (args[i] == "--url" && i + 1 < args.Length) url = args[++i];
        else if (args[i] == "--data" && i + 1 < args.Length) data = args[++i];
      }
      if (string.IsNullOrEmpty(url)) { MessageBox.Show("缺少 --url 参数"); return; }
      bool created;
      using (var mutex = new Mutex(true, "ExtraNCMManagerHost_v1", out created)) {
        if (!created) { FocusExisting(); return; }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new ManagerForm(url, data));
      }
    }

    private static void FocusExisting() {
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h)) return true;
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        if (string.Equals(sb.ToString(), Title, StringComparison.Ordinal)) {
          ShowWindow(h, 9);
          SetForegroundWindow(h);
          return false;
        }
        return true;
      }, IntPtr.Zero);
    }

    private sealed class ManagerForm : Form {
      private readonly WebView2 webView;
      private readonly string url;
      private readonly string dataFolder;
      private bool wasMinimized;

      public ManagerForm(string url, string dataFolder) {
        this.url = url;
        this.dataFolder = dataFolder;
        Text = Title;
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
            var env = await CoreWebView2Environment.CreateAsync(null, folder, null);
            await webView.EnsureCoreWebView2Async(env);
            try {
              webView.CoreWebView2.ProcessFailed += delegate(object sender, CoreWebView2ProcessFailedEventArgs args) {
                try { webView.Reload(); } catch (Exception) {}
              };
            } catch (Exception) {}
            webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            webView.Source = new Uri(url);
          } catch (Exception ex) {
            MessageBox.Show(this, "WebView2 初始化失败：\n" + ex.Message + "\n\n数据目录: " + dataFolder + "\n请安装 Microsoft Edge WebView2 Runtime。", Title);
            Close();
          }
        };
      }
    }
  }
}
