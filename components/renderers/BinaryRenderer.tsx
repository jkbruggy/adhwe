"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import type { RendererProps } from "./types";
import { readChartConfig } from "@/lib/chart";
import TrendChart from "./TrendChart";

export default function BinaryRenderer({
  moduleId,
  config,
  today,
  onMilestone,
}: RendererProps) {
  const chart = readChartConfig(config, "binary");
  const [doneToday, setDoneToday] = useState(false);
  const [count, setCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("entry_date")
      .eq("module_id", moduleId);
    const dates = new Set((data ?? []).map((r) => r.entry_date));
    setDoneToday(dates.has(today));
    setCount(data?.length ?? 0);
    setLoaded(true);
  }, [moduleId, today]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle() {
    const nowDone = !doneToday;
    if (nowDone) {
      await supabase.from("module_entries").insert({
        module_id: moduleId,
        value_num: 1,
        entry_date: todayInNewYork(),
        entry_time: new Date().toISOString(),
      });
      await load();
      onMilestone();
    } else {
      await supabase
        .from("module_entries")
        .delete()
        .eq("module_id", moduleId)
        .eq("entry_date", todayInNewYork());
      await load();
    }
  }

  if (!loaded) return null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-4 py-4">
        <button
          onClick={toggle}
          className={`w-40 h-40 rounded-full flex items-center justify-center text-lg font-semibold transition-colors ${
            doneToday
              ? "text-white"
              : "border-2 border-zinc-300 dark:border-zinc-700 text-zinc-500"
          }`}
          style={doneToday ? { backgroundColor: "var(--accent)", color: "#fff" } : undefined}
        >
          {doneToday ? "Done ✓" : "Mark done"}
        </button>
        {doneToday && (
          <button onClick={toggle} className="text-xs text-zinc-400 underline">
            Undo today
          </button>
        )}
      </div>

      {chart.show && (
        <TrendChart
          moduleId={moduleId}
          type="binary"
          label="Days completed"
          refreshKey={count}
          xLabel={chart.xLabel}
          yLabel={chart.yLabel}
          yMin={chart.yMin}
          yMax={chart.yMax}
        />
      )}
    </div>
  );
}
