$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -match '--app=' }
Write-Output ('appcount=' + @($procs).Count)
foreach ($p in $procs) { Write-Output ($p.ProcessId.ToString() + ' | ' + $p.CommandLine) }
