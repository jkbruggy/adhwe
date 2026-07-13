"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork, nowMinutesInNewYork } from "@/lib/dates";
import { computeProgress, type EntryLite, type ItemLite } from "@/lib/completion";

interface ModuleRow {
  id: number;
  module_key: string;
  name: string;
  type: string;
  config: Record<string, unknown> | null;
  position: number;
}

interface SplitTaskRow {
  id: number;
  name: string;
  done: number;
  total: number;
}

export default function ModulesPage() {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [splitTasks, setSplitTasks] = useState<SplitTaskRow[]>([]);
  const [overdueKeys, setOverdueKeys] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    const today = todayInNewYork();
      const nowMin = nowMinutesInNewYork();

      const [modRes, schedRes, itemRes, entryRes, multiRes, splitRes, splitStepRes] =
        await Promise.all([
        supabase.from("modules").select("*").order("position", { ascending: true }),
        supabase.from("module_schedules").select("module_key, window_start, enabled").eq("enabled", true),
        supabase.from("module_items").select("module_id, done, done_date"),
        supabase
          .from("module_entries")
          .select("module_id, value_num, value_text, meta")
          .eq("entry_date", today),
        supabase.from("multitracker_entries").select("module_id").eq("entry_date", today),
        supabase.from("split_tasks").select("*").eq("archived", false),
        supabase.from("split_task_steps").select("split_task_id, completed"),
      ]);

      const mods: ModuleRow[] = modRes.data ?? [];
      if (modRes.data) setModules(mods);

      // Active split tasks (not archived, deadline still in the future).
      const nowMs = Date.now();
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
            return { id: t.id, name: t.name, done: c.done, total: c.total };
          })
      );

      const itemsByModule = new Map<number, ItemLite[]>();
      for (const it of itemRes.data ?? []) {
        const arr = itemsByModule.get(it.module_id) ?? [];
        arr.push({ done: it.done, done_date: it.done_date });
        itemsByModule.set(it.module_id, arr);
      }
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

      const overdue = new Set<string>();
      for (const s of schedRes.data ?? []) {
        const mod = mods.find((m) => m.module_key === s.module_key);
        if (!mod) continue;
        const [hh, mm] = String(s.window_start).split(":").map(Number);
        const windowMin = (hh || 0) * 60 + (mm || 0);
        const p = computeProgress(
          mod.type,
          mod.config,
          itemsByModule.get(mod.id) ?? [],
          entriesByModule.get(mod.id) ?? [],
          today
        );
        if (windowMin + 60 < nowMin && !p.complete) {
          overdue.add(s.module_key);
        }
      }
      setOverdueKeys(overdue);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function deleteModule(mod: ModuleRow) {
    if (
      !window.confirm(
        `Delete ${mod.name}? This removes the module and its data.`
      )
    )
      return;
    // Stop reminders and remove completion history; module_items / module_entries
    // cascade from the module row's FK.
    await supabase.from("module_schedules").delete().eq("module_key", mod.module_key);
    await supabase.from("module_completions").delete().eq("module_id", mod.id);
    await supabase.from("modules").delete().eq("id", mod.id);
    await refresh();
  }

  async function deleteSplitTask(t: SplitTaskRow) {
    if (
      !window.confirm(`Delete "${t.name}"? This removes the task and its steps.`)
    )
      return;
    // Steps cascade via the split_task_steps FK (on delete cascade).
    await supabase.from("split_tasks").delete().eq("id", t.id);
    await refresh();
  }

  return (
    <>
      {/* Scroll area — bottom padding clears the sticky footer buttons */}
      <div className="flex flex-col flex-1 px-4 py-6 pb-56 max-w-lg mx-auto w-full">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            &larr; Back to Today
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className="text-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            ⚙
          </Link>
        </div>

        {/* Branding */}
        <div className="flex flex-col items-center justify-center py-8">
          <h1 className="text-5xl font-bold tracking-tight" style={{ fontFamily: "var(--font-heading), 'Space Grotesk', sans-serif" }}>
            ADHWe
          </h1>
          {/* Static for now — swap to a quote component later */}
          <p className="mt-3 type-subtitle text-center">Your daily plan starts here.</p>
        </div>

        {/* Module list */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            {modules.length === 0 && (
              <p className="type-subtitle text-center py-6">
                No modules yet. Add one below to get started.
              </p>
            )}
            {modules.map((m) => (
              <div
                key={m.module_key}
                className="relative rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors"
              >
                <Link
                  href={`/m/${m.module_key}`}
                  className="flex items-center px-4 py-4 pr-11 type-card-title active:opacity-70 transition-opacity break-words"
                >
                  {m.name}
                </Link>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    deleteModule(m);
                  }}
                  aria-label={`Delete ${m.name}`}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-xs text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {/* Active multi-step tasks (one-time; separate from modules) */}
          {splitTasks.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="type-eyebrow">Multi-step tasks</h2>
              {splitTasks.map((t) => (
                <div
                  key={t.id}
                  className="relative rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors"
                >
                  <Link
                    href={`/split-task/${t.id}`}
                    className="flex items-center justify-between px-4 py-4 pr-11 active:opacity-70 transition-opacity"
                  >
                    <span className="type-card-title break-words min-w-0">{t.name}</span>
                    <span className="type-meta tabular-nums flex-shrink-0 ml-3">
                      {t.done}/{t.total}
                    </span>
                  </Link>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      deleteSplitTask(t);
                    }}
                    aria-label={`Delete ${t.name}`}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-xs text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Sticky actions — primary (today's accent) + secondary one-time task */}
      <div className="fixed bottom-0 inset-x-0 z-40 p-4 bg-gradient-to-t from-[var(--background)] via-[var(--background)]">
        <div className="max-w-lg mx-auto flex flex-col gap-2">
          <Link href="/add-module" className="btn">
            Add New Module
          </Link>
          <Link href="/split-task/new" className="btn">
            Add Task with Multiple Steps
          </Link>
          <Link href="/quick-task" className="btn">
            Add One-Time Task
          </Link>
        </div>
      </div>
    </>
  );
}
