"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface ModuleRow {
  id: number;
  module_key: string;
  name: string;
  position: number;
}

export default function AddModulePage() {
  const router = useRouter();
  const [showClone, setShowClone] = useState(false);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const fetchModules = useCallback(async () => {
    const { data } = await supabase
      .from("modules")
      .select("*")
      .order("position", { ascending: true });
    if (data) setModules(data);
    setLoaded(true);
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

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
          Add New Module
        </h1>
      </div>

      <div className="flex flex-col gap-4">
        {/* Clone */}
        <button
          onClick={() => setShowClone((v) => !v)}
          className="flex flex-col items-start gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
        >
          <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Clone an existing module
          </span>
          <span className="text-sm text-zinc-500">
            Start from one you already have
          </span>
        </button>

        {showClone && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col gap-1 -mt-2">
            {!loaded ? (
              <p className="text-sm text-zinc-400 p-2">Loading…</p>
            ) : modules.length === 0 ? (
              <p className="text-sm text-zinc-400 p-2">
                No modules to clone yet.
              </p>
            ) : (
              modules.map((m) => (
                <button
                  key={m.module_key}
                  onClick={() => router.push(`/clone-module/${m.module_key}`)}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-left text-zinc-900 dark:text-zinc-100 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
                >
                  {m.name}
                  <span className="text-zinc-400">&rarr;</span>
                </button>
              ))
            )}
          </div>
        )}

        {/* Manual */}
        <Link
          href="/new-module"
          className="flex flex-col items-start gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
        >
          <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Build it myself
          </span>
          <span className="text-sm text-zinc-500">Add tasks manually</span>
        </Link>

        {/* AI */}
        <Link
          href="/ai-builder"
          className="flex flex-col items-start gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
        >
          <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Ask Claude to build it
          </span>
          <span className="text-sm text-zinc-500">
            Describe it and Claude builds it
          </span>
        </Link>
      </div>
    </div>
  );
}
