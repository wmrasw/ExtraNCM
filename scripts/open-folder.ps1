param([string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class FolderFocus {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  public static long[] Cabinets() {
    var list = new List<long>();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (IsWindowVisible(h)) {
        var cls = new StringBuilder(128);
        GetClassName(h, cls, 128);
        if (cls.ToString() == "CabinetWClass") list.Add(h.ToInt64());
      }
      return true;
    }, IntPtr.Zero);
    return list.ToArray();
  }
  public static bool Focus(long handle) {
    IntPtr found = new IntPtr(handle);
    if (found == IntPtr.Zero) return false;
    for (int attempt = 0; attempt < 3; attempt++) {
      if (GetForegroundWindow() == found) return true;
      uint pid = 0;
      uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
      uint myThread = GetCurrentThreadId();
      bool attached = false;
      try {
        if (fgThread != 0 && fgThread != myThread) attached = AttachThreadInput(myThread, fgThread, true);
        ShowWindow(found, 9);
        BringWindowToTop(found);
        bool ok = SetForegroundWindow(found);
        if (!ok) {
          // 后台权限不足时先置顶一次再恢复，让窗口压在管理器之上并被激活。
          SetWindowPos(found, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
          SetWindowPos(found, new IntPtr(-2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
          BringWindowToTop(found);
          SetForegroundWindow(found);
        }
      } finally {
        if (attached) AttachThreadInput(myThread, fgThread, false);
      }
      if (GetForegroundWindow() == found) return true;
      System.Threading.Thread.Sleep(120);
    }
    return false;
  }
}
"@
function Normalize-Path([string]$p) {
  try { return [System.IO.Path]::GetFullPath($p).TrimEnd('\') } catch { return $p.TrimEnd('\') }
}
$target = Normalize-Path $Path
$shell = New-Object -ComObject Shell.Application
function Find-Hwnd($sh, [string]$want) {
  try {
    foreach ($w in $sh.Windows()) {
      try {
        $p = $w.Document.Folder.Self.Path
        if ($p -and ((Normalize-Path $p) -ieq $want)) { return [long]$w.HWND }
      } catch { }
    }
  } catch { }
  return [long]0
}
$hwnd = Find-Hwnd $shell $target
if ($hwnd -ne 0) {
  $focused = [FolderFocus]::Focus($hwnd)
  Write-Output ('{"ok":true,"via":"existing","hwnd":' + $hwnd + ',"focused":' + $focused.ToString().ToLower() + '}')
  exit 0
}
$before = @([FolderFocus]::Cabinets())
Start-Process -FilePath 'explorer.exe' -ArgumentList ('"' + $Path + '"') | Out-Null
# Explorer 冷启动可能超过 600ms；轮询等待窗口出现，找到后置前再返回（避免过早回退导致窗口在管理器后面）。
$deadline = [DateTime]::UtcNow.AddMilliseconds(6000)
$hwnd = 0
$via = 'shellcom'
while ([DateTime]::UtcNow -lt $deadline) {
  Start-Sleep -Milliseconds 150
  # 新开的 Explorer 窗口按 HWND 快照找（不依赖 Shell.Application 的懒枚举/标题文本）。
  foreach ($h in [FolderFocus]::Cabinets()) {
    if ($before -notcontains $h) { $hwnd = [long]$h; $via = 'newwindow'; break }
  }
  if ($hwnd -ne 0) { break }
  # 若 Explorer 复用了已有窗口或标签页，则按路径查 Shell.Windows。
  $scan = New-Object -ComObject Shell.Application
  $hwnd = Find-Hwnd $scan $target
  if ($hwnd -ne 0) { break }
}
if ($hwnd -ne 0) {
  $focused = [FolderFocus]::Focus($hwnd)
  Write-Output ('{"ok":true,"via":"' + $via + '","hwnd":' + $hwnd + ',"focused":' + $focused.ToString().ToLower() + '}')
} else {
  Write-Output '{"ok":false,"via":"shellcom","error":"窗口未找到"}'
}
