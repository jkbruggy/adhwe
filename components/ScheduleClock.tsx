"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import Toggle from "@/components/Toggle";

interface Props {
  moduleKey: string;
  label: string;
  defaultMessage: string;
  targetUrl: string;
}

function formatTime12(time24: string) {
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function ScheduleClock({ moduleKey, label, defaultMessage, targetUrl }: Props) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [windowStart, setWindowStart] = useState("08:00");
  const [message, setMessage] = useState(defaultMessage);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetch_ = useCallback(async () => {
    const { data } = await supabase
      .from("module_schedules")
      .select("*")
      .eq("module_key", moduleKey)
      .limit(1)
      .single();
    if (data) {
      setEnabled(data.enabled);
      setWindowStart(data.window_start?.slice(0, 5) || "08:00");
      setMessage(data.message || defaultMessage);
    }
    setLoaded(true);
  }, [moduleKey, defaultMessage]);

  useEffect(() => { fetch_(); }, [fetch_]);

  async function save() {
    setSaving(true);
    const row = {
      module_key: moduleKey,
      label,
      message,
      target_url: targetUrl,
      enabled,
      window_start: windowStart,
    };
    await supabase.from("module_schedules").upsert(row, { onConflict: "module_key" });
    setSaving(false);
    setOpen(false);
  }

  async function sendTest() {
    await fetch("/api/push/test-module", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ module_key: moduleKey }),
    });
  }

  if (!loaded) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-lg w-72">
          <h3 className="text-sm font-semibold mb-3">Schedule: {label}</h3>

          <div className="flex items-center justify-between text-sm mb-3">
            Enabled
            <Toggle checked={enabled} onChange={setEnabled} />
          </div>

          <label className="flex flex-col gap-1 text-xs text-zinc-500 mb-3">
            Time
            <input
              type="time"
              value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-zinc-500 mb-3">
            Message
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </label>

          <button
            onClick={save}
            disabled={saving}
            className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50 mb-2"
          >
            {saving ? "Saving…" : "Save"}
          </button>

          <button
            onClick={sendTest}
            className="w-full text-center text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          >
            Send test now
          </button>
        </div>
      )}

      <button
        onClick={() => setOpen(!open)}
        className={`w-12 h-12 rounded-full border shadow-md flex items-center justify-center text-lg transition-colors ${
          enabled
            ? "border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
        }`}
        title="Schedule notification"
      >
        {open ? "✕" : "🕐"}
      </button>
      {!open && enabled && loaded && (
        <span className="text-[10px] text-zinc-500 -mt-1">{formatTime12(windowStart)}</span>
      )}
    </div>
  );
}
