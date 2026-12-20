-- =============================================================================
-- Emmaus: many churches on one platform
--
-- Before: one church; every signed-in person saw everything; roles were global.
-- After:  each church is an organization. Every church-owned row carries org_id.
--         Roles are per church (member < leader < pastor < admin < owner).
--         Platform staff are listed in platform_admins, granted only by SQL.
--
-- Safe on a database that already ran the first two migrations: existing data
-- is moved into a first church ("my-church"), and its most senior person becomes
-- the owner. Rename the church afterwards in its settings.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
-- Declared in rank order: comparisons such as role >= 'leader' rely on it.
create type org_role            as enum ('member', 'leader', 'pastor', 'admin', 'owner');
create type org_status          as enum ('active', 'suspended', 'deactivated');
create type membership_status   as enum ('active', 'pending', 'suspended');
create type group_kind          as enum ('ministry', 'department', 'small_group');
create type subscription_status as enum ('trialing', 'active', 'past_due', 'cancelled', 'incomplete');

-- -----------------------------------------------------------------------------
-- Churches
-- -----------------------------------------------------------------------------
create table organizations (
  id                  uuid primary key default gen_random_uuid(),
  -- The church's address: /c/{slug}. Lowercase letters, digits and hyphens.
  slug                text not null unique
                        check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name                text not null check (char_length(name) between 2 and 120),
  tagline             text check (char_length(tagline) <= 160),
  description         text check (char_length(description) <= 2000),
  welcome_message     text check (char_length(welcome_message) <= 500),
  logo_url            text check (char_length(logo_url) <= 500),
  brand_color         text check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  timezone            text not null default 'UTC' check (char_length(timezone) <= 64),
  country             text check (country ~ '^[A-Z]{2}$'),
  website_url         text check (char_length(website_url) <= 300),
  contact_email       text check (char_length(contact_email) <= 254),
  status              org_status not null default 'active',
  -- Visitors can see the church's public page (name, logo, tagline).
  is_public           boolean not null default true,
  -- Signed-in people can ask to join; an admin approves.
  allow_join_requests boolean not null default true,
  -- Completed setup steps, e.g. {"branding": "2026-12-18T10:00:00Z"}.
  onboarding          jsonb not null default '{}'::jsonb,
  created_by          uuid references profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table organizations is 'A church (tenant). Everything a church owns points here.';

create table campuses (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  address    text check (char_length(address) <= 300),
  timezone   text check (char_length(timezone) <= 64),
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table organization_members (
  org_id     uuid not null references organizations (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  role       org_role not null default 'member',
  status     membership_status not null default 'active',
  campus_id  uuid references campuses (id) on delete set null,
  invited_by uuid references profiles (id) on delete set null,
  joined_at  timestamptz not null default now(),
  primary key (org_id, profile_id)
);

create index organization_members_profile_idx on organization_members (profile_id);
create index organization_members_pending_idx
  on organization_members (org_id) where status = 'pending';

-- Only the hash of an invitation token is stored; the token itself is only in the email.
create table invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations (id) on delete cascade,
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+$' and char_length(email) <= 254),
  role        org_role not null default 'member' check (role <> 'owner'),
  token_hash  text not null unique,
  invited_by  uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references profiles (id) on delete set null,
  revoked_at  timestamptz
);

create index invitations_open_idx
  on invitations (org_id) where accepted_at is null and revoked_at is null;

-- Emmaus staff. Rows are added by a database operator, never by the API or sign-up.
create table platform_admins (
  profile_id uuid primary key references profiles (id) on delete cascade,
  note       text check (char_length(note) <= 200),
  granted_at timestamptz not null default now()
);

-- Who did what. Written by the API; never edited.
create table audit_logs (
  id          bigint generated always as identity primary key,
  org_id      uuid references organizations (id) on delete cascade, -- null = platform action
  actor_id    uuid references profiles (id) on delete set null,
  action      text not null check (char_length(action) <= 80),       -- e.g. 'member.role_changed'
  target_type text check (char_length(target_type) <= 40),
  target_id   text check (char_length(target_id) <= 80),
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index audit_logs_org_idx on audit_logs (org_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Plans and subscriptions (billing provider is pluggable: Paystack or Stripe)
-- -----------------------------------------------------------------------------
create table plans (
  id          text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  name        text not null check (char_length(name) between 2 and 40),
  description text check (char_length(description) <= 300),
  is_public   boolean not null default true,
  sort_order  smallint not null default 0,
  -- Limits; a missing key or null means unlimited. See docs/billing.md.
  limits      jsonb not null default '{}'::jsonb,
  -- Prices per currency, set by platform admins, e.g. {"NGN": {"monthly": 1500000}} (minor units).
  prices      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table subscriptions (
  org_id                   uuid primary key references organizations (id) on delete cascade,
  plan_id                  text not null references plans (id),
  status                   subscription_status not null default 'active',
  provider                 text check (provider in ('paystack', 'stripe')),
  provider_customer_id     text,
  provider_subscription_id text,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean not null default false,
  updated_at               timestamptz not null default now()
);

-- Every payment webhook received, once (the unique key makes retries harmless).
create table billing_events (
  id                bigint generated always as identity primary key,
  provider          text not null check (provider in ('paystack', 'stripe')),
  provider_event_id text not null,
  org_id            uuid references organizations (id) on delete set null,
  type              text not null,
  payload           jsonb not null,
  processed_at      timestamptz,
  created_at        timestamptz not null default now(),
  unique (provider, provider_event_id)
);

-- Starting limits. Prices are left empty for platform admins to set.
insert into plans (id, name, description, sort_order, limits) values
  ('free', 'Free', 'For a small fellowship getting started.', 0,
   '{"members": 50, "leaders": 3, "recording": false, "storage_gb": 0, "campuses": 1}'),
  ('growth', 'Growth', 'For a growing church with weekly services.', 1,
   '{"members": 300, "leaders": 15, "recording": true, "storage_gb": 50, "campuses": 1}'),
  ('church', 'Church', 'For established churches with several ministries.', 2,
   '{"members": 2000, "leaders": 100, "recording": true, "storage_gb": 500, "campuses": 5}'),
  ('enterprise', 'Enterprise', 'For multi-campus churches and church networks.', 3,
   '{"members": null, "leaders": null, "recording": true, "storage_gb": null, "campuses": null}');

-- -----------------------------------------------------------------------------
-- Profiles: keep the sign-in email so leaders can reach members (hidden by RLS)
-- -----------------------------------------------------------------------------
alter table profiles add column email text;
update profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into profiles (id, display_name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
             split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

create function handle_user_email_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Church ownership on every church-owned table
-- -----------------------------------------------------------------------------
alter table groups
  add column org_id    uuid references organizations (id) on delete cascade,
  add column kind      group_kind not null default 'small_group',
  add column campus_id uuid references campuses (id) on delete set null;

alter table sessions
  add column org_id    uuid references organizations (id) on delete cascade,
  add column campus_id uuid references campuses (id) on delete set null,
  add column description text check (char_length(description) <= 2000);

alter table recordings add column org_id uuid references organizations (id) on delete cascade;
alter table quizzes    add column org_id uuid references organizations (id) on delete cascade;
alter table reminders  add column org_id uuid references organizations (id) on delete cascade;
alter table attendance add column org_id uuid references organizations (id) on delete cascade;

-- Move existing single-church data into a first church.
do $$
declare
  v_org   uuid;
  v_owner uuid;
begin
  if not exists (select 1 from profiles) and not exists (select 1 from sessions) then
    return; -- fresh database: nothing to move
  end if;

  select id into v_owner from profiles
  order by (role = 'admin') desc, (role = 'leader') desc, created_at
  limit 1;

  insert into organizations (slug, name, created_by)
  values ('my-church', 'My Church', v_owner)
  returning id into v_org;

  insert into organization_members (org_id, profile_id, role)
  select v_org, id,
         case role when 'admin' then 'admin' when 'leader' then 'leader' else 'member' end::org_role
  from profiles;

  update organization_members set role = 'owner'
  where org_id = v_org and profile_id = v_owner;

  update groups     set org_id = v_org;
  update sessions   set org_id = v_org;
  update recordings set org_id = v_org;
  update quizzes    set org_id = v_org;
  update reminders  set org_id = v_org;
  update attendance set org_id = v_org;

  insert into subscriptions (org_id, plan_id) values (v_org, 'free');
end;
$$;

alter table groups     alter column org_id set not null;
alter table sessions   alter column org_id set not null;
alter table recordings alter column org_id set not null;
alter table quizzes    alter column org_id set not null;
alter table reminders  alter column org_id set not null;
alter table attendance alter column org_id set not null;

create index groups_org_idx     on groups (org_id);
create index sessions_org_idx   on sessions (org_id, starts_at);
create index recordings_org_idx on recordings (org_id, started_at desc);
create index quizzes_org_idx    on quizzes (org_id);
create index reminders_org_idx  on reminders (org_id);
create index attendance_org_idx on attendance (org_id, session_id);

-- -----------------------------------------------------------------------------
-- Global roles go away (they live in organization_members now)
-- -----------------------------------------------------------------------------
drop policy if exists "ready recordings are visible to members" on recordings;
drop policy if exists "members see their own attendance" on attendance;
drop policy if exists "open quizzes are visible to members" on quizzes;
drop policy if exists "questions of visible quizzes are visible" on quiz_questions;
drop policy if exists "members see their own answers" on quiz_answers;
drop policy if exists "profiles are visible to members" on profiles;
drop policy if exists "groups are visible to members" on groups;
drop policy if exists "group membership is visible to members" on group_members;
drop policy if exists "sessions are visible to members" on sessions;
drop policy if exists "chapters are visible to members" on recording_chapters;
drop function is_leader();

alter table profiles drop column role;
drop type member_role;

-- -----------------------------------------------------------------------------
-- Permission helpers (security definer so policies can read memberships)
-- -----------------------------------------------------------------------------
create function is_org_member(target_org uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from organization_members
    where org_id = target_org and profile_id = auth.uid() and status = 'active'
  );
$$;

create function has_org_role(target_org uuid, minimum org_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from organization_members
    where org_id = target_org and profile_id = auth.uid()
      and status = 'active' and role >= minimum
  );
$$;

create function is_platform_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from platform_admins where profile_id = auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- Row-level security: a church's data is visible only to its active members.
-- The API uses the service role and checks the same rules in code (OrgContext);
-- these policies protect anything the browser reads from Supabase directly.
-- -----------------------------------------------------------------------------
alter table organizations        enable row level security;
alter table campuses             enable row level security;
alter table organization_members enable row level security;
alter table invitations          enable row level security;
alter table platform_admins      enable row level security;
alter table audit_logs           enable row level security;
alter table plans                enable row level security;
alter table subscriptions        enable row level security;
alter table billing_events       enable row level security;

create policy "public or own churches are visible"
  on organizations for select to anon, authenticated
  using ((status = 'active' and is_public) or is_org_member(id) or is_platform_admin());

create policy "campuses are visible to the church"
  on campuses for select to authenticated using (is_org_member(org_id));

create policy "members see their church's members"
  on organization_members for select to authenticated
  using (profile_id = auth.uid() or is_org_member(org_id));

create policy "public plans are visible"
  on plans for select to anon, authenticated using (is_public);

create policy "church admins see their subscription"
  on subscriptions for select to authenticated using (has_org_role(org_id, 'admin'));

-- invitations, platform_admins, audit_logs, billing_events: API only (no policies).

-- Profiles: you, and people who share a church with you. Email is never readable
-- from the browser; the API shows it to pastors and admins only.
create policy "profiles in shared churches are visible"
  on profiles for select to authenticated
  using (
    id = auth.uid() or exists (
      select 1
      from organization_members mine
      join organization_members theirs on theirs.org_id = mine.org_id
      where mine.profile_id = auth.uid() and mine.status = 'active'
        and theirs.profile_id = profiles.id and theirs.status = 'active'
    )
  );

revoke select on profiles from authenticated;
grant select (id, display_name, avatar_url, created_at) on profiles to authenticated;

create policy "groups are visible to the church"
  on groups for select to authenticated using (is_org_member(org_id));

create policy "group membership is visible to the church"
  on group_members for select to authenticated
  using (exists (select 1 from groups g where g.id = group_id and is_org_member(g.org_id)));

create policy "sessions are visible to the church"
  on sessions for select to authenticated using (is_org_member(org_id));

create policy "ready recordings are visible to the church"
  on recordings for select to authenticated
  using (is_org_member(org_id) and (status = 'ready' or has_org_role(org_id, 'leader')));

create policy "chapters of visible recordings are visible"
  on recording_chapters for select to authenticated
  using (exists (
    select 1 from recordings r
    where r.id = recording_id and is_org_member(r.org_id)
      and (r.status = 'ready' or has_org_role(r.org_id, 'leader'))
  ));

create policy "own attendance, or all for pastors"
  on attendance for select to authenticated
  using (profile_id = auth.uid() or has_org_role(org_id, 'pastor'));

create policy "open quizzes are visible to the church"
  on quizzes for select to authenticated
  using (is_org_member(org_id) and (status <> 'draft' or has_org_role(org_id, 'leader')));

create policy "questions of visible quizzes are visible"
  on quiz_questions for select to authenticated
  using (exists (
    select 1 from quizzes q
    where q.id = quiz_id and is_org_member(q.org_id)
      and (q.status <> 'draft' or has_org_role(q.org_id, 'leader'))
  ));

create policy "own answers, or all for leaders"
  on quiz_answers for select to authenticated
  using (
    profile_id = auth.uid() or exists (
      select 1 from quiz_questions qq join quizzes q on q.id = qq.quiz_id
      where qq.id = question_id and has_org_role(q.org_id, 'leader')
    )
  );

-- Reminders keep their existing "members manage their own" policy.
