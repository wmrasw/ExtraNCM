param([int]$Port = 0)
$script = Join-Path $PSScriptRoot 'manager-window.ps1'
& $script -Action close
