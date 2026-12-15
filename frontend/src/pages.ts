// Navigation map of CyberShield AI v2. Each page says which phase delivers it, so a page that is not
// built yet is shown as "planned" instead of being filled with made-up data.
import type { IconName } from "./components/Icon";

export type PageId =
  | "overview" | "incidents" | "security" | "ai" | "detection" | "infra" | "backup"
  | "dr" | "automation" | "testing" | "reports" | "settings";

export interface PageDef {
  id: PageId;
  icon: IconName;
  pt: string;
  en: string;
  /** Short description shown under the title. */
  descPt: string;
  descEn: string;
  /** Roadmap phase (see README); 1 means the page already works. */
  phase: number;
  /** External tool the page depends on, shown in the integration status pill. */
  integration?: string;
}

export const PAGES: PageDef[] = [
  { id: "overview", icon: "grid", pt: "Visão geral", en: "Overview", phase: 1,
    descPt: "Eventos, alertas e incidentes das últimas 24 horas.", descEn: "Events, alerts and incidents of the last 24 hours." },
  { id: "incidents", icon: "bell", pt: "Incidentes", en: "Incidents", phase: 1,
    descPt: "Acompanhamento, escalamento por níveis e escala de prevenção.", descEn: "Tracking, level-based escalation and on-call rota." },
  { id: "security", icon: "shield", pt: "Security Center", en: "Security Center", phase: 1,
    descPt: "Simulação de ataques e análise de logs de acesso.", descEn: "Attack simulation and access-log analysis." },
  { id: "ai", icon: "spark", pt: "AI Intelligence", en: "AI Intelligence", phase: 1, integration: "Ollama + LangChain",
    descPt: "Relatórios e explicações gerados por um LLM local.", descEn: "Reports and explanations from a local LLM." },
  { id: "detection", icon: "radar", pt: "Threat Detection", en: "Threat Detection", phase: 1, integration: "PyTorch",
    descPt: "Classificação de eventos por um modelo treinado e avaliado.", descEn: "Event classification by a trained, evaluated model." },
  { id: "infra", icon: "server", pt: "Infraestrutura", en: "Infrastructure", phase: 1, integration: "Zabbix",
    descPt: "CPU, memória, disco e disponibilidade de servidores Linux e Windows.", descEn: "CPU, memory, disk and uptime of Linux and Windows servers." },
  { id: "backup", icon: "database", pt: "Backup", en: "Backup Management", phase: 1, integration: "Veeam B&R",
    descPt: "Tarefas, histórico, retenção, RPO e RTO.", descEn: "Jobs, history, retention, RPO and RTO." },
  { id: "dr", icon: "refresh", pt: "Disaster Recovery", en: "Disaster Recovery", phase: 1,
    descPt: "Planos, cenários e testes de recuperação medidos.", descEn: "Plans, scenarios and measured recovery tests." },
  { id: "automation", icon: "terminal", pt: "Automação", en: "Automation Center", phase: 6, integration: "Python / PowerShell",
    descPt: "Verificações de disco, serviços, backups e logs.", descEn: "Disk, service, backup and log checks." },
  { id: "testing", icon: "bug", pt: "Security Testing", en: "Security Testing", phase: 1, integration: "OWASP ZAP",
    descPt: "Scanner de headers e TLS; scans ZAP na fase 7.", descEn: "Header and TLS scanner; ZAP scans in phase 7." },
  { id: "reports", icon: "file", pt: "Relatórios", en: "Reports", phase: 8,
    descPt: "Relatórios técnicos de incidentes, backup e recuperação.", descEn: "Technical reports on incidents, backup and recovery." },
  { id: "settings", icon: "gear", pt: "Configurações", en: "Settings", phase: 8,
    descPt: "Utilizadores, perfis e ligações das integrações.", descEn: "Users, roles and integration connections." },
];
