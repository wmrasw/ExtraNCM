// ExtraNCM 伴生助手：桌面歌词/悬浮窗（无 SDK，用 .NET Framework csc 编译）
// 协议：stdin/stdout 每行一个 JSON：{id, method, params} -> {id, ok, result|error}
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Net;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Drawing.Imaging;
using NAudio.Wave;
using NAudio.Dsp;
using Microsoft.Web.WebView2.Core;

namespace ExtraNCMHelper
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")]
        private static extern IntPtr SetProcessDpiAwarenessContext(IntPtr value);

        private static void EnableDpiAwareness()
        {
            try { if (SetProcessDpiAwarenessContext(new IntPtr(-4)) != IntPtr.Zero) return; } catch { }
            try { SetProcessDPIAware(); } catch { }
        }

        [STAThread]
        private static void Main(string[] args)
        {
            if (args != null && Array.IndexOf(args, "--dpi-selftest") >= 0)
            {
                try { Console.WriteLine(OverlayGeometry.SelfTestJson()); }
                catch (Exception ex) { Console.Error.WriteLine(ex.Message); Environment.ExitCode = 1; }
                return;
            }
            EnableDpiAwareness();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var form = new HiddenForm();
            var rpc = new RpcHost(form);
            var reader = new Thread(rpc.ReadLoop) { IsBackground = true };
            reader.Start();
            Application.Run(form);
        }
    }

    internal class HiddenForm : Form
    {
        private const int WM_HOTKEY = 0x0312;
        private const int HOTKEY_ID = 0x4E43;
        [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
        [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hWnd, int id);
        private string hotkeyUrl;
        private string hotkeyToken;
        public OverlayForm Overlay;
        public bool RegisterHotkey(int modifiers, int vk, string url, string token) {
            UnregisterHotkey();
            hotkeyUrl = url; hotkeyToken = token;
            return RegisterHotKey(Handle, HOTKEY_ID, (uint)modifiers, (uint)vk);
        }
        public bool UnregisterHotkey() { try { return UnregisterHotKey(Handle, HOTKEY_ID); } catch { return false; } }
        protected override void WndProc(ref Message m) {
            if (m.Msg == WM_HOTKEY && m.WParam.ToInt32() == HOTKEY_ID) {
                try {
                    System.Threading.ThreadPool.QueueUserWorkItem(delegate {
                        try {
                            using (var wc = new WebClient()) {
                                wc.Headers["x-extrancm-token"] = hotkeyToken;
                                wc.Headers["content-type"] = "application/json";
                                wc.UploadString(hotkeyUrl, "POST", "{}");
                            }
                        } catch { }
                    });
                } catch { }
            }
            base.WndProc(ref m);
        }

        public HiddenForm()
        {
            ShowInTaskbar = false;
            WindowState = FormWindowState.Minimized;
            FormBorderStyle = FormBorderStyle.None;
            Opacity = 0;
        }
        protected override CreateParams CreateParams
        {
            get { var cp = base.CreateParams; cp.ExStyle |= 0x80; return cp; } // WS_EX_TOOLWINDOW：即使显示也不进 Alt+Tab/任务栏
        }
        protected override void SetVisibleCore(bool value)
        {
            // Application.Run(form) 会尝试显示主表单；这里只创建消息句柄并始终保持不可见。
            // 否则 Windows 会把它当作可见应用窗口：Alt+Tab 出现空白预览，任务管理器归到前台 Apps。
            if (!IsHandleCreated) CreateHandle();
            base.SetVisibleCore(false);
        }
        public OverlayForm EnsureOverlay()
        {
            if (Overlay == null || Overlay.IsDisposed)
            {
                Overlay = new OverlayForm();
            }
            return Overlay;
        }
    }

    internal class OverlayForm : Form
    {
        private const int WS_EX_LAYERED = 0x80000;
        private const int WS_EX_TRANSPARENT = 0x20;
        private int GWL_EXSTYLE = -20;
        [DllImport("user32.dll", SetLastError = true)]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);
        [DllImport("user32.dll", SetLastError = true)]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private const uint SWP_NOMOVE = 0x2;
        private const uint SWP_NOSIZE = 0x1;
        private const uint SWP_SHOWWINDOW = 0x40;

        private readonly Label label;
        public bool ClickThrough { get; private set; }

        protected override CreateParams CreateParams
        {
            get { var cp = base.CreateParams; cp.ExStyle |= 0x80; return cp; } // WS_EX_TOOLWINDOW：桌面悬浮歌词不进 Alt+Tab
        }

        public OverlayForm()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.FromArgb(24, 24, 28);
            Opacity = 0.88;
            Width = 900;
            Height = 72;
            label = new Label();
            label.AutoSize = false;
            label.Dock = DockStyle.Fill;
            label.TextAlign = ContentAlignment.MiddleCenter;
            label.ForeColor = Color.White;
            label.BackColor = Color.Transparent;
            label.Font = new Font("Microsoft YaHei UI", 22f, FontStyle.Bold);
            label.Text = "";
            Controls.Add(label);
            var wa = Screen.PrimaryScreen.WorkingArea;
            Left = wa.Left + (wa.Width - Width) / 2;
            Top = wa.Bottom - Height - 80;
            Show();
            SetClickThrough(false);
            SetWindowPos(Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        }

        public void SetClickThrough(bool enabled)
        {
            ClickThrough = enabled;
            int ex = GetWindowLong(Handle, GWL_EXSTYLE);
            if (enabled) ex |= WS_EX_LAYERED | WS_EX_TRANSPARENT;
            else ex &= ~WS_EX_TRANSPARENT;
            SetWindowLong(Handle, GWL_EXSTYLE, ex);
        }

        public void UpdateOverlay(string text, int? x, int? y, int? w, int? h, int? fontSize, double? opacity)
        {
            if (text != null) label.Text = text;
            if (fontSize.HasValue && fontSize.Value > 0) label.Font = new Font("Microsoft YaHei UI", Math.Max(8, Math.Min(72, fontSize.Value)), FontStyle.Bold);
            if (opacity.HasValue) Opacity = Math.Max(0.05, Math.Min(1.0, opacity.Value));
            if (w.HasValue && w.Value > 0) Width = Math.Max(100, w.Value);
            if (h.HasValue && h.Value > 0) Height = Math.Max(30, h.Value);
            if (x.HasValue) Left = x.Value;
            if (y.HasValue) Top = y.Value;
            if (!Visible) Show();
            SetWindowPos(Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        }
    }

    internal sealed class WindowOwner : IWin32Window
    {
        public WindowOwner(IntPtr handle) { Handle = handle; }
        public IntPtr Handle { get; private set; }
    }

    internal static class NcmWindow
    {
        [StructLayout(LayoutKind.Sequential)] private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
        private delegate bool ThreadEnumProc(IntPtr hWnd, IntPtr lParam);
        [DllImport("user32.dll")] private static extern bool EnumThreadWindows(uint dwThreadId, ThreadEnumProc lpfn, IntPtr lParam);
        [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_SHOWWINDOW = 0x0040;
        private const uint SWP_NOACTIVATE = 0x0010;
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
        [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)] private static extern int SHParseDisplayName(string pszName, IntPtr pbc, out IntPtr ppidl, uint sfgaoIn, out uint psfgaoOut);
        [DllImport("shell32.dll")] private static extern int SHOpenFolderAndSelectItems(IntPtr pidlFolder, uint cidl, IntPtr[] apidl, uint dwFlags);
        [DllImport("ole32.dll")] private static extern void CoTaskMemFree(IntPtr pv);

        private static IntPtr FindForProcess(int pid)
        {
            IntPtr found = IntPtr.Zero;
            EnumWindows(delegate(IntPtr hwnd, IntPtr lparam)
            {
                uint winPid = 0;
                GetWindowThreadProcessId(hwnd, out winPid);
                if (winPid == (uint)pid && IsWindowVisible(hwnd)) { found = hwnd; return false; }
                return true;
            }, IntPtr.Zero);
            return found;
        }

        public static HashSet<int> ReadPids(object raw)
        {
            var set = new HashSet<int>();
            var arr = raw as System.Collections.IEnumerable;
            if (arr == null) return set;
            foreach (var item in arr) { try { set.Add(Convert.ToInt32(item)); } catch { } }
            return set;
        }

        public static IntPtr FindNcmWindow(HashSet<int> clientPids)
        {
            IntPtr found = IntPtr.Zero;
            EnumWindows(delegate(IntPtr hwnd, IntPtr lparam)
            {
                if (!IsWindowVisible(hwnd)) return true;
                uint pid = 0;
                GetWindowThreadProcessId(hwnd, out pid);
                if (pid == 0) return true;
                string procName = "";
                try { procName = Process.GetProcessById((int)pid).ProcessName; } catch { }
                var title = new StringBuilder(512);
                try { GetWindowText(hwnd, title, title.Capacity); } catch { }
                bool pidHit = clientPids != null && clientPids.Count > 0 && clientPids.Contains((int)pid);
                bool hit = pidHit
                    || String.Equals(procName, "cloudmusic", StringComparison.OrdinalIgnoreCase)
                    || (title.Length > 0 && (title.ToString().Contains("网易云音乐") || title.ToString().Contains("CloudMusic")));
                if (!hit) return true;
                RECT r;
                if (!GetWindowRect(hwnd, out r)) return true;
                if (r.Right - r.Left < 200 || r.Bottom - r.Top < 100) return true;
                found = hwnd;
                return false;
            }, IntPtr.Zero);
            return found;
        }

        public static object GetRect(HashSet<int> clientPids)
        {
            IntPtr hwnd = FindNcmWindow(clientPids);
            if (hwnd == IntPtr.Zero) throw new Exception("找不到网易云音乐窗口");
            RECT r;
            if (!GetWindowRect(hwnd, out r)) throw new Exception("GetWindowRect 失败");
            return new Dictionary<string, object> { { "x", r.Left }, { "y", r.Top }, { "width", r.Right - r.Left }, { "height", r.Bottom - r.Top }, { "hwnd", hwnd.ToInt64() } };
        }

        public static object SetRoundedCorner(bool enable, HashSet<int> clientPids)
        {
            IntPtr hwnd = FindNcmWindow(clientPids);
            if (hwnd == IntPtr.Zero) throw new Exception("找不到网易云音乐窗口");
            int value = enable ? 2 : 1;
            int hr = DwmSetWindowAttribute(hwnd, 33, ref value, sizeof(int));
            return new Dictionary<string, object> { { "ok", hr == 0 }, { "hresult", hr }, { "enabled", enable }, { "hwnd", hwnd.ToInt64() } };
        }

        private static IntPtr FindDialogOnCurrentThread()
        {
            IntPtr found = IntPtr.Zero;
            EnumThreadWindows(GetCurrentThreadId(), delegate(IntPtr hwnd, IntPtr lparam)
            {
                try
                {
                    if (!IsWindowVisible(hwnd)) return true;
                    var cls = new StringBuilder(128);
                    GetClassName(hwnd, cls, cls.Capacity);
                    if (cls.ToString() == "#32770") { found = hwnd; return false; }
                }
                catch { }
                return true;
            }, IntPtr.Zero);
            return found;
        }

        public static object OpenFolderNative(string folder)
        {
            IntPtr pidl = IntPtr.Zero;
            uint attrs = 0;
            int hr = SHParseDisplayName(folder, IntPtr.Zero, out pidl, 0, out attrs);
            if (hr != 0) return new Dictionary<string, object> { { "ok", false }, { "hresult", hr }, { "via", "parse" } };
            try
            {
                int r = SHOpenFolderAndSelectItems(pidl, 0, null, 0);
                return new Dictionary<string, object> { { "ok", r == 0 }, { "hresult", r }, { "via", "shell" } };
            }
            finally { CoTaskMemFree(pidl); }
        }

        public static object OpenFileDialog(string filter, string initialDir, HashSet<int> clientPids)
        {
            string selected = "";
            Exception failure = null;
            var thread = new Thread(delegate()
            {
                try
                {
                    using (var owner = new Form())
                    {
                        owner.FormBorderStyle = FormBorderStyle.None;
                        owner.ShowInTaskbar = false;
                        owner.StartPosition = FormStartPosition.Manual;
                        owner.Width = 1;
                        owner.Height = 1;
                        owner.Opacity = 0.01;
                        // 先用置顶 owner 取得前台权；dialog 真正前台后再解除，避免永久 TOPMOST 压住右键菜单。
                        owner.TopMost = true;
                        var wa = Screen.PrimaryScreen.WorkingArea;
                        owner.Left = wa.Left + wa.Width / 2;
                        owner.Top = wa.Top + wa.Height / 2;
                        owner.Show();
                        owner.Activate();
                        SetForegroundWindow(owner.Handle);
                        using (var dlg = new OpenFileDialog())
                        {
                            if (!String.IsNullOrEmpty(initialDir)) dlg.InitialDirectory = initialDir;
                            if (!String.IsNullOrEmpty(filter))
                            {
                                if (filter.Contains("|")) dlg.Filter = filter;
                                else if (filter.StartsWith(".")) dlg.Filter = "文件 (*" + filter + ")|*" + filter + "|所有文件 (*.*)|*.*";
                                else dlg.Filter = filter + "|*" + filter + "|所有文件 (*.*)|*.*";
                            }
                            else dlg.Filter = "所有文件 (*.*)|*.*";
                            var topTimer = new System.Windows.Forms.Timer { Interval = 120 };
                            bool brought = false;
                            int releaseTicks = 0;
                            topTimer.Tick += delegate
                            {
                                try
                                {
                                    IntPtr popup = FindDialogOnCurrentThread();
                                    if (popup == IntPtr.Zero) return;
                                    if (!brought)
                                    {
                                        // 仅在首次出现时临时置顶并聚焦，确保不被 NCM 窗口压到后面；
                                        // 随后恢复普通 z-order，否则右键菜单等弹窗会被文件框永久挡住。
                                        brought = true;
                                        SetWindowPos(popup, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
                                        SetForegroundWindow(popup);
                                        return;
                                    }
                                    if (GetForegroundWindow() == popup || ++releaseTicks >= 10)
                                    {
                                        SetWindowPos(popup, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                                        owner.TopMost = false;
                                        topTimer.Stop();
                                    }
                                }
                                catch { }
                            };
                            topTimer.Start();
                            try { if (dlg.ShowDialog(owner) == DialogResult.OK) selected = dlg.FileName; }
                            finally { topTimer.Stop(); topTimer.Dispose(); }
                        }
                    }
                }
                catch (Exception ex) { failure = ex; }
            });
            thread.SetApartmentState(ApartmentState.STA);
            thread.Start();
            thread.Join();
            if (failure != null) throw failure;
            return new Dictionary<string, object> { { "path", selected } };
        }

        public static object CaptureScreen(int maxWidth)
        {
            var bounds = Screen.PrimaryScreen.Bounds;
            using (var bmp = new Bitmap(bounds.Width, bounds.Height))
            using (var g = Graphics.FromImage(bmp))
            {
                g.CopyFromScreen(bounds.Left, bounds.Top, 0, 0, bounds.Size);
                Bitmap output = bmp;
                try
                {
                    if (maxWidth > 0 && bmp.Width > maxWidth)
                    {
                        int h = (int)Math.Round(bmp.Height * (maxWidth / (double)bmp.Width));
                        output = new Bitmap(bmp, maxWidth, h);
                    }
                    using (var ms = new MemoryStream())
                    {
                        output.Save(ms, ImageFormat.Png);
                        return new Dictionary<string, object> { { "mime", "image/png" }, { "base64", Convert.ToBase64String(ms.ToArray()) }, { "width", output.Width }, { "height", output.Height } };
                    }
                }
                finally
                {
                    if (output != bmp) output.Dispose();
                }
            }
        }
    }


    internal static class AudioFftCapture
    {
        private static readonly object gate = new object();
        private static WasapiLoopbackCapture capture;
        private static float[] bins = new float[64];
        private static int targetBins = 64;
        private static int fftSize = 1024;
        private static int fftFill = 0;
        private static float[] sampleBuffer = new float[1024];
        private static int channels = 2;
        private static int sampleRate = 44100;
        private static long lastFrameTicks = 0;
        private static long frameIntervalTicks = TimeSpan.TicksPerSecond / 30;
        private static Complex[] fftComplex = new Complex[1024];

        public static object Start(Dictionary<string, object> p)
        {
            int wantedBins = p.ContainsKey("bins") ? Convert.ToInt32(p["bins"]) : 64;
            int wantedFps = p.ContainsKey("fps") ? Convert.ToInt32(p["fps"]) : 30;
            if (wantedBins < 8 || wantedBins > 256) throw new Exception("bins 必须在 8..256");
            if (wantedFps < 1 || wantedFps > 60) throw new Exception("fps 必须在 1..60");
            Stop();
            var cap = new WasapiLoopbackCapture();
            var fmt = cap.WaveFormat;
            if (fmt.Encoding != WaveFormatEncoding.IeeeFloat || fmt.BitsPerSample != 32)
                throw new Exception("当前音频输出格式不是 32-bit float，无法分析: " + fmt);
            lock (gate)
            {
                targetBins = wantedBins;
                bins = new float[targetBins];
                channels = Math.Max(1, fmt.Channels);
                sampleRate = fmt.SampleRate;
                fftSize = 1024;
                fftFill = 0;
                sampleBuffer = new float[fftSize];
                fftComplex = new Complex[fftSize];
                lastFrameTicks = 0;
                frameIntervalTicks = TimeSpan.TicksPerSecond / wantedFps;
                capture = cap;
            }
            cap.DataAvailable += OnData;
            cap.RecordingStopped += OnStopped;
            cap.StartRecording();
            return new Dictionary<string, object> {
                { "available", true }, { "bins", targetBins }, { "fps", wantedFps },
                { "sampleRate", sampleRate }, { "channels", channels }
            };
        }

        public static object Read()
        {
            lock (gate)
            {
                return new Dictionary<string, object> {
                    { "available", capture != null }, { "bins", bins },
                    { "sampleRate", sampleRate }, { "channels", channels }
                };
            }
        }

        public static object StopCapture()
        {
            Stop();
            return new Dictionary<string, object> { { "stopped", true } };
        }

        private static void Stop()
        {
            WasapiLoopbackCapture cap;
            lock (gate) { cap = capture; capture = null; }
            if (cap != null)
            {
                try { cap.StopRecording(); } catch { }
                try { cap.Dispose(); } catch { }
            }
        }

        private static void OnStopped(object sender, StoppedEventArgs e)
        {
            lock (gate) { capture = null; }
        }

        private static void OnData(object sender, WaveInEventArgs e)
        {
            var cap = capture;
            if (cap == null || e.BytesRecorded < 8) return;
            var fmt = cap.WaveFormat;
            int ch = Math.Max(1, fmt.Channels);
            int frameBytes = 4 * ch;
            if (fmt.Encoding != WaveFormatEncoding.IeeeFloat || fmt.BitsPerSample != 32) return;
            var bytes = e.Buffer;
            int frames = e.BytesRecorded / frameBytes;
            lock (gate)
            {
                if (capture == null) return;
                for (int i = 0; i < frames; i++)
                {
                    float sum = 0;
                    for (int c = 0; c < ch; c++)
                        sum += BitConverter.ToSingle(bytes, i * frameBytes + c * 4);
                    if (fftFill < fftSize) sampleBuffer[fftFill++] = sum / ch;
                }
                long now = DateTime.UtcNow.Ticks;
                if (fftFill >= fftSize && (lastFrameTicks == 0 || now - lastFrameTicks >= frameIntervalTicks))
                {
                    lastFrameTicks = now;
                    Compute();
                    fftFill = 0;
                }
            }
        }

        private static void Compute()
        {
            for (int i = 0; i < fftSize; i++)
            {
                double window = 0.5 * (1.0 - Math.Cos(2.0 * Math.PI * i / (fftSize - 1)));
                fftComplex[i].X = (float)(sampleBuffer[i] * window);
                fftComplex[i].Y = 0;
            }
            FastFourierTransform.FFT(true, 10, fftComplex);
            int half = fftSize / 2;
            float[] result = new float[targetBins];
            double minFreq = 40.0, maxFreq = Math.Min(16000.0, sampleRate / 2.0);
            for (int b = 0; b < targetBins; b++)
            {
                double f0 = minFreq * Math.Pow(maxFreq / minFreq, (double)b / targetBins);
                double f1 = minFreq * Math.Pow(maxFreq / minFreq, (double)(b + 1) / targetBins);
                int i0 = Math.Max(1, (int)Math.Floor(f0 * fftSize / sampleRate));
                int i1 = Math.Min(half - 1, Math.Max(i0, (int)Math.Ceiling(f1 * fftSize / sampleRate)));
                double mag = 0;
                int count = 0;
                for (int i = i0; i <= i1; i++)
                {
                    double re = fftComplex[i].X, im = fftComplex[i].Y;
                    mag = Math.Max(mag, Math.Sqrt(re * re + im * im));
                    count++;
                }
                double v = Math.Log10(1.0 + mag * 20.0) / 2.5;
                result[b] = (float)Math.Max(0.0, Math.Min(1.0, v));
            }
            bins = result;
        }
    }

    internal class RpcHost
    {
        private readonly HiddenForm form;
        private readonly JavaScriptSerializer json = new JavaScriptSerializer();
        private readonly object writeLock = new object();
        private readonly StreamWriter stdout;
        private CoreWebView2Environment webEnv;
        private readonly Dictionary<string, WebOverlayForm> webOverlays = new Dictionary<string, WebOverlayForm>();
        private readonly Dictionary<string, string> webOverlayOwners = new Dictionary<string, string>();
        private int webOverlaySeq = 0;

        public RpcHost(HiddenForm form)
        {
            this.form = form;
            stdout = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
            stdout.AutoFlush = true;
        }

        public void ReadLoop()
        {
            var stdin = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
            string line;
            while ((line = stdin.ReadLine()) != null)
            {
                if (line.Trim().Length == 0) continue;
                object id = null;
                try
                {
                    var msg = json.Deserialize<Dictionary<string, object>>(line);
                    id = msg.ContainsKey("id") ? msg["id"] : null;
                    var method = msg.ContainsKey("method") ? Convert.ToString(msg["method"]) : "";
                    var parameters = msg.ContainsKey("params") && msg["params"] is Dictionary<string, object> ? (Dictionary<string, object>)msg["params"] : new Dictionary<string, object>();
                    var result = Dispatch(method, parameters);
                    Write(new Dictionary<string, object> { { "id", id }, { "ok", true }, { "result", result } });
                }
                catch (Exception ex)
                {
                    Write(new Dictionary<string, object> { { "id", id }, { "ok", false }, { "error", ex.Message } });
                }
            }
            try { form.BeginInvoke((Action)(() => Application.ExitThread())); } catch { }
        }

        private object Dispatch(string method, Dictionary<string, object> p)
        {
            if (method == "ping") return new Dictionary<string, object> { { "pong", true }, { "pid", System.Diagnostics.Process.GetCurrentProcess().Id } };
            if (method == "capabilities") return new Dictionary<string, object> { { "overlay", true }, { "overlayPage", true }, { "clickThrough", true }, { "hotkey", true }, { "windowRect", true }, { "roundedCorner", true }, { "fileDialog", true }, { "screenshot", true }, { "audioFft", true }, { "version", "0.4.0" } };
            if (method == "quit") { form.BeginInvoke((Action)(() => Application.ExitThread())); return new Dictionary<string, object> { { "quitting", true } }; }
            if (method == "audio.fft.start") return AudioFftCapture.Start(p);
            if (method == "audio.fft.read") return AudioFftCapture.Read();
            if (method == "audio.fft.stop") return AudioFftCapture.StopCapture();
            if (method == "overlay.showPage") return OpenPageOverlay(p);
            if (method == "overlay.updatePage" || method == "overlay.setBounds" || method == "overlay.setOpacity") return ControlPageOverlay(method, p);
            if (method == "overlay.create" || method == "overlay.update" || method == "overlay.show" || method == "overlay.hide" || method == "overlay.close" || method == "overlay.setClickThrough")
            {
                object result = null;
                Exception dispatchError = null;
                form.Invoke((Action)(() =>
                {
                    try
                    {
                        if (ActivePageCount() > 0)
                        {
                            if (method == "overlay.close")
                            {
                                string closeReason = p.ContainsKey("reason") ? Convert.ToString(p["reason"]) : "host";
                                string closeId = p.ContainsKey("id") ? Convert.ToString(p["id"]) : "";
                                int closedCount = 0;
                                if (!String.IsNullOrEmpty(closeId))
                                {
                                    if (ClosePageWindow(closeId, closeReason)) closedCount = 1;
                                    else throw new Exception("overlay 窗口不存在或已关闭: " + closeId);
                                }
                                else
                                {
                                    var ids = ActivePageIds();
                                    foreach (string pid in ids) { if (ClosePageWindow(pid, closeReason)) closedCount++; }
                                }
                                result = new Dictionary<string, object> { { "closed", true }, { "closedCount", closedCount }, { "remaining", ActivePageCount() } };
                                return;
                            }
                            if (method == "overlay.hide")
                            {
                                var list = ResolvePageWindows(p);
                                foreach (WebOverlayForm pw in list) pw.Hide();
                                result = PageWindowsSnapshot(list, "hidden", true);
                                return;
                            }
                            if (method == "overlay.show")
                            {
                                var list = ResolvePageWindows(p);
                                foreach (WebOverlayForm pw in list) pw.Show();
                                result = PageWindowsSnapshot(list, null, null);
                                return;
                            }
                            if (method == "overlay.setClickThrough")
                            {
                                bool enabled = p.ContainsKey("enabled") && Convert.ToBoolean(p["enabled"]);
                                var list = ResolvePageWindows(p);
                                foreach (WebOverlayForm pw in list) pw.SetClickThrough(enabled);
                                result = PageWindowsSnapshot(list, null, null);
                                return;
                            }
                            throw new Exception("页面 overlay 已打开；请先 close()");
                        }
                        var ov = form.EnsureOverlay();
                        if (method == "overlay.close")
                        {
                            ov.Close();
                            form.Overlay = null;
                            result = new Dictionary<string, object> { { "closed", true } };
                            return;
                        }
                        if (method == "overlay.hide") { ov.Hide(); result = new Dictionary<string, object> { { "hidden", true } }; return; }
                        if (method == "overlay.setClickThrough")
                        {
                            bool enabled = p.ContainsKey("enabled") && Convert.ToBoolean(p["enabled"]);
                            ov.SetClickThrough(enabled);
                            result = new Dictionary<string, object> { { "clickThrough", enabled } };
                            return;
                        }
                        string text = p.ContainsKey("text") ? Convert.ToString(p["text"]) : null;
                        int? x = ToInt(p, "x"), y = ToInt(p, "y"), w = ToInt(p, "width"), h = ToInt(p, "height"), fs = ToInt(p, "fontSize");
                        double? opacity = p.ContainsKey("opacity") ? Convert.ToDouble(p["opacity"]) : (double?)null;
                        ov.UpdateOverlay(text, x, y, w, h, fs, opacity);
                        result = new Dictionary<string, object> { { "hwnd", ov.Handle.ToInt64() }, { "visible", ov.Visible }, { "left", ov.Left }, { "top", ov.Top }, { "width", ov.Width }, { "height", ov.Height } };
                    }
                    catch (Exception ex) { dispatchError = ex; }
                }));
                if (dispatchError != null) throw new Exception(dispatchError.Message);
                return result;
            }
            if (method == "app.openFolder")
            {
                string folder = p.ContainsKey("path") ? Convert.ToString(p["path"]) : "";
                if (String.IsNullOrEmpty(folder)) throw new Exception("缺少目录路径");
                object result = null;
                form.Invoke((Action)(() =>
                {
                    object shellResult = NcmWindow.OpenFolderNative(folder);
                    var dict = shellResult as Dictionary<string, object>;
                    if (dict != null && Convert.ToBoolean(dict["ok"])) { dict["path"] = folder; result = dict; return; }
                    try
                    {
                        var proc = Process.Start(new ProcessStartInfo { FileName = "explorer.exe", Arguments = "\"" + folder + "\"", UseShellExecute = false });
                        var fallback = new Dictionary<string, object> { { "ok", proc != null }, { "path", folder }, { "via", "explorer" }, { "shell", shellResult } };
                        result = fallback;
                    }
                    catch (Exception ex)
                    {
                        try
                        {
                            var proc2 = Process.Start(new ProcessStartInfo { FileName = "cmd.exe", Arguments = "/c start \"\" \"" + folder + "\"", UseShellExecute = false, CreateNoWindow = true });
                            result = new Dictionary<string, object> { { "ok", proc2 != null }, { "path", folder }, { "via", "cmd" }, { "firstError", ex.Message }, { "shell", shellResult } };
                        }
                        catch (Exception ex2)
                        {
                            throw new Exception(ex.Message + " / " + ex2.Message);
                        }
                    }
                }));
                return result;
            }
            if (method == "app.windowRect")
            {
                object result = null;
                var pids = NcmWindow.ReadPids(p.ContainsKey("clientPids") ? p["clientPids"] : null);
                form.Invoke((Action)(() => { result = NcmWindow.GetRect(pids); }));
                return result;
            }
            if (method == "app.setRoundedCorner")
            {
                object result = null;
                bool enable = !p.ContainsKey("enable") || Convert.ToBoolean(p["enable"]);
                var pids = NcmWindow.ReadPids(p.ContainsKey("clientPids") ? p["clientPids"] : null);
                form.Invoke((Action)(() => { result = NcmWindow.SetRoundedCorner(enable, pids); }));
                return result;
            }
            if (method == "app.openFileDialog")
            {
                object result = null;
                string filter = p.ContainsKey("filter") ? Convert.ToString(p["filter"]) : "";
                string initialDir = p.ContainsKey("initialDir") ? Convert.ToString(p["initialDir"]) : "";
                var pids = NcmWindow.ReadPids(p.ContainsKey("clientPids") ? p["clientPids"] : null);
                result = NcmWindow.OpenFileDialog(filter, initialDir, pids);
                return result;
            }
            if (method == "app.captureScreen")
            {
                object result = null;
                int maxWidth = p.ContainsKey("maxWidth") ? Convert.ToInt32(p["maxWidth"]) : 1920;
                form.Invoke((Action)(() => { result = NcmWindow.CaptureScreen(maxWidth); }));
                return result;
            }
            if (method == "hotkey.register")
            {
                int mods = p.ContainsKey("mods") ? Convert.ToInt32(p["mods"]) : 0;
                int vk = p.ContainsKey("vk") ? Convert.ToInt32(p["vk"]) : 0;
                string url = p.ContainsKey("url") ? Convert.ToString(p["url"]) : "";
                string token = p.ContainsKey("token") ? Convert.ToString(p["token"]) : "";
                bool ok = false;
                form.Invoke((Action)(() => { ok = form.RegisterHotkey(mods, vk, url, token); }));
                return new Dictionary<string, object> { { "registered", ok } };
            }
            if (method == "hotkey.unregister")
            {
                bool ok = false;
                form.Invoke((Action)(() => { ok = form.UnregisterHotkey(); }));
                return new Dictionary<string, object> { { "unregistered", ok } };
            }
            throw new Exception("unknown method: " + method);
        }

        private static List<string> WebView2DataDirs()
        {
            var dirs = new List<string>();
            string overrideDir = Environment.GetEnvironmentVariable("EXTRANCM_HELPER_WEBVIEW_DIR");
            if (!String.IsNullOrEmpty(overrideDir)) { dirs.Add(overrideDir); return dirs; }
            string baseDir = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (String.IsNullOrEmpty(baseDir)) baseDir = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (!String.IsNullOrEmpty(baseDir)) dirs.Add(Path.Combine(Path.Combine(baseDir, "ExtraNCM"), "helper-webview2"));
            try
            {
                string helperDir = Path.GetDirectoryName(Application.ExecutablePath);
                string appRoot = Path.GetFullPath(Path.Combine(helperDir, "..", ".."));
                dirs.Add(Path.Combine(appRoot, "runtime", "helper-webview2"));
            }
            catch { }
            try { dirs.Add(Path.Combine(Path.GetTempPath(), "ExtraNCM-helper-webview2")); } catch { }
            var unique = new List<string>();
            foreach (string d in dirs) { bool dup = false; foreach (string x in unique) if (String.Equals(x, d, StringComparison.OrdinalIgnoreCase)) dup = true; if (!dup) unique.Add(d); }
            return unique;
        }

        private List<WebOverlayForm> ActivePageForms()
        {
            var list = new List<WebOverlayForm>();
            foreach (var kv in webOverlays) { if (kv.Value != null && !kv.Value.IsDisposed) list.Add(kv.Value); }
            return list;
        }

        private int ActivePageCount() { return ActivePageForms().Count; }

        private List<string> ActivePageIds()
        {
            var ids = new List<string>();
            foreach (var kv in webOverlays) { if (kv.Value != null && !kv.Value.IsDisposed) ids.Add(kv.Key); }
            return ids;
        }

        private List<WebOverlayForm> ResolvePageWindows(Dictionary<string, object> p)
        {
            string id = p != null && p.ContainsKey("id") ? Convert.ToString(p["id"]) : "";
            if (!String.IsNullOrEmpty(id))
            {
                WebOverlayForm one;
                if (webOverlays.TryGetValue(id, out one) && one != null && !one.IsDisposed) return new List<WebOverlayForm> { one };
                throw new Exception("overlay 窗口不存在或已关闭: " + id);
            }
            var list = ActivePageForms();
            if (list.Count == 0) throw new Exception("没有已打开的页面 overlay");
            return list;
        }

        private WebOverlayForm ResolveSinglePageWindow(Dictionary<string, object> p)
        {
            var list = ResolvePageWindows(p);
            if (list.Count > 1) throw new Exception("有多个 overlay 窗口，请使用 handle（id）指定窗口");
            return list[0];
        }

        private object PageSnapshot(WebOverlayForm ov)
        {
            var snap = ov.Snapshot() as Dictionary<string, object>;
            if (snap != null) snap["windowCount"] = ActivePageCount();
            return snap;
        }

        private object PageWindowsSnapshot(List<WebOverlayForm> list, string extraKey, object extraValue)
        {
            if (list.Count == 1)
            {
                var snap = list[0].Snapshot() as Dictionary<string, object>;
                if (snap != null)
                {
                    snap["windowCount"] = ActivePageCount();
                    if (extraKey != null) snap[extraKey] = extraValue;
                }
                return snap;
            }
            var r = new Dictionary<string, object> { { "ok", true }, { "open", true }, { "windowCount", ActivePageCount() } };
            if (extraKey != null) r[extraKey] = extraValue;
            return r;
        }

        private bool ClosePageWindow(string windowId, string reason)
        {
            string key = String.IsNullOrEmpty(windowId) ? "" : windowId;
            if (key.Length == 0) return false;
            WebOverlayForm ov;
            if (!webOverlays.TryGetValue(key, out ov)) return false;
            string owner = webOverlayOwners.ContainsKey(key) ? webOverlayOwners[key] : "";
            webOverlays.Remove(key);
            webOverlayOwners.Remove(key);
            try { if (ov != null && !ov.IsDisposed) ov.Close(); } catch { }
            int remaining = ActivePageCount();
            WriteOverlayEvent("overlay.closed", new Dictionary<string, object> {
                { "ownerSlug", owner }, { "windowId", key }, { "reason", reason == null ? "host" : reason }, { "remaining", remaining }
            });
            return true;
        }

        private async Task<WebOverlayForm> CreateOverlayWindowAsync(string windowId, string ownerSlug, Rectangle px, double opacity, bool clickThrough, string page, string url, string initialJson, OverlayDisplayInfo display)
        {
            Exception last = null;
            if (webEnv != null)
            {
                var reuse = new WebOverlayForm(px, opacity, clickThrough, page, url, display);
                reuse.WindowId = windowId;
                webOverlays[windowId] = reuse;
                webOverlayOwners[windowId] = ownerSlug;
                WireOverlayEvents(reuse, windowId, ownerSlug);
                try { await reuse.InitializeAsync(webEnv, initialJson); return reuse; }
                catch (Exception ex) { webOverlays.Remove(windowId); webOverlayOwners.Remove(windowId); try { reuse.Close(); } catch { } last = ex; }
            }
            foreach (string dir in WebView2DataDirs())
            {
                try
                {
                    Directory.CreateDirectory(dir);
                    var eo = new CoreWebView2EnvironmentOptions();
                    eo.AdditionalBrowserArguments = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
                    var env = await CoreWebView2Environment.CreateAsync(null, dir, eo);
                    var ov = new WebOverlayForm(px, opacity, clickThrough, page, url, display);
                    ov.WindowId = windowId;
                    webOverlays[windowId] = ov;
                    webOverlayOwners[windowId] = ownerSlug;
                    WireOverlayEvents(ov, windowId, ownerSlug);
                    try { await ov.InitializeAsync(env, initialJson); }
                    catch { webOverlays.Remove(windowId); webOverlayOwners.Remove(windowId); try { ov.Close(); } catch { } throw; }
                    webEnv = env;
                    return ov;
                }
                catch (Exception ex)
                {
                    last = ex;
                }
            }
            throw new Exception("WebView2 overlay 初始化失败: " + (last == null ? "unknown" : last.Message));
        }

        private object OpenPageOverlay(Dictionary<string, object> p)
        {
            object result = null;
            Exception error = null;
            var done = new ManualResetEventSlim(false);
            form.BeginInvoke((Action)(async delegate {
                try { result = await OpenPageOverlayOnUi(p); }
                catch (Exception ex) { error = ex; }
                finally { done.Set(); }
            }));
            if (!done.Wait(60000)) throw new Exception("overlay.showPage 超时");
            if (error != null) throw new Exception(error.Message);
            return result;
        }

        private async Task<object> OpenPageOverlayOnUi(Dictionary<string, object> p)
        {
            string url = p.ContainsKey("url") ? Convert.ToString(p["url"]) : "";
            if (String.IsNullOrEmpty(url)) throw new Exception("缺少 overlay 页面 URL");
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u) || !u.IsLoopback) throw new Exception("overlay 页面 URL 必须为本地回环地址");
            string page = p.ContainsKey("page") ? Convert.ToString(p["page"]) : "";
            string ownerSlug = p.ContainsKey("ownerSlug") ? Convert.ToString(p["ownerSlug"]) : "";
            double opacity = ToDoubleOr(p, "opacity", 1.0);
            opacity = Math.Max(0.05, Math.Min(1.0, opacity));
            bool ct = p.ContainsKey("clickThrough") && Convert.ToBoolean(p["clickThrough"]);

            if (form.Overlay != null && !form.Overlay.IsDisposed) throw new Exception("文本 overlay 已打开；请先 close()");
            if (ActivePageCount() >= 4) throw new Exception("每个插件最多同时打开 4 个 page overlay 窗口");

            var displays = OverlayGeometry.ReadDisplays();
            OverlayDisplayInfo targetDisplay;
            RectangleF dip = OverlayGeometry.NormalizeRect(OptDouble(p, "x"), OptDouble(p, "y"), OptDouble(p, "width"), OptDouble(p, "height"), null, displays, out targetDisplay);
            Rectangle px = OverlayGeometry.ToPixels(dip, targetDisplay);

            string initialJson = null;
            if (p.ContainsKey("data") && p["data"] != null) initialJson = json.Serialize(p["data"]);
            string windowId = "w" + (++webOverlaySeq);
            var ov = await CreateOverlayWindowAsync(windowId, ownerSlug, px, opacity, ct, page, url, initialJson, targetDisplay);
            return PageSnapshot(ov);
        }

        private void WireOverlayEvents(WebOverlayForm ov, string windowId, string ownerSlug)
        {
            ov.PageMessage += delegate(string dataJson) { OnPageMessage(windowId, ownerSlug, dataJson); };
            ov.PageReadyEvent += delegate { OnPageReady(windowId, ownerSlug); };
            ov.PageCloseRequest += delegate { OnPageCloseRequest(windowId); };
            ov.PageErrorEvent += delegate(string message) {
                OnPageError(windowId, ownerSlug, message);
                // 页面 ready 后 renderer 崩溃：与 OO 一样补发 onClosed(crashed) 并释放 owner，
                // 否则窗口/owner 会卡在已死 WebView2 上，onError 之后 onClosed 永远不到。
                if (ov.PageReady && !String.IsNullOrEmpty(message) && message.StartsWith("process-failed:", StringComparison.Ordinal)) {
                    try { ClosePageWindow(windowId, "crashed"); } catch { }
                }
            };
        }

        private void WriteOverlayEvent(string name, Dictionary<string, object> data)
        {
            try
            {
                var evt = new Dictionary<string, object> { { "event", name }, { "data", data } };
                lock (writeLock) { stdout.WriteLine(json.Serialize(evt)); }
            }
            catch { }
        }

        private void OnPageReady(string windowId, string ownerSlug)
        {
            WriteOverlayEvent("overlay.ready", new Dictionary<string, object> { { "ownerSlug", ownerSlug }, { "windowId", windowId } });
        }

        private void OnPageError(string windowId, string ownerSlug, string message)
        {
            WriteOverlayEvent("overlay.error", new Dictionary<string, object> { { "ownerSlug", ownerSlug }, { "windowId", windowId }, { "message", message == null ? "error" : message } });
        }

        private void OnPageCloseRequest(string windowId)
        {
            try { ClosePageWindow(windowId, "page"); } catch { }
        }

        private void OnPageMessage(string windowId, string ownerSlug, string dataJson)
        {
            try
            {
                var evt = new Dictionary<string, object> {
                    { "event", "overlay.message" },
                    { "data", new Dictionary<string, object> { { "dataJson", dataJson == null ? "null" : dataJson }, { "ownerSlug", ownerSlug }, { "windowId", windowId } } }
                };
                lock (writeLock) { stdout.WriteLine(json.Serialize(evt)); }
            }
            catch { }
        }

        private object ControlPageOverlay(string method, Dictionary<string, object> p)
        {
            object result = null;
            Exception error = null;
            form.Invoke((Action)(() =>
            {
                try { result = ControlPageOverlayOnUi(method, p); }
                catch (Exception ex) { error = ex; }
            }));
            if (error != null) throw new Exception(error.Message);
            return result;
        }

        private object ControlPageOverlayOnUi(string method, Dictionary<string, object> p)
        {
            if (ActivePageCount() == 0) throw new Exception("没有已打开的页面 overlay");
            var ov = ResolveSinglePageWindow(p);
            if (method == "overlay.updatePage")
            {
                if (p.ContainsKey("data")) ov.PostDataJson(json.Serialize(p["data"]));
                return PageSnapshot(ov);
            }
            if (method == "overlay.setBounds")
            {
                var displays = OverlayGeometry.ReadDisplays();
                OverlayDisplayInfo targetDisplay;
                RectangleF dip = OverlayGeometry.NormalizeRect(OptDouble(p, "x"), OptDouble(p, "y"), OptDouble(p, "width"), OptDouble(p, "height"), ov.GetBoundsDip(), displays, out targetDisplay);
                ov.SetOverlayBounds(dip, targetDisplay);
                return PageSnapshot(ov);
            }
            if (method == "overlay.setOpacity")
            {
                double v = p.ContainsKey("opacity") && p["opacity"] != null ? Convert.ToDouble(p["opacity"]) : 1.0;
                ov.SetOpacityValue(v);
                return PageSnapshot(ov);
            }
            throw new Exception("unknown overlay control: " + method);
        }

        private static double ToDoubleOr(Dictionary<string, object> p, string key, double fallback)
        {
            if (!p.ContainsKey(key) || p[key] == null) return fallback;
            try { double v = Convert.ToDouble(p[key]); return Double.IsNaN(v) || Double.IsInfinity(v) ? fallback : v; } catch { return fallback; }
        }

        private static double? OptDouble(Dictionary<string, object> p, string key)
        {
            if (!p.ContainsKey(key) || p[key] == null) return null;
            try { double v = Convert.ToDouble(p[key]); return (Double.IsNaN(v) || Double.IsInfinity(v)) ? (double?)null : v; } catch { return null; }
        }

        private static double Clamp(double v, double lo, double hi) { return Math.Max(lo, Math.Min(hi, v)); }

        private static int? ToInt(Dictionary<string, object> p, string key)
        {
            if (!p.ContainsKey(key) || p[key] == null) return null;
            return Convert.ToInt32(p[key]);
        }

        private void Write(Dictionary<string, object> response)
        {
            lock (writeLock) { stdout.WriteLine(json.Serialize(response)); }
        }
    }
}
