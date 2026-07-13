"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function QuickTaskPage() {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!description.trim()) {
      setError("Describe the reminder first.");
      return;
    }
    setBuilding(true);
    setError(null);
    try {
      const res = await fetch("/api/quick-tasks/build-from-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: description.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed (${res.status})`);
      } else {
        router.push("/");
      }
    } catch {
      setError("Network error — try again.");
    }
    setBuilding(false);
  }

  return (
    <div className="flex flex-col flex-1 px-4 py-6 max-w-lg mx-auto w-full gap-6">
      <div className="flex items-center">
        <Link
          href="/modules"
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          &larr; Back
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-center flex-1 pr-10">
          One-Time Task
        </h1>
      </div>

      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        What should I remind you about?
        <textarea
          rows={5}
          placeholder="e.g. At 6pm today, remind me to call Jon Stroud"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
        />
      </label>
      <p className="text-xs text-zinc-400 -mt-3">
        Include a time — &ldquo;in 20 minutes&rdquo;, &ldquo;6pm today&rdquo;, &ldquo;tomorrow at
        9am&rdquo;.
      </p>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {building ? (
        <div className="flex items-center justify-center gap-3 py-4">
          <span className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-700 dark:border-t-zinc-100 rounded-full animate-spin" />
          <span className="text-sm text-zinc-500">Setting your reminder…</span>
        </div>
      ) : (
        <button
          onClick={submit}
          className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
        >
          Set reminder
        </button>
      )}
    </div>
  );
}
