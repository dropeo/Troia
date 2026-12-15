<#
.SYNOPSIS
  File backup for Windows: full, incremental and differential restore points, retention and SHA-256 checks.

.DESCRIPTION
  Each restore point is a ZIP with the files that changed plus a manifest of every file present at that moment
  (path, size, last write time). The manifest is what lets a restore remove files that were deleted.
    Full          all files
    Incremental   files changed since the previous point (small and fast, but a restore needs every point)
    Differential  files changed since the full (grows each day, but a restore needs only full + latest differential)
  Restore = full + latest differential + the incrementals after it, each verified with SHA-256 before use.
  Exit codes: 0 ok, 1 bad arguments, 2 checksum mismatch, 3 nothing to restore / no full yet.
  Optional: with SHIELD_URL and SHIELD_AGENT_KEY set, every run (success or failure) is reported to
  CyberShield's Automation Center. A reporting failure never changes the backup's own result.

.EXAMPLE
  .\Backup-Files.ps1 -Mode Full -Source C:\Data -Repository E:\Backups
  .\Backup-Files.ps1 -Mode Incremental -Source C:\Data -Repository E:\Backups
  .\Backup-Files.ps1 -Mode Restore -Repository E:\Backups -Target C:\Restore
#>
param(
    [Parameter(Mandatory)][ValidateSet('Full', 'Incremental', 'Differential', 'Restore')][string]$Mode,
    [string]$Source,
    [Parameter(Mandatory)][string]$Repository,
    [string]$Target,
    [ValidateRange(1, 100)][int]$KeepChains = 2
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$script:started = Get-Date
$script:files = 0; $script:bytes = 0; $script:message = ''

# Sends the run result to CyberShield (if configured) and exits with the script's own code
function Stop-Run([int]$code, [string]$message) {
    if ($message) { $script:message = $message }
    if ($env:SHIELD_URL -and $env:SHIELD_AGENT_KEY) {
        $body = @{ host = $env:COMPUTERNAME; script = 'Backup-Files.ps1'; mode = $Mode.ToLower(); exitCode = $code
                   files = $script:files; bytes = $script:bytes; durationSec = [math]::Round(((Get-Date) - $script:started).TotalSeconds, 2)
                   message = $script:message } | ConvertTo-Json
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
            Invoke-RestMethod -Method Post -Uri ($env:SHIELD_URL.TrimEnd('/') + '/api/automation/runs') -Body $body `
                -ContentType 'application/json' -Headers @{ 'X-Agent-Key' = $env:SHIELD_AGENT_KEY } -TimeoutSec 10 | Out-Null
        } catch { Write-Warning "Could not report the run: $($_.Exception.Message)" }
    }
    exit $code
}

function Write-Log($text) {
    $line = "$((Get-Date).ToUniversalTime().ToString('s'))Z $text"
    Add-Content -Path (Join-Path $Repository 'backup.log') -Value $line
    Write-Host $line
}

# Current state of the source: relative path -> "size|lastWriteUtcTicks"
function Get-State($root) {
    $state = @{}
    $prefix = (Resolve-Path $root).Path.TrimEnd('\') + '\'
    Get-ChildItem -Path $root -Recurse -File | ForEach-Object {
        $state[$_.FullName.Substring($prefix.Length)] = "$($_.Length)|$($_.LastWriteTimeUtc.Ticks)"
    }
    $state
}

function Read-Manifest($file) {
    $h = @{}
    (Get-Content $file -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $h[$_.Name] = $_.Value }
    $h
}

function Get-LatestChain {
    Get-ChildItem -Path $Repository -Directory -Filter 'chain-*' -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
}

function Invoke-Backup {
    if (-not $Source -or -not (Test-Path $Source -PathType Container)) { Write-Host "Source folder not found: $Source" -ForegroundColor Red; Stop-Run 1 'source folder not found' }
    New-Item -ItemType Directory -Force -Path $Repository | Out-Null
    if ($Mode -eq 'Full') {
        $chain = New-Item -ItemType Directory -Path (Join-Path $Repository ("chain-" + (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmss')))
    } else {
        $chain = Get-LatestChain
        if (-not $chain) { Write-Host 'No full backup yet: run a full first' -ForegroundColor Red; Stop-Run 3 'no full backup yet' }
    }
    $points = @(Get-ChildItem $chain.FullName -Filter '*.zip' | Sort-Object Name)
    $n = '{0:D2}' -f $points.Count
    $state = Get-State $Source

    # Reference state: nothing (full), the previous point (incremental) or the full (differential)
    $reference = @{}
    if ($Mode -eq 'Incremental') { $reference = Read-Manifest (Join-Path $chain.FullName ("{0}.json" -f $points[-1].BaseName)) }
    if ($Mode -eq 'Differential') { $reference = Read-Manifest (Join-Path $chain.FullName ("{0}.json" -f $points[0].BaseName)) }
    $changed = @($state.Keys | Where-Object { $reference[$_] -ne $state[$_] })

    $name = "$n-$($Mode.ToLower())"
    $zipPath = Join-Path $chain.FullName "$name.zip"
    $zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
    try {
        foreach ($rel in $changed) {
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $Source $rel), $rel.Replace('\', '/')) | Out-Null
        }
    } finally { $zip.Dispose() }
    $state | ConvertTo-Json | Set-Content -Path (Join-Path $chain.FullName "$name.json") -Encoding UTF8
    (Get-FileHash $zipPath -Algorithm SHA256).Hash | Set-Content -Path "$zipPath.sha256"
    $script:files = $changed.Count; $script:bytes = (Get-Item $zipPath).Length; $script:message = "$($chain.Name)\$name.zip"
    Write-Log ("{0} {1}\{2}.zip {3} files, {4:N1} KB" -f $Mode.ToLower(), $chain.Name, $name, $changed.Count, ((Get-Item $zipPath).Length / 1KB))

    # Retention: keep the newest $KeepChains chains, deleting older chains as a whole
    if ($Mode -eq 'Full') {
        Get-ChildItem $Repository -Directory -Filter 'chain-*' | Sort-Object Name | Select-Object -SkipLast $KeepChains | ForEach-Object {
            Remove-Item $_.FullName -Recurse -Force
            Write-Log "retention: removed $($_.Name)"
        }
    }
}

function Invoke-Restore {
    if (-not $Target) { Write-Host 'Target is required for a restore' -ForegroundColor Red; Stop-Run 1 'target missing' }
    $chain = Get-LatestChain
    if (-not $chain) { Write-Host "Nothing to restore in $Repository" -ForegroundColor Red; Stop-Run 3 'nothing to restore' }
    $all = @(Get-ChildItem $chain.FullName -Filter '*.zip' | Sort-Object Name)
    $lastDiff = ($all | Where-Object Name -like '*differential*' | Select-Object -Last 1)
    $start = if ($lastDiff) { [array]::IndexOf($all, $lastDiff) } else { 1 }
    $points = @($all[0]) + @($all | Select-Object -Skip $start | Where-Object { $_.Name -ne $all[0].Name })

    foreach ($p in $points) {
        if ((Get-FileHash $p.FullName -Algorithm SHA256).Hash -ne (Get-Content "$($p.FullName).sha256").Trim()) {
            Write-Host "Checksum mismatch in $($p.Name): restore stopped" -ForegroundColor Red; Stop-Run 2 "checksum mismatch in $($p.Name)"
        }
    }
    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    foreach ($p in $points) {
        $zip = [System.IO.Compression.ZipFile]::OpenRead($p.FullName)
        try {
            foreach ($entry in $zip.Entries) {
                $dest = Join-Path $Target $entry.FullName
                New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
            }
        } finally { $zip.Dispose() }
    }
    # Files absent from the last manifest were deleted at the source: remove them so the restore matches it
    $final = Read-Manifest (Join-Path $chain.FullName ("{0}.json" -f $all[-1].BaseName))
    $restored = Get-State $Target
    $restored.Keys | Where-Object { -not $final.ContainsKey($_) } | ForEach-Object { Remove-Item (Join-Path $Target $_) }
    $script:files = @(Get-ChildItem $Target -Recurse -File).Count; $script:message = "restored from $($chain.Name)"
    Write-Log "restore $($chain.Name) -> $Target using: $(($points | ForEach-Object Name) -join ' ')"
}

if ($Mode -eq 'Restore') { Invoke-Restore } else { Invoke-Backup }
Stop-Run 0
