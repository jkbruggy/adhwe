// Central registry of module archetypes. The `description` and `configSchema`
// fields are written so an LLM can match a free-text user request to the right
// type and produce a valid config. Used by the AI builder (server) and the
// renderers/clone flow (client) — keep this framework-agnostic.

export interface ModuleTypeDef {
  key: string;
  label: string;
  // Plain-English "when to use this", phrased for LLM matching.
  description: string;
  // Description of the JSON config object for this type.
  configSchema: string;
  // Whether this type stores checklist items (module_items) vs entries.
  usesItems: boolean;
}

export const MODULE_TYPES: ModuleTypeDef[] = [
  {
    key: "checklist",
    label: "Checklist",
    description:
      "A recurring set of distinct tasks to check off, resetting each day. Use for routines or multi-step lists like a morning routine, a cleaning list, or a packing list.",
    configSchema: "No config. { }",
    usesItems: true,
  },
  {
    key: "binary",
    label: "Yes / No Habit",
    description:
      "A single daily yes/no habit with a streak. Use for one simple thing done-or-not each day: took meds, made the bed, went outside, no soda.",
    configSchema: "No config. { }",
    usesItems: false,
  },
  {
    key: "counter",
    label: "Counter",
    description:
      "Tally something that increments through the day, with an optional daily target. Use for counts: glasses of water, cigarettes, steps outside, pushups.",
    configSchema:
      "{ target?: number (daily goal count), unit?: string (e.g. 'glasses') }",
    usesItems: false,
  },
  {
    key: "numeric",
    label: "Numeric Log",
    description:
      "Log a measured number over time and see a trend chart. Use for measurements that vary: weight, blood pressure, hours slept, money spent.",
    configSchema: "{ unit?: string (e.g. 'lbs'), goal?: number (target value) }",
    usesItems: false,
  },
  {
    key: "rating",
    label: "Rating",
    description:
      "Log a bounded subjective score with a trend. Use for how something felt on a scale: mood, energy, anxiety, pain, focus (e.g. 1–10).",
    configSchema:
      "{ min: number, max: number, lowLabel?: string, highLabel?: string }",
    usesItems: false,
  },
  {
    key: "timer",
    label: "Timer",
    description:
      "A start/stop stopwatch that logs a duration, with optional target minutes and count-up or count-down direction. Use for time spent on something: meditation, focused work, reading, exercise.",
    configSchema:
      "{ targetMinutes?: number (daily goal in minutes), direction?: 'up' | 'down' (default 'up'; 'down' counts down from targetMinutes and needs targetMinutes) }",
    usesItems: false,
  },
  {
    key: "window",
    label: "Time Window",
    description:
      "A daily open/close time range where logging outside the window is flagged. Use for time-bounded behaviors: intermittent-fasting eating window, screen curfew, only-coffee-before-noon.",
    configSchema:
      "{ openTime: 'HH:MM', closeTime: 'HH:MM', warnOutside: boolean }",
    usesItems: false,
  },
  {
    key: "journal",
    label: "Journal",
    description:
      "Freeform timestamped text entries. Use for reflective or open-ended writing: daily journal, gratitude notes, symptom diary.",
    configSchema: "{ prompt?: string (a prompt shown above the input) }",
    usesItems: false,
  },
  {
    key: "weighttracker",
    label: "Weight Tracker",
    description:
      "A rich weight-tracking experience with a goal weight, deadline, projected finish, and an actual-vs-goal-path chart. Use this for ANY weight-tracking request — 'track my weight', 'weight tracker', 'log my weight', 'lose 10 lbs by June' — instead of the generic numeric type.",
    configSchema:
      "{ start_weight?: number, start_date?: 'YYYY-MM-DD', goal_weight?: number, deadline?: 'YYYY-MM-DD' } (all optional; the user sets the goal in-app)",
    usesItems: false,
  },
  {
    key: "multitracker",
    label: "Multi-Tracker",
    description:
      "Accumulate a numeric quantity (hours, dollars, counts) broken down across multiple named categories/projects/clients over time, with both per-category and overall totals. Use for 'track hours per project', 'track spending by category', 'log calls per client', 'time per subject'. Prefer this over counter/numeric whenever the request names multiple categories to break the total down by.",
    configSchema:
      "{ unit: string (e.g. 'hours', 'dollars'), allowNewCategories?: boolean (default true) }",
    usesItems: false,
  },
  {
    key: "event",
    label: "Event Log",
    description:
      "Log timestamped occurrences of a thing with an optional note. Use for 'when did X happen' tracking: headaches, baby feeds, panic moments, snacks.",
    configSchema: "{ label?: string (what an occurrence is called) }",
    usesItems: false,
  },
];

export const MODULE_TYPE_KEYS = MODULE_TYPES.map((t) => t.key);

export function getModuleType(key: string): ModuleTypeDef | undefined {
  return MODULE_TYPES.find((t) => t.key === key);
}

export function isValidModuleType(key: string): boolean {
  return MODULE_TYPES.some((t) => t.key === key);
}
