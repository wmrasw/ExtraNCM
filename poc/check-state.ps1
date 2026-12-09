$ErrorActionPreference = 'SilentlyContinue'
"== processes =="
Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'cloudmusic*' } | ForEach-Object {
  "{0} | {1} | {2}" -f $_.ProcessId, $_.Name, ($_.CommandLine -replace '\s+',' ').Substring(0, [Math]::Min(200, ($_.CommandLine -replace '\s+',' ').Length))
}
"== port 9223 =="
$t = Test-NetConnection -ComputerName 127.0.0.1 -Port 9223 -WarningAction SilentlyContinue
"tcp: " + $t.TcpTestSucceeded
if ($t.TcpTestSucceeded) {
  try { (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:9223/json/version' -TimeoutSec 3).Content } catch { "http error: " + $_.Exception.Message }
}
"== port 9222 =="
$t2 = Test-NetConnection -ComputerName 127.0.0.1 -Port 9222 -WarningAction SilentlyContinue
"tcp: " + $t2.TcpTestSucceeded
