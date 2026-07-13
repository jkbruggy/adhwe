export const runtime = "nodejs";

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const SYSTEM_PROMPT = `You write a single celebratory line for someone with ADHD who just hit a milestone in a daily-routine app.
Rules:
- ONE short sentence, plain text only. No preamble, no quotes, no emoji, no markdown.
- Warm, genuine, shame-free. Never condescending or over-the-top.
- Celebrate the specific accomplishment; if there's a streak, honor the consistency.`;

export async function POST(request: Request) {
  const { moduleName, milestoneType, streak } = await request.json();

  const context =
    milestoneType === "streak"
      ? `The user just completed "${moduleName}" and is now on a ${streak}-day streak of finishing it.`
      : `The user just completed every task in "${moduleName}" for today.`;

  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 150,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: context }],
    });
    const block = response.content.find((b) => b.type === "text");
    const text = block && block.type === "text" ? block.text.trim() : "";
    if (!text) throw new Error("Empty response");
    return NextResponse.json({ message: text });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
