import { demoFetch } from "./demo";
import { getLang, td } from "./i18n";

export type Role = "ADMIN" | "ANALYST";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type EventType = "FAILED_LOGIN" | "TRAFFIC" | "SUSPICIOUS_ACCESS" | "ADMIN_ACTIVITY";

export interface LoginResponse {
  token: string;
  username: string;
  role: Role;
  expiresInMs: number;
}

export interface SecurityEvent {
  id: number;
  type: EventType;
  severity: Severity;
  sourceIp: string;
  message: string | null;
  requestsPerMinute: number | null;
  occurredAt: string;
}

export interface Alert {
  id: number;
  severity: Severity;
  ruleName: string;
  title: string;
  description: string | null;
  sourceIp: string | null;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface Summary {
  totalEvents: number;
  openCriticalAlerts: number;
  openMediumAlerts: number;
  resolvedIncidents: number;
  hourly: { hour: string; count: number }[];
}

export interface SimulationResult {
  scenario: string;
  eventsCreated: number;
  alertsGenerated: number;
  alertTitles: string[];
}

const KEY = "cybershield.session";

// Static demo build (VITE_DEMO=true): the API runs in the browser, see demo.ts.
export const DEMO = import.meta.env.VITE_DEMO === "true";
const http = (path: string, init?: RequestInit) => (DEMO ? demoFetch(path, init) : fetch(path, init));

let memory: LoginResponse | null = null; // usada quando o browser bloqueia o sessionStorage

export function loadSession(): LoginResponse | null {
  if (memory) return memory;
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LoginResponse) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: LoginResponse | null): void {
  memory = null;
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {
    memory = session; // sessionStorage indisponível: a sessão dura até recarregar a página
  }
}

// Called when the login screen opens, so the API starts waking up while the user types. The answer does not matter.
export function wakeApi(): void {
  if (!DEMO) fetch("/api/dashboard/summary").catch(() => {});
}

// The free-plan API sleeps and takes up to ~60 s to wake: retry 5xx / network errors until this deadline, then give up
const LOGIN_DEADLINE_MS = 90_000;
const LOGIN_RETRY_MS = 3_000;

export async function login(username: string, password: string): Promise<LoginResponse> {
  const deadline = Date.now() + LOGIN_DEADLINE_MS;
  for (;;) {
    let res: Response | null = null;
    try {
      res = await http("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      });
    } catch {
      /* network error or timeout: same as a 5xx, the API is still waking up */
    }
    if (res && res.status < 500) {
      // Only 401 means wrong credentials; 429 gets its own message
      if (res.status === 429) throw new Error(getLang() === "pt" ? "Demasiadas tentativas. Aguarde um minuto." : "Too many attempts. Wait a minute.");
      if (!res.ok) throw new Error(td("Credenciais inválidas"));
      return res.json();
    }
    if (Date.now() + LOGIN_RETRY_MS >= deadline) {
      throw new Error(getLang() === "pt" ? "O servidor não respondeu. Tente de novo daqui a 1 minuto." : "The server did not answer. Try again in a minute.");
    }
    await new Promise((r) => setTimeout(r, LOGIN_RETRY_MS));
  }
}

// O scanner espera até 8 s por cada URL; 20 s dá margem e evita pedidos pendurados para sempre
const REQUEST_TIMEOUT_MS = 20_000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = loadSession();
  let res: Response;
  try {
    res = await http(path, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") {
      throw new Error(getLang() === "pt" ? "O servidor demorou demasiado a responder" : "The server took too long to respond");
    }
    throw e;
  }
  if (res.status === 401) {
    saveSession(null);
    window.location.reload();
    throw new Error(td("Sessão expirada"));
  }
  if (!res.ok) {
    let message = `${getLang() === "pt" ? "Erro" : "Error"} ${res.status}`;
    try {
      const body = await res.json();
      if (body && typeof body.error === "string") message = td(body.error);
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const getSummary = () => request<Summary>("/api/dashboard/summary");
export const getEvents = () => request<SecurityEvent[]>("/api/events");
export const getAlerts = () => request<Alert[]>("/api/alerts");
export const resolveAlert = (id: number) => request<Alert>(`/api/alerts/${id}/resolve`, { method: "POST" });
export const simulate = (scenario: string) =>
  request<SimulationResult>(`/api/simulator/${scenario}`, { method: "POST" });

export interface LogFinding { kind: string; severity: Severity; ip: string; count: number; sample: string }
export const ingestFindings = (findings: LogFinding[]) =>
  request<SimulationResult>("/api/logs/ingest", { method: "POST", body: JSON.stringify({ findings }), headers: { "Content-Type": "application/json" } });

export type FindingSeverity = "INFO" | "LOW" | "MEDIUM" | "HIGH";

export interface Finding {
  category: string;
  severity: FindingSeverity;
  title: string;
  description: string;
  recommendation: string;
}

export interface TlsInfo {
  protocol: string | null;
  issuer: string | null;
  expiresAt: string | null;
  daysLeft: number | null;
  error: string | null;
}

export interface ScanResult {
  url: string;
  finalUrl: string;
  statusCode: number;
  redirectChain: string[];
  scannedAt: string;
  score: number;
  grade: string;
  tls: TlsInfo | null;
  findings: Finding[];
  passedChecks: string[];
  headers: Record<string, string>;
}

export const scanSite = (url: string, authorized: boolean) =>
  request<ScanResult>("/api/scanner/scan", { method: "POST", body: JSON.stringify({ url, authorized, lang: getLang() }) });

// Backup Management (Veeam or labelled lab data), see backend com.cybershield.backup
export type BackupStatus = "CONNECTED" | "DISCONNECTED" | "SIMULATION" | "ERROR";
export type IntegrationStatus = BackupStatus;
export interface BackupJob {
  name: string; workload: string | null; platform: string | null; method: string | null; repository: string | null;
  lastResult: "SUCCESS" | "WARNING" | "FAILED" | "NONE"; lastRun: string | null; lastSuccess: string | null; nextRun: string | null;
  durationSec: number | null; sizeGb: number | null; retention: number | null; rpoHours: number | null;
}
export interface BackupOverview {
  source: string; status: BackupStatus; message: string | null; checkedAt: string;
  jobs: BackupJob[]; success: number; warning: number; failed: number; rpoBreaches: number;
}
export const getBackup = () => request<BackupOverview>("/api/backup");
// Real Veeam Agent for Windows results, pushed by automation/powershell/Send-VeeamAgentRuns.ps1
export interface VeeamAgentRun {
  id: number; host: string; job: string; result: "SUCCESS" | "WARNING" | "FAILED";
  finishedAt: string; durationSec: number | null; details: string | null; receivedAt: string;
}
export const getVeeamAgentRuns = () => request<VeeamAgentRun[]>("/api/backup/agent-runs");

// Disaster Recovery: scenario catalog + history of recovery tests (REAL = executed and timed)
export interface DrScenario { id: string; name: string; targetRpoMin: number; targetRtoMin: number; runnable: boolean; runbook: string[] }
export interface DrTest {
  id: number; scenario: string; mode: "REAL" | "SIMULATED"; targetRtoSec: number; actualRtoMs: number; rpoDataLossSec: number;
  rowsRestored: number; integrityOk: boolean; passed: boolean; executedBy: string; executedAt: string; details: string | null;
}
export const getDr = () => request<{ scenarios: DrScenario[]; tests: DrTest[] }>("/api/dr");
export const runRestoreTest = () => request<DrTest>("/api/dr/restore-test?confirm=true", { method: "POST" });

// Infrastructure monitoring (Zabbix or labelled lab data), see backend com.cybershield.infra
export interface HostMetrics {
  name: string; os: string; ip: string | null; available: boolean;
  cpuPct: number | null; memPct: number | null; diskPct: number | null; services: { name: string; running: boolean }[];
}
export interface InfraProblem { host: string; severity: string; name: string; since: string }
export interface AgentHost { metrics: HostMetrics; uptimeHours: number | null; lastSeen: string; stale: boolean }
export interface InfraOverview { source: string; status: IntegrationStatus; message: string | null; checkedAt: string; hosts: HostMetrics[]; problems: InfraProblem[]; agents: AgentHost[] }
export const getInfra = () => request<InfraOverview>("/api/infra");

// AI service (ai-service/, reached through the Spring API)
export interface Classification {
  label: string; confidence: number; severity: string; riskScore: number; probabilities: Record<string, number>; evidence: string[];
}
export interface ModelMetrics {
  trainedOn: string; trainSamples: number; testSamples: number; testSet: string; accuracy: number; labels: string[];
  perClass: Record<string, { precision: number; recall: number; f1: number }>; confusionMatrix: number[][];
}
export const getAiStatus = () => request<{ status: IntegrationStatus; llm?: string; model?: string | null }>("/api/ai/status");
export const getAiMetrics = () => request<ModelMetrics>("/api/ai/metrics");
export const classify = (req: string) =>
  request<Classification>("/api/ai/classify", { method: "POST", body: JSON.stringify({ request: req }), headers: { "Content-Type": "application/json" } });
export const aiReport = (title: string, context: string) =>
  // The local LLM needs 1-2 minutes on CPU, so this call gets a longer timeout than the default 20 s
  request<{ model: string; report: string }>("/api/ai/report", { signal: AbortSignal.timeout(200_000), method: "POST", body: JSON.stringify({ title, context }), headers: { "Content-Type": "application/json" } });

// Incidents: lifecycle open -> acknowledged -> escalated (levels 1-3) -> resolved, with on-call rota
export type Priority = "P1" | "P2" | "P3" | "P4";
export interface Incident {
  id: number; title: string; description: string | null; source: string; sourceRef: string | null;
  priority: Priority; status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"; level: number; assignee: string | null;
  openedBy: string; openedAt: string; resolvedAt: string | null; dueAt: string; overdue: boolean;
}
export interface IncidentEvent { at: string; author: string; kind: string; text: string | null }
export interface OnCall { level: number; username: string }
export interface NewIncident { title: string; description?: string; source: string; sourceRef?: string; priority: Priority }
const postJson = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const getIncidents = () => request<Incident[]>("/api/incidents");
export const getIncident = (id: number) => request<{ incident: Incident; timeline: IncidentEvent[] }>(`/api/incidents/${id}`);
export const openIncident = (i: NewIncident) => request<Incident>("/api/incidents", postJson(i));
export const incidentAction = (id: number, action: "ack" | "notes" | "escalate" | "resolve", text?: string) =>
  request<Incident>(`/api/incidents/${id}/${action}`, text === undefined ? { method: "POST" } : postJson({ text }));
export const getOnCall = () => request<OnCall[]>("/api/incidents/on-call");
export const setOnCall = (level: number, username: string, reason: string) =>
  request<OnCall>(`/api/incidents/on-call/${level}`, { ...postJson({ username, reason }), method: "PUT" });

// Backup policies (ADMIN edits with a reason) and the change log (read-only)
export type BackupMethod = "FULL" | "INCREMENTAL" | "DIFFERENTIAL";
export type Frequency = "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY";
export interface BackupPolicy {
  id: number; name: string; workload: string; method: BackupMethod; frequency: Frequency; runAt: string;
  retentionPoints: number; rpoHours: number; repository: string; immutableCopy: boolean; enabled: boolean; meetsRpo: boolean;
}
export type PolicyUpdate = Omit<BackupPolicy, "id" | "name" | "workload" | "meetsRpo"> & { reason: string };
export interface Change { id: number; at: string; actor: string; area: string; target: string; action: string; before: string | null; after: string | null; reason: string }
export const getPolicies = () => request<BackupPolicy[]>("/api/backup/policies");
export const updatePolicy = (id: number, p: PolicyUpdate) =>
  request<BackupPolicy>(`/api/backup/policies/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
export const getChanges = () => request<Change[]>("/api/changes");

// Access management (ADMIN only on the API)
export interface AppUser { id: number; username: string; role: Role; enabled: boolean; createdAt: string }
export const getUsers = () => request<AppUser[]>("/api/users");
export const createUser = (username: string, password: string, role: Role) =>
  request<AppUser>("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password, role }) });
export const updateUser = (id: number, role: Role, enabled: boolean, reason: string) =>
  request<AppUser>(`/api/users/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, enabled, reason }) });

// Automation Center: runs reported by the scripts, and the backup check (Nagios-style codes)
export interface AutomationRun { id: number; host: string; script: string; mode: string; exitCode: number; success: boolean; files: number | null; bytes: number | null; durationSec: number | null; message: string | null; at: string }
export interface CheckResult { code: number; status: "OK" | "WARNING" | "CRITICAL" | "UNKNOWN"; message: string; checkedAt: string }
export const getRuns = () => request<AutomationRun[]>("/api/automation/runs");
export const runBackupCheck = () => request<CheckResult>("/api/automation/backup-check", { method: "POST" });
export const recordExercise = (scenarioId: string, durationSec: number, stepsDone: number, notes: string) =>
  request<DrTest>("/api/dr/exercise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenarioId, durationSec, stepsDone, notes }) });
