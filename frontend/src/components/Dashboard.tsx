import { useCallback, useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { locale, td, tr } from "../i18n";
import { Alert, BackupOverview, IntegrationStatus, getInfra, SecurityEvent, Severity, Summary, getAlerts, getBackup, getEvents, getSummary, resolveAlert } from "../api";
import Donut from "./Donut";
import { Icon } from "./Icon";
import { PAGES, PageId } from "../pages";

const SEV_COLOR: Record<Severity, string> = { CRITICAL: "var(--critical)", HIGH: "var(--high)", MEDIUM: "var(--medium)", LOW: "var(--ok)" };
const PILL = { CONNECTED: "on", SIMULATION: "sim", DISCONNECTED: "off", ERROR: "err" } as const;

const SEVERITY_LABEL: Record<Severity, [string, string]> = {
  LOW: ["Baixa", "Low"],
  MEDIUM: ["Média", "Medium"],
  HIGH: ["Alta", "High"],
  CRITICAL: ["Crítica", "Critical"],
};

const TYPE_LABEL: Record<string, [string, string]> = {
  FAILED_LOGIN: ["Login falhado", "Failed login"],
  TRAFFIC: ["Tráfego", "Traffic"],
  SUSPICIOUS_ACCESS: ["Acesso suspeito", "Suspicious access"],
  ADMIN_ACTIVITY: ["Atividade administrativa", "Admin activity"],
};

function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge sev-${severity.toLowerCase()}`}>{tr(...SEVERITY_LABEL[severity])}</span>;
}

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(locale());

export default function Dashboard({ onOpen }: { onOpen?: (id: PageId) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [backup, setBackup] = useState<BackupOverview | null>(null);

  // Backup state changes slowly: read once, not on the 3-second refresh
  const [infra, setInfra] = useState<IntegrationStatus | null>(null);
  useEffect(() => {
    getBackup().then(setBackup).catch(() => setBackup(null));
    getInfra().then((i) => setInfra(i.status)).catch(() => setInfra(null));
  }, []);

  const load = useCallback(async () => {
    try {
      const [s, a, e] = await Promise.all([getSummary(), getAlerts(), getEvents()]);
      setSummary(s);
      setAlerts(a);
      setEvents(e);
      setError(null);
    } catch (err) {
      setError(td((err as Error).message));
    }
  }, []);

  useEffect(() => {
    load();
    // Refresh every 15 s, and only while the tab is visible: keeps the free-tier API well under its rate limit
    // Coming back to the tab reads at once: the numbers on screen could be hours old
    const refresh = () => { if (document.visibilityState === "visible") load(); };
    const id = setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  async function handleResolve(id: number) {
    try {
      await resolveAlert(id);
      await load();
    } catch (err) {
      setError(td((err as Error).message));
    }
  }

  const chartData =
    summary?.hourly.map((h) => ({
      hora: new Date(h.hour).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
      eventos: h.count,
    })) ?? [];

  return (
    <>
      {error && <p className="error">{error}</p>}

      <section className="kpis">
        <div className="card kpi">
          <span className="muted">{tr("Eventos analisados", "Events analysed")}</span>
          <strong>{summary?.totalEvents ?? "–"}</strong>
        </div>
        <div className={`card kpi critical${summary?.openCriticalAlerts === 0 ? " zero" : ""}`}>
          <span className="muted">{tr("Alertas críticos abertos", "Open critical alerts")}</span>
          <strong>{summary?.openCriticalAlerts ?? "–"}</strong>
        </div>
        <div className={`card kpi medium${summary?.openMediumAlerts === 0 ? " zero" : ""}`}>
          <span className="muted">{tr("Alertas médios abertos", "Open medium alerts")}</span>
          <strong>{summary?.openMediumAlerts ?? "–"}</strong>
        </div>
        <div className="card kpi ok">
          <span className="muted">{tr("Incidentes resolvidos", "Resolved incidents")}</span>
          <strong>{summary?.resolvedIncidents ?? "–"}</strong>
        </div>
      </section>

      <div className="grid">
        <section className="card">
          <h3 className="panel-title"><Icon name="shield" size={16} />{tr("Distribuição de alertas", "Alerts distribution")}</h3>
          <Donut slices={(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as Severity[]).map((sev) => ({
            label: tr(...SEVERITY_LABEL[sev]), color: SEV_COLOR[sev], value: alerts.filter((a) => a.severity === sev).length }))} />
        </section>

        <section className="card">
          <h3 className="panel-title"><Icon name="database" size={16} />{tr("Proteção de dados", "Data protection")}
            {backup && <span className={`status-pill ${PILL[backup.status]}`}>{backup.status === "SIMULATION" ? "Simulation" : backup.status}</span>}
          </h3>
          {backup ? (
            <>
              <Donut slices={[
                { label: tr("Sucesso", "Success"), value: backup.success, color: "var(--ok)" },
                { label: tr("Aviso", "Warning"), value: backup.warning, color: "var(--medium)" },
                { label: tr("Falha", "Failed"), value: backup.failed, color: "var(--critical)" }]} />
              <p className="muted small">{tr("RPO violado em", "RPO breached on")} <b className={backup.rpoBreaches ? "rpo-bad" : ""}>{backup.rpoBreaches}</b> {tr("tarefa(s)", "job(s)")}</p>
            </>
          ) : <p className="muted">{tr("Sem dados de backup", "No backup data")}</p>}
        </section>

        <section className="card">
          <h3 className="panel-title"><Icon name="radar" size={16} />{tr("Últimas ameaças", "Latest threats")}</h3>
          {alerts.length === 0 ? <p className="muted">{tr("Sem ameaças. Simule um ataque no Security Center.", "No threats. Simulate an attack in the Security Center.")}</p> : (
            <ul className="threats">
              {alerts.slice(0, 4).map((a) => (
                <li key={a.id} className={a.severity}>
                  <span>{td(a.title)}</span>
                  <small>{fmtTime(a.createdAt)} · {a.sourceIp ?? "–"} · {a.status === "OPEN" ? tr("Aberto", "Open") : tr("Resolvido", "Resolved")}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card span2">
          <h3 className="panel-title"><Icon name="traffic" size={16} />{tr("Atividade por hora (últimas 24h)", "Activity per hour (last 24h)")}</h3>
          <div className="chart-box">
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="teal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#19c2a6" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#19c2a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#222b2d" />
                <XAxis dataKey="hora" stroke="#869593" fontSize={12} tickLine={false} />
                <YAxis allowDecimals={false} stroke="#869593" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: "#111618", border: "1px solid #222b2d", borderRadius: 8 }} />
                <Area type="monotone" dataKey="eventos" name={tr("eventos", "events")} stroke="#19c2a6" strokeWidth={2} fill="url(#teal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <h3 className="panel-title"><Icon name="grid" size={16} />{tr("Eventos por tipo", "Events by type")}</h3>
          <ul className="bars">
            {Object.keys(TYPE_LABEL).map((t) => {
              const n = events.filter((e) => e.type === t).length;
              return (
                <li key={t}>
                  <span>{tr(...TYPE_LABEL[t])}</span><b>{n}</b>
                  <div className="track"><span style={{ width: `${events.length ? (n / events.length) * 100 : 0}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="card">
        <h3 className="panel-title"><Icon name="server" size={16} />{tr("Módulos da plataforma", "Platform modules")}</h3>
        <div className="modules">
          {PAGES.filter((p) => p.id !== "overview").map((p) => {
            // Honest status per module: live, lab simulation, or not built yet
            const integration = p.id === "backup" ? backup?.status : p.id === "infra" ? infra : null;
            const [cls, label] = integration ? [PILL[integration], integration === "SIMULATION" ? "Simulation" : integration]
              : p.phase === 1 ? ["on", tr("Ativo", "Active")] : ["off", `${tr("Fase", "Phase")} ${p.phase}`];
            return (
              <button key={p.id} className="module" onClick={() => onOpen?.(p.id)}>
                <span className="panel-title" style={{ margin: 0 }}><Icon name={p.icon} size={16} />{tr(p.pt, p.en)}</span>
                <span className={`status-pill ${cls}`}>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2>{tr("Alertas e incidentes", "Alerts and incidents")}</h2>
        {alerts.length === 0 ? (
          <p className="muted">{tr("Sem alertas. Vai ao Simulador e gera um cenário.", "No alerts. Go to the Simulator and run a scenario.")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{tr("Hora", "Time")}</th><th>{tr("Gravidade", "Severity")}</th><th>{tr("Alerta", "Alert")}</th><th>IP</th><th>{tr("Detalhe", "Detail")}</th><th>{tr("Estado", "Status")}</th><th></th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td className="num">{fmtTime(a.createdAt)}</td>
                    <td><SeverityBadge severity={a.severity} /></td>
                    <td>{td(a.title)}</td>
                    <td className="ip">{a.sourceIp ?? "–"}</td>
                    <td className="muted">{td(a.description)}</td>
                    <td>{a.status === "OPEN" ? tr("Aberto", "Open") : tr(`Resolvido (${a.resolvedBy})`, `Resolved (${a.resolvedBy})`)}</td>
                    <td>
                      {a.status === "OPEN" && (
                        <button className="primary small" onClick={() => handleResolve(a.id)}>{tr("Encerrar", "Close")}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>{tr("Últimos eventos", "Latest events")}</h2>
        {events.length === 0 ? (
          <p className="muted">{tr("Ainda não há eventos.", "No events yet.")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>{tr("Hora", "Time")}</th><th>{tr("Tipo", "Type")}</th><th>{tr("Gravidade", "Severity")}</th><th>{tr("IP de origem", "Source IP")}</th><th>{tr("Mensagem", "Message")}</th></tr>
              </thead>
              <tbody>
                {events.slice(0, 25).map((e) => (
                  <tr key={e.id}>
                    <td className="num">{fmtTime(e.occurredAt)}</td>
                    <td>{TYPE_LABEL[e.type] ? tr(...TYPE_LABEL[e.type]) : e.type}</td>
                    <td><SeverityBadge severity={e.severity} /></td>
                    <td className="ip">{e.sourceIp}</td>
                    <td className="muted">
                      {td(e.message)}
                      {e.requestsPerMinute != null && ` (${e.requestsPerMinute} ${tr("pedidos/min", "requests/min")})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
