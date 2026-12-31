import { FormEvent, useEffect, useState } from "react";
import { Classification, ModelMetrics, classify, getAiMetrics } from "../api";
import { td, tr } from "../i18n";
import { Icon } from "./Icon";

const SAMPLES = ["/products?id=42", "/search?q=' or '1'='1", "/view?file=../../../../etc/passwd", "/blog?name=<svg onload=alert(1)>", "/view?host=127.0.0.1; whoami"];
const SEV = { LOW: "ok", HIGH: "medium", CRITICAL: "critical" } as Record<string, string>;

// Threat Detection: classify an HTTP request with the PyTorch model, and show how good the model really is.
export default function ThreatDetection() {
  const [input, setInput] = useState(SAMPLES[1]);
  const [result, setResult] = useState<Classification | null>(null);
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getAiMetrics().then(setMetrics).catch((e) => setError(td(e.message))); }, []);

  async function run(e?: FormEvent, value = input) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try { setResult(await classify(value)); } catch (err) { setError(td((err as Error).message)); } finally { setBusy(false); }
  }

  return (
    <>
      {error && <div role="alert" className="card error">{error}</div>}
      <section className="card">
        <h3 className="panel-title"><Icon name="radar" size={16} />{tr("Classificar um pedido HTTP", "Classify an HTTP request")}</h3>
        <form className="classify-form" onSubmit={run}>
          <input value={input} maxLength={2000} onChange={(e) => setInput(e.target.value)} aria-label={tr("Pedido HTTP", "HTTP request")} />
          <button className="primary" disabled={busy || !input.trim()}>{busy ? "…" : tr("Classificar", "Classify")}</button>
        </form>
        <div className="chips">
          {SAMPLES.map((s) => <button key={s} className="ghost chip" onClick={() => { setInput(s); run(undefined, s); }}>{s}</button>)}
        </div>
      </section>

      {result && (
        <div className="kpis">
          <div className={`card kpi ${SEV[result.severity] ?? ""}`}><span>{tr("Classe", "Class")}</span><strong>{result.label}</strong></div>
          <div className="card kpi"><span>{tr("Confiança", "Confidence")}</span><strong>{(result.confidence * 100).toFixed(1)}%</strong></div>
          <div className={`card kpi ${SEV[result.severity] ?? ""}`}><span>{tr("Risco", "Risk")} · {result.severity}</span><strong>{result.riskScore}/100</strong></div>
          <div className="card kpi evidence"><span>{tr("Evidência (3-gramas)", "Evidence (3-grams)")}</span>
            <div>{result.evidence.length ? result.evidence.map((g) => <code key={g}>{g}</code>) : "—"}</div></div>
        </div>
      )}

      {metrics && (
        <section className="card table-wrap">
          <h3 className="panel-title"><Icon name="file" size={16} />{tr("Avaliação do modelo", "Model evaluation")}</h3>
          <p className="muted small">
            {tr("Exatidão", "Accuracy")} <b>{(metrics.accuracy * 100).toFixed(1)}%</b> · {metrics.trainSamples} {tr("treino", "train")} / {metrics.testSamples} {tr("teste", "test")} · {metrics.testSet} · {metrics.trainedOn}
          </p>
          <table className="cm">
            <thead><tr><th>{tr("real \\ previsto", "actual \\ predicted")}</th>{metrics.labels.map((l) => <th key={l}>{l}</th>)}<th>Precision</th><th>Recall</th><th>F1</th></tr></thead>
            <tbody>
              {metrics.labels.map((l, i) => (
                <tr key={l}>
                  <th>{l}</th>
                  {metrics.confusionMatrix[i].map((n, j) => <td key={j} className={i === j ? "diag" : ""}>{n}</td>)}
                  <td>{metrics.perClass[l].precision}</td><td>{metrics.perClass[l].recall}</td><td>{metrics.perClass[l].f1}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">{tr(
            "Dados sintéticos; o teste usa variantes de ataque que o modelo nunca viu. Limitação visível: parte das injeções de comando novas é classificada como benigna.",
            "Synthetic data; the test set uses attack variants the model never saw. Visible limitation: some new command injections are classified as benign.")}</p>
        </section>
      )}
    </>
  );
}
