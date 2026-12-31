import { useCallback, useEffect, useState } from "react";
import { DrScenario, DrTest, getDr, recordExercise, runRestoreTest } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";

const rto = (ms: number) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s` : ms >= 10_000 ? `${(ms / 1000).toFixed(0)} s` : `${ms} ms`);
const when = (iso: string) => new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "medium" });

// Disaster Recovery: objectives (RPO/RTO) and runbook per scenario, plus the history of recovery tests.
// "REAL" rows were executed and timed by the API; nothing here claims a restore that did not happen.
export default function DisasterRecovery({ role }: { role: string }) {
  const [scenarios, setScenarios] = useState<DrScenario[]>([]);
  const [tests, setTests] = useState<DrTest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A runbook exercise in progress: which scenario, when it started, which steps are ticked
  const [ex, setEx] = useState<{ id: string; start: number; done: boolean[]; notes: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!ex) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [ex]);

  async function finishExercise(s: DrScenario) {
    if (!ex) return;
    const steps = ex.done.filter(Boolean).length;
    setBusy(true); setError(null);
    try {
      await recordExercise(s.id, Math.max(1, Math.round((Date.now() - ex.start) / 1000)), steps, ex.notes);
      setEx(null); await load();
    } catch (e) { setError(td((e as Error).message)); } finally { setBusy(false); }
  }

  const load = useCallback(() => getDr().then((d) => { setScenarios(d.scenarios); setTests(d.tests); }).catch((e) => setError(td(e.message))), []);
  useEffect(() => { load(); }, [load]);

  async function run() {
    // Restores always need an explicit human confirmation
    if (!window.confirm(tr("Executar um teste de restore real na base de dados de sandbox?", "Run a real restore test on the sandbox database tables?"))) return;
    setBusy(true);
    setError(null);
    try { await runRestoreTest(); await load(); } catch (e) { setError(td((e as Error).message)); } finally { setBusy(false); }
  }

  const real = tests.filter((t) => t.mode === "REAL");
  const passed = real.filter((t) => t.passed).length;

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="kpis">
        <div className="card kpi"><span>{tr("Testes de restore reais", "Real restore tests")}</span><strong>{real.length}</strong></div>
        <div className="card kpi ok"><span>{tr("Dentro do RTO", "Within RTO")}</span><strong>{passed}</strong></div>
        <div className="card kpi critical"><span>{tr("Falharam", "Failed")}</span><strong>{real.length - passed}</strong></div>
        <div className="card kpi"><span>{tr("Último RTO medido", "Last measured RTO")}</span><strong>{real[0] ? rto(real[0].actualRtoMs) : "—"}</strong></div>
        <div className="card kpi"><span>{tr("Exercícios de continuidade", "Continuity exercises")}</span><strong>{tests.length - real.length}</strong></div>
      </div>

      <section className="card">
        <h3 className="panel-title"><Icon name="refresh" size={16} />{tr("Cenários e runbooks", "Scenarios and runbooks")}</h3>
        <div className="scenarios">
          {scenarios.map((s) => (
            <div key={s.id} className="scenario">
              <b>{s.name}</b>
              <div className="muted small">RPO {s.targetRpoMin} min · RTO {s.targetRtoMin} min</div>
              {ex?.id === s.id ? (
                <ol className="checklist">{s.runbook.map((step, i) => (
                  <li key={step}><label><input type="checkbox" checked={ex.done[i]} onChange={() => setEx({ ...ex, done: ex.done.map((d, j) => (j === i ? !d : d)) })} /> {step}</label></li>
                ))}</ol>
              ) : <ol>{s.runbook.map((step) => <li key={step}>{step}</li>)}</ol>}
              {s.runnable ? (
                role === "ADMIN"
                  ? <button className="primary small" style={{ marginTop: 10 }} disabled={busy} onClick={run}>{busy ? tr("A executar…", "Running…") : tr("Executar teste real", "Run real test")}</button>
                  : <p className="muted small">{tr("Só ADMIN pode executar restores.", "Only ADMIN can run restores.")}</p>
              ) : ex?.id === s.id ? (
                <div className="stack">
                  <b className={(now - ex.start) / 1000 > s.targetRtoMin * 60 ? "fail" : "pass"}>
                    ⏱ {Math.floor((now - ex.start) / 60000)}:{String(Math.floor(((now - ex.start) / 1000) % 60)).padStart(2, "0")} / RTO {s.targetRtoMin} min
                  </b>
                  <input maxLength={300} placeholder={tr("Notas / lições aprendidas", "Notes / lessons learned")} value={ex.notes} onChange={(e) => setEx({ ...ex, notes: e.target.value })} />
                  <div className="row" style={{ margin: 0 }}>
                    <button className="primary small" disabled={busy} onClick={() => finishExercise(s)}>{tr("Terminar e registar", "Finish and record")}</button>
                    <button className="ghost small" onClick={() => setEx(null)}>{tr("Cancelar", "Cancel")}</button>
                  </div>
                </div>
              ) : (
                <button className="ghost small" style={{ marginTop: 10 }} disabled={ex != null}
                  onClick={() => { setNow(Date.now()); setEx({ id: s.id, start: Date.now(), done: s.runbook.map(() => false), notes: "" }); }}>
                  {tr("Iniciar exercício", "Start exercise")}</button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="file" size={16} />{tr("Histórico de testes", "Test history")}</h3>
        {tests.length === 0 ? <p className="muted">{tr("Ainda não há testes.", "No tests yet.")}</p> : (
          <table>
            <thead><tr>
              <th>{tr("Data", "Date")}</th><th>{tr("Cenário", "Scenario")}</th><th>{tr("Modo", "Mode")}</th><th>{tr("RTO medido / alvo", "RTO actual / target")}</th>
              <th>{tr("Linhas", "Rows")}</th><th>{tr("Integridade", "Integrity")}</th><th>{tr("Resultado", "Result")}</th><th>{tr("Por", "By")}</th>
            </tr></thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.id}>
                  <td>{when(t.executedAt)}</td><td>{t.scenario}</td>
                  <td><span className={`status-pill ${t.mode === "REAL" ? "on" : "sim"}`}>{t.mode}</span></td>
                  <td>{rto(t.actualRtoMs)} / {rto(t.targetRtoSec * 1000)}</td><td>{t.rowsRestored}</td>
                  <td className={t.integrityOk ? "pass" : "fail"} title={t.details ?? ""}>{t.mode === "REAL" ? (t.integrityOk ? "SHA-256 ✓" : "✗") : (t.integrityOk ? tr("runbook completo", "runbook complete") : tr("runbook incompleto", "runbook incomplete"))}</td>
                  <td className={t.passed ? "pass" : "fail"}>{t.passed ? "PASS" : "FAIL"}</td><td>{t.executedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
