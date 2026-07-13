export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { sendToAll } from "@/lib/push";

export async function POST() {
  const result = await sendToAll();
  return NextResponse.json(result);
}
