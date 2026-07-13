export const runtime = "nodejs";

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

interface ParseResult {
  steps: string[];
}

// Same code-fence-tolerant JSON extraction the module builder uses.
function parseModelJson(raw: string): ParseResult {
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

const SYSTEM_PROMPT = `You turn a natural-language description of how someone will do a task into a discrete, ordered list of concrete steps.

Rules:
- If the user says to repeat something N times ("write one page three times"), expand it into N separate steps ("Write one page", "Write one page", "Write one page").
- If the user lists distinct actions ("clear search terms, check budget pacing, review data"), make each its own step.
- Keep each step a short, actionable instruction (a few words), phrased as an imperative the way it would read in a reminder notification.
- Preserve the order given.
- Do not invent steps that weren't described. Do not merge distinct steps.

Respond with ONLY the raw JSON object — no markdown, no code fences, no preamble. Exactly this shape:
{
  "steps": ["First step", "Second step"]
}`;

export async function POST(request: Request) {
  const { description } = await request.json();
  if (!description || typeof description !== "string") {
    return NextResponse.json({ error: "Missing description" }, { status: 400 });
  }

  let parsed: ParseResult;
  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: description }],
    });
    const block = response.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") throw new Error("No text in response");
    parsed = parseModelJson(block.text);
  } catch {
    return NextResponse.json(
      { error: "Couldn't parse those steps — try describing them a bit differently." },
      { status: 502 }
    );
  }

  const steps = Array.isArray(parsed.steps)
    ? parsed.steps.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (steps.length === 0) {
    return NextResponse.json(
      { error: "No steps found in that description. Try listing them out." },
      { status: 502 }
    );
  }

  return NextResponse.json({ success: true, steps });
}
