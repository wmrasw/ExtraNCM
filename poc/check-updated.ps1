$ErrorActionPreference = 'SilentlyContinue'
$p = Get-Process cloudmusic -ErrorAction SilentlyContinue
"procs=" + (($p | Measure-Object).Count)
$exe = 'C:\Program Files\Netease\CloudMusic\cloudmusic.exe'
if (Test-Path $exe) { "exeVersion=" + (Get-Item $exe).VersionInfo.FileVersion; "exeMtime=" + (Get-Item $exe).LastWriteTime }
$t = Test-NetConnection -ComputerName 127.0.0.1 -Port 9223 -WarningAction SilentlyContinue
"port9223=" + $t.TcpTestSucceeded
if ($t.TcpTestSucceeded) {
  try { (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:9223/json/version' -TimeoutSec 3).Content } catch { "http error: " + $_.Exception.Message }
}
