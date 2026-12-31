import { useEffect, useState } from "react";
import { IntegrationStatus, aiReport, getAiStatus, getAlerts, getBackup, getInfra } from "../api";
import { td, tr } from "../i18n";
import { Icon } from "./Icon";

type Topic = "backup" | "infra" | "alerts";

// Builds the facts for the LLM from live platform data, so the report is grounded in what the dashboard shows.
async function facts(topic: Topic): Promise<[string, string]> {
  if (topic === "backup") {
    const b = await getBackup();
    const bad = b.jobs.filter((j) => j.lastResult !== "SUCCESS");
    return ["Backup jobs with failures or warnings", `Source: ${b.source} (${b.status}). ${b.failed} failed, ${b.warning} warning, ${b.rpoBreaches} RPO breach(es).\n` +
      bad.map((j) => `- ${j.name} (${j.platform}, ${j.method}) result ${j.lastResult}, last run ${j.lastRun}, last success ${j.lastSuccess}, RPO ${j.rpoHours}h, repository ${j.repository}`).join("\n")];
  }
  if (topic === "infra") {
    const i = await getInfra();
    return ["Infrastructure problems", `Source: ${i.source} (${i.status}).\n` + i.problems.map((p) => `- ${p.host}: ${p.name} [${p.severity}] since ${p.since}`).join("\n")];
  }
  const a = (await getAlerts()).filter((x) => x.status === "OPEN").slice(0, 15);
  return ["Open security alerts", a.map((x) => `- [${x.severity}] ${x.title} from ${x.sourceIp ?? "?"} at ${x.createdAt}: ${x.description ?? ""}`).join("\n") || "No open alerts."];
}

// AI Intelligence: incident reports written by a local LLM (Ollama + LangChain). It only writes text.
export default function AiReports() {
  const [status, setStatus] = useState<{ status: IntegrationStatus; llm?: string; model?: string | null } | null>(null);
  const [report, setReport] = useState<{ title: string; text: string; model: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Topic | null>(null);

  useEffect(() => { getAiStatus().then(setStatus).catch((e) => setError(td(e.message))); }, []);

  async function generate(topic: Topic) {
    setBusy(topic);
    setError(null);
    try {
      const [title, context] = await facts(topic);
      const r = await aiReport(title, context);
      setReport({ title, text: r.report, model: r.model });
    } catch (e) { setError(td((e as Error).message)); } finally { setBusy(null); }
  }

  const llmOn = status?.llm === "configured";
  return (
    <>
      <section className="card">
        <span className={`status-pill ${llmOn ? "on" : "off"}`}>{llmOn ? `LLM · ${status?.model}` : tr("LLM indisponível nesta implantação", "LLM not available in this deployment")}</span>
        <h3 className="panel-title"><Icon name="spark" size={16} />{tr("Relatórios de incidente", "Incident reports")}</h3>
        <p className="muted small">{tr(
          "O LLM corre localmente (Ollama). Recebe só os factos da plataforma e escreve texto; não executa comandos nem restores.",
          "The LLM runs locally (Ollama). It only receives the platform's facts and writes text; it cannot run commands or restores.")}</p>
        <div className="chips">
          <button className="primary" disabled={!!busy} onClick={() => generate("backup")}>{busy === "backup" ? "…" : tr("Relatório de backups", "Backup report")}</button>
          <button className="primary" disabled={!!busy} onClick={() => generate("infra")}>{busy === "infra" ? "…" : tr("Relatório de infraestrutura", "Infrastructure report")}</button>
          <button className="primary" disabled={!!busy} onClick={() => generate("alerts")}>{busy === "alerts" ? "…" : tr("Relatório de alertas", "Alerts report")}</button>
        </div>
        {busy && <p className="muted small">{tr("A gerar no CPU local, pode demorar até 1 minuto…", "Generating on local CPU, this can take up to a minute…")}</p>}
      </section>
      {error && <div role="alert" className="card error">{error}</div>}
      {report && (
        <section className="card">
          <h3 className="panel-title"><Icon name="file" size={16} />{report.title}<span className="status-pill on">{report.model}</span></h3>
          <div className="report">{report.text}</div>
        </section>
      )}
    </>
  );
}
