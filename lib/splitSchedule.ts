import { fromZonedTime } from "date-fns-tz";

// All deadline / fire-time math for the "Add Task with Multiple Steps" feature
// lives here so it stays timezone-correct (America/New_York) — never parse a
// wall-clock string as UTC (that was the previously-fixed bug).
const TZ = "America/New_York";

// The closeout push fires this long before the deadline.
export const CLOSEOUT_LEAD_MS = 5 * 60 * 1000; // 5 minutes

// Interpret a NY wall-clock date (YYYY-MM-DD) + time (HH:MM) as an absolute UTC
// instant. Passing a naive ISO string (no offset) to fromZonedTime treats it as
// wall-clock time in TZ, so the result is correct regardless of server timezone.
export function nyWallClockToUtc(dateStr: string, timeStr: string): Date {
  return fromZonedTime(`${dateStr}T${timeStr}:00`, TZ);
}

export interface ScheduledStep {
  text: string;
  fireAt: string; // ISO UTC instant
}

// Divide the window [now, deadline) into N equal slices (N = number of steps)
// and pick ONE randomized fire time inside each slice. To honor "not evenly
// spaced, not exactly at slice boundaries", each fire time is drawn uniformly
// from the middle 80% of its slice (10%..90%), the same random-within-a-window
// approach the per-module cron scheduler uses. Steps stay in order because each
// slice is strictly later than the previous one.
export function computeStepSchedule(
  steps: string[],
  nowUtc: Date,
  deadlineUtc: Date
): ScheduledStep[] {
  const start = nowUtc.getTime();
  const end = deadlineUtc.getTime();
  const n = steps.length;
  const slice = (end - start) / n;
  return steps.map((text, i) => {
    const sliceStart = start + i * slice;
    const lo = sliceStart + slice * 0.1;
    const hi = sliceStart + slice * 0.9;
    const fire = lo + Math.random() * (hi - lo);
    return { text, fireAt: new Date(fire).toISOString() };
  });
}

// Closeout instant (5 min before the deadline), or null if that moment has
// already passed (deadline is <5 min away) so we don't schedule it in the past.
export function computeCloseoutFireAt(deadlineUtc: Date, nowUtc: Date): string | null {
  const t = deadlineUtc.getTime() - CLOSEOUT_LEAD_MS;
  return t > nowUtc.getTime() ? new Date(t).toISOString() : null;
}
