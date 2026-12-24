-- =============================================================================
-- A timer inside Supabase that starts the background jobs every 5 minutes.
--
-- Reminders, emails and clean-up run when something calls /api/jobs/tick. Vercel's free
-- plan calls it once a day, and GitHub's "every 10 minutes" turned out to be every few
-- hours, so reminders arrived late. The database is always on, so it keeps the time now.
-- The other two stay as spares: running the jobs twice at once is safe.
--
-- BEFORE it can work: in Supabase, Integrations > Vault > Add new secret, named
--   cron_secret   with the same value as CRON_SECRET in Vercel.
-- Until then the timer does nothing. The value is never written in this file.
--
-- Safe to run twice.
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Where Emmaus lives. Change it in the Vault if the address ever changes.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'app_url') then
    perform vault.create_secret(
      'https://emmaus-one.vercel.app', 'app_url', 'Emmaus address, no slash at the end'
    );
  end if;
end $$;

select cron.schedule(
  'emmaus-jobs',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := app.decrypted_secret || '/api/jobs/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || key.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  from vault.decrypted_secrets app, vault.decrypted_secrets key
  where app.name = 'app_url' and key.name = 'cron_secret';
  $job$
);

-- The timer writes a line each time it runs; keep one week of them.
select cron.schedule(
  'emmaus-timer-history',
  '30 3 * * *',
  $job$ delete from cron.job_run_details where end_time < now() - interval '7 days'; $job$
);
