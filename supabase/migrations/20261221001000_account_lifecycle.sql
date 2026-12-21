-- Account deletion requests. A person asks; Emmaus staff carry it out from /platform,
-- which deletes the sign-in account (and with it the profile, by cascade).

alter table profiles
  add column deletion_requested_at timestamptz,
  add column deletion_reason       text check (char_length(deletion_reason) <= 500);

create index profiles_deletion_requested_idx on profiles (deletion_requested_at)
  where deletion_requested_at is not null;
