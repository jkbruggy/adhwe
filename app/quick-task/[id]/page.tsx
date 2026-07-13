"use client";

import { use, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import RecurrenceEditor from "@/components/RecurrenceEditor";
import { DEFAULT_RECURRENCE, recurrenceToRow, type Recurrence } from "@/lib/recurrence";

interface QuickTask {
  id: number;
  title: string;
  message: string | null;
  due_at: string;
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_]/g, "")
    .replace(/\s+/g, "_");
}

// ISO → value for <input type="datetime-local"> in the browser's local zone.
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function QuickTaskEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [task, setTask] = useState<QuickTask | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);

  const [recurring, setRecurring] = useState(false);
  const [rec, setRec] = useState<Recurrence>(DEFAULT_RECURRENCE);
  const [timeOfDay, setTimeOfDay] = useState("08:00");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("quick_tasks")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!data) {
      setNotFound(true);
      return;
    }
    setTask(data);
    setTitle(data.title);
    setDue(toLocalInput(data.due_at));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveEdits() {
    if (!task) return;
    const t = title.trim();
    if (!t || !due) return;
    setSaving(true);
    await supabase
      .from("quick_tasks")
      .update({
        title: t,
        message: `Reminder: ${t}`,
        due_at: new Date(due).toISOString(),
        notified: false,
      })
      .eq("id", task.id);
    router.push("/");
  }

  async function complete() {
    if (!task) return;
    await supabase.from("quick_tasks").delete().eq("id", task.id);
    router.push("/");
  }

  async function convertToRecurring() {
    if (!task) return;
    const t = title.trim();
    if (!t) return;
    setSaving(true);

    // unique module_key
    const baseKey = slugify(t) || "task";
    let moduleKey = baseKey;
    for (let i = 2; ; i++) {
      const { data } = await supabase
        .from("modules")
        .select("id")
        .eq("module_key", moduleKey)
        .limit(1);
      if (!data || data.length === 0) break;
      moduleKey = `${baseKey}_${i}`;
    }

    const { data: maxRows } = await supabase
      .from("modules")
      .select("position")
      .order("position", { ascending: false })
      .limit(1);
    const nextPos = maxRows && maxRows.length > 0 ? maxRows[0].position + 1 : 0;

    const { data: mod } = await supabase
      .from("modules")
      .insert({ module_key: moduleKey, name: t, type: "checklist", config: {}, position: nextPos })
      .select()
      .single();
    if (!mod) {
      setSaving(false);
      return;
    }

    await supabase
      .from("module_items")
      .insert({ module_id: mod.id, title: t, done: false, position: 0 });

    await supabase.from("module_schedules").insert({
      module_key: moduleKey,
      label: t,
      message: `Time for ${t}`,
      target_url: `/m/${moduleKey}`,
      window_start: timeOfDay,
      enabled: true,
      ...recurrenceToRow(rec),
    });

    await supabase.from("quick_tasks").delete().eq("id", task.id);
    router.push(`/m/${moduleKey}`);
  }

  if (notFound) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-3">
        <p className="text-zinc-500">Task not found.</p>
        <Link href="/" className="text-sm font-medium underline">
          Back to Today
        </Link>
      </div>
    );
  }

  if (!task) return null;

  return (
    <div className="flex flex-col flex-1 px-4 py-6 max-w-lg mx-auto w-full gap-6">
      <div className="flex items-center">
        <Link
          href="/"
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          &larr; Back
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-center flex-1 pr-10">
          Edit Task
        </h1>
      </div>

      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
        />
      </label>

      {!recurring && (
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          When
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
          />
        </label>
      )}

      {!recurring ? (
        <>
          <button
            onClick={saveEdits}
            disabled={saving}
            className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Save
          </button>
          <button
            onClick={() => setRecurring(true)}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium"
          >
            Make this recurring
          </button>
          <button
            onClick={complete}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-500"
          >
            Complete &amp; remove
          </button>
        </>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <p className="text-sm text-zinc-500">
            This becomes a recurring checklist module with a daily reminder.
          </p>
          <RecurrenceEditor value={rec} onChange={setRec} />
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Reminder time
            <input
              type="time"
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              onClick={convertToRecurring}
              disabled={saving}
              className="flex-1 rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Create recurring module
            </button>
            <button
              onClick={() => setRecurring(false)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
