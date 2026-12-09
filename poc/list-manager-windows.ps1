$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' or Name='chrome.exe'" | Where-Object { $_.CommandLine -match '/ui/\?token=' }
foreach ($p in $procs) { Write-Output ($p.ProcessId.ToString() + ' | ' + $p.CommandLine) }
if (-not $procs) { Write-Output 'none' }
