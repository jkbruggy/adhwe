// Per-type "complete for today" + progress semantics, shared by the timeline,
// the /modules glow, and the module page milestone logic.

export interface EntryLite {
  value_num: number | null;
  value_text: string | null;
  meta: Record<string, unknown> | null;
}

export interface ItemLite {
  done: boolean;
  done_date: string | null;
}

export interface Progress {
  done: number;
  total: number;
  complete: boolean;
}

type Config = Record<string, unknown> | null | undefined;

function num(c: Config, key: string): number | undefined {
  const v = c?.[key];
  return typeof v === "number" ? v : undefined;
}

// `today` is the NY date string (YYYY-MM-DD). `todayItems` are the module's
// checklist items; `todayEntries` are module_entries already filtered to today.
export function computeProgress(
  type: string,
  config: Config,
  todayItems: ItemLite[],
  todayEntries: EntryLite[],
  today: string
): Progress {
  switch (type) {
    case "checklist": {
      const total = todayItems.length;
      const done = todayItems.filter((i) => i.done && i.done_date === today).length;
      return { done, total, complete: total > 0 && done === total };
    }
    case "binary": {
      const has = todayEntries.length > 0;
      return { done: has ? 1 : 0, total: 1, complete: has };
    }
    case "counter": {
      const count = todayEntries.reduce((s, e) => s + (e.value_num ?? 0), 0);
      const target = num(config, "target");
      if (target && target > 0) {
        return { done: Math.min(count, target), total: target, complete: count >= target };
      }
      return { done: count >= 1 ? 1 : 0, total: 1, complete: count >= 1 };
    }
    case "timer": {
      const totalSec = todayEntries.reduce((s, e) => s + (e.value_num ?? 0), 0);
      const targetMin = num(config, "targetMinutes");
      if (targetMin && targetMin > 0) {
        const targetSec = targetMin * 60;
        return {
          done: Math.min(totalSec, targetSec),
          total: targetSec,
          complete: totalSec >= targetSec,
        };
      }
      const sessions = todayEntries.length;
      return { done: sessions >= 1 ? 1 : 0, total: 1, complete: sessions >= 1 };
    }
    case "window": {
      const inWin = todayEntries.filter(
        (e) => e.meta && (e.meta as { inWindow?: boolean }).inWindow
      ).length;
      return { done: inWin >= 1 ? 1 : 0, total: 1, complete: inWin >= 1 };
    }
    case "numeric":
    case "rating":
    case "journal":
    case "event":
    case "weighttracker":
    case "multitracker": {
      const has = todayEntries.length > 0;
      return { done: has ? 1 : 0, total: 1, complete: has };
    }
    default:
      return { done: 0, total: 0, complete: false };
  }
}
