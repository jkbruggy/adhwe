export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getSupabase, sendMessageToAll } from "@/lib/push";

export async function POST(request: Request) {
  const { module_key } = await request.json();
  if (!module_key) {
    return NextResponse.json({ error: "Missing module_key" }, { status: 400 });
  }

  const supabase = getSupabase();
  const { data } = await supabase
    .from("module_schedules")
    .select("message, target_url")
    .eq("module_key", module_key)
    .limit(1)
    .single();

  const body = data?.message || "Reminder from ADHWe";
  const url = data?.target_url || "/";
  const result = await sendMessageToAll(body, url);
  return NextResponse.json(result);
}
