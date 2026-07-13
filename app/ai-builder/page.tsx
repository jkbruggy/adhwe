"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Toggle from "@/components/Toggle";

export default function AiBuilderPage() {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [windowStart, setWindowStart] = useState("08:00");
  const [enabled, setEnabled] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ moduleKey: string; name: string } | null>(null);

  async function buildModule() {
    if (!description.trim()) {
      setError("Describe the module first.");
      return;
    }
    setBuilding(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/modules/build-from-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          window_start: windowStart,
          enabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed (${res.status})`);
      } else {
        setResult({ moduleKey: data.moduleKey, name: data.name });
      }
    } catch {
      setError("Network error — check your connection and try again.");
    }
    setBuilding(false);
  }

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
          AI Builder
        </h1>
      </div>

      {result ? (
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-lg font-semibold">
            &ldquo;{result.name}&rdquo; created!
          </p>
          <button
            onClick={() => router.push(`/m/${result.moduleKey}`)}
            className="rounded-lg bg-[var(--accent)] text-white px-6 py-2 text-sm font-medium"
          >
            Module created! View it
          </button>
        </div>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Describe what you want to track
            <textarea
              rows={6}
              placeholder="Describe anything you want to track — a task routine, a yes/no habit, a count (water, cigarettes), a number over time (weight, sleep), a mood or energy rating, a timer (meditation, focus), an eating window, or a journal. Claude picks the right kind. e.g. 'Track glasses of water, goal 8 a day'"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <p className="text-xs text-zinc-400 -mt-3">
            Not just task lists — habits, counts, timers, journals, eating
            windows, moods, and more.
          </p>

          <div className="flex items-end gap-4">
            <label className="flex flex-col gap-1 text-xs text-zinc-500 flex-1">
              Reminder time
              <input
                type="time"
                value={windowStart}
                onChange={(e) => setWindowStart(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <div className="flex items-center gap-2 text-sm pb-2">
              <Toggle checked={enabled} onChange={setEnabled} />
              Reminders
            </div>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          {building ? (
            <div className="flex items-center justify-center gap-3 py-4">
              <span className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-700 dark:border-t-zinc-100 rounded-full animate-spin" />
              <span className="text-sm text-zinc-500">
                Claude is building your module...
              </span>
            </div>
          ) : (
            <button
              onClick={buildModule}
              className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
            >
              Build Module
            </button>
          )}
        </>
      )}
    </div>
  );
}
