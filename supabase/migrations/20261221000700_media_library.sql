-- Media library: recordings get a title, speaker, series and a published switch, and
-- leaders can upload files (sermon audio, videos) that did not come from a live room.
--
--   media_series     a named series, e.g. "Walking to Emmaus" (one church)
--   recordings       + title, description, speaker, series_id, published, source,
--                      content_type; session_id is now optional (uploads have none)

create table media_series (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 1000),
  created_at  timestamptz not null default now()
);

create unique index media_series_org_title_idx on media_series (org_id, lower(title));

alter table recordings
  alter column session_id drop not null,
  add column title        text check (char_length(title) between 1 and 160),
  add column description  text check (char_length(description) <= 2000),
  add column speaker      text check (char_length(speaker) <= 120),
  add column series_id    uuid references media_series (id) on delete set null,
  add column published    boolean not null default true,
  add column source       text not null default 'live' check (source in ('live', 'upload')),
  add column content_type text check (char_length(content_type) <= 100);

-- A recording from a live room always belongs to its session.
alter table recordings
  add constraint recordings_live_has_session check (source = 'upload' or session_id is not null);

create index recordings_series_idx on recordings (series_id) where series_id is not null;

-- Members see finished, published items; leaders see everything of their church.
drop policy if exists "ready recordings are visible to the church" on recordings;
create policy "ready recordings are visible to the church"
  on recordings for select to authenticated
  using (
    is_org_member(org_id)
    and ((status = 'ready' and published) or has_org_role(org_id, 'leader'))
  );

drop policy if exists "chapters of visible recordings are visible" on recording_chapters;
create policy "chapters of visible recordings are visible"
  on recording_chapters for select to authenticated
  using (exists (
    select 1 from recordings r
    where r.id = recording_id and is_org_member(r.org_id)
      and ((r.status = 'ready' and r.published) or has_org_role(r.org_id, 'leader'))
  ));

alter table media_series enable row level security;

create policy "series are visible to the church"
  on media_series for select to authenticated using (is_org_member(org_id));
-- Writes go through the API only.
