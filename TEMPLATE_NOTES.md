# ADHWe — Architecture & Conventions

Read this first before making changes. It captures the "why," not just the "what" — the code is the source of truth for current state, but this explains the intent behind it. See `README.md` for setup instructions.

## What this is

ADHWe is an ADHD-focused daily planning PWA. The core idea: ADHD brains don't run on fixed daily schedules — rigid reminders get ignored. So instead of "remind me at 8:00 AM every day," the whole system is built around **randomized reminder windows**: you set a time window (e.g. 8:00–9:00 AM), and a reminder fires at an unpredictable moment inside it. This keeps the brain from tuning out a predictable alarm.

## Stack

- Next.js (App Router) + Tailwind CSS
- Supabase (Postgres) — all app data
- Vercel — hosting, auto-deploy on push to the default branch
- Web push notifications (VAPID keys) + a service worker, for real push to an installed PWA
- Anthropic API (server-side `ANTHROPIC_API_KEY`, NOT prefixed with `NEXT_PUBLIC_` — that would leak it to the browser) — powers the AI module builder and milestone reward messages
- An external cron pinger (e.g. cron-job.org) hits `/api/cron/send-reminders` every ~5 minutes — this is what actually fires scheduled pushes, since Vercel's free tier cron only allows once/day

## The five ADHD challenges this app is designed around

1. **Time Blindness** → external clock via escalating pre-event warnings + visual time-drain progress bars
2. **Task Initiation Paralysis** → shrink the first step to something absurdly tiny + a dopamine-primer push right before the task
3. **Working Memory Failures** → the app as external brain — 1-tap capture, context-aware (not random) reminders
4. **Emotional Dysregulation** → pattern-learning to send pre-emptive calm prompts in the "yellow zone"
5. **Hyperfocus Hijacking** → session contracts, full-screen audio takeovers, gamified pull toward priorities

Every design decision should be evaluated against: does this help with one of these five?

## Core architecture: the module type system

The big architectural decision: **the AI builds configuration, not code.** Users describe a module in plain English (or voice-to-text via the mobile keyboard mic), the model classifies it into one of the known archetypes and generates a config, and a generic renderer displays it. No AI-generated code ever runs live — that's a deliberate safety/reliability boundary, not a limitation to "fix" later.

**Module archetypes (in `lib/moduleTypes.ts`):**
- `checklist` — recurring task list, resets daily (the original type)
- `binary` — single daily yes/no habit with streak
- `counter` — tally with optional daily target + goal threshold line on chart
- `numeric` — log a number over time, trend chart
- `rating` — bounded subjective score (mood, energy) with trend
- `timer` — start/pause/resume/stop; count-up or count-down to a target; sessions logged individually
- `window` — daily open/close time range (e.g. eating window), flags entries outside the window, time-of-day scatter chart
- `journal` — freeform timestamped text entries
- `event` — timestamped occurrences + optional note (e.g. headache log)
- `multitracker` — multi-category accumulator (e.g. hours per project, with per-category + grand totals) — for anything needing several named running totals at once
- `weighttracker` — a rich, purpose-built weight tracker (goal weight, deadline, projection, actual-vs-goal-path chart) — always use this type for weight-tracking requests, never generic `numeric`

**Key tables:** `modules` (name, type, config jsonb, position), `module_items` (checklist items), `module_entries` (generic logged values: value_num, value_text, entry_date, meta), `multitracker_entries` (category + amount), `module_schedules` (per-module reminder window + recurrence pattern), `module_completions` (streak/milestone tracking, caches the day's generated milestone message so it's not regenerated on every toggle), `push_subscriptions`, `quick_tasks` (one-time tasks, deleted on completion — no history kept), plus `split_tasks` / `split_task_steps`. The full schema is in `db/schema.sql` and `db/split_tasks.sql` (run both — see the README).

**Universal features every module type shares:** an inline Edit panel (name, type-specific config, chart show/hide + axis labels + Y min/max), a trend chart, a current-streak badge (🔥 N day streak), a glow animation when a module's window has passed with incomplete tasks, and a `<ScheduleClock />` component for setting the reminder window + recurrence pattern.

**Recurrence system:** every module always recurs (no on/off toggle) — the only question is which days. Three modes: Weekly (S M T W T F S multi-select), Monthly (day-of-month number), Custom (every N days from an anchor date). Logic lives in `/api/cron/send-reminders`'s `shouldFireToday` check, which runs BEFORE the window/random-fire-time logic.

## Navigation structure

- `/` — the Today/timeline screen (the front door): a 24-hour agenda sorted by next fire time, soonest first, with one-time quick tasks and multi-step tasks merged in and tagged. Sticky "Manage Me" button at the bottom.
- `/modules` — "Manage Me": full-width stacked list of all modules, each deletable. Sticky "Add New Module", "Add Task with Multiple Steps", and "Add One-Time Task" buttons at the bottom.
- `/add-module` — gateway: Clone an existing module / Build it myself / Ask the AI to build it
- `/settings` — dark mode toggle, push notification enable/test
- Back buttons from inside a module go to `/modules`, not `/`.

## Visual design system

- Fonts: Space Grotesk (headings, 500/700) + system font stack (body/UI). Full type scale, hierarchy rules, 56px / 14px-radius solid-accent buttons everywhere, no outlined/ghost buttons for primary actions.
- Colors: 30 named palettes (4 colors each: accent, accentComplement, contrast, contrastComplement), seeded-shuffle rotation so all 30 cycle before any repeat, stable per calendar day, computed with zero database storage. Preview any date with `?pd=YYYY-MM-DD` in the URL.
- Light/dark mode toggle in Settings; both themes must stay legible against all 30 palettes.
- All boolean toggles app-wide use a shared `<Toggle />` component: green = on, red = off, with visible "On"/"Off" text.
- Interactive-element rule: primary action buttons are solid accent with white text; every other interactive element (secondary buttons, inputs, selects) uses an opaque white card surface with a visible border and readable text, so nothing disappears into the slightly-tinted page background. The `<Toggle />` is the one exception (it stays green/red).
- App icon is provided in all iOS sizes. NOTE: iOS aggressively caches home-screen icons — after any icon change, the PWA must be fully deleted and re-added via Safari's "Add to Home Screen," not just reloaded.

## Conventions

- SQL migrations are run manually against Supabase BEFORE the corresponding code build, never auto-run. Provide exact `CREATE TABLE` / `ALTER TABLE` SQL with `IF NOT EXISTS` guards.
- Never assume a database table/column exists — confirm it first.
- API keys are secrets — keep them in `.env.local` (gitignored); if one is ever exposed, rotate it.
- All deadline / fire-time math goes through the America/New_York timezone helpers in `lib/dates.ts` (and `lib/splitSchedule.ts` for multi-step tasks). Change the timezone there if you localize.

## Onboarding a new contributor (or AI session)

Read this file, then look at the actual code and your Supabase schema, and you'll have full context. Confirm your understanding of current state against the real files before making changes, since this document may drift out of date as the app evolves.
