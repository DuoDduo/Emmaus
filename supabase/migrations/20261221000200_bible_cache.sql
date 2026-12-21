-- =============================================================================
-- Scripture text cache. Passages fetched from API.Bible are kept for a short time
-- (see BIBLE_CACHE_HOURS in apps/api/app/services/bible.py) so a room of 100
-- people following the leader costs one API call, not 100. Not church data:
-- the same passage is the same for every church. API only (no policies).
-- =============================================================================

create table bible_passages (
  bible_id   text not null check (char_length(bible_id) <= 64),
  passage_id text not null check (char_length(passage_id) <= 64),
  reference  text not null check (char_length(reference) <= 120),
  content    text not null,
  copyright  text not null default '',
  fetched_at timestamptz not null default now(),
  primary key (bible_id, passage_id)
);

alter table bible_passages enable row level security;
