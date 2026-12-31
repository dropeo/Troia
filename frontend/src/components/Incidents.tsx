import { useCallback, useEffect, useState } from "react";
import { Incident, IncidentEvent, OnCall, Priority, getIncident, getIncidents, getOnCall, incidentAction, openIncident, setOnCall } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) : "—");
const PRIORITY_HELP: Record<Priority, string> = { P1: "1h", P2: "4h", P3: "24h", P4: "72h" };

// Incident management: list with SLA, detail with timeline and actions (acknowledge, note, escalate, resolve),
// and the on-call rota that decides who receives an incident at each support level.
export default function Incidents({ role }: { role: string }) {
  const [list, setList] = useState<Incident[]>([]);
  const [rota, setRota] = useState<OnCall[]>([]);
  const [selected, setSelected] = useState<{ incident: Incident; timeline: IncidentEvent[] } | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", priority: "P3" as Priority });

  const load = useCallback(async () => {
    try { setList(await getIncidents()); setRota(await getOnCall()); } catch (e) { setError(td((e as Error).message)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function select(id: number) {
    setError(null);
    setText("");
    try { setSelected(await getIncident(id)); } catch (e) { setError(td((e as Error).message)); }
  }

  async function act(action: "ack" | "notes" | "escalate" | "resolve") {
    if (!selected) return;
    if (action !== "ack" && !text.trim()) { setError(tr("Escreva o texto (nota, motivo ou resolução).", "Write the text (note, reason or resolution).")); return; }
    try {
      await incidentAction(selected.incident.id, action, action === "ack" ? undefined : text.trim());
      await select(selected.incident.id);
      await load();
    } catch (e) { setError(td((e as Error).message)); }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const i = await openIncident({ title: form.title, source: "MANUAL", priority: form.priority });
      setForm({ title: "", priority: "P3" });
      await load();
      await select(i.id);
    } catch (err) { setError(td((err as Error).message)); }
  }

  async function changeOnCall(level: number, current: string) {
    const username = window.prompt(tr(`Novo responsável do nível ${level}:`, `New level ${level} on-call user:`), current);
    if (!username || username === current) return;
    const reason = window.prompt(tr("Motivo da alteração (fica no registo de alterações):", "Reason for the change (kept in the change log):"));
    if (!reason) return;
    try { await setOnCall(level, username, reason); await load(); } catch (e) { setError(td((e as Error).message)); }
  }

  const open = list.filter((i) => i.status !== "RESOLVED");
  const inc = selected?.incident;

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="kpis">
        <div className="card kpi"><span>{tr("Abertos", "Open")}</span><strong>{open.length}</strong></div>
        <div className="card kpi critical"><span>{tr("Fora do SLA", "Past SLA")}</span><strong>{open.filter((i) => i.overdue).length}</strong></div>
        <div className="card kpi"><span>{tr("Escalados (nível 2+)", "Escalated (level 2+)")}</span><strong>{open.filter((i) => i.level > 1).length}</strong></div>
        <div className="card kpi ok"><span>{tr("Resolvidos", "Resolved")}</span><strong>{list.length - open.length}</strong></div>
      </div>

      <div className="grid">
        <section className="card span2 table-wrap">
          <h3 className="panel-title"><Icon name="file" size={16} />{tr("Incidentes", "Incidents")}</h3>
          {list.length === 0 ? <p className="muted">{tr("Sem incidentes. Abra um a partir de Infraestrutura, Backup ou aqui.", "No incidents. Open one from Infrastructure, Backup or here.")}</p> : (
            <table>
              <thead><tr><th>#</th><th>{tr("Título", "Title")}</th><th>{tr("Prioridade", "Priority")}</th><th>{tr("Estado", "Status")}</th><th>{tr("Nível", "Level")}</th><th>{tr("Responsável", "Assignee")}</th><th>SLA</th></tr></thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id} className={inc?.id === i.id ? "selected" : ""} onClick={() => select(i.id)} style={{ cursor: "pointer" }}>
                    <td>{i.id}</td><td><button className="row-link" onClick={(e) => { e.stopPropagation(); select(i.id); }}>{i.title}</button></td><td>{i.priority}</td>
                    <td><span className={`status-pill ${i.status === "RESOLVED" ? "on" : i.status === "OPEN" ? "err" : "sim"}`}>{i.status}</span></td>
                    <td>N{i.level}</td><td>{i.assignee ?? "—"}</td>
                    <td className={i.overdue ? "fail" : ""}>{i.status === "RESOLVED" ? when(i.resolvedAt) : when(i.dueAt)}{i.overdue ? " ⚠" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h3 className="panel-title"><Icon name="refresh" size={16} />{tr("Escala de prevenção (on-call)", "On-call rota")}</h3>
          <table>
            <tbody>
              {rota.map((r) => (
                <tr key={r.level}>
                  <td>{tr("Nível", "Level")} {r.level}</td><td><b>{r.username}</b></td>
                  <td>{role === "ADMIN" && <button className="ghost small" onClick={() => changeOnCall(r.level, r.username)}>{tr("Alterar", "Change")}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">{tr("Um incidente novo vai para o nível 1; ao escalar, passa para quem está de prevenção no nível seguinte.", "A new incident goes to level 1; escalating hands it to the on-call person of the next level.")}</p>
          <form onSubmit={create} className="stack">
            <h4>{tr("Abrir incidente manual", "Open a manual incident")}</h4>
            <input required maxLength={150} aria-label={tr("Título", "Title")} placeholder={tr("Título", "Title")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <select aria-label={tr("Prioridade", "Priority")} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
              {(Object.keys(PRIORITY_HELP) as Priority[]).map((p) => <option key={p} value={p}>{p} · SLA {PRIORITY_HELP[p]}</option>)}
            </select>
            <button className="primary small">{tr("Abrir", "Open")}</button>
          </form>
        </section>
      </div>

      {inc && selected && (
        <section className="card">
          <h3 className="panel-title"><Icon name="radar" size={16} />#{inc.id} · {inc.title}</h3>
          <p className="muted small">
            {inc.source} · {inc.priority} · {tr("aberto por", "opened by")} {inc.openedBy} {when(inc.openedAt)} · SLA {when(inc.dueAt)}
          </p>
          {inc.description && <p>{inc.description}</p>}
          <ol className="timeline">
            {selected.timeline.map((ev, n) => (
              <li key={n}><b>{ev.kind}</b> · {ev.author} · <span className="muted">{when(ev.at)}</span>{ev.text && <div>{ev.text}</div>}</li>
            ))}
          </ol>
          {inc.status !== "RESOLVED" ? (
            <div className="stack">
              <textarea rows={2} maxLength={1000} aria-label={tr("Texto", "Text")} placeholder={tr("Nota, motivo do escalamento ou resolução", "Note, escalation reason or resolution")} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="row">
                {inc.status === "OPEN" && <button className="ghost small" onClick={() => act("ack")}>{tr("Assumir", "Acknowledge")}</button>}
                <button className="ghost small" onClick={() => act("notes")}>{tr("Adicionar nota", "Add note")}</button>
                {inc.level < 3 && <button className="ghost small" onClick={() => act("escalate")}>{tr(`Escalar para nível ${inc.level + 1}`, `Escalate to level ${inc.level + 1}`)}</button>}
                <button className="primary small" onClick={() => act("resolve")}>{tr("Resolver", "Resolve")}</button>
              </div>
            </div>
          ) : <p className="pass">{tr("Resolvido", "Resolved")} {when(inc.resolvedAt)}</p>}
        </section>
      )}
    </>
  );
}
