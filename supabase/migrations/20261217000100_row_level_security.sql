-- =============================================================================
-- Emmaus: row-level security
--
-- The browser talks to Supabase only for sign-in and simple reads.
-- Anything that needs trust (joining a room, scoring a quiz, starting a
-- recording) goes through the API, which uses the service role and checks
-- permissions in code. So most write policies below are deliberately absent.
-- =============================================================================

-- True when the signed-in member is a leader or an admin.
create function is_leader()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role in ('leader', 'admin')
  );
$$;

alter table profiles           enable row level security;
alter table groups             enable row level security;
alter table group_members      enable row level security;
alter table sessions           enable row level security;
alter table attendance         enable row level security;
alter table recordings         enable row level security;
alter table recording_chapters enable row level security;
alter table quizzes            enable row level security;
alter table quiz_questions     enable row level security;
alter table quiz_answers       enable row level security;
alter table reminders          enable row level security;

-- Profiles: everyone signed in can see names; members edit only their own
-- name and photo (the role column is not granted for update).
create policy "profiles are visible to members"
  on profiles for select to authenticated using (true);

create policy "members update their own profile"
  on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

revoke update on profiles from authenticated;
grant update (display_name, avatar_url) on profiles to authenticated;

-- Groups, sessions and chapters: readable by every member.
create policy "groups are visible to members"
  on groups for select to authenticated using (true);

create policy "group membership is visible to members"
  on group_members for select to authenticated using (true);

create policy "sessions are visible to members"
  on sessions for select to authenticated using (true);

create policy "chapters are visible to members"
  on recording_chapters for select to authenticated using (true);

-- Recordings: members see only finished recordings; leaders see all.
create policy "ready recordings are visible to members"
  on recordings for select to authenticated
  using (status = 'ready' or is_leader());

-- Attendance: your own rows, or all rows if you lead.
create policy "members see their own attendance"
  on attendance for select to authenticated
  using (profile_id = auth.uid() or is_leader());

-- Quizzes: visible once they are no longer drafts.
create policy "open quizzes are visible to members"
  on quizzes for select to authenticated
  using (status <> 'draft' or is_leader());

-- Quiz questions: members can never read correct_index directly.
create policy "questions of visible quizzes are visible"
  on quiz_questions for select to authenticated
  using (exists (
    select 1 from quizzes q
    where q.id = quiz_id and (q.status <> 'draft' or is_leader())
  ));

revoke select on quiz_questions from authenticated;
grant select (id, quiz_id, position, prompt, options, time_limit_seconds, opened_at)
  on quiz_questions to authenticated;

-- Quiz answers: written only by the API; members can read their own.
create policy "members see their own answers"
  on quiz_answers for select to authenticated
  using (profile_id = auth.uid() or is_leader());

-- Reminders: members manage their own.
create policy "members manage their own reminders"
  on reminders for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
