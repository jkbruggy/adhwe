"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import { readChartConfig } from "@/lib/chart";
import type { RendererProps } from "./types";
import MultiTrackerChart, { type MultiEntry } from "./MultiTrackerChart";

interface Entry extends MultiEntry {
  id: number;
}

export default function MultiTrackerRenderer({
  moduleId,
  config,
  today,
  onMilestone,
  onCanned,
}: RendererProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");

  const unit = typeof config?.unit === "string" ? (config.unit as string) : "";
  const allowNew = config?.allowNewCategories !== false; // default true
  const chart = readChartConfig(config, "multitracker");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("multitracker_entries")
      .select("*")
      .eq("module_id", moduleId)
      .order("entry_date", { ascending: true })
      .limit(1000);
    setEntries(data ?? []);
  }, [moduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const categories = Array.from(new Set(entries.map((e) => e.category))).sort();
  const todayEntries = entries.filter((e) => e.entry_date === today);

  // per-category today + all-time totals
  const totals = new Map<string, { today: number; all: number }>();
  for (const e of entries) {
    const t = totals.get(e.category) ?? { today: 0, all: 0 };
    t.all += e.amount ?? 0;
    if (e.entry_date === today) t.today += e.amount ?? 0;
    totals.set(e.category, t);
  }
  const rows = Array.from(totals.entries())
    .map(([cat, v]) => ({ cat, ...v }))
    .sort((a, b) => b.all - a.all);
  const grandToday = rows.reduce((s, r) => s + r.today, 0);
  const grandAll = rows.reduce((s, r) => s + r.all, 0);

  const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

  async function log() {
    const cat = category.trim();
    const amt = parseFloat(amount);
    if (!cat || isNaN(amt)) return;
    if (!allowNew && !categories.includes(cat)) return;

    const wasComplete = todayEntries.length > 0;
    await supabase.from("multitracker_entries").insert({
      module_id: moduleId,
      category: cat,
      amount: amt,
      entry_date: todayInNewYork(),
    });
    setAmount("");
    await load();

    if (!wasComplete) onMilestone();
    else onCanned();
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Entry form */}
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <div className="flex gap-2">
          {allowNew ? (
            <>
              <input
                list={`cats-${moduleId}`}
                placeholder="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
              />
              <datalist id={`cats-${moduleId}`}>
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </>
          ) : (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            >
              <option value="">Select category…</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <input
            type="number"
            step="any"
            inputMode="decimal"
            placeholder={unit || "Amount"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-24 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
          />
        </div>
        <button
          onClick={log}
          className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
        >
          Log{unit ? ` ${unit}` : ""}
        </button>
      </div>

      {/* Summary */}
      {rows.length > 0 && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-2 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Category
            </div>
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 text-right">
              Today
            </div>
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 text-right">
              All-time
            </div>
            {rows.map((r) => (
              <FragmentRow key={r.cat} cat={r.cat} today={fmt(r.today)} all={fmt(r.all)} />
            ))}
            <div className="font-semibold border-t border-zinc-200 dark:border-zinc-800 pt-2">
              Grand total
            </div>
            <div className="font-semibold text-right border-t border-zinc-200 dark:border-zinc-800 pt-2 tabular-nums">
              {fmt(grandToday)}
            </div>
            <div className="font-semibold text-right border-t border-zinc-200 dark:border-zinc-800 pt-2 tabular-nums">
              {fmt(grandAll)}
            </div>
          </div>
        </div>
      )}

      {chart.show && (
        <MultiTrackerChart
          entries={entries}
          categories={categories}
          xLabel={chart.xLabel}
          yLabel={chart.yLabel}
          yMin={chart.yMin}
          yMax={chart.yMax}
        />
      )}
    </div>
  );
}

function FragmentRow({ cat, today, all }: { cat: string; today: string; all: string }) {
  return (
    <>
      <div className="text-zinc-900 dark:text-zinc-100 truncate">{cat}</div>
      <div className="text-right tabular-nums text-zinc-600 dark:text-zinc-300">{today}</div>
      <div className="text-right tabular-nums text-zinc-900 dark:text-zinc-100">{all}</div>
    </>
  );
}
