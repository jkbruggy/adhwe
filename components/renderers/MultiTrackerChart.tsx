"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

export interface MultiEntry {
  category: string;
  amount: number | null;
  entry_date: string | null;
}

// Category colors: accent first, then a fixed palette.
const COLORS = [
  "var(--accent)",
  "#8b5cf6",
  "#f59e0b",
  "#ef4444",
  "#0ea5e9",
  "#10b981",
  "#ec4899",
  "#64748b",
];

export default function MultiTrackerChart({
  entries,
  categories,
  xLabel,
  yLabel,
  yMin,
  yMax,
}: {
  entries: MultiEntry[];
  categories: string[];
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
}) {
  if (entries.length === 0) return null;

  // sum amount per (date, category)
  const byDate = new Map<string, Record<string, number>>();
  for (const e of entries) {
    if (!e.entry_date) continue;
    const row = byDate.get(e.entry_date) ?? {};
    row[e.category] = (row[e.category] ?? 0) + (e.amount ?? 0);
    byDate.set(e.entry_date, row);
  }

  const data = Array.from(byDate.keys())
    .sort()
    .map((date) => {
      const row: Record<string, number | string> = { date: date.slice(5) };
      for (const cat of categories) row[cat] = byDate.get(date)?.[cat] ?? 0;
      return row;
    });

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
        {yLabel ?? "Total"} per day
      </h2>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 16 }}>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 10 }}
            label={
              xLabel
                ? { value: xLabel, position: "insideBottom", offset: -6, fontSize: 10 }
                : undefined
            }
          />
          <YAxis
            tick={{ fontSize: 10 }}
            width={36}
            allowDecimals={false}
            domain={[yMin ?? 0, yMax ?? "auto"]}
          />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {categories.map((cat, i) => (
            <Bar
              key={cat}
              dataKey={cat}
              stackId="a"
              fill={COLORS[i % COLORS.length]}
              radius={i === categories.length - 1 ? [3, 3, 0, 0] : undefined}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
