"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMoney } from "@/components/currency";
import { formatDayKey } from "@/lib/utils";

const AXIS = { fontSize: 11, fill: "var(--foreground-muted)" };
const GRID = "var(--border)";

const tooltipStyle = {
  contentStyle: {
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--surface)",
    fontSize: 12,
    boxShadow: "var(--shadow-raised)",
  },
  labelStyle: { color: "var(--foreground)", fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: "var(--foreground-muted)" },
};

function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function ProfitChart({
  data,
}: {
  data: { date: string; collected: number; costs: number; profit: number }[];
}) {
  const money = useMoney();
  const formatted = data.map((d) => ({
    ...d,
    collected: d.collected / 100,
    costs: d.costs / 100,
    profit: d.profit / 100,
  }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={formatted} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.24} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(v) => formatDayKey(String(v))}
          formatter={(value, name) => [
            money(Math.round(Number(value) * 100)),
            name === "collected" ? "Encaissé" : name === "costs" ? "Coûts" : "Bénéfice",
          ]}
        />
        <Legend
          verticalAlign="top"
          align="right"
          height={28}
          formatter={(v) => (v === "collected" ? "Encaissé" : v === "costs" ? "Coûts" : "Bénéfice")}
          wrapperStyle={{ fontSize: 11.5 }}
        />
        <Area isAnimationActive={false} type="monotone" dataKey="collected" stroke="#06b6d4" strokeWidth={2} fillOpacity={0} />
        <Area isAnimationActive={false} type="monotone" dataKey="costs" stroke="#f59e0b" strokeWidth={2} fillOpacity={0} />
        <Area isAnimationActive={false} type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} fill="url(#profitFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function ReportBars({
  data,
}: {
  data: { label: string; collected: number; profit: number }[];
}) {
  const money = useMoney();
  const formatted = data.map((d) => ({ ...d, collected: d.collected / 100, profit: d.profit / 100 }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={formatted} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} />
        <Tooltip
          {...tooltipStyle}
          formatter={(value, name) => [
            money(Math.round(Number(value) * 100)),
            name === "collected" ? "Encaissé" : "Bénéfice",
          ]}
        />
        <Legend verticalAlign="top" align="right" height={28} formatter={(v) => (v === "collected" ? "Encaissé" : "Bénéfice")} wrapperStyle={{ fontSize: 11.5 }} />
        <Bar isAnimationActive={false} dataKey="collected" fill="#06b6d4" radius={[3, 3, 0, 0]} />
        <Bar isAnimationActive={false} dataKey="profit" fill="#10b981" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
