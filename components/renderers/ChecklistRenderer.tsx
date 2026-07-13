"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import type { RendererProps } from "./types";

interface ModuleItem {
  id: number;
  module_id: number;
  title: string;
  done: boolean;
  done_date: string | null;
  position: number;
}

export default function ChecklistRenderer({
  moduleId,
  onMilestone,
  onCanned,
}: RendererProps) {
  const [items, setItems] = useState<ModuleItem[]>([]);
  const [newTitle, setNewTitle] = useState("");

  const fetchItems = useCallback(async () => {
    const { data: rows } = await supabase
      .from("module_items")
      .select("*")
      .eq("module_id", moduleId)
      .order("position", { ascending: true });
    let list = rows ?? [];

    // Daily reset: un-check items completed before today (America/New_York)
    const today = todayInNewYork();
    const stale = list.filter((i) => i.done && i.done_date && i.done_date < today);
    if (stale.length > 0) {
      await supabase
        .from("module_items")
        .update({ done: false, done_date: null })
        .in("id", stale.map((i) => i.id));
      list = list.map((i) =>
        stale.some((s) => s.id === i.id) ? { ...i, done: false, done_date: null } : i
      );
    }
    setItems(list);
  }, [moduleId]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  async function addItem() {
    const title = newTitle.trim();
    if (!title) return;
    const nextPos = items.length > 0 ? Math.max(...items.map((i) => i.position)) + 1 : 0;
    await supabase
      .from("module_items")
      .insert({ module_id: moduleId, title, done: false, position: nextPos });
    setNewTitle("");
    await fetchItems();
  }

  async function toggleDone(item: ModuleItem) {
    const today = todayInNewYork();
    const nowDone = !item.done;
    const newList = items.map((i) =>
      i.id === item.id
        ? { ...i, done: nowDone, done_date: nowDone ? today : null }
        : i
    );
    await supabase
      .from("module_items")
      .update({ done: nowDone, done_date: nowDone ? today : null })
      .eq("id", item.id);
    await fetchItems();

    if (!nowDone) return;
    const wasComplete =
      items.length > 0 && items.every((i) => i.done && i.done_date === today);
    const total = newList.length;
    const doneCount = newList.filter((i) => i.done && i.done_date === today).length;
    const nowComplete = total > 0 && doneCount === total;
    if (nowComplete && !wasComplete) onMilestone();
    else if (!nowComplete) onCanned();
  }

  async function deleteItem(id: number) {
    await supabase.from("module_items").delete().eq("id", id);
    await fetchItems();
  }

  return (
    <>
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Add a task…"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addItem()}
          className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
        />
        <button
          onClick={addItem}
          className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
        >
          Add
        </button>
      </div>

      {items.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3"
            >
              <button
                onClick={() => toggleDone(item)}
                className={`w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center text-xs ${
                  item.done
                    ? "bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-black"
                    : "border-zinc-300 dark:border-zinc-700"
                }`}
              >
                {item.done && "✓"}
              </button>
              <span
                className={`flex-1 text-sm ${item.done ? "line-through text-zinc-400" : "text-zinc-900 dark:text-zinc-100"}`}
              >
                {item.title}
              </span>
              <button
                onClick={() => deleteItem(item.id)}
                className="text-zinc-400 hover:text-red-500 text-xs"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400 text-center py-8">
          No tasks yet. Add one above.
        </p>
      )}
    </>
  );
}
