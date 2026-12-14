<#
.SYNOPSIS
  Full PostgreSQL backup + restore test with measured RTO. Non-destructive.

.DESCRIPTION
  1. pg_dump (custom format) of the source database inside the Docker container, plus SHA-256 of the dump file.
  2. Restores the dump into a NEW scratch database (restore_test) - the source database is never modified.
  3. Compares the row count of every table in source vs restored copy.
  4. Drops the scratch database and prints a JSON report (RTO = restore + verification time).
  Exit code 0 = restore verified, 1 = mismatch or failure (usable from Task Scheduler / Zabbix).

.EXAMPLE
  ./Test-PostgresRestore.ps1 -Container shield-v2-db-1 -BackupDir C:\backups
#>
param(
    [string]$Container = "shield-v2-db-1",
    [string]$Database = "cybershield",
    [string]$User = "cybershield",
    [string]$BackupDir = (Join-Path $PSScriptRoot "backups")
)
$ErrorActionPreference = "Stop"
$scratch = "restore_test"   # constant name: never derived from input, so it can't target a real database

function Invoke-Psql([string]$Db, [string]$Sql) {
    docker exec $Container psql -U $User -d $Db -At -c $Sql
    if ($LASTEXITCODE -ne 0) { throw "psql failed on $Db" }
}

function Get-RowCounts([string]$Db) {
    $tables = Invoke-Psql $Db "select tablename from pg_tables where schemaname='public' order by 1"
    $counts = [ordered]@{}
    foreach ($t in @($tables) | Where-Object { $_ }) { $counts[$t] = [int](Invoke-Psql $Db "select count(*) from public.""$t""") }
    $counts
}

New-Item -ItemType Directory -Force $BackupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$file = Join-Path $BackupDir "$Database-$stamp.dump"

# 1. Backup
$backupTime = Measure-Command {
    docker exec $Container pg_dump -U $User -d $Database -Fc -f /tmp/backup.dump
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
    docker cp "${Container}:/tmp/backup.dump" $file | Out-Null
}
$hash = (Get-FileHash $file -Algorithm SHA256).Hash

# 2-3. Restore into the scratch database and verify, timed (this is the RTO)
$source = Get-RowCounts $Database
$rto = Measure-Command {
    Invoke-Psql "postgres" "drop database if exists $scratch" | Out-Null
    Invoke-Psql "postgres" "create database $scratch" | Out-Null
    docker exec $Container pg_restore -U $User -d $scratch /tmp/backup.dump
    if ($LASTEXITCODE -ne 0) { throw "pg_restore failed" }
    $script:restored = Get-RowCounts $scratch
}
$mismatch = @($source.Keys | Where-Object { $source[$_] -ne $restored[$_] })

# 4. Clean up and report
Invoke-Psql "postgres" "drop database if exists $scratch" | Out-Null
docker exec $Container rm -f /tmp/backup.dump

[pscustomobject]@{
    database      = $Database
    backupFile    = $file
    backupSizeKB  = [math]::Round((Get-Item $file).Length / 1KB, 1)
    sha256        = $hash
    backupSeconds = [math]::Round($backupTime.TotalSeconds, 2)
    rtoSeconds    = [math]::Round($rto.TotalSeconds, 2)
    tables        = $source.Count
    rows          = ($source.Values | Measure-Object -Sum).Sum
    verified      = ($mismatch.Count -eq 0)
    mismatched    = $mismatch
} | ConvertTo-Json
exit ([int]($mismatch.Count -ne 0))
