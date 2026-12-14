import { useCallback, useEffect, useState } from "react";
import { DrScenario, DrTest, getDr, runRestoreTest } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";

const when = (iso: string) => new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "medium" });

// Disaster Recovery: objectives (RPO/RTO) and runbook per scenario, plus the history of recovery tests.
// "REAL" rows were executed and timed by the API; nothing here claims a restore that did not happen.
export default function DisasterRecovery({ role }: { role: string }) {
  const [scenarios, setScenarios] = useState<DrScenario[]>([]);
  const [tests, setTests] = useState<DrTest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      {error && <p className="error">{error}</p>}
      <div className="kpis">
        <div className="card kpi"><span>{tr("Testes executados", "Tests executed")}</span><strong>{real.length}</strong></div>
        <div className="card kpi ok"><span>{tr("Dentro do RTO", "Within RTO")}</span><strong>{passed}</strong></div>
        <div className="card kpi critical"><span>{tr("Falharam", "Failed")}</span><strong>{real.length - passed}</strong></div>
        <div className="card kpi"><span>{tr("Último RTO medido", "Last measured RTO")}</span><strong>{real[0] ? `${real[0].actualRtoMs} ms` : "—"}</strong></div>
      </div>

      <section className="card">
        <h3 className="panel-title"><Icon name="refresh" size={16} />{tr("Cenários e runbooks", "Scenarios and runbooks")}</h3>
        <div className="scenarios">
          {scenarios.map((s) => (
            <div key={s.id} className="scenario">
              <b>{s.name}</b>
              <div className="muted small">RPO {s.targetRpoMin} min · RTO {s.targetRtoMin} min</div>
              <ol>{s.runbook.map((step) => <li key={step}>{step}</li>)}</ol>
              {s.runnable ? (
                role === "ADMIN"
                  ? <button className="primary small" style={{ marginTop: 10 }} disabled={busy} onClick={run}>{busy ? tr("A executar…", "Running…") : tr("Executar teste real", "Run real test")}</button>
                  : <p className="muted small">{tr("Só ADMIN pode executar restores.", "Only ADMIN can run restores.")}</p>
              ) : <span className="status-pill off" style={{ marginTop: 10 }}>{tr("Runbook de laboratório", "Lab runbook")}</span>}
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
                  <td>{t.actualRtoMs} ms / {t.targetRtoSec} s</td><td>{t.rowsRestored}</td>
                  <td className={t.integrityOk ? "pass" : "fail"}>{t.integrityOk ? "SHA-256 ✓" : "✗"}</td>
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
