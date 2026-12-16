param([ValidateSet('count','close','focus')][string]$Action = 'count', [string]$Title = 'ExtraNCM 管理器', [int]$TimeoutMs = 4000)
$code = @'
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public class MgrWinCtl {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr l);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  public static int Count(string part) {
    int n = 0;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(256); GetWindowText(h, sb, 256);
      if (string.Equals(sb.ToString(), part, StringComparison.Ordinal)) n++;
      return true;
    }, IntPtr.Zero);
    return n;
  }
  public static void Close(string part) {
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(256); GetWindowText(h, sb, 256);
      if (string.Equals(sb.ToString(), part, StringComparison.Ordinal)) PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
  }
  public static int Focus(string part) {
    int n = 0;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(256); GetWindowText(h, sb, 256);
      if (!string.Equals(sb.ToString(), part, StringComparison.Ordinal)) return true;
      n++;
      if (GetForegroundWindow() == h) return false;
      if (IsIconic(h)) ShowWindow(h, 9);
      uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
      uint cur = GetCurrentThreadId();
      bool attached = fgThread != 0 && fgThread != cur && AttachThreadInput(fgThread, cur, true);
      try {
        BringWindowToTop(h);
        if (!SetForegroundWindow(h)) {
          SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
          SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
          BringWindowToTop(h);
          SetForegroundWindow(h);
        }
      } finally {
        if (attached) AttachThreadInput(fgThread, cur, false);
      }
      return false;
    }, IntPtr.Zero);
    return n;
  }
}
'@
Add-Type -TypeDefinition $code
if ($Action -eq 'count') { Write-Output ([MgrWinCtl]::Count($Title)); exit 0 }
if ($Action -eq 'focus') { [MgrWinCtl]::Focus($Title) | Out-Null; Write-Output ([MgrWinCtl]::Count($Title)); exit 0 }
[MgrWinCtl]::Close($Title)
$deadline = (Get-Date).AddMilliseconds($TimeoutMs)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 120
  if ([MgrWinCtl]::Count($Title) -eq 0) { break }
}
Start-Sleep -Milliseconds 250
Write-Output ([MgrWinCtl]::Count($Title))
