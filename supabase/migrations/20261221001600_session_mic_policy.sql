-- Microphone settings for sessions, chosen when a session is planned.
--
--   sessions.mic_policy   open           everyone joins with the mic on
--                         muted_on_join  everyone joins muted and can unmute
--                         hosts_only     everyone joins muted and stays muted until a
--                                        host lets them speak
--
-- Pastors, admins, owners and the session's own host are never held back. The API
-- enforces hosts_only through LiveKit permissions. Safe to run twice.

alter table sessions
  add column if not exists mic_policy text not null default 'open';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'sessions_mic_policy_check'
  ) then
    alter table sessions
      add constraint sessions_mic_policy_check
      check (mic_policy in ('open', 'muted_on_join', 'hosts_only'));
  end if;
end $$;
