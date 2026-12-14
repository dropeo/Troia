import { tr } from "../i18n";

export interface Slice { label: string; value: number; color: string }

// Donut chart with a CSS conic-gradient: no chart library, and the legend doubles as the accessible text.
export default function Donut({ slices, center }: { slices: Slice[]; center?: string }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  let at = 0;
  const stops = slices.map((s) => {
    const from = at;
    at += total ? (s.value / total) * 360 : 0;
    return `${s.color} ${from}deg ${at}deg`;
  });
  const bg = total ? `conic-gradient(${stops.join(",")})` : "var(--panel-2)";
  return (
    <div className="donut-row">
      <div className="donut" style={{ background: bg }} data-total={center ?? total} aria-hidden="true" />
      <ul className="legend">
        {slices.map((s) => <li key={s.label}><i style={{ background: s.color }} />{s.label} <b>{s.value}</b></li>)}
        {total === 0 && <li className="muted">{tr("Sem dados", "No data")}</li>}
      </ul>
    </div>
  );
}
