import { useEffect, useState } from "react";
import { BackupOverview, getBackup, getVeeamAgentRuns, VeeamAgentRun } from "../api";
import { locale, tr } from "../i18n";
import Donut from "./Donut";
import OpenIncidentButton from "./OpenIncidentButton";

const PILL = { CONNECTED: "on", SIMULATION: "sim", DISCONNECTED: "off", ERROR: "err" } as const;
const COLORS = { SUCCESS: "var(--ok)", WARNING: "var(--medium)", FAILED: "var(--critical)" };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) : "—");
const dur = (s: number | null) => (s == null ? "—" : `${Math.floor(s / 60)}m ${s % 60}s`);

// Backup Management: job results, RPO compliance and retention. The status pill always says where the
// data comes from (Veeam, lab simulation, or nothing), so simulated jobs are never read as real ones.
export default function Backup() {
  const [data, setData] = useState<BackupOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agentRuns, setAgentRuns] = useState<VeeamAgentRun[]>([]);

  useEffect(() => {
    getBackup().then(setData).catch((e) => setError(e.message));
    getVeeamAgentRuns().then(setAgentRuns).catch(() => setAgentRuns([]));   // optional section: never blocks the page
  }, []);

  if (error) return <div role="alert" className="card error">{error}</div>;
  if (!data) return <div className="card skeleton" role="status" aria-label={tr("A carregar", "Loading")} />;

  const total = data.success + data.warning + data.failed;
  const now = Date.now();
  const breached = (j: BackupOverview["jobs"][number]) =>
    j.rpoHours != null && (!j.lastSuccess || now - Date.parse(j.lastSuccess) > j.rpoHours * 3_600_000);

  return (
    <>
      <div className="card table-wrap">
        <span className={`status-pill ${agentRuns.length ? "on" : "off"}`}>{agentRuns.length ? "CONNECTED" : "DISCONNECTED"}</span>
        <h2>Veeam Agent for Windows</h2>
        <p className="muted small">{agentRuns.length
          ? tr(`Execuções reais, lidas do registo de eventos do Windows (evento 190). Último envio: ${when(agentRuns[0].receivedAt)}.`,
               `Real runs, read from the Windows event log (event 190). Last report: ${when(agentRuns[0].receivedAt)}.`)
          : tr("Nenhuma execução recebida. Corra automation/powershell/Send-VeeamAgentRuns.ps1 no PC protegido.",
               "No runs received yet. Run automation/powershell/Send-VeeamAgentRuns.ps1 on the protected PC.")}</p>
        {agentRuns.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{tr("Tarefa", "Job")}</th><th>Host</th><th>{tr("Resultado", "Result")}</th><th>{tr("Terminou", "Finished")}</th>
                <th>{tr("Duração", "Duration")}</th><th>{tr("Detalhes", "Details")}</th><th></th>
              </tr>
            </thead>
            <tbody>
              {agentRuns.map((r) => (
                <tr key={r.id}>
                  <td>{r.job}</td><td>{r.host}</td><td><span className={`res ${r.result}`}>{r.result}</span></td>
                  <td>{when(r.finishedAt)}</td><td>{dur(r.durationSec)}</td><td>{r.details ?? "—"}</td>
                  <td>{r.result === "FAILED" && (
                    <OpenIncidentButton incident={{ title: `Veeam Agent FAILED: ${r.job} on ${r.host}`, source: "BACKUP",
                      sourceRef: `veeam-agent:${r.host}:${r.job}`, priority: "P2", description: r.details ?? undefined }} />
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <span className={`status-pill ${PILL[data.status]}`}>{data.status === "SIMULATION" ? "Simulation Mode" : data.status}</span>
        <h2>{data.source}</h2>
        {data.message && <p className="muted small">{data.message}</p>}
      </div>

      <div className="kpis">
        <div className="card kpi"><span>{tr("Tarefas", "Jobs")}</span><strong>{data.jobs.length}</strong></div>
        <div className="card kpi ok"><span>{tr("Sucesso", "Success")}</span><strong>{data.success}</strong></div>
        <div className="card kpi medium"><span>{tr("Avisos", "Warnings")}</span><strong>{data.warning}</strong></div>
        <div className="card kpi critical"><span>{tr("Falhas / RPO violado", "Failed / RPO breached")}</span><strong>{data.failed} / {data.rpoBreaches}</strong></div>
      </div>

      {total > 0 && (
        <div className="card">
          <Donut slices={[
            { label: tr("Sucesso", "Success"), value: data.success, color: COLORS.SUCCESS },
            { label: tr("Aviso", "Warning"), value: data.warning, color: COLORS.WARNING },
            { label: tr("Falha", "Failed"), value: data.failed, color: COLORS.FAILED }]} />
        </div>
      )}

      {data.jobs.length > 0 && (
        <div className="card table-wrap">
          <h2>{tr("Tarefas de backup", "Backup jobs")}</h2>
          <table>
            <thead>
              <tr>
                <th>{tr("Tarefa", "Job")}</th><th>{tr("Plataforma", "Platform")}</th><th>{tr("Método", "Method")}</th>
                <th>{tr("Resultado", "Result")}</th><th>{tr("Última execução", "Last run")}</th><th>{tr("Duração", "Duration")}</th>
                <th>{tr("Tamanho", "Size")}</th><th>{tr("Retenção", "Retention")}</th><th>RPO</th><th>{tr("Repositório", "Repository")}</th><th></th>
              </tr>
            </thead>
            <tbody>
              {data.jobs.map((j) => (
                <tr key={j.name}>
                  <td>{j.name}</td><td>{j.platform ?? "—"}</td><td>{j.method ?? "—"}</td>
                  <td><span className={`res ${j.lastResult}`}>{j.lastResult}</span></td>
                  <td>{when(j.lastRun)}</td><td>{dur(j.durationSec)}</td>
                  <td>{j.sizeGb == null ? "—" : `${j.sizeGb} GB`}</td>
                  <td>{j.retention == null ? "—" : `${j.retention} ${tr("pontos", "points")}`}</td>
                  <td className={breached(j) ? "rpo-bad" : ""}>{j.rpoHours == null ? "—" : `${j.rpoHours}h${breached(j) ? " ⚠" : ""}`}</td>
                  <td>{j.repository ?? "—"}</td>
                  <td>{(j.lastResult === "FAILED" || breached(j)) && (
                    <OpenIncidentButton incident={{ title: `Backup ${j.lastResult}: ${j.name}`, source: "BACKUP", sourceRef: `backup:${j.name}`,
                      priority: breached(j) ? "P2" : "P3", description: `Last success ${j.lastSuccess ?? "never"}, RPO ${j.rpoHours}h, repository ${j.repository}` }} />
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
