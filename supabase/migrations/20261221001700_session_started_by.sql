-- Who started a live session, and when, so everyone can see it is already running
-- (and a second leader joins it instead of thinking they must start it).
--
--   sessions.started_by       the leader who opened it first (null if LiveKit reported
--                             the room before any leader joined)
--   sessions.started_by_name  their name at that moment, shown on schedule cards
--   sessions.started_at       when it went live
--
-- Safe to run twice.

alter table sessions
  add column if not exists started_by uuid references profiles (id) on delete set null,
  add column if not exists started_by_name text,
  add column if not exists started_at timestamptz;
