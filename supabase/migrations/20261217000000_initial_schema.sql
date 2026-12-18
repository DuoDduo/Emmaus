-- =============================================================================
-- Emmaus: initial schema
--
-- Tables
--   profiles            one row per signed-in member (extends auth.users)
--   groups              Bible study groups
--   group_members       who belongs to which group
--   sessions            scheduled studies, voice rooms and Sunday livestreams
--   attendance          who joined a session, and when
--   recordings          saved meetings (MP4 files in Cloudflare R2)
--   recording_chapters  chapter markers inside a recording
--   quizzes             a quiz run during a session
--   quiz_questions      the questions of a quiz (correct answer hidden from members)
--   quiz_answers        one answer per member per question, scored by the API
--   reminders           "remind me" requests for a session
--
-- Conventions: snake_case names, uuid keys, timestamptz in UTC.
-- See docs/database.md for the ER diagram.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type member_role      as enum ('member', 'leader', 'admin');
create type session_kind     as enum ('study', 'voice', 'livestream');
create type session_status   as enum ('scheduled', 'live', 'ended', 'cancelled');
create type recording_status as enum ('recording', 'processing', 'ready', 'failed');
create type quiz_status      as enum ('draft', 'open', 'closed');
create type reminder_channel as enum ('email', 'push');

-- -----------------------------------------------------------------------------
-- Members and groups
-- -----------------------------------------------------------------------------
create table profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role         member_role not null default 'member',
  avatar_url   text,
  created_at   timestamptz not null default now()
);

comment on table profiles is 'Public member details. Role changes are made by admins only.';

create table groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 500),
  leader_id   uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table group_members (
  group_id   uuid not null references groups (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (group_id, profile_id)
);

-- -----------------------------------------------------------------------------
-- Sessions and attendance
-- -----------------------------------------------------------------------------
create table sessions (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid references groups (id) on delete set null, -- null = whole church
  host_id      uuid not null references profiles (id),
  title        text not null check (char_length(title) between 3 and 120),
  kind         session_kind not null default 'study',
  status       session_status not null default 'scheduled',
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  passage      text check (char_length(passage) <= 60), -- e.g. 'Luke 24:13-35'
  room_name    text not null unique default ('room_' || replace(gen_random_uuid()::text, '-', '')),
  waiting_room boolean not null default true,
  created_at   timestamptz not null default now(),
  constraint sessions_end_after_start check (ends_at is null or ends_at > starts_at)
);

create index sessions_starts_at_idx on sessions (starts_at);
create index sessions_group_id_idx on sessions (group_id);

create table attendance (
  session_id uuid not null references sessions (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,
  primary key (session_id, profile_id)
);

-- -----------------------------------------------------------------------------
-- Recordings
-- -----------------------------------------------------------------------------
create table recordings (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null references sessions (id) on delete cascade,
  egress_id        text unique, -- LiveKit Egress job id
  status           recording_status not null default 'recording',
  storage_key      text,        -- object key in the R2 bucket
  duration_seconds integer check (duration_seconds >= 0),
  size_bytes       bigint check (size_bytes >= 0),
  started_by       uuid references profiles (id) on delete set null,
  started_at       timestamptz not null default now(),
  ended_at         timestamptz
);

create index recordings_session_id_idx on recordings (session_id);

-- Only one recording can be running per session at a time.
create unique index recordings_one_active_per_session
  on recordings (session_id) where status = 'recording';

create table recording_chapters (
  id            uuid primary key default gen_random_uuid(),
  recording_id  uuid not null references recordings (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  start_seconds integer not null check (start_seconds >= 0),
  unique (recording_id, start_seconds)
);

-- -----------------------------------------------------------------------------
-- Quizzes
-- -----------------------------------------------------------------------------
create table quizzes (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions (id) on delete cascade,
  title      text not null check (char_length(title) between 3 and 120),
  status     quiz_status not null default 'draft',
  created_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index quizzes_session_id_idx on quizzes (session_id);

create table quiz_questions (
  id                 uuid primary key default gen_random_uuid(),
  quiz_id            uuid not null references quizzes (id) on delete cascade,
  position           smallint not null check (position >= 0),
  prompt             text not null check (char_length(prompt) between 3 and 280),
  options            jsonb not null, -- ["Jerusalem", "Emmaus", ...]
  correct_index      smallint not null,
  time_limit_seconds smallint not null default 20 check (time_limit_seconds between 5 and 120),
  opened_at          timestamptz, -- set when the leader shows the question
  unique (quiz_id, position),
  constraint quiz_questions_options_shape check (
    jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6
  ),
  constraint quiz_questions_correct_in_range check (
    correct_index >= 0 and correct_index < jsonb_array_length(options)
  )
);

create table quiz_answers (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references quiz_questions (id) on delete cascade,
  profile_id   uuid not null references profiles (id) on delete cascade,
  choice_index smallint not null check (choice_index between 0 and 5),
  is_correct   boolean not null,
  points       integer not null check (points between 0 and 1000),
  answered_at  timestamptz not null default now(),
  unique (question_id, profile_id) -- one answer per member per question
);

-- -----------------------------------------------------------------------------
-- Reminders
-- -----------------------------------------------------------------------------
create table reminders (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  channel    reminder_channel not null default 'email',
  remind_at  timestamptz not null,
  sent_at    timestamptz,
  unique (session_id, profile_id, channel)
);

-- The reminder job only ever looks for unsent reminders that are due.
create index reminders_due_idx on reminders (remind_at) where sent_at is null;

-- -----------------------------------------------------------------------------
-- New sign-ups get a profile automatically
-- -----------------------------------------------------------------------------
create function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
