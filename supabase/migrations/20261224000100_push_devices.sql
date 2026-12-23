-- =============================================================================
-- Phones that agreed to notifications from the Emmaus app.
--
-- One row per phone. `token` is Expo's address for it; signing in on the same phone as
-- someone else moves the row to them, so nobody gets another person's notices.
-- `ticket_id` is Expo's reference for the last send, checked later to find phones that
-- have removed the app (see apps/api/app/services/push.py).
-- =============================================================================

create table if not exists push_devices (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles (id) on delete cascade,
  token        text not null unique check (char_length(token) between 10 and 200),
  platform     text not null check (platform in ('android', 'ios')),
  ticket_id    text check (char_length(ticket_id) <= 100),
  ticket_at    timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index if not exists push_devices_profile_idx on push_devices (profile_id);
create index if not exists push_devices_ticket_idx on push_devices (ticket_at)
  where ticket_id is not null;

alter table push_devices enable row level security;
-- No policies: only the API (service role) reads and writes this table.
