$ErrorActionPreference = 'SilentlyContinue'
"stopping debug instance..."
Get-Process cloudmusic -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
"starting client normally (no debug port)..."
Start-Process -FilePath 'C:\Program Files\Netease\CloudMusic\cloudmusic.exe'
Start-Sleep -Seconds 3
$t = Test-NetConnection -ComputerName 127.0.0.1 -Port 9223 -WarningAction SilentlyContinue
"port9223=" + $t.TcpTestSucceeded
"procs=" + ((Get-Process cloudmusic -ErrorAction SilentlyContinue | Measure-Object).Count)
