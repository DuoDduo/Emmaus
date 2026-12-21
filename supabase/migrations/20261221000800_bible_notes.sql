-- Personal Bible notes and bookmarks, kept per person per church.
-- A row with no body is a bookmark. Nobody else, leaders included, can read them.

create table bible_notes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  reference   text not null check (char_length(reference) between 2 and 60),
  passage_id  text not null check (char_length(passage_id) between 3 and 60),
  body        text check (char_length(body) <= 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index bible_notes_owner_idx on bible_notes (profile_id, org_id, created_at desc);

alter table bible_notes enable row level security;

create policy "people read their own notes"
  on bible_notes for select to authenticated
  using (profile_id = auth.uid() and is_org_member(org_id));
-- Writes go through the API, which checks membership and the reference.
