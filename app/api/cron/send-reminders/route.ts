export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { getSupabase, sendMessageToAll } from "@/lib/push";
import { shouldFireToday } from "@/lib/recurrence";

const TZ = "America/New_York";
const LATE_THRESHOLD_MS = 3 * 60 * 60 * 1000; // 3h

function toDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabase();
  const nowUtc = new Date();
  const nowNy = toZonedTime(nowUtc, TZ);
  const todayNy = toDateStr(nowNy);

  const { data: schedules } = await supabase
    .from("module_schedules")
    .select("*")
    .eq("enabled", true);

  let fired = 0;

  for (const sched of schedules ?? []) {
    if (sched.last_fired_date === todayNy) continue;
    // Recurrence gate — only proceed if this schedule fires today.
    if (!shouldFireToday(sched, todayNy)) continue;

    const [h, m] = (sched.window_start as string).split(":").map(Number);

    // Build UTC instants for today's window by interpreting HH:MM as NY wall-clock
    const windowStartUtc = fromZonedTime(
      new Date(nowNy.getFullYear(), nowNy.getMonth(), nowNy.getDate(), h, m, 0, 0),
      TZ
    );
    const windowEndUtc = new Date(windowStartUtc.getTime() + 60 * 60 * 1000);

    if (nowUtc < windowStartUtc || nowUtc >= windowEndUtc) continue;

    // Determine fire_at — recompute if null or outside today's window
    let fireAt: Date | null = sched.fire_at ? new Date(sched.fire_at) : null;
    if (
      !fireAt ||
      fireAt < windowStartUtc ||
      fireAt >= windowEndUtc
    ) {
      const randomMs = Math.random() * (windowEndUtc.getTime() - windowStartUtc.getTime());
      fireAt = new Date(windowStartUtc.getTime() + randomMs);
      await supabase
        .from("module_schedules")
        .update({ fire_at: fireAt.toISOString() })
        .eq("id", sched.id);
    }

    if (nowUtc >= fireAt) {
      await sendMessageToAll(sched.message || "Reminder from ADHWe", sched.target_url || "/");
      await supabase
        .from("module_schedules")
        .update({ last_fired_date: todayNy })
        .eq("id", sched.id);
      fired++;
    }
  }

  // ---- One-time quick tasks (additive; independent of the module loop) ----
  let quickFired = 0;
  const { data: quickTasks } = await supabase
    .from("quick_tasks")
    .select("*")
    .eq("completed", false)
    .eq("notified", false);

  for (const qt of quickTasks ?? []) {
    if (!qt.due_at) continue;
    const dueMs = new Date(qt.due_at).getTime();
    if (dueMs > nowUtc.getTime()) continue; // not due yet

    // If we're within the window, send. If it's stale (missed by >3h), mark
    // notified without a confusing late push, but leave it visible/incomplete.
    if (nowUtc.getTime() - dueMs <= LATE_THRESHOLD_MS) {
      await sendMessageToAll(qt.message || qt.title || "Reminder from ADHWe", "/");
      quickFired++;
    }
    await supabase.from("quick_tasks").update({ notified: true }).eq("id", qt.id);
  }

  // ---- Split tasks (one-time multi-step tasks; independent of everything above) ----
  let splitStepsFired = 0;
  let splitCloseoutsFired = 0;

  // Active tasks only: not archived and deadline still in the future's grace
  // window. We fetch a bit past the deadline so a due closeout can still fire.
  const { data: splitTasks } = await supabase
    .from("split_tasks")
    .select("*")
    .eq("archived", false);

  for (const st of splitTasks ?? []) {
    // Fire any due, un-notified, incomplete steps for this task.
    const { data: dueSteps } = await supabase
      .from("split_task_steps")
      .select("*")
      .eq("split_task_id", st.id)
      .eq("notified", false)
      .eq("completed", false);

    for (const step of dueSteps ?? []) {
      if (!step.scheduled_fire_at) continue;
      const fireMs = new Date(step.scheduled_fire_at).getTime();
      if (fireMs > nowUtc.getTime()) continue; // not due yet
      if (nowUtc.getTime() - fireMs <= LATE_THRESHOLD_MS) {
        await sendMessageToAll(step.text || `Step for ${st.name}`, `/split-task/${st.id}`);
        splitStepsFired++;
      }
      await supabase.from("split_task_steps").update({ notified: true }).eq("id", step.id);
    }

    // Closeout push 5 min before the deadline, once.
    if (st.closeout_fire_at && !st.closeout_notified) {
      const coMs = new Date(st.closeout_fire_at).getTime();
      if (coMs <= nowUtc.getTime()) {
        if (nowUtc.getTime() - coMs <= LATE_THRESHOLD_MS) {
          await sendMessageToAll(
            `Deadline for "${st.name}" is almost here — all steps done?`,
            `/split-task/${st.id}`
          );
          splitCloseoutsFired++;
        }
        await supabase
          .from("split_tasks")
          .update({ closeout_notified: true })
          .eq("id", st.id);
      }
    }
  }

  return NextResponse.json({
    processed: schedules?.length ?? 0,
    fired,
    quickFired,
    splitStepsFired,
    splitCloseoutsFired,
  });
}
