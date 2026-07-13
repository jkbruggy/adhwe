"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { todayInNewYork, nowMinutesInNewYork } from "@/lib/dates";

// Default the deadline time to ~2 hours from now (NY wall clock), clamped to
// 23:59, so the deadline starts out in the future.
function defaultDeadlineTime(): string {
  const mins = Math.min(nowMinutesInNewYork() + 120, 23 * 60 + 59);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function NewSplitTaskPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [name, setName] = useState("");
  const [deadlineDate, setDeadlineDate] = useState(todayInNewYork());
  const [deadlineTime, setDeadlineTime] = useState(defaultDeadlineTime());
  const [stepsText, setStepsText] = useState("");
  const [parsedSteps, setParsedSteps] = useState<string[]>([]);

  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function parseSteps() {
    if (!stepsText.trim()) {
      setError("Describe the steps first.");
      return;
    }
    setParsing(true);
    setError(null);
    try {
      const res = await fetch("/api/split-tasks/parse-steps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: stepsText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed (${res.status})`);
      } else {
        setParsedSteps(data.steps);
        setStep(4);
      }
    } catch {
      setError("Network error — try again.");
    }
    setParsing(false);
  }

  function updateStepText(i: number, value: string) {
    setParsedSteps((prev) => prev.map((s, idx) => (idx === i ? value : s)));
  }
  function removeStep(i: number) {
    setParsedSteps((prev) => prev.filter((_, idx) => idx !== i));
  }
  function addStep() {
    setParsedSteps((prev) => [...prev, ""]);
  }

  async function schedule() {
    const cleaned = parsedSteps.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setError("Add at least one step.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/split-tasks/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), deadlineDate, deadlineTime, steps: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed (${res.status})`);
        setSaving(false);
      } else {
        router.push(`/split-task/${data.id}`);
      }
    } catch {
      setError("Network error — try again.");
      setSaving(false);
    }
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
          Task with Steps
        </h1>
      </div>

      {/* Step indicator */}
      <div className="flex gap-1.5">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-1.5 flex-1 rounded-full"
            style={{
              backgroundColor: n <= step ? "var(--accent)" : "var(--card-border)",
            }}
          />
        ))}
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {/* Step 1 — task description */}
      {step === 1 && (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            What&apos;s the task?
            <textarea
              rows={3}
              placeholder="e.g. Write the quarterly report"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <p className="text-xs text-zinc-400 -mt-2">
            Tip: tap the mic on your keyboard to speak it.
          </p>
          <button
            onClick={() => {
              if (!name.trim()) {
                setError("Give the task a name.");
                return;
              }
              setError(null);
              setStep(2);
            }}
            className="btn"
          >
            Next
          </button>
        </div>
      )}

      {/* Step 2 — deadline */}
      {step === 2 && (
        <div className="flex flex-col gap-4">
          <p className="text-base font-medium">When do you need this done?</p>
          <div className="flex gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-500 flex-1">
              Date
              <input
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 flex-1">
              Time
              <input
                type="time"
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setError(null); setStep(1); }}
              className="btn-secondary flex-1"
            >
              Back
            </button>
            <button onClick={() => { setError(null); setStep(3); }} className="btn flex-1">
              Next
            </button>
          </div>
        </div>
      )}

      {/* Step 3 — describe steps */}
      {step === 3 && (
        <div className="flex flex-col gap-4">
          <p className="text-base font-medium">Do you want to define the steps?</p>
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Describe the steps in your own words
            <textarea
              rows={5}
              placeholder={'e.g. "write one page three times" or "clear search terms, check budget pacing, review data"'}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => { setError(null); setStep(2); }}
              className="btn-secondary flex-1"
            >
              Back
            </button>
            <button onClick={parseSteps} disabled={parsing} className="btn flex-1">
              {parsing ? "Parsing…" : "Parse steps"}
            </button>
          </div>
        </div>
      )}

      {/* Step 4 — confirm / edit parsed steps */}
      {step === 4 && (
        <div className="flex flex-col gap-4">
          <p className="text-base font-medium">
            Here are your steps — edit or confirm
          </p>
          <div className="flex flex-col gap-2">
            {parsedSteps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-sm text-zinc-400 tabular-nums text-right">
                  {i + 1}.
                </span>
                <input
                  type="text"
                  value={s}
                  onChange={(e) => updateStepText(i, e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
                />
                <button
                  onClick={() => removeStep(i)}
                  aria-label="Remove step"
                  className="text-zinc-400 hover:text-red-500 text-sm px-1"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button onClick={addStep} className="btn-secondary btn-sm self-start">
            + Add a step
          </button>
          <p className="text-xs text-zinc-400">
            Each step gets a reminder at a random time between now and your
            deadline, plus a check-in 5 minutes before the deadline.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => { setError(null); setStep(3); }}
              className="btn-secondary flex-1"
            >
              Back
            </button>
            <button onClick={schedule} disabled={saving} className="btn flex-1">
              {saving ? "Scheduling…" : "Schedule task"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
