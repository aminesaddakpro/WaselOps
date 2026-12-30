"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMoney } from "@/components/currency";
import type { OrderStatus } from "@prisma/client";
import { ORDER_STATUS_COLORS } from "@/lib/domain/order-status";
import { formatDayKey } from "@/lib/utils";

const AXIS = { fontSize: 11, fill: "var(--foreground-muted)" };
const GRID = "var(--border)";

function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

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

export function OrdersTrendChart({
  data,
}: {
  data: { date: string; orders: number; delivered: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b68f6" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#3b68f6" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="deliveredFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(v) => formatDayKey(String(v))}
          formatter={(value, name) => [value, name === "orders" ? "Commandes" : "Livrées"]}
        />
        <Area isAnimationActive={false} type="monotone" dataKey="orders" stroke="#3b68f6" strokeWidth={2} fill="url(#ordersFill)" name="orders" />
        <Area isAnimationActive={false} type="monotone" dataKey="delivered" stroke="#10b981" strokeWidth={2} fill="url(#deliveredFill)" name="delivered" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function RevenueChart({ data }: { data: { date: string; revenue: number; collected: number }[] }) {
  const money = useMoney();
  const formatted = data.map((d) => ({ ...d, revenue: d.revenue / 100, collected: d.collected / 100 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={formatted} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}`} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(v) => formatDayKey(String(v))}
          formatter={(value, name) => [money(Math.round(Number(value) * 100)), name === "revenue" ? "CA livré" : "COD encaissé"]}
        />
        <Legend
          verticalAlign="top"
          align="right"
          height={28}
          formatter={(v) => (v === "revenue" ? "CA livré" : "COD encaissé")}
          wrapperStyle={{ fontSize: 11.5 }}
        />
        <Line isAnimationActive={false} type="monotone" dataKey="revenue" stroke="#3b68f6" strokeWidth={2} dot={false} name="revenue" />
        <Line isAnimationActive={false} type="monotone" dataKey="collected" stroke="#06b6d4" strokeWidth={2} dot={false} name="collected" />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function StatusPieChart({ data }: { data: { name: string; value: number; status: OrderStatus }[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (total === 0) return null;
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie isAnimationActive={false} data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} strokeWidth={0}>
          {data.map((d) => (
            <Cell key={d.status} fill={ORDER_STATUS_COLORS[d.status]} />
          ))}
        </Pie>
        <Tooltip {...tooltipStyle} formatter={(v, n) => [`${v} (${total ? Math.round((Number(v) / total) * 100) : 0} %)`, n]} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ProviderBarChart({
  data,
}: {
  data: { label: string; delivered: number; returned: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(140, data.length * 52)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="label" tick={AXIS} axisLine={false} tickLine={false} width={110} />
        <Tooltip {...tooltipStyle} formatter={(v, n) => [v, n === "delivered" ? "Livrées" : "Retournées"]} />
        <Bar isAnimationActive={false} dataKey="delivered" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} name="delivered" />
        <Bar isAnimationActive={false} dataKey="returned" stackId="a" fill="#ef4444" radius={[0, 4, 4, 0]} name="returned" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SuccessRateChart({ data }: { data: { date: string; rate: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="rateFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.2} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
        <Tooltip {...tooltipStyle} formatter={(v) => [`${v} %`, "Taux de livraison"]} />
        <Area isAnimationActive={false} type="monotone" dataKey="rate" stroke="#10b981" strokeWidth={2} fill="url(#rateFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
