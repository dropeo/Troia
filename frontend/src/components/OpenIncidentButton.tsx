import { useState } from "react";
import { NewIncident, openIncident } from "../api";
import { td, tr } from "../i18n";
import { GO_EVENT } from "../pages";

// Turns a monitoring problem or failed backup into a tracked incident (one per source while it is open).
export default function OpenIncidentButton({ incident }: { incident: NewIncident }) {
  const [state, setState] = useState<string | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    try {
      const i = await openIncident(incident);
      setOpened(i.id);
    } catch (e) {
      setState(td((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  if (opened) {
    return (
      <button className="ghost small" onClick={() => window.dispatchEvent(new CustomEvent(GO_EVENT, { detail: "incidents" }))}>
        {tr(`Ver incidente #${opened} →`, `View incident #${opened} →`)}
      </button>
    );
  }
  return state
    ? <small className="muted">{state}</small>
    : <button className="ghost small" disabled={busy} onClick={open}>{tr("Abrir incidente", "Open incident")}</button>;
}
