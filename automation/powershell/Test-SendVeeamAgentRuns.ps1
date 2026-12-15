# Self-test for Send-VeeamAgentRuns.ps1: parses real Veeam Agent event texts, then runs a dry run (no Veeam on CI: must exit 0).
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Send-VeeamAgentRuns.ps1')
$ok = $true
function Check($name, $cond) { if ($cond) { Write-Host "PASS: $name" -ForegroundColor Green } else { Write-Host "FAIL: $name" -ForegroundColor Red; $script:ok = $false } }

$r = ConvertFrom-VeeamText "Veeam Agent 'Teste-Troia' finished with Success.`r`nJob details: Backup has been created."
Check 'success parsed' ($r.job -eq 'Teste-Troia' -and $r.result -eq 'SUCCESS' -and $r.details -eq 'Backup has been created.')
$r = ConvertFrom-VeeamText "Veeam Agent 'Daily docs' finished with Failed.`r`nJob details: Cannot open $env:USERPROFILE\secret.txt"
Check 'failure parsed, profile masked' ($r.result -eq 'FAILED' -and $r.details -like '*%USERPROFILE%*' -and $r.details -notlike "*$env:USERPROFILE*")
Check 'warning parsed' ((ConvertFrom-VeeamText "Veeam Agent 'X' finished with Warning.").result -eq 'WARNING')
Check 'other events ignored' ($null -eq (ConvertFrom-VeeamText "'pc' restore point has been created."))

& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'Send-VeeamAgentRuns.ps1') -DryRun | Out-Host
Check 'dry run exits 0' ($LASTEXITCODE -eq 0)
if ($ok) { exit 0 } else { exit 1 }
