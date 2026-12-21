-- Events: repeating sessions and registration.
--
--   sessions.recurrence_id   shared by the copies of a weekly session, so the rest
--                            of the series can be cancelled together
--   sessions.capacity        places available; null means no limit
--   session_registrations    who said they are coming

alter table sessions
  add column capacity      integer check (capacity between 1 and 100000),
  add column recurrence_id uuid;

create index sessions_recurrence_idx on sessions (recurrence_id) where recurrence_id is not null;

create table session_registrations (
  session_id  uuid not null references sessions (id) on delete cascade,
  org_id      uuid not null references organizations (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (session_id, profile_id)
);

create index session_registrations_person_idx on session_registrations (profile_id, org_id);

alter table session_registrations enable row level security;

create policy "people see their own registrations, leaders see all"
  on session_registrations for select to authenticated
  using (profile_id = auth.uid() or has_org_role(org_id, 'leader'));
-- Writes go through the API, which checks capacity and membership.
