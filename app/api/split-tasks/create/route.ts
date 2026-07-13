export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/push";
import {
  nyWallClockToUtc,
  computeStepSchedule,
  computeCloseoutFireAt,
} from "@/lib/splitSchedule";

// Create a one-time "split task": a task with a deadline and a set of steps,
// each scheduled to fire a reminder at a randomized time inside its own slice of
// the [now, deadline) window. Kept entirely separate from the modules system.
export async function POST(request: Request) {
  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const deadlineDate =
    typeof body.deadlineDate === "string" ? body.deadlineDate : "";
  const deadlineTime =
    typeof body.deadlineTime === "string" ? body.deadlineTime : "";
  const rawSteps = Array.isArray(body.steps) ? body.steps : [];
  const steps = rawSteps.map((s: unknown) => String(s).trim()).filter(Boolean);

  if (!name) {
    return NextResponse.json({ error: "Task needs a name." }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineDate) || !/^\d{2}:\d{2}$/.test(deadlineTime)) {
    return NextResponse.json({ error: "Invalid deadline." }, { status: 400 });
  }
  if (steps.length === 0) {
    return NextResponse.json({ error: "Add at least one step." }, { status: 400 });
  }

  const nowUtc = new Date();
  const deadlineUtc = nyWallClockToUtc(deadlineDate, deadlineTime);
  if (isNaN(deadlineUtc.getTime())) {
    return NextResponse.json({ error: "Invalid deadline." }, { status: 400 });
  }
  if (deadlineUtc.getTime() <= nowUtc.getTime()) {
    return NextResponse.json(
      { error: "Deadline must be in the future." },
      { status: 400 }
    );
  }

  const scheduled = computeStepSchedule(steps, nowUtc, deadlineUtc);
  const closeoutFireAt = computeCloseoutFireAt(deadlineUtc, nowUtc);

  const supabase = getSupabase();

  const { data: task, error: taskErr } = await supabase
    .from("split_tasks")
    .insert({
      name,
      deadline_at: deadlineUtc.toISOString(),
      closeout_fire_at: closeoutFireAt,
      closeout_notified: false,
      archived: false,
    })
    .select()
    .single();
  if (taskErr || !task) {
    return NextResponse.json(
      { error: taskErr?.message || "Failed to create task." },
      { status: 500 }
    );
  }

  const { error: stepsErr } = await supabase.from("split_task_steps").insert(
    scheduled.map((s, i) => ({
      split_task_id: task.id,
      position: i,
      text: s.text,
      scheduled_fire_at: s.fireAt,
      notified: false,
      completed: false,
    }))
  );
  if (stepsErr) {
    // Roll back the parent so we never leave a task with no steps.
    await supabase.from("split_tasks").delete().eq("id", task.id);
    return NextResponse.json({ error: stepsErr.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, id: task.id });
}
