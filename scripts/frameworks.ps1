param([switch]$Kill, [int]$Keep = 0)
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
  $cmd = $_.CommandLine
  if (-not $cmd) { return $false }
  return ($cmd -match '^\s*("[^"]*node\.exe"|node\.exe|node)\s+src[/\\]main\.mjs')
}
if ($Kill) {
  foreach ($p in $procs) {
    if ($p.ProcessId -ne $Keep) {
      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
      Write-Output ('killed ' + $p.ProcessId)
    }
  }
} else {
  foreach ($p in $procs) { Write-Output $p.ProcessId }
}
