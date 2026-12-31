import { useEffect, useState } from "react";
import {
  BackupOverview, BackupPolicy, Change, DrTest, Incident, InfraOverview,
  getBackup, getChanges, getDr, getIncidents, getInfra, getPolicies,
} from "../api";
import { locale, td, tr } from "../i18n";

interface Data { backup: BackupOverview; policies: BackupPolicy[]; incidents: Incident[]; dr: DrTest[]; infra: InfraOverview; changes: Change[] }

const pct = (a: number, b: number) => (b === 0 ? "—" : `${Math.round((100 * a) / b)}%`);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) : "—");
const DAYS = 30;

// Operations report for the last 30 days: backup, policies, incidents, recovery tests and changes.
// Built from the same API data the other pages show; "Print / PDF" uses the browser's own PDF export.
export default function Reports() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getBackup(), getPolicies(), getIncidents(), getDr(), getInfra(), getChanges()])
      .then(([backup, policies, incidents, dr, infra, changes]) => setData({ backup, policies, incidents, dr: dr.tests, infra, changes }))
      .catch((e) => setError(td(e.message)));
  }, []);

  if (error) return <div role="alert" className="card error">{error}</div>;
  if (!data) return <div className="card skeleton" role="status" aria-label={tr("A gerar", "Generating")} />;

  const since = Date.now() - DAYS * 86_400_000;
  const recent = <T,>(rows: T[], at: (r: T) => string | null) => rows.filter((r) => { const t = at(r); return t != null && Date.parse(t) >= since; });
  const { backup, policies } = data;
  const incidents = recent(data.incidents, (i) => i.openedAt);
  const resolved = incidents.filter((i) => i.resolvedAt);
  const mttrH = resolved.length ? resolved.reduce((s, i) => s + (Date.parse(i.resolvedAt!) - Date.parse(i.openedAt)), 0) / resolved.length / 3_600_000 : null;
  const dr = recent(data.dr.filter((t) => t.mode === "REAL"), (t) => t.executedAt);
  const changes = recent(data.changes, (c) => c.at);
  const total = backup.jobs.length;

  // Findings an auditor or manager would ask about, in priority order
  const findings: string[] = [];
  if (backup.failed) findings.push(tr(`${backup.failed} tarefa(s) de backup falharam na última execução.`, `${backup.failed} backup job(s) failed on their last run.`));
  if (backup.rpoBreaches) findings.push(tr(`${backup.rpoBreaches} tarefa(s) fora do RPO: perda de dados acima do objetivo em caso de desastre.`, `${backup.rpoBreaches} job(s) outside their RPO: data loss above the objective in a disaster.`));
  policies.filter((p) => p.enabled && !p.meetsRpo).forEach((p) => findings.push(tr(`Política "${p.name}": o agendamento (${p.frequency}) não cumpre o RPO de ${p.rpoHours}h.`, `Policy "${p.name}": its schedule (${p.frequency}) cannot meet the ${p.rpoHours}h RPO.`)));
  policies.filter((p) => p.enabled && !p.immutableCopy).forEach((p) => findings.push(tr(`Política "${p.name}" sem cópia imutável (regra 3-2-1, proteção contra ransomware).`, `Policy "${p.name}" has no immutable copy (3-2-1 rule, ransomware protection).`)));
  if (dr.length === 0) findings.push(tr(`Nenhum teste de restore nos últimos ${DAYS} dias: a recuperação não está comprovada.`, `No restore test in the last ${DAYS} days: recovery is not proven.`));
  const overdue = data.incidents.filter((i) => i.overdue);
  if (overdue.length) findings.push(tr(`${overdue.length} incidente(s) abertos fora do SLA.`, `${overdue.length} open incident(s) past their SLA.`));

  return (
    <article className="report">
      <div className="row no-print">
        <button className="primary small" onClick={() => window.print()}>{tr("Imprimir / guardar PDF", "Print / save as PDF")}</button>
        <span className="muted small">{tr("No diálogo de impressão escolha \"Guardar como PDF\".", "In the print dialog choose \"Save as PDF\".")}</span>
      </div>

      <header className="card">
        <h2>{tr("Relatório de operações de backup e recuperação", "Backup and recovery operations report")}</h2>
        <p className="muted small">{tr("Período", "Period")}: {tr(`últimos ${DAYS} dias`, `last ${DAYS} days`)} · {tr("gerado em", "generated")} {when(new Date().toISOString())} ·
          {" "}{tr("fonte de backup", "backup source")}: {backup.source} ({backup.status}) · {tr("monitorização", "monitoring")}: {data.infra.source} ({data.infra.status})
          {data.infra.agents.length > 0 && <> + {data.infra.agents.length} {tr("máquina(s) real(is) via agente", "real machine(s) via agent")}</>}</p>
      </header>

      <section className="card">
        <h3>{tr("1. Resumo", "1. Summary")}</h3>
        <div className="kpis">
          <div className="kpi"><span>{tr("Taxa de sucesso dos backups", "Backup success rate")}</span><strong>{pct(backup.success, total)}</strong></div>
          <div className="kpi"><span>{tr("Tarefas fora do RPO", "Jobs outside RPO")}</span><strong>{backup.rpoBreaches}</strong></div>
          <div className="kpi"><span>{tr("Incidentes / resolvidos", "Incidents / resolved")}</span><strong>{incidents.length} / {resolved.length}</strong></div>
          <div className="kpi"><span>{tr("Tempo médio de resolução", "Mean time to resolve")}</span><strong>{mttrH == null ? "—" : `${mttrH.toFixed(1)} h`}</strong></div>
          <div className="kpi"><span>{tr("Testes de restore aprovados", "Restore tests passed")}</span><strong>{dr.filter((t) => t.passed).length} / {dr.length}</strong></div>
          <div className="kpi"><span>{tr("Alterações registadas", "Recorded changes")}</span><strong>{changes.length}</strong></div>
        </div>
      </section>

      <section className="card">
        <h3>{tr("2. Pontos de atenção", "2. Findings")}</h3>
        {findings.length === 0 ? <p className="pass">{tr("Sem pontos de atenção.", "No findings.")}</p> : <ol>{findings.map((f) => <li key={f}>{f}</li>)}</ol>}
      </section>

      <section className="card table-wrap">
        <h3>{tr("3. Tarefas de backup", "3. Backup jobs")}</h3>
        <table>
          <thead><tr><th>{tr("Tarefa", "Job")}</th><th>{tr("Método", "Method")}</th><th>{tr("Resultado", "Result")}</th><th>{tr("Último sucesso", "Last success")}</th><th>RPO</th><th>{tr("Repositório", "Repository")}</th></tr></thead>
          <tbody>{backup.jobs.map((j) => (
            <tr key={j.name}><td>{j.name}</td><td>{j.method ?? "—"}</td><td className={j.lastResult === "SUCCESS" ? "pass" : "fail"}>{j.lastResult}</td>
              <td>{when(j.lastSuccess)}</td><td>{j.rpoHours ? `${j.rpoHours}h` : "—"}</td><td>{j.repository ?? "—"}</td></tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card table-wrap">
        <h3>{tr("4. Políticas de backup e retenção", "4. Backup and retention policies")}</h3>
        <table>
          <thead><tr><th>{tr("Política", "Policy")}</th><th>{tr("Método", "Method")}</th><th>{tr("Agendamento", "Schedule")}</th><th>{tr("Retenção", "Retention")}</th><th>RPO</th><th>{tr("Imutável", "Immutable")}</th></tr></thead>
          <tbody>{policies.map((p) => (
            <tr key={p.id}><td>{p.name}{!p.enabled && ` (${tr("desativada", "disabled")})`}</td><td>{p.method}</td><td>{p.frequency} {p.runAt}</td>
              <td>{p.retentionPoints}</td><td className={p.meetsRpo ? "" : "fail"}>{p.rpoHours}h</td><td>{p.immutableCopy ? "✓" : "✗"}</td></tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card table-wrap">
        <h3>{tr("5. Incidentes", "5. Incidents")}</h3>
        {incidents.length === 0 ? <p className="muted">{tr("Sem incidentes no período.", "No incidents in the period.")}</p> : (
          <table>
            <thead><tr><th>#</th><th>{tr("Título", "Title")}</th><th>{tr("Prioridade", "Priority")}</th><th>{tr("Nível", "Level")}</th><th>{tr("Estado", "Status")}</th><th>{tr("Aberto", "Opened")}</th><th>{tr("Resolvido", "Resolved")}</th></tr></thead>
            <tbody>{incidents.map((i) => (
              <tr key={i.id}><td>{i.id}</td><td>{i.title}</td><td>{i.priority}</td><td>N{i.level}</td><td className={i.overdue ? "fail" : ""}>{i.status}</td><td>{when(i.openedAt)}</td><td>{when(i.resolvedAt)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="card table-wrap">
        <h3>{tr("6. Testes de recuperação (DR)", "6. Recovery tests (DR)")}</h3>
        {dr.length === 0 ? <p className="muted">{tr("Sem testes no período.", "No tests in the period.")}</p> : (
          <table>
            <thead><tr><th>{tr("Data", "Date")}</th><th>{tr("Cenário", "Scenario")}</th><th>{tr("RTO medido / alvo", "RTO actual / target")}</th><th>{tr("Integridade", "Integrity")}</th><th>{tr("Resultado", "Result")}</th><th>{tr("Por", "By")}</th></tr></thead>
            <tbody>{dr.map((t) => (
              <tr key={t.id}><td>{when(t.executedAt)}</td><td>{t.scenario}</td><td>{t.actualRtoMs} ms / {t.targetRtoSec} s</td>
                <td>{t.integrityOk ? "SHA-256 ✓" : "✗"}</td><td className={t.passed ? "pass" : "fail"}>{t.passed ? "PASS" : "FAIL"}</td><td>{t.executedBy}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="card table-wrap">
        <h3>{tr("7. Alterações (controlo de alterações)", "7. Changes (change control)")}</h3>
        {changes.length === 0 ? <p className="muted">{tr("Sem alterações no período.", "No changes in the period.")}</p> : (
          <table>
            <thead><tr><th>{tr("Data", "Date")}</th><th>{tr("Quem", "Who")}</th><th>{tr("Alvo", "Target")}</th><th>{tr("Depois", "After")}</th><th>{tr("Motivo", "Reason")}</th></tr></thead>
            <tbody>{changes.map((c) => <tr key={c.id}><td>{when(c.at)}</td><td>{c.actor}</td><td>{c.area} · {c.target}</td><td className="small">{c.after}</td><td>{c.reason}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </article>
  );
}
