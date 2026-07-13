"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import { computeProgress, type EntryLite } from "@/lib/completion";
import { readChartConfig } from "@/lib/chart";
import WeightPanel, { type WeighIn, type GoalCfg } from "@/components/WeightPanel";
import type { RendererProps } from "./types";

function readGoal(config: Record<string, unknown> | null): GoalCfg | null {
  if (!config) return null;
  const { start_weight, start_date, goal_weight, deadline } = config as Record<
    string,
    unknown
  >;
  if (
    typeof start_weight === "number" &&
    typeof goal_weight === "number" &&
    typeof start_date === "string" &&
    typeof deadline === "string"
  ) {
    return { start_weight, start_date, goal_weight, deadline };
  }
  return null;
}

export default function WeightTrackerRenderer({
  moduleId,
  config,
  today,
  onMilestone,
  onCanned,
}: RendererProps) {
  const [weights, setWeights] = useState<WeighIn[]>([]);
  const [goal, setGoal] = useState<GoalCfg | null>(readGoal(config));

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("value_num, entry_date")
      .eq("module_id", moduleId)
      .order("entry_date", { ascending: true });
    setWeights(
      (data ?? [])
        .filter((r) => r.value_num !== null)
        .map((r) => ({ weight: r.value_num as number, logged_at: r.entry_date as string }))
    );
  }, [moduleId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setGoal(readGoal(config));
  }, [config]);

  async function onLogWeight(w: number) {
    // completion = a weigh-in logged today
    const todayEntries: EntryLite[] = weights
      .filter((x) => x.logged_at === today)
      .map((x) => ({ value_num: x.weight, value_text: null, meta: null }));
    const before = computeProgress("weighttracker", config, [], todayEntries, today).complete;

    await supabase.from("module_entries").insert({
      module_id: moduleId,
      value_num: w,
      entry_date: todayInNewYork(),
      entry_time: new Date().toISOString(),
    });
    await load();

    const after = computeProgress(
      "weighttracker",
      config,
      [],
      [...todayEntries, { value_num: w, value_text: null, meta: null }],
      today
    ).complete;
    if (after && !before) onMilestone();
    else onCanned();
  }

  async function onSaveGoal(g: GoalCfg) {
    const newConfig = { ...(config ?? {}), ...g };
    await supabase.from("modules").update({ config: newConfig }).eq("id", moduleId);
    setGoal(g);
  }

  const chart = readChartConfig(config, "weighttracker");

  return (
    <WeightPanel
      weights={weights}
      goal={goal}
      onLogWeight={onLogWeight}
      onSaveGoal={onSaveGoal}
      chartShow={chart.show}
      xLabel={chart.xLabel}
      yLabel={chart.yLabel}
      yMin={chart.yMin}
      yMax={chart.yMax}
    />
  );
}
