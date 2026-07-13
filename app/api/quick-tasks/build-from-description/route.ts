export const runtime = "nodejs";

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getSupabase } from "@/lib/push";

interface BuildResult {
  title: string;
  due_at: string;
}

// Reused code-fence-stripping sanitizer.
function parseModelJson(raw: string): BuildResult {
  const text = raw.trim();
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try {
      return JSON.parse(text.slice(first, last + 1));
    } catch {
      // fall through
    }
  }
  const stripped = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(stripped);
}

export async function POST(request: Request) {
  const { description } = await request.json();
  if (!description || typeof description !== "string") {
    return NextResponse.json({ error: "Missing description" }, { status: 400 });
  }

  // Give the model the current moment in NY so it can resolve relative times.
  const now = new Date();
  const nyHuman = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    dateStyle: "full",
    timeStyle: "long",
  }).format(now);

  const systemPrompt = `You convert a natural-language reminder into a scheduled one-time task.
The user is in the America/New_York timezone. The current time there is: ${nyHuman}.
The current UTC time is: ${now.toISOString()}.

Resolve relative times ("6pm today", "in 20 minutes", "tomorrow morning", "next Monday at 9") against the current New York time.

Respond with ONLY the raw JSON object — no markdown, no code fences, no preamble. Exactly this shape:
{
  "title": "short task title (a few words)",
  "due_at": "ISO 8601 timestamp WITH the correct UTC offset for America/New_York, e.g. 2026-07-08T18:00:00-04:00"
}
The due_at MUST include a numeric UTC offset so it is unambiguous.`;

  let parsed: BuildResult;
  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 200,
      system: systemPrompt,
      messages: [{ role: "user", content: description }],
    });
    const block = response.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") throw new Error("No text in response");
    parsed = parseModelJson(block.text);
    if (!parsed.title || !parsed.due_at || isNaN(new Date(parsed.due_at).getTime())) {
      throw new Error("Invalid title or due_at");
    }
  } catch {
    return NextResponse.json(
      {
        error:
          "Couldn't understand that reminder — try phrasing the time more clearly (e.g. \"at 6pm today\").",
      },
      { status: 502 }
    );
  }

  const supabase = getSupabase();
  const dueIso = new Date(parsed.due_at).toISOString();
  const { data, error } = await supabase
    .from("quick_tasks")
    .insert({
      title: parsed.title,
      message: `Reminder: ${parsed.title}`,
      due_at: dueIso,
      completed: false,
      notified: false,
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message || "Insert failed" }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    id: data.id,
    title: data.title,
    due_at: data.due_at,
  });
}
