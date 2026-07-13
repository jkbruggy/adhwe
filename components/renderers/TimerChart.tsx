"use client";

import { useEffect, useState, useCallback } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { supabase } from "@/lib/supabase";

interface Session {
  label: string; // "MM-DD HH:MM"
  minutes: number;
}

export default function TimerChart({
  moduleId,
  targetMinutes,
  refreshKey,
  xLabel,
  yLabel,
  yMin,
  yMax,
}: {
  moduleId: number;
  targetMinutes?: number;
  refreshKey?: number;
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
}) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("value_num, entry_time, entry_date")
      .eq("module_id", moduleId)
      .order("entry_time", { ascending: true })
      .limit(120);
    setSessions(
      (data ?? []).map((e) => {
        const t = e.entry_time ? new Date(e.entry_time) : null;
        const label = t
          ? `${(e.entry_date ?? "").slice(5)} ${t.toLocaleTimeString("en-US", {
              hour: "numeric",
              minute: "2-digit",
            })}`
          : (e.entry_date ?? "").slice(5);
        return { label, minutes: Math.round(((e.value_num ?? 0) / 60) * 10) / 10 };
      })
    );
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  if (!loaded || sessions.length === 0) return null;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
        Sessions (minutes)
      </h2>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={sessions} margin={{ left: 4, right: 8, top: 8, bottom: 16 }}>
          <XAxis
            dataKey="label"
            tick={{ fontSize: 9 }}
            interval="preserveStartEnd"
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
            label={
              yLabel
                ? { value: yLabel, angle: -90, position: "insideLeft", fontSize: 10 }
                : undefined
            }
          />
          <Tooltip />
          {targetMinutes !== undefined && (
            <ReferenceLine
              y={targetMinutes}
              stroke="#a855f7"
              strokeDasharray="4 3"
              label={{
                value: `target ${targetMinutes}m`,
                fontSize: 10,
                fill: "#a855f7",
                position: "insideTopRight",
              }}
            />
          )}
          <Bar dataKey="minutes" fill="var(--accent)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
