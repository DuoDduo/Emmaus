-- Guests: people who join one session from its share link with only a name and an
-- email, without an Emmaus account. A guest is never a church member; to become one
-- they create an account.
--
--   sessions.allow_guests   the leader turns guest joining on for that session
--   session_guests          one row per guest per session. The API keeps only a hash
--                           of the guest's private key. status follows the waiting
--                           room like members' admissions (waiting, admitted, denied,
--                           removed); hand_raised_at is their raised hand.
--   room_messages           chat lines from guests carry guest_id and guest_name.
--
-- Safe to run twice.

alter table sessions add column if not exists allow_guests boolean not null default false;

create table if not exists session_guests (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references organizations (id) on delete cascade,
  session_id     uuid not null references sessions (id) on delete cascade,
  display_name   text not null check (char_length(display_name) between 1 and 80),
  email          text not null check (char_length(email) between 3 and 254),
  key_hash       text not null,
  status         admission_status not null default 'waiting',
  hand_raised_at timestamptz,
  requested_at   timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     uuid references profiles (id) on delete set null
);

create unique index if not exists session_guests_email_idx
  on session_guests (session_id, lower(email));
create index if not exists session_guests_waiting_idx
  on session_guests (session_id, requested_at) where status = 'waiting';

alter table session_guests enable row level security;
-- No policies: guests are reached only through the API.

alter table room_messages
  add column if not exists guest_id uuid references session_guests (id) on delete set null,
  add column if not exists guest_name text;
