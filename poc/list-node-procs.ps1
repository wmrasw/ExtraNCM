Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ForEach-Object {
  $_.ProcessId.ToString() + ' | ' + $_.CreationDate + ' | ' + $_.CommandLine
}
