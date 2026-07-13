"use client";

import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

export interface WindowPoint {
  day: string; // MM-DD
  y: number; // minutes of day (NY)
  inWindow: boolean;
}

function hm(v: number): string {
  const h = Math.floor(v / 60);
  const m = Math.round(v % 60);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function WindowChart({
  points,
  openMin,
  closeMin,
  xLabel,
  yLabel,
  yMin,
  yMax,
}: {
  points: WindowPoint[];
  openMin: number | null;
  closeMin: number | null;
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
}) {
  if (points.length === 0) return null;
  const inPts = points.filter((p) => p.inWindow);
  const outPts = points.filter((p) => !p.inWindow);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
        When entries happen
      </h2>
      <ResponsiveContainer width="100%" height={200}>
        <ScatterChart margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
          <XAxis
            dataKey="day"
            type="category"
            tick={{ fontSize: 10 }}
            allowDuplicatedCategory={false}
            label={
              xLabel
                ? { value: xLabel, position: "insideBottom", offset: -2, fontSize: 10 }
                : undefined
            }
          />
          <YAxis
            dataKey="y"
            type="number"
            domain={[yMin ?? 0, yMax ?? 1440]}
            ticks={[0, 360, 720, 1080, 1440]}
            tickFormatter={(v: number) => hm(v)}
            tick={{ fontSize: 9 }}
            width={52}
            label={
              yLabel
                ? { value: yLabel, angle: -90, position: "insideLeft", fontSize: 10 }
                : undefined
            }
          />
          <ZAxis range={[60, 60]} />
          <Tooltip
            formatter={(v) => hm(Number(v))}
            labelFormatter={() => ""}
            cursor={{ strokeDasharray: "3 3" }}
          />
          {openMin !== null && (
            <ReferenceLine y={openMin} stroke="var(--accent)" strokeDasharray="4 3" />
          )}
          {closeMin !== null && (
            <ReferenceLine y={closeMin} stroke="var(--accent)" strokeDasharray="4 3" />
          )}
          <Scatter name="In window" data={inPts} fill="var(--accent)" />
          <Scatter name="Outside" data={outPts} fill="#ef4444" />
        </ScatterChart>
      </ResponsiveContainer>
      <div className="flex justify-center gap-4 text-xs text-zinc-500 mt-1">
        <span className="flex items-center gap-1">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
          in window
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
          outside
        </span>
      </div>
    </div>
  );
}
