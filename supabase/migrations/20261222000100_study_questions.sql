-- The question box: questions people send in for whoever leads the study, kept apart
-- from the chat so none get lost. Members and guests can ask (with their name, or
-- without it), vote for questions they also want answered, and leaders mark them
-- answered or hide them. Reached only through the API.
--
--   session_questions        one row per question; votes is kept in step by the API
--   session_question_votes   one row per person per question ("<profile id>" or
--                            "guest_<guest id>")
--
-- Safe to run twice.

create table if not exists session_questions (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations (id) on delete cascade,
  session_id  uuid not null references sessions (id) on delete cascade,
  profile_id  uuid references profiles (id) on delete set null,
  guest_id    uuid references session_guests (id) on delete set null,
  author_name text check (char_length(author_name) <= 80), -- null: asked without a name
  body        text not null check (char_length(body) between 3 and 500),
  status      text not null default 'open' check (status in ('open', 'answered', 'hidden')),
  votes       integer not null default 0 check (votes >= 0),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid references profiles (id) on delete set null
);

create index if not exists session_questions_session_idx
  on session_questions (session_id, created_at);

create table if not exists session_question_votes (
  question_id uuid not null references session_questions (id) on delete cascade,
  voter       text not null check (char_length(voter) between 1 and 48),
  created_at  timestamptz not null default now(),
  primary key (question_id, voter)
);

alter table session_questions enable row level security;
alter table session_question_votes enable row level security;
-- No policies: only the API (service role) reads and writes these tables.
