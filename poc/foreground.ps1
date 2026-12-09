$ws = New-Object -ComObject WScript.Shell
$sig = '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid); [DllImport("user32.dll")] public static extern int GetWindowText(System.IntPtr h, System.Text.StringBuilder sb, int n);'
$t = Add-Type -MemberDefinition $sig -Name FG -Namespace Win -PassThru
$h = [Win.FG]::GetForegroundWindow()
$pid2 = 0
[Win.FG]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
$sb = New-Object System.Text.StringBuilder 256
[Win.FG]::GetWindowText($h, $sb, 256) | Out-Null
try { $p = Get-Process -Id $pid2; $name = $p.ProcessName } catch { $name = '?' }
Write-Output ('hwnd=' + $h + ' pid=' + $pid2 + ' proc=' + $name + ' title=' + $sb.ToString())
