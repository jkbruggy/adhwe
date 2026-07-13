"use client";

import { use, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  nyWallClockToUtc,
  computeStepSchedule,
  computeCloseoutFireAt,
} from "@/lib/splitSchedule";

interface SplitTask {
  id: number;
  name: string;
  deadline_at: string;
  archived: boolean;
}

interface SplitStep {
  id: number;
  position: number;
  text: string;
  scheduled_fire_at: string;
  completed: boolean;
}

interface EditStep {
  id: number | null;
  text: string;
  completed: boolean;
}

function deadlineLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fireLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
}

// UTC instant -> NY wall-clock date (YYYY-MM-DD) / time (HH:MM) for the inputs.
function toNyDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
    new Date(iso)
  );
}
function toNyTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export default function SplitTaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [task, setTask] = useState<SplitTask | null>(null);
  const [steps, setSteps] = useState<SplitStep[]>([]);
  const [notFound, setNotFound] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editSteps, setEditSteps] = useState<EditStep[]>([]);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: t } = await supabase
      .from("split_tasks")
      .select("*")
      .eq("id", id)
      .limit(1)
      .maybeSingle();
    if (!t) {
      setNotFound(true);
      return;
    }
    setTask(t);
    const { data: s } = await supabase
      .from("split_task_steps")
      .select("*")
      .eq("split_task_id", id)
      .order("position", { ascending: true });
    setSteps(s ?? []);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleStep(step: SplitStep) {
    const nowDone = !step.completed;
    const next = steps.map((s) =>
      s.id === step.id ? { ...s, completed: nowDone } : s
    );
    setSteps(next);
    await supabase
      .from("split_task_steps")
      .update({ completed: nowDone })
      .eq("id", step.id);

    // When every step is checked, archive the task so it clears from the
    // timeline and Manage Me (kept in the DB for history — not hard-deleted).
    const allDone = next.length > 0 && next.every((s) => s.completed);
    if (allDone && task && !task.archived) {
      await supabase.from("split_tasks").update({ archived: true }).eq("id", task.id);
      setTask({ ...task, archived: true });
    } else if (!allDone && task && task.archived) {
      await supabase.from("split_tasks").update({ archived: false }).eq("id", task.id);
      setTask({ ...task, archived: false });
    }
  }

  function startEditing() {
    if (!task) return;
    setEditName(task.name);
    setEditDate(toNyDate(task.deadline_at));
    setEditTime(toNyTime(task.deadline_at));
    setEditSteps(steps.map((s) => ({ id: s.id, text: s.text, completed: s.completed })));
    setEditError(null);
    setEditing(true);
  }

  function updateEditStep(i: number, value: string) {
    setEditSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, text: value } : s)));
  }
  function removeEditStep(i: number) {
    setEditSteps((prev) => prev.filter((_, idx) => idx !== i));
  }
  function addEditStep() {
    setEditSteps((prev) => [...prev, { id: null, text: "", completed: false }]);
  }

  async function saveEdit() {
    if (!task) return;
    const name = editName.trim();
    if (!name) {
      setEditError("Give the task a name.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate) || !/^\d{2}:\d{2}$/.test(editTime)) {
      setEditError("Invalid deadline.");
      return;
    }
    const cleaned = editSteps
      .map((s) => ({ ...s, text: s.text.trim() }))
      .filter((s) => s.text);
    if (cleaned.length === 0) {
      setEditError("Add at least one step.");
      return;
    }
    const now = new Date();
    const deadlineUtc = nyWallClockToUtc(editDate, editTime);
    if (isNaN(deadlineUtc.getTime()) || deadlineUtc.getTime() <= now.getTime()) {
      setEditError("Deadline must be in the future.");
      return;
    }

    setSaving(true);
    setEditError(null);

    // Recompute the randomized schedule for the edited step list / deadline.
    const scheduled = computeStepSchedule(cleaned.map((s) => s.text), now, deadlineUtc);
    const closeout = computeCloseoutFireAt(deadlineUtc, now);

    await supabase
      .from("split_tasks")
      .update({
        name,
        deadline_at: deadlineUtc.toISOString(),
        closeout_fire_at: closeout,
        closeout_notified: false,
        archived: false,
      })
      .eq("id", task.id);

    // Replace the step rows with the edited list on a fresh schedule, preserving
    // each step's completed state; reset notified so reminders re-fire.
    await supabase.from("split_task_steps").delete().eq("split_task_id", task.id);
    await supabase.from("split_task_steps").insert(
      cleaned.map((s, i) => ({
        split_task_id: task.id,
        position: i,
        text: s.text,
        scheduled_fire_at: scheduled[i].fireAt,
        completed: s.completed,
        notified: false,
      }))
    );

    setSaving(false);
    setEditing(false);
    await load();
  }

  if (notFound) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-3">
        <p className="text-zinc-500">Task not found.</p>
        <Link href="/modules" className="text-sm font-medium underline">
          Back to Manage Me
        </Link>
      </div>
    );
  }

  if (!task) return null;

  const doneCount = steps.filter((s) => s.completed).length;
  const total = steps.length;
  const allDone = total > 0 && doneCount === total;

  return (
    <div className="flex flex-col flex-1 px-4 py-6 max-w-lg mx-auto w-full gap-6">
      <div className="flex items-center">
        <Link
          href="/modules"
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          &larr; Back
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-center flex-1 break-words">
          {task.name}
        </h1>
        <button
          onClick={() => (editing ? setEditing(false) : startEditing())}
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {editing ? "Close" : "Edit"}
        </button>
      </div>

      {editing ? (
        /* ---- Edit form: name, deadline, steps ---- */
        <div className="flex flex-col gap-4">
          {editError && <p className="text-sm text-red-500">{editError}</p>}

          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Task name
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>

          <div className="flex gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-500 flex-1">
              Deadline date
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 flex-1">
              Deadline time
              <input
                type="time"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-xs text-zinc-500">Steps</div>
            {editSteps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-sm text-zinc-400 tabular-nums text-right">
                  {i + 1}.
                </span>
                <input
                  type="text"
                  value={s.text}
                  onChange={(e) => updateEditStep(i, e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
                />
                <button
                  onClick={() => removeEditStep(i)}
                  aria-label="Remove step"
                  className="text-zinc-400 hover:text-red-500 text-sm px-1"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button onClick={addEditStep} className="btn-secondary btn-sm self-start">
            + Add a step
          </button>

          <p className="text-xs text-zinc-400">
            Saving re-schedules each step&apos;s reminder between now and the new
            deadline.
          </p>

          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} className="btn-secondary flex-1">
              Cancel
            </button>
            <button onClick={saveEdit} disabled={saving} className="btn flex-1">
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      ) : (
        /* ---- Read view: deadline, progress, checklist ---- */
        <>
          <div className="flex flex-col items-center gap-1">
            <div className="type-eyebrow">Deadline</div>
            <div className="text-base font-semibold">{deadlineLabel(task.deadline_at)}</div>
          </div>

          {/* Progress */}
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: total > 0 ? `${(doneCount / total) * 100}%` : "0%",
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <span className="type-meta tabular-nums">
              {doneCount}/{total}
            </span>
          </div>

          {allDone && (
            <p className="text-sm font-medium text-center" style={{ color: "var(--accent)" }}>
              All steps complete 🎉 This task is archived.
            </p>
          )}

          {/* Steps checklist */}
          <ul className="flex flex-col gap-2">
            {steps.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
              >
                <button
                  onClick={() => toggleStep(s)}
                  aria-label={s.completed ? "Mark step incomplete" : "Mark step complete"}
                  className={`w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center text-xs ${
                    s.completed
                      ? "text-white border-transparent"
                      : "border-zinc-300 dark:border-zinc-600"
                  }`}
                  style={s.completed ? { backgroundColor: "var(--accent)" } : undefined}
                >
                  {s.completed && "✓"}
                </button>
                <div className="flex-1 min-w-0">
                  <div
                    className={`text-sm ${
                      s.completed ? "line-through text-zinc-400" : "text-zinc-900 dark:text-zinc-100"
                    }`}
                  >
                    {s.text}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Reminder ~{fireLabel(s.scheduled_fire_at)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
