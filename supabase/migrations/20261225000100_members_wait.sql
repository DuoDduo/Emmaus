-- Church members go straight into a live session. A leader can ask for each member to be let
-- in one by one, for a private session. Guests are not affected: they follow `waiting_room`.
alter table public.sessions
  add column if not exists members_wait boolean not null default false;
