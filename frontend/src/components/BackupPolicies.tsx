import { useCallback, useEffect, useState } from "react";
import { BackupMethod, BackupPolicy, Change, Frequency, PolicyUpdate, getChanges, getPolicies, updatePolicy } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";

const METHODS: BackupMethod[] = ["FULL", "INCREMENTAL", "DIFFERENTIAL"];
const FREQS: Frequency[] = ["HOURLY", "DAILY", "WEEKLY", "MONTHLY"];
const when = (iso: string) => new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });

// Backup policies (method, schedule, retention, RPO, repository) and the change log that records every edit.
// Only ADMIN edits; each change needs a reason, like a change request in a CAB process.
export default function BackupPolicies({ role }: { role: string }) {
  const [policies, setPolicies] = useState<BackupPolicy[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [edit, setEdit] = useState<(PolicyUpdate & { id: number; name: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setPolicies(await getPolicies()); setChanges(await getChanges()); } catch (e) { setError(td((e as Error).message)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function start(p: BackupPolicy) {
    const { id, name, method, frequency, runAt, retentionPoints, rpoHours, repository, immutableCopy, enabled } = p;
    setEdit({ id, name, method, frequency, runAt, retentionPoints, rpoHours, repository, immutableCopy, enabled, reason: "" });
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const { id, name: _name, ...body } = edit;
    try { await updatePolicy(id, body); setEdit(null); await load(); } catch (err) { setError(td((err as Error).message)); }
  }

  const set = <K extends keyof PolicyUpdate>(k: K, v: PolicyUpdate[K]) => edit && setEdit({ ...edit, [k]: v });

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="database" size={16} />{tr("Políticas de backup", "Backup policies")}</h3>
        <table>
          <thead><tr>
            <th>{tr("Política", "Policy")}</th><th>{tr("Workload", "Workload")}</th><th>{tr("Método", "Method")}</th><th>{tr("Agendamento", "Schedule")}</th>
            <th>{tr("Retenção", "Retention")}</th><th>RPO</th><th>{tr("Repositório", "Repository")}</th><th>{tr("Cópia imutável", "Immutable copy")}</th><th></th>
          </tr></thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p.id} className={p.enabled ? "" : "muted"}>
                <td><b>{p.name}</b>{!p.enabled && <> · {tr("desativada", "disabled")}</>}</td><td className="small">{p.workload}</td>
                <td>{p.method}</td><td>{p.frequency} {p.runAt}</td><td>{p.retentionPoints} {tr("pontos", "points")}</td>
                <td className={p.meetsRpo ? "" : "rpo-bad"} title={p.meetsRpo ? "" : tr("O agendamento não cumpre o RPO", "The schedule cannot meet the RPO")}>{p.rpoHours}h{p.meetsRpo ? "" : " ⚠"}</td>
                <td>{p.repository}</td><td>{p.immutableCopy ? "✓" : <span className="fail">✗</span>}</td>
                <td>{role === "ADMIN" && <button className="ghost small" onClick={() => start(p)}>{tr("Editar", "Edit")}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">{tr(
          "⚠ = o backup corre com menos frequência do que o RPO exige. Sem cópia imutável a política não cumpre a regra 3-2-1 contra ransomware.",
          "⚠ = the backup runs less often than the RPO requires. Without an immutable copy the policy does not meet the 3-2-1 rule against ransomware.")}</p>

        {edit && (
          <form onSubmit={save} className="policy-form">
            <h4>{tr("Editar", "Edit")} · {edit.name}</h4>
            <label>{tr("Método", "Method")}<select value={edit.method} onChange={(e) => set("method", e.target.value as BackupMethod)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label>{tr("Frequência", "Frequency")}<select value={edit.frequency} onChange={(e) => set("frequency", e.target.value as Frequency)}>{FREQS.map((f) => <option key={f}>{f}</option>)}</select></label>
            <label>{tr("Hora", "Time")}<input type="time" required value={edit.runAt} onChange={(e) => set("runAt", e.target.value)} /></label>
            <label>{tr("Retenção (pontos)", "Retention (points)")}<input type="number" min={1} max={365} required value={edit.retentionPoints} onChange={(e) => set("retentionPoints", +e.target.value)} /></label>
            <label>RPO (h)<input type="number" min={1} max={744} required value={edit.rpoHours} onChange={(e) => set("rpoHours", +e.target.value)} /></label>
            <label>{tr("Repositório", "Repository")}<input required maxLength={80} value={edit.repository} onChange={(e) => set("repository", e.target.value)} /></label>
            <label className="check"><input type="checkbox" checked={edit.immutableCopy} onChange={(e) => set("immutableCopy", e.target.checked)} />{tr("Cópia imutável", "Immutable copy")}</label>
            <label className="check"><input type="checkbox" checked={edit.enabled} onChange={(e) => set("enabled", e.target.checked)} />{tr("Ativa", "Enabled")}</label>
            <label className="wide">{tr("Motivo da alteração (obrigatório)", "Reason for the change (required)")}
              <input required maxLength={300} placeholder={tr("ex.: CHG-1024 aumentar retenção para auditoria", "e.g. CHG-1024 raise retention for audit")} value={edit.reason} onChange={(e) => set("reason", e.target.value)} /></label>
            <div className="row wide"><button className="primary small">{tr("Guardar", "Save")}</button><button type="button" className="ghost small" onClick={() => setEdit(null)}>{tr("Cancelar", "Cancel")}</button></div>
          </form>
        )}
      </section>

      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="file" size={16} />{tr("Registo de alterações", "Change log")}</h3>
        {changes.length === 0 ? <p className="muted">{tr("Ainda sem alterações.", "No changes yet.")}</p> : (
          <table>
            <thead><tr><th>{tr("Data", "Date")}</th><th>{tr("Quem", "Who")}</th><th>{tr("Área", "Area")}</th><th>{tr("Alvo", "Target")}</th><th>{tr("Antes", "Before")}</th><th>{tr("Depois", "After")}</th><th>{tr("Motivo", "Reason")}</th></tr></thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.id}><td>{when(c.at)}</td><td>{c.actor}</td><td>{c.area}</td><td>{c.target}</td>
                  <td className="small muted">{c.before ?? "—"}</td><td className="small">{c.after ?? "—"}</td><td>{c.reason}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
