import { useEffect, useState } from "react";
import { HostMetrics, InfraOverview, getInfra } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";
import OpenIncidentButton from "./OpenIncidentButton";

const PILL = { CONNECTED: "on", SIMULATION: "sim", DISCONNECTED: "off", ERROR: "err" } as const;
// Same thresholds as the Zabbix templates: warn at 80%, critical at 90%
const level = (v: number) => (v >= 90 ? "var(--critical)" : v >= 80 ? "var(--medium)" : "var(--primary)");

function Meter({ value }: { value: number | null }) {
  if (value == null) return <span className="muted">—</span>;
  return (
    <div className="meter">
      <div className="track"><span style={{ width: `${value}%`, background: level(value) }} /></div>
      <small>{value.toFixed(1)}%</small>
    </div>
  );
}

const health = (h: HostMetrics) =>
  !h.available ? "down" : Math.max(h.cpuPct ?? 0, h.memPct ?? 0, h.diskPct ?? 0) >= 80 || h.services.some((s) => !s.running) ? "warn" : "ok";

// Infrastructure Monitoring: Linux and Windows servers from Zabbix (or labelled lab data).
export default function Infrastructure() {
  const [data, setData] = useState<InfraOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Refresh every 30 s while the tab is visible, so the agent's real readings move on screen
  useEffect(() => {
    const load = () => { if (!document.hidden) getInfra().then(setData).catch((e) => setError(td(e.message))); };
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  if (error) return <div role="alert" className="card error">{error}</div>;
  if (!data) return <div className="card skeleton" role="status" aria-label={tr("A carregar", "Loading")} />;
  const up = data.hosts.filter((h) => h.available).length;
  const cpu = data.hosts.filter((h) => h.cpuPct != null);

  return (
    <>
      <section className="card table-wrap">
        <span className={`status-pill ${data.agents.length ? "on" : "off"}`}>{data.agents.length ? "CONNECTED" : "DISCONNECTED"}</span>
        <h2>{tr("Máquinas reais (agente C#)", "Real machines (C# agent)")}</h2>
        {data.agents.length === 0 ? (
          <p className="muted small">{tr("Nenhum agente ligado. Corra agent/Start-Agent.ps1 num PC Windows para ver dados reais aqui.",
            "No agent connected. Run agent/Start-Agent.ps1 on a Windows PC to see real data here.")}</p>
        ) : (
          <table>
            <thead><tr><th>Host</th><th>{tr("Sistema", "OS")}</th><th>{tr("Estado", "Status")}</th><th>CPU</th><th>{tr("Memória", "Memory")}</th><th>{tr("Disco do sistema", "System disk")}</th><th>Uptime</th><th>{tr("Serviços", "Services")}</th><th>{tr("Último envio", "Last report")}</th></tr></thead>
            <tbody>
              {data.agents.map(({ metrics: h, uptimeHours, lastSeen, stale }) => (
                <tr key={h.name}>
                  <td><b>{h.name}</b><div className="muted small">{h.ip ?? ""}</div></td><td className="small">{h.os}</td>
                  <td className={stale ? "fail" : "pass"}>{stale ? tr("Sem dados", "No data") : tr("Online", "Online")}</td>
                  <td><Meter value={h.cpuPct} /></td><td><Meter value={h.memPct} /></td><td><Meter value={h.diskPct} /></td>
                  <td>{uptimeHours == null ? "—" : uptimeHours >= 48 ? `${(uptimeHours / 24).toFixed(1)} d` : `${uptimeHours.toFixed(1)} h`}</td>
                  <td>{h.services.map((s) => <span key={s.name} className={`svc ${s.running ? "up" : "down"}`}>{s.running ? "●" : "○"} {s.name}</span>)}</td>
                  <td className="small">{new Date(lastSeen).toLocaleTimeString(locale())}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="card">
        <span className={`status-pill ${PILL[data.status]}`}>{data.status === "SIMULATION" ? "Simulation Mode" : data.status}</span>
        <h2>{data.source}</h2>
        {data.message && <p className="muted small">{data.message}</p>}
      </div>

      <div className="kpis">
        <div className="card kpi"><span>{tr("Servidores", "Hosts")}</span><strong>{data.hosts.length}</strong></div>
        <div className="card kpi ok"><span>{tr("Disponíveis", "Available")}</span><strong>{up}</strong></div>
        <div className="card kpi critical"><span>{tr("Problemas ativos", "Active problems")}</span><strong>{data.problems.length}</strong></div>
        <div className="card kpi"><span>{tr("CPU média", "Average CPU")}</span>
          <strong>{cpu.length ? `${(cpu.reduce((n, h) => n + h.cpuPct!, 0) / cpu.length).toFixed(1)}%` : "—"}</strong></div>
      </div>

      <div className="grid">
        <section className="card">
          <h3 className="panel-title"><Icon name="grid" size={16} />{tr("Mapa de disponibilidade", "Availability map")}</h3>
          <div className="hexes">
            {data.hosts.map((h) => <div key={h.name} className={`hex ${health(h)}`} title={`${h.name} · ${h.os}`}>{h.name}</div>)}
          </div>
        </section>
        <section className="card span2">
          <h3 className="panel-title"><Icon name="radar" size={16} />{tr("Problemas ativos", "Active problems")}</h3>
          {data.problems.length === 0 ? <p className="muted">{tr("Sem problemas.", "No problems.")}</p> : (
            <ul className="threats">
              {data.problems.map((p) => (
                <li key={p.host + p.name} className={p.severity === "HIGH" || p.severity === "DISASTER" ? "CRITICAL" : "MEDIUM"}>
                  <span><b>{p.host}</b> · {p.name}</span>
                  <small>{p.severity} · {tr("desde", "since")} {new Date(p.since).toLocaleString(locale(), { timeStyle: "short", dateStyle: "short" })}</small>
                  <OpenIncidentButton incident={{ title: `${p.host}: ${p.name}`, source: "INFRA", sourceRef: `infra:${p.host}:${p.name}`,
                    priority: p.severity === "DISASTER" ? "P1" : p.severity === "HIGH" ? "P2" : "P3" }} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="server" size={16} />{tr("Servidores", "Hosts")}</h3>
        <table>
          <thead><tr><th>Host</th><th>{tr("Sistema", "OS")}</th><th>IP</th><th>{tr("Estado", "Status")}</th><th>CPU</th><th>{tr("Memória", "Memory")}</th><th>{tr("Disco", "Disk")}</th><th>{tr("Serviços", "Services")}</th></tr></thead>
          <tbody>
            {data.hosts.map((h) => (
              <tr key={h.name}>
                <td><b>{h.name}</b></td><td>{h.os}</td><td>{h.ip ?? "—"}</td>
                <td className={h.available ? "pass" : "fail"}>{h.available ? tr("Disponível", "Up") : tr("Indisponível", "Down")}</td>
                <td><Meter value={h.cpuPct} /></td><td><Meter value={h.memPct} /></td><td><Meter value={h.diskPct} /></td>
                <td>{h.services.length ? h.services.map((s) => <span key={s.name} className={`svc ${s.running ? "up" : "down"}`}>{s.running ? "●" : "○"} {s.name}</span>) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
