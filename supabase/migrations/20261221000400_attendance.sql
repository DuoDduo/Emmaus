-- =============================================================================
-- Attendance capture and church structure.
--
-- attendance rows now come from two places:
--   'live'   LiveKit participant webhooks (joined / left) and joining in the app
--   'manual' a leader marks someone present (audited), e.g. for an in-person service
-- Reports are computed by the API from these rows.
-- =============================================================================

alter table attendance
  add column source           text not null default 'live' check (source in ('live', 'manual')),
  add column duration_seconds integer not null default 0 check (duration_seconds >= 0),
  add column marked_by        uuid references profiles (id) on delete set null,
  add column note             text check (char_length(note) <= 200);

create index attendance_profile_idx on attendance (org_id, profile_id);

-- Group names are kept unique per church by the API (existing data may hold repeats).
create index groups_org_name_idx on groups (org_id, lower(name));

alter table group_members add column role text not null default 'member'
  check (role in ('member', 'leader'));
