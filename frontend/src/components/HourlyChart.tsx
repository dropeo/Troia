import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { locale, tr, useLang } from "../i18n";
import { Summary } from "../api";

export default function HourlyChart({ hourly }: { hourly: Summary["hourly"] }) {
  const lang = useLang();
  // The overview reads again every 15 s: the chart is redrawn only when a number changes
  const key = JSON.stringify(hourly);
  const data = useMemo(() => (JSON.parse(key) as Summary["hourly"]).map((h) => ({
    hora: new Date(h.hour).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
    eventos: h.count,
  })), [key, lang]);
  return (
    <ResponsiveContainer>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
        <defs>
          <linearGradient id="teal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#19c2a6" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#19c2a6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#222b2d" />
        <XAxis dataKey="hora" stroke="#869593" fontSize={12} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis allowDecimals={false} stroke="#869593" fontSize={12} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ background: "#111618", border: "1px solid #222b2d", borderRadius: 10, fontSize: 13 }} labelStyle={{ color: "#869593" }} itemStyle={{ color: "#e4ebea" }} />
        <Area type="monotone" dataKey="eventos" name={tr("eventos", "events")} stroke="#19c2a6" strokeWidth={2} fill="url(#teal)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
