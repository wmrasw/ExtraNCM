using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace ExtraNCMHelper
{
    internal sealed class OverlayDisplayInfo
    {
        public Rectangle BoundsPx;
        public Rectangle WorkAreaPx;
        public int Dpi;
        public bool Primary;
        public RectangleF BoundsDip;
        public RectangleF WorkAreaDip;
    }

    // DIP 坐标系说明：helper 在 per-monitor-v2 DPI awareness 下拿到的是物理像素显示器矩形。
    // 为了和 Electron screen（DIP）常见布局对齐：以主屏 DIP 原点为 0，其余显示器沿物理相邻边
    // 以父显示器 DPI 衔接布局（主屏为根）。复杂非对齐/跨屏布局仍是 best-effort。
    internal static class OverlayGeometry
    {
        private struct POINT { public int X; public int Y; }
        private const uint MONITOR_DEFAULTTONEAREST = 2;
        [DllImport("user32.dll")] private static extern IntPtr MonitorFromPoint(POINT pt, uint flags);
        [DllImport("shcore.dll")] private static extern int GetDpiForMonitor(IntPtr hmon, int dpiType, out uint dpiX, out uint dpiY);

        public static List<OverlayDisplayInfo> ReadDisplays()
        {
            var list = new List<OverlayDisplayInfo>();
            try
            {
                foreach (Screen s in Screen.AllScreens)
                {
                    int dpi = 0;
                    try
                    {
                        var p = new POINT { X = s.Bounds.X + s.Bounds.Width / 2, Y = s.Bounds.Y + s.Bounds.Height / 2 };
                        IntPtr hmon = MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST);
                        uint dx, dy;
                        if (hmon != IntPtr.Zero && GetDpiForMonitor(hmon, 0, out dx, out dy) == 0 && dx >= 96) dpi = (int)Math.Round((double)dx);
                    }
                    catch { }
                    if (dpi <= 0) dpi = WebOverlayForm.GetSystemDpi();
                    list.Add(new OverlayDisplayInfo { BoundsPx = s.Bounds, WorkAreaPx = s.WorkingArea, Dpi = dpi, Primary = s.Primary });
                }
            }
            catch { }
            if (list.Count == 0)
            {
                Rectangle b = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.Bounds : new Rectangle(0, 0, 1920, 1080);
                Rectangle w = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.WorkingArea : b;
                list.Add(new OverlayDisplayInfo { BoundsPx = b, WorkAreaPx = w, Dpi = WebOverlayForm.GetSystemDpi(), Primary = true });
            }
            BuildDipLayout(list);
            return list;
        }

        private static void BuildDipLayout(List<OverlayDisplayInfo> displays)
        {
            var primary = displays.Find(delegate (OverlayDisplayInfo d) { return d.Primary; });
            if (primary == null) primary = displays[0];
            primary.BoundsDip = new RectangleF(0, 0, primary.BoundsPx.Width / (primary.Dpi / 96f), primary.BoundsPx.Height / (primary.Dpi / 96f));
            SetWorkDip(primary);

            var placed = new List<OverlayDisplayInfo> { primary };
            var pending = new List<OverlayDisplayInfo>();
            foreach (var d in displays) if (!Object.ReferenceEquals(d, primary)) pending.Add(d);
            while (pending.Count > 0)
            {
                bool any = false;
                for (int i = 0; i < pending.Count; i++)
                {
                    var child = pending[i];
                    OverlayDisplayInfo hit = null;
                    int side = 0;
                    foreach (var parent in placed)
                    {
                        int overlapY = Math.Min(parent.BoundsPx.Bottom, child.BoundsPx.Bottom) - Math.Max(parent.BoundsPx.Top, child.BoundsPx.Top);
                        int overlapX = Math.Min(parent.BoundsPx.Right, child.BoundsPx.Right) - Math.Max(parent.BoundsPx.Left, child.BoundsPx.Left);
                        if (child.BoundsPx.Left == parent.BoundsPx.Right && overlapY > 0) { hit = parent; side = 1; break; }
                        if (child.BoundsPx.Right == parent.BoundsPx.Left && overlapY > 0) { hit = parent; side = 2; break; }
                        if (child.BoundsPx.Top == parent.BoundsPx.Bottom && overlapX > 0) { hit = parent; side = 3; break; }
                        if (child.BoundsPx.Bottom == parent.BoundsPx.Top && overlapX > 0) { hit = parent; side = 4; break; }
                    }
                    if (hit == null) continue;
                    float scale = hit.Dpi / 96f;
                    float cw = child.BoundsPx.Width / (child.Dpi / 96f);
                    float ch = child.BoundsPx.Height / (child.Dpi / 96f);
                    float dx, dy;
                    if (side == 1) { dx = hit.BoundsDip.Right; dy = hit.BoundsDip.Top + (float)((child.BoundsPx.Top - hit.BoundsPx.Top) / scale); }
                    else if (side == 2) { dx = hit.BoundsDip.Left - cw; dy = hit.BoundsDip.Top + (float)((child.BoundsPx.Top - hit.BoundsPx.Top) / scale); }
                    else if (side == 3) { dx = hit.BoundsDip.Left + (float)((child.BoundsPx.Left - hit.BoundsPx.Left) / scale); dy = hit.BoundsDip.Bottom; }
                    else { dx = hit.BoundsDip.Left + (float)((child.BoundsPx.Left - hit.BoundsPx.Left) / scale); dy = hit.BoundsDip.Top - ch; }
                    child.BoundsDip = new RectangleF(dx, dy, cw, ch);
                    SetWorkDip(child);
                    placed.Add(child);
                    pending.RemoveAt(i);
                    i--;
                    any = true;
                }
                if (!any) break;
            }
            foreach (var child in pending)
            {
                float scale = primary.Dpi / 96f;
                child.BoundsDip = new RectangleF(
                    primary.BoundsDip.X + (child.BoundsPx.X - primary.BoundsPx.X) / scale,
                    primary.BoundsDip.Y + (child.BoundsPx.Y - primary.BoundsPx.Y) / scale,
                    child.BoundsPx.Width / (child.Dpi / 96f),
                    child.BoundsPx.Height / (child.Dpi / 96f));
                SetWorkDip(child);
            }
        }

        private static void SetWorkDip(OverlayDisplayInfo d)
        {
            float scale = d.Dpi / 96f;
            d.WorkAreaDip = new RectangleF(
                d.BoundsDip.X + (d.WorkAreaPx.X - d.BoundsPx.X) / scale,
                d.BoundsDip.Y + (d.WorkAreaPx.Y - d.BoundsPx.Y) / scale,
                d.WorkAreaPx.Width / scale,
                d.WorkAreaPx.Height / scale);
        }

        private static double Dist2(RectangleF r, double x, double y)
        {
            double dx = 0, dy = 0;
            if (x < r.Left) dx = r.Left - x; else if (x > r.Right) dx = x - r.Right;
            if (y < r.Top) dy = r.Top - y; else if (y > r.Bottom) dy = y - r.Bottom;
            return dx * dx + dy * dy;
        }

        public static OverlayDisplayInfo FindDisplayForPoint(double x, double y, List<OverlayDisplayInfo> displays)
        {
            OverlayDisplayInfo best = null; double bestD = double.MaxValue;
            foreach (var d in displays) { double dd = Dist2(d.BoundsDip, x, y); if (dd < bestD) { bestD = dd; best = d; } }
            if (best == null) best = displays[0];
            return best;
        }

        public static RectangleF NormalizeRect(double? x, double? y, double? width, double? height, RectangleF? current, List<OverlayDisplayInfo> displays, out OverlayDisplayInfo target)
        {
            if (displays == null || displays.Count == 0) throw new Exception("没有可用显示器");
            bool hasPoint = x.HasValue || y.HasValue;
            double baseX = x.HasValue ? x.Value : (current.HasValue ? current.Value.X : 0);
            double baseY = y.HasValue ? y.Value : (current.HasValue ? current.Value.Y : 0);
            if (hasPoint) target = FindDisplayForPoint(baseX, baseY, displays);
            else if (current.HasValue) target = FindDisplayForPoint(current.Value.X + current.Value.Width / 2.0, current.Value.Y + current.Value.Height / 2.0, displays);
            else target = displays.Find(delegate (OverlayDisplayInfo d) { return d.Primary; });
            if (target == null) target = displays[0];
            RectangleF area = target.WorkAreaDip;
            double curW = current.HasValue ? current.Value.Width : 480;
            double curH = current.HasValue ? current.Value.Height : 140;
            double w = Math.Round(Clamp(width.HasValue ? WidthOr(width.Value, curW) : curW, 120, Math.Min(4096, area.Width)));
            double h = Math.Round(Clamp(height.HasValue ? HeightOr(height.Value, curH) : curH, 60, Math.Min(4096, area.Height)));
            double nx = x.HasValue ? x.Value : (current.HasValue ? current.Value.X : area.X + (area.Width - w) / 2.0);
            double ny = y.HasValue ? y.Value : (current.HasValue ? current.Value.Y : area.Y + area.Height - h - 60);
            nx = Math.Round(Clamp(nx, area.X, area.X + Math.Max(0, area.Width - w)));
            ny = Math.Round(Clamp(ny, area.Y, area.Y + Math.Max(0, area.Height - h)));
            return new RectangleF((float)nx, (float)ny, (float)w, (float)h);
        }

        private static double WidthOr(double value, double fallback) { return double.IsNaN(value) || double.IsInfinity(value) ? fallback : value; }
        private static double HeightOr(double value, double fallback) { return double.IsNaN(value) || double.IsInfinity(value) ? fallback : value; }
        private static double Clamp(double v, double lo, double hi) { return Math.Max(lo, Math.Min(hi, v)); }

        public static Rectangle ToPixels(RectangleF dip, OverlayDisplayInfo d)
        {
            float scale = d.Dpi / 96f;
            return new Rectangle(
                (int)Math.Round(d.BoundsPx.X + (dip.X - d.BoundsDip.X) * scale),
                (int)Math.Round(d.BoundsPx.Y + (dip.Y - d.BoundsDip.Y) * scale),
                (int)Math.Round(dip.Width * scale),
                (int)Math.Round(dip.Height * scale));
        }

        public static RectangleF ToDip(Rectangle px, OverlayDisplayInfo d)
        {
            float scale = d.Dpi / 96f;
            return new RectangleF(d.BoundsDip.X + (px.X - d.BoundsPx.X) / scale, d.BoundsDip.Y + (px.Y - d.BoundsPx.Y) / scale, px.Width / scale, px.Height / scale);
        }

        public static string SelfTestJson()
        {
            var cases = new List<object>();
            var single = new List<OverlayDisplayInfo> { Make(0, 0, 2560, 1600, 0, 0, 2560, 1528, 144, true) };
            AddCase(cases, "single-150", single, 100, 100, 720, 230, null);
            var right = new List<OverlayDisplayInfo> { Make(0, 0, 1920, 1080, 0, 0, 1920, 1040, 144, true), Make(1920, 0, 1920, 1080, 1920, 0, 1920, 1040, 96, false) };
            AddCase(cases, "right-150-to-100", right, 1400, 100, 720, 230, null);
            var mixed = new List<OverlayDisplayInfo> { Make(0, 0, 1920, 1080, 0, 0, 1920, 1040, 96, true), Make(1920, 0, 3840, 2160, 1920, 0, 3840, 2120, 144, false) };
            AddCase(cases, "right-100-to-150", mixed, 2200, 100, 720, 230, null);
            var left = new List<OverlayDisplayInfo> { Make(0, 0, 1920, 1080, 0, 0, 1920, 1040, 144, true), Make(-1920, 0, 1920, 1080, -1920, 0, 1920, 1040, 96, false) };
            AddCase(cases, "left-100-of-150", left, -1800, 100, 720, 230, null);
            var above = new List<OverlayDisplayInfo> { Make(0, 0, 1920, 1080, 0, 0, 1920, 1040, 144, true), Make(0, -1080, 1920, 1080, 0, -1080, 1920, 1040, 96, false) };
            AddCase(cases, "above-100-of-150", above, 100, -500, 720, 230, null);
            AddCase(cases, "clamp-to-right", right, 5000, 100, 5000, 230, null);
            var js = new JavaScriptSerializer();
            return js.Serialize(cases);
        }

        private static OverlayDisplayInfo Make(int bx, int by, int bw, int bh, int wx, int wy, int ww, int wh, int dpi, bool primary)
        {
            return new OverlayDisplayInfo { BoundsPx = new Rectangle(bx, by, bw, bh), WorkAreaPx = new Rectangle(wx, wy, ww, wh), Dpi = dpi, Primary = primary };
        }

        private static void AddCase(List<object> cases, string name, List<OverlayDisplayInfo> displays, double? x, double? y, double? w, double? h, RectangleF? current)
        {
            BuildDipLayout(displays);
            OverlayDisplayInfo target;
            RectangleF dip = NormalizeRect(x, y, w, h, current, displays, out target);
            Rectangle px = ToPixels(dip, target);
            cases.Add(new Dictionary<string, object> {
                { "name", name }, { "targetDpi", target.Dpi }, { "targetPrimary", target.Primary },
                { "dip", new double[] { Math.Round(dip.X, 2), Math.Round(dip.Y, 2), Math.Round(dip.Width, 2), Math.Round(dip.Height, 2) } },
                { "px", new int[] { px.X, px.Y, px.Width, px.Height } }
            });
        }
    }
}
