-- ADHWe — full database schema (everything EXCEPT split_tasks / split_task_steps,
-- which live in db/split_tasks.sql). Run this file first, then db/split_tasks.sql,
-- in the Supabase SQL editor. Idempotent: safe to run more than once.
--
-- ⚠️  SECURITY: these statements do NOT enable Row Level Security. Supabase leaves
-- RLS OFF for new tables, which means the anon key can read/write EVERYTHING. You
-- MUST enable RLS and add policies before exposing your instance — see the
-- "Security — RLS REQUIRED" section of README.md.
--
-- bigint identity ids match db/split_tasks.sql and how the app treats ids as
-- numbers. Child rows cascade-delete with their parent module.

-- ── Core module system ──────────────────────────────────────────────────────

-- One row per tracker ("module"). `config` holds the type-specific settings the
-- AI builder generates. `module_key` is the URL slug and is globally unique.
create table if not exists modules (
  id         bigint generated always as identity primary key,
  module_key text        not null unique,
  name       text        not null,
  type       text        not null,
  config     jsonb       not null default '{}'::jsonb,
  position   int         not null default 0,
  created_at timestamptz not null default now()
);

-- Checklist items for `checklist`-type modules. Reset daily via done_date.
create table if not exists module_items (
  id        bigint generated always as identity primary key,
  module_id bigint  not null references modules(id) on delete cascade,
  title     text    not null,
  done      boolean not null default false,
  done_date date,
  position  int     not null default 0
);
create index if not exists idx_module_items_module on module_items(module_id);

-- Generic logged values for counter / numeric / rating / timer / window /
-- journal / event / weighttracker modules. value_num and value_text are both
-- nullable; which one is used depends on the module type. meta holds per-entry
-- flags (e.g. whether a window entry was inside the window).
create table if not exists module_entries (
  id         bigint generated always as identity primary key,
  module_id  bigint  not null references modules(id) on delete cascade,
  value_num  numeric,
  value_text text,
  entry_date date,
  entry_time timestamptz,
  meta       jsonb
);
create index if not exists idx_module_entries_module on module_entries(module_id);
create index if not exists idx_module_entries_date   on module_entries(module_id, entry_date);

-- Per-module reminder schedule + recurrence. Keyed by module_key (matched to
-- modules.module_key in app code; kept as a plain unique text column rather than
-- a FK). window_start is an "HH:MM" wall-clock string (America/New_York).
-- fire_at is the randomly-chosen instant within today's window; last_fired_date
-- guards against firing twice in one day.
create table if not exists module_schedules (
  id                       bigint generated always as identity primary key,
  module_key               text        not null unique,
  label                    text,
  message                  text,
  target_url               text,
  window_start             text        not null default '08:00',
  enabled                  boolean     not null default false,
  fire_at                  timestamptz,
  last_fired_date          date,
  recurrence_type          text        not null default 'weekly',  -- weekly | monthly | custom
  recurrence_days          int[]       default '{0,1,2,3,4,5,6}',  -- 0=Sun..6=Sat (weekly)
  recurrence_day_of_month  int,                                    -- 1..31 (monthly)
  recurrence_interval_days int,                                    -- every N days (custom)
  recurrence_anchor_date   date                                    -- anchor date for custom
);

-- One row per module per day it was completed. Caches the day's generated
-- milestone message so it isn't regenerated on every toggle.
create table if not exists module_completions (
  id                bigint generated always as identity primary key,
  module_id         bigint not null references modules(id) on delete cascade,
  completed_date    date   not null,
  milestone_message text,
  unique (module_id, completed_date)
);

-- Multi-category running totals for `multitracker` modules.
create table if not exists multitracker_entries (
  id         bigint generated always as identity primary key,
  module_id  bigint  not null references modules(id) on delete cascade,
  category   text    not null,
  amount     numeric not null default 0,
  entry_date date
);
create index if not exists idx_multitracker_module on multitracker_entries(module_id);

-- ── One-time tasks & push ───────────────────────────────────────────────────

-- One-time reminders (deleted on completion; no history kept). due_at is a UTC
-- instant; notified guards against re-sending the push.
create table if not exists quick_tasks (
  id         bigint generated always as identity primary key,
  title      text        not null,
  message    text,
  due_at     timestamptz,
  completed  boolean     not null default false,
  notified   boolean     not null default false,
  created_at timestamptz not null default now()
);

-- Web-push subscriptions. endpoint is unique (upserted on subscribe).
create table if not exists push_subscriptions (
  id         bigint generated always as identity primary key,
  endpoint   text        not null unique,
  p256dh     text        not null,
  auth       text        not null,
  created_at timestamptz not null default now()
);

-- Note: weight tracking is handled by the `weighttracker` module type, which
-- stores its data in `modules` / `module_entries` like every other module — no
-- dedicated weight tables are needed.
