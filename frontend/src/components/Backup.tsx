import { useEffect, useState } from "react";
import { BackupOverview, getBackup } from "../api";
import { locale, tr } from "../i18n";

const PILL = { CONNECTED: "on", SIMULATION: "sim", DISCONNECTED: "off", ERROR: "err" } as const;
const COLORS = { SUCCESS: "var(--ok)", WARNING: "var(--medium)", FAILED: "var(--critical)" };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) : "—");
const dur = (s: number | null) => (s == null ? "—" : `${Math.floor(s / 60)}m ${s % 60}s`);

// Backup Management: job results, RPO compliance and retention. The status pill always says where the
// data comes from (Veeam, lab simulation, or nothing), so simulated jobs are never read as real ones.
export default function Backup() {
  const [data, setData] = useState<BackupOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getBackup().then(setData).catch((e) => setError(e.message)); }, []);

  if (error) return <div className="card error">{error}</div>;
  if (!data) return <div className="card muted">{tr("A carregar…", "Loading…")}</div>;

  const total = data.success + data.warning + data.failed;
  // Conic gradient = donut chart without a chart library
  const a = (data.success / (total || 1)) * 360, b = a + (data.warning / (total || 1)) * 360;
  const donut = `conic-gradient(${COLORS.SUCCESS} 0 ${a}deg, ${COLORS.WARNING} ${a}deg ${b}deg, ${COLORS.FAILED} ${b}deg 360deg)`;
  const now = Date.now();
  const breached = (j: BackupOverview["jobs"][number]) =>
    j.rpoHours != null && (!j.lastSuccess || now - Date.parse(j.lastSuccess) > j.rpoHours * 3_600_000);

  return (
    <>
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
        <div className="card donut-row">
          <div className="donut" style={{ background: donut }} data-total={total} role="img"
            aria-label={`${data.success} success, ${data.warning} warning, ${data.failed} failed`} />
          <ul className="legend">
            <li><i style={{ background: COLORS.SUCCESS }} />{tr("Sucesso", "Success")} · {data.success}</li>
            <li><i style={{ background: COLORS.WARNING }} />{tr("Aviso", "Warning")} · {data.warning}</li>
            <li><i style={{ background: COLORS.FAILED }} />{tr("Falha", "Failed")} · {data.failed}</li>
          </ul>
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
                <th>{tr("Tamanho", "Size")}</th><th>{tr("Retenção", "Retention")}</th><th>RPO</th><th>{tr("Repositório", "Repository")}</th>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
