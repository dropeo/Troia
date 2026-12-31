import { useCallback, useEffect, useState } from "react";
import { AutomationRun, CheckResult, getRuns, runBackupCheck } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";
import OpenIncidentButton from "./OpenIncidentButton";

const PILL = { OK: "on", WARNING: "sim", CRITICAL: "err", UNKNOWN: "off" } as const;
const size = (b: number | null) => (!b ? "—" : b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${(b / 1024).toFixed(1)} KB`);

const REPO = "https://github.com/dropeo/Troia/tree/main/";

interface Script { path: string; lang: string; pt: string; en: string; run: string; exit: string; ci: boolean }

// Catalogue of the automation scripts in the repository. They run on servers (Task Scheduler, cron, Zabbix),
// not from the browser: a web page must not be able to execute commands on a server.
const SCRIPTS: Script[] = [
  { path: "automation/linux/backup.sh", lang: "Bash", ci: true, exit: "0 ok · 2 checksum · 3 no full",
    pt: "Backup de ficheiros em Linux: completo, incremental e diferencial (GNU tar), SHA-256 por ponto, retenção por cadeia e restore verificado.",
    en: "Linux file backup: full, incremental and differential (GNU tar), SHA-256 per point, retention by chain and verified restore.",
    run: "./backup.sh incremental /srv/data /mnt/backup" },
  { path: "automation/powershell/Backup-Files.ps1", lang: "PowerShell", ci: true, exit: "0 ok · 2 checksum · 3 no full",
    pt: "O mesmo para Windows (ZIP + manifesto, por isso ficheiros apagados continuam apagados após o restore).",
    en: "The same for Windows (ZIP + manifest, so deleted files stay deleted after a restore).",
    run: ".\\Backup-Files.ps1 -Mode Differential -Source C:\\Data -Repository E:\\Backups" },
  { path: "automation/powershell/Test-PostgresRestore.ps1", lang: "PowerShell", ci: false, exit: "0 verified · 1 failed",
    pt: "pg_dump completo, restore numa base temporária, contagem de linhas, RTO medido e relatório JSON.",
    en: "Full pg_dump, restore into a scratch database, row counts, measured RTO and a JSON report.",
    run: ".\\Test-PostgresRestore.ps1 -Container shield-v2-db-1" },
  { path: "automation/python/check_backups.py", lang: "Python", ci: true, exit: "0 OK · 1 warn · 2 crit · 3 unknown",
    pt: "Lê /api/backup e converte resultados e violações de RPO num estado de monitorização (formato Nagios/Zabbix).",
    en: "Reads /api/backup and turns results and RPO breaches into a monitoring status (Nagios/Zabbix style).",
    run: "python check_backups.py" },
  { path: "agent/Start-Agent.ps1", lang: "C#", ci: true, exit: "0 ok · 1 no key · 2 send failed",
    pt: "Agente de monitorização: envia CPU, memória, disco, uptime e serviços reais de um PC Windows para a Infraestrutura.",
    en: "Monitoring agent: sends real CPU, memory, disk, uptime and services of a Windows PC to Infrastructure.",
    run: ".\\Start-Agent.ps1 -Url http://localhost:8080" },
];

export default function Automation() {
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => { getRuns().then(setRuns).catch((e) => setError(td(e.message))); }, []);
  useEffect(() => { load(); }, [load]);

  async function verify() {
    setBusy(true); setError(null);
    try { setCheck(await runBackupCheck()); } catch (e) { setError(td((e as Error).message)); } finally { setBusy(false); }
  }

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      <section className="card">
        <h3 className="panel-title"><Icon name="database" size={16} />{tr("Verificação de backups", "Backup check")}</h3>
        <p className="muted small">{tr(
          "Aplica as regras do check_backups.py ao estado atual dos backups: tarefa falhada ou RPO violado = CRITICAL, avisos = WARNING. É o mesmo resultado que o Zabbix ou o Agendador de Tarefas receberiam.",
          "Applies the check_backups.py rules to the current backup state: failed job or RPO breach = CRITICAL, warnings = WARNING. The same result Zabbix or Task Scheduler would receive.")}</p>
        <div className="row">
          <button className="primary small" disabled={busy} onClick={verify}>{busy ? tr("A verificar…", "Checking…") : tr("Verificar backups agora", "Check backups now")}</button>
          {check && <>
            <span className={`status-pill ${PILL[check.status]}`}>{check.status} · exit {check.code}</span>
            <code className="small">{check.message}</code>
          </>}
        </div>
        {check && check.code === 2 && <OpenIncidentButton incident={{ title: `Backup check CRITICAL`, source: "BACKUP", sourceRef: "automation:backup-check", priority: "P2", description: check.message }} />}
      </section>

      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="terminal" size={16} />{tr("Últimas execuções dos scripts", "Latest script runs")}</h3>
        {runs.length === 0 ? (
          <p className="muted small">{tr(
            "Ainda sem execuções. Os scripts de backup enviam o resultado de cada execução quando SHIELD_URL e SHIELD_AGENT_KEY estão definidos no servidor.",
            "No runs yet. The backup scripts report each run when SHIELD_URL and SHIELD_AGENT_KEY are set on the server.")}</p>
        ) : (
          <table>
            <thead><tr><th>{tr("Data", "Date")}</th><th>Host</th><th>Script</th><th>{tr("Tipo", "Mode")}</th><th>{tr("Resultado", "Result")}</th><th>{tr("Ficheiros", "Files")}</th><th>{tr("Tamanho", "Size")}</th><th>{tr("Duração", "Duration")}</th><th>{tr("Detalhe", "Detail")}</th><th></th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}</td><td>{r.host}</td><td>{r.script}</td><td>{r.mode}</td>
                  <td className={r.success ? "pass" : "fail"}>{r.success ? "OK" : `exit ${r.exitCode}`}</td>
                  <td>{r.files ?? "—"}</td><td>{size(r.bytes)}</td><td>{r.durationSec == null ? "—" : `${r.durationSec.toFixed(1)} s`}</td>
                  <td className="small">{r.message ?? ""}</td>
                  <td>{!r.success && <OpenIncidentButton incident={{ title: `${r.script} ${r.mode} failed on ${r.host}`, source: "BACKUP", sourceRef: `run:${r.id}`, priority: "P2", description: `exit ${r.exitCode}: ${r.message ?? ""}` }} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="card">
        <p>{tr(
          "Scripts que um administrador agenda (Agendador de Tarefas, cron) ou chama a partir da monitorização. Correm nos servidores, não no browser: uma página web não deve poder executar comandos num servidor.",
          "Scripts an administrator schedules (Task Scheduler, cron) or calls from monitoring. They run on the servers, not in the browser: a web page must not be able to execute commands on a server.")}</p>
        <p className="muted small">{tr("Os testes de cada script correm no CI (GitHub Actions) em Linux e Windows.", "Each script's tests run in CI (GitHub Actions) on Linux and Windows.")}</p>
      </div>
      <div className="scenarios">
        {SCRIPTS.map((s) => (
          <div key={s.path} className="scenario card">
            <b>{s.path.split("/").pop()}</b>
            <div className="muted small">{s.lang}{s.ci ? " · CI ✓" : ""}</div>
            <p>{tr(s.pt, s.en)}</p>
            <pre className="small cmd">{s.run}</pre>
            <div className="muted small">Exit: {s.exit}</div>
            <a className="small" href={REPO + s.path} target="_blank" rel="noreferrer">{tr("Ver código", "View code")} ↗</a>
          </div>
        ))}
      </div>
    </>
  );
}
