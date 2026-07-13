"use client";

import { use, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { getModuleType } from "@/lib/moduleTypes";

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_]/g, "")
    .replace(/\s+/g, "_");
}

interface Module {
  id: number;
  module_key: string;
  name: string;
  type: string;
  config: Record<string, unknown> | null;
}

export default function CloneModulePage({
  params,
}: {
  params: Promise<{ sourceKey: string }>;
}) {
  const { sourceKey } = use(params);
  const router = useRouter();

  const [source, setSource] = useState<Module | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: mod } = await supabase
      .from("modules")
      .select("*")
      .eq("module_key", sourceKey)
      .limit(1)
      .single();
    if (!mod) {
      setNotFound(true);
      return;
    }
    setSource(mod);
    setName(`${mod.name} (copy)`);

    if (mod.type === "checklist") {
      const { data: items } = await supabase
        .from("module_items")
        .select("title")
        .eq("module_id", mod.id)
        .order("position", { ascending: true });
      setItemsText((items ?? []).map((i) => i.title).join("\n"));
    }
  }, [sourceKey]);

  useEffect(() => {
    load();
  }, [load]);

  async function createModule() {
    if (!source) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the module a name.");
      return;
    }
    const baseKey = slugify(trimmed);
    if (!baseKey) {
      setError("Name must contain letters or numbers.");
      return;
    }
    setSaving(true);
    setError(null);

    // Find a free module_key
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

    const { data: mod, error: modErr } = await supabase
      .from("modules")
      .insert({
        module_key: moduleKey,
        name: trimmed,
        type: source.type,
        config: source.config ?? {},
        position: nextPos,
      })
      .select()
      .single();
    if (modErr || !mod) {
      setError(modErr?.message || "Failed to create module.");
      setSaving(false);
      return;
    }

    // Only checklist modules carry items; other types start with no entries.
    if (source.type === "checklist") {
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
    }

    router.push(`/m/${moduleKey}`);
  }

  if (notFound) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-3">
        <p className="text-zinc-500">Module not found.</p>
        <Link href="/add-module" className="text-sm font-medium underline">
          Back
        </Link>
      </div>
    );
  }

  if (!source) return null;

  return (
    <div className="flex flex-col flex-1 px-4 py-6 max-w-lg mx-auto w-full gap-6">
      <div className="flex items-center">
        <Link
          href="/add-module"
          className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          &larr; Back
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-center flex-1 pr-10">
          Clone Module
        </h1>
      </div>

      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Name
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
        />
      </label>

      {source.type === "checklist" ? (
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Checklist items (one per line)
          <textarea
            rows={8}
            value={itemsText}
            onChange={(e) => setItemsText(e.target.value)}
            className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
          />
        </label>
      ) : (
        <p className="text-sm text-zinc-400">
          This {getModuleType(source.type)?.label ?? source.type} module has no
          checklist items to edit — rename it and create.
        </p>
      )}

      {error && <p className="text-sm text-red-500">{error}</p>}

      <button
        onClick={createModule}
        disabled={saving}
        className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
      >
        {saving ? "Creating…" : "Create Module"}
      </button>
    </div>
  );
}
