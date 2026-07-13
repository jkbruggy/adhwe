"use client";

import { useEffect } from "react";
import { paletteForDate } from "@/lib/palettes";
import { todayInNewYork } from "@/lib/dates";

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Sets the day's palette CSS variables (all four roles + a derived translucent
// accent) on :root. Runs client-side so the NY date is authoritative and SSR
// caching can't freeze the palette.
//
// Preview override for testing: append ?pd=YYYY-MM-DD to any URL to render that
// date's palette (e.g. /?pd=2026-08-01), or set localStorage 'paletteDate'.
export default function DailyAccent() {
  useEffect(() => {
    let date = todayInNewYork();
    try {
      const q = new URLSearchParams(window.location.search).get("pd");
      const ls = localStorage.getItem("paletteDate");
      if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) date = q;
      else if (ls && /^\d{4}-\d{2}-\d{2}$/.test(ls)) date = ls;
    } catch {
      // ignore
    }
    const p = paletteForDate(date);
    const root = document.documentElement;
    root.style.setProperty("--accent", p.accent);
    root.style.setProperty("--accent-complement", p.accentComplement);
    root.style.setProperty("--contrast", p.contrast);
    root.style.setProperty("--contrast-complement", p.contrastComplement);
    root.style.setProperty("--accent-soft", hexToRgba(p.accent, 0.16));
  }, []);
  return null;
}
