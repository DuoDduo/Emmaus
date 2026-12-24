-- =============================================================================
-- Tables are read and written by the API only.
--
-- The website and the app use Supabase for sign-in alone; everything else goes through
-- the Emmaus API (service role), which checks membership, roles and suspended accounts.
-- Until now a signed-in person could also read tables straight from Supabase. Row-level
-- security kept churches apart there, but not the finer rules the API applies: members
-- could read a session's private share link, and anyone could read why a church applied.
-- People could also write their own reminders for any session.
--
-- This takes that second way in away. The row-level security policies stay as they are,
-- as a second lock, should a table ever be opened to the browser again on purpose:
-- grant only the columns it needs (grant select (id, title) on sessions to authenticated).
--
-- Safe to run twice. Nothing is deleted and the API is not affected.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Tables made later start closed too.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
