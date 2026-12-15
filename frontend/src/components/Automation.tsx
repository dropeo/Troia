import { tr } from "../i18n";
import { Icon } from "./Icon";

const REPO = "https://github.com/dropeo/Shield-V2/tree/main/";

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
  return (
    <>
      <div className="card">
        <p>{tr(
          "Scripts que um administrador agenda (Agendador de Tarefas, cron) ou chama a partir da monitorização. Correm nos servidores, não no browser: uma página web não deve poder executar comandos num servidor.",
          "Scripts an administrator schedules (Task Scheduler, cron) or calls from monitoring. They run on the servers, not in the browser: a web page must not be able to execute commands on a server.")}</p>
        <p className="muted small">{tr("Os testes de cada script correm no CI (GitHub Actions) em Linux e Windows.", "Each script's tests run in CI (GitHub Actions) on Linux and Windows.")}</p>
      </div>
      <div className="scenarios">
        {SCRIPTS.map((s) => (
          <div key={s.path} className="scenario card">
            <b><Icon name="terminal" size={14} /> {s.path.split("/").pop()}</b>
            <div className="muted small">{s.lang}{s.ci ? " · CI ✓" : ""}</div>
            <p>{tr(s.pt, s.en)}</p>
            <pre className="small">{s.run}</pre>
            <div className="muted small">Exit: {s.exit}</div>
            <a className="small" href={REPO + s.path} target="_blank" rel="noreferrer">{tr("Ver código", "View code")} ↗</a>
          </div>
        ))}
      </div>
    </>
  );
}
