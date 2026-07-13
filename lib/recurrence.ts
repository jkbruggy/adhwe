// Shared recurrence model + "does this fire today" logic, used by the module
// edit panel, the quick-task "make recurring" flow, and the cron route.

export type RecurrenceType = "weekly" | "monthly" | "custom";

export interface Recurrence {
  type: RecurrenceType;
  days: number[]; // 0=Sun..6=Sat (weekly)
  dayOfMonth: number | null; // 1..31 (monthly)
  intervalDays: number | null; // every N days (custom)
  anchorDate: string | null; // YYYY-MM-DD (custom)
}

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const DEFAULT_RECURRENCE: Recurrence = {
  type: "weekly",
  days: ALL_DAYS,
  dayOfMonth: null,
  intervalDays: null,
  anchorDate: null,
};

// Raw module_schedules recurrence columns.
interface ScheduleRecurrenceRow {
  recurrence_type?: string | null;
  recurrence_days?: number[] | null;
  recurrence_day_of_month?: number | null;
  recurrence_interval_days?: number | null;
  recurrence_anchor_date?: string | null;
}

export function recurrenceFromRow(row: ScheduleRecurrenceRow | null | undefined): Recurrence {
  if (!row) return DEFAULT_RECURRENCE;
  const type = (row.recurrence_type as RecurrenceType) || "weekly";
  return {
    type: type === "monthly" || type === "custom" ? type : "weekly",
    days: Array.isArray(row.recurrence_days) ? row.recurrence_days : ALL_DAYS,
    dayOfMonth: typeof row.recurrence_day_of_month === "number" ? row.recurrence_day_of_month : null,
    intervalDays:
      typeof row.recurrence_interval_days === "number" ? row.recurrence_interval_days : null,
    anchorDate: row.recurrence_anchor_date ?? null,
  };
}

// Columns to persist for a Recurrence value.
export function recurrenceToRow(r: Recurrence): ScheduleRecurrenceRow {
  return {
    recurrence_type: r.type,
    recurrence_days: r.type === "weekly" ? r.days : ALL_DAYS,
    recurrence_day_of_month: r.type === "monthly" ? r.dayOfMonth : null,
    recurrence_interval_days: r.type === "custom" ? r.intervalDays : null,
    recurrence_anchor_date: r.type === "custom" ? r.anchorDate : null,
  };
}

// today is a NY date string (YYYY-MM-DD). Uses UTC math on the date-only parts,
// which is safe because `today` is already the NY calendar date.
export function shouldFireToday(row: ScheduleRecurrenceRow, today: string): boolean {
  const [y, m, d] = today.split("-").map(Number);
  const type = row.recurrence_type || "weekly";

  if (type === "weekly") {
    const days = Array.isArray(row.recurrence_days) ? row.recurrence_days : ALL_DAYS;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return days.includes(dow);
  }

  if (type === "monthly") {
    const dom = row.recurrence_day_of_month;
    if (!dom) return false;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate(); // last day of month m
    return d === Math.min(dom, lastDay);
  }

  if (type === "custom") {
    const interval = row.recurrence_interval_days;
    const anchor = row.recurrence_anchor_date;
    if (!interval || interval <= 0 || !anchor) return false;
    const a = new Date(anchor + "T00:00:00Z").getTime();
    const t = new Date(today + "T00:00:00Z").getTime();
    const diffDays = Math.round((t - a) / 86_400_000);
    return diffDays >= 0 && diffDays % interval === 0;
  }

  return true;
}
