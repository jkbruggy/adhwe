"use client";

import type { Recurrence, RecurrenceType } from "@/lib/recurrence";
import { ALL_DAYS } from "@/lib/recurrence";
import { todayInNewYork } from "@/lib/dates";

const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAYS = [1, 2, 3, 4, 5];

const inputCls =
  "rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100";
const labelCls = "flex flex-col gap-1 text-xs text-zinc-500";

export default function RecurrenceEditor({
  value,
  onChange,
}: {
  value: Recurrence;
  onChange: (r: Recurrence) => void;
}) {
  const setType = (type: RecurrenceType) => {
    const next = { ...value, type };
    if (type === "custom" && !next.anchorDate) next.anchorDate = todayInNewYork();
    onChange(next);
  };

  const toggleDay = (d: number) => {
    const has = value.days.includes(d);
    const days = has ? value.days.filter((x) => x !== d) : [...value.days, d].sort();
    onChange({ ...value, days });
  };

  const modeBtn = (t: RecurrenceType, label: string) => (
    <button
      type="button"
      onClick={() => setType(t)}
      className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        value.type === t
          ? "bg-[var(--accent)] text-white"
          : "border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="text-xs text-zinc-500">Repeats</div>
      <div className="flex gap-2">
        {modeBtn("weekly", "Weekly")}
        {modeBtn("monthly", "Monthly")}
        {modeBtn("custom", "Custom")}
      </div>

      {value.type === "weekly" && (
        <div className="flex flex-col gap-2">
          <div className="flex gap-1.5 justify-between">
            {DAY_LABELS.map((lbl, d) => (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                className={`w-9 h-9 rounded-full text-sm font-medium transition-colors ${
                  value.days.includes(d)
                    ? "bg-[var(--accent)] text-white"
                    : "border border-zinc-300 dark:border-zinc-700 text-zinc-500"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...value, days: ALL_DAYS })}
              className="text-xs rounded-full border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-zinc-600 dark:text-zinc-300"
            >
              Every day
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, days: WEEKDAYS })}
              className="text-xs rounded-full border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-zinc-600 dark:text-zinc-300"
            >
              Weekdays
            </button>
          </div>
        </div>
      )}

      {value.type === "monthly" && (
        <label className={labelCls}>
          Day of month (1–31)
          <input
            type="number"
            min={1}
            max={31}
            value={value.dayOfMonth ?? ""}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10);
              onChange({ ...value, dayOfMonth: isNaN(n) ? null : Math.min(31, Math.max(1, n)) });
            }}
            className={inputCls}
          />
        </label>
      )}

      {value.type === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Every N days
            <input
              type="number"
              min={1}
              value={value.intervalDays ?? ""}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                onChange({ ...value, intervalDays: isNaN(n) ? null : Math.max(1, n) });
              }}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            Starting from
            <input
              type="date"
              value={value.anchorDate ?? todayInNewYork()}
              onChange={(e) => onChange({ ...value, anchorDate: e.target.value })}
              className={inputCls}
            />
          </label>
        </div>
      )}
    </div>
  );
}
