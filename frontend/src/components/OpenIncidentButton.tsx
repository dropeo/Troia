import { useState } from "react";
import { NewIncident, openIncident } from "../api";
import { td, tr } from "../i18n";

// Turns a monitoring problem or failed backup into a tracked incident (one per source while it is open).
export default function OpenIncidentButton({ incident }: { incident: NewIncident }) {
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    try {
      const i = await openIncident(incident);
      setState(tr(`Incidente #${i.id} aberto`, `Incident #${i.id} opened`));
    } catch (e) {
      setState(td((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return state
    ? <small className="muted">{state}</small>
    : <button className="ghost small" disabled={busy} onClick={open}>{tr("Abrir incidente", "Open incident")}</button>;
}
