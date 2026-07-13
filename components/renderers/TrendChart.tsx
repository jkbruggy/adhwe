"use client";

import { useEffect, useState, useCallback } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { supabase } from "@/lib/supabase";

interface Entry {
  value_num: number | null;
  value_text: string | null;
  entry_date: string | null;
  meta: Record<string, unknown> | null;
}

interface Point {
  date: string;
  value: number;
}

// Per-type daily aggregation. numeric/rating use the daily AVERAGE of that
// day's entries; counter/timer sum; binary/window/journal/event are counts.
function aggregate(type: string, entries: Entry[]): Point[] {
  const byDate = new Map<string, Entry[]>();
  for (const e of entries) {
    if (!e.entry_date) continue;
    const arr = byDate.get(e.entry_date) ?? [];
    arr.push(e);
    byDate.set(e.entry_date, arr);
  }
  const dates = Array.from(byDate.keys()).sort();
  return dates.map((date) => {
    const list = byDate.get(date)!;
    let value = 0;
    switch (type) {
      case "counter":
        value = list.reduce((s, e) => s + (e.value_num ?? 0), 0);
        break;
      case "timer":
        value = Math.round(list.reduce((s, e) => s + (e.value_num ?? 0), 0) / 60);
        break;
      case "numeric":
      case "rating": {
        const nums = list.map((e) => e.value_num ?? 0);
        value = nums.reduce((s, n) => s + n, 0) / (nums.length || 1);
        value = Math.round(value * 100) / 100;
        break;
      }
      case "binary":
        value = 1;
        break;
      case "window":
        value = list.filter(
          (e) => e.meta && (e.meta as { inWindow?: boolean }).inWindow
        ).length;
        break;
      default: // journal, event
        value = list.length;
    }
    return { date: date.slice(5), value };
  });
}

const AVG_TYPES = new Set(["numeric", "rating"]);

export default function TrendChart({
  moduleId,
  type,
  label,
  refreshKey,
  referenceY,
  referenceLabel,
  xLabel,
  yLabel,
  yMin,
  yMax,
}: {
  moduleId: number;
  type: string;
  label?: string;
  refreshKey?: number;
  referenceY?: number;
  referenceLabel?: string;
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
}) {
  const [points, setPoints] = useState<Point[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("value_num, value_text, entry_date, meta")
      .eq("module_id", moduleId)
      .order("entry_date", { ascending: true })
      .limit(365);
    setPoints(aggregate(type, data ?? []));
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, type, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  if (!loaded || points.length === 0) return null;

  const heading =
    label ??
    (type === "counter"
      ? "Daily total"
      : type === "timer"
        ? "Minutes per day"
        : AVG_TYPES.has(type)
          ? "Trend (daily average)"
          : "Per day");

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
        {heading}
      </h2>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={points} margin={{ left: 4, right: 8, top: 8, bottom: 16 }}>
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
            domain={[yMin ?? "auto", yMax ?? "auto"]}
            label={
              yLabel
                ? { value: yLabel, angle: -90, position: "insideLeft", fontSize: 10 }
                : undefined
            }
          />
          <Tooltip />
          {referenceY !== undefined && (
            <ReferenceLine
              y={referenceY}
              stroke="#a855f7"
              strokeDasharray="4 3"
              label={{
                value: referenceLabel ?? `goal ${referenceY}`,
                fontSize: 10,
                fill: "#a855f7",
                position: "insideTopRight",
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
