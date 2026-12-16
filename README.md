# CyberShield AI v2

**Security operations, backup monitoring and disaster recovery in one platform.**

[![CI](https://github.com/dropeo/Troia/actions/workflows/ci.yml/badge.svg)](https://github.com/dropeo/Troia/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-25-orange) ![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5-6db33f) ![React](https://img.shields.io/badge/React-18-61dafb) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)

🇧🇷 [Leia em português](README.pt-BR.md)

![Overview](docs/img/overview.png)

## Live demo

**[shield-v2-tau.vercel.app](https://shield-v2-tau.vercel.app)** · user `admin` (or `analyst`) · password `demo1234`

These are public demo accounts, seeded through environment variables on the server: no secret is stored in this repository.
The API runs on a free plan that sleeps after 15 minutes idle, so the first sign-in can take about 50 seconds.

## What it does

| Module | Status | What is real |
|---|---|---|
| **Security Center** | ✅ Working | Event ingestion, rule-based detection (brute force, traffic spikes, suspicious access), alerts with resolve workflow, attack simulator, access-log analyzer |
| **Backup Management** | ✅ Working · real + lab data | **Real Veeam Agent for Windows results**, read from the Windows event log (event 190) and pushed by a PowerShell script (`CONNECTED`). Read-only Veeam B&R REST client; job results, full/incremental/differential method, retention, RPO compliance, repositories. **Editable backup policies** (method, schedule, retention, RPO, immutable copy) with a warning when a schedule cannot meet its RPO |
| **Incidents** | ✅ Working | Incident lifecycle with P1–P4 SLA: open (from a monitoring problem, a failed backup or by hand), acknowledge, notes, escalate level 1 → 2 → 3, resolve. Full timeline and an on-call rota that decides who receives each level |
| **Infrastructure** | ✅ Working · real + lab data | **C# agent** sends the real CPU, memory, disk, uptime and services of Windows machines (`CONNECTED`). Read-only Zabbix JSON-RPC client; until a server is connected, Linux and Windows lab hosts |
| **Disaster Recovery** | ✅ Working · real tests | Timed restore test in PostgreSQL with SHA-256 integrity check, RTO vs target, history, five runbooks; every runbook can be run as a timed exercise with a step checklist (recorded as SIMULATED) |
| **Automation** | ✅ Working | **Full, incremental and differential** file backup for Linux (Bash + tar) and Windows (PowerShell) with SHA-256 and retention; PostgreSQL backup + restore verification; Python backup health check. All tested in CI on Linux and Windows. Each script run is reported to the Automation Center (host, files, size, duration, exit code), and the page runs the backup check on demand (OK/WARNING/CRITICAL). |
| **Security Testing** | ✅ Working | HTTP security header and TLS scanner; OWASP ZAP scans planned |
| **Threat Detection** | ✅ Working | PyTorch classifier (FastAPI service) for HTTP requests: class, risk score, evidence, and the published evaluation with its weak spots ([model card](ai-service/README.md)) |
| **AI Intelligence** | ✅ Local only | Incident reports from live platform data, written by a local LLM (Ollama + LangChain). Online it says the LLM is not available |
| **Reports** | ✅ Working | 30-day operations report: success rate, RPO breaches, incidents and mean time to resolve, restore tests, changes, findings. Print or save as PDF |
| **Access** | ✅ Working | Users and roles; enabling, disabling and role changes need a reason and take effect at once, even on open sessions |
| **Change log** | ✅ Working | Every change to policies, on-call and access: who, when, before, after and why. No endpoint can edit or delete it |

**Honesty rule.** Each integration shows where its data comes from: `CONNECTED`, `DISCONNECTED`, `SIMULATION` or `ERROR`.
Without a Veeam or Zabbix server the platform shows lab data labelled **Simulation Mode**. If a configured server is unreachable, it shows `ERROR` and no data, never lab data in its place.
The demo shows a Disaster Recovery test as `REAL` only after it has been executed and timed.

## Screenshots

| Backup Management | Infrastructure |
|---|---|
| ![Backup](docs/img/backup.png) | ![Infrastructure](docs/img/infrastructure.png) |
| **Disaster Recovery** | **Sign-in** |
| ![Disaster Recovery](docs/img/disaster-recovery.png) | ![Sign-in](docs/img/login.jpg) |
| **Incidents** | **Automation Center** |
| ![Incidents](docs/img/incidents.png) | ![Automation Center](docs/img/automation.png) |
| **Backup policies** | **Reports** |
| ![Backup policies](docs/img/policies.png) | ![Reports](docs/img/reports.png) |

### Real Veeam Agent run

Veeam Agent for Windows FREE on a lab PC: a scheduled daily job and two completed backups. `Send-VeeamAgentRuns.ps1` reads each result from the Windows event log and sends it to the API, where it shows as `CONNECTED`.

| Schedule | Completed runs |
|---|---|
| ![Veeam schedule](docs/img/veeam-schedule.png) | ![Two Veeam backups](docs/img/veeam-2-backups.png) |

## Architecture

```mermaid
flowchart LR
  U[Browser] --> W[React + Vite<br/>Vercel]
  W -- "/api (same-origin proxy)" --> A[Spring Boot API<br/>JWT + RBAC · Render]
  A --> DB[(PostgreSQL<br/>Neon)]
  A -. "REST, read-only" .-> V[Veeam B&R<br/>:9419]
  A -. "JSON-RPC, read-only" .-> Z[Zabbix API]
  S[PowerShell / Python scripts] --> DB
  S --> A
  G[C# agent<br/>Windows] -- "X-Agent-Key" --> A
  A -- "service key" --> AI[AI service<br/>FastAPI + PyTorch]
  AI -. "local only" .-> O[Ollama LLM]
```

- **Backend** (`backend/`): Spring Boot 3.5, Java 25. Packages by feature: `event`, `alert`, `detection`, `incident`, `backup`, `infra`, `agent`, `dr`, `audit`, `ai`, `scanner`, `auth`, `user`.
- **Integrations** go through a provider interface (`BackupProvider`, `ZabbixClient`). Another product (Rubrik, Kasten…) can be added without touching the pages.
- **Frontend** (`frontend/`): React 18, TypeScript, Vite. No UI framework. Charts use Recharts, and the donuts are plain CSS.
- **AI service** (`ai-service/`): FastAPI + PyTorch, reached only through the API with a shared service key.
- **C# agent** (`agent/`): Windows metrics collector, see [agent/README.md](agent/README.md).
- **Automation** (`automation/`): standalone scripts, see [automation/README.md](automation/README.md).

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DR.md](docs/DR.md).

## Disaster Recovery: what the test proves

When an admin clicks **Run real test**, the API does this in PostgreSQL:

1. Creates a sandbox table with 5 000 known rows. Production tables are never touched.
2. Takes a backup copy and its SHA-256 checksum.
3. Simulates an accidental `DELETE` of every row.
4. Restores from the backup and recomputes the checksum.
5. Stores the result as an audit record: who ran it, rows restored, integrity, **measured RTO vs target**, PASS or FAIL.

`automation/powershell/Test-PostgresRestore.ps1` does the same at database level: a full `pg_dump` restored into a scratch database, with the row count of every table compared.

## Security

- **Authentication:** JWT with BCrypt password hashing.
- **Roles:**
  - `ADMIN` runs restore tests and changes policies, the on-call rota and access;
  - `ANALYST` follows and resolves incidents and cannot change configuration.
- **Change control:** every configuration change asks for a reason and is written to the change log in the same transaction.
- **Restore safeguards:** restores require the ADMIN role, an explicit `confirm=true` and a confirmation dialog, and every run is recorded.
- **Integrations are read-only.** No endpoint can start, stop or restore a Veeam job.
- **Secrets:** they live only in environment variables.
  - Locally they go in a git-ignored `.env` (see `.env.example`).
  - In production the `prod` profile has no default values, so the app refuses to start without its secrets.
- **Rate limiting:** per client IP, for example 10 logins, 3 AI reports and 300 API calls a minute. Over the limit the API answers 429 with `Retry-After`. Accounts lock after 5 failed sign-ins.
- **Error handling:** users never see a stack trace; the details go to the server log.
- **Headers and runtime:** strict CSP and security headers on the web app; the API container runs as a non-root user.

## Run locally

Requires Docker Desktop.

```bash
git clone https://github.com/dropeo/Troia.git
cd Troia
cp .env.example .env        # then set your own values
docker compose up --build
```

Open http://localhost:3000 and sign in with `admin` and the `SEED_ADMIN_PASSWORD` you set.

### Connect real integrations (optional)

| Variable | Example | Notes |
|---|---|---|
| `VEEAM_URL` | `https://vbr.lab.local:9419` | Veeam B&R v12+ REST API; use a read-only account |
| `VEEAM_USER` / `VEEAM_PASSWORD` | | |
| `VEEAM_API_VERSION` | `1.2-rev0` | must match the installed version |
| `ZABBIX_URL` | `http://zabbix.lab.local` | Zabbix 7.x |
| `ZABBIX_TOKEN` | | Users → API tokens |
| `BACKUP_LAB_MODE` | `true` | `false` hides lab data when nothing is connected |

## Tests

- **Backend:** `cd backend && mvn verify` runs 74 tests, unit and integration (MockMvc + H2).
  - They cover the restore test and its RBAC, incidents and escalation, policies and the change log, access changes cutting open sessions, the agent endpoint, rate limiting, the integration status rules, detection, auth and the scanner.
- **AI service:** 6 API tests (auth, classification, validation, no fake report without the LLM): `cd ai-service && python -m pytest`.
- **Automation:** 4 tests for the backup check (`python -m pytest`), plus self-tests of the backup scripts: full → incremental → differential → restore identical to the source, a corrupted point detected, retention (`linux/test_backup.sh`, `powershell/Test-BackupFiles.ps1`).
- **C# agent:** built with .NET 8 and also compiled in Windows PowerShell, producing a valid report.
- **CI:** GitHub Actions builds and tests the backend, frontend, AI service, C# agent and scripts on every push, on Linux and Windows runners.

## Known limitations

- The Veeam and Zabbix clients use the documented endpoints but have **not yet been run against real servers**. There is none in the lab, so the demo uses labelled lab data.
- The online restore test is a table-level logical restore. The full database restore runs locally through the PowerShell script.
- The threat classifier is trained on synthetic data. It reaches 88.9 % on unseen variants but misses about half of the new command-injection styles (see the model card).
- The LLM reports need Ollama on a local machine; the free online hosting has no GPU or RAM for it.

## Roadmap

- [x] Sidebar layout, SOC overview, dark theme
- [x] API online (Render + Neon) with sign-in
- [x] Backup Management (Veeam Agent real results, Veeam B&R REST, lab mode)
- [x] Infrastructure Monitoring (Zabbix API, lab mode)
- [x] Disaster Recovery with real timed tests
- [x] Automation scripts (PowerShell, Python)
- [x] AI threat detection (FastAPI + PyTorch) and local LLM reports (Ollama + LangChain)
- [x] Rate limiting and free-tier resilience
- [x] Incidents with escalation and on-call rota
- [x] Editable backup policies, change log, access management
- [x] Full / incremental / differential backup scripts for Linux and Windows
- [x] C# Windows agent for real metrics
- [x] Operations report (PDF)
- [ ] OWASP ZAP scans in CI
- [x] Read Veeam Agent results from the Windows event log

## Author

**João Pedro de Oliveira** · Porto, Portugal
[Portfolio](https://dropedev.vercel.app) · [LinkedIn](https://www.linkedin.com/in/dropedev) · [GitHub](https://github.com/dropeo)
