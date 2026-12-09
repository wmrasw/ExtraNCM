$ErrorActionPreference = 'SilentlyContinue'
"stopping existing client..."
Get-Process cloudmusic -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
"starting with debug port..."
Start-Process -FilePath 'C:\Program Files\Netease\CloudMusic\cloudmusic.exe' -ArgumentList '--remote-debugging-port=9223'
$ok = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 500
  $t = Test-NetConnection -ComputerName 127.0.0.1 -Port 9223 -WarningAction SilentlyContinue
  if ($t.TcpTestSucceeded) { $ok = $true; break }
}
"cdpReady=" + $ok
if ($ok) { try { (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:9223/json/version' -TimeoutSec 3).Content } catch { "http error: " + $_.Exception.Message } }
"procs=" + ((Get-Process cloudmusic -ErrorAction SilentlyContinue | Measure-Object).Count)
