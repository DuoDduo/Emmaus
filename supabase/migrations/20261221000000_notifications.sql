-- =============================================================================
-- Notifications: in-app notices, each person's choices, and the email outbox.
--
--   notifications            in-app notices for one person in one church
--   notification_preferences what each person wants, per church
--   email_outbox             emails waiting to be sent; the table is the queue.
--                            A cron job (/api/jobs/emails) claims due rows,
--                            sends them through the email provider and records
--                            the result. idempotency_key stops duplicates.
-- =============================================================================

create type email_status as enum ('queued', 'sending', 'sent', 'failed', 'cancelled');

create table notifications (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  kind       text not null check (char_length(kind) <= 40),      -- e.g. 'session.reminder'
  title      text not null check (char_length(title) between 1 and 160),
  body       text check (char_length(body) <= 1000),
  link       text check (char_length(link) <= 300),               -- a path inside the web app
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_inbox_idx on notifications (profile_id, org_id, created_at desc);
create index notifications_unread_idx
  on notifications (profile_id, org_id) where read_at is null;

create table notification_preferences (
  org_id              uuid not null references organizations (id) on delete cascade,
  profile_id          uuid not null references profiles (id) on delete cascade,
  email_reminders     boolean not null default true,
  email_announcements boolean not null default true,
  in_app              boolean not null default true,
  updated_at          timestamptz not null default now(),
  primary key (org_id, profile_id)
);

create table email_outbox (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid references organizations (id) on delete cascade, -- null = platform
  profile_id          uuid references profiles (id) on delete set null,
  to_email            text not null check (char_length(to_email) <= 254),
  to_name             text check (char_length(to_name) <= 120),
  subject             text not null check (char_length(subject) between 1 and 200),
  html_body           text not null,
  text_body           text not null,
  kind                text not null check (char_length(kind) <= 40),
  -- Same key twice means the same email: the second insert is ignored.
  idempotency_key     text not null unique check (char_length(idempotency_key) <= 200),
  status              email_status not null default 'queued',
  attempts            smallint not null default 0,
  max_attempts        smallint not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at     timestamptz not null default now(),
  locked_at           timestamptz,
  last_error          text check (char_length(last_error) <= 500),
  provider            text,
  provider_message_id text,
  sent_at             timestamptz,
  created_at          timestamptz not null default now()
);

-- The sender only ever looks for queued rows that are due.
create index email_outbox_due_idx on email_outbox (next_attempt_at) where status = 'queued';
create index email_outbox_org_idx on email_outbox (org_id, created_at desc);

alter table notifications            enable row level security;
alter table notification_preferences enable row level security;
alter table email_outbox             enable row level security;

create policy "people see their own notifications"
  on notifications for select to authenticated
  using (profile_id = auth.uid() and is_org_member(org_id));

create policy "people see their own notification choices"
  on notification_preferences for select to authenticated
  using (profile_id = auth.uid());

-- email_outbox: API only (no policies). It holds addresses and message bodies.
