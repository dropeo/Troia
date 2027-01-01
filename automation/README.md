# Automation

Small, documented scripts an IT administrator can schedule (Task Scheduler, cron) or call from monitoring (Zabbix).
They never modify the data they protect: backups only read the source, and restores write to a separate folder or database.

| Script | What it does | Exit codes |
|---|---|---|
| `linux/backup.sh` | File backup for Linux (GNU tar): **full, incremental and differential** points, SHA-256 per point, retention by chain, verified restore | 0 ok · 1 usage · 2 checksum mismatch · 3 no full yet · 4 tar failed, nothing kept |
| `powershell/Backup-Files.ps1` | The same for Windows (ZIP + manifest, so deleted files stay deleted after a restore) | same as above |
| `powershell/Test-PostgresRestore.ps1` | Full `pg_dump` backup + SHA-256, restore into a scratch database, row-count verification, measured RTO, JSON report | 0 verified · 1 mismatch/failure |
| `powershell/Send-VeeamAgentRuns.ps1` | Reads Veeam Agent for Windows job results from the Windows event log (event 190) and sends them to the Backup page | 0 ok · 1 not configured · 2 some runs not sent |
| `python/check_backups.py` | Reads CyberShield `/api/backup` and turns job results and RPO breaches into a monitoring status | 0 OK · 1 warning · 2 critical · 3 unknown |

### Full, incremental and differential

| Type | Contains | Backup | Restore needs |
|---|---|---|---|
| Full | everything | slowest, largest | just the full |
| Incremental | changes since the **previous point** | fastest, smallest | the full + **every** incremental after it |
| Differential | changes since the **full** | grows every day until the next full | the full + **only the latest** differential |

Both scripts restore with the full, the latest differential and the incrementals after it, and check each point's SHA-256 first: a corrupted point stops the restore instead of producing a broken copy. Retention deletes whole chains (a full with its points), because an incremental without its full cannot be restored.

```bash
./linux/backup.sh full /srv/data /mnt/backup 4        # Sunday: new chain, keep 4 chains
./linux/backup.sh incremental /srv/data /mnt/backup   # Mon-Sat
./linux/backup.sh restore /mnt/backup /srv/restore
./linux/test_backup.sh                                 # self-test (also runs in CI)
```

```powershell
.\powershell\Backup-Files.ps1 -Mode Full -Source C:\Data -Repository E:\Backups -KeepChains 4
.\powershell\Backup-Files.ps1 -Mode Differential -Source C:\Data -Repository E:\Backups
.\powershell\Backup-Files.ps1 -Mode Restore -Repository E:\Backups -Target C:\Restore
.\powershell\Test-BackupFiles.ps1                      # self-test (also runs in CI on Windows)
```

Limits: no open-file snapshots (VSS on Windows, LVM on Linux) and no encryption. A product such as Veeam handles both.

```powershell
# Restore test against the Docker Compose database
./powershell/Test-PostgresRestore.ps1 -Container shield-v2-db-1

# Backup check (credentials from environment variables, never arguments)
$env:SHIELD_URL="http://localhost:8080"; $env:SHIELD_USER="analyst"; $env:SHIELD_PASSWORD="<password>"
python python/check_backups.py
```

Example result of the restore test (local run, 1 000 rows): backup 0.45 s, restore + verification (RTO) 1.32 s, verified.

## Reporting runs to CyberShield

`backup.sh` and `Backup-Files.ps1` send the result of every run (success or failure) to the
Automation Center when two variables are set on the server. A reporting failure never changes
the backup's own exit code.

```bash
export SHIELD_URL=https://your-shield-api SHIELD_AGENT_KEY=<AGENT_KEY>
./backup.sh incremental /srv/data /backup
```

The key is the same `AGENT_KEY` the C# agent uses; the API keeps 90 days of history.

## Veeam Agent for Windows

The free Veeam Agent has no REST API, and a cloud API cannot reach a home PC, so the protected machine
pushes its own results. `Send-VeeamAgentRuns.ps1` reads the "job finished" events (ID 190) of the
`Veeam Agent` event log, takes the duration from the matching "job started" event (110) and sends job,
result, time and Veeam's one-line details. No file names or content leave the machine, the user
profile path is masked and the machine is sent under an alias (`-HostName`, default `PC-LAB`). Sending twice is safe: each event is stored once.

```powershell
$env:SHIELD_URL = 'https://shield-v2-tau.vercel.app'; $env:SHIELD_AGENT_KEY = '<AGENT_KEY>'
.\Send-VeeamAgentRuns.ps1 -Days 7          # or -DryRun to see the JSON without sending it
```

Tested with Veeam Agent for Windows FREE: a file-level job (full, then incremental) restored to another
folder, with identical SHA-256 hashes.
