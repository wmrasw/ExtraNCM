param([long]$Hwnd, [int]$X, [int]$Y)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class MW {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
}
"@
[MW]::SetWindowPos([IntPtr]$Hwnd, (New-Object IntPtr(-1)), $X, $Y, 0, 0, 0x1) | Out-Null
Write-Output ('moved to ' + $X + ',' + $Y)
