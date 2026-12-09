Add-Type @"
using System;
using System.Runtime.InteropServices;
public class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
$keys = @(17, 18, 16, 77)
foreach ($k in $keys) { [K]::keybd_event([byte]$k, 0, 0, [UIntPtr]::Zero) }
Start-Sleep -Milliseconds 100
[K]::keybd_event(77, 0, 2, [UIntPtr]::Zero)
[K]::keybd_event(16, 0, 2, [UIntPtr]::Zero)
[K]::keybd_event(18, 0, 2, [UIntPtr]::Zero)
[K]::keybd_event(17, 0, 2, [UIntPtr]::Zero)
Write-Output 'sent'
