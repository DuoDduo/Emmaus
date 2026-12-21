-- Attendance you can follow person by person, for members and guests.
--
--   attendance.last_joined_at      set while the person is in the room, cleared when they
--                                  leave, so time away between visits is not counted
--   attendance.visits              how many times they came into the room
--   session_guests.joined_at …     the same record for guests: first arrival, last leave,
--                                  time in the room and visits (null joined_at = never came in)
--
-- Safe to run twice.

alter table attendance
  add column if not exists last_joined_at timestamptz,
  add column if not exists visits integer not null default 1 check (visits >= 0);

alter table session_guests
  add column if not exists joined_at timestamptz,
  add column if not exists left_at timestamptz,
  add column if not exists last_joined_at timestamptz,
  add column if not exists duration_seconds integer not null default 0 check (duration_seconds >= 0),
  add column if not exists visits integer not null default 0 check (visits >= 0);
