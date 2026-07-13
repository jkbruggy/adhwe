export const runtime = "nodejs";

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getSupabase } from "@/lib/push";
import { MODULE_TYPES, isValidModuleType } from "@/lib/moduleTypes";

const TYPE_CATALOG = MODULE_TYPES.map(
  (t) => `- "${t.key}": ${t.description}\n  config: ${t.configSchema}`
).join("\n");

const SYSTEM_PROMPT = `You classify a user's description of something they want to track into ONE module type, and produce its config.

Available module types:
${TYPE_CATALOG}

Respond with ONLY the raw JSON object — no markdown, no code fences (do not wrap it in \`\`\`), no preamble, no explanation. Your entire response must be exactly this shape:
{
  "type": "<one of the type keys above>",
  "name": "Short Title Case Name (2-4 words)",
  "config": { ...only the fields for that type's config, or {} if none... },
  "items": ["Task 1", "Task 2"]
}

Rules:
- "items" is ONLY for type "checklist" (the concrete tasks). For every other type, use an empty array [].
- "config" must match the chosen type's config schema. Include a field only if the description implies it; otherwise omit it.
- Pick the single best-fitting type. If nothing fits, use "checklist".
- For ANY weight-tracking request ("track my weight", "weight tracker", "lose 10 lbs", "log my weight"), you MUST use type "weighttracker" — never "numeric".
- For "window" modules, ALWAYS include openTime and closeTime as 24-hour "HH:MM" strings. Convert natural language: "noon" -> "12:00", "8pm" -> "20:00", "midnight" -> "00:00", "6:30am" -> "06:30". Default warnOutside to true unless the user says not to warn.
- Ignore scheduling or reminder-time details in the description; those are handled separately.`;

interface BuildResult {
  type: string;
  name: string;
  config: Record<string, unknown>;
  items: string[];
}

// Parse a JSON object out of a model response that may be wrapped in markdown
// code fences or contain surrounding prose. Tries the {...} substring first,
// then falls back to stripping fence markers.
function parseModelJson(raw: string): BuildResult {
  const text = raw.trim();

  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try {
      return JSON.parse(text.slice(first, last + 1));
    } catch {
      // fall through to fence-stripping
    }
  }

  const stripped = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(stripped);
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_]/g, "")
    .replace(/\s+/g, "_");
}

export async function POST(request: Request) {
  const { description, window_start, enabled } = await request.json();
  if (!description || typeof description !== "string") {
    return NextResponse.json({ error: "Missing description" }, { status: 400 });
  }

  const client = new Anthropic();

  let parsed: BuildResult;
  try {
    const response = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: description }],
    });
    const block = response.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") throw new Error("No text in response");
    parsed = parseModelJson(block.text);
    if (!parsed.name) throw new Error("Response missing name");
  } catch {
    return NextResponse.json(
      {
        error:
          "Couldn't understand the module — try describing it a bit differently.",
      },
      { status: 502 }
    );
  }

  // Validate/normalize type; fall back to checklist.
  const type = isValidModuleType(parsed.type) ? parsed.type : "checklist";
  const config: Record<string, unknown> =
    parsed.config && typeof parsed.config === "object" ? parsed.config : {};
  const items = Array.isArray(parsed.items) ? parsed.items : [];

  // Window: guarantee parseable open/close times; default to noon–8pm.
  if (type === "window") {
    const validHM = (v: unknown): v is string =>
      typeof v === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v);
    if (!validHM(config.openTime)) config.openTime = "12:00";
    if (!validHM(config.closeTime)) config.closeTime = "20:00";
    if (typeof config.warnOutside !== "boolean") config.warnOutside = true;
  }

  const supabase = getSupabase();
  const baseKey = slugify(parsed.name);
  if (!baseKey) {
    return NextResponse.json({ error: "Generated name was empty" }, { status: 502 });
  }

  // Find a free module_key, appending a number on collision
  let moduleKey = baseKey;
  for (let i = 2; ; i++) {
    const { data } = await supabase
      .from("modules")
      .select("id")
      .eq("module_key", moduleKey)
      .limit(1);
    if (!data || data.length === 0) break;
    moduleKey = `${baseKey}_${i}`;
  }

  const { data: maxRows } = await supabase
    .from("modules")
    .select("position")
    .order("position", { ascending: false })
    .limit(1);
  const nextPos = maxRows && maxRows.length > 0 ? maxRows[0].position + 1 : 0;

  const { data: mod, error: modErr } = await supabase
    .from("modules")
    .insert({
      module_key: moduleKey,
      name: parsed.name,
      type,
      config,
      position: nextPos,
    })
    .select()
    .single();
  if (modErr || !mod) {
    return NextResponse.json({ error: modErr?.message || "Insert failed" }, { status: 500 });
  }

  if (type === "checklist" && items.length > 0) {
    await supabase.from("module_items").insert(
      items.map((title, i) => ({
        module_id: mod.id,
        title: String(title),
        done: false,
        position: i,
      }))
    );
  }

  await supabase.from("module_schedules").insert({
    module_key: moduleKey,
    label: parsed.name,
    message: `Time to do ${parsed.name}`,
    target_url: `/m/${moduleKey}`,
    enabled: Boolean(enabled),
    window_start: window_start || "08:00",
  });

  return NextResponse.json({ success: true, moduleKey, name: parsed.name, type });
}
