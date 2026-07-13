"use client";

import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { todayInNewYork } from "@/lib/dates";

export interface WeighIn {
  weight: number;
  logged_at: string; // YYYY-MM-DD
}

export interface GoalCfg {
  start_weight: number;
  start_date: string;
  goal_weight: number;
  deadline: string;
}

function daysBetween(a: string, b: string) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;
}

function goalWeightOnDate(goal: GoalCfg, date: string): number | null {
  const total = daysBetween(goal.start_date, goal.deadline);
  if (total === 0) return goal.goal_weight;
  const elapsed = daysBetween(goal.start_date, date);
  return goal.start_weight + (goal.goal_weight - goal.start_weight) * (elapsed / total);
}

function linearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sxy += p.x * p.y;
    sxx += p.x * p.x;
  }
  const denom = n * sxx - sx * sx;
  if (denom === 0) return null;
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return { slope, intercept };
}

export default function WeightPanel({
  weights,
  goal,
  onLogWeight,
  onSaveGoal,
  chartShow = true,
  xLabel = "Day",
  yLabel = "Weight",
  yMin = null,
  yMax = null,
}: {
  weights: WeighIn[];
  goal: GoalCfg | null;
  onLogWeight: (w: number) => Promise<void> | void;
  onSaveGoal: (g: GoalCfg) => Promise<void> | void;
  chartShow?: boolean;
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
}) {
  const [weightInput, setWeightInput] = useState("");
  const [startWeight, setStartWeight] = useState("");
  const [startDate, setStartDate] = useState(todayInNewYork());
  const [goalWeight, setGoalWeight] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (goal) {
      setStartWeight(String(goal.start_weight));
      setStartDate(goal.start_date);
      setGoalWeight(String(goal.goal_weight));
      setDeadline(goal.deadline);
    }
  }, [goal]);

  async function handleLog() {
    const w = parseFloat(weightInput);
    if (isNaN(w)) return;
    setSaving(true);
    await onLogWeight(w);
    setWeightInput("");
    setSaving(false);
  }

  async function handleSaveGoal() {
    const sw = parseFloat(startWeight);
    const gw = parseFloat(goalWeight);
    if (isNaN(sw) || isNaN(gw) || !startDate || !deadline) return;
    setSaving(true);
    await onSaveGoal({ start_weight: sw, start_date: startDate, goal_weight: gw, deadline });
    setSaving(false);
  }

  const sorted = [...weights].sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const poundsRemaining = latest && goal ? latest.weight - goal.goal_weight : null;

  let aheadBehind: string | null = null;
  if (latest && goal) {
    const expected = goalWeightOnDate(goal, latest.logged_at);
    if (expected !== null) {
      const diff = latest.weight - expected;
      aheadBehind =
        Math.abs(diff) < 0.1
          ? "Right on track"
          : diff < 0
            ? `${Math.abs(diff).toFixed(1)} lbs ahead of pace`
            : `${diff.toFixed(1)} lbs behind pace`;
    }
  }

  let projectedFinish: string | null = null;
  if (sorted.length >= 2 && goal) {
    const epoch0 = new Date(sorted[0].logged_at).getTime();
    const points = sorted.map((w) => ({
      x: (new Date(w.logged_at).getTime() - epoch0) / 86_400_000,
      y: w.weight,
    }));
    const reg = linearRegression(points);
    if (reg && reg.slope < 0) {
      const daysToGoal = (goal.goal_weight - reg.intercept) / reg.slope;
      const finishDate = new Date(epoch0 + daysToGoal * 86_400_000);
      projectedFinish = finishDate.toISOString().split("T")[0];
    } else if (reg && reg.slope >= 0) {
      projectedFinish = "Not losing — no projected finish date";
    }
  }

  const chartData: Record<string, number | string | null>[] = [];
  if (goal) {
    const dateSet = new Set<string>();
    const start = new Date(goal.start_date);
    const end = new Date(goal.deadline);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      dateSet.add(d.toISOString().split("T")[0]);
    }
    for (const w of sorted) dateSet.add(w.logged_at);

    const sortedDates = Array.from(dateSet).sort();
    const weightMap = new Map<string, number>();
    for (const w of sorted) weightMap.set(w.logged_at, w.weight);

    for (const date of sortedDates) {
      chartData.push({
        date,
        Weight: weightMap.get(date) ?? null,
        "Goal Path": Math.round(goalWeightOnDate(goal, date)! * 10) / 10,
      });
    }
  } else {
    for (const w of sorted) {
      chartData.push({ date: w.logged_at, Weight: w.weight, "Goal Path": null });
    }
  }

  const recentWeights = [...sorted].reverse().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      {/* Log weight */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
          Log today&apos;s weight
        </h2>
        <div className="flex gap-2">
          <input
            type="number"
            step="0.1"
            placeholder="e.g. 185.4"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLog()}
            className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
          />
          <button
            onClick={handleLog}
            disabled={saving}
            className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Log
          </button>
        </div>
      </section>

      {/* Goal form */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
          {goal ? "Update goal" : "Set goal"}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Start weight
            <input
              type="number"
              step="0.1"
              value={startWeight}
              onChange={(e) => setStartWeight(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Start date
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Goal weight
            <input
              type="number"
              step="0.1"
              value={goalWeight}
              onChange={(e) => setGoalWeight(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Deadline
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
        </div>
        <button
          onClick={handleSaveGoal}
          disabled={saving}
          className="mt-3 w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {goal ? "Update goal" : "Set goal"}
        </button>
      </section>

      {/* Readouts */}
      {(latest || goal) && (
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 grid grid-cols-2 gap-3 text-sm">
          {latest && (
            <div>
              <div className="text-zinc-500 text-xs">Latest weight</div>
              <div className="font-semibold text-lg">{latest.weight} lbs</div>
              <div className="text-zinc-400 text-xs">{latest.logged_at}</div>
            </div>
          )}
          {poundsRemaining !== null && (
            <div>
              <div className="text-zinc-500 text-xs">Remaining</div>
              <div className="font-semibold text-lg">{poundsRemaining.toFixed(1)} lbs</div>
            </div>
          )}
          {aheadBehind && (
            <div>
              <div className="text-zinc-500 text-xs">Pace</div>
              <div className="font-semibold">{aheadBehind}</div>
            </div>
          )}
          <div>
            <div className="text-zinc-500 text-xs">Projected finish</div>
            <div className="font-semibold">
              {sorted.length < 2 ? "Need 2+ entries to project" : projectedFinish ?? "—"}
            </div>
          </div>
        </section>
      )}

      {/* Chart */}
      {chartShow && chartData.length > 0 && (
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
            Progress
          </h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={chartData} margin={{ left: 4, right: 8, top: 8, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: string) => v.slice(5)}
                label={{ value: xLabel, position: "insideBottom", offset: -6, fontSize: 10 }}
              />
              <YAxis
                domain={[yMin ?? "dataMin - 2", yMax ?? "dataMax + 2"]}
                tick={{ fontSize: 11 }}
                label={{ value: yLabel, angle: -90, position: "insideLeft", fontSize: 10 }}
              />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="Weight"
                stroke="var(--accent)"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls={false}
              />
              <Line
                type="linear"
                dataKey="Goal Path"
                stroke="#a855f7"
                strokeWidth={2}
                strokeDasharray="6 3"
                dot={false}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}

      {/* Recent entries */}
      {recentWeights.length > 0 && (
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
            Recent entries
          </h2>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
            {recentWeights.map((w, i) => (
              <li key={`${w.logged_at}-${i}`} className="flex justify-between py-1.5">
                <span className="text-zinc-500">{w.logged_at}</span>
                <span className="font-medium">{w.weight} lbs</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
