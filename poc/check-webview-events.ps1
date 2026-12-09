$start=(Get-Date).AddHours(-6)
Get-WinEvent -FilterHashtable @{LogName='Application'; StartTime=$start} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'msedgewebview2|ExtraNCMManager' } | Select-Object -First 20 | ForEach-Object {
  $m=($_.Message -replace '\s+',' '); if($m.Length -gt 400){$m=$m.Substring(0,400)}
  Write-Output ($_.TimeCreated.ToString('s') + ' id=' + $_.Id + ' ' + $_.ProviderName + ' | ' + $m)
}
