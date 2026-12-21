-- Share links for sessions.
--
--   sessions.share_token   the secret part of a session's share link
--                          (/invite/session/{token}). Anyone with the link can say
--                          they are coming; someone who is not a member yet joins the
--                          church as a member when they accept it. Only leaders are
--                          shown the link (GET /orgs/{slug}/sessions/{id}/share-link).
--
-- Existing sessions each get their own token: a volatile default is worked out
-- row by row when the column is added. Safe to run twice (it may be run by hand in
-- the SQL editor before `supabase db push`).

alter table sessions
  add column if not exists share_token text not null
    default replace(gen_random_uuid()::text, '-', '');

create unique index if not exists sessions_share_token_idx on sessions (share_token);
