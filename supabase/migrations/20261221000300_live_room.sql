-- =============================================================================
-- Live room: waiting room admission, persisted chat and the hand-raise queue.
--
--   room_admissions  who asked to enter a session with a waiting room, and the
--                    leader's decision. The API only issues a LiveKit token to
--                    admitted people (leaders skip the waiting room).
--   room_messages    chat, kept after the session. Rate-limited by the API.
--   hand_raises      one row per person per session; lowered_at null = hand up.
-- =============================================================================

create type admission_status as enum ('waiting', 'admitted', 'denied', 'removed');

create table room_admissions (
  org_id       uuid not null references organizations (id) on delete cascade,
  session_id   uuid not null references sessions (id) on delete cascade,
  profile_id   uuid not null references profiles (id) on delete cascade,
  status       admission_status not null default 'waiting',
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references profiles (id) on delete set null,
  primary key (session_id, profile_id)
);

create index room_admissions_waiting_idx
  on room_admissions (session_id, requested_at) where status = 'waiting';

create table room_messages (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id) on delete cascade,
  session_id uuid not null references sessions (id) on delete cascade,
  profile_id uuid references profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references profiles (id) on delete set null
);

create index room_messages_session_idx on room_messages (session_id, created_at);
create index room_messages_rate_idx on room_messages (session_id, profile_id, created_at);

create table hand_raises (
  org_id     uuid not null references organizations (id) on delete cascade,
  session_id uuid not null references sessions (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  raised_at  timestamptz not null default now(),
  lowered_at timestamptz,
  primary key (session_id, profile_id)
);

alter table room_admissions enable row level security;
alter table room_messages   enable row level security;
alter table hand_raises     enable row level security;

create policy "own admission, or all for leaders"
  on room_admissions for select to authenticated
  using (profile_id = auth.uid() or has_org_role(org_id, 'leader'));

create policy "chat is visible to the church"
  on room_messages for select to authenticated
  using (is_org_member(org_id) and deleted_at is null);

create policy "raised hands are visible to the church"
  on hand_raises for select to authenticated using (is_org_member(org_id));

-- All writes go through the API, which checks admission, roles and rate limits.
