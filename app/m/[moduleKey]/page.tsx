"use client";

import { use, useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { todayInNewYork, prevDay } from "@/lib/dates";
import { randomReward, randomMilestoneFallback } from "@/lib/rewards";
import { getModuleType } from "@/lib/moduleTypes";
import ScheduleClock from "@/components/ScheduleClock";
import ChecklistRenderer from "@/components/renderers/ChecklistRenderer";
import BinaryRenderer from "@/components/renderers/BinaryRenderer";
import EntryLogRenderer from "@/components/renderers/EntryLogRenderer";
import TimerRenderer from "@/components/renderers/TimerRenderer";
import WindowRenderer from "@/components/renderers/WindowRenderer";
import WeightTrackerRenderer from "@/components/renderers/WeightTrackerRenderer";
import MultiTrackerRenderer from "@/components/renderers/MultiTrackerRenderer";
import ModuleEditPanel from "@/components/ModuleEditPanel";
import type { RendererProps } from "@/components/renderers/types";
import {
  DEFAULT_RECURRENCE,
  recurrenceFromRow,
  recurrenceToRow,
  type Recurrence,
} from "@/lib/recurrence";

interface Module {
  id: number;
  module_key: string;
  name: string;
  type: string;
  config: Record<string, unknown> | null;
}

interface Reward {
  text: string;
  kind: "canned" | "milestone";
}

const STREAK_MILESTONES = [3, 7, 14, 30];
const ENTRY_LOG_TYPES = ["counter", "numeric", "rating", "journal", "event"];

export default function ModulePage({
  params,
}: {
  params: Promise<{ moduleKey: string }>;
}) {
  const { moduleKey } = use(params);
  const [module_, setModule] = useState<Module | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const [streak, setStreak] = useState(0);
  const [editing, setEditing] = useState(false);
  const [configVersion, setConfigVersion] = useState(0);
  const [recurrence, setRecurrence] = useState<Recurrence>(DEFAULT_RECURRENCE);
  const rewardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const today = todayInNewYork();

  // Current streak = consecutive days up to today (or through yesterday if today
  // isn't complete yet) with a module_completions row. One query.
  const computeStreak = useCallback(
    async (moduleId: number) => {
      try {
        const { data } = await supabase
          .from("module_completions")
          .select("completed_date")
          .eq("module_id", moduleId);
        const dates = new Set((data ?? []).map((r) => r.completed_date));
        let start = today;
        if (!dates.has(today)) {
          const y = prevDay(today);
          if (dates.has(y)) start = y;
          else {
            setStreak(0);
            return;
          }
        }
        let s = 0;
        let cursor = start;
        while (dates.has(cursor)) {
          s++;
          cursor = prevDay(cursor);
        }
        setStreak(s);
      } catch {
        setStreak(0);
      }
    },
    [today]
  );

  const showReward = useCallback((text: string, kind: Reward["kind"]) => {
    if (rewardTimer.current) clearTimeout(rewardTimer.current);
    setReward({ text, kind });
    rewardTimer.current = setTimeout(
      () => setReward(null),
      kind === "milestone" ? 5000 : 2500
    );
  }, []);

  useEffect(() => {
    return () => {
      if (rewardTimer.current) clearTimeout(rewardTimer.current);
    };
  }, []);

  useEffect(() => {
    (async () => {
      const { data: mod } = await supabase
        .from("modules")
        .select("*")
        .eq("module_key", moduleKey)
        .limit(1)
        .single();
      if (!mod) {
        setNotFound(true);
        return;
      }
      setModule(mod);
      computeStreak(mod.id);

      const { data: sched } = await supabase
        .from("module_schedules")
        .select(
          "recurrence_type, recurrence_days, recurrence_day_of_month, recurrence_interval_days, recurrence_anchor_date"
        )
        .eq("module_key", moduleKey)
        .limit(1)
        .maybeSingle();
      setRecurrence(recurrenceFromRow(sched));
    })();
  }, [moduleKey, computeStreak]);

  // Ensure today's completion row + streak (works with or without the
  // milestone_message column). Degrades to 1-day streak if the table is missing.
  async function ensureCompletionAndStreak(moduleId: number): Promise<number> {
    try {
      const { data: existing, error } = await supabase
        .from("module_completions")
        .select("id")
        .eq("module_id", moduleId)
        .eq("completed_date", today)
        .limit(1);
      if (error) throw error;
      if (!existing || existing.length === 0) {
        await supabase
          .from("module_completions")
          .insert({ module_id: moduleId, completed_date: today });
      }
      const { data: rows, error: e2 } = await supabase
        .from("module_completions")
        .select("completed_date")
        .eq("module_id", moduleId)
        .order("completed_date", { ascending: false });
      if (e2) throw e2;
      const dates = new Set((rows ?? []).map((r) => r.completed_date));
      let streak = 0;
      let cursor = today;
      while (dates.has(cursor)) {
        streak++;
        cursor = prevDay(cursor);
      }
      return streak || 1;
    } catch {
      return 1;
    }
  }

  // Fires when a module becomes complete for today (any type).
  const handleMilestone = useCallback(async () => {
    if (!module_) return;
    const streak = await ensureCompletionAndStreak(module_.id);

    let stored: string | null = null;
    try {
      const { data, error } = await supabase
        .from("module_completions")
        .select("milestone_message")
        .eq("module_id", module_.id)
        .eq("completed_date", today)
        .limit(1);
      if (error) throw error;
      stored = data && data.length > 0 ? data[0].milestone_message ?? null : null;
    } catch {
      stored = null;
    }

    if (stored) {
      showReward(stored, "milestone");
      return;
    }

    const milestoneType = STREAK_MILESTONES.includes(streak)
      ? "streak"
      : "module_complete";
    let text = randomMilestoneFallback();
    let generated = false;
    try {
      const res = await fetch("/api/rewards/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleName: module_.name, milestoneType, streak }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.message) {
          text = data.message;
          generated = true;
        }
      }
    } catch {
      // keep fallback
    }

    if (generated) {
      try {
        await supabase
          .from("module_completions")
          .update({ milestone_message: text })
          .eq("module_id", module_.id)
          .eq("completed_date", today);
      } catch {
        // best-effort
      }
    }
    showReward(text, "milestone");
    computeStreak(module_.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module_, today, showReward, computeStreak]);

  const handleCanned = useCallback(() => {
    showReward(randomReward(), "canned");
  }, [showReward]);

  async function saveEdit(
    name: string,
    config: Record<string, unknown>,
    rec: Recurrence
  ) {
    if (!module_) return;
    await supabase.from("modules").update({ name, config }).eq("id", module_.id);

    // Persist recurrence to the module's schedule row (create a disabled one if
    // none exists yet, so the pattern is saved for when reminders are enabled).
    const recRow = recurrenceToRow(rec);
    const { data: existing } = await supabase
      .from("module_schedules")
      .select("id")
      .eq("module_key", module_.module_key)
      .limit(1);
    if (existing && existing.length > 0) {
      await supabase
        .from("module_schedules")
        .update(recRow)
        .eq("module_key", module_.module_key);
    } else {
      await supabase.from("module_schedules").insert({
        module_key: module_.module_key,
        label: name,
        message: `Time for ${name}`,
        target_url: `/m/${module_.module_key}`,
        window_start: "08:00",
        enabled: false,
        ...recRow,
      });
    }

    setModule({ ...module_, name, config });
    setRecurrence(rec);
    setConfigVersion((v) => v + 1); // remount renderer so new config takes effect
  }

  if (notFound) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-3">
        <p className="text-zinc-500">Module not found.</p>
        <Link href="/" className="text-sm font-medium underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  if (!module_) return null;

  const typeDef = getModuleType(module_.type);
  const rendererProps: RendererProps = {
    moduleId: module_.id,
    config: module_.config,
    today,
    onMilestone: handleMilestone,
    onCanned: handleCanned,
  };

  return (
    <div className="flex flex-col flex-1 px-4 py-6 max-w-lg mx-auto w-full gap-6">
      {/* Canned single-action toast */}
      {reward?.kind === "canned" && (
        <button
          onClick={() => setReward(null)}
          className="fixed top-4 inset-x-4 z-50 max-w-lg mx-auto rounded-xl px-4 py-2.5 text-center text-sm font-medium border bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 transition-opacity"
        >
          {reward.text}
        </button>
      )}

      {/* Milestone overlay */}
      {reward?.kind === "milestone" && (
        <div
          onClick={() => setReward(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
        >
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="relative z-10 w-full max-w-sm rounded-2xl border-2 p-6 text-center shadow-2xl"
            style={{ backgroundColor: "#0a0a0a", borderColor: "var(--accent)" }}
          >
            <p className="text-base font-semibold leading-relaxed text-white">
              {reward.text}
            </p>
            <p className="mt-3 text-xs text-zinc-400">Tap to dismiss</p>
          </div>
        </div>
      )}

      <div className="flex items-center">
        <Link
          href="/modules"
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          &larr; Back
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-center flex-1">
          {module_.name}
        </h1>
        <button
          onClick={() => setEditing((v) => !v)}
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {editing ? "Close" : "Edit"}
        </button>
      </div>

      {editing && (
        <ModuleEditPanel
          type={module_.type}
          name={module_.name}
          config={module_.config}
          recurrence={recurrence}
          onSave={saveEdit}
          onClose={() => setEditing(false)}
        />
      )}

      {streak >= 1 && (
        <div className="flex justify-center -mt-2">
          <span
            className="rounded-full px-4 py-1.5 text-sm font-semibold"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
          >
            🔥 {streak} day streak
          </span>
        </div>
      )}

      {/* `.module-body` scopes the shared interior card-surface styles (see
          globals.css) so every type renderer's interior elements — item rows,
          buttons, inputs — sit on an opaque white surface, not the page tint. */}
      <div className="module-body flex flex-col gap-6">
        {module_.type === "checklist" && (
          <ChecklistRenderer key={configVersion} {...rendererProps} />
        )}
        {module_.type === "binary" && (
          <BinaryRenderer key={configVersion} {...rendererProps} />
        )}
        {module_.type === "timer" && (
          <TimerRenderer key={configVersion} {...rendererProps} />
        )}
        {module_.type === "window" && (
          <WindowRenderer key={configVersion} {...rendererProps} />
        )}
        {module_.type === "weighttracker" && (
          <WeightTrackerRenderer key={configVersion} {...rendererProps} />
        )}
        {module_.type === "multitracker" && (
          <MultiTrackerRenderer key={configVersion} {...rendererProps} />
        )}
        {ENTRY_LOG_TYPES.includes(module_.type) && (
          <EntryLogRenderer key={configVersion} {...rendererProps} type={module_.type} />
        )}
        {!typeDef && (
          <p className="text-sm text-zinc-400 text-center py-8">
            Unknown module type: {module_.type}
          </p>
        )}
      </div>

      <ScheduleClock
        moduleKey={module_.module_key}
        label={module_.name}
        defaultMessage={`Time for ${module_.name}`}
        targetUrl={`/m/${module_.module_key}`}
      />
    </div>
  );
}
