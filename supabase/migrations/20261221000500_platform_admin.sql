-- =============================================================================
-- Platform administration: suspending accounts, and a record of background job runs
-- for the health page. Both are written only by the API (service role).
-- =============================================================================

-- A suspended account can still sign in to Supabase, but the API refuses every request.
alter table profiles
  add column suspended_at     timestamptz,
  add column suspended_reason text check (char_length(suspended_reason) <= 200);

create table job_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (char_length(job) <= 40),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  ok          boolean not null default true,
  result      jsonb not null default '{}'::jsonb,
  error       text check (char_length(error) <= 500)
);

create index job_runs_job_idx on job_runs (job, started_at desc);

alter table job_runs enable row level security;
-- No policies: only the API reads and writes job runs.
