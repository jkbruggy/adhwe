# ADHWe — an ADHD-focused daily planning PWA (template)

ADHWe is a self-hostable daily-planning progressive web app built around one core idea: **ADHD brains tune out predictable alarms.** So instead of "remind me at 8:00 AM every day," you set a reminder *window* (e.g. 8:00–9:00 AM) and the app fires the reminder at a **randomized moment inside that window**, delivered as a real web-push notification. It also includes an AI-assisted "module builder" (describe a habit/tracker in plain English and the app configures the right tracker type), one-time tasks, and multi-step tasks with per-step reminders.

This is a **template**: clone it, point it at your own Supabase project and API keys, and run your own private instance. See [`TEMPLATE_NOTES.md`](./TEMPLATE_NOTES.md) for the architecture and conventions.

> 🧑‍💻 **Not a developer?** See **[SETUP_WITH_AI.md](./SETUP_WITH_AI.md)** to have an AI assistant walk you through setup.
>
> ⚕️ **Disclaimer:** ADHWe is a personal productivity tool — not medical advice, and provided with no warranty. Please read **[DISCLAIMER.md](./DISCLAIMER.md)**.

> ⚠️ **Two things you MUST do before this works — read the whole README:**
> 1. **Configure Supabase Row Level Security (RLS).** This template ships with **no RLS policies.** See [Security](#security--rls-required).
> 2. **Create the database schema** by running `db/schema.sql` and `db/split_tasks.sql` — see [Database schema](#3-database-schema).

## What is ADHWe?

ADHWe ("ADH-we") is a productivity tool the original author built for himself — designed around how his own ADHD brain works, instead of fixed schedules that are easy to tune out — and is now being opened up to the ADHD community and anyone else who wants to use it. You run your own private copy.

- **Randomized reminder windows** — set a window (say 8:00–9:00 AM) and the reminder fires at an unpredictable moment inside it, so it doesn't fade into background noise.
- **Plain-English "modules"** — describe a habit or tracker in your own words and the app configures the right kind (checklist, counter, timer, mood/energy rating, journal, weight tracker, and more).
- **One-time and multi-step tasks** — quick reminders, plus bigger tasks split into steps that each get their own nudge.
- **Real push notifications** — installable on your phone as a PWA with web-push reminders.

It's built for a single person (you) and runs on free service tiers. See [`TEMPLATE_NOTES.md`](./TEMPLATE_NOTES.md) for how it works under the hood.

## Support

If this helped you, buy me a cup of coffee or something — Venmo: [@Joseph-B-r-u](https://venmo.com/Joseph-B-r-u). No pressure. 🙂

## Tech stack

- **Next.js** (App Router) + **Tailwind CSS**
- **Supabase** (Postgres) — all app data
- **Web Push** (VAPID) + a service worker (`public/sw.js`)
- **Anthropic API** — powers the AI module builder and step parser (server-side only)
- **Vercel** — hosting + auto-deploy
- An **external cron pinger** (e.g. cron-job.org) to fire scheduled reminders

## Prerequisites

- **Node.js 20+** and **npm**
- A free **Supabase** account
- A free **Vercel** account (for deployment)
- An **Anthropic API key** (https://console.anthropic.com)
- A free cron service account (e.g. **cron-job.org**) for scheduled reminders
- A phone that supports installable PWAs + web push (iOS 16.4+ Safari "Add to Home Screen", or Android Chrome) to actually receive notifications

## Setup

### 1. Clone & install

```bash
git clone <your-fork-url> adhwe
cd adhwe
npm install
```

### 2. Create a Supabase project

1. Create a new project at https://supabase.com.
2. In **Project Settings → API**, copy the **Project URL** and the **anon/public** key — you'll need them for `.env.local`.

### 3. Database schema

Open the Supabase **SQL Editor** and run **both** bundled schema files (order matters — `schema.sql` first):

```
db/schema.sql        -- modules, entries, schedules, completions, tasks, push
db/split_tasks.sql   -- the multi-step "split task" tables
```

Both files are idempotent (`create table if not exists`), so re-running them is safe. Between them they create every table the app uses:

| File | Tables |
|---|---|
| `db/schema.sql` | `modules`, `module_items`, `module_entries`, `module_schedules`, `module_completions`, `multitracker_entries`, `quick_tasks`, `push_subscriptions` |
| `db/split_tasks.sql` | `split_tasks`, `split_task_steps` |

> ⚠️ These files create the tables but **do not enable Row Level Security** — see [Security](#security--rls-required). You must do that yourself.

### 4. Generate VAPID keys (for web push)

```bash
npx web-push generate-vapid-keys
```

This prints a **Public Key** and **Private Key** for the next step.

### 5. Environment variables

Copy the example and fill in real values:

```bash
cp .env.example .env.local
```

`.env.local` is gitignored — never commit it. The variables:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API (Project URL) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API (anon/public key) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | from `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | from `npx web-push generate-vapid-keys` (secret) |
| `VAPID_SUBJECT` | a `mailto:you@example.com` address or an https URL |
| `CRON_SECRET` | a random secret you choose (e.g. `openssl rand -hex 32`) |
| `ANTHROPIC_API_KEY` | https://console.anthropic.com (server-side, secret) |

Note: the `NEXT_PUBLIC_*` values are intentionally exposed to the browser — that's expected. See [Security](#security--rls-required).

### 6. Run it locally

```bash
npm run dev
```

Open http://localhost:3000. The AI builder and reminder-sending will work once the corresponding keys and tables are in place. (Web push must be tested on a device/browser that supports it, over HTTPS or localhost.)

### 7. Deploy to Vercel

1. Push your repo to GitHub.
2. Import the repo at https://vercel.com/new.
3. In the Vercel project, add **all** the environment variables from step 5 (Project → Settings → Environment Variables).
4. Deploy. Vercel auto-deploys on every push to your default branch.

### 8. Scheduled reminders (cron)

Reminders only fire when something pings the reminder endpoint frequently. Vercel's free cron runs only once/day, so use an external pinger:

1. Create a job at https://cron-job.org (or any cron service).
2. **URL:** `https://<your-app>.vercel.app/api/cron/send-reminders`
3. **Schedule:** every 5 minutes.
4. **Header:** `Authorization: Bearer <your CRON_SECRET>` (must match the `CRON_SECRET` env var, or the endpoint returns 401).

`vercel.json` also defines a once-daily Vercel cron as a fallback; the external pinger is what makes reminders feel timely.

## Security — RLS REQUIRED

**This template does not configure Supabase Row Level Security, and you must.**

The app talks to Supabase **directly from the browser using the anon key**. The anon key and project URL are shipped in the client bundle by design — that is normal for Supabase. **Your data is protected only by the Row Level Security (RLS) policies you write.** With RLS disabled (Supabase's default for tables you create), anyone who opens your site can read and write your entire database.

Before exposing your instance to the internet you **must**:

1. **Enable RLS** on every table (`alter table <t> enable row level security;`).
2. **Add policies** that match your access model. This app was built as a **single-user** app with no login. Options:
   - Add Supabase Auth and scope every row to `auth.uid()` (recommended if more than one person will use it), **or**
   - Keep it single-user and gate access another way (e.g. put it behind Vercel password protection / an allowlist) while still enabling RLS.
3. **Never expose the Supabase `service_role` key** anywhere client-side (this template does not use it — keep it that way).

Do not skip this. A public deployment without RLS is an open database.

## Project layout

- `app/` — App Router pages and API routes (`app/api/cron/send-reminders` fires reminders; `app/api/*/build-from-description` and `parse-steps` call Anthropic)
- `components/` — shared UI + per-module-type renderers
- `lib/` — Supabase client, date/timezone helpers, module type definitions, scheduling
- `public/` — service worker (`sw.js`), icons, manifest
- `db/` — SQL migrations (`schema.sql` for the core tables + `split_tasks.sql` for the multi-step task tables)
- `TEMPLATE_NOTES.md` — architecture & conventions deep-dive

## Contributing

Contributions are welcome via pull request — see [`CONTRIBUTING.md`](./CONTRIBUTING.md). Since this is a template, customizations for your own personal use don't need to be contributed back.

## License

Released under the [MIT License](./LICENSE) — © 2026 Joseph Brugeman.
