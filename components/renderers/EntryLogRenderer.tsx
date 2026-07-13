"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import { computeProgress, type EntryLite } from "@/lib/completion";
import { readChartConfig } from "@/lib/chart";
import type { RendererProps } from "./types";
import TrendChart from "./TrendChart";

interface Entry {
  id: number;
  value_num: number | null;
  value_text: string | null;
  entry_time: string | null;
  entry_date: string | null;
  meta: Record<string, unknown> | null;
}

interface Props extends RendererProps {
  type: string;
}

function cfgNum(c: Record<string, unknown> | null, k: string): number | undefined {
  const v = c?.[k];
  return typeof v === "number" ? v : undefined;
}
function cfgStr(c: Record<string, unknown> | null, k: string): string | undefined {
  const v = c?.[k];
  return typeof v === "string" ? v : undefined;
}

function fmtTime(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function EntryLogRenderer({
  moduleId,
  config,
  today,
  type,
  onMilestone,
  onCanned,
}: Props) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [numInput, setNumInput] = useState("");
  const [textInput, setTextInput] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("*")
      .eq("module_id", moduleId)
      .order("entry_time", { ascending: false })
      .limit(60);
    setEntries(data ?? []);
  }, [moduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const chart = readChartConfig(config, type);
  const todayEntries = entries.filter((e) => e.entry_date === today);
  const asLite = (list: Entry[]): EntryLite[] =>
    list.map((e) => ({ value_num: e.value_num, value_text: e.value_text, meta: e.meta }));

  // Insert an entry, then evaluate the completion transition for rewards.
  async function logEntry(fields: {
    value_num?: number | null;
    value_text?: string | null;
  }) {
    const before = computeProgress(type, config, [], asLite(todayEntries), today).complete;
    await supabase.from("module_entries").insert({
      module_id: moduleId,
      value_num: fields.value_num ?? null,
      value_text: fields.value_text ?? null,
      entry_date: todayInNewYork(),
      entry_time: new Date().toISOString(),
    });
    const newToday = [
      ...asLite(todayEntries),
      { value_num: fields.value_num ?? null, value_text: fields.value_text ?? null, meta: null },
    ];
    const after = computeProgress(type, config, [], newToday, today).complete;
    await load();
    if (after && !before) onMilestone();
    else onCanned();
  }

  async function removeLatestToday() {
    if (todayEntries.length === 0) return;
    const latest = todayEntries[0]; // list is desc by entry_time
    await supabase.from("module_entries").delete().eq("id", latest.id);
    await load();
  }

  // ---- input widgets: plain functions returning JSX (NOT nested components,
  // so the text inputs are not remounted on each keystroke) ----

  function counterWidget() {
    const total = todayEntries.reduce((s, e) => s + (e.value_num ?? 0), 0);
    const target = cfgNum(config, "target");
    const unit = cfgStr(config, "unit");
    return (
      <div className="flex flex-col items-center gap-4 py-4">
        <div className="text-6xl font-bold tabular-nums">{total}</div>
        {unit && <div className="text-sm text-zinc-500 -mt-2">{unit}</div>}
        {target ? (
          <div className="w-full max-w-xs">
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min((total / target) * 100, 100)}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <div className="text-xs text-zinc-500 text-center mt-1">
              {total} / {target}
            </div>
          </div>
        ) : null}
        <div className="flex items-center gap-4">
          <button
            onClick={removeLatestToday}
            className="w-14 h-14 rounded-full border-2 border-zinc-300 dark:border-zinc-700 text-2xl font-bold text-zinc-500"
          >
            −
          </button>
          <button
            onClick={() => logEntry({ value_num: 1 })}
            className="w-20 h-20 rounded-full bg-[var(--accent)] text-white text-3xl font-bold"
          >
            +
          </button>
        </div>
      </div>
    );
  }

  function numericWidget() {
    const unit = cfgStr(config, "unit");
    const goal = cfgNum(config, "goal");
    return (
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input
            type="number"
            step="any"
            inputMode="decimal"
            placeholder={unit ? `Value (${unit})` : "Value"}
            value={numInput}
            onChange={(e) => setNumInput(e.target.value)}
            className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
          />
          <button
            onClick={() => {
              const v = parseFloat(numInput);
              if (isNaN(v)) return;
              setNumInput("");
              logEntry({ value_num: v });
            }}
            className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
          >
            Log
          </button>
        </div>
        {goal !== undefined && (
          <p className="text-xs text-zinc-500">Goal: {goal}{unit ? ` ${unit}` : ""}</p>
        )}
      </div>
    );
  }

  function ratingWidget() {
    const min = cfgNum(config, "min") ?? 1;
    const max = cfgNum(config, "max") ?? 10;
    const lowLabel = cfgStr(config, "lowLabel");
    const highLabel = cfgStr(config, "highLabel");
    const values: number[] = [];
    for (let v = min; v <= max; v++) values.push(v);
    return (
      <div className="flex flex-col gap-2">
        {(lowLabel || highLabel) && (
          <div className="flex justify-between text-xs text-zinc-500">
            <span>{lowLabel}</span>
            <span>{highLabel}</span>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {values.map((v) => (
            <button
              key={v}
              onClick={() => logEntry({ value_num: v })}
              className="w-10 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium active:bg-zinc-100 dark:active:bg-zinc-800"
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    );
  }

  function journalWidget() {
    const prompt = cfgStr(config, "prompt");
    return (
      <div className="flex flex-col gap-2">
        {prompt && <p className="text-sm text-zinc-500 italic">{prompt}</p>}
        <textarea
          rows={4}
          placeholder="Write an entry…"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
        />
        <button
          onClick={() => {
            const t = textInput.trim();
            if (!t) return;
            setTextInput("");
            logEntry({ value_text: t });
          }}
          className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
        >
          Add entry
        </button>
      </div>
    );
  }

  function eventWidget() {
    const label = cfgStr(config, "label") ?? "occurrence";
    return (
      <div className="flex flex-col gap-2">
        <input
          type="text"
          placeholder="Optional note…"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
        />
        <button
          onClick={() => {
            const t = textInput.trim();
            setTextInput("");
            logEntry({ value_text: t || null });
          }}
          className="rounded-lg bg-[var(--accent)] text-white py-3 text-sm font-semibold"
        >
          Log {label} now
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {type === "counter" && counterWidget()}
      {type === "numeric" && numericWidget()}
      {type === "rating" && ratingWidget()}
      {type === "journal" && journalWidget()}
      {type === "event" && eventWidget()}

      {chart.show && (
        <TrendChart
          moduleId={moduleId}
          type={type}
          refreshKey={entries.length}
          referenceY={type === "counter" ? cfgNum(config, "target") : undefined}
          referenceLabel="goal"
          xLabel={chart.xLabel}
          yLabel={chart.yLabel}
          yMin={chart.yMin}
          yMax={chart.yMax}
        />
      )}

      {/* Recent entries (not for counter, whose total is the display) */}
      {type !== "counter" && entries.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Recent
          </h2>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
            {entries.slice(0, 15).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span className="text-zinc-500 flex-shrink-0">
                  {fmtTime(e.entry_time)}
                </span>
                <span className="text-right text-zinc-900 dark:text-zinc-100 truncate">
                  {e.value_num !== null ? e.value_num : e.value_text || "—"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
