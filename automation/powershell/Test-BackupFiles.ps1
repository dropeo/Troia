# Self-test for Backup-Files.ps1: full -> incremental -> differential -> incremental, restore, compare with the source,
# then corrupt a point (restore must stop with exit 2) and check retention.
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'Backup-Files.ps1'
$d = Join-Path ([IO.Path]::GetTempPath()) ("bf-" + [guid]::NewGuid()); $src = "$d\src"; $repo = "$d\repo"
New-Item -ItemType Directory -Force "$src\docs" | Out-Null
'one' | Set-Content "$src\docs\a.txt"; 'two' | Set-Content "$src\b.txt"
function Run($mode, $extra = @{}) { & powershell -NoProfile -ExecutionPolicy Bypass -File $script -Mode $mode -Source $src -Repository $repo @extra | Out-Host; $LASTEXITCODE }
function Hashes($root) { Get-ChildItem $root -Recurse -File | ForEach-Object { "$($_.FullName.Substring($root.Length)) $((Get-FileHash $_.FullName).Hash)" } | Sort-Object }

Run Full | Out-Null; Start-Sleep 1
'three' | Set-Content "$src\c.txt"; Run Incremental | Out-Null; Start-Sleep 1
'more' | Add-Content "$src\docs\a.txt"; Remove-Item "$src\b.txt"; Run Differential | Out-Null; Start-Sleep 1
'four' | Set-Content "$src\d.txt"; Run Incremental | Out-Null
& powershell -NoProfile -ExecutionPolicy Bypass -File $script -Mode Restore -Repository $repo -Target "$d\out" | Out-Host
$ok = $true
if (Compare-Object (Hashes $src) (Hashes "$d\out")) { Write-Host 'FAIL: restore differs from source' -ForegroundColor Red; $ok = $false } else { Write-Host 'PASS: restore identical to source' -ForegroundColor Green }

Add-Content (Get-ChildItem "$repo\chain-*\03-incremental.zip").FullName 'x'
& powershell -NoProfile -ExecutionPolicy Bypass -File $script -Mode Restore -Repository $repo -Target "$d\out2" | Out-Null
if ($LASTEXITCODE -eq 2) { Write-Host 'PASS: corruption detected (exit 2)' -ForegroundColor Green } else { Write-Host "FAIL: exit $LASTEXITCODE" -ForegroundColor Red; $ok = $false }

Start-Sleep 1; Run Full | Out-Null; Start-Sleep 1; Run Full | Out-Null
if (@(Get-ChildItem $repo -Directory).Count -eq 2) { Write-Host 'PASS: retention kept 2 chains' -ForegroundColor Green } else { Write-Host 'FAIL: retention' -ForegroundColor Red; $ok = $false }
Remove-Item $d -Recurse -Force
if ($ok) { exit 0 } else { exit 1 }
