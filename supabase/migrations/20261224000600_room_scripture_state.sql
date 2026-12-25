-- The active passage survives presenter disconnects and is available to late joiners.
alter table public.sessions add column if not exists scripture_reference text;
alter table public.sessions add column if not exists scripture_translation text;
