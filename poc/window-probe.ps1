param([long]$Hwnd, [int]$TargetPid)
Add-Type -AssemblyName System.Drawing
$code = @"
using System;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Imaging;
public class WP {
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  public static string Info(IntPtr h) { int ex = GetWindowLong(h, -20); return "ex=0x" + ex.ToString("X") + " topmost=" + ((ex & 0x8) != 0) + " layered=" + ((ex & 0x80000) != 0) + " transparent=" + ((ex & 0x20) != 0); }
  public static bool Topmost(IntPtr h, int x, int y, int w, int hh) { return SetWindowPos(h, new IntPtr(-1), x, y, w, hh, 0x40); }
  public static void Capture(IntPtr h, string path, int w, int hh) {
    using (var bmp = new Bitmap(w, hh)) {
      using (var g = Graphics.FromImage(bmp)) {
        IntPtr hdc = g.GetHdc();
        PrintWindow(h, hdc, 0);
        g.ReleaseHdc(hdc);
      }
      bmp.Save(path, ImageFormat.Png);
    }
  }
}
"@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
$h = [IntPtr]$Hwnd
Write-Output ("before: " + [WP]::Info($h))
Write-Output ("topmost call: " + [WP]::Topmost($h, 60, 60, 700, 120))
Start-Sleep -Milliseconds 300
Write-Output ("after: " + [WP]::Info($h))
[WP]::Capture($h, (Join-Path (Get-Location) 'poc\artifacts\overlay-print.png'), 700, 120)
Write-Output 'print captured'
$proc = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
if ($proc) { Write-Output ("helper session=" + $proc.SessionId) }
$exp = Get-Process -Name explorer -ErrorAction SilentlyContinue | Select-Object -First 1
if ($exp) { Write-Output ("explorer session=" + $exp.SessionId) }
