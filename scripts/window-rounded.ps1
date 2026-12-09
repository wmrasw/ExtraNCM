param([int]$Enable = 1)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DwmRoundedProbe {
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);
}
"@
$proc = Get-Process cloudmusic | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $proc) {
  [ordered]@{ ok = $false; error = '找不到网易云音乐窗口' } | ConvertTo-Json -Compress
  exit 0
}
$hwnd = [IntPtr]$proc.MainWindowHandle
$value = if ($Enable -eq 1) { 2 } else { 1 }
$hr = [DwmRoundedProbe]::DwmSetWindowAttribute($hwnd, 33, [ref]$value, 4)
[ordered]@{ ok = ($hr -eq 0); hresult = $hr; hwnd = $hwnd.ToInt64(); enabled = ($Enable -eq 1) } | ConvertTo-Json -Compress
