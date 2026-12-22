-- =============================================================================
-- The staff console: roles and teams for Emmaus staff, a support inbox that
-- members and leaders reach from the app, and an error log with alerts.
-- Everything here is read and written only by the API (service role).
--
--   platform_admins        + role (owner, admin, agent, viewer), title, added_by
--   staff_teams            Support, Church success, Billing, Engineering (editable)
--   staff_team_members     who is on which team (someone can be on several)
--   support_tickets        one conversation with a member, leader or applicant
--   support_messages       the replies; `internal` notes are for staff only
--   app_errors             unexpected errors from the API and the website, grouped
--   staff_invites          email invitations to join the staff
--
-- Staff must also use two-step sign-in (an authenticator app). That uses Supabase
-- Auth's built-in TOTP, which is on by default, so it needs no table here.
--
-- Safe to run twice.
-- =============================================================================

-- Staff roles. Everyone already on the list becomes an owner; people added from the
-- console start as agents unless an owner picks another role.
alter table platform_admins
  add column if not exists role text not null default 'owner'
    check (role in ('owner', 'admin', 'agent', 'viewer')),
  add column if not exists title text check (char_length(title) <= 60),
  add column if not exists added_by uuid references profiles (id) on delete set null;

alter table platform_admins alter column role set default 'agent';

create table if not exists staff_teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 2 and 40),
  description text check (char_length(description) <= 200),
  created_at  timestamptz not null default now()
);

create table if not exists staff_team_members (
  team_id    uuid not null references staff_teams (id) on delete cascade,
  profile_id uuid not null references platform_admins (profile_id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (team_id, profile_id)
);

insert into staff_teams (name, description) values
  ('Support', 'Answers questions and problems from members and leaders'),
  ('Church success', 'Reviews applications and helps churches get started'),
  ('Billing', 'Plans, payments and refunds'),
  ('Engineering', 'Errors and technical problems')
on conflict (name) do nothing;

-- Support requests. Numbers start at 1001 so they read like a reference.
create sequence if not exists support_ticket_number_seq start 1001;

create table if not exists support_tickets (
  id                       uuid primary key default gen_random_uuid(),
  number                   bigint not null unique default nextval('support_ticket_number_seq'),
  requester_id             uuid references profiles (id) on delete set null,
  requester_name           text not null check (char_length(requester_name) between 1 and 120),
  requester_email          text check (char_length(requester_email) <= 254),
  org_id                   uuid references organizations (id) on delete set null,
  subject                  text not null check (char_length(subject) between 3 and 140),
  category                 text not null default 'question'
    check (category in ('question', 'problem', 'account', 'church', 'billing', 'feedback')),
  status                   text not null default 'open'
    check (status in ('open', 'pending', 'resolved', 'closed')),
  priority                 text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id              uuid references profiles (id) on delete set null,
  team_id                  uuid references staff_teams (id) on delete set null,
  page                     text check (char_length(page) <= 300),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  last_requester_reply_at  timestamptz,
  last_staff_reply_at      timestamptz,
  requester_seen_at        timestamptz,
  resolved_at              timestamptz
);

create index if not exists support_tickets_status_idx on support_tickets (status, updated_at desc);
create index if not exists support_tickets_assignee_idx on support_tickets (assignee_id, status);
create index if not exists support_tickets_team_idx on support_tickets (team_id, status);
create index if not exists support_tickets_requester_idx
  on support_tickets (requester_id, created_at desc);

create table if not exists support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references support_tickets (id) on delete cascade,
  author_id   uuid references profiles (id) on delete set null,
  author_name text not null check (char_length(author_name) between 1 and 120),
  from_staff  boolean not null default false,
  internal    boolean not null default false,
  body        text not null check (char_length(body) between 1 and 5000),
  created_at  timestamptz not null default now()
);

create index if not exists support_messages_ticket_idx on support_messages (ticket_id, created_at);

-- Errors, grouped: the same error from the same place counts up instead of repeating.
create table if not exists app_errors (
  id              uuid primary key default gen_random_uuid(),
  fingerprint     text not null unique check (char_length(fingerprint) <= 64),
  source          text not null check (source in ('api', 'web')),
  kind            text not null check (char_length(kind) <= 120),
  message         text not null check (char_length(message) <= 500),
  location        text check (char_length(location) <= 300),
  detail          text check (char_length(detail) <= 4000),
  occurrences     integer not null default 1 check (occurrences >= 1),
  last_profile_id uuid references profiles (id) on delete set null,
  last_org_id     uuid references organizations (id) on delete set null,
  status          text not null default 'new'
    check (status in ('new', 'investigating', 'resolved', 'ignored')),
  assignee_id     uuid references profiles (id) on delete set null,
  team_id         uuid references staff_teams (id) on delete set null,
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  resolved_at     timestamptz
);

create index if not exists app_errors_status_idx on app_errors (status, last_seen_at desc);

-- Staff invitations: an owner enters a new hire's email; they get a link to make their
-- account (or sign in) and join the staff. Only a SHA-256 hash of the link is kept.
create table if not exists staff_invites (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (char_length(email) between 3 and 254),
  role         text not null default 'agent'
    check (role in ('viewer', 'agent', 'admin', 'owner')),
  title        text check (char_length(title) <= 60),
  team_ids     uuid[] not null default '{}',
  token_hash   text not null unique,
  invited_by   uuid references profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references profiles (id) on delete set null,
  revoked_at   timestamptz
);

create index if not exists staff_invites_email_idx on staff_invites (lower(email));

alter table staff_teams        enable row level security;
alter table staff_team_members enable row level security;
alter table support_tickets    enable row level security;
alter table support_messages   enable row level security;
alter table app_errors         enable row level security;
alter table staff_invites      enable row level security;
-- No policies: only the API (service role) reads and writes these tables.
