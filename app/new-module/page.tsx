"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_]/g, "")
    .replace(/\s+/g, "_");
}

export default function NewModulePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createModule() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the module a name.");
      return;
    }
    const moduleKey = slugify(trimmed);
    if (!moduleKey) {
      setError("Name must contain letters or numbers.");
      return;
    }
    setSaving(true);
    setError(null);

    const { data: existing } = await supabase
      .from("modules")
      .select("id")
      .eq("module_key", moduleKey)
      .limit(1);
    if (existing && existing.length > 0) {
      setError("A module with that name already exists.");
      setSaving(false);
      return;
    }

    const { data: maxRows } = await supabase
      .from("modules")
      .select("position")
      .order("position", { ascending: false })
      .limit(1);
    const nextPos = maxRows && maxRows.length > 0 ? maxRows[0].position + 1 : 0;

    const { data: mod, error: modErr } = await supabase
      .from("modules")
      .insert({ module_key: moduleKey, name: trimmed, type: "checklist", position: nextPos })
      .select()
      .single();
    if (modErr || !mod) {
      setError(modErr?.message || "Failed to create module.");
      setSaving(false);
      return;
    }

    const titles = itemsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (titles.length > 0) {
      await supabase.from("module_items").insert(
        titles.map((title, i) => ({
          module_id: mod.id,
          title,
          done: false,
          position: i,
        }))
      );
    }

    router.push(`/m/${moduleKey}`);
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
          New Module
        </h1>
      </div>

      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Name
        <input
          type="text"
          placeholder="e.g. Evening Wind-down"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Checklist items (one per line)
        <textarea
          rows={8}
          placeholder={"Brush teeth\nStretch\nJournal"}
          value={itemsText}
          onChange={(e) => setItemsText(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
        />
      </label>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <button
        onClick={createModule}
        disabled={saving}
        className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
      >
        {saving ? "Creating…" : "Create module"}
      </button>
    </div>
  );
}
