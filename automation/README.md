# Automation

Small, documented scripts an IT administrator can schedule (Task Scheduler, cron) or call from monitoring (Zabbix).
All of them are read-only towards production data.

| Script | What it does | Exit codes |
|---|---|---|
| `powershell/Test-PostgresRestore.ps1` | Full `pg_dump` backup + SHA-256, restore into a scratch database, row-count verification, measured RTO, JSON report | 0 verified · 1 mismatch/failure |
| `python/check_backups.py` | Reads CyberShield `/api/backup` and turns job results and RPO breaches into a monitoring status | 0 OK · 1 warning · 2 critical · 3 unknown |

```powershell
# Restore test against the Docker Compose database
./powershell/Test-PostgresRestore.ps1 -Container shield-v2-db-1

# Backup check (credentials from environment variables, never arguments)
$env:SHIELD_URL="http://localhost:8080"; $env:SHIELD_USER="analyst"; $env:SHIELD_PASSWORD="<password>"
python python/check_backups.py
```

Example result of the restore test (local run, 1 000 rows): backup 0.45 s, restore + verification (RTO) 1.32 s, verified.
