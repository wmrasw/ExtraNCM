$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'"
foreach ($p in $procs) { Write-Output ($p.ProcessId.ToString() + ' | ' + $p.CommandLine) }
