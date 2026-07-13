"use client";

import { useState } from "react";
import { readChartConfig } from "@/lib/chart";
import RecurrenceEditor from "@/components/RecurrenceEditor";
import Toggle from "@/components/Toggle";
import { DEFAULT_RECURRENCE, type Recurrence } from "@/lib/recurrence";

type Config = Record<string, unknown>;

const inputCls =
  "rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-base text-zinc-900 dark:text-zinc-100";
const labelCls = "flex flex-col gap-1 text-xs text-zinc-500";

function numOr(c: Config, k: string): string {
  const v = c[k];
  return typeof v === "number" ? String(v) : "";
}
function strOr(c: Config, k: string): string {
  const v = c[k];
  return typeof v === "string" ? v : "";
}

export default function ModuleEditPanel({
  type,
  name,
  config,
  recurrence,
  onSave,
  onClose,
}: {
  type: string;
  name: string;
  config: Config | null;
  recurrence: Recurrence;
  onSave: (name: string, config: Config, recurrence: Recurrence) => Promise<void> | void;
  onClose: () => void;
}) {
  const c = config ?? {};
  const [nameVal, setNameVal] = useState(name);
  const [rec, setRec] = useState<Recurrence>(recurrence ?? DEFAULT_RECURRENCE);
  // generic field state bag
  const [fields, setFields] = useState<Record<string, string | boolean>>({
    target: numOr(c, "target"),
    unit: strOr(c, "unit"),
    goal: numOr(c, "goal"),
    min: numOr(c, "min"),
    max: numOr(c, "max"),
    lowLabel: strOr(c, "lowLabel"),
    highLabel: strOr(c, "highLabel"),
    targetMinutes: numOr(c, "targetMinutes"),
    direction: strOr(c, "direction") || "up",
    openTime: strOr(c, "openTime") || "12:00",
    closeTime: strOr(c, "closeTime") || "20:00",
    warnOutside: c.warnOutside === true,
    prompt: strOr(c, "prompt"),
    label: strOr(c, "label"),
    mtUnit: strOr(c, "unit"),
    allowNewCategories: c.allowNewCategories !== false,
  });
  const [saving, setSaving] = useState(false);

  const initChart = readChartConfig(config, type);
  const [chartShow, setChartShow] = useState(initChart.show);
  const [chartX, setChartX] = useState(initChart.xLabel);
  const [chartY, setChartY] = useState(initChart.yLabel);
  const [chartYMin, setChartYMin] = useState(
    initChart.yMin === null ? "" : String(initChart.yMin)
  );
  const [chartYMax, setChartYMax] = useState(
    initChart.yMax === null ? "" : String(initChart.yMax)
  );

  const set = (k: string, v: string | boolean) =>
    setFields((f) => ({ ...f, [k]: v }));

  function buildConfig(): Config {
    // Start from existing config so keys not managed here (e.g. the weight
    // tracker's goal) are preserved.
    const out: Config = { ...c };
    const n = (k: string) => {
      const v = parseFloat(fields[k] as string);
      if (!isNaN(v)) out[k] = v;
      else delete out[k];
    };
    const s = (k: string) => {
      const v = (fields[k] as string).trim();
      if (v) out[k] = v;
      else delete out[k];
    };
    switch (type) {
      case "counter":
        n("target");
        s("unit");
        break;
      case "numeric":
        s("unit");
        n("goal");
        break;
      case "rating":
        n("min");
        n("max");
        s("lowLabel");
        s("highLabel");
        break;
      case "timer":
        n("targetMinutes");
        out.direction = fields.direction === "down" ? "down" : "up";
        break;
      case "window":
        out.openTime = fields.openTime as string;
        out.closeTime = fields.closeTime as string;
        out.warnOutside = fields.warnOutside === true;
        break;
      case "journal":
        s("prompt");
        break;
      case "event":
        s("label");
        break;
      case "multitracker": {
        const u = (fields.mtUnit as string).trim();
        if (u) out.unit = u;
        else delete out.unit;
        out.allowNewCategories = fields.allowNewCategories === true;
        break;
      }
      default:
        break;
    }
    const yMinN = parseFloat(chartYMin);
    const yMaxN = parseFloat(chartYMax);
    out.chart = {
      show: chartShow,
      xLabel: chartX.trim(),
      yLabel: chartY.trim(),
      yMin: isNaN(yMinN) ? null : yMinN,
      yMax: isNaN(yMaxN) ? null : yMaxN,
    };
    return out;
  }

  async function save() {
    const trimmed = nameVal.trim();
    if (!trimmed) return;
    setSaving(true);
    await onSave(trimmed, buildConfig(), rec);
    setSaving(false);
    onClose();
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
        Edit module
      </h2>

      <label className={labelCls}>
        Name
        <input value={nameVal} onChange={(e) => setNameVal(e.target.value)} className={inputCls} />
      </label>

      {type === "counter" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Daily target
            <input type="number" value={fields.target as string} onChange={(e) => set("target", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Unit
            <input value={fields.unit as string} onChange={(e) => set("unit", e.target.value)} className={inputCls} />
          </label>
        </div>
      )}

      {type === "numeric" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Unit
            <input value={fields.unit as string} onChange={(e) => set("unit", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Goal
            <input type="number" value={fields.goal as string} onChange={(e) => set("goal", e.target.value)} className={inputCls} />
          </label>
        </div>
      )}

      {type === "rating" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Min
            <input type="number" value={fields.min as string} onChange={(e) => set("min", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Max
            <input type="number" value={fields.max as string} onChange={(e) => set("max", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Low label
            <input value={fields.lowLabel as string} onChange={(e) => set("lowLabel", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            High label
            <input value={fields.highLabel as string} onChange={(e) => set("highLabel", e.target.value)} className={inputCls} />
          </label>
        </div>
      )}

      {type === "timer" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Target minutes
            <input type="number" value={fields.targetMinutes as string} onChange={(e) => set("targetMinutes", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Direction
            <select value={fields.direction as string} onChange={(e) => set("direction", e.target.value)} className={inputCls}>
              <option value="up">Count up</option>
              <option value="down">Count down</option>
            </select>
          </label>
        </div>
      )}

      {type === "window" && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Open time
            <input type="time" value={fields.openTime as string} onChange={(e) => set("openTime", e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            Close time
            <input type="time" value={fields.closeTime as string} onChange={(e) => set("closeTime", e.target.value)} className={inputCls} />
          </label>
          <div className="flex items-center justify-between text-sm col-span-2">
            Warn when logging outside the window
            <Toggle checked={fields.warnOutside === true} onChange={(v) => set("warnOutside", v)} />
          </div>
        </div>
      )}

      {type === "journal" && (
        <label className={labelCls}>
          Prompt
          <input value={fields.prompt as string} onChange={(e) => set("prompt", e.target.value)} className={inputCls} />
        </label>
      )}

      {type === "event" && (
        <label className={labelCls}>
          Occurrence label
          <input value={fields.label as string} onChange={(e) => set("label", e.target.value)} className={inputCls} />
        </label>
      )}

      {type === "multitracker" && (
        <div className="flex flex-col gap-3">
          <label className={labelCls}>
            Unit
            <input
              placeholder="e.g. hours"
              value={fields.mtUnit as string}
              onChange={(e) => set("mtUnit", e.target.value)}
              className={inputCls}
            />
          </label>
          <div className="flex items-center justify-between text-sm">
            Allow adding new categories
            <Toggle
              checked={fields.allowNewCategories === true}
              onChange={(v) => set("allowNewCategories", v)}
            />
          </div>
        </div>
      )}

      {/* Recurrence */}
      <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
        <RecurrenceEditor value={rec} onChange={setRec} />
      </div>

      {/* Chart controls */}
      {type !== "checklist" && (
        <div className="flex flex-col gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <div className="flex items-center justify-between text-sm">
            Show trend chart
            <Toggle checked={chartShow} onChange={setChartShow} />
          </div>
          {chartShow && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelCls}>
                  X axis label
                  <input value={chartX} onChange={(e) => setChartX(e.target.value)} className={inputCls} />
                </label>
                <label className={labelCls}>
                  Y axis label
                  <input value={chartY} onChange={(e) => setChartY(e.target.value)} className={inputCls} />
                </label>
                <label className={labelCls}>
                  Y axis min
                  <input type="number" placeholder="auto" value={chartYMin} onChange={(e) => setChartYMin(e.target.value)} className={inputCls} />
                </label>
                <label className={labelCls}>
                  Y axis max
                  <input type="number" placeholder="auto" value={chartYMax} onChange={(e) => setChartYMax(e.target.value)} className={inputCls} />
                </label>
              </div>
              <p className="text-xs text-zinc-400">Leave min/max blank for auto-scaling.</p>
            </>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={saving}
          className="flex-1 rounded-lg bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          onClick={onClose}
          className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
