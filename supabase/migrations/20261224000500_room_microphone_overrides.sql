-- NULL follows the session policy. Explicit decisions survive reconnects and new tokens.
alter table public.room_admissions add column if not exists mic_allowed boolean;
alter table public.session_guests add column if not exists mic_allowed boolean;
