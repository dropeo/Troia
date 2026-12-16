# CyberShield AI v2

**Operações de segurança, monitorização de backups e Disaster Recovery numa só plataforma.**

[![CI](https://github.com/dropeo/Troia/actions/workflows/ci.yml/badge.svg)](https://github.com/dropeo/Troia/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-25-orange) ![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5-6db33f) ![React](https://img.shields.io/badge/React-18-61dafb) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)

🇬🇧 [Read in English](README.md)

![Visão geral](docs/img/overview.png)

## Demonstração online

**[shield-v2-tau.vercel.app](https://shield-v2-tau.vercel.app)** · utilizador `admin` (ou `analyst`) · senha `demo1234`

São contas públicas de demonstração, criadas no servidor a partir de variáveis de ambiente: nenhum segredo está guardado neste repositório.
A API corre num plano gratuito que adormece após 15 minutos sem uso, por isso o primeiro login pode demorar cerca de 50 segundos.

## O que faz

| Módulo | Estado | O que é real |
|---|---|---|
| **Security Center** | ✅ Funciona | Receção de eventos, deteção por regras (força bruta, picos de tráfego, acesso suspeito), alertas com fluxo de resolução, simulador de ataques, analisador de logs de acesso |
| **Backup Management** | ✅ Funciona · dados reais + laboratório | **Resultados reais do Veeam Agent for Windows**, lidos do registo de eventos do Windows (evento 190) e enviados por um script PowerShell (`CONNECTED`). Cliente REST do Veeam B&R só de leitura; resultado das tarefas, método completo/incremental/diferencial, retenção, cumprimento do RPO, repositórios |
| **Incidentes** | ✅ Funciona | Ciclo de vida com SLA P1–P4: abrir (a partir de um problema de monitorização, de um backup falhado ou à mão), assumir, notas, escalar nível 1 → 2 → 3, resolver. Histórico completo e escala de prevenção (on-call) que decide quem recebe cada nível |
| **Infraestrutura** | ✅ Funciona · dados reais + laboratório | O **agente C#** envia CPU, memória, disco, uptime e serviços reais de máquinas Windows (`CONNECTED`). Cliente JSON-RPC do Zabbix só de leitura; até haver servidor, servidores Linux e Windows de laboratório |
| **Disaster Recovery** | ✅ Funciona · testes reais | Teste de restore cronometrado no PostgreSQL com verificação SHA-256, RTO medido vs alvo, histórico, cinco runbooks; cada runbook pode ser feito como exercício cronometrado com checklist de passos (registado como SIMULATED) |
| **Automação** | ✅ Funciona | Backup de ficheiros **completo, incremental e diferencial** em Linux (Bash + tar) e Windows (PowerShell) com SHA-256 e retenção; backup + verificação de restore do PostgreSQL; verificação de backups em Python. Tudo testado no CI em Linux e Windows. Cada execução dos scripts é enviada para a Central de Automação (host, ficheiros, tamanho, duração, código de saída) e a página corre a verificação de backups a pedido (OK/WARNING/CRITICAL). |
| **Security Testing** | ✅ Funciona | Scanner de headers de segurança e TLS; scans OWASP ZAP planeados |
| **Threat Detection** | ✅ Funciona | Classificador PyTorch (serviço FastAPI) para pedidos HTTP: classe, risco, evidência e a avaliação publicada com os pontos fracos ([model card](ai-service/README.md)) |
| **AI Intelligence** | ✅ Só local | Relatórios de incidente a partir dos dados da plataforma, escritos por um LLM local (Ollama + LangChain). Online indica que o LLM não está disponível |
| **Políticas de backup** | ✅ Funciona | Método, agendamento, retenção, RPO e cópia imutável editáveis pelo ADMIN, com aviso quando o agendamento não cumpre o RPO |
| **Relatórios** | ✅ Funciona | Relatório de operações de 30 dias: taxa de sucesso, violações de RPO, incidentes e tempo médio de resolução, testes de restore, alterações e pontos de atenção. Imprimir ou guardar em PDF |
| **Acessos** | ✅ Funciona | Utilizadores e perfis; ativar, desativar e mudar perfil exige motivo e tem efeito imediato, mesmo em sessões abertas |
| **Registo de alterações** | ✅ Funciona | Cada alteração a políticas, escala de prevenção e acessos: quem, quando, antes, depois e porquê. Nenhum endpoint o edita ou apaga |

**Regra de honestidade.** Cada integração mostra de onde vêm os dados: `CONNECTED`, `DISCONNECTED`, `SIMULATION` ou `ERROR`.
Sem um servidor Veeam ou Zabbix, a plataforma mostra dados de laboratório identificados como **Simulation Mode**. Se um servidor configurado não responde, mostra `ERROR` e nenhum dado, e nunca dados de laboratório no lugar deles.
A demo só mostra um teste de Disaster Recovery como `REAL` depois de ele ter sido executado e cronometrado.

## Screenshots

| Backup Management | Infraestrutura |
|---|---|
| ![Backup](docs/img/backup.png) | ![Infraestrutura](docs/img/infrastructure.png) |
| **Disaster Recovery** | **Login** |
| ![Disaster Recovery](docs/img/disaster-recovery.png) | ![Login](docs/img/login.jpg) |
| **Incidentes** | **Central de Automação** |
| ![Incidentes](docs/img/incidents.png) | ![Central de Automação](docs/img/automation.png) |
| **Políticas de backup** | **Relatórios** |
| ![Políticas de backup](docs/img/policies.png) | ![Relatórios](docs/img/reports.png) |

### Execução real do Veeam Agent

Veeam Agent for Windows FREE num PC de laboratório: uma tarefa diária agendada e dois backups concluídos. O `Send-VeeamAgentRuns.ps1` lê cada resultado do registo de eventos do Windows e envia-o para a API, onde aparece como `CONNECTED`.

| Agendamento | Execuções concluídas |
|---|---|
| ![Agendamento Veeam](docs/img/veeam-schedule.png) | ![Dois backups Veeam](docs/img/veeam-2-backups.png) |

## Arquitetura

```mermaid
flowchart LR
  U[Navegador] --> W[React + Vite<br/>Vercel]
  W -- "/api (proxy na mesma origem)" --> A[API Spring Boot<br/>JWT + RBAC · Render]
  A --> DB[(PostgreSQL<br/>Neon)]
  A -. "REST, só leitura" .-> V[Veeam B&R<br/>:9419]
  A -. "JSON-RPC, só leitura" .-> Z[API Zabbix]
  S[Scripts PowerShell / Python] --> DB
  S --> A
  G[Agente C#<br/>Windows] -- "X-Agent-Key" --> A
  A -- "chave de serviço" --> AI[Serviço de IA<br/>FastAPI + PyTorch]
  AI -. "só local" .-> O[LLM Ollama]
```

- **Backend** (`backend/`): Spring Boot 3.5, Java 25. Pacotes por funcionalidade: `event`, `alert`, `detection`, `incident`, `backup`, `infra`, `agent`, `dr`, `audit`, `ai`, `scanner`, `auth`, `user`.
- **Integrações** passam por uma interface de provider (`BackupProvider`, `ZabbixClient`). Outro produto (Rubrik, Kasten…) pode ser adicionado sem mexer nas páginas.
- **Frontend** (`frontend/`): React 18, TypeScript, Vite. Sem framework de UI. Os gráficos usam Recharts e os donuts são CSS puro.
- **Serviço de IA** (`ai-service/`): FastAPI + PyTorch, acessível só através da API, com uma chave partilhada.
- **Agente C#** (`agent/`): recolha de métricas Windows, ver [agent/README.md](agent/README.md).
- **Automação** (`automation/`): scripts independentes, ver [automation/README.md](automation/README.md).

Mais: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DR.md](docs/DR.md).

## Disaster Recovery: o que o teste prova

Quando um admin clica em **Run real test**, a API faz isto no PostgreSQL:

1. Cria uma tabela sandbox com 5 000 linhas conhecidas. As tabelas de produção nunca são tocadas.
2. Faz uma cópia de backup e calcula o checksum SHA-256.
3. Simula um `DELETE` acidental de todas as linhas.
4. Restaura a partir do backup e recalcula o checksum.
5. Guarda o resultado como registo de auditoria: quem executou, linhas restauradas, integridade, **RTO medido vs alvo**, PASS ou FAIL.

O `automation/powershell/Test-PostgresRestore.ps1` faz o mesmo ao nível da base de dados inteira: um `pg_dump` completo é restaurado numa base de testes e a contagem de linhas de cada tabela é comparada.

## Segurança

- **Autenticação:** JWT, com as senhas guardadas em hash BCrypt.
- **Perfis:**
  - `ADMIN` executa testes de restore e altera políticas, escala de prevenção e acessos;
  - `ANALYST` acompanha e resolve incidentes e não altera configurações.
- **Controlo de alterações:** cada alteração de configuração pede um motivo e é gravada no registo de alterações na mesma transação.
- **Proteções no restore:** exige perfil ADMIN, `confirm=true` explícito e uma janela de confirmação, e cada execução fica registada.
- **As integrações são só de leitura.** Nenhum endpoint consegue iniciar, parar ou restaurar uma tarefa do Veeam.
- **Segredos:** ficam só em variáveis de ambiente.
  - Localmente vão num `.env` ignorado pelo git (ver `.env.example`).
  - Em produção o perfil `prod` não tem valores por omissão, por isso a app recusa arrancar sem os segredos.
- **Limite de pedidos:** por IP do cliente, por exemplo 10 logins, 3 relatórios de IA e 300 chamadas à API por minuto. Acima do limite a API responde 429 com `Retry-After`. As contas bloqueiam após 5 logins falhados.
- **Erros:** o utilizador nunca vê stack traces; os detalhes ficam no log do servidor.
- **Headers e execução:** CSP estrita e headers de segurança na app web; o contentor da API corre sem root.

## Executar localmente

Requer o Docker Desktop.

```bash
git clone https://github.com/dropeo/Troia.git
cd Troia
cp .env.example .env        # depois defina os seus valores
docker compose up --build
```

Abra http://localhost:3000 e entre com `admin` e a `SEED_ADMIN_PASSWORD` que definiu.

### Ligar integrações reais (opcional)

| Variável | Exemplo | Notas |
|---|---|---|
| `VEEAM_URL` | `https://vbr.lab.local:9419` | REST API do Veeam B&R v12+; use uma conta só de leitura |
| `VEEAM_USER` / `VEEAM_PASSWORD` | | |
| `VEEAM_API_VERSION` | `1.2-rev0` | tem de corresponder à versão instalada |
| `ZABBIX_URL` | `http://zabbix.lab.local` | Zabbix 7.x |
| `ZABBIX_TOKEN` | | Users → API tokens |
| `BACKUP_LAB_MODE` | `true` | `false` esconde os dados de laboratório quando nada está ligado |

## Testes

- **Backend:** `cd backend && mvn verify` corre 74 testes, unitários e de integração (MockMvc + H2).
  - Cobrem o teste de restore e o seu RBAC, incidentes e escalamento, políticas e registo de alterações, alterações de acesso que cortam sessões abertas, o endpoint do agente, o limite de pedidos, as regras de estado das integrações, a deteção, a autenticação e o scanner.
- **Serviço de IA:** 6 testes da API (autenticação, classificação, validação, nenhum relatório falso sem o LLM): `cd ai-service && python -m pytest`.
- **Automação:** 4 testes da verificação de backups (`python -m pytest`) e autotestes dos scripts de backup: completo → incremental → diferencial → restore idêntico à origem, ponto corrompido detetado, retenção (`linux/test_backup.sh`, `powershell/Test-BackupFiles.ps1`).
- **Agente C#:** compilado com .NET 8 e também no Windows PowerShell, gerando um relatório válido.
- **CI:** o GitHub Actions compila e testa o backend, o frontend, o serviço de IA, o agente C# e os scripts em cada push, em Linux e Windows.

## Limitações conhecidas

- Os clientes Veeam e Zabbix usam os endpoints documentados, mas **ainda não foram executados contra servidores reais**. Não há nenhum no laboratório, por isso a demo usa dados de laboratório identificados como tal.
- O teste de restore online é um restore lógico ao nível da tabela. O restore da base de dados inteira corre localmente com o script PowerShell.
- O classificador foi treinado com dados sintéticos. Acerta 88,9% em variantes novas, mas falha cerca de metade das injeções de comando novas (ver o model card).
- Os relatórios com LLM precisam do Ollama numa máquina local; o alojamento online gratuito não tem GPU nem RAM para isso.

## Roadmap

- [x] Layout com sidebar, visão geral SOC, tema escuro
- [x] API online (Render + Neon) com login
- [x] Backup Management (resultados reais do Veeam Agent, REST do Veeam B&R, modo laboratório)
- [x] Monitorização de infraestrutura (API do Zabbix, modo laboratório)
- [x] Disaster Recovery com testes reais cronometrados
- [x] Scripts de automação (PowerShell, Python)
- [x] Deteção de ameaças com IA (FastAPI + PyTorch) e relatórios com LLM local (Ollama + LangChain)
- [x] Limite de pedidos e resiliência no plano gratuito
- [x] Incidentes com escalamento e escala de prevenção
- [x] Políticas de backup editáveis, registo de alterações, gestão de acessos
- [x] Scripts de backup completo / incremental / diferencial para Linux e Windows
- [x] Agente Windows em C# com métricas reais
- [x] Relatório de operações (PDF)
- [ ] Scans OWASP ZAP no CI
- [x] Ler resultados do Veeam Agent no registo de eventos do Windows

## Autor

**João Pedro de Oliveira** · Porto, Portugal
[Portfólio](https://dropedev.vercel.app) · [LinkedIn](https://www.linkedin.com/in/dropedev) · [GitHub](https://github.com/dropeo)
