"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import Toggle from "@/components/Toggle";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export default function SettingsPage() {
  const [dark, setDark] = useState(false);
  const [pushState, setPushState] = useState<
    "loading" | "unsupported" | "denied" | "idle" | "subscribing" | "enabled"
  >("loading");

  // Theme
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleDark(v: boolean) {
    setDark(v);
    document.documentElement.classList.toggle("dark", v);
    try {
      localStorage.setItem("theme", v ? "dark" : "light");
    } catch {
      // ignore
    }
  }

  // Push notifications (relocated from /modules — behavior unchanged)
  const checkState = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setPushState("denied");
      return;
    }
    navigator.serviceWorker.getRegistration("/sw.js").then((reg) => {
      if (!reg) {
        setPushState("idle");
        return;
      }
      reg.pushManager.getSubscription().then((sub) => {
        setPushState(sub ? "enabled" : "idle");
      });
    });
  }, []);

  useEffect(() => {
    checkState();
  }, [checkState]);

  async function enableReminders() {
    setPushState("subscribing");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushState("denied");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
        ),
      });
      const json = sub.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          p256dh: json.keys!.p256dh,
          auth: json.keys!.auth,
        }),
      });
      if (!res.ok) throw new Error("Subscribe failed");
      await fetch("/api/push/test", { method: "POST" });
      setPushState("enabled");
    } catch {
      checkState();
    }
  }

  async function sendTest() {
    await fetch("/api/push/test", { method: "POST" });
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
          Settings
        </h1>
      </div>

      {/* Appearance */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
          Appearance
        </h2>
        <div className="flex items-center justify-between text-sm">
          Dark mode
          <Toggle checked={dark} onChange={toggleDark} />
        </div>
      </section>

      {/* Daily reminders */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 mb-3">
          Daily reminders
        </h2>
        {pushState === "loading" && <p className="text-sm text-zinc-400">Checking…</p>}
        {pushState === "unsupported" && (
          <p className="text-sm text-zinc-400">
            Push notifications are not supported in this browser. On iOS, add this app
            to your Home Screen first.
          </p>
        )}
        {pushState === "denied" && (
          <p className="text-sm text-zinc-400">
            Notification permission was denied. Enable it in your browser or device
            settings, then reload.
          </p>
        )}
        {pushState === "idle" && (
          <button
            onClick={enableReminders}
            className="w-full rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium"
          >
            Enable reminders
          </button>
        )}
        {pushState === "subscribing" && <p className="text-sm text-zinc-400">Enabling…</p>}
        {pushState === "enabled" && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-green-600 dark:text-green-400 font-medium">
              Reminders enabled
            </p>
            <button
              onClick={sendTest}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Send me a test reminder
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
