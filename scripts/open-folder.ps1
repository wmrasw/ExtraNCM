param([string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class FolderFocus {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  public static bool Focus(long handle) {
    IntPtr found = new IntPtr(handle);
    if (found == IntPtr.Zero) return false;
    uint pid = 0;
    uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    uint myThread = GetCurrentThreadId();
    bool attached = false;
    try {
      if (fgThread != 0 && fgThread != myThread) attached = AttachThreadInput(myThread, fgThread, true);
      ShowWindow(found, 9);
      BringWindowToTop(found);
      return SetForegroundWindow(found);
    } finally {
      if (attached) AttachThreadInput(myThread, fgThread, false);
    }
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
  [FolderFocus]::Focus($hwnd) | Out-Null
  Write-Output ('{"ok":true,"via":"existing","hwnd":' + $hwnd + '}')
  exit 0
}
$shell.Open($Path)
Start-Sleep -Milliseconds 600
$hwnd = Find-Hwnd $shell $target
if ($hwnd -ne 0) {
  [FolderFocus]::Focus($hwnd) | Out-Null
  Write-Output ('{"ok":true,"via":"shellcom","hwnd":' + $hwnd + '}')
} else {
  Write-Output '{"ok":false,"via":"shellcom","error":"窗口未找到"}'
}
