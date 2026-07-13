-- ============================================================================
-- "Add Task with Multiple Steps" feature — run this in the Supabase SQL editor
-- BEFORE using the feature. Idempotent (safe to run more than once).
--
-- These tables are one-time tasks, deliberately SEPARATE from the modules system
-- (no rows in `modules`, no recurrence). Integer bigint ids to match the rest of
-- the schema. All timestamps are timestamptz (UTC instants); the app converts
-- NY wall-clock deadlines to UTC before writing (see lib/splitSchedule.ts).
-- ============================================================================

create table if not exists split_tasks (
  id                bigint generated always as identity primary key,
  name              text        not null,
  deadline_at       timestamptz not null,
  created_at        timestamptz not null default now(),
  archived          boolean     not null default false,
  closeout_fire_at  timestamptz,                 -- 5 min before deadline (null if <5m away at creation)
  closeout_notified boolean     not null default false
);

create table if not exists split_task_steps (
  id                bigint generated always as identity primary key,
  split_task_id     bigint      not null references split_tasks(id) on delete cascade,
  position          int         not null,
  text              text        not null,
  scheduled_fire_at timestamptz not null,
  notified          boolean     not null default false,
  completed         boolean     not null default false
);

create index if not exists idx_split_task_steps_task
  on split_task_steps(split_task_id);

-- ----------------------------------------------------------------------------
-- Access: the app reads/writes these from the browser with the ANON key, exactly
-- like `modules` / `quick_tasks`. Set these tables up the SAME way your existing
-- tables are:
--   * If your other tables have RLS DISABLED, disable it here too:
--       alter table split_tasks       disable row level security;
--       alter table split_task_steps  disable row level security;
--   * If your other tables use permissive policies instead, mirror those.
-- ----------------------------------------------------------------------------
