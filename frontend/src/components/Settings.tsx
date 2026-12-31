import { useCallback, useEffect, useState } from "react";
import { AppUser, Role, createUser, getUsers, updateUser } from "../api";
import { locale, td, tr } from "../i18n";
import { Icon } from "./Icon";

// Users and roles. ADMIN manages access; each change asks for a reason and lands in the change log.
// Role and status are checked on every request, so disabling someone ends their session immediately.
export default function Settings({ role, me }: { role: string; me: string }) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [form, setForm] = useState({ username: "", password: "", role: "ANALYST" as Role });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(() => { getUsers().then(setUsers).catch((e) => setError(td(e.message))); }, []);
  useEffect(() => { if (role === "ADMIN") load(); }, [role, load]);

  if (role !== "ADMIN") {
    return <div className="card"><p>{tr("A gestão de acessos é reservada ao perfil ADMIN (princípio do menor privilégio).", "Access management is reserved for the ADMIN role (least privilege).")}</p></div>;
  }

  async function change(u: AppUser, next: { role: Role; enabled: boolean }) {
    const reason = window.prompt(tr("Motivo da alteração (fica no registo de alterações):", "Reason for the change (kept in the change log):"));
    if (!reason) return;
    setError(null);
    try { await updateUser(u.id, next.role, next.enabled, reason); load(); } catch (e) { setError(td((e as Error).message)); }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const u = await createUser(form.username, form.password, form.role);
      setDone(tr(`Utilizador ${u.username} criado.`, `User ${u.username} created.`));
      setForm({ username: "", password: "", role: "ANALYST" });
      load();
    } catch (err) { setError(td((err as Error).message)); }
  }

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      <section className="card table-wrap">
        <h3 className="panel-title"><Icon name="gear" size={16} />{tr("Utilizadores e perfis", "Users and roles")}</h3>
        <table>
          <thead><tr><th>{tr("Utilizador", "User")}</th><th>{tr("Perfil", "Role")}</th><th>{tr("Estado", "Status")}</th><th>{tr("Criado", "Created")}</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => {
              const locked = u.username === me || u.username === "admin" || u.username === "analyst";
              return (
                <tr key={u.id}>
                  <td><b>{u.username}</b>{u.username === me && <span className="muted small"> ({tr("você", "you")})</span>}</td>
                  <td>{u.role}</td>
                  <td className={u.enabled ? "pass" : "fail"}>{u.enabled ? tr("Ativo", "Active") : tr("Desativado", "Disabled")}</td>
                  <td>{new Date(u.createdAt).toLocaleDateString(locale())}</td>
                  <td>
                    {locked ? <span className="muted small">{u.username === me ? tr("a própria conta", "own account") : tr("conta de demo protegida", "protected demo account")}</span> : (
                      <div className="row" style={{ margin: 0 }}>
                        <button className="ghost small" onClick={() => change(u, { role: u.role === "ADMIN" ? "ANALYST" : "ADMIN", enabled: u.enabled })}>
                          {u.role === "ADMIN" ? tr("Passar a ANALYST", "Make ANALYST") : tr("Passar a ADMIN", "Make ADMIN")}</button>
                        <button className="ghost small" onClick={() => change(u, { role: u.role, enabled: !u.enabled })}>
                          {u.enabled ? tr("Desativar", "Disable") : tr("Reativar", "Enable")}</button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted small">{tr(
          "ADMIN: altera políticas, escala de prevenção, acessos e executa restores. ANALYST: acompanha e resolve incidentes, sem alterar configurações.",
          "ADMIN: changes policies, on-call rota and access, and runs restores. ANALYST: follows and resolves incidents, without changing configuration.")}</p>
      </section>

      <section className="card">
        <h3 className="panel-title"><Icon name="gear" size={16} />{tr("Novo utilizador", "New user")}</h3>
        {done && <p className="pass">{done}</p>}
        <form onSubmit={create} className="policy-form">
          <label>{tr("Utilizador", "Username")}<input required minLength={3} maxLength={50} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
          <label>{tr("Palavra-passe (mín. 8)", "Password (min. 8)")}<input required type="password" minLength={8} maxLength={100} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <label>{tr("Perfil", "Role")}<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}><option>ANALYST</option><option>ADMIN</option></select></label>
          <div className="row wide"><button className="primary small">{tr("Criar", "Create")}</button></div>
        </form>
      </section>
    </>
  );
}
