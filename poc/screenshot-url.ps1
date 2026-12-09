param([string]$Url, [string]$Out)
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { Write-Error 'edge not found'; exit 2 }
& $edge --headless=new --disable-gpu --no-first-run --no-default-browser-check --window-size=1280,900 --virtual-time-budget=6000 --screenshot=$Out $Url | Out-Null
