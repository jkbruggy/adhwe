"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { todayInNewYork, nowMinutesInNewYork } from "@/lib/dates";
import { computeProgress, type EntryLite, type ItemLite } from "@/lib/completion";

interface ModuleRow {
  id: number;
  module_key: string;
  name: string;
  type: string;
  position: number;
  config: Record<string, unknown> | null;
}

interface ScheduleRow {
  module_key: string;
  window_start: string;
  message: string;
  target_url: string;
  enabled: boolean;
}

interface ScheduledEntry {
  module: ModuleRow;
  href?: string; // override link target (default /m/[module_key])
  fireLabel: string; // "8:00 AM"
  fireDay: "today" | "tomorrow";
  minutesUntil: number;
  done: number;
  total: number;
  complete: boolean;
  overdueIncomplete: boolean;
}

interface UnscheduledEntry {
  module: ModuleRow;
  done: number;
  total: number;
  complete: boolean;
}

interface QuickTaskRow {
  id: number;
  title: string;
  timeLabel: string; // "6:00 PM"
  dateLabel: string; // "Jul 8"
  overdue: boolean;
  sort: number; // minutes from now (negative = past)
}

interface SplitTaskRow {
  id: number;
  name: string;
  timeLabel: string; // deadline "6:00 PM"
  dateLabel: string; // "Jul 8"
  done: number;
  total: number;
  sort: number; // minutes until deadline
}

function nyDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
    new Date(iso)
  );
}

function quickTimeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
}

function quickDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
  });
}

function parseTime(windowStart: string): { h: number; m: number } {
  const [h, m] = windowStart.split(":").map(Number);
  return { h: h || 0, m: m || 0 };
}

function formatTime12(h: number, m: number): string {
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function Home() {
  const [scheduled, setScheduled] = useState<ScheduledEntry[]>([]);
  const [unscheduled, setUnscheduled] = useState<UnscheduledEntry[]>([]);
  const [quickTasks, setQuickTasks] = useState<QuickTaskRow[]>([]);
  const [splitTasks, setSplitTasks] = useState<SplitTaskRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");

  const load = useCallback(async () => {
    const today = todayInNewYork();
    const nowMin = nowMinutesInNewYork();

    setTodayLabel(
      new Date(today + "T00:00:00").toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    );

    const [
      modRes,
      schedRes,
      itemRes,
      entryRes,
      quickRes,
      multiRes,
      splitRes,
      splitStepRes,
    ] = await Promise.all([
        supabase.from("modules").select("*").order("position", { ascending: true }),
        supabase.from("module_schedules").select("*").eq("enabled", true),
        supabase.from("module_items").select("module_id, done, done_date"),
        supabase
          .from("module_entries")
          .select("module_id, value_num, value_text, meta")
          .eq("entry_date", today),
        supabase
          .from("quick_tasks")
          .select("*")
          .eq("completed", false)
          .order("due_at", { ascending: true }),
        supabase.from("multitracker_entries").select("module_id").eq("entry_date", today),
        supabase.from("split_tasks").select("*").eq("archived", false),
        supabase.from("split_task_steps").select("split_task_id, completed"),
      ]);

    const nowMs = Date.now();
    setQuickTasks(
      (quickRes.data ?? []).map((q) => ({
        id: q.id,
        title: q.title,
        timeLabel: quickTimeLabel(q.due_at),
        dateLabel: quickDateLabel(q.due_at),
        overdue: new Date(q.due_at).getTime() < nowMs,
        sort: (new Date(q.due_at).getTime() - nowMs) / 60000,
      }))
    );

    // Active split tasks: not archived and deadline still in the future. Progress
    // = completed steps / total steps.
    const stepCounts = new Map<number, { done: number; total: number }>();
    for (const s of splitStepRes.data ?? []) {
      const c = stepCounts.get(s.split_task_id) ?? { done: 0, total: 0 };
      c.total++;
      if (s.completed) c.done++;
      stepCounts.set(s.split_task_id, c);
    }
    setSplitTasks(
      (splitRes.data ?? [])
        .filter((t) => new Date(t.deadline_at).getTime() > nowMs)
        .map((t) => {
          const c = stepCounts.get(t.id) ?? { done: 0, total: 0 };
          return {
            id: t.id,
            name: t.name,
            timeLabel: quickTimeLabel(t.deadline_at),
            dateLabel: quickDateLabel(t.deadline_at),
            done: c.done,
            total: c.total,
            sort: (new Date(t.deadline_at).getTime() - nowMs) / 60000,
          };
        })
    );

    const modules: ModuleRow[] = modRes.data ?? [];
    const schedules: ScheduleRow[] = schedRes.data ?? [];

    // checklist items per module id
    const itemsByModule = new Map<number, ItemLite[]>();
    for (const it of itemRes.data ?? []) {
      const arr = itemsByModule.get(it.module_id) ?? [];
      arr.push({ done: it.done, done_date: it.done_date });
      itemsByModule.set(it.module_id, arr);
    }
    // today's entries per module id (module_entries + multitracker_entries)
    const entriesByModule = new Map<number, EntryLite[]>();
    for (const e of entryRes.data ?? []) {
      const arr = entriesByModule.get(e.module_id) ?? [];
      arr.push({ value_num: e.value_num, value_text: e.value_text, meta: e.meta });
      entriesByModule.set(e.module_id, arr);
    }
    for (const e of multiRes.data ?? []) {
      const arr = entriesByModule.get(e.module_id) ?? [];
      arr.push({ value_num: 1, value_text: null, meta: null });
      entriesByModule.set(e.module_id, arr);
    }

    const scheduleByKey = new Map<string, ScheduleRow>();
    for (const s of schedules) scheduleByKey.set(s.module_key, s);

    const sched: ScheduledEntry[] = [];
    const unsched: UnscheduledEntry[] = [];

    for (const mod of modules) {
      const p = computeProgress(
        mod.type,
        mod.config,
        itemsByModule.get(mod.id) ?? [],
        entriesByModule.get(mod.id) ?? [],
        today
      );
      const complete = p.complete;
      const s = scheduleByKey.get(mod.module_key);
      if (s) {
        const { h, m } = parseTime(s.window_start);
        const windowMin = h * 60 + m;
        const isToday = windowMin > nowMin;
        const minutesUntil = isToday ? windowMin - nowMin : windowMin - nowMin + 1440;
        // Overdue = today's window END (start + 1h) already passed and the
        // module is not complete for today (per its type).
        const overdueIncomplete = windowMin + 60 < nowMin && !complete;
        sched.push({
          module: mod,
          fireLabel: formatTime12(h, m),
          fireDay: isToday ? "today" : "tomorrow",
          minutesUntil,
          done: p.done,
          total: p.total,
          complete,
          overdueIncomplete,
        });
      } else {
        unsched.push({ module: mod, done: p.done, total: p.total, complete });
      }
    }

    sched.sort((a, b) => a.minutesUntil - b.minutesUntil);

    setScheduled(sched);
    setUnscheduled(unsched);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function completeQuick(id: number) {
    await supabase.from("quick_tasks").delete().eq("id", id);
    await load();
  }

  // Soonest incomplete scheduled module gets the "NEXT UP" emphasis.
  const nextUpKey = scheduled.find((e) => !e.complete)?.module.module_key ?? null;

  type MergedRow =
    | { sort: number; kind: "module"; e: ScheduledEntry }
    | { sort: number; kind: "quick"; q: QuickTaskRow }
    | { sort: number; kind: "split"; s: SplitTaskRow };
  const merged: MergedRow[] = [
    ...scheduled.map((e) => ({ sort: e.minutesUntil, kind: "module" as const, e })),
    ...quickTasks.map((q) => ({ sort: q.sort, kind: "quick" as const, q })),
    ...splitTasks.map((s) => ({ sort: s.sort, kind: "split" as const, s })),
  ].sort((a, b) => a.sort - b.sort);

  return (
    <>
      {/* Scroll area — bottom padding clears the sticky footer button */}
      <div className="flex flex-col flex-1 px-4 py-6 pb-28 max-w-lg mx-auto w-full gap-6">
        <div>
          <h1 className="type-h1">Today</h1>
          <div
            className="mt-1 h-1 w-10 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
          {todayLabel && <p className="type-subtitle mt-2">{todayLabel}</p>}
        </div>

        {!loaded ? (
          <p className="text-sm text-zinc-400">Loading…</p>
        ) : (
          <>
            {merged.length > 0 ? (
              <div className="flex flex-col gap-3">
                {merged.map((row) => {
                  if (row.kind === "quick") {
                    const q = row.q;
                    return (
                      <div
                        key={`quick-${q.id}`}
                        className={`flex items-center gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 transition-colors ${
                          q.overdue ? "glow-overdue" : ""
                        }`}
                      >
                        {/* Tap the card body to edit (same as a module card) */}
                        <Link
                          href={`/quick-task/${q.id}`}
                          className="flex items-center gap-4 flex-1 min-w-0 active:opacity-70 transition-opacity"
                        >
                          {/* Time column — same as modules */}
                          <div className="w-20 flex-shrink-0">
                            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {q.timeLabel}
                            </div>
                            <div
                              className="text-[10px] uppercase tracking-wide text-zinc-400"
                              style={q.overdue ? { color: "var(--accent)" } : undefined}
                            >
                              {q.overdue ? "Overdue" : q.dateLabel}
                            </div>
                          </div>

                          {/* Body — badge + title (no progress bar) */}
                          <div className="flex-1 min-w-0">
                            <div className="type-eyebrow mb-0.5">One-time</div>
                            <div className="type-card-title truncate">{q.title}</div>
                          </div>
                        </Link>

                        {/* Completion control on the RIGHT — same circular style */}
                        <button
                          onClick={() => completeQuick(q.id)}
                          aria-label="Complete task"
                          className="flex-shrink-0 w-6 h-6 rounded-full border-2 border-zinc-300 dark:border-zinc-600 flex items-center justify-center text-white dark:text-black active:bg-zinc-900 dark:active:bg-zinc-100 transition-colors"
                        />
                      </div>
                    );
                  }

                  if (row.kind === "split") {
                    const s = row.s;
                    return (
                      <Link
                        key={`split-${s.id}`}
                        href={`/split-task/${s.id}`}
                        className="flex items-center gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
                      >
                        {/* Time column — deadline */}
                        <div className="w-20 flex-shrink-0">
                          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {s.timeLabel}
                          </div>
                          <div className="text-[10px] uppercase tracking-wide text-zinc-400">
                            {s.dateLabel}
                          </div>
                        </div>
                        {/* Body — badge + name + progress */}
                        <div className="flex-1 min-w-0">
                          <div className="type-eyebrow mb-0.5">Multi-step · due</div>
                          <div className="type-card-title truncate">{s.name}</div>
                          {s.total > 0 && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${(s.done / s.total) * 100}%`,
                                    backgroundColor: "var(--accent)",
                                  }}
                                />
                              </div>
                              <span className="type-meta tabular-nums">
                                {s.done}/{s.total}
                              </span>
                            </div>
                          )}
                        </div>
                      </Link>
                    );
                  }

                  const e = row.e;
                  const isNextUp = e.module.module_key === nextUpKey;
                  return (
                    <Link
                      key={e.module.module_key}
                      href={e.href ?? `/m/${e.module.module_key}`}
                      className={`flex items-center gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 transition-colors active:bg-zinc-100 dark:active:bg-zinc-800 ${
                        e.overdueIncomplete ? "glow-overdue" : ""
                      } ${e.complete ? "opacity-60" : ""}`}
                    >
                      {/* Time column */}
                      <div className="w-20 flex-shrink-0">
                        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {e.fireLabel}
                        </div>
                        {e.fireDay === "tomorrow" && (
                          <div className="text-[10px] uppercase tracking-wide text-zinc-400">
                            Tomorrow
                          </div>
                        )}
                      </div>

                      {/* Body */}
                      <div className="flex-1 min-w-0">
                        {isNextUp && (
                          <div className="type-status mb-0.5">Next Up</div>
                        )}
                        <div
                          className={`type-card-title truncate ${
                            e.complete ? "line-through text-zinc-400" : ""
                          }`}
                        >
                          {e.module.name}
                        </div>
                        {e.total > 0 && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${(e.done / e.total) * 100}%`,
                                  backgroundColor: "var(--accent)",
                                }}
                              />
                            </div>
                            <span className="type-meta tabular-nums">
                              {e.done}/{e.total}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Completion mark */}
                      {e.complete && (
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center text-sm">
                          ✓
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Nothing scheduled yet. Set a reminder time on a module, or add a one-time task.
              </p>
            )}

            {unscheduled.length > 0 && (
              <div className="flex flex-col gap-2">
                <h2 className="type-eyebrow">
                  Unscheduled
                </h2>
                {unscheduled.map((e) => (
                  <Link
                    key={e.module.module_key}
                    href={`/m/${e.module.module_key}`}
                    className={`flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors ${
                      e.complete ? "opacity-60" : ""
                    }`}
                  >
                    <span
                      className={`text-sm font-medium ${
                        e.complete
                          ? "line-through text-zinc-400"
                          : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {e.module.name}
                    </span>
                    {e.total > 0 && (
                      <span className="type-meta tabular-nums">
                        {e.done}/{e.total}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Sticky primary action */}
      <div className="fixed bottom-0 inset-x-0 z-40 p-4 bg-gradient-to-t from-[var(--background)] via-[var(--background)]">
        <Link href="/modules" className="btn max-w-lg mx-auto">
          Manage Me
        </Link>
      </div>
    </>
  );
}
