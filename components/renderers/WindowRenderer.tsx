"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork, nowMinutesInNewYork } from "@/lib/dates";
import type { RendererProps } from "./types";
import { readChartConfig } from "@/lib/chart";
import WindowChart, { type WindowPoint } from "./WindowChart";

interface Entry {
  id: number;
  value_text: string | null;
  entry_time: string | null;
  entry_date: string | null;
  meta: Record<string, unknown> | null;
}

function parseHM(s: string | undefined): number | null {
  if (!s) return null;
  const [h, m] = s.split(":").map(Number);
  if (isNaN(h)) return null;
  return h * 60 + (m || 0);
}

function fmt12(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function isInWindow(now: number, open: number, close: number): boolean {
  if (close > open) return now >= open && now < close;
  return now >= open || now < close;
}

// Minutes-of-day for an ISO instant, in America/New_York.
function nyMinutesOfDay(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return h * 60 + m;
}

export default function WindowRenderer({
  moduleId,
  config,
  today,
  onMilestone,
  onCanned,
}: RendererProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [note, setNote] = useState("");

  const openMin = parseHM(config?.openTime as string | undefined);
  const closeMin = parseHM(config?.closeTime as string | undefined);
  const warnOutside = config?.warnOutside === true;
  const chart = readChartConfig(config, "window");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("*")
      .eq("module_id", moduleId)
      .order("entry_time", { ascending: false })
      .limit(365);
    setEntries(data ?? []);
  }, [moduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const nowMin = nowMinutesInNewYork();
  const openNow =
    openMin !== null && closeMin !== null ? isInWindow(nowMin, openMin, closeMin) : true;

  // Classify LIVE from the entry's actual time (NY) against the CURRENT window,
  // rather than trusting the meta.inWindow snapshot stored at log time.
  const entryInWindow = (e: Entry): boolean => {
    if (!e.entry_time || openMin === null || closeMin === null) return true;
    return isInWindow(nyMinutesOfDay(e.entry_time), openMin, closeMin);
  };

  const todayEntries = entries.filter((e) => e.entry_date === today);

  async function logEntry() {
    const inWindow = openNow;
    if (!inWindow && warnOutside) {
      const ok = window.confirm(
        "You're outside the window right now. Log it anyway? It'll be flagged as outside-window."
      );
      if (!ok) return;
    }

    const hadInWindow = todayEntries.some(entryInWindow);

    await supabase.from("module_entries").insert({
      module_id: moduleId,
      value_text: note.trim() || null,
      meta: { inWindow },
      entry_date: todayInNewYork(),
      entry_time: new Date().toISOString(),
    });
    setNote("");
    await load();

    if (inWindow && !hadInWindow) onMilestone();
    else onCanned();
  }

  // counts
  const todayIn = todayEntries.filter(entryInWindow).length;
  const todayOut = todayEntries.length - todayIn;
  const allIn = entries.filter(entryInWindow).length;
  const allOut = entries.length - allIn;

  // chart points (oldest → newest reads left→right by day)
  const points: WindowPoint[] = [...entries]
    .filter((e) => e.entry_time)
    .reverse()
    .map((e) => ({
      day: (e.entry_date ?? "").slice(5),
      y: nyMinutesOfDay(e.entry_time as string),
      inWindow: entryInWindow(e),
    }));

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-center">
        <div className="text-sm text-zinc-500">Window</div>
        <div className="text-lg font-semibold mt-0.5">
          {openMin !== null && closeMin !== null
            ? `${fmt12(openMin)} – ${fmt12(closeMin)}`
            : "Not set"}
        </div>
        <div
          className="mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold"
          style={
            openNow
              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
              : undefined
          }
        >
          {openNow ? "Open now" : "Closed now"}
        </div>
        <div className="mt-3 flex justify-center gap-4 text-xs text-zinc-500">
          <span>
            Today: <b className="text-zinc-900 dark:text-zinc-100">{todayIn}</b> in ·{" "}
            <b className="text-red-500">{todayOut}</b> out
          </span>
          <span>
            All: <b className="text-zinc-900 dark:text-zinc-100">{allIn}</b> in ·{" "}
            <b className="text-red-500">{allOut}</b> out
          </span>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Optional note…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base"
        />
        <button
          onClick={logEntry}
          className="rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
        >
          Log
        </button>
      </div>

      {chart.show && (
        <WindowChart
          points={points}
          openMin={openMin}
          closeMin={closeMin}
          xLabel={chart.xLabel}
          yLabel={chart.yLabel}
          yMin={chart.yMin}
          yMax={chart.yMax}
        />
      )}

      {todayEntries.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Today
          </h2>
          <ul className="flex flex-col gap-1">
            {todayEntries.map((e) => {
              const inWin = entryInWindow(e);
              return (
                <li
                  key={e.id}
                  className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
                    inWin
                      ? "border-zinc-200 dark:border-zinc-800"
                      : "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30"
                  }`}
                >
                  <span className="text-zinc-900 dark:text-zinc-100">
                    {e.value_text || "Logged"}
                    {!inWin && (
                      <span className="ml-2 text-xs text-red-500">outside window</span>
                    )}
                  </span>
                  <span className="text-zinc-500 flex-shrink-0">
                    {e.entry_time
                      ? new Date(e.entry_time).toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
