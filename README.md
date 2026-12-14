# CyberShield AI v2

**Security operations, backup monitoring and disaster recovery in one platform.**

[![CI](https://github.com/dropeo/Shield-V2/actions/workflows/ci.yml/badge.svg)](https://github.com/dropeo/Shield-V2/actions/workflows/ci.yml)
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
| **Backup Management** | ✅ Working · lab data | Read-only Veeam B&R REST client; job results, full/incremental/differential method, retention, RPO compliance, repositories |
| **Infrastructure** | ✅ Working · lab data | Read-only Zabbix JSON-RPC client; Linux and Windows hosts, CPU/memory/disk, services, active problems |
| **Disaster Recovery** | ✅ Working · real tests | Timed restore test in PostgreSQL with SHA-256 integrity check, RTO vs target, history, five runbooks |
| **Automation** | ✅ Working | PowerShell full backup + restore verification, Python backup health check for schedulers/monitoring |
| **Security Testing** | ✅ Working | HTTP security header and TLS scanner; OWASP ZAP scans planned |
| AI Intelligence / Threat Detection | 🗓️ Planned | FastAPI + PyTorch classifier and local LLM reports (Ollama + LangChain) |
| Reports / Settings | 🗓️ Planned | |

**Honesty rule.** Each integration shows where its data comes from: `CONNECTED`, `DISCONNECTED`, `SIMULATION` or `ERROR`.
Without a Veeam or Zabbix server the platform shows lab data labelled **Simulation Mode**. If a configured server is unreachable, it shows `ERROR` and no data, never lab data in its place.
The demo shows a Disaster Recovery test as `REAL` only after it has been executed and timed.

## Screenshots

| Backup Management | Infrastructure |
|---|---|
| ![Backup](docs/img/backup.png) | ![Infrastructure](docs/img/infrastructure.png) |
| **Disaster Recovery** | **Sign-in** |
| ![Disaster Recovery](docs/img/disaster-recovery.png) | ![Sign-in](docs/img/login.jpg) |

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
```

- **Backend** (`backend/`): Spring Boot 3.5, Java 25. Packages by feature: `event`, `alert`, `detection`, `backup`, `infra`, `dr`, `scanner`, `auth`, `user`.
- **Integrations** go through a provider interface (`BackupProvider`, `ZabbixClient`). Another product (Rubrik, Kasten…) can be added without touching the pages.
- **Frontend** (`frontend/`): React 18, TypeScript, Vite. No UI framework. Charts use Recharts, and the donuts are plain CSS.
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
  - `ADMIN` can run restore tests and manage users;
  - `ANALYST` is read-only for integrations.
- **Restore safeguards:** restores require the ADMIN role, an explicit `confirm=true` and a confirmation dialog, and every run is recorded.
- **Integrations are read-only.** No endpoint can start, stop or restore a Veeam job.
- **Secrets:** they live only in environment variables.
  - Locally they go in a git-ignored `.env` (see `.env.example`).
  - In production the `prod` profile has no default values, so the app refuses to start without its secrets.
- **Error handling:** users never see a stack trace; the details go to the server log.
- **Headers and runtime:** strict CSP and security headers on the web app; the API container runs as a non-root user.

## Run locally

Requires Docker Desktop.

```bash
git clone https://github.com/dropeo/Shield-V2.git
cd Shield-V2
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

- **Backend:** `cd backend && mvn verify` runs 57 tests, unit and integration (MockMvc + H2).
  - They cover the restore test and its RBAC, the integration status rules, detection, auth and the scanner.
- **Automation:** 4 tests for the backup check: `cd automation/python && python -m pytest`.
- **CI:** GitHub Actions builds and tests the backend and frontend on every push.

## Known limitations

- The Veeam and Zabbix clients use the documented endpoints but have **not yet been run against real servers**. There is none in the lab, so the demo uses labelled lab data.
- The online restore test is a table-level logical restore. The full database restore runs locally through the PowerShell script.
- The AI modules are not built yet.

## Roadmap

- [x] Sidebar layout, SOC overview, dark theme
- [x] API online (Render + Neon) with sign-in
- [x] Backup Management (Veeam REST, lab mode)
- [x] Infrastructure Monitoring (Zabbix API, lab mode)
- [x] Disaster Recovery with real timed tests
- [x] Automation scripts (PowerShell, Python)
- [ ] AI threat detection (FastAPI + PyTorch) and reports (Ollama + LangChain)
- [ ] OWASP ZAP scans in CI
- [ ] C# Windows agent for metrics

## Author

**João Pedro de Oliveira** · Porto, Portugal
[Portfolio](https://dropedev.vercel.app) · [LinkedIn](https://www.linkedin.com/in/dropedev) · [GitHub](https://github.com/dropeo)
