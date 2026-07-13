"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { todayInNewYork } from "@/lib/dates";
import type { RendererProps } from "./types";
import { readChartConfig } from "@/lib/chart";
import TimerChart from "./TimerChart";

interface Entry {
  id: number;
  value_num: number | null;
  entry_time: string | null;
  entry_date: string | null;
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0)
    return `${h}:${m.toString().padStart(2, "0")}:${ss.toString().padStart(2, "0")}`;
  return `${m}:${ss.toString().padStart(2, "0")}`;
}

export default function TimerRenderer({
  moduleId,
  config,
  today,
  onMilestone,
  onCanned,
}: RendererProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [mode, setMode] = useState<"idle" | "running" | "paused">("idle");
  const [, setTick] = useState(0); // forces re-render while running
  const [direction, setDirection] = useState<"up" | "down">(
    config?.direction === "down" ? "down" : "up"
  );

  const accRef = useRef(0); // accumulated ms (frozen while paused)
  const segRef = useRef<number | null>(null); // ms timestamp of current segment start
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const targetMinutes =
    typeof config?.targetMinutes === "number" ? (config.targetMinutes as number) : undefined;
  const targetMs = targetMinutes ? targetMinutes * 60000 : undefined;
  const canCountDown = !!targetMs;
  const chart = readChartConfig(config, "timer");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("module_entries")
      .select("*")
      .eq("module_id", moduleId)
      .eq("entry_date", today)
      .order("entry_time", { ascending: false });
    setEntries(data ?? []);
  }, [moduleId, today]);

  useEffect(() => {
    load();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [load]);

  function elapsedMs(): number {
    return accRef.current + (segRef.current != null ? Date.now() - segRef.current : 0);
  }

  const stopInterval = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
  };

  const finish = useCallback(
    async (autoCompleted: boolean) => {
      stopInterval();
      const ms = elapsedMs();
      segRef.current = null;
      accRef.current = 0;
      setMode("idle");
      setTick((t) => t + 1);

      let seconds: number;
      if (direction === "down" && targetMs && autoCompleted) {
        seconds = Math.round(targetMs / 1000); // full target
      } else {
        seconds = Math.round(ms / 1000);
      }
      if (seconds < 1) return;

      const beforeSec = entries.reduce((s, e) => s + (e.value_num ?? 0), 0);
      await supabase.from("module_entries").insert({
        module_id: moduleId,
        value_num: seconds,
        entry_date: todayInNewYork(),
        entry_time: new Date().toISOString(),
      });
      await load();

      const afterSec = beforeSec + seconds;
      const targetSec = targetMs ? targetMs / 1000 : undefined;
      const wasComplete = targetSec ? beforeSec >= targetSec : entries.length >= 1;
      const nowComplete = targetSec ? afterSec >= targetSec : true;
      if (nowComplete && !wasComplete) onMilestone();
      else onCanned();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [direction, targetMs, entries, moduleId, load, onMilestone, onCanned]
  );

  const startInterval = useCallback(() => {
    stopInterval();
    intervalRef.current = setInterval(() => {
      setTick((t) => t + 1);
      if (direction === "down" && targetMs && elapsedMs() >= targetMs) {
        finish(true);
      }
    }, 200);
  }, [direction, targetMs, finish]);

  function start() {
    accRef.current = 0;
    segRef.current = Date.now();
    setMode("running");
    startInterval();
  }

  function pause() {
    accRef.current = elapsedMs();
    segRef.current = null;
    stopInterval();
    setMode("paused");
  }

  function resume() {
    segRef.current = Date.now();
    setMode("running");
    startInterval();
  }

  async function toggleDirection() {
    const next = direction === "up" ? "down" : "up";
    setDirection(next);
    const newConfig = { ...(config ?? {}), direction: next };
    await supabase.from("modules").update({ config: newConfig }).eq("id", moduleId);
  }

  const totalSec = entries.reduce((s, e) => s + (e.value_num ?? 0), 0);
  const targetSec = targetMs ? targetMs / 1000 : undefined;
  const live = mode !== "idle";
  const elapsedSec = elapsedMs() / 1000;
  const remainingSec = targetSec ? Math.max(0, targetSec - elapsedSec) : 0;
  const reachedTarget = targetSec ? elapsedSec >= targetSec : false;

  const displaySec = !live
    ? direction === "down" && targetSec
      ? targetSec
      : totalSec
    : direction === "down"
      ? remainingSec
      : elapsedSec;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-5 py-2">
        {canCountDown && (
          <button
            onClick={toggleDirection}
            disabled={live}
            className="text-xs rounded-full border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-zinc-600 dark:text-zinc-300 disabled:opacity-40"
          >
            {direction === "up" ? "Counting up ↑" : "Counting down ↓"} · tap to switch
          </button>
        )}

        <div className="text-6xl font-bold tabular-nums">{fmtDuration(displaySec)}</div>
        <div className="text-sm text-zinc-500 -mt-3">
          {live
            ? mode === "paused"
              ? "Paused"
              : direction === "down"
                ? "Remaining"
                : "Running…"
            : "Today's total"}
          {reachedTarget && direction === "up" && (
            <span className="ml-2 font-semibold" style={{ color: "var(--accent)" }}>
              target reached ✓
            </span>
          )}
        </div>

        {targetSec && !live && (
          <div className="w-full max-w-xs">
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min((totalSec / targetSec) * 100, 100)}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <div className="text-xs text-zinc-500 text-center mt-1">
              {Math.round(totalSec / 60)} / {targetMinutes} min today
            </div>
          </div>
        )}

        {/* Controls: Start / Pause·Resume / Stop */}
        <div className="flex items-center gap-3">
          {mode === "idle" ? (
            <button
              onClick={start}
              className="w-32 h-14 rounded-xl border-2 text-base font-semibold"
              style={{ borderColor: "var(--accent)" }}
            >
              Start
            </button>
          ) : (
            <>
              <button
                onClick={mode === "running" ? pause : resume}
                className="w-28 h-14 rounded-xl border-2 border-zinc-300 dark:border-zinc-700 text-base font-semibold"
              >
                {mode === "running" ? "Pause" : "Resume"}
              </button>
              <button
                onClick={() => finish(false)}
                className="w-28 h-14 rounded-xl bg-[var(--accent)] text-white text-base font-semibold"
              >
                Stop
              </button>
            </>
          )}
        </div>
      </div>

      {chart.show && (
        <TimerChart
          moduleId={moduleId}
          targetMinutes={targetMinutes}
          refreshKey={entries.length}
          xLabel={chart.xLabel}
          yLabel={chart.yLabel}
          yMin={chart.yMin}
          yMax={chart.yMax}
        />
      )}

      {entries.length > 0 && (
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-1">
            Sessions today ({entries.length})
          </h2>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
            {entries.map((e) => (
              <li key={e.id} className="flex justify-between py-2">
                <span className="text-zinc-500">
                  {e.entry_time
                    ? new Date(e.entry_time).toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : ""}
                </span>
                <span className="font-medium tabular-nums">
                  {fmtDuration(e.value_num ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
