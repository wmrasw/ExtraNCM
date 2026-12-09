$ErrorActionPreference = 'SilentlyContinue'
"manager edge processes:"
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'manager-browser' } | ForEach-Object { "pid " + $_.ProcessId + " " + $_.Name }
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'manager-browser' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 1
"after cleanup:"
(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'manager-browser' } | Measure-Object).Count
