using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ExtraNCMHelper
{
    /// <summary>v2 自定义 HTML overlay 窗口（WinForms Form + WebView2）。</summary>
    internal class WebOverlayForm : Form
    {
        private const int WS_EX_LAYERED = 0x80000;
        private const int WS_EX_TRANSPARENT = 0x20;
        private const int WS_EX_TOOLWINDOW = 0x80;
        private const int WS_EX_NOACTIVATE = 0x08000000;
        private const int GWL_EXSTYLE = -20;
        private const uint SWP_NOMOVE = 0x2;
        private const uint SWP_NOSIZE = 0x1;
        private const uint SWP_SHOWWINDOW = 0x40;
        private const uint SWP_NOACTIVATE = 0x10;
        private const uint LWA_ALPHA = 0x2;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

        [StructLayout(LayoutKind.Sequential)] private struct MARGINS { public int cxLeftWidth; public int cxRightWidth; public int cyTopHeight; public int cyBottomHeight; }
        [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref MARGINS margins);
        [DllImport("user32.dll", SetLastError = true)] private static extern int GetWindowLong(IntPtr hWnd, int nIndex);
        [DllImport("user32.dll", SetLastError = true)] private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
        [DllImport("user32.dll", SetLastError = true)] private static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);
        [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] private static extern uint GetDpiForSystem();

        private const string ShimJs = "(function(){" +
            "if (window.extrancmOverlay && typeof window.extrancmOverlay.onData === 'function') return;" +
            "var listeners = [], pending = null, hasPending = false;" +
            "try { window.chrome.webview.addEventListener('message', function (event) {" +
            "  var data = event.data; pending = data; hasPending = true;" +
            "  if (listeners.length) { hasPending = false; for (var i = 0; i < listeners.length; i++) { try { listeners[i](data); } catch (e) {} } }" +
            "}); } catch (e) {}" +
            "window.extrancmOverlay = {" +
            "  onData: function (fn) { if (typeof fn !== 'function') return function () {}; listeners.push(fn); if (hasPending) { hasPending = false; try { fn(pending); } catch (e) {} } return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }," +
            "  ready: function () { try { window.chrome.webview.postMessage(JSON.stringify({ type: 'ready' })); } catch (e) {} }," +
            "  postMessage: function (payload) { try { window.chrome.webview.postMessage(JSON.stringify({ type: 'extrancm-overlay-message', data: payload === undefined ? null : payload })); return true; } catch (e) { return false; } }," +
            "  close: function () { try { window.chrome.webview.postMessage(JSON.stringify({ type: 'close' })); return true; } catch (e) { return false; } }" +
            "};" +
            "})();";

        private readonly WebView2 web;
        private readonly JavaScriptSerializer ser = new JavaScriptSerializer();
        private readonly TaskCompletionSource<bool> navTcs = new TaskCompletionSource<bool>();
        public event Action<string> PageMessage;
        public event Action PageReadyEvent;
        public event Action PageCloseRequest;
        public event Action<string> PageErrorEvent;
        private CoreWebView2 core;
        private readonly string pageUrl;
        public readonly string PageName;
        public string WindowId;
        public int Dpi { get; private set; }
        public double DpiScale { get; private set; }
        public OverlayDisplayInfo DisplayInfo { get; private set; }
        public bool ClickThrough { get; private set; }
        public double OpacityValue { get; private set; }
        public bool PageReady { get; private set; }
        public int BrowserPid { get; private set; }
        public string NavFailure { get; private set; }
        private bool initialized;
        private string pendingDataJson;

        public WebOverlayForm(Rectangle boundsPx, double opacity, bool clickThrough, string pageName, string url, OverlayDisplayInfo display = null)
        {
            PageName = pageName ?? "";
            pageUrl = url ?? "";
            DisplayInfo = display;
            Dpi = display != null ? display.Dpi : GetSystemDpi();
            DpiScale = Dpi / 96.0;
            OpacityValue = opacity;
            ClickThrough = clickThrough;

            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = true;
            BackColor = Color.Black;
            Text = "ExtraNCM Overlay";
            Bounds = boundsPx;

            web = new WebView2();
            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Color.Transparent;
            web.NavigationCompleted += OnNavigationCompleted;
            Controls.Add(web);
        }

        public static int GetSystemDpi()
        {
            try { uint d = GetDpiForSystem(); if (d >= 96) return (int)d; } catch { }
            try { using (var g = Graphics.FromHwnd(IntPtr.Zero)) { if (g.DpiX >= 96) return (int)Math.Round(g.DpiX); } } catch { }
            return 96;
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get { var cp = base.CreateParams; cp.ExStyle |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE; return cp; }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyDwmTransparency();
        }

        private void ApplyDwmTransparency()
        {
            try
            {
                MARGINS m = new MARGINS();
                m.cxLeftWidth = -1; m.cxRightWidth = -1; m.cyTopHeight = -1; m.cyBottomHeight = -1;
                DwmExtendFrameIntoClientArea(Handle, ref m);
            }
            catch { }
        }

        public async Task InitializeAsync(CoreWebView2Environment env, string initialDataJson)
        {
            Show();
            try { SetWindowPos(Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW | SWP_NOACTIVATE); } catch { }

            await web.EnsureCoreWebView2Async(env);
            core = web.CoreWebView2;
            try { BrowserPid = (int)core.BrowserProcessId; } catch { }

            try { core.Settings.AreDefaultContextMenusEnabled = false; } catch { }
            try { core.Settings.AreDevToolsEnabled = false; } catch { }
            try { core.Settings.IsStatusBarEnabled = false; } catch { }
            try { core.Settings.IsZoomControlEnabled = false; } catch { }
            try { core.Settings.IsPinchZoomEnabled = false; } catch { }

            core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) { if (!IsSamePageUrl(e.Uri)) e.Cancel = true; };
            core.WebMessageReceived += OnWebMessageReceived;
            core.ProcessFailed += delegate (object sender, CoreWebView2ProcessFailedEventArgs e) {
                NavFailure = "process-failed:" + e.ProcessFailedKind;
                try { if (PageErrorEvent != null) PageErrorEvent(NavFailure); } catch { }
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(ShimJs);

            core.Navigate(pageUrl);
            Task winner = await Task.WhenAny(navTcs.Task, Task.Delay(25000));
            if (winner != navTcs.Task) throw new Exception("overlay 页面加载超时");
            if (!navTcs.Task.Result) throw new Exception("overlay 页面加载失败: " + (NavFailure ?? "unknown"));

            if (OpacityValue < 0.999) { try { Opacity = OpacityValue; } catch { } }
            if (ClickThrough) SetClickThrough(true);
            if (initialDataJson != null) PostDataJson(initialDataJson);
            initialized = true;
            if (pendingDataJson != null) { string d = pendingDataJson; pendingDataJson = null; PostDataJson(d); }
        }

        private bool IsSamePageUrl(string uri)
        {
            try
            {
                if (String.IsNullOrEmpty(uri)) return false;
                Uri a = new Uri(uri);
                Uri b = new Uri(pageUrl);
                return a.Scheme == b.Scheme && a.Host == b.Host && a.Port == b.Port && a.AbsolutePath == b.AbsolutePath;
            }
            catch { return false; }
        }

        private void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (!e.IsSuccess) NavFailure = e.WebErrorStatus.ToString();
            navTcs.TrySetResult(e.IsSuccess);
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string raw = e.TryGetWebMessageAsString();
                if (String.IsNullOrEmpty(raw)) return;
                Dictionary<string, object> d = ser.Deserialize<Dictionary<string, object>>(raw);
                if (d == null) return;
                string type = d.ContainsKey("type") ? Convert.ToString(d["type"]) : "";
                if (type == "ready") { if (!PageReady) { PageReady = true; try { if (PageReadyEvent != null) PageReadyEvent(); } catch { } } return; }
                if (type == "close") { try { if (PageCloseRequest != null) PageCloseRequest(); } catch { } return; }
                if (type == "extrancm-overlay-message")
                {
                    object data = d.ContainsKey("data") ? d["data"] : null;
                    try { if (PageMessage != null) PageMessage(ser.Serialize(data)); } catch { }
                }
            }
            catch { }
        }

        public void PostDataJson(string json)
        {
            if (!initialized || core == null) { pendingDataJson = json; return; }
            try { core.PostWebMessageAsJson(json); } catch { }
        }

        public void SetClickThrough(bool enabled)
        {
            ClickThrough = enabled;
            int ex = GetWindowLong(Handle, GWL_EXSTYLE);
            if (enabled) ex |= WS_EX_LAYERED | WS_EX_TRANSPARENT;
            else ex &= ~WS_EX_TRANSPARENT;
            if (enabled) { SetWindowLong(Handle, GWL_EXSTYLE, ex); try { SetLayeredWindowAttributes(Handle, 0, 255, LWA_ALPHA); } catch { } }
            else SetWindowLong(Handle, GWL_EXSTYLE, ex);
        }

        public void SetOpacityValue(double value)
        {
            OpacityValue = Math.Max(0.05, Math.Min(1.0, value));
            try { Opacity = OpacityValue; } catch { }
            if (ClickThrough) SetClickThrough(true);
        }

        public void SetOverlayBounds(RectangleF dip, OverlayDisplayInfo display)
        {
            if (display != null) { DisplayInfo = display; Dpi = display.Dpi; DpiScale = Dpi / 96.0; }
            if (DisplayInfo != null) Bounds = OverlayGeometry.ToPixels(dip, DisplayInfo);
            else Bounds = new Rectangle((int)Math.Round(dip.X * DpiScale), (int)Math.Round(dip.Y * DpiScale), (int)Math.Round(dip.Width * DpiScale), (int)Math.Round(dip.Height * DpiScale));
        }

        public void SetBoundsDip(double x, double y, double width, double height)
        {
            SetOverlayBounds(new RectangleF((float)x, (float)y, (float)width, (float)height), DisplayInfo);
        }

        public RectangleF GetBoundsDip()
        {
            Rectangle r = Bounds;
            if (DisplayInfo != null) return OverlayGeometry.ToDip(r, DisplayInfo);
            return new RectangleF((float)(r.X / DpiScale), (float)(r.Y / DpiScale), (float)(r.Width / DpiScale), (float)(r.Height / DpiScale));
        }

        public object Snapshot()
        {
            RectangleF dip = GetBoundsDip();
            return new System.Collections.Generic.Dictionary<string, object> {
                { "ok", true }, { "open", true }, { "id", WindowId == null ? "" : WindowId }, { "windowId", WindowId == null ? "" : WindowId }, { "page", PageName }, { "kind", "page" }, { "visible", Visible },
                { "x", (int)Math.Round(dip.X) }, { "y", (int)Math.Round(dip.Y) },
                { "width", (int)Math.Round(dip.Width) }, { "height", (int)Math.Round(dip.Height) },
                { "opacity", OpacityValue }, { "clickThrough", ClickThrough }, { "hwnd", Handle.ToInt64() }
            };
        }
    }
}
