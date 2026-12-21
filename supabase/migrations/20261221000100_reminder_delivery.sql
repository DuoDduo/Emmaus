-- =============================================================================
-- Reminder delivery. The reminder job (/api/jobs/tick) sends reminders whose
-- remind_at has passed. Moving a session moves its reminders (minutes_before
-- keeps the member's choice); cancelling a session cancels them.
-- =============================================================================

alter table reminders
  add column minutes_before smallint not null default 60
    check (minutes_before between 1 and 10080),
  add column cancelled_at timestamptz;

-- Reminders made before this migration: work out the offset they were made with.
update reminders r
set minutes_before = greatest(1, least(10080,
  round(extract(epoch from (s.starts_at - r.remind_at)) / 60)::int))
from sessions s
where s.id = r.session_id and r.remind_at < s.starts_at;

drop index if exists reminders_due_idx;
create index reminders_due_idx on reminders (remind_at)
  where sent_at is null and cancelled_at is null;
