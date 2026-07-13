// Per-module chart settings, stored in modules.config.chart.
export interface ChartConfig {
  show: boolean;
  xLabel: string;
  yLabel: string;
  yMin: number | null;
  yMax: number | null;
}

// Types that render a chart by default. journal/event default OFF (a chart is
// not obviously meaningful) but can be turned on via the edit panel.
const DEFAULT_SHOW = new Set([
  "counter",
  "numeric",
  "rating",
  "timer",
  "window",
  "weighttracker",
  "binary",
  "multitracker",
]);

type Config = Record<string, unknown> | null | undefined;

export function defaultXLabel(type: string): string {
  return type === "timer" ? "Session" : "Day";
}

export function defaultYLabel(type: string, config: Config): string {
  const unit = typeof config?.unit === "string" ? (config.unit as string) : undefined;
  switch (type) {
    case "counter":
      return unit || "Count";
    case "numeric":
      return unit || "Value";
    case "rating":
      return "Rating";
    case "timer":
      return "Minutes";
    case "window":
      return "Time of day";
    case "weighttracker":
      return unit || "Weight";
    case "multitracker":
      return unit || "Total";
    case "binary":
      return "Done";
    case "journal":
    case "event":
      return "Entries";
    default:
      return "Value";
  }
}

export function readChartConfig(config: Config, type: string): ChartConfig {
  const raw =
    config && typeof config === "object" && config.chart && typeof config.chart === "object"
      ? (config.chart as Record<string, unknown>)
      : {};
  return {
    show: typeof raw.show === "boolean" ? raw.show : DEFAULT_SHOW.has(type),
    xLabel:
      typeof raw.xLabel === "string" && raw.xLabel ? raw.xLabel : defaultXLabel(type),
    yLabel:
      typeof raw.yLabel === "string" && raw.yLabel
        ? raw.yLabel
        : defaultYLabel(type, config),
    yMin: typeof raw.yMin === "number" ? raw.yMin : null,
    yMax: typeof raw.yMax === "number" ? raw.yMax : null,
  };
}
