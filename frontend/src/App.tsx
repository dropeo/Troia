import { lazy, Suspense, useEffect, useState } from "react";
import { LoginResponse, loadSession, saveSession } from "./api";
import Login from "./components/Login";
import { Icon } from "./components/Icon";
import LangSwitch from "./components/LangSwitch";
import { tr, useLang } from "./i18n";
import { GO_EVENT, GROUPS, PAGES, PageId } from "./pages";

// Cada aba vira um chunk separado: o login abre sem baixar os gráficos
const loadDashboard = () => import("./components/Dashboard");
const Dashboard = lazy(loadDashboard);
const Simulator = lazy(() => import("./components/Simulator"));
const Scanner = lazy(() => import("./components/Scanner"));
const LogAnalyzer = lazy(() => import("./components/LogAnalyzer"));

// Pages that already work in phase 1; the others render <Planned/> until their phase lands.
const Backup = lazy(() => import("./components/Backup"));
const DisasterRecovery = lazy(() => import("./components/DisasterRecovery"));
const Infrastructure = lazy(() => import("./components/Infrastructure"));
const ThreatDetection = lazy(() => import("./components/ThreatDetection"));
const AiReports = lazy(() => import("./components/AiReports"));
const BackupPolicies = lazy(() => import("./components/BackupPolicies"));
const Automation = lazy(() => import("./components/Automation"));
const Settings = lazy(() => import("./components/Settings"));
const Reports = lazy(() => import("./components/Reports"));
const Incidents = lazy(() => import("./components/Incidents"));
const Planned = lazy(() => import("./components/Planned"));
const pageFromUrl = (): PageId => PAGES.find((p) => p.id === window.location.hash.slice(1))?.id ?? "overview";

export default function App() {
  const lang = useLang();
  const [session, setSession] = useState<LoginResponse | null>(loadSession());
  // The page lives in the address: reload keeps it, and the browser's Back button moves between pages
  const [page, setPageState] = useState<PageId>(pageFromUrl);
  const setPage = (id: PageId) => { if (id !== pageFromUrl()) window.location.hash = id; setPageState(id); };
  useEffect(() => {
    const onHash = () => setPageState(pageFromUrl());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);

  // Lets a page link to another one (e.g. "View incident") without passing callbacks through every component
  useEffect(() => {
    const onGo = (e: Event) => { setPage((e as CustomEvent<PageId>).detail); setMenuOpen(false); };
    window.addEventListener(GO_EVENT, onGo);
    return () => window.removeEventListener(GO_EVENT, onGo);
  }, []);

  // Com o login já desenhado, adianta o download do dashboard para ele abrir logo a seguir
  useEffect(() => {
    if (session) return;
    const id = setTimeout(() => { loadDashboard().catch(() => {}); }, 1500);
    return () => clearTimeout(id);
  }, [session]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    const p = PAGES.find((x) => x.id === page)!;
    document.title = session && page !== "overview" ? `${tr(p.pt, p.en)} · CyberShield` : "CyberShield · SIEM";
  }, [lang, session, page]);

  function handleLogin(s: LoginResponse) {
    saveSession(s);
    setSession(s);
  }

  function handleLogout() {
    saveSession(null);
    setSession(null);
  }

  function go(id: PageId) {
    setPage(id);
    setMenuOpen(false);
  }

  if (!session) return <Login onLogin={handleLogin} />;

  const current = PAGES.find((p) => p.id === page)!;

  return (
    <div className={menuOpen ? "shell menu-open" : "shell"}>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }}>{tr("Saltar para o conteúdo", "Skip to the content")}</a>
      <aside className="sidebar" aria-label={tr("Navegação", "Navigation")}>
        <div className="brand"><Icon name="shield" size={22} /> CyberShield <span className="v2">AI v2</span></div>
        <nav>
          {GROUPS.map((g) => (
            <div key={g.id} className="nav-group" role="group" aria-label={tr(g.pt, g.en)}>
              <span className="nav-heading" aria-hidden="true">{tr(g.pt, g.en)}</span>
              {PAGES.filter((p) => p.group === g.id).map((p) => (
                <button key={p.id} className={p.id === page ? "nav-item active" : "nav-item"}
                  aria-current={p.id === page ? "page" : undefined} onClick={() => go(p.id)}>
                  <Icon name={p.icon} size={18} />
                  <span>{tr(p.pt, p.en)}</span>
                  {p.phase > 1 && <span className="soon">{tr("fase", "phase")} {p.phase}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="ghost menu-btn" aria-label={tr("Abrir menu", "Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
          <div className="page-title">
            <h1>{tr(current.pt, current.en)}</h1>
            <span className="muted">{tr(current.descPt, current.descEn)}</span>
          </div>
          <div className="user">
            <span className="user-name">{session.username}</span> <span className="badge role">{session.role}</span>
            <LangSwitch />
            <button className="ghost" aria-label={tr("Sair", "Sign out")} onClick={handleLogout}><Icon name="logout" size={18} /></button>
          </div>
        </header>
        <main className="content" id="content" tabIndex={-1}>
          <Suspense fallback={<div className="card skeleton" role="status" aria-label={tr("A carregar", "Loading")} />}>
            {page === "overview" && <Dashboard onOpen={go} />}
            {page === "security" && (
              <>
                <Simulator onDone={() => go("overview")} />
                <LogAnalyzer onSent={() => go("overview")} />
              </>
            )}
            {page === "incidents" && <Incidents role={session.role} />}
            {page === "reports" && <Reports />}
            {page === "automation" && <Automation />}
            {page === "settings" && <Settings role={session.role} me={session.username} />}
            {page === "testing" && <Scanner />}
            {page === "backup" && <><Backup /><BackupPolicies role={session.role} /></>}
            {page === "detection" && <ThreatDetection />}
            {page === "ai" && <AiReports />}
            {page === "infra" && <Infrastructure />}
            {page === "dr" && <DisasterRecovery role={session.role} />}
            {current.phase > 1 && <Planned page={current} />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
