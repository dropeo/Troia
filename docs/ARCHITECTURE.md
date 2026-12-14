# Architecture

```mermaid
flowchart TB
  subgraph Web["frontend/ (React 18 + TypeScript + Vite)"]
    P[Pages: Overview · Security · Backup · Infra · DR · Testing]
  end
  subgraph API["backend/ (Spring Boot 3.5, Java 25)"]
    SEC[SecurityConfig: JWT filter + RBAC]
    EV[event / alert / detection]
    BK[backup: BackupProvider → VeeamProvider | LabBackupProvider]
    IN[infra: ZabbixClient | LabInfra]
    DR[dr: DrService → sandbox restore + SHA-256]
    SC[scanner: headers + TLS]
  end
  P -->|/api, same origin| SEC --> EV & BK & IN & DR & SC
  EV & DR --> PG[(PostgreSQL)]
  BK -.->|REST :9419, read-only| VBR[Veeam B&R]
  IN -.->|JSON-RPC, read-only| ZBX[Zabbix]
```

## Decisions

- **One Spring Boot API, packaged by feature.** No microservices: one deployable unit is simpler to run, test and explain. The planned AI service will be a separate Python container, because it needs a different runtime.
- **Integration seam plus an honest status.** Every external system goes through one class that returns data or throws. The service maps the result to `CONNECTED`, `ERROR`, `SIMULATION` or `DISCONNECTED` (`integration.IntegrationStatus`). Lab data never stands in for a server that failed.
- **Read-only integrations.** The platform reports; it does not operate backups. Destructive actions such as restores exist only for the sandbox test, and need ADMIN, an explicit confirmation and an audit record.
- **Same-origin proxy.** Vercel rewrites `/api/*` to the API on Render. The browser therefore never makes a cross-origin call, there is no CORS configuration, and the CSP keeps `connect-src 'self'`.
- **Configuration through the environment.** The `prod` profile has no secret defaults, so the app fails fast when a secret is missing.

## Deployment

| Part | Where | Notes |
|---|---|---|
| Web | Vercel (`frontend/vercel.json`) | Security headers, rewrite of `/api` |
| API | Render (`render.yaml`, Docker) | Free plan, health check `/actuator/health`, runs as non-root |
| Database | Neon PostgreSQL (Frankfurt) | Direct (non-pooled) endpoint for Hibernate |
