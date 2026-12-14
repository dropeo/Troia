# Disaster Recovery

How CyberShield documents and tests recovery. Objectives:

- **RPO** (Recovery Point Objective): how much data, measured in time, the business accepts to lose.
- **RTO** (Recovery Time Objective): how long the service may stay down.

## Backup methods used in the lab data

| Method | What a restore point contains | Restore needs | Trade-off |
|---|---|---|---|
| Full | Everything | That one point | Slowest and largest, simplest restore |
| Incremental | Changes since the **previous** point | Full + every incremental in the chain | Small and fast; a broken link breaks the chain |
| Differential | Changes since the last **full** | Full + latest differential | Grows until the next full; restore needs two files |

**Retention** is the number of restore points kept, for example 14 daily points. An **offsite / object storage** copy covers the 3-2-1 rule: 3 copies, on 2 media, 1 offsite.

## Scenarios

| Scenario | RPO | RTO | How it is tested |
|---|---|---|---|
| Accidental deletion of records | 0 min | 1 min | **Real, in the app**: Disaster Recovery → Run real test |
| Service failure (API container down) | 15 min | 10 min | Lab: `docker compose stop backend`, follow the runbook, time it |
| Server unavailable | 60 min | 60 min | Lab runbook |
| Backup job failure | 24 h | 60 min | Lab runbook (Veeam session log, repository space, re-run / Active Full) |
| Virtual machine recovery | 24 h | 120 min | Lab runbook (Instant VM Recovery to an isolated network) |

The runbook steps are in the app and in `backend/src/main/java/com/cybershield/dr/DrScenario.java`.

## Real test 1: table-level restore (online)

`POST /api/dr/restore-test?confirm=true`. Requires the ADMIN role.

1. Seed `dr_sandbox` with 5 000 rows. Production tables are not touched.
2. `CREATE TABLE dr_backup AS SELECT * FROM dr_sandbox`, then compute a SHA-256 over all rows, ordered.
3. Incident: `DELETE FROM dr_sandbox`.
4. **Timer starts.** Insert the rows back from `dr_backup`, then recompute the SHA-256. **Timer stops.**
5. The test passes when the checksums match and the measured time is within the RTO target. The result is saved in `dr_tests`.

## Real test 2: full database restore (local)

`automation/powershell/Test-PostgresRestore.ps1`:

1. Runs `pg_dump -Fc` and computes the SHA-256 of the dump file.
2. **Timer starts.** Restores into a new database, `restore_test`, then counts the rows of every table. **Timer stops.**
3. Compares the counts with the source, drops `restore_test` and prints a JSON report. The exit code is 0 or 1.

Example run on 2026-12-14: 1 000 rows, backup in 0.45 s, RTO 1.32 s, verified.

## What is *not* claimed

No VM, Veeam or server recovery has been executed in this project. Those scenarios are runbooks to be exercised in a lab. The app labels them **Lab runbook** and never records them as `REAL`.
