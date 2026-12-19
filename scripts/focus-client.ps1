param([string]$ProcessName = 'cloudmusic')

$code = @'
using System;
using System.Text;
using System.Collections;
using System.Runtime.InteropServices;
public class WinFocus {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  public static bool Focus(IntPtr h) {
    if (h == IntPtr.Zero) return false;
    if (GetForegroundWindow() == h) return true;
    if (IsIconic(h) || !IsWindowVisible(h)) ShowWindow(h, 9);
    IntPtr fg = GetForegroundWindow();
    uint fgPid; uint fgThread = GetWindowThreadProcessId(fg, out fgPid);
    uint cur = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != cur && AttachThreadInput(fgThread, cur, true);
    try {
      SetWindowPos(h, IntPtr.Zero, 0, 0, 0, 0, 0x1 | 0x2 | 0x40);
      BringWindowToTop(h);
      if (!SetForegroundWindow(h)) {
        SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x1 | 0x2 | 0x40);
        SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x1 | 0x2 | 0x40);
        BringWindowToTop(h);
        SetForegroundWindow(h);
      }
    } finally {
      if (attached) AttachThreadInput(fgThread, cur, false);
    }
    return true;
  }
}
'@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Windows.Forms
$procs = @(Get-Process $ProcessName -ErrorAction SilentlyContinue)
$ids = @{}
foreach ($p in $procs) { $ids[[int]$p.Id] = $true }
$wins = New-Object System.Collections.ArrayList
$cb = [WinFocus+EnumWindowsProc]{
  param($h,$l)
  $pid2 = 0
  [void][WinFocus]::GetWindowThreadProcessId($h, [ref]$pid2)
  if ($ids.ContainsKey([int]$pid2)) {
    $cls = New-Object System.Text.StringBuilder 256
    [void][WinFocus]::GetClassName($h, $cls, 256)
    $txt = New-Object System.Text.StringBuilder 256
    [void][WinFocus]::GetWindowText($h, $txt, 256)
    [void]$wins.Add([pscustomobject]@{ H=$h; Pid=$pid2; Class=$cls.ToString(); Title=$txt.ToString() })
  }
  return $true
}
[void][WinFocus]::EnumWindows($cb, [IntPtr]::Zero)
$wantedClass = if ($ProcessName -eq 'open-orpheus') { 'Chrome_WidgetWin_1' } else { 'OrpheusBrowserHost' }
$main = $wins | Where-Object { $_.Class -eq $wantedClass -and $_.Title } | Select-Object -First 1
if (-not $main) { $main = $wins | Where-Object { $_.Class -ne 'DesktopLyrics' -and $_.Title } | Select-Object -First 1 }
if (-not $main) { Write-Output ('not found wins=' + $wins.Count); $wins | Format-Table -AutoSize | Out-String -Width 200 | Write-Output; exit 1 }
$ok = [WinFocus]::Focus($main.H)
Start-Sleep -Milliseconds 600
Write-Output ('focused ' + $main.Pid + ' hwnd=' + $main.H + ' class=' + $main.Class + ' title=' + $main.Title + ' ok=' + $ok)